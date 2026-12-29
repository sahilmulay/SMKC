import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { authenticate, hasFieldAttendanceAccess, resolveSupervisorScope, assertSupervisorEmployeeAccess } from '../middleware/auth';
import { attendanceRepository } from '../repositories/attendanceRepository';
import { employeeRepository } from '../repositories/employeeRepository';
import { taskRepository } from '../repositories/taskRepository';
import { photoStorageService } from '../services/photoStorageService';
import { AppError } from '../utils/errors';
import { getIstDateString } from '../utils/istDate';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowedMimes.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(
        AppError.badRequest(
          `Invalid photograph format: ${file.mimetype}. Only JPEG, PNG, and WebP are accepted.`,
          'INVALID_MIME_TYPE'
        )
      );
    }
  },
});

// All task routes (including photo downloads) require an authenticated session
router.use(authenticate);

/**
 * GET /api/v1/tasks/photos/:fileName
 * Strictly scoped:
 * - SUPER_ADMIN / ADMIN / DEPARTMENT_OFFICER: can view all task photos
 * - SUPERVISOR: can ONLY view task photos of employees in their assigned ward
 * - FIELD_EMPLOYEE: can ONLY view their own task photos
 */
router.get('/photos/:fileName', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fileName = req.params.fileName;
    const ownership = await taskRepository.findPhotoOwnership(fileName);
    if (!ownership) {
      throw AppError.notFound('Task photograph not found', 'TASK_PHOTO_NOT_FOUND');
    }

    const isElevated = req.user!.roles.some((r) =>
      ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER'].includes(r)
    );
    if (!isElevated) {
      if (req.user!.roles.includes('SUPERVISOR')) {
        if (!ownership.ward_id) {
          throw AppError.forbidden('Supervisor is not authorized to access unassigned ward photos', 'WARD_ACCESS_DENIED');
        }
        await resolveSupervisorScope(req.user!, ownership.ward_id);
      } else if (req.user!.employeeId !== ownership.employee_id) {
        throw AppError.forbidden(
          'You are only authorized to access your own task photographs',
          'TASK_PHOTO_ACCESS_DENIED'
        );
      }
    }

    const filePath = photoStorageService.getPhotoPath(fileName);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/tasks
 * Strictly scoped:
 * - SUPER_ADMIN / ADMIN / DEPARTMENT_OFFICER: all tasks
 * - SUPERVISOR: ONLY tasks belonging to their assigned ward
 * - FIELD_EMPLOYEE: ONLY their own tasks
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isFieldOnly =
      req.user!.roles.includes('FIELD_EMPLOYEE') &&
      !req.user!.roles.some((r) =>
        ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'].includes(r)
      );

    const requestedEmployeeId = req.query.employeeId as string | undefined;
    const requestedWardId = req.query.wardId as string | undefined;

    if (isFieldOnly) {
      const tasks = await taskRepository.listAll({
        employeeId: req.user!.employeeId!,
        status: req.query.status as string | undefined,
        date: req.query.date as string | undefined,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 100,
      });
      res.status(200).json({
        success: true,
        data: tasks,
        meta: { timestamp: new Date().toISOString(), total: tasks.length },
      });
      return;
    }

    if (requestedEmployeeId) {
      await assertSupervisorEmployeeAccess(req.user!, requestedEmployeeId);
    }

    const wardIds = await resolveSupervisorScope(req.user!, requestedWardId);

    const tasks = await taskRepository.listAll({
      employeeId: requestedEmployeeId,
      wardId: requestedWardId,
      wardIds: wardIds ?? undefined,
      status: req.query.status as string | undefined,
      date: req.query.date as string | undefined,
      limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 100,
    });

    res.status(200).json({
      success: true,
      data: tasks,
      meta: { timestamp: new Date().toISOString(), total: tasks.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/tasks/my
 * Lists tasks created by the logged-in employee
 */
router.get('/my', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!hasFieldAttendanceAccess(req.user)) {
      throw AppError.forbidden(
        'Only employees with a field profile have personal task logs',
        'FIELD_EMPLOYEE_REQUIRED'
      );
    }

    const tasks = await taskRepository.listAll({
      employeeId: req.user!.employeeId!,
      status: req.query.status as string | undefined,
      limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 100,
    });

    res.status(200).json({
      success: true,
      data: tasks,
      meta: { timestamp: new Date().toISOString(), total: tasks.length },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/tasks/before
 * Submit a live camera "Before Cleaning / Task" photograph
 */
router.post(
  '/before',
  upload.single('photo'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!hasFieldAttendanceAccess(req.user)) {
        throw AppError.forbidden(
          'Only field staff or ward supervisor accounts with an employee profile can submit task photos',
          'FIELD_EMPLOYEE_REQUIRED'
        );
      }

      const todayStr = getIstDateString();
      const todayAtt = await attendanceRepository.findTodayAttendance(req.user!.employeeId!, todayStr);
      if (!todayAtt) {
        throw AppError.forbidden(
          'Please check in for today’s shift before uploading Before/After task photos',
          'CHECK_IN_REQUIRED'
        );
      }
      if (todayAtt.check_out_time) {
        throw AppError.forbidden(
          'Your shift has already checked out. Task photo uploads are disabled after check-out.',
          'SHIFT_ALREADY_COMPLETED'
        );
      }

      if (!req.file) {
        throw AppError.badRequest(
          'Live camera photograph is mandatory for Before-Task submission',
          'PHOTO_REQUIRED'
        );
      }

      const latitude = parseFloat(req.body.latitude);
      const longitude = parseFloat(req.body.longitude);
      const accuracyRaw = req.body.accuracy !== undefined ? parseFloat(req.body.accuracy) : NaN;
      const accuracy = isNaN(accuracyRaw) ? null : accuracyRaw;

      if (isNaN(latitude) || isNaN(longitude)) {
        throw AppError.badRequest(
          'Valid GPS latitude and longitude are required',
          'INVALID_COORDINATES'
        );
      }

      const rawTitle = (req.body.taskTitle ?? '').toString().trim();
      const taskTitle = rawTitle.length > 0 ? rawTitle.slice(0, 200) : 'Cleaning / Field Task';
      const taskNotes = req.body.taskNotes ? req.body.taskNotes.toString().trim().slice(0, 1000) : null;

      const employee = await employeeRepository.findById(req.user!.employeeId!);
      if (!employee) {
        throw AppError.notFound('Employee profile not found', 'EMPLOYEE_NOT_FOUND');
      }

      const stored = await photoStorageService.savePhoto(req.file.buffer, req.file.mimetype);
      const capturedAt = req.body.deviceTimestamp
        ? new Date(req.body.deviceTimestamp).toISOString()
        : new Date().toISOString();

      const task = await taskRepository.createBeforeTask({
        employeeId: employee.id,
        wardId: employee.ward_id ?? null,
        taskTitle,
        taskNotes,
        beforePhotoPath: stored.filePath,
        beforePhotoHash: stored.photoHash,
        beforeLat: latitude,
        beforeLng: longitude,
        beforeAccuracy: accuracy,
        beforeCapturedAt: capturedAt,
      });

      res.status(201).json({
        success: true,
        data: task,
        message: 'Before-task photograph recorded. Upload the After-task photo once work is completed.',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/tasks/:id/after
 * Submit a live camera "After Cleaning / Task" photograph to complete the task
 */
router.post(
  '/:id/after',
  upload.single('photo'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!hasFieldAttendanceAccess(req.user)) {
        throw AppError.forbidden(
          'Only field staff or ward supervisor accounts with an employee profile can submit task photos',
          'FIELD_EMPLOYEE_REQUIRED'
        );
      }

      const todayStr = getIstDateString();
      const todayAtt = await attendanceRepository.findTodayAttendance(req.user!.employeeId!, todayStr);
      if (!todayAtt) {
        throw AppError.forbidden(
          'Please check in for today’s shift before uploading Before/After task photos',
          'CHECK_IN_REQUIRED'
        );
      }
      if (todayAtt.check_out_time) {
        throw AppError.forbidden(
          'Your shift has already checked out. Task photo uploads are disabled after check-out.',
          'SHIFT_ALREADY_COMPLETED'
        );
      }

      if (!req.file) {
        throw AppError.badRequest(
          'Live camera photograph is mandatory for After-Task submission',
          'PHOTO_REQUIRED'
        );
      }

      const existing = await taskRepository.findById(req.params.id);
      if (!existing) {
        throw AppError.notFound('Task work log not found', 'TASK_NOT_FOUND');
      }

      if (existing.employee_id !== req.user!.employeeId) {
        throw AppError.forbidden(
          'Only the employee who started this task can submit its After photograph',
          'TASK_OWNER_REQUIRED'
        );
      }

      if (existing.status === 'COMPLETED' && existing.after_photo_path) {
        throw AppError.conflict(
          'This task already has an After photograph recorded',
          'TASK_ALREADY_COMPLETED'
        );
      }

      const latitude = parseFloat(req.body.latitude);
      const longitude = parseFloat(req.body.longitude);
      const accuracyRaw = req.body.accuracy !== undefined ? parseFloat(req.body.accuracy) : NaN;
      const accuracy = isNaN(accuracyRaw) ? null : accuracyRaw;

      if (isNaN(latitude) || isNaN(longitude)) {
        throw AppError.badRequest(
          'Valid GPS latitude and longitude are required',
          'INVALID_COORDINATES'
        );
      }

      const afterNotes = req.body.afterNotes ? req.body.afterNotes.toString().trim().slice(0, 1000) : null;
      const stored = await photoStorageService.savePhoto(req.file.buffer, req.file.mimetype);
      const capturedAt = req.body.deviceTimestamp
        ? new Date(req.body.deviceTimestamp).toISOString()
        : new Date().toISOString();

      const updated = await taskRepository.completeAfterTask({
        taskId: existing.id,
        afterPhotoPath: stored.filePath,
        afterPhotoHash: stored.photoHash,
        afterLat: latitude,
        afterLng: longitude,
        afterAccuracy: accuracy,
        afterCapturedAt: capturedAt,
        afterNotes,
      });

      res.status(200).json({
        success: true,
        data: updated,
        message: 'After-task photograph recorded. Work log completed.',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
