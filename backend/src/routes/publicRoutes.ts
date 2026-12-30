import { Router, Request, Response, NextFunction } from 'express';
import { db } from '../database/db';
import { leaveRepository } from '../repositories/leaveRepository';
import { getIstDateString } from '../utils/istDate';

const router = Router();

/**
 * GET /api/v1/public/service-availability
 * Controlled public-facing ward-wise field service availability (no PII, no GPS, no photos).
 */
router.get('/service-availability', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const today = getIstDateString();
    const departmentId =
      typeof req.query.departmentId === 'string' && req.query.departmentId.trim()
        ? req.query.departmentId.trim()
        : undefined;

    // Ensure holidays table exists and check today's working/holiday status
    const holidayCtx = await leaveRepository.getTodayExemptionSummary(today);
    const dayStatus = holidayCtx.holiday
      ? 'PUBLIC_HOLIDAY'
      : holidayCtx.isWeeklyOff
      ? 'WEEKLY_OFF'
      : 'WORKING_DAY';

    const [wards, departments, attendanceAgg] = await Promise.all([
      db.query<{ id: string; ward_number: number; name: string }>(
        `SELECT id, ward_number, name FROM wards WHERE is_active = 1 ORDER BY ward_number ASC`
      ),
      db.query<{ id: string; code: string; name: string }>(
        `SELECT id, code, name FROM departments WHERE is_active = 1 ORDER BY name ASC`
      ),
      db.query<{
        ward_id: string;
        department_name: string;
        active_count: number | string;
        completed_count: number | string;
        last_updated: string | null;
      }>(
        `SELECT
           ewa.ward_id,
           d.name AS department_name,
           COUNT(DISTINCT CASE WHEN a.check_out_time IS NULL THEN a.employee_id END) AS active_count,
           COUNT(DISTINCT CASE WHEN a.check_out_time IS NOT NULL THEN a.employee_id END) AS completed_count,
           MAX(a.updated_at) AS last_updated
         FROM attendance a
         JOIN employees e ON a.employee_id = e.id
         JOIN departments d ON e.department_id = d.id
         JOIN employee_ward_assignments ewa ON e.id = ewa.employee_id AND ewa.is_active = 1
         WHERE a.attendance_date = $1
           ${departmentId ? 'AND d.id = $2' : ''}
         GROUP BY ewa.ward_id, d.name`,
        departmentId ? [today, departmentId] : [today]
      ),
    ]);

    const wardMap = new Map<
      string,
      {
        activeCount: number;
        completedCount: number;
        departments: Set<string>;
        lastUpdated: string | null;
      }
    >();

    for (const row of attendanceAgg) {
      const entry = wardMap.get(row.ward_id) || {
        activeCount: 0,
        completedCount: 0,
        departments: new Set<string>(),
        lastUpdated: null,
      };
      const act = Number(row.active_count || 0);
      const comp = Number(row.completed_count || 0);
      entry.activeCount += act;
      entry.completedCount += comp;
      if (act > 0 || comp > 0) {
        entry.departments.add(row.department_name);
      }
      if (row.last_updated && (!entry.lastUpdated || row.last_updated > entry.lastUpdated)) {
        entry.lastUpdated = row.last_updated;
      }
      wardMap.set(row.ward_id, entry);
    }

    let activeWards = 0;
    let completedWards = 0;
    let pendingWards = 0;

    const wardRows = wards.map((w) => {
      const agg = wardMap.get(w.id);
      const activeCount = agg?.activeCount ?? 0;
      const completedCount = agg?.completedCount ?? 0;

      let status: 'ACTIVE' | 'COMPLETED' | 'NOT_ACTIVE' | 'HOLIDAY';
      if (activeCount > 0) {
        status = 'ACTIVE';
        activeWards++;
      } else if (completedCount > 0) {
        status = 'COMPLETED';
        completedWards++;
      } else if (dayStatus !== 'WORKING_DAY') {
        status = 'HOLIDAY';
        pendingWards++;
      } else {
        status = 'NOT_ACTIVE';
        pendingWards++;
      }

      return {
        wardId: w.id,
        wardNumber: w.ward_number,
        wardName: w.name,
        status,
        activeCount,
        completedCount,
        activeDepartments: Array.from(agg?.departments ?? []),
        lastUpdated: agg?.lastUpdated ?? null,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        date: today,
        dayStatus,
        holidayTitle: holidayCtx.holiday?.title ?? null,
        summary: {
          totalWards: wards.length,
          activeWards,
          completedWards,
          pendingWards,
        },
        departments,
        wards: wardRows,
      },
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
