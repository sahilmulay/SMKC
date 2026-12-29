import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { complaintRepository } from '../repositories/complaintRepository';
import { wardRepository } from '../repositories/wardRepository';
import { wardService } from '../services/wardService';
import { photoStorageService } from '../services/photoStorageService';
import { isPointInPolygon } from '../utils/geo';
import { authenticate, requireRoles, resolveSupervisorScope, isRestrictedSupervisor } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(AppError.badRequest('Only JPEG, PNG, or WebP images are supported', 'INVALID_MIME_TYPE'));
    }
  },
});

const createComplaintSchema = z.object({
  citizenName: z.string().trim().min(2, 'Name is required').max(150),
  citizenPhone: z.string().trim().max(30).optional().nullable(),
  wardId: z.string().trim().max(36).optional().nullable(),
  category: z.enum([
    'CLEANLINESS',
    'GARBAGE',
    'WATER_SUPPLY',
    'ROAD_MAINTENANCE',
    'STREET_LIGHT',
    'STAFF_BEHAVIOR',
    'OTHER',
  ]).default('CLEANLINESS'),
  rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  description: z.string().trim().min(5, 'Please describe the issue or review').max(2000),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

const updateComplaintSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
  resolutionNotes: z.string().trim().max(1000).optional().nullable(),
});

/**
 * GET /api/v1/complaints/wards
 * Public ward list for citizen complaint submission form
 */
router.get('/wards', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const wards = await wardRepository.findAll();
    res.status(200).json({
      success: true,
      data: wards.map((w) => ({ id: w.id, ward_number: w.ward_number, name: w.name })),
      meta: { timestamp: new Date().toISOString(), total: wards.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/complaints/detect-ward?lat=...&lng=...
 * Public GPS-to-ward auto-detection using Ray-Casting PIP
 */
router.get('/detect-ward', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const lat = parseFloat(String(req.query.lat ?? ''));
    const lng = parseFloat(String(req.query.lng ?? ''));
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      throw AppError.badRequest('Valid lat and lng query parameters are required', 'INVALID_COORDINATES');
    }

    const wards = await wardRepository.findAll();
    for (const w of wards) {
      const boundary = await wardService.getWardBoundaryForEvaluation(w.id);
      if (boundary.points.length >= 3 && isPointInPolygon({ lat, lng }, boundary.points)) {
        res.status(200).json({
          success: true,
          data: {
            detected: true,
            ward: { id: w.id, ward_number: w.ward_number, name: w.name },
          },
          meta: { timestamp: new Date().toISOString() },
        });
        return;
      }
    }

    res.status(200).json({
      success: true,
      data: { detected: false, ward: null },
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/complaints/track/:ticketCode
 * Public citizen ticket status tracking
 */
router.get('/track/:ticketCode', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const complaint = await complaintRepository.findByTicketCode(req.params.ticketCode);
    if (!complaint) {
      throw AppError.notFound('No complaint found with that Ticket ID', 'TICKET_NOT_FOUND');
    }
    res.status(200).json({
      success: true,
      data: complaint,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/complaints
 * Public endpoint for citizens to submit a review or complaint (JSON or multipart with optional photo)
 */
router.post('/', upload.single('photo'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawBody = {
      ...req.body,
      rating: req.body.rating === '' ? null : req.body.rating,
      latitude: req.body.latitude === '' ? null : req.body.latitude,
      longitude: req.body.longitude === '' ? null : req.body.longitude,
    };

    const parsed = createComplaintSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw AppError.badRequest(parsed.error.errors[0]?.message || 'Invalid complaint submission', 'VALIDATION_ERROR');
    }

    let photoPath: string | null = null;
    if (req.file) {
      const saved = await photoStorageService.savePhoto(req.file.buffer, req.file.mimetype);
      photoPath = saved.filePath;
    }

    const created = await complaintRepository.create({
      citizenName: parsed.data.citizenName,
      citizenPhone: parsed.data.citizenPhone,
      wardId: parsed.data.wardId || null,
      category: parsed.data.category,
      rating: parsed.data.rating ?? null,
      description: parsed.data.description,
      photoPath,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
    });

    res.status(201).json({
      success: true,
      data: created,
      message: 'Citizen review / complaint submitted successfully',
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

// Authenticated management routes below
router.use(authenticate);

/**
 * GET /api/v1/complaints/photos/:fileName
 */
router.get(
  '/photos/:fileName',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filePath = photoStorageService.getPhotoPath(req.params.fileName);
      res.sendFile(filePath);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/complaints
 */
router.get(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sanitize = (val: any) => (!val || val === 'undefined' || val === 'null' || val === '' ? undefined : String(val));
      const wardId = sanitize(req.query.wardId);
      const status = sanitize(req.query.status);
      const wardIds = await resolveSupervisorScope(req.user!, wardId);

      const complaints = await complaintRepository.findAll({
        wardId,
        wardIds: wardIds ?? undefined,
        status,
      });

      res.status(200).json({
        success: true,
        data: complaints,
        meta: { timestamp: new Date().toISOString(), total: complaints.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/v1/complaints/:id
 */
router.patch(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateComplaintSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(parsed.error.errors[0]?.message || 'Invalid status update', 'VALIDATION_ERROR');
      }

      const existing = await complaintRepository.findById(req.params.id);
      if (!existing) {
        throw AppError.notFound('Complaint not found');
      }

      if (isRestrictedSupervisor(req.user!)) {
        const assignedWards = await resolveSupervisorScope(req.user!);
        if (!existing.ward_id || !assignedWards?.includes(existing.ward_id)) {
          throw AppError.forbidden('Supervisors may only update complaints in their assigned ward', 'WARD_ACCESS_DENIED');
        }
      }

      const updated = await complaintRepository.updateStatus(req.params.id, {
        status: parsed.data.status,
        resolutionNotes: parsed.data.resolutionNotes,
        resolvedByUserId: req.user!.id,
      });

      res.status(200).json({
        success: true,
        data: updated,
        message: 'Complaint status updated',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
