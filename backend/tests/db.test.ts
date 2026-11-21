import { db } from '../src/database/db';

describe('Database Integrity & Master Seed Data', () => {
  it('should have 5 core municipal roles initialized', async () => {
    const roles = await db.query('SELECT * FROM roles ORDER BY name');
    expect(roles.length).toBe(5);
    const names = roles.map((r: any) => r.name);
    expect(names).toContain('SUPER_ADMIN');
    expect(names).toContain('ADMIN');
    expect(names).toContain('DEPARTMENT_OFFICER');
    expect(names).toContain('SUPERVISOR');
    expect(names).toContain('FIELD_EMPLOYEE');
  });

  it('should have 5 SMKC departments initialized', async () => {
    const departments = await db.query('SELECT * FROM departments ORDER BY code');
    expect(departments.length).toBe(5);
    const codes = departments.map((d: any) => d.code);
    expect(codes).toContain('SWM');
    expect(codes).toContain('WSS');
    expect(codes).toContain('HEALTH');
    expect(codes).toContain('PWD');
    expect(codes).toContain('TOWN_PLANNING');
  });

  it('should have 4 municipal wards with valid polygon boundary points', async () => {
    const wards = await db.query('SELECT * FROM wards ORDER BY ward_number');
    expect(wards.length).toBe(4);

    for (const ward of wards) {
      const points = await db.query(
        'SELECT * FROM ward_boundary_points WHERE ward_id = $1 ORDER BY sequence_order',
        [ward.id]
      );
      // Every polygon must have at least 3 points to form a closed 2D shape
      expect(points.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('should have employees with valid permanent ward assignments', async () => {
    const assignments = await db.query(
      `SELECT e.employee_code, e.first_name, e.last_name, w.ward_number, w.name AS ward_name, ewa.is_active
       FROM employee_ward_assignments ewa
       JOIN employees e ON ewa.employee_id = e.id
       JOIN wards w ON ewa.ward_id = w.id
       WHERE ewa.is_active = 1`
    );

    expect(assignments.length).toBeGreaterThanOrEqual(4);
    const rahul = assignments.find((a: any) => a.employee_code === 'SMKC-SWM-0101');
    expect(rahul).toBeDefined();
    expect(rahul.ward_number).toBe(1); // Rahul is permanently in Ward 1
  });
});
