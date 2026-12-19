import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/database/db';

describe('Phases 3, 4 & 5: Attendance, Continuous Tracking & Geofencing', () => {
  let rahulToken: string;
  let supervisorToken: string;
  let rahulEmployeeId: string;
  let exitEventId: string;

  beforeAll(async () => {
    // 1. Authenticate Field Employee Ward 14
    const empRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'emp_14', password: 'emp_14' });
    rahulToken = empRes.body.data.accessToken;
    rahulEmployeeId = empRes.body.data.user.employee.id;

    // 2. Authenticate Ward 14 Supervisor
    const supRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'supervisor_14', password: 'sup_14' });
    supervisorToken = supRes.body.data.accessToken;

    // 3. Reset any previous test attendance records for Rahul to guarantee a fresh duty shift
    const todayStr = new Date().toISOString().split('T')[0];
    await db.execute('DELETE FROM location_history WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute('DELETE FROM geofence_events WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute('DELETE FROM tracking_sessions WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute(
      'DELETE FROM attendance_photos WHERE attendance_id IN (SELECT id FROM attendance WHERE employee_id = $1)',
      [rahulEmployeeId]
    );
    await db.execute('DELETE FROM attendance WHERE employee_id = $1', [rahulEmployeeId]);

    // Activate boundary dataset for geofencing simulation in this test suite (with required approver metadata)
    await db.execute(
      "UPDATE boundary_datasets SET status = 'ACTIVE', approved_by = 'user-admin', approved_at = CURRENT_TIMESTAMP WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  afterAll(async () => {
    // Restore boundary dataset to reviewed DRAFT_POSITION_UNVERIFIED status
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED', approved_by = NULL, approved_at = NULL WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  describe('Attendance Check-In Workflow (/api/v1/attendance/check-in)', () => {
    it('should reject check-in without photograph', async () => {
      const res = await request(app)
        .post('/api/v1/attendance/check-in')
        .set('Authorization', `Bearer ${rahulToken}`)
        .field('latitude', '16.8540000')
        .field('longitude', '74.5680000')
        .field('accuracy', '15.0');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('PHOTO_REQUIRED');
    });

    it('should successfully check-in inside assigned Ward 1 with selfie and GPS', async () => {
      // Create a 1x1 dummy JPEG buffer
      const dummyJpg = Buffer.from([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x60,
        0x00, 0x60, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
        0xff, 0xd9,
      ]);

      const res = await request(app)
        .post('/api/v1/attendance/check-in')
        .set('Authorization', `Bearer ${rahulToken}`)
        .attach('photo', dummyJpg, 'selfie_checkin.jpg')
        .field('latitude', '16.8616000') // Inside Ward 14 (Gaonbhag Ganpati Temple)
        .field('longitude', '74.5565000')
        .field('accuracy', '12.5');

      expect([200, 201]).toContain(res.status);
      expect(res.body.success).toBe(true);
      expect(res.body.data.check_in_status).toBe('INSIDE_WARD');
      expect(res.body.data.tracking_session_id).toBeDefined();
    });

    it('should return active tracking status on /api/v1/attendance/today', async () => {
      const res = await request(app)
        .get('/api/v1/attendance/today')
        .set('Authorization', `Bearer ${rahulToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('PRESENT_TRACKING');
      expect(res.body.data.attendance.check_in_status).toBe('INSIDE_WARD');
    });
  });

  describe('Continuous GPS Tracking & Geofence Transitions (/api/v1/tracking)', () => {
    it('should ingest location batch inside ward without violation', async () => {
      const now = new Date();
      const points = [
        {
          latitude: 16.8617000,
          longitude: 74.5566000,
          accuracy: 10.0,
          timestamp: new Date(now.getTime() + 5 * 60000).toISOString(),
        },
        {
          latitude: 16.8618000,
          longitude: 74.5567000,
          accuracy: 11.0,
          timestamp: new Date(now.getTime() + 10 * 60000).toISOString(),
        },
      ];

      const res = await request(app)
        .post('/api/v1/tracking/locations/batch')
        .set('Authorization', `Bearer ${rahulToken}`)
        .send({ locations: points });

      expect(res.status).toBe(200);
      expect(res.body.data.ingestedCount).toBe(2);
      expect(res.body.data.currentGeofenceStatus).toBe('INSIDE_WARD');
      expect(res.body.data.eventsTriggered).toBe(0);
    });

    it('should detect exit from assigned ward, trigger EXITED_WARD event, and increment violation count', async () => {
      const now = new Date();
      // Rahul moves outside Ward 1 into Miraj area
      const exitPoints = [
        {
          latitude: 16.8250000, // Outside Ward 1
          longitude: 74.6450000,
          accuracy: 12.0,
          timestamp: new Date(now.getTime() + 15 * 60000).toISOString(),
        },
        {
          latitude: 16.8260000, // Still outside: should not duplicate EXITED_WARD event
          longitude: 74.6460000,
          accuracy: 14.0,
          timestamp: new Date(now.getTime() + 20 * 60000).toISOString(),
        },
      ];

      const res = await request(app)
        .post('/api/v1/tracking/locations/batch')
        .set('Authorization', `Bearer ${rahulToken}`)
        .send({ locations: exitPoints });

      expect(res.status).toBe(200);
      expect(res.body.data.currentGeofenceStatus).toBe('OUTSIDE_WARD');
      expect(res.body.data.eventsTriggered).toBe(1); // Exactly 1 EXITED_WARD event
    });

    it('should detect re-entry into assigned ward and trigger RE_ENTERED_WARD event', async () => {
      const now = new Date();
      // Rahul returns to central Sangli inside Ward 14
      const reEntryPoints = [
        {
          latitude: 16.8616000,
          longitude: 74.5565000,
          accuracy: 9.0,
          timestamp: new Date(now.getTime() + 25 * 60000).toISOString(),
        },
      ];

      const res = await request(app)
        .post('/api/v1/tracking/locations/batch')
        .set('Authorization', `Bearer ${rahulToken}`)
        .send({ locations: reEntryPoints });

      expect(res.status).toBe(200);
      expect(res.body.data.currentGeofenceStatus).toBe('INSIDE_WARD');
      expect(res.body.data.eventsTriggered).toBe(1); // RE_ENTERED_WARD
    });

    it('should display active employee on supervisor live tracking map (/api/v1/tracking/live)', async () => {
      const res = await request(app)
        .get('/api/v1/tracking/live')
        .set('Authorization', `Bearer ${supervisorToken}`);

      expect(res.status).toBe(200);
      const rahulLive = res.body.data.find((p: any) => p.employee_id === rahulEmployeeId);
      expect(rahulLive).toBeDefined();
      expect(rahulLive.employee_code).toBe('SMKC-EMP-W14-1');
      expect(rahulLive.ward_number).toBe(14);
      expect(rahulLive.geofence_status).toBe('INSIDE_WARD');
    });

    it('should retrieve chronological route trail on /api/v1/tracking/:id/trail', async () => {
      const res = await request(app)
        .get(`/api/v1/tracking/${rahulEmployeeId}/trail`)
        .set('Authorization', `Bearer ${supervisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(5); // Check-in + 4 tracking points
      expect(res.body.data[0].latitude).toBeDefined();
    });
  });

  describe('Geofence Violation Review Workflow (/api/v1/geofence)', () => {
    it('should list violation events for supervisor review', async () => {
      const res = await request(app)
        .get('/api/v1/geofence/events')
        .set('Authorization', `Bearer ${supervisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      const exitEvent = res.body.data.find((e: any) => e.event_type === 'EXITED_WARD');
      expect(exitEvent).toBeDefined();
      expect(exitEvent.resolved).toBe(0);

      exitEventId = exitEvent.id;
    });

    it('should authorize supervisor to review and resolve geofence breach with notes', async () => {
      const res = await request(app)
        .put(`/api/v1/geofence/events/${exitEventId}/review`)
        .set('Authorization', `Bearer ${supervisorToken}`)
        .send({
          notes: 'Authorized emergency equipment pickup from central municipal workshop in Miraj',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.resolved).toBe(1);
      expect(res.body.data.review_notes).toContain('emergency equipment');
    });
  });

  describe('Attendance Check-Out Workflow (/api/v1/attendance/check-out)', () => {
    it('should successfully check-out with photo and stop tracking session', async () => {
      const dummyJpg = Buffer.from([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x60,
        0x00, 0x60, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
        0xff, 0xd9,
      ]);

      const res = await request(app)
        .post('/api/v1/attendance/check-out')
        .set('Authorization', `Bearer ${rahulToken}`)
        .attach('photo', dummyJpg, 'selfie_checkout.jpg')
        .field('latitude', '16.8616000')
        .field('longitude', '74.5565000')
        .field('accuracy', '10.0');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.check_out_time).not.toBeNull();
      expect(res.body.data.tracking_status).toBe('STOPPED');
    });

    it('should confirm CHECKED_OUT status on /api/v1/attendance/today', async () => {
      const res = await request(app)
        .get('/api/v1/attendance/today')
        .set('Authorization', `Bearer ${rahulToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CHECKED_OUT');
    });

    it('should reject redundant checkout attempt (400)', async () => {
      const dummyJpg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
      const res = await request(app)
        .post('/api/v1/attendance/check-out')
        .set('Authorization', `Bearer ${rahulToken}`)
        .attach('photo', dummyJpg, 'selfie_checkout.jpg')
        .field('latitude', '16.8616000')
        .field('longitude', '74.5565000')
        .field('accuracy', '10.0');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('ALREADY_CHECKED_OUT');
    });
  });
});
