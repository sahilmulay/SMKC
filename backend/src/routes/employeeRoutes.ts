import { Router, Request, Response, NextFunction } from 'express';
import { employeeService } from '../services/employeeService';
import { authenticate, requireRoles } from '../middleware/auth';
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
    if (!req.user!.employeeId) {
      throw AppError.notFound('No employee record associated with this user account');
    }
    const employee = await employeeService.getEmployee(req.user!.employeeId);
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
      const filters = {
        departmentId: req.query.departmentId as string | undefined,
        wardId: req.query.wardId as string | undefined,
        status: req.query.status as string | undefined,
      };

      const employees = await employeeService.listEmployees(filters);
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
  requireRoles('SUPER_ADMIN', 'ADMIN'),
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

export default router;
