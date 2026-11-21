import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface Department {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export class DepartmentRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async findAll(): Promise<Department[]> {
    return await this.connection.query<Department>(
      'SELECT * FROM departments ORDER BY code ASC'
    );
  }

  async findById(id: string): Promise<Department | null> {
    return await this.connection.queryOne<Department>(
      'SELECT * FROM departments WHERE id = $1',
      [id]
    );
  }

  async findByCode(code: string): Promise<Department | null> {
    return await this.connection.queryOne<Department>(
      'SELECT * FROM departments WHERE code = $1',
      [code]
    );
  }

  async create(data: { code: string; name: string; description?: string }): Promise<Department> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO departments (id, code, name, description, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 1, $5, $5)`,
      [id, data.code.toUpperCase(), data.name, data.description || null, now]
    );

    return (await this.findById(id))!;
  }

  async update(id: string, data: { name?: string; description?: string; is_active?: number }): Promise<Department | null> {
    const current = await this.findById(id);
    if (!current) return null;

    const now = new Date().toISOString();
    const name = data.name !== undefined ? data.name : current.name;
    const description = data.description !== undefined ? data.description : current.description;
    const isActive = data.is_active !== undefined ? data.is_active : current.is_active;

    await this.connection.execute(
      `UPDATE departments
       SET name = $1, description = $2, is_active = $3, updated_at = $4
       WHERE id = $5`,
      [name, description, isActive, now, id]
    );

    return await this.findById(id);
  }
}

export const departmentRepository = new DepartmentRepository();
