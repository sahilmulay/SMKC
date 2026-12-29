import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { attendanceService } from '../services/attendanceService';
import { photoStorageService } from '../services/photoStorageService';
import { attendanceRepository } from '../repositories/attendanceRepository';
import { authenticate, hasFieldAttendanceAccess, resolveSupervisorScope, assertSupervisorEmployeeAccess } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowedMimes.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(AppError.badRequest(`Invalid photograph format: ${file.mimetype}. Only JPEG, PNG, and WebP are accepted.`, 'INVALID_MIME_TYPE'));
    }
  },
});

router.use(authenticate);

/**
 * POST /api/v1/attendance/check-in
 * Accepts live camera selfie and GPS coordinates
 */
router.post(
  '/check-in',
  upload.single('photo'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!hasFieldAttendanceAccess(req.user)) {
        throw AppError.forbidden(
          'Only field staff or ward supervisor accounts with an employee profile can submit check-in attendance',
          'FIELD_EMPLOYEE_REQUIRED'
        );
      }

      if (!req.file) {
        throw AppError.badRequest('Live camera photograph is mandatory for check-in', 'PHOTO_REQUIRED');
      }

      const latitude = parseFloat(req.body.latitude);
      const longitude = parseFloat(req.body.longitude);
      const accuracy = parseFloat(req.body.accuracy);

      if (isNaN(latitude) || isNaN(longitude) || isNaN(accuracy)) {
        throw AppError.badRequest('Valid latitude, longitude, and accuracy must be provided', 'INVALID_COORDINATES');
      }

      const isMock = req.body.isMock === 'true' || req.body.isMock === true;

      const attendance = await attendanceService.checkIn({
        employeeId: req.user!.employeeId!,
        latitude,
        longitude,
        accuracy,
        photoBuffer: req.file.buffer,
        photoMimeType: req.file.mimetype,
        deviceTimestamp: req.body.deviceTimestamp,
        isMock,
        idempotencyKey: req.body.idempotencyKey || req.headers['x-idempotency-key'] as string | undefined,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.status(201).json({
        success: true,
        data: attendance,
        message: 'Attendance check-in successful. Tracking session initiated.',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/attendance/check-out
 */
router.post(
  '/check-out',
  upload.single('photo'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!hasFieldAttendanceAccess(req.user)) {
        throw AppError.forbidden(
          'Only field staff or ward supervisor accounts with an employee profile can submit check-out attendance',
          'FIELD_EMPLOYEE_REQUIRED'
        );
      }

      if (!req.file) {
        throw AppError.badRequest('Live camera photograph is mandatory for check-out', 'PHOTO_REQUIRED');
      }

      const latitude = parseFloat(req.body.latitude);
      const longitude = parseFloat(req.body.longitude);
      const accuracy = parseFloat(req.body.accuracy);

      if (isNaN(latitude) || isNaN(longitude) || isNaN(accuracy)) {
        throw AppError.badRequest('Valid coordinates required for checkout');
      }

      const isMock = req.body.isMock === 'true' || req.body.isMock === true;

      const attendance = await attendanceService.checkOut({
        employeeId: req.user!.employeeId!,
        latitude,
        longitude,
        accuracy,
        photoBuffer: req.file.buffer,
        photoMimeType: req.file.mimetype,
        deviceTimestamp: req.body.deviceTimestamp,
        isMock,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.status(200).json({
        success: true,
        data: attendance,
        message: 'Attendance check-out successful. Duty shift completed.',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/attendance/today
 */
router.get('/today', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!hasFieldAttendanceAccess(req.user)) {
      throw AppError.forbidden(
        'Only field staff or ward supervisor accounts with an employee profile have shift attendance status',
        'FIELD_EMPLOYEE_REQUIRED'
      );
    }

    const today = await attendanceService.getTodayStatus(req.user!.employeeId!);
    res.status(200).json({
      success: true,
      data: today,
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/attendance/history
 */
router.get('/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isFieldEmployee =
      req.user!.roles.includes('FIELD_EMPLOYEE') &&
      !req.user!.roles.some((r) => ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'].includes(r));

    const requestedEmployeeId = req.query.employeeId as string | undefined;
    const requestedWardId = req.query.wardId as string | undefined;
    const employeeId = isFieldEmployee ? req.user!.employeeId : requestedEmployeeId;

    if (!isFieldEmployee && requestedEmployeeId) {
      await assertSupervisorEmployeeAccess(req.user!, requestedEmployeeId);
    }

    const wardIds = isFieldEmployee
      ? undefined
      : await resolveSupervisorScope(req.user!, requestedWardId);

    const history = await attendanceService.getHistory({
      employeeId,
      wardId: requestedWardId,
      wardIds: wardIds ?? undefined,
      departmentId: req.query.departmentId as string | undefined,
      startDate: req.query.startDate as string | undefined,
      endDate: req.query.endDate as string | undefined,
    });

    res.status(200).json({
      success: true,
      data: history,
      meta: { timestamp: new Date().toISOString(), total: history.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/attendance/photos/:fileName
 * Secure backend-mediated access to attendance photographs with ownership & ward scoping
 */
router.get('/photos/:fileName', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ownership = await attendanceRepository.findPhotoOwnership(req.params.fileName);
    if (ownership) {
      const isElevated = req.user!.roles.some((r) =>
        ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER'].includes(r)
      );
      if (!isElevated) {
        if (req.user!.roles.includes('SUPERVISOR')) {
          await resolveSupervisorScope(req.user!, ownership.ward_id);
        } else if (req.user!.employeeId !== ownership.employee_id) {
          throw AppError.forbidden('You are only authorized to access your own attendance photographs');
        }
      }
    }

    const filePath = photoStorageService.getPhotoPath(req.params.fileName);
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

export default router;
