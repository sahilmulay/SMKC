import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';
import { LatLng } from '../utils/geo';

export type BoundaryDatasetStatus =
  | 'DRAFT_POSITION_UNVERIFIED'
  | 'VERIFIED'
  | 'ACTIVE'
  | 'RETIRED';

export interface BoundaryDataset {
  id: string;
  name: string;
  source_filename: string;
  source_checksum: string;
  crs: string;
  status: BoundaryDatasetStatus;
  positional_accuracy_meters: number;
  approved_by: string | null;
  approved_at: string | null;
  metadata_json: string | null;
  created_at: string;
}

export interface Ward {
  id: string;
  ward_number: number;
  name: string;
  locality: string | null;
  description: string | null;
  area_sq_km: number | null;
  population: number | null;
  sc_pop: number | null;
  st_pop: number | null;
  is_active: number;
  created_at: string;
  updated_at: string;
  employee_count?: number;
}

export interface WardBoundary {
  id: string;
  ward_id: string;
  boundary_dataset_id: string;
  geojson_geometry: string;
  area_km2: number | null;
  population: number | null;
  sc_pop: number | null;
  st_pop: number | null;
  locality: string | null;
  created_at: string;
}

export interface WardBoundaryPoint {
  id: string;
  boundary_dataset_id: string;
  ward_id: string;
  ring_index: number;
  sequence_no: number;
  latitude: number;
  longitude: number;
  created_at: string;
}

export class WardRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  // --------------------------------------------------------------------------
  // Boundary Dataset Methods
  // --------------------------------------------------------------------------

  async getActiveDataset(): Promise<BoundaryDataset | null> {
    return await this.connection.queryOne<BoundaryDataset>(
      "SELECT * FROM boundary_datasets WHERE status = 'ACTIVE' LIMIT 1"
    );
  }

  async getLatestDataset(): Promise<BoundaryDataset | null> {
    // Prefer unretired datasets (ACTIVE, VERIFIED, or DRAFT_POSITION_UNVERIFIED)
    const nonRetired = await this.connection.queryOne<BoundaryDataset>(
      "SELECT * FROM boundary_datasets WHERE status != 'RETIRED' ORDER BY created_at DESC LIMIT 1"
    );
    if (nonRetired) return nonRetired;

    return await this.connection.queryOne<BoundaryDataset>(
      'SELECT * FROM boundary_datasets ORDER BY created_at DESC LIMIT 1'
    );
  }

  async getAllDatasets(): Promise<BoundaryDataset[]> {
    return await this.connection.query<BoundaryDataset>(
      'SELECT * FROM boundary_datasets ORDER BY created_at DESC'
    );
  }

  async getDatasetById(id: string): Promise<BoundaryDataset | null> {
    return await this.connection.queryOne<BoundaryDataset>(
      'SELECT * FROM boundary_datasets WHERE id = $1',
      [id]
    );
  }

  async findByChecksum(checksum: string): Promise<BoundaryDataset | null> {
    return await this.connection.queryOne<BoundaryDataset>(
      'SELECT * FROM boundary_datasets WHERE source_checksum = $1 ORDER BY created_at DESC LIMIT 1',
      [checksum]
    );
  }

  async createDataset(dataset: {
    id: string;
    name: string;
    sourceFilename: string;
    sourceChecksum: string;
    crs: string;
    status: BoundaryDatasetStatus;
    positionalAccuracyMeters: number;
    approvedBy?: string | null;
    approvedAt?: string | null;
    metadataJson?: string | null;
  }): Promise<BoundaryDataset> {
    const now = new Date().toISOString();
    await this.connection.execute(
      `INSERT INTO boundary_datasets 
        (id, name, source_filename, source_checksum, crs, status, positional_accuracy_meters, approved_by, approved_at, metadata_json, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        dataset.id,
        dataset.name,
        dataset.sourceFilename,
        dataset.sourceChecksum,
        dataset.crs,
        dataset.status,
        dataset.positionalAccuracyMeters,
        dataset.approvedBy || null,
        dataset.approvedAt || null,
        dataset.metadataJson || null,
        now,
      ]
    );

    return (await this.getDatasetById(dataset.id))!;
  }

  async updateDatasetStatus(
    datasetId: string,
    status: BoundaryDatasetStatus,
    approvedByUserId?: string,
    approvedAt?: string,
    notes?: string
  ): Promise<void> {
    if (approvedByUserId && approvedAt) {
      await this.connection.execute(
        `UPDATE boundary_datasets 
         SET status = $1, approved_by = $2, approved_at = $3
         WHERE id = $4`,
        [status, approvedByUserId, approvedAt, datasetId]
      );
    } else {
      await this.connection.execute(
        `UPDATE boundary_datasets 
         SET status = $1
         WHERE id = $2`,
        [status, datasetId]
      );
    }
  }

  async activateDataset(datasetId: string, approvedByUserId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.connection.transaction(async (trx) => {
      // Retire current active dataset(s)
      await trx.execute(
        "UPDATE boundary_datasets SET status = 'RETIRED' WHERE status = 'ACTIVE'"
      );

      // Activate target dataset atomically with approver verification
      await trx.execute(
        `UPDATE boundary_datasets 
         SET status = 'ACTIVE', approved_by = $1, approved_at = $2
         WHERE id = $3`,
        [approvedByUserId, now, datasetId]
      );
    });
  }

  // --------------------------------------------------------------------------
  // Ward Master Data Methods
  // --------------------------------------------------------------------------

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

  async getBoundaryPoints(
    wardId: string,
    datasetId?: string
  ): Promise<WardBoundaryPoint[]> {
    let targetDatasetId = datasetId;
    if (!targetDatasetId) {
      const active = await this.getActiveDataset();
      targetDatasetId = active ? active.id : (await this.getLatestDataset())?.id;
    }

    if (!targetDatasetId) {
      return [];
    }

    return await this.connection.query<WardBoundaryPoint>(
      `SELECT * FROM ward_boundary_points
       WHERE ward_id = $1 AND boundary_dataset_id = $2
       ORDER BY ring_index ASC, sequence_no ASC`,
      [wardId, targetDatasetId]
    );
  }

  async getBoundaryCoordinates(
    wardId: string,
    datasetId?: string
  ): Promise<LatLng[]> {
    const points = await this.getBoundaryPoints(wardId, datasetId);
    return points.map((p) => ({
      lat: Number(p.latitude),
      lng: Number(p.longitude),
    }));
  }

  async getWardBoundaryRecord(
    wardId: string,
    datasetId?: string
  ): Promise<WardBoundary | null> {
    let targetDatasetId = datasetId;
    if (!targetDatasetId) {
      const active = await this.getActiveDataset();
      targetDatasetId = active ? active.id : (await this.getLatestDataset())?.id;
    }

    if (!targetDatasetId) return null;

    return await this.connection.queryOne<WardBoundary>(
      `SELECT * FROM ward_boundaries 
       WHERE ward_id = $1 AND boundary_dataset_id = $2`,
      [wardId, targetDatasetId]
    );
  }

  async getAllBoundariesForDataset(datasetId: string): Promise<WardBoundary[]> {
    return await this.connection.query<WardBoundary>(
      `SELECT wb.*, w.ward_number, w.name as ward_name
       FROM ward_boundaries wb
       JOIN wards w ON wb.ward_id = w.id
       WHERE wb.boundary_dataset_id = $1
       ORDER BY w.ward_number ASC`,
      [datasetId]
    );
  }

  async create(data: {
    wardNumber: number;
    name: string;
    description?: string;
    locality?: string;
    areaSqKm?: number;
    population?: number;
    scPop?: number;
    stPop?: number;
    boundaryPoints?: LatLng[];
  }): Promise<Ward> {
    const wardId = uuidv4();
    const now = new Date().toISOString();

    return await this.connection.transaction(async (trx) => {
      await trx.execute(
        `INSERT INTO wards (id, ward_number, name, locality, description, area_sq_km, population, sc_pop, st_pop, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, $10, $10)`,
        [
          wardId,
          data.wardNumber,
          data.name,
          data.locality || null,
          data.description || null,
          data.areaSqKm || null,
          data.population || null,
          data.scPop || null,
          data.stPop || null,
          now,
        ]
      );

      return (await trx.queryOne<Ward>('SELECT * FROM wards WHERE id = $1', [wardId]))!;
    });
  }

  async updateBoundary(
    wardId: string,
    boundaryPoints: LatLng[],
    datasetId?: string
  ): Promise<void> {
    // Defect 3 Enforcement: Boundary datasets are immutable once created.
    // In-place mutation of boundary points is strictly prohibited.
    throw new Error(
      'Boundary datasets are immutable once created. Direct mutation of boundary points is prohibited. A new dataset version must be created.'
    );
  }
}

export const wardRepository = new WardRepository();
