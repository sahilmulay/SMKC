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
 * GET /api/v1/wards/geojson
 * Returns the municipal ward GeoJSON layer unchanged for Leaflet maps,
 * with boundary dataset status headers and metadata.
 */
router.get('/geojson', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const datasetId = req.query.datasetId as string | undefined;
    const { geojson, dataset } = await wardService.getGeoJSONFeatureCollection(datasetId);

    const status = dataset ? dataset.status : 'DRAFT_POSITION_UNVERIFIED';
    const accuracy = dataset ? `${parseFloat(String(dataset.positional_accuracy_meters))}m` : '1000m';

    res.setHeader('X-Boundary-Status', status);
    res.setHeader('X-Positional-Accuracy', accuracy);
    res.setHeader('X-Feature-Count', String(geojson.features?.length || 0));

    // Return the GeoJSON FeatureCollection directly so Leaflet L.geoJSON(data) consumes it
    res.status(200).json(geojson);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/wards/datasets
 * List all municipal boundary datasets and their lifecycle status
 */
router.get('/datasets', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const datasets = await wardService.listBoundaryDatasets();
    res.status(200).json({
      success: true,
      data: datasets,
      meta: { timestamp: new Date().toISOString(), total: datasets.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/wards/dataset/:id
 * Retrieve specific boundary dataset metadata and verification details
 */
router.get('/dataset/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataset = await wardService.getBoundaryDataset(req.params.id);
    res.status(200).json({
      success: true,
      data: dataset,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/wards/dataset/:id/verify
 * Transition dataset lifecycle: DRAFT_POSITION_UNVERIFIED -> VERIFIED
 */
router.post(
  '/dataset/:id/verify',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await wardService.verifyBoundaryDataset(
        req.params.id,
        req.user!.id,
        req.body?.notes
      );
      res.status(200).json({
        success: true,
        data: updated,
        message: `Boundary dataset ${req.params.id} successfully verified with documented georeferencing.`,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/wards/dataset/:id/activate
 * Commissioner / Admin sign-off: activates verified boundary dataset in a single transaction.
 * Only VERIFIED datasets can be activated. Retires previous active dataset.
 */
router.post(
  '/dataset/:id/activate',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await wardService.activateBoundaryDataset(req.params.id, req.user!.id);
      res.status(200).json({
        success: true,
        data: updated,
        message: `Boundary dataset ${req.params.id} activated successfully. Enforced in all geofence evaluations.`,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/wards/dataset/:id/retire
 * Retire an active or verified dataset
 */
router.post(
  '/dataset/:id/retire',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await wardService.retireBoundaryDataset(req.params.id, req.user!.id);
      res.status(200).json({
        success: true,
        data: updated,
        message: `Boundary dataset ${req.params.id} retired successfully.`,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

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
