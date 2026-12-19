import { Router, Request, Response, NextFunction } from 'express';
import { trackingService } from '../services/trackingService';
import { authenticate, hasFieldAttendanceAccess, requireRoles, resolveSupervisorScope, assertSupervisorEmployeeAccess } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { locationBatchSchema } from '../validators';
import { AppError } from '../utils/errors';

const router = Router();

router.use(authenticate);

/**
 * POST /api/v1/tracking/locations/batch
 * Ingests periodic 5-minute background location updates (or offline queued points)
 */
router.post(
  '/locations/batch',
  validate({ body: locationBatchSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!hasFieldAttendanceAccess(req.user)) {
        throw AppError.forbidden(
          'Only field staff or ward supervisor accounts can upload GPS tracking batches',
          'FIELD_EMPLOYEE_REQUIRED'
        );
      }

      const { locations } = req.body;
      const result = await trackingService.ingestLocationBatch(
        req.user!.employeeId!,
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
  }
);

/**
 * GET /api/v1/tracking/live
 * Live field map showing all active personnel with geofence inside/outside statuses
 */
router.get(
  '/live',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sanitize = (val: any) => (!val || val === 'undefined' || val === 'null' || val === '' ? undefined : String(val));
      const filters = {
        wardId: sanitize(req.query.wardId),
        departmentId: sanitize(req.query.departmentId),
      };

      const assignedWards = await resolveSupervisorScope(req.user!, filters.wardId);
      if (assignedWards && assignedWards.length === 0) {
        res.status(200).json({
          success: true,
          data: [],
          meta: { timestamp: new Date().toISOString(), activeCount: 0 },
        });
        return;
      }

      let livePositions = await trackingService.getLiveMap(filters);

      if (assignedWards) {
        livePositions = livePositions.filter((pos) => pos.ward_id && assignedWards.includes(pos.ward_id));
      }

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
      const isOnlyFieldEmployee =
        req.user!.roles.includes('FIELD_EMPLOYEE') &&
        !req.user!.roles.some((r) => ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'].includes(r));
      if (isOnlyFieldEmployee && req.user!.employeeId !== req.params.employeeId) {
        throw AppError.forbidden('Field employees can only view their own tracking trail');
      }

      await assertSupervisorEmployeeAccess(req.user!, req.params.employeeId);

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
