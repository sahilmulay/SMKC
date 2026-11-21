import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface User {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export class UserRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async findByUsername(username: string): Promise<User | null> {
    return await this.connection.queryOne<User>(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );
  }

  async findById(id: string): Promise<User | null> {
    return await this.connection.queryOne<User>(
      'SELECT * FROM users WHERE id = $1',
      [id]
    );
  }

  async findByEmail(email: string): Promise<User | null> {
    return await this.connection.queryOne<User>(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
  }

  async getUserRoles(userId: string): Promise<string[]> {
    const rows = await this.connection.query<{ name: string }>(
      `SELECT r.name
       FROM roles r
       JOIN user_roles ur ON r.id = ur.role_id
       WHERE ur.user_id = $1`,
      [userId]
    );
    return rows.map((r) => r.name);
  }

  async createUser(data: {
    id?: string;
    username: string;
    email: string;
    passwordHash: string;
    fullName: string;
    phone?: string;
  }): Promise<User> {
    const id = data.id || uuidv4();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO users (id, username, email, password_hash, full_name, phone, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $7)`,
      [id, data.username, data.email, data.passwordHash, data.fullName, data.phone || null, now]
    );

    return (await this.findById(id))!;
  }

  async assignRole(userId: string, roleName: string): Promise<void> {
    const role = await this.connection.queryOne<{ id: string }>(
      'SELECT id FROM roles WHERE name = $1',
      [roleName]
    );
    if (!role) {
      throw new Error(`Role ${roleName} does not exist`);
    }

    const urId = uuidv4();
    const now = new Date().toISOString();
    await this.connection.execute(
      `INSERT INTO user_roles (id, user_id, role_id, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [urId, userId, role.id, now]
    );
  }
}

export const userRepository = new UserRepository();
