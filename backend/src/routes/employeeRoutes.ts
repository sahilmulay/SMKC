import { Router, Request, Response, NextFunction } from 'express';
import { employeeService } from '../services/employeeService';
import { sessionRepository } from '../repositories/sessionRepository';
import { auditRepository } from '../repositories/auditRepository';
import { authenticate, hasFieldAttendanceAccess, requireRoles, resolveSupervisorScope, assertSupervisorEmployeeAccess } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createEmployeeSchema, updateEmployeeSchema, transferWardSchema } from '../validators';
import { AppError } from '../utils/errors';

const router = Router();

// Enforce authentication for all employee routes
router.use(authenticate);

/**
 * GET /api/v1/employees/me
 * Direct shortcut for logged-in field employee
 */
router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!hasFieldAttendanceAccess(req.user)) {
      throw AppError.forbidden(
        'No field attendance profile associated with this management account',
        'FIELD_EMPLOYEE_REQUIRED'
      );
    }
    const employee = await employeeService.getEmployee(req.user!.employeeId!);
    res.status(200).json({
      success: true,
      data: employee,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/employees
 */
router.get(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sanitize = (val: any) => (!val || val === 'undefined' || val === 'null' || val === '' ? undefined : String(val));
      const filters = {
        departmentId: sanitize(req.query.departmentId),
        wardId: sanitize(req.query.wardId),
        status: sanitize(req.query.status),
      };

      // Supervisor Ward Isolation: Supervisors only view personnel within their assigned wards
      const assignedWards = await resolveSupervisorScope(req.user!, filters.wardId);

      if (assignedWards) {
        if (assignedWards.length === 0) {
          res.status(200).json({
            success: true,
            data: [],
            meta: { timestamp: new Date().toISOString(), total: 0 },
          });
          return;
        }
        if (!filters.wardId && assignedWards.length === 1) {
          filters.wardId = assignedWards[0];
        }
      }

      let employees = await employeeService.listEmployees(filters);

      if (assignedWards) {
        employees = employees.filter((emp) => emp.ward_id && assignedWards.includes(emp.ward_id));
      }

      res.status(200).json({
        success: true,
        data: employees,
        meta: { timestamp: new Date().toISOString(), total: employees.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/employees
 */
router.post(
  '/',
  requireRoles('DEPARTMENT_OFFICER'),
  validate({ body: createEmployeeSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const employee = await employeeService.createEmployee(req.body, req.user!.id);
      res.status(201).json({
        success: true,
        data: employee,
        message: 'Employee registered and permanently assigned to ward successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/employees/:id
 */
router.get(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await assertSupervisorEmployeeAccess(req.user!, req.params.id);

      const employee = await employeeService.getEmployee(req.params.id);
      res.status(200).json({
        success: true,
        data: employee,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/v1/employees/:id
 */
router.put(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: updateEmployeeSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await employeeService.updateEmployee(req.params.id, req.body, req.user!.id);
      res.status(200).json({
        success: true,
        data: updated,
        message: 'Employee updated successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/employees/:id/assignment
 * Transfer permanent ward assignment
 */
router.post(
  '/:id/assignment',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: transferWardSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const assignment = await employeeService.transferPermanentWard(
        req.params.id,
        req.body.wardId,
        req.user!.id,
        req.body.notes
      );
      res.status(200).json({
        success: true,
        data: assignment,
        message: 'Permanent ward transfer executed successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/employees/:id/assignments
 */
router.get(
  '/:id/assignments',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await assertSupervisorEmployeeAccess(req.user!, req.params.id);
      const history = await employeeService.getAssignmentHistory(req.params.id);
      res.status(200).json({
        success: true,
        data: history,
        meta: { timestamp: new Date().toISOString(), total: history.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/employees/force-logout-all
 * Testing utility for SUPER_ADMIN: revoke active sessions for all supervisors and field employees
 */
router.post(
  '/force-logout-all',
  requireRoles('SUPER_ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const revokedCount = await sessionRepository.revokeAllNonSuperAdminSessions(req.user!.id);
      await auditRepository.createAuditLog({
        userId: req.user!.id,
        action: 'FORCE_LOGOUT_ALL_STAFF',
        entityType: 'USER_SESSION',
        entityId: 'ALL_NON_ADMIN_STAFF',
        newValues: { revokedCount },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.status(200).json({
        success: true,
        data: { revokedCount },
        message: `Logged out all supervisors and field employees (${revokedCount} active session${revokedCount === 1 ? '' : 's'} cleared).`,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/employees/:id/force-logout
 * Revoke all active login sessions for a staff member (unlocks single-device lock)
 */
router.post(
  '/:id/force-logout',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const employee = await employeeService.getEmployee(req.params.id);
      if (!employee || !employee.user_id) {
        throw AppError.notFound('Employee user account not found');
      }

      await sessionRepository.revokeAllUserSessions(employee.user_id);
      await auditRepository.createAuditLog({
        userId: req.user!.id,
        action: 'FORCE_LOGOUT_DEVICE',
        entityType: 'USER',
        entityId: employee.user_id,
        newValues: { employeeId: req.params.id },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.status(200).json({
        success: true,
        data: { unlocked: true, employeeId: req.params.id },
        message: 'Active device session cleared. User can now sign in from another device.',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
