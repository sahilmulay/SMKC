import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/database/db';
import { runMigrations } from '../src/database/migrate';

const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);

describe('Task Before & After Photo Evidence Workflow (/api/v1/tasks)', () => {
  let emp14Token: string;
  let emp1Token: string;
  let sup14Token: string;
  let sup5Token: string;
  let adminToken: string;
  let emp14Id: string;
  let createdTaskId: string;
  let beforePhotoPath: string;
  let afterPhotoPath: string;

  beforeAll(async () => {
    await runMigrations();

    const emp14Res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'emp_14', password: 'emp_14' });
    emp14Token = emp14Res.body.data.accessToken;
    emp14Id = emp14Res.body.data.user.employee.id;

    const emp1Res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'emp_1', password: 'emp_1' });
    emp1Token = emp1Res.body.data.accessToken;

    const sup14Res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'supervisor_14', password: 'sup_14' });
    sup14Token = sup14Res.body.data.accessToken;

    const sup5Res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'supervisor_5', password: 'sup_5' });
    sup5Token = sup5Res.body.data.accessToken;

    const adminRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123' });
    adminToken = adminRes.body.data.accessToken;

    await db.execute("DELETE FROM task_work_logs WHERE task_title LIKE 'Jest Cleaning Task%'");
    await db.execute('DELETE FROM location_history WHERE employee_id = $1', [emp14Id]);
    await db.execute('DELETE FROM geofence_events WHERE employee_id = $1', [emp14Id]);
    await db.execute('DELETE FROM tracking_sessions WHERE employee_id = $1', [emp14Id]);
    await db.execute(
      'DELETE FROM attendance_photos WHERE attendance_id IN (SELECT id FROM attendance WHERE employee_id = $1)',
      [emp14Id]
    );
    await db.execute('DELETE FROM attendance WHERE employee_id = $1', [emp14Id]);
  });

  afterAll(async () => {
    await db.execute("DELETE FROM task_work_logs WHERE task_title LIKE 'Jest Cleaning Task%'");
  });

  it('forbids Before-Task submission if employee has NOT checked in today (403 CHECK_IN_REQUIRED)', async () => {
    const res = await request(app)
      .post('/api/v1/tasks/before')
      .set('Authorization', `Bearer ${emp14Token}`)
      .field('taskTitle', 'Jest Cleaning Task - Before Check-In')
      .field('latitude', '16.8543')
      .field('longitude', '74.5642')
      .attach('photo', TINY_JPEG, { filename: 'before.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CHECK_IN_REQUIRED');

    // Now check in emp_14 for the remaining task photo tests
    const checkInRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${emp14Token}`)
      .field('latitude', '16.8543')
      .field('longitude', '74.5642')
      .field('accuracy', '12.5')
      .attach('photo', TINY_JPEG, { filename: 'checkin.jpg', contentType: 'image/jpeg' });
    expect(checkInRes.status).toBe(201);
  });

  it('rejects Before-Task submission without a photo', async () => {
    const res = await request(app)
      .post('/api/v1/tasks/before')
      .set('Authorization', `Bearer ${emp14Token}`)
      .field('taskTitle', 'Jest Cleaning Task - No Photo')
      .field('latitude', '16.8543')
      .field('longitude', '74.5642');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PHOTO_REQUIRED');
  });

  it('allows Ward 14 employee to submit Before-Task live camera photo', async () => {
    const res = await request(app)
      .post('/api/v1/tasks/before')
      .set('Authorization', `Bearer ${emp14Token}`)
      .field('taskTitle', 'Jest Cleaning Task - Main Road')
      .field('taskNotes', 'Before sweeping debris')
      .field('latitude', '16.8543')
      .field('longitude', '74.5642')
      .field('accuracy', '12.5')
      .attach('photo', TINY_JPEG, { filename: 'before.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('IN_PROGRESS');
    expect(res.body.data.employee_id).toBe(emp14Id);
    expect(res.body.data.before_photo_path).toBeTruthy();
    expect(res.body.data.after_photo_path).toBeNull();

    createdTaskId = res.body.data.id;
    beforePhotoPath = res.body.data.before_photo_path;
  });

  it('forbids another employee from submitting After photo on someone else’s task', async () => {
    const res = await request(app)
      .post(`/api/v1/tasks/${createdTaskId}/after`)
      .set('Authorization', `Bearer ${emp1Token}`)
      .field('latitude', '16.8544')
      .field('longitude', '74.5643')
      .attach('photo', TINY_JPEG, { filename: 'after.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(403);
    expect(['TASK_OWNER_REQUIRED', 'CHECK_IN_REQUIRED', 'SHIFT_ALREADY_COMPLETED']).toContain(
      res.body.error.code
    );
  });

  it('allows task owner to submit After-Task photo and complete the task', async () => {
    const res = await request(app)
      .post(`/api/v1/tasks/${createdTaskId}/after`)
      .set('Authorization', `Bearer ${emp14Token}`)
      .field('afterNotes', 'Area cleaned and waste cleared')
      .field('latitude', '16.8545')
      .field('longitude', '74.5644')
      .field('accuracy', '10.0')
      .attach('photo', TINY_JPEG, { filename: 'after.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('COMPLETED');
    expect(res.body.data.after_photo_path).toBeTruthy();

    afterPhotoPath = res.body.data.after_photo_path;
  });

  it('rejects duplicate After-Task submission once task is COMPLETED', async () => {
    const res = await request(app)
      .post(`/api/v1/tasks/${createdTaskId}/after`)
      .set('Authorization', `Bearer ${emp14Token}`)
      .field('latitude', '16.8545')
      .field('longitude', '74.5644')
      .attach('photo', TINY_JPEG, { filename: 'after2.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TASK_ALREADY_COMPLETED');
  });

  it('enforces strict privacy: only Ward 14 Supervisor, Admin/SuperAdmin, and owner can view Ward 14 photos', async () => {
    // 1. Unauthenticated request is rejected (401)
    const unauthImgRes = await request(app).get(`/api/v1/tasks/photos/${beforePhotoPath}`);
    expect(unauthImgRes.status).toBe(401);

    // 2. Other employee (emp_1) cannot see emp_14's task in list or access photo (403)
    const emp1List = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(emp1List.status).toBe(200);
    expect(emp1List.body.data.some((t: any) => t.id === createdTaskId)).toBe(false);

    const emp1ImgRes = await request(app)
      .get(`/api/v1/tasks/photos/${beforePhotoPath}`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(emp1ImgRes.status).toBe(403);

    // 3. Ward 5 Supervisor cannot see Ward 14 task or access photo (403)
    const sup5List = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${sup5Token}`);
    expect(sup5List.status).toBe(200);
    expect(sup5List.body.data.some((t: any) => t.id === createdTaskId)).toBe(false);

    const sup5ImgRes = await request(app)
      .get(`/api/v1/tasks/photos/${beforePhotoPath}`)
      .set('Authorization', `Bearer ${sup5Token}`);
    expect(sup5ImgRes.status).toBe(403);

    // 4. Ward 14 Supervisor CAN see Ward 14 task and access Before/After photos (200)
    const sup14List = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${sup14Token}`);
    expect(sup14List.status).toBe(200);
    expect(sup14List.body.data.some((t: any) => t.id === createdTaskId)).toBe(true);

    const sup14ImgRes = await request(app)
      .get(`/api/v1/tasks/photos/${beforePhotoPath}`)
      .set('Authorization', `Bearer ${sup14Token}`);
    expect(sup14ImgRes.status).toBe(200);

    // 5. Admin CAN see all tasks and access Before/After photos (200)
    const adminList = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.some((t: any) => t.id === createdTaskId)).toBe(true);

    const adminImgRes = await request(app)
      .get(`/api/v1/tasks/photos/${afterPhotoPath}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminImgRes.status).toBe(200);
  });

  it('blocks accessing non-task files via /api/v1/tasks/photos/:fileName', async () => {
    const res = await request(app)
      .get('/api/v1/tasks/photos/nonexistent_attendance_selfie.jpg')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });
});
