import { Router, Request, Response, NextFunction } from 'express';
import { authService } from '../services/authService';
import { validate } from '../middleware/validate';
import { authenticate } from '../middleware/auth';
import { loginSchema, refreshSchema } from '../validators';

const router = Router();

/**
 * POST /api/v1/auth/login
 */
router.post(
  '/login',
  validate({ body: loginSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await authService.login({
        username: req.body.username,
        password: req.body.password,
        deviceId: req.body.deviceId,
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
      });

      res.status(200).json({
        success: true,
        data: result,
        message: 'Authentication successful',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/auth/refresh
 */
router.post(
  '/refresh',
  validate({ body: refreshSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await authService.refresh(
        req.body.refreshToken,
        req.headers['user-agent'],
        req.ip
      );

      res.status(200).json({
        success: true,
        data: result,
        message: 'Tokens rotated successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/auth/logout
 */
router.post(
  '/logout',
  validate({ body: refreshSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await authService.logout(req.body.refreshToken);
      res.status(200).json({
        success: true,
        data: result,
        message: 'Logged out successfully',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/auth/me
 */
router.get(
  '/me',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const me = await authService.getMe(req.user!.id);
      res.status(200).json({
        success: true,
        data: me,
        message: 'Profile retrieved',
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
