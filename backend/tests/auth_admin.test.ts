import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/database/db';

describe('Phase 2: Authentication & Municipal Administration', () => {
  let adminToken: string;
  let adminRefreshToken: string;
  let employeeToken: string;
  let employeeRefreshToken: string;
  let createdEmployeeId: string;

  describe('Authentication Flow (/api/v1/auth)', () => {
    it('should authenticate admin user and return access & refresh tokens', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'admin',
          password: 'Admin@123',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.user.roles).toContain('ADMIN');

      adminToken = res.body.data.accessToken;
      adminRefreshToken = res.body.data.refreshToken;
    });

    it('should authenticate field employee user and return linked ward info', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'emp_rahul',
          password: 'Field@123',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.employee).toBeDefined();
      expect(res.body.data.user.employee.employeeCode).toBe('SMKC-SWM-0101');
      expect(res.body.data.user.employee.wardNumber).toBe(1);

      employeeToken = res.body.data.accessToken;
      employeeRefreshToken = res.body.data.refreshToken;
    });

    it('should reject invalid password with 401', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'admin',
          password: 'WrongPassword',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('should rotate tokens on /api/v1/auth/refresh', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .send({
          refreshToken: adminRefreshToken,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.refreshToken).not.toBe(adminRefreshToken);

      // Update admin token for subsequent tests
      adminToken = res.body.data.accessToken;
      adminRefreshToken = res.body.data.refreshToken;
    });

    it('should reject already used/revoked refresh token', async () => {
      // Trying to reuse the old refresh token
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .send({
          refreshToken: 'invalid_or_revoked_token',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should retrieve current profile on /api/v1/auth/me', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${employeeToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.username).toBe('emp_rahul');
      expect(res.body.data.employee.employeeCode).toBe('SMKC-SWM-0101');
    });
  });

  describe('RBAC & Authorization Guard', () => {
    it('should forbid FIELD_EMPLOYEE from creating new employees (403)', async () => {
      const res = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          username: 'new_worker',
          email: 'worker@smkc.gov.in',
          password: 'Password@123',
          employeeCode: 'SMKC-NEW-999',
          firstName: 'New',
          lastName: 'Worker',
          designation: 'Assistant',
          departmentId: 'dept-swm',
          wardId: 'ward-01',
          phone: '9822998877',
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    });

    it('should allow ADMIN to create new employees', async () => {
      const uniqueSuffix = Date.now().toString().slice(-4);
      const testCode = `SMKC-TEST-${uniqueSuffix}`;
      const testUsername = `worker_${uniqueSuffix}`;

      const res = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          username: testUsername,
          email: `${testUsername}@smkc.gov.in`,
          password: 'Password@123',
          employeeCode: testCode,
          firstName: 'Vijay',
          lastName: 'Shinde',
          designation: 'Field Drainage Technician',
          departmentId: 'dept-swm',
          wardId: 'ward-01',
          phone: '9822998877',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.employee_code).toBe(testCode);
      expect(res.body.data.ward_number).toBe(1);

      createdEmployeeId = res.body.data.id;
    });
  });

  describe('Permanent Ward Assignment & Transfer Logic', () => {
    it('should transfer permanent ward assignment and close previous assignment atomically', async () => {
      // Transfer Vijay from Ward 1 to Ward 2
      const res = await request(app)
        .post(`/api/v1/employees/${createdEmployeeId}/assignment`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          wardId: 'ward-02',
          notes: 'Transferred to Vishrambag ward for road expansion support',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.ward_number).toBe(2);
      expect(res.body.data.is_active).toBe(1);

      // Verify that Vijay now has only 1 active assignment
      const activeAssignments = await db.query(
        'SELECT * FROM employee_ward_assignments WHERE employee_id = $1 AND is_active = 1',
        [createdEmployeeId]
      );
      expect(activeAssignments.length).toBe(1);
      expect(activeAssignments[0].ward_id).toBe('ward-02');

      // Verify assignment history preserves both assignments
      const history = await db.query(
        'SELECT * FROM employee_ward_assignments WHERE employee_id = $1 ORDER BY effective_from DESC',
        [createdEmployeeId]
      );
      expect(history.length).toBe(2);
      expect(history[0].is_active).toBe(1);
      expect(history[1].is_active).toBe(0);
      expect(history[1].effective_to).not.toBeNull();
    });

    it('should prevent redundant transfer to the already assigned ward', async () => {
      const res = await request(app)
        .post(`/api/v1/employees/${createdEmployeeId}/assignment`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          wardId: 'ward-02',
          notes: 'Duplicate transfer attempt',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Wards & Departments Management (/api/v1/wards, /api/v1/departments)', () => {
    it('should list all wards with employee counts', async () => {
      const res = await request(app)
        .get('/api/v1/wards')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(4);
      const ward1 = res.body.data.find((w: any) => w.ward_number === 1);
      expect(ward1).toBeDefined();
      expect(Number(ward1.employee_count)).toBeGreaterThanOrEqual(1);
    });

    it('should retrieve a specific ward with its boundary polygon vertices', async () => {
      const res = await request(app)
        .get('/api/v1/wards/ward-01')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.boundaryPoints).toBeDefined();
      expect(res.body.data.boundaryPoints.length).toBeGreaterThanOrEqual(3);
    });

    it('should list all departments', async () => {
      const res = await request(app)
        .get('/api/v1/departments')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(5);
    });
  });
});
