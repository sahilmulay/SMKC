import { Router, Request, Response, NextFunction } from 'express';
import { trackingService } from '../services/trackingService';
import { authenticate, requireRoles } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();

router.use(authenticate);

/**
 * GET /api/v1/geofence/events
 */
router.get(
  '/events',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const events = await trackingService.getGeofenceEvents({
        employeeId: req.query.employeeId as string | undefined,
        wardId: req.query.wardId as string | undefined,
        resolved: req.query.resolved !== undefined ? parseInt(req.query.resolved as string, 10) : undefined,
      });

      res.status(200).json({
        success: true,
        data: events,
        meta: { timestamp: new Date().toISOString(), total: events.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/v1/geofence/events/:id/review
 * Supervisor exception review and justification
 */
router.put(
  '/events/:id/review',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { notes } = req.body;
      if (!notes) {
        throw AppError.badRequest('Review justification notes are mandatory');
      }

      const reviewed = await trackingService.reviewGeofenceEvent(
        req.params.id,
        req.user!.id,
        notes
      );

      res.status(200).json({
        success: true,
        data: reviewed,
        message: 'Geofence event reviewed and resolved successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
