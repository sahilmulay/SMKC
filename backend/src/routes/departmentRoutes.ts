import { Router, Request, Response, NextFunction } from 'express';
import { departmentService } from '../services/departmentService';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createDepartmentSchema, updateDepartmentSchema } from '../validators';

const router = Router();

router.use(authenticate);

/**
 * GET /api/v1/departments
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const departments = await departmentService.listDepartments();
    res.status(200).json({
      success: true,
      data: departments,
      meta: { timestamp: new Date().toISOString(), total: departments.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/departments/:id
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const department = await departmentService.getDepartment(req.params.id);
    res.status(200).json({
      success: true,
      data: department,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/departments
 */
router.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: createDepartmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const created = await departmentService.createDepartment(req.body, req.user!.id);
      res.status(201).json({
        success: true,
        data: created,
        message: 'Department registered successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/v1/departments/:id
 */
router.put(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: updateDepartmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await departmentService.updateDepartment(req.params.id, req.body, req.user!.id);
      res.status(200).json({
        success: true,
        data: updated,
        message: 'Department updated successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
