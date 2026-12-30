import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/database/db';

describe('Single-Device Login Lock (SUPERVISOR & FIELD_EMPLOYEE)', () => {
  const supUser = 'supervisor_4';
  const supPass = 'sup_4';
  const empUser = 'emp_4';
  const empPass = 'emp_4';

  afterAll(async () => {
    // Clean up sessions created by this test so seeded accounts remain free
    await db.execute(
      `UPDATE user_sessions SET revoked_at = $1
       WHERE user_id IN (SELECT id FROM users WHERE username IN ($2, $3))
         AND revoked_at IS NULL`,
      [new Date().toISOString(), supUser, empUser]
    );
  });

  it('blocks second device login for supervisor until first device logs out', async () => {
    // Ensure clean start
    await db.execute(
      `UPDATE user_sessions SET revoked_at = $1
       WHERE user_id IN (SELECT id FROM users WHERE username = $2)
         AND revoked_at IS NULL`,
      [new Date().toISOString(), supUser]
    );

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'device-sahil-phone' });

    expect(loginA.status).toBe(200);
    const refreshA = loginA.body.data.refreshToken;

    // Second device blocked with 409
    const loginBBlocked = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'device-ashna-phone' });

    expect(loginBBlocked.status).toBe(409);
    expect(loginBBlocked.body.error.code).toBe('ACTIVE_SESSION_EXISTS');

    // Same device re-login allowed
    const loginASame = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'device-sahil-phone' });

    expect(loginASame.status).toBe(200);
    const latestRefreshA = loginASame.body.data.refreshToken || refreshA;

    // Logout from device A
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: latestRefreshA });
    expect(logoutRes.status).toBe(200);

    // Now device B can log in
    const loginBAllowed = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'device-ashna-phone' });

    expect(loginBAllowed.status).toBe(200);
  });

  it('blocks second device login for field employee until first device logs out', async () => {
    await db.execute(
      `UPDATE user_sessions SET revoked_at = $1
       WHERE user_id IN (SELECT id FROM users WHERE username = $2)
         AND revoked_at IS NULL`,
      [new Date().toISOString(), empUser]
    );

    const login1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: empUser, password: empPass, deviceId: 'emp-phone-1' });
    expect(login1.status).toBe(200);

    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: empUser, password: empPass, deviceId: 'emp-phone-2' });
    expect(login2.status).toBe(409);
    expect(login2.body.error.code).toBe('ACTIVE_SESSION_EXISTS');

    await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: login1.body.data.refreshToken });

    const login2After = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: empUser, password: empPass, deviceId: 'emp-phone-2' });
    expect(login2After.status).toBe(200);
  });

  it('allows ADMIN to force-logout a stuck employee/supervisor session so another device can log in', async () => {
    await db.execute(
      `UPDATE user_sessions SET revoked_at = $1
       WHERE user_id IN (SELECT id FROM users WHERE username = $2)
         AND revoked_at IS NULL`,
      [new Date().toISOString(), supUser]
    );

    const loginSup = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'lost-phone' });
    expect(loginSup.status).toBe(200);
    const empId = loginSup.body.data.user.employee.id;

    // Second device blocked
    const blocked = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'new-phone' });
    expect(blocked.status).toBe(409);

    // Admin unlocks device
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123' });
    expect(adminLogin.status).toBe(200);

    const unlockRes = await request(app)
      .post(`/api/v1/employees/${empId}/force-logout`)
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`);
    expect(unlockRes.status).toBe(200);
    expect(unlockRes.body.data.unlocked).toBe(true);

    // Now new device can log in immediately
    const allowed = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: supUser, password: supPass, deviceId: 'new-phone' });
    expect(allowed.status).toBe(200);
  });
});
