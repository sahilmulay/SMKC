import { Router, Request, Response, NextFunction } from 'express';
import { trackingService } from '../services/trackingService';
import { trackingRepository } from '../repositories/trackingRepository';
import { authenticate, requireRoles, resolveSupervisorScope, assertSupervisorEmployeeAccess } from '../middleware/auth';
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
      const sanitize = (val: any) => (!val || val === 'undefined' || val === 'null' || val === '' ? undefined : String(val));
      const parseResolved = (val: any) => {
        if (val === '0' || val === 0) return 0;
        if (val === '1' || val === 1) return 1;
        return undefined;
      };

      const employeeId = sanitize(req.query.employeeId);
      const wardId = sanitize(req.query.wardId);
      if (employeeId) {
        await assertSupervisorEmployeeAccess(req.user!, employeeId);
      }
      const wardIds = await resolveSupervisorScope(req.user!, wardId);

      const events = await trackingService.getGeofenceEvents({
        employeeId,
        wardId,
        wardIds: wardIds ?? undefined,
        resolved: parseResolved(req.query.resolved),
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

      const existingEvent = await trackingRepository.getGeofenceEventById(req.params.id);
      if (!existingEvent) {
        throw AppError.notFound('Geofence event not found');
      }
      await resolveSupervisorScope(req.user!, existingEvent.ward_id);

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
