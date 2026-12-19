import bcrypt from 'bcryptjs';
import { db } from './db';
import { config } from '../config';
import { importWardsGeoJSON } from './import_wards_geojson';

export async function clearUserAndOperationalData(): Promise<void> {
  console.log('[Database Seed] Clearing previous user, employee, attendance, tracking, and task data...');
  await db.execute('DELETE FROM task_work_logs');
  await db.execute('DELETE FROM location_history');
  await db.execute('DELETE FROM geofence_events');
  await db.execute('DELETE FROM tracking_sessions');
  await db.execute('DELETE FROM attendance_photos');
  await db.execute('DELETE FROM attendance');
  await db.execute('DELETE FROM ward_supervisor_assignments');
  await db.execute('DELETE FROM employee_ward_assignments');
  await db.execute('DELETE FROM report_jobs');
  await db.execute('DELETE FROM audit_logs');
  await db.execute('DELETE FROM user_sessions');
  await db.execute('DELETE FROM employees');
  await db.execute('DELETE FROM user_roles');
  await db.execute('DELETE FROM users');
}

export async function runSeeds(options?: { resetUsers?: boolean }): Promise<void> {
  if (config.isProduction && process.env.ALLOW_DEV_SEED !== 'true') {
    throw new Error(
      'SECURITY VIOLATION: Default development user credentials in seed.ts must NOT be seeded in production. ' +
      'Provision municipal accounts securely or explicitly override only for isolated staging.'
    );
  }

  console.log('[Database Seed] [DEV-ONLY CREDENTIALS] Seeding SMKC development/UAT master data...');
  const now = new Date().toISOString();

  // 1. Seed Roles
  const roles = [
    { id: 'role-super-admin', name: 'SUPER_ADMIN', description: 'Complete system oversight and administrative configuration' },
    { id: 'role-admin', name: 'ADMIN', description: 'Municipal employee, ward, and departmental administrative management' },
    { id: 'role-dept-officer', name: 'DEPARTMENT_OFFICER', description: 'Departmental field-presence monitoring and reports' },
    { id: 'role-supervisor', name: 'SUPERVISOR', description: 'Fixed ward-level field monitoring, GPS tracking, and task verification' },
    { id: 'role-field-employee', name: 'FIELD_EMPLOYEE', description: 'Mobile photo-based attendance, task photos, and continuous field presence' },
  ];

  for (const r of roles) {
    await db.execute(
      `INSERT INTO roles (id, name, description, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO NOTHING`,
      [r.id, r.name, r.description, now]
    );
  }

  // 2. Seed Departments
  const departments = [
    { id: 'dept-swm', code: 'SWM', name: 'Solid Waste Management & Cleanliness', description: 'Municipal solid waste collection, street sweeping, and landfill operations' },
    { id: 'dept-wss', code: 'WSS', name: 'Water Supply & Sewerage', description: 'Potable water distribution pipelines, leak repair, and sewage maintenance' },
    { id: 'dept-health', code: 'HEALTH', name: 'Public Health & Sanitation', description: 'Vector control, disease surveillance, and food safety inspection' },
    { id: 'dept-pwd', code: 'PWD', name: 'Public Works & Civil Maintenance', description: 'Roads, street lighting, civic buildings, and drainage construction' },
    { id: 'dept-tp', code: 'TOWN_PLANNING', name: 'Town Planning & Encroachment Removal', description: 'Illegal hoarding removal and building code enforcement' },
  ];

  for (const d of departments) {
    await db.execute(
      `INSERT INTO departments (id, code, name, description, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 1, $5, $5)
       ON CONFLICT (code) DO NOTHING`,
      [d.id, d.code, d.name, d.description, now]
    );
  }

  // 3. Import Official 20 SMKC Municipal Wards from GeoJSON with full Topology QA
  console.log('[Database Seed] Importing verified 20-ward layer from source GeoJSON...');
  await importWardsGeoJSON();

  if (options?.resetUsers) {
    await clearUserAndOperationalData();
  }

  const saltRounds = config.bcrypt.saltRounds;
  const adminPasswordHash = await bcrypt.hash('Admin@123', saltRounds);
  const officerPasswordHash = await bcrypt.hash('Officer@123', saltRounds);

  // 4. Seed Administrative & Officer Users
  const adminUsers = [
    { id: 'user-superadmin', username: 'superadmin', email: 'superadmin@smkc.gov.in', password: adminPasswordHash, full_name: 'Municipal Commissioner Office', phone: '9822001122', role: 'role-super-admin' },
    { id: 'user-admin', username: 'admin', email: 'admin@smkc.gov.in', password: adminPasswordHash, full_name: 'SMKC IT Administration', phone: '9822001133', role: 'role-admin' },
    { id: 'user-officer-swm', username: 'officer_swm', email: 'officer.swm@smkc.gov.in', password: officerPasswordHash, full_name: 'Dr. Ramesh Deshmukh (Chief SWM Officer)', phone: '9822001144', role: 'role-dept-officer' },
  ];

  for (const u of adminUsers) {
    await db.execute(
      `INSERT INTO users (id, username, email, password_hash, full_name, phone, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $7)
       ON CONFLICT (username) DO NOTHING`,
      [u.id, u.username, u.email, u.password, u.full_name, u.phone, now]
    );
    await db.execute(
      `INSERT INTO user_roles (id, user_id, role_id, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [`ur-${u.id}`, u.id, u.role, now]
    );
  }

  // 5. Seed Fixed Ward Supervisors (1 per ward, Wards 1..20) & 2 Field Staff per Ward (Wards 1..20)
  // Supervisor ID: supervisor_<ward_no>, Password: sup_<ward_no>
  // Field Staff 1: emp_<ward_no>, Password: emp_<ward_no>
  // Field Staff 2: emp_<ward_no>_2, Password: emp_<ward_no>_2
  const wardNumbers = Array.from({ length: 20 }, (_, i) => i + 1);
  const deptIds = ['dept-swm', 'dept-wss', 'dept-health', 'dept-pwd', 'dept-tp'];

  const supPasswords = await Promise.all(
    wardNumbers.map((w) => bcrypt.hash(`sup_${w}`, saltRounds))
  );
  const emp1Passwords = await Promise.all(
    wardNumbers.map((w) => bcrypt.hash(`emp_${w}`, saltRounds))
  );
  const emp2Passwords = await Promise.all(
    wardNumbers.map((w) => bcrypt.hash(`emp_${w}_2`, saltRounds))
  );

  for (let idx = 0; idx < wardNumbers.length; idx++) {
    const w = wardNumbers[idx];
    const wPad = String(w).padStart(2, '0');
    const wardId = `ward-${wPad}`;
    const deptId = deptIds[idx % deptIds.length];

    // 5a. Fixed Ward Supervisor
    const supUserId = `user-supervisor-${w}`;
    const supUsername = `supervisor_${w}`;
    const supEmpId = `emp-sup-w${wPad}`;
    const supCode = `SMKC-SUP-W${wPad}`;
    const supPhone = `982210${wPad}00`;

    await db.execute(
      `INSERT INTO users (id, username, email, password_hash, full_name, phone, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $7)
       ON CONFLICT (username) DO NOTHING`,
      [
        supUserId,
        supUsername,
        `supervisor.${w}@smkc.gov.in`,
        supPasswords[idx],
        `Ward ${w} Supervisor`,
        supPhone,
        now,
      ]
    );
    await db.execute(
      `INSERT INTO user_roles (id, user_id, role_id, created_at)
       VALUES ($1, $2, 'role-supervisor', $3)
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [`ur-${supUserId}`, supUserId, now]
    );
    await db.execute(
      `INSERT INTO employees (id, user_id, employee_code, first_name, last_name, designation, department_id, phone, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9, $9)
       ON CONFLICT (employee_code) DO NOTHING`,
      [
        supEmpId,
        supUserId,
        supCode,
        `Ward ${w}`,
        'Supervisor',
        `Ward ${w} Supervisor`,
        deptId,
        supPhone,
        now,
      ]
    );
    await db.execute(
      `INSERT INTO employee_ward_assignments (id, employee_id, ward_id, assigned_by, effective_from, is_active, notes, created_at, updated_at)
       VALUES ($1, $2, $3, 'user-admin', $4, 1, $5, $4, $4)
       ON CONFLICT (id) DO NOTHING`,
      [`assign-${supEmpId}`, supEmpId, wardId, now, `Ward ${w} Supervisor fixed ward assignment`]
    );
    await db.execute(
      `INSERT INTO ward_supervisor_assignments (id, supervisor_user_id, ward_id, assigned_by, effective_from, is_active, created_at)
       VALUES ($1, $2, $3, 'user-admin', $4, 1, $4)
       ON CONFLICT (id) DO NOTHING`,
      [`wsa-sup-w${wPad}`, supUserId, wardId, now]
    );

    // 5b. Two Fixed Field Employees for this Ward
    const wardEmployees = [
      {
        userId: `user-emp-${w}-1`,
        username: `emp_${w}`,
        passwordHash: emp1Passwords[idx],
        empId: `emp-w${wPad}-1`,
        empCode: `SMKC-EMP-W${wPad}-1`,
        firstName: `Ward ${w}`,
        lastName: 'Staff 1',
        designation: 'Sanitation & Field Worker',
        phone: `9850${wPad}1001`,
      },
      {
        userId: `user-emp-${w}-2`,
        username: `emp_${w}_2`,
        passwordHash: emp2Passwords[idx],
        empId: `emp-w${wPad}-2`,
        empCode: `SMKC-EMP-W${wPad}-2`,
        firstName: `Ward ${w}`,
        lastName: 'Staff 2',
        designation: 'Field Cleaning Staff',
        phone: `9850${wPad}1002`,
      },
    ];

    for (const emp of wardEmployees) {
      await db.execute(
        `INSERT INTO users (id, username, email, password_hash, full_name, phone, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $7)
         ON CONFLICT (username) DO NOTHING`,
        [
          emp.userId,
          emp.username,
          `${emp.username}@smkc.gov.in`,
          emp.passwordHash,
          `${emp.firstName} ${emp.lastName}`,
          emp.phone,
          now,
        ]
      );
      await db.execute(
        `INSERT INTO user_roles (id, user_id, role_id, created_at)
         VALUES ($1, $2, 'role-field-employee', $3)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [`ur-${emp.userId}`, emp.userId, now]
      );
      await db.execute(
        `INSERT INTO employees (id, user_id, employee_code, first_name, last_name, designation, department_id, phone, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9, $9)
         ON CONFLICT (employee_code) DO NOTHING`,
        [
          emp.empId,
          emp.userId,
          emp.empCode,
          emp.firstName,
          emp.lastName,
          emp.designation,
          deptId,
          emp.phone,
          now,
        ]
      );
      await db.execute(
        `INSERT INTO employee_ward_assignments (id, employee_id, ward_id, assigned_by, effective_from, is_active, notes, created_at, updated_at)
         VALUES ($1, $2, $3, 'user-admin', $4, 1, 'Fixed ward deployment', $4, $4)
         ON CONFLICT (id) DO NOTHING`,
        [`assign-${emp.empId}`, emp.empId, wardId, now]
      );
    }
  }

  console.log('[Database Seed] Seeded 3 admin/officer accounts, 20 fixed ward supervisors, and 40 ward field employees.');
}

if (require.main === module) {
  const resetUsers = process.argv.includes('--reset');
  runSeeds({ resetUsers })
    .then(() => {
      console.log('[Database Seed] Complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Database Seed] Fatal Error:', err);
      process.exit(1);
    });
}
