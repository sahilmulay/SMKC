import { Router, Request, Response, NextFunction } from 'express';
import { trackingService } from '../services/trackingService';
import { authenticate, requireRoles } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();

router.use(authenticate);

/**
 * POST /api/v1/tracking/locations/batch
 * Ingests periodic 5-minute background location updates (or offline queued points)
 */
router.post('/locations/batch', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user!.employeeId) {
      throw AppError.badRequest('Logged in user is not an employee');
    }

    const { locations } = req.body;
    if (!Array.isArray(locations) || locations.length === 0) {
      throw AppError.badRequest('Payload must contain a non-empty array of locations');
    }

    const result = await trackingService.ingestLocationBatch(
      req.user!.employeeId,
      locations
    );

    res.status(200).json({
      success: true,
      data: result,
      message: `Ingested ${result.ingestedCount} location updates successfully`,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/tracking/live
 * Live field map showing all active personnel with geofence inside/outside statuses
 */
router.get(
  '/live',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const livePositions = await trackingService.getLiveMap({
        wardId: req.query.wardId as string | undefined,
        departmentId: req.query.departmentId as string | undefined,
      });

      res.status(200).json({
        success: true,
        data: livePositions,
        meta: { timestamp: new Date().toISOString(), activeCount: livePositions.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/tracking/:employeeId/trail
 * Complete chronological route breadcrumbs for an employee on a specific date
 */
router.get(
  '/:employeeId/trail',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR', 'FIELD_EMPLOYEE'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const trail = await trackingService.getTrail(
        req.params.employeeId,
        req.query.date as string | undefined
      );

      res.status(200).json({
        success: true,
        data: trail,
        meta: { timestamp: new Date().toISOString(), pointCount: trail.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
