import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { leaveRepository } from '../repositories/leaveRepository';
import { authenticate, requireRoles } from '../middleware/auth';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

const holidaySchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  title: z.string().trim().min(2).max(150),
});

const leaveSchema = z.object({
  employeeId: z.string().min(1),
  leaveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  leaveType: z.enum(['CASUAL', 'SICK', 'EARNED', 'DUTY_OFF']).default('CASUAL'),
  reason: z.string().trim().max(500).optional().nullable(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('APPROVED'),
});

router.get('/today-summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dateStr = (req.query.date as string) || new Date().toISOString().slice(0, 10);
    const summary = await leaveRepository.getTodayExemptionSummary(dateStr);
    res.status(200).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

router.get('/holidays', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const holidays = await leaveRepository.listHolidays();
    res.status(200).json({ success: true, data: holidays });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/holidays',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = holidaySchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(parsed.error.errors[0]?.message || 'Invalid holiday payload');
      }
      const created = await leaveRepository.addHoliday(parsed.data.holidayDate, parsed.data.title);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/holidays/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await leaveRepository.deleteHoliday(req.params.id);
      res.status(200).json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dateFilter = req.query.date ? String(req.query.date) : undefined;
      const leaves = await leaveRepository.listLeaves(dateFilter);
      res.status(200).json({ success: true, data: leaves });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = leaveSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(parsed.error.errors[0]?.message || 'Invalid leave payload');
      }
      const created = await leaveRepository.createLeave({
        employeeId: parsed.data.employeeId,
        leaveDate: parsed.data.leaveDate,
        leaveType: parsed.data.leaveType,
        reason: parsed.data.reason,
        status: parsed.data.status,
        approvedBy: req.user!.id,
      });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = z.enum(['PENDING', 'APPROVED', 'REJECTED']).parse(req.body.status);
      await leaveRepository.updateLeaveStatus(req.params.id, status, req.user!.id);
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
