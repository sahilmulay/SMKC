import { Router, Request, Response, NextFunction } from 'express';
import { wardService } from '../services/wardService';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createWardSchema, updateBoundarySchema } from '../validators';

const router = Router();

router.use(authenticate);

/**
 * GET /api/v1/wards
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const wards = await wardService.listWards();
    res.status(200).json({
      success: true,
      data: wards,
      meta: { timestamp: new Date().toISOString(), total: wards.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/wards/:id
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ward = await wardService.getWard(req.params.id);
    res.status(200).json({
      success: true,
      data: ward,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/wards
 */
router.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: createWardSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ward = await wardService.createWard(req.body, req.user!.id);
      res.status(201).json({
        success: true,
        data: ward,
        message: 'Ward and boundary polygon registered successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/v1/wards/:id/boundary
 */
router.put(
  '/:id/boundary',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: updateBoundarySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await wardService.updateBoundary(
        req.params.id,
        req.body.boundaryPoints,
        req.user!.id
      );
      res.status(200).json({
        success: true,
        data: result,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
