import { Router, Request, Response, NextFunction } from 'express';
import { db } from '../database/db';
import { authenticate, requireRoles } from '../middleware/auth';

const router = Router();
router.use(authenticate);
router.use(requireRoles('SUPER_ADMIN', 'ADMIN'));

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
    const action = req.query.action ? String(req.query.action).trim() : '';

    let sql = `
      SELECT
        a.*,
        u.username,
        u.full_name
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (action) {
      sql += ` AND a.action = $1`;
      params.push(action);
      sql += ` ORDER BY a.created_at DESC LIMIT $2`;
      params.push(limit);
    } else {
      sql += ` ORDER BY a.created_at DESC LIMIT $1`;
      params.push(limit);
    }

    const rows = await db.query(sql, params);
    res.status(200).json({
      success: true,
      data: rows,
      meta: { timestamp: new Date().toISOString(), total: rows.length },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
