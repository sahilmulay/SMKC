import request from 'supertest';
import { app } from '../src/app';

describe('Public Service Availability API (/api/v1/public/service-availability)', () => {
  it('returns ward-wise service availability without authentication and strictly omits PII/GPS/photos', async () => {
    const res = await request(app).get('/api/v1/public/service-availability');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const payload = res.body.data;
    expect(payload.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(['WORKING_DAY', 'WEEKLY_OFF', 'PUBLIC_HOLIDAY']).toContain(payload.dayStatus);
    expect(payload.summary.totalWards).toBe(20);
    expect(Array.isArray(payload.wards)).toBe(true);
    expect(payload.wards.length).toBe(20);
    expect(Array.isArray(payload.departments)).toBe(true);

    const rawJson = JSON.stringify(payload);
    expect(rawJson).not.toMatch(/employee_name|employee_code|phone|latitude|longitude|check_in_photo|password/i);

    for (const ward of payload.wards) {
      expect(typeof ward.wardNumber).toBe('number');
      expect(typeof ward.wardName).toBe('string');
      expect(['ACTIVE', 'COMPLETED', 'NOT_ACTIVE', 'HOLIDAY']).toContain(ward.status);
      expect(typeof ward.activeCount).toBe('number');
      expect(typeof ward.completedCount).toBe('number');
      expect(Array.isArray(ward.activeDepartments)).toBe(true);
    }
  });
});
