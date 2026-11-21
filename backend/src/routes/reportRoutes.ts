import { Router, Request, Response, NextFunction } from 'express';
import { reportService, ReportFilters } from '../services/reportService';
import { attendanceService } from '../services/attendanceService';
import { authenticate, requireRoles } from '../middleware/auth';

const router = Router();

router.use(authenticate);

function extractFilters(req: Request): ReportFilters {
  return {
    startDate: req.query.startDate as string | undefined,
    endDate: req.query.endDate as string | undefined,
    wardId: req.query.wardId as string | undefined,
    departmentId: req.query.departmentId as string | undefined,
    employeeId: req.query.employeeId as string | undefined,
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
      const filters = extractFilters(req);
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
      const filters = extractFilters(req);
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
      const filters = extractFilters(req);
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
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = extractFilters(req);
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
