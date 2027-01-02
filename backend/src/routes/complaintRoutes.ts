import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { complaintRepository } from '../repositories/complaintRepository';
import { wardRepository } from '../repositories/wardRepository';
import { authenticate, requireRoles, resolveSupervisorScope, isRestrictedSupervisor } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();

const COMPLAINT_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/complaint_photos');
if (!fs.existsSync(COMPLAINT_UPLOAD_DIR)) {
  fs.mkdirSync(COMPLAINT_UPLOAD_DIR, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(AppError.badRequest('Only JPEG, PNG, and WebP photos are allowed', 'INVALID_MIME_TYPE'));
    }
  },
});

const createComplaintSchema = z.object({
  citizenName: z.string().trim().min(2, 'Name is required').max(150),
  citizenPhone: z.string().trim().max(30).optional().nullable(),
  citizenAddress: z.string().trim().max(500).optional().nullable(),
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
  description: z.string().trim().min(5, 'Please describe the issue').max(2000),
  slaHours: z.coerce.number().int().min(1).max(168).optional(),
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
 * GET /api/v1/complaints/track?q=SMKC-2026-1234
 * Public endpoint for citizens to track their complaint status by ticket number or phone
 */
router.get('/track', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      throw AppError.badRequest('Please provide a ticket number or phone number', 'QUERY_REQUIRED');
    }
    const matches = await complaintRepository.trackByQuery(q);
    res.status(200).json({
      success: true,
      data: matches.map((m) => ({
        id: m.id,
        ticket_number: m.ticket_number,
        citizen_name: m.citizen_name,
        citizen_address: m.citizen_address,
        ward_number: m.ward_number,
        ward_name: m.ward_name,
        category: m.category,
        description: m.description,
        photo_path: m.photo_path,
        status: m.status,
        resolution_notes: m.resolution_notes,
        due_at: m.due_at,
        is_escalated: m.is_escalated,
        created_at: m.created_at,
        resolved_at: m.resolved_at,
      })),
      meta: { timestamp: new Date().toISOString(), total: matches.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/complaints
 * Public endpoint for citizens to submit a complaint (supports JSON or multipart/form-data with optional photo)
 */
router.post('/', upload.single('photo'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      throw AppError.badRequest(parsed.error.errors[0]?.message || 'Invalid complaint submission', 'VALIDATION_ERROR');
    }

    let photoFileName: string | null = null;
    if (req.file) {
      const mime = req.file.mimetype.toLowerCase();
      const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';
      photoFileName = `${uuidv4()}${ext}`;
      if (!fs.existsSync(COMPLAINT_UPLOAD_DIR)) {
        fs.mkdirSync(COMPLAINT_UPLOAD_DIR, { recursive: true });
      }
      fs.writeFileSync(path.join(COMPLAINT_UPLOAD_DIR, photoFileName), req.file.buffer);
    }

    const created = await complaintRepository.create({
      citizenName: parsed.data.citizenName,
      citizenPhone: parsed.data.citizenPhone,
      citizenAddress: parsed.data.citizenAddress,
      wardId: parsed.data.wardId || null,
      category: parsed.data.category,
      rating: null,
      description: parsed.data.description,
      photoPath: photoFileName,
      slaHours: parsed.data.slaHours ?? 24,
    });

    const { rating: _omitRating, ...safeCreated } = created;
    res.status(201).json({
      success: true,
      data: safeCreated,
      message: 'Citizen complaint submitted successfully',
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

// Authenticated routes below
router.use(authenticate);

/**
 * GET /api/v1/complaints/photos/:fileName
 * Authenticated access to citizen complaint photos (ward-scoped for supervisors)
 */
router.get(
  '/photos/:fileName',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const safeName = path.basename(req.params.fileName);
      if (safeName !== req.params.fileName || safeName.includes('..')) {
        throw AppError.badRequest('Invalid photo file name', 'INVALID_FILE_NAME');
      }

      const complaint = await complaintRepository.findByPhotoPath(safeName);
      if (!complaint) {
        throw AppError.notFound('Complaint photo not found');
      }

      if (isRestrictedSupervisor(req.user!)) {
        const assignedWards = await resolveSupervisorScope(req.user!);
        if (!complaint.ward_id || !assignedWards?.includes(complaint.ward_id)) {
          throw AppError.forbidden('Supervisors may only view complaint photos in their assigned ward', 'WARD_ACCESS_DENIED');
        }
      }

      const fullPath = path.join(COMPLAINT_UPLOAD_DIR, safeName);
      if (!fs.existsSync(fullPath)) {
        throw AppError.notFound('Photo file missing on disk');
      }
      res.sendFile(fullPath);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/complaints
 * Super Admin / Admin only see unresolved complaints past their SLA due time (escalated).
 * Supervisors & Department Officers see all complaints in their scope.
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

      const isAdminOrSuper =
        req.user!.roles.includes('SUPER_ADMIN') || req.user!.roles.includes('ADMIN');

      const complaints = await complaintRepository.findAll({
        wardId,
        wardIds: wardIds ?? undefined,
        status,
        escalatedOnly: isAdminOrSuper,
      });

      res.status(200).json({
        success: true,
        data: complaints.map(({ rating: _omitRating, ...rest }) => rest),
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
  requireRoles('DEPARTMENT_OFFICER', 'SUPERVISOR'),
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

      const { rating: _omitRating, ...safeUpdated } = updated || {};
      res.status(200).json({
        success: true,
        data: safeUpdated,
        message: 'Complaint status updated',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
