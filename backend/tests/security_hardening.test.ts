import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../src/app';
import { db } from '../src/database/db';

describe('Beta Security Hardening, Scopes, Replay & Photo Protection', () => {
  let rahulToken: string;
  let amitToken: string;
  let superadminToken: string;
  let sangliSupToken: string;
  let mirajSupToken: string;
  let rahulEmployeeId: string;
  let amitEmployeeId: string;
  let rahulCheckInPhotoFile: string;

  beforeAll(async () => {
    const saRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'superadmin', password: 'Admin@123' });
    superadminToken = saRes.body.data.accessToken;

    const rahulRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'emp_14', password: 'emp_14' });
    rahulToken = rahulRes.body.data.accessToken;
    rahulEmployeeId = rahulRes.body.data.user.employee.id;

    const amitRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'emp_19', password: 'emp_19' });
    amitToken = amitRes.body.data.accessToken;
    amitEmployeeId = amitRes.body.data.user.employee.id;

    const sangliRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'supervisor_14', password: 'sup_14' });
    sangliSupToken = sangliRes.body.data.accessToken;

    const mirajRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'supervisor_5', password: 'sup_5' });
    mirajSupToken = mirajRes.body.data.accessToken;

    // Clean Rahul's test records for deterministic check-in/replay tests
    await db.execute('DELETE FROM location_history WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute('DELETE FROM geofence_events WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute('DELETE FROM tracking_sessions WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute(
      'DELETE FROM attendance_photos WHERE attendance_id IN (SELECT id FROM attendance WHERE employee_id = $1)',
      [rahulEmployeeId]
    );
    await db.execute('DELETE FROM attendance WHERE employee_id = $1', [rahulEmployeeId]);

    // Ensure draft boundary status remains DRAFT_POSITION_UNVERIFIED
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED', approved_by = NULL, approved_at = NULL WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  afterAll(async () => {
    await db.execute('DELETE FROM location_history WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute('DELETE FROM geofence_events WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute('DELETE FROM tracking_sessions WHERE employee_id = $1', [rahulEmployeeId]);
    await db.execute(
      'DELETE FROM attendance_photos WHERE attendance_id IN (SELECT id FROM attendance WHERE employee_id = $1)',
      [rahulEmployeeId]
    );
    await db.execute('DELETE FROM attendance WHERE employee_id = $1', [rahulEmployeeId]);
  });

  it('1. should reject non-image MIME uploads on check-in', async () => {
    const res = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${rahulToken}`)
      .attach('photo', Buffer.from('malicious text payload'), {
        filename: 'payload.txt',
        contentType: 'text/plain',
      })
      .field('latitude', '16.8616')
      .field('longitude', '74.5565')
      .field('accuracy', '10.0');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_MIME_TYPE');
  });

  it('2. should support idempotent check-in under draft boundary status without duplicate shifts', async () => {
    const dummyJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
    const idemKey = uuidv4();

    const first = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${rahulToken}`)
      .attach('photo', dummyJpg, 'selfie1.jpg')
      .field('latitude', '16.8616')
      .field('longitude', '74.5565')
      .field('accuracy', '12.0')
      .field('idempotencyKey', idemKey);

    expect(first.status).toBe(201);
    expect(first.body.data.check_in_status).toBe('BOUNDARY_PENDING_VERIFICATION');
    rahulCheckInPhotoFile = first.body.data.check_in_photo_path;

    const replay = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${rahulToken}`)
      .attach('photo', dummyJpg, 'selfie1.jpg')
      .field('latitude', '16.8616')
      .field('longitude', '74.5565')
      .field('accuracy', '12.0')
      .field('idempotencyKey', idemKey);

    expect([200, 201]).toContain(replay.status);
    expect(replay.body.data.id).toBe(first.body.data.id);
  });

  it('3. should block unprotected /uploads static access and enforce photo ownership scoping', async () => {
    const unauthStatic = await request(app).get(`/uploads/${rahulCheckInPhotoFile}`);
    expect(unauthStatic.status).toBe(404);

    // Employee Amit (Ward 19) cannot fetch Rahul's (Ward 14) photo
    const crossEmp = await request(app)
      .get(`/api/v1/attendance/photos/${rahulCheckInPhotoFile}`)
      .set('Authorization', `Bearer ${amitToken}`);
    expect(crossEmp.status).toBe(403);

    // Miraj supervisor (Ward 5) cannot fetch Rahul's (Ward 14) photo
    const crossSup = await request(app)
      .get(`/api/v1/attendance/photos/${rahulCheckInPhotoFile}`)
      .set('Authorization', `Bearer ${mirajSupToken}`);
    expect(crossSup.status).toBe(403);

    // Sangli supervisor (Ward 14) and Rahul himself can access the photo
    const selfPhoto = await request(app)
      .get(`/api/v1/attendance/photos/${rahulCheckInPhotoFile}`)
      .set('Authorization', `Bearer ${rahulToken}`);
    expect(selfPhoto.status).toBe(200);

    const supPhoto = await request(app)
      .get(`/api/v1/attendance/photos/${rahulCheckInPhotoFile}`)
      .set('Authorization', `Bearer ${sangliSupToken}`);
    expect(supPhoto.status).toBe(200);
  });

  it('4. should deduplicate replayed offline location batches by id and timestamp', async () => {
    const ptId = uuidv4();
    const ts = new Date(Date.now() + 60000).toISOString();
    const batch = [
      {
        id: ptId,
        latitude: 16.8618,
        longitude: 74.5567,
        accuracy: 11.0,
        timestamp: ts,
      },
    ];

    const first = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ locations: batch });
    expect(first.status).toBe(200);
    expect(first.body.data.ingestedCount).toBe(1);
    expect(first.body.data.skippedDuplicates).toBe(0);

    // Replay same point ID + timestamp
    const replay = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ locations: batch });
    expect(replay.status).toBe(200);
    expect(replay.body.data.ingestedCount).toBe(0);
    expect(replay.body.data.skippedDuplicates).toBe(1);

    // Replay different ID with identical deviceTimestamp in same active session
    const replaySameTs = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({
        locations: [{ ...batch[0], id: uuidv4() }],
      });
    expect(replaySameTs.status).toBe(200);
    expect(replaySameTs.body.data.ingestedCount).toBe(0);
  });

  it('5. should isolate field employees to own data and supervisors to assigned wards', async () => {
    // Field employee cannot view Amit's trail or employee directory
    const empTrailDeny = await request(app)
      .get(`/api/v1/tracking/${amitEmployeeId}/trail`)
      .set('Authorization', `Bearer ${rahulToken}`);
    expect(empTrailDeny.status).toBe(403);

    const empListDeny = await request(app)
      .get('/api/v1/employees')
      .set('Authorization', `Bearer ${rahulToken}`);
    expect(empListDeny.status).toBe(403);

    // Miraj supervisor (ward-05) cannot inspect Ward 14 employees, trails, history, or reports
    const mirajWard14Employees = await request(app)
      .get('/api/v1/employees?wardId=ward-14')
      .set('Authorization', `Bearer ${mirajSupToken}`);
    expect(mirajWard14Employees.status).toBe(403);

    const mirajRahulTrail = await request(app)
      .get(`/api/v1/tracking/${rahulEmployeeId}/trail`)
      .set('Authorization', `Bearer ${mirajSupToken}`);
    expect(mirajRahulTrail.status).toBe(403);

    const mirajRahulHistory = await request(app)
      .get(`/api/v1/attendance/history?employeeId=${rahulEmployeeId}`)
      .set('Authorization', `Bearer ${mirajSupToken}`);
    expect(mirajRahulHistory.status).toBe(403);

    const mirajWard14Report = await request(app)
      .get('/api/v1/reports/attendance?wardId=ward-14')
      .set('Authorization', `Bearer ${mirajSupToken}`);
    expect(mirajWard14Report.status).toBe(403);

    // Sangli supervisor (ward-14, ward-19) IS authorized
    const sangliWard14Employees = await request(app)
      .get('/api/v1/employees?wardId=ward-14')
      .set('Authorization', `Bearer ${sangliSupToken}`);
    expect(sangliWard14Employees.status).toBe(200);
    expect(sangliWard14Employees.body.data.some((e: any) => e.id === rahulEmployeeId)).toBe(true);
  });

  it('6. should block admin management roles from employee-only endpoints while permitting field supervisors attendance', async () => {
    const dummyJpg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

    const todayDeny = await request(app)
      .get('/api/v1/attendance/today')
      .set('Authorization', `Bearer ${superadminToken}`);
    expect(todayDeny.status).toBe(403);
    expect(todayDeny.body.error.code).toBe('FIELD_EMPLOYEE_REQUIRED');

    const checkInDeny = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${superadminToken}`)
      .attach('photo', dummyJpg, 'sa.jpg')
      .field('latitude', '16.8616')
      .field('longitude', '74.5565')
      .field('accuracy', '10.0');
    expect(checkInDeny.status).toBe(403);
    expect(checkInDeny.body.error.code).toBe('FIELD_EMPLOYEE_REQUIRED');

    const meDeny = await request(app)
      .get('/api/v1/employees/me')
      .set('Authorization', `Bearer ${superadminToken}`);
    expect(meDeny.status).toBe(403);
    expect(meDeny.body.error.code).toBe('FIELD_EMPLOYEE_REQUIRED');

    // Field supervisors with linked municipal employee records CAN access self attendance & /employees/me
    const supMe = await request(app)
      .get('/api/v1/employees/me')
      .set('Authorization', `Bearer ${sangliSupToken}`);
    expect(supMe.status).toBe(200);

    const supToday = await request(app)
      .get('/api/v1/attendance/today')
      .set('Authorization', `Bearer ${sangliSupToken}`);
    expect(supToday.status).toBe(200);
  });
});
