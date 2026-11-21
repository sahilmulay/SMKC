import request from 'supertest';
import { app } from '../src/app';

describe('Phase 7: Audited Reporting Engine (PDF & Excel)', () => {
  let adminToken: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123' });
    adminToken = res.body.data.accessToken;
  });

  it('should return attendance aggregate JSON dataset', async () => {
    const res = await request(app)
      .get('/api/v1/reports/attendance')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('should stream valid official SMKC PDF document with %PDF magic header', async () => {
    const res = await request(app)
      .get('/api/v1/reports/attendance/pdf')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.header['content-type']).toBe('application/pdf');
    expect(res.header['content-disposition']).toContain('attachment');

    // PDF files start with binary bytes %PDF-
    const isPdf = res.body.toString('utf8', 0, 5).startsWith('%PDF-');
    expect(isPdf).toBe(true);
  });

  it('should stream valid Excel .xlsx workbook with ZIP magic header (PK)', async () => {
    const res = await request(app)
      .get('/api/v1/reports/attendance/excel')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, callback) => {
        res.setEncoding('binary');
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          callback(null, Buffer.from(data, 'binary'));
        });
      });

    expect(res.status).toBe(200);
    expect(res.header['content-type']).toContain('spreadsheetml.sheet');
    expect(res.header['content-disposition']).toContain('SMKC_Attendance_Report.xlsx');
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect(res.body.slice(0, 2).toString()).toBe('PK');
  });

  it('should stream valid Geofence Violations PDF', async () => {
    const res = await request(app)
      .get('/api/v1/reports/violations/pdf')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.header['content-type']).toBe('application/pdf');
    const isPdf = res.body.toString('utf8', 0, 5).startsWith('%PDF-');
    expect(isPdf).toBe(true);
  });

  it('should reject unauthenticated report requests (401)', async () => {
    const res = await request(app).get('/api/v1/reports/attendance/pdf');
    expect(res.status).toBe(401);
  });
});
