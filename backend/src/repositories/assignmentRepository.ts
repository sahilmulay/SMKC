import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface WardAssignment {
  id: string;
  employee_id: string;
  ward_id: string;
  ward_number: number;
  ward_name: string;
  assigned_by: string;
  assigner_name: string;
  effective_from: string;
  effective_to: string | null;
  is_active: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export class AssignmentRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async getActiveAssignment(employeeId: string): Promise<WardAssignment | null> {
    const sql = `
      SELECT 
        ewa.*,
        w.ward_number,
        w.name AS ward_name,
        u.full_name AS assigner_name
      FROM employee_ward_assignments ewa
      JOIN wards w ON ewa.ward_id = w.id
      JOIN users u ON ewa.assigned_by = u.id
      WHERE ewa.employee_id = $1 AND ewa.is_active = 1
    `;
    return await this.connection.queryOne<WardAssignment>(sql, [employeeId]);
  }

  async getAssignmentHistory(employeeId: string): Promise<WardAssignment[]> {
    const sql = `
      SELECT 
        ewa.*,
        w.ward_number,
        w.name AS ward_name,
        u.full_name AS assigner_name
      FROM employee_ward_assignments ewa
      JOIN wards w ON ewa.ward_id = w.id
      JOIN users u ON ewa.assigned_by = u.id
      WHERE ewa.employee_id = $1
      ORDER BY ewa.effective_from DESC
    `;
    return await this.connection.query<WardAssignment>(sql, [employeeId]);
  }

  /**
   * Atomically transfers or assigns an employee to a new permanent ward.
   * Enforces that an employee never has two active ward assignments simultaneously.
   */
  async transferPermanentWard(
    employeeId: string,
    wardId: string,
    assignedBy: string,
    notes?: string
  ): Promise<WardAssignment> {
    const newId = uuidv4();
    const now = new Date().toISOString();

    return await this.connection.transaction(async (trx) => {
      // 1. Close any active previous assignment
      await trx.execute(
        `UPDATE employee_ward_assignments
         SET is_active = 0, effective_to = $1, updated_at = $1
         WHERE employee_id = $2 AND is_active = 1`,
        [now, employeeId]
      );

      // 2. Create the new permanent active assignment
      await trx.execute(
        `INSERT INTO employee_ward_assignments (id, employee_id, ward_id, assigned_by, effective_from, is_active, notes, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $5, $5)`,
        [newId, employeeId, wardId, assignedBy, now, notes || 'Permanent municipal ward assignment transfer']
      );

      const created = await trx.queryOne<WardAssignment>(
        `SELECT 
           ewa.*,
           w.ward_number,
           w.name AS ward_name,
           u.full_name AS assigner_name
         FROM employee_ward_assignments ewa
         JOIN wards w ON ewa.ward_id = w.id
         JOIN users u ON ewa.assigned_by = u.id
         WHERE ewa.id = $1`,
        [newId]
      );

      return created!;
    });
  }

  /**
   * Retrieves all active ward IDs assigned to a specific supervisor.
   */
  async getSupervisorWardIds(supervisorUserId: string): Promise<string[]> {
    const sql = `
      SELECT ward_id FROM ward_supervisor_assignments
      WHERE supervisor_user_id = $1 AND is_active = 1
    `;
    const rows = await this.connection.query<{ ward_id: string }>(sql, [supervisorUserId]);
    return rows.map((r) => r.ward_id);
  }

  /**
   * Validates whether a supervisor has administrative oversight for a given employee.
   */
  async isSupervisorAuthorizedForEmployee(supervisorUserId: string, employeeId: string): Promise<boolean> {
    const sql = `
      SELECT 1 FROM ward_supervisor_assignments wsa
      JOIN employee_ward_assignments ewa ON wsa.ward_id = ewa.ward_id
      WHERE wsa.supervisor_user_id = $1 AND ewa.employee_id = $2
        AND wsa.is_active = 1 AND ewa.is_active = 1
      LIMIT 1
    `;
    const row = await this.connection.queryOne(sql, [supervisorUserId, employeeId]);
    return !!row;
  }
}

export const assignmentRepository = new AssignmentRepository();
