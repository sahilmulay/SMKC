import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface EmployeeWithDetails {
  id: string;
  user_id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  full_name: string;
  designation: string;
  department_id: string;
  department_name: string;
  department_code: string;
  phone: string;
  status: string;
  created_at: string;
  updated_at: string;
  ward_id: string | null;
  ward_number: number | null;
  ward_name: string | null;
  assignment_id: string | null;
  is_supervisor?: number;
}

export class EmployeeRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async findAll(filters?: { departmentId?: string; wardId?: string; status?: string }): Promise<EmployeeWithDetails[]> {
    let sql = `
      SELECT 
        e.*,
        (e.first_name || ' ' || e.last_name) AS full_name,
        d.name AS department_name,
        d.code AS department_code,
        w.id AS ward_id,
        w.ward_number,
        w.name AS ward_name,
        ewa.id AS assignment_id,
        CASE WHEN EXISTS (
          SELECT 1 FROM user_roles ur JOIN roles r ON ur.role_id = r.id
          WHERE ur.user_id = e.user_id AND r.name = 'SUPERVISOR'
        ) THEN 1 ELSE 0 END AS is_supervisor
      FROM employees e
      JOIN departments d ON e.department_id = d.id
      LEFT JOIN employee_ward_assignments ewa ON e.id = ewa.employee_id AND ewa.is_active = 1
      LEFT JOIN wards w ON ewa.ward_id = w.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let pIdx = 1;

    if (filters?.departmentId) {
      sql += ` AND e.department_id = $${pIdx++}`;
      params.push(filters.departmentId);
    }
    if (filters?.wardId) {
      sql += ` AND w.id = $${pIdx++}`;
      params.push(filters.wardId);
    }
    if (filters?.status) {
      sql += ` AND e.status = $${pIdx++}`;
      params.push(filters.status);
    }

    sql += ' ORDER BY e.first_name ASC';
    return await this.connection.query<EmployeeWithDetails>(sql, params);
  }

  async findById(id: string): Promise<EmployeeWithDetails | null> {
    const sql = `
      SELECT 
        e.*,
        (e.first_name || ' ' || e.last_name) AS full_name,
        d.name AS department_name,
        d.code AS department_code,
        w.id AS ward_id,
        w.ward_number,
        w.name AS ward_name,
        ewa.id AS assignment_id,
        CASE WHEN EXISTS (
          SELECT 1 FROM user_roles ur JOIN roles r ON ur.role_id = r.id
          WHERE ur.user_id = e.user_id AND r.name = 'SUPERVISOR'
        ) THEN 1 ELSE 0 END AS is_supervisor
      FROM employees e
      JOIN departments d ON e.department_id = d.id
      LEFT JOIN employee_ward_assignments ewa ON e.id = ewa.employee_id AND ewa.is_active = 1
      LEFT JOIN wards w ON ewa.ward_id = w.id
      WHERE e.id = $1
    `;
    return await this.connection.queryOne<EmployeeWithDetails>(sql, [id]);
  }

  async findByUserId(userId: string): Promise<EmployeeWithDetails | null> {
    const sql = `
      SELECT 
        e.*,
        (e.first_name || ' ' || e.last_name) AS full_name,
        d.name AS department_name,
        d.code AS department_code,
        w.id AS ward_id,
        w.ward_number,
        w.name AS ward_name,
        ewa.id AS assignment_id,
        CASE WHEN EXISTS (
          SELECT 1 FROM user_roles ur JOIN roles r ON ur.role_id = r.id
          WHERE ur.user_id = e.user_id AND r.name = 'SUPERVISOR'
        ) THEN 1 ELSE 0 END AS is_supervisor
      FROM employees e
      JOIN departments d ON e.department_id = d.id
      LEFT JOIN employee_ward_assignments ewa ON e.id = ewa.employee_id AND ewa.is_active = 1
      LEFT JOIN wards w ON ewa.ward_id = w.id
      WHERE e.user_id = $1
    `;
    return await this.connection.queryOne<EmployeeWithDetails>(sql, [userId]);
  }

  async findByCode(code: string): Promise<EmployeeWithDetails | null> {
    const sql = `
      SELECT 
        e.*,
        (e.first_name || ' ' || e.last_name) AS full_name,
        d.name AS department_name,
        d.code AS department_code,
        w.id AS ward_id,
        w.ward_number,
        w.name AS ward_name,
        ewa.id AS assignment_id,
        CASE WHEN EXISTS (
          SELECT 1 FROM user_roles ur JOIN roles r ON ur.role_id = r.id
          WHERE ur.user_id = e.user_id AND r.name = 'SUPERVISOR'
        ) THEN 1 ELSE 0 END AS is_supervisor
      FROM employees e
      JOIN departments d ON e.department_id = d.id
      LEFT JOIN employee_ward_assignments ewa ON e.id = ewa.employee_id AND ewa.is_active = 1
      LEFT JOIN wards w ON ewa.ward_id = w.id
      WHERE e.employee_code = $1
    `;
    return await this.connection.queryOne<EmployeeWithDetails>(sql, [code]);
  }

  async create(data: {
    userId: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    designation: string;
    departmentId: string;
    phone: string;
    status?: string;
  }): Promise<EmployeeWithDetails> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO employees (id, user_id, employee_code, first_name, last_name, designation, department_id, phone, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)`,
      [
        id,
        data.userId,
        data.employeeCode,
        data.firstName,
        data.lastName,
        data.designation,
        data.departmentId,
        data.phone,
        data.status || 'ACTIVE',
        now,
      ]
    );

    return (await this.findById(id))!;
  }

  async update(id: string, data: {
    firstName?: string;
    lastName?: string;
    designation?: string;
    departmentId?: string;
    phone?: string;
    status?: string;
  }): Promise<EmployeeWithDetails | null> {
    const current = await this.findById(id);
    if (!current) return null;

    const now = new Date().toISOString();
    const firstName = data.firstName ?? current.first_name;
    const lastName = data.lastName ?? current.last_name;
    const designation = data.designation ?? current.designation;
    const departmentId = data.departmentId ?? current.department_id;
    const phone = data.phone ?? current.phone;
    const status = data.status ?? current.status;

    await this.connection.execute(
      `UPDATE employees
       SET first_name = $1, last_name = $2, designation = $3, department_id = $4, phone = $5, status = $6, updated_at = $7
       WHERE id = $8`,
      [firstName, lastName, designation, departmentId, phone, status, now, id]
    );

    return await this.findById(id);
  }
}

export const employeeRepository = new EmployeeRepository();
