import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { attendanceService } from '../services/attendanceService';
import { photoStorageService } from '../services/photoStorageService';
import { authenticate, requireRoles } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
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
      if (!req.user!.employeeId) {
        throw AppError.badRequest('Logged in user is not an employee');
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

      const attendance = await attendanceService.checkIn({
        employeeId: req.user!.employeeId,
        latitude,
        longitude,
        accuracy,
        photoBuffer: req.file.buffer,
        photoMimeType: req.file.mimetype,
        deviceTimestamp: req.body.deviceTimestamp,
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
      if (!req.user!.employeeId) {
        throw AppError.badRequest('Logged in user is not an employee');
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

      const attendance = await attendanceService.checkOut({
        employeeId: req.user!.employeeId,
        latitude,
        longitude,
        accuracy,
        photoBuffer: req.file.buffer,
        photoMimeType: req.file.mimetype,
        deviceTimestamp: req.body.deviceTimestamp,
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
    if (!req.user!.employeeId) {
      throw AppError.badRequest('User is not an employee');
    }

    const today = await attendanceService.getTodayStatus(req.user!.employeeId);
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
    const isFieldEmployee = req.user!.roles.includes('FIELD_EMPLOYEE');
    const employeeId = isFieldEmployee ? req.user!.employeeId : (req.query.employeeId as string | undefined);

    const history = await attendanceService.getHistory({
      employeeId,
      wardId: req.query.wardId as string | undefined,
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
 * Secure backend-mediated access to attendance photographs
 */
router.get('/photos/:fileName', (req: Request, res: Response, next: NextFunction) => {
  try {
    const filePath = photoStorageService.getPhotoPath(req.params.fileName);
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

export default router;
