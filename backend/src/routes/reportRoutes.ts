import { Router, Request, Response, NextFunction } from 'express';
import { reportService, ReportFilters } from '../services/reportService';
import { attendanceService } from '../services/attendanceService';
import { authenticate, requireRoles, resolveSupervisorScope, assertSupervisorEmployeeAccess, isRestrictedSupervisor } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();

router.use(authenticate);

async function extractScopedFilters(req: Request): Promise<ReportFilters> {
  const sanitize = (val: any) => (!val || val === 'undefined' || val === 'null' || val === '' ? undefined : String(val));
  const startDate = sanitize(req.query.startDate);
  const endDate = sanitize(req.query.endDate);
  if (startDate && endDate && endDate < startDate) {
    throw AppError.badRequest('End date cannot be earlier than start date', 'INVALID_DATE_RANGE');
  }

  const wardId = sanitize(req.query.wardId);
  const employeeId = sanitize(req.query.employeeId);

  if (employeeId) {
    await assertSupervisorEmployeeAccess(req.user!, employeeId);
  }
  const wardIds = await resolveSupervisorScope(req.user!, wardId);

  const requestedSubject = sanitize(req.query.subjectType)?.toUpperCase();
  const isSuperAdminOnly =
    req.user!.roles.includes('SUPER_ADMIN') || req.user!.roles.includes('ADMIN');
  let subjectType: 'SUPERVISOR' | 'EMPLOYEE' | 'ALL' | undefined;

  if (isSuperAdminOnly) {
    // Super Admin sees ONLY supervisor attendance in reports
    subjectType = 'SUPERVISOR';
  } else if (isRestrictedSupervisor(req.user!)) {
    // Supervisors see ONLY field employee attendance in their assigned ward(s)
    subjectType = 'EMPLOYEE';
  } else if (requestedSubject === 'SUPERVISOR' || requestedSubject === 'EMPLOYEE' || requestedSubject === 'ALL') {
    subjectType = requestedSubject;
  }

  return {
    startDate,
    endDate,
    wardId,
    wardIds: wardIds ?? undefined,
    departmentId: sanitize(req.query.departmentId),
    employeeId,
    subjectType,
  };
}

/**
 * GET /api/v1/reports/attendance
 * JSON aggregate attendance dataset
 */
router.get(
  '/attendance',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = await extractScopedFilters(req);
      const data = await attendanceService.getHistory(filters);
      res.status(200).json({
        success: true,
        data,
        meta: { timestamp: new Date().toISOString(), total: data.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/reports/attendance/pdf
 * Stream official SMKC Attendance PDF
 */
router.get(
  '/attendance/pdf',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = await extractScopedFilters(req);
      const pdfBuffer = await reportService.generateAttendancePdf(filters);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="SMKC_Attendance_Report.pdf"');
      res.send(pdfBuffer);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/reports/attendance/excel
 * Stream official SMKC Attendance Excel (.xlsx)
 */
router.get(
  '/attendance/excel',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = await extractScopedFilters(req);
      const excelBuffer = await reportService.generateAttendanceExcel(filters);

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="SMKC_Attendance_Report.xlsx"');
      res.send(excelBuffer);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/reports/violations/pdf
 */
router.get(
  '/violations/pdf',
  requireRoles('DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = await extractScopedFilters(req);
      const pdfBuffer = await reportService.generateViolationsPdf(filters);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="SMKC_Geofence_Violations.pdf"');
      res.send(pdfBuffer);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
