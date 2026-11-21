import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';
import { LatLng } from '../utils/geo';

export interface Ward {
  id: string;
  ward_number: number;
  name: string;
  description: string | null;
  area_sq_km: number | null;
  is_active: number;
  created_at: string;
  updated_at: string;
  employee_count?: number;
}

export interface WardBoundaryPoint {
  id: string;
  ward_id: string;
  sequence_order: number;
  latitude: number;
  longitude: number;
  created_at: string;
}

export class WardRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async findAll(): Promise<Ward[]> {
    return await this.connection.query<Ward>(
      `SELECT w.*,
         (SELECT COUNT(*) FROM employee_ward_assignments ewa
          WHERE ewa.ward_id = w.id AND ewa.is_active = 1) AS employee_count
       FROM wards w
       ORDER BY w.ward_number ASC`
    );
  }

  async findById(id: string): Promise<Ward | null> {
    return await this.connection.queryOne<Ward>(
      'SELECT * FROM wards WHERE id = $1',
      [id]
    );
  }

  async findByNumber(wardNumber: number): Promise<Ward | null> {
    return await this.connection.queryOne<Ward>(
      'SELECT * FROM wards WHERE ward_number = $1',
      [wardNumber]
    );
  }

  async getBoundaryPoints(wardId: string): Promise<WardBoundaryPoint[]> {
    return await this.connection.query<WardBoundaryPoint>(
      `SELECT * FROM ward_boundary_points
       WHERE ward_id = $1
       ORDER BY sequence_order ASC`,
      [wardId]
    );
  }

  async getBoundaryCoordinates(wardId: string): Promise<LatLng[]> {
    const points = await this.getBoundaryPoints(wardId);
    return points.map((p) => ({
      lat: Number(p.latitude),
      lng: Number(p.longitude),
    }));
  }

  async create(data: {
    wardNumber: number;
    name: string;
    description?: string;
    areaSqKm?: number;
    boundaryPoints?: LatLng[];
  }): Promise<Ward> {
    const wardId = uuidv4();
    const now = new Date().toISOString();

    return await this.connection.transaction(async (trx) => {
      await trx.execute(
        `INSERT INTO wards (id, ward_number, name, description, area_sq_km, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $6)`,
        [wardId, data.wardNumber, data.name, data.description || null, data.areaSqKm || null, now]
      );

      if (data.boundaryPoints && data.boundaryPoints.length > 0) {
        for (let i = 0; i < data.boundaryPoints.length; i++) {
          const bpId = uuidv4();
          await trx.execute(
            `INSERT INTO ward_boundary_points (id, ward_id, sequence_order, latitude, longitude, created_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [bpId, wardId, i + 1, data.boundaryPoints[i].lat, data.boundaryPoints[i].lng, now]
          );
        }
      }

      return (await trx.queryOne<Ward>('SELECT * FROM wards WHERE id = $1', [wardId]))!;
    });
  }

  async updateBoundary(wardId: string, boundaryPoints: LatLng[]): Promise<void> {
    const now = new Date().toISOString();

    await this.connection.transaction(async (trx) => {
      await trx.execute('DELETE FROM ward_boundary_points WHERE ward_id = $1', [wardId]);

      for (let i = 0; i < boundaryPoints.length; i++) {
        const bpId = uuidv4();
        await trx.execute(
          `INSERT INTO ward_boundary_points (id, ward_id, sequence_order, latitude, longitude, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [bpId, wardId, i + 1, boundaryPoints[i].lat, boundaryPoints[i].lng, now]
        );
      }

      await trx.execute('UPDATE wards SET updated_at = $1 WHERE id = $2', [now, wardId]);
    });
  }
}

export const wardRepository = new WardRepository();
