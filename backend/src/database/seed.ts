import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { db } from './db';
import { config } from '../config';

export async function runSeeds(): Promise<void> {
  console.log('[Database Seed] Seeding official SMKC master data...');

  const now = new Date().toISOString();
  const passwordHash = await bcrypt.hash('Admin@123', config.bcrypt.saltRounds);
  const employeePasswordHash = await bcrypt.hash('Field@123', config.bcrypt.saltRounds);
  const supervisorPasswordHash = await bcrypt.hash('Supervisor@123', config.bcrypt.saltRounds);
  const officerPasswordHash = await bcrypt.hash('Officer@123', config.bcrypt.saltRounds);

  // 1. Seed Roles
  const roles = [
    { id: 'role-super-admin', name: 'SUPER_ADMIN', description: 'Complete system oversight and administrative configuration' },
    { id: 'role-admin', name: 'ADMIN', description: 'Municipal employee, ward, and departmental administrative management' },
    { id: 'role-dept-officer', name: 'DEPARTMENT_OFFICER', description: 'Departmental field-presence monitoring and reports' },
    { id: 'role-supervisor', name: 'SUPERVISOR', description: 'Ward-level field monitoring, GPS tracking, and exception authorization' },
    { id: 'role-field-employee', name: 'FIELD_EMPLOYEE', description: 'Mobile photo-based attendance and continuous field presence' },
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

  // 3. Seed Wards (Sangli, Miraj, Kupwad)
  const wards = [
    { id: 'ward-01', ward_number: 1, name: 'Sangli Gaonthan & Riverfront', description: 'Historical central market, Ganpati Temple, and Krishna riverfront', area_sq_km: 4.25 },
    { id: 'ward-02', ward_number: 2, name: 'Vishrambag & WCE Academic Zone', description: 'Vishrambag civic center, Walchand College campus, and commercial strip', area_sq_km: 5.10 },
    { id: 'ward-03', ward_number: 3, name: 'Miraj Railway Station & Mission Hospital', description: 'Miraj Junction transport corridor and medical center zone', area_sq_km: 6.30 },
    { id: 'ward-04', ward_number: 4, name: 'Kupwad Industrial & MIDC Corridor', description: 'Kupwad manufacturing estate and outer municipal expansion belt', area_sq_km: 7.85 },
  ];

  for (const w of wards) {
    await db.execute(
      `INSERT INTO wards (id, ward_number, name, description, area_sq_km, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 1, $6, $6)
       ON CONFLICT (ward_number) DO NOTHING`,
      [w.id, w.ward_number, w.name, w.description, w.area_sq_km, now]
    );
  }

  // 4. Seed Ward Polygon Boundary Points (Ordered vertices for ray-casting)
  const boundaryPoints = [
    // Ward 1 (Sangli Gaonthan)
    { ward_id: 'ward-01', seq: 1, lat: 16.8580000, lng: 74.5600000 },
    { ward_id: 'ward-01', seq: 2, lat: 16.8620000, lng: 74.5750000 },
    { ward_id: 'ward-01', seq: 3, lat: 16.8510000, lng: 74.5800000 },
    { ward_id: 'ward-01', seq: 4, lat: 16.8450000, lng: 74.5650000 },
    { ward_id: 'ward-01', seq: 5, lat: 16.8520000, lng: 74.5580000 },

    // Ward 2 (Vishrambag / WCE)
    { ward_id: 'ward-02', seq: 1, lat: 16.8480000, lng: 74.5950000 },
    { ward_id: 'ward-02', seq: 2, lat: 16.8550000, lng: 74.6100000 },
    { ward_id: 'ward-02', seq: 3, lat: 16.8380000, lng: 74.6150000 },
    { ward_id: 'ward-02', seq: 4, lat: 16.8350000, lng: 74.5980000 },

    // Ward 3 (Miraj Station)
    { ward_id: 'ward-03', seq: 1, lat: 16.8320000, lng: 74.6380000 },
    { ward_id: 'ward-03', seq: 2, lat: 16.8380000, lng: 74.6550000 },
    { ward_id: 'ward-03', seq: 3, lat: 16.8220000, lng: 74.6600000 },
    { ward_id: 'ward-03', seq: 4, lat: 16.8180000, lng: 74.6420000 },

    // Ward 4 (Kupwad MIDC)
    { ward_id: 'ward-04', seq: 1, lat: 16.8720000, lng: 74.6100000 },
    { ward_id: 'ward-04', seq: 2, lat: 16.8800000, lng: 74.6300000 },
    { ward_id: 'ward-04', seq: 3, lat: 16.8650000, lng: 74.6350000 },
    { ward_id: 'ward-04', seq: 4, lat: 16.8600000, lng: 74.6150000 },
  ];

  for (const bp of boundaryPoints) {
    const bpId = `wbp-${bp.ward_id}-${bp.seq}`;
    await db.execute(
      `INSERT INTO ward_boundary_points (id, ward_id, sequence_order, latitude, longitude, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (ward_id, sequence_order) DO UPDATE
       SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude`,
      [bpId, bp.ward_id, bp.seq, bp.lat, bp.lng, now]
    );
  }

  // 5. Seed Administrative & Supervisory Users
  const users = [
    { id: 'user-superadmin', username: 'superadmin', email: 'superadmin@smkc.gov.in', password: passwordHash, full_name: 'Municipal Commissioner Office', phone: '9822001122', role: 'role-super-admin' },
    { id: 'user-admin', username: 'admin', email: 'admin@smkc.gov.in', password: passwordHash, full_name: 'SMKC IT Administration', phone: '9822001133', role: 'role-admin' },
    { id: 'user-officer-swm', username: 'officer_swm', email: 'officer.swm@smkc.gov.in', password: officerPasswordHash, full_name: 'Dr. Ramesh Deshmukh (Chief SWM Officer)', phone: '9822001144', role: 'role-dept-officer' },
    { id: 'user-sup-sangli', username: 'sup_sangli', email: 'sup.sangli@smkc.gov.in', password: supervisorPasswordHash, full_name: 'Vikram Shinde (Sangli Field Supervisor)', phone: '9822001155', role: 'role-supervisor' },
    { id: 'user-sup-miraj', username: 'sup_miraj', email: 'sup.miraj@smkc.gov.in', password: supervisorPasswordHash, full_name: 'Nitin Mane (Miraj Field Supervisor)', phone: '9822001166', role: 'role-supervisor' },
  ];

  for (const u of users) {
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

  // 6. Seed Field Employees & Permanent Ward Assignments
  const employees = [
    {
      userId: 'user-emp-rahul',
      username: 'emp_rahul',
      email: 'rahul.patil@smkc.gov.in',
      fullName: 'Rahul Patil',
      empCode: 'SMKC-SWM-0101',
      firstName: 'Rahul',
      lastName: 'Patil',
      designation: 'Senior Sanitation Inspector',
      departmentId: 'dept-swm',
      phone: '9850112233',
      wardId: 'ward-01', // Permanent Ward 1
    },
    {
      userId: 'user-emp-amit',
      username: 'emp_amit',
      email: 'amit.kulkarni@smkc.gov.in',
      fullName: 'Amit Kulkarni',
      empCode: 'SMKC-WSS-0202',
      firstName: 'Amit',
      lastName: 'Kulkarni',
      designation: 'Water Pipeline Maintenance Engineer',
      departmentId: 'dept-wss',
      phone: '9850112244',
      wardId: 'ward-02', // Permanent Ward 2
    },
    {
      userId: 'user-emp-suresh',
      username: 'emp_suresh',
      email: 'suresh.shinde@smkc.gov.in',
      fullName: 'Suresh Shinde',
      empCode: 'SMKC-HLT-0303',
      firstName: 'Suresh',
      lastName: 'Shinde',
      designation: 'Health & Vector Control Officer',
      departmentId: 'dept-health',
      phone: '9850112255',
      wardId: 'ward-03', // Permanent Ward 3
    },
    {
      userId: 'user-emp-priya',
      username: 'emp_priya',
      email: 'priya.kamble@smkc.gov.in',
      fullName: 'Priya Kamble',
      empCode: 'SMKC-PWD-0404',
      firstName: 'Priya',
      lastName: 'Kamble',
      designation: 'Civil Road Maintenance Supervisor',
      departmentId: 'dept-pwd',
      phone: '9850112266',
      wardId: 'ward-04', // Permanent Ward 4
    },
  ];

  for (const e of employees) {
    // Insert user
    await db.execute(
      `INSERT INTO users (id, username, email, password_hash, full_name, phone, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $7)
       ON CONFLICT (username) DO NOTHING`,
      [e.userId, e.username, e.email, employeePasswordHash, e.fullName, e.phone, now]
    );

    // Assign role
    await db.execute(
      `INSERT INTO user_roles (id, user_id, role_id, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [`ur-${e.userId}`, e.userId, 'role-field-employee', now]
    );

    // Insert employee record
    const empId = `emp-${e.empCode.toLowerCase()}`;
    await db.execute(
      `INSERT INTO employees (id, user_id, employee_code, first_name, last_name, designation, department_id, phone, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9, $9)
       ON CONFLICT (employee_code) DO NOTHING`,
      [empId, e.userId, e.empCode, e.firstName, e.lastName, e.designation, e.departmentId, e.phone, now]
    );

    // Insert permanent ward assignment
    const assignId = `assign-${empId}-${e.wardId}`;
    await db.execute(
      `INSERT INTO employee_ward_assignments (id, employee_id, ward_id, assigned_by, effective_from, is_active, notes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 1, 'Official permanent municipal ward posting', $5, $5)
       ON CONFLICT (id) DO NOTHING`,
      [assignId, empId, e.wardId, 'user-admin', now]
    );
  }

  // 7. Seed Supervisor-Ward Assignments
  await db.execute(
    `INSERT INTO ward_supervisor_assignments (id, supervisor_user_id, ward_id, assigned_by, effective_from, is_active, created_at)
     VALUES ($1, $2, $3, $4, $5, 1, $5)
     ON CONFLICT (id) DO NOTHING`,
    ['wsa-sup-sangli-w1', 'user-sup-sangli', 'ward-01', 'user-admin', now]
  );
  await db.execute(
    `INSERT INTO ward_supervisor_assignments (id, supervisor_user_id, ward_id, assigned_by, effective_from, is_active, created_at)
     VALUES ($1, $2, $3, $4, $5, 1, $5)
     ON CONFLICT (id) DO NOTHING`,
    ['wsa-sup-sangli-w2', 'user-sup-sangli', 'ward-02', 'user-admin', now]
  );
  await db.execute(
    `INSERT INTO ward_supervisor_assignments (id, supervisor_user_id, ward_id, assigned_by, effective_from, is_active, created_at)
     VALUES ($1, $2, $3, $4, $5, 1, $5)
     ON CONFLICT (id) DO NOTHING`,
    ['wsa-sup-miraj-w3', 'user-sup-miraj', 'ward-03', 'user-admin', now]
  );

  console.log('[Database Seed] Master data successfully seeded.');
}

if (require.main === module) {
  runSeeds()
    .then(() => {
      console.log('[Database Seed] Complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Database Seed] Fatal Error:', err);
      process.exit(1);
    });
}
