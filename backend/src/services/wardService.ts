import fs from 'fs';
import path from 'path';
import { wardRepository, Ward, BoundaryDataset } from '../repositories/wardRepository';
import { auditRepository } from '../repositories/auditRepository';
import { LatLng } from '../utils/geo';
import { AppError } from '../utils/errors';

export class WardService {
  async listWards(): Promise<Ward[]> {
    return await wardRepository.findAll();
  }

  async getWard(id: string): Promise<Ward & { boundaryPoints: LatLng[] }> {
    const ward = await wardRepository.findById(id);
    if (!ward) throw AppError.notFound(`Ward with ID ${id} not found`);

    const points = await wardRepository.getBoundaryCoordinates(id);
    return {
      ...ward,
      boundaryPoints: points,
    };
  }

  async getWardBoundaryForEvaluation(wardId: string): Promise<{
    dataset: BoundaryDataset | null;
    points: LatLng[];
    isEnforceable: boolean;
  }> {
    // Enforcement rule:
    // Only ACTIVE datasets are enforceable for attendance and violation decisions.
    // If dataset is DRAFT_POSITION_UNVERIFIED or RETIRED or not ACTIVE, isEnforceable = false.
    const activeDataset = await wardRepository.getActiveDataset();
    if (activeDataset && activeDataset.status === 'ACTIVE') {
      const points = await wardRepository.getBoundaryCoordinates(wardId, activeDataset.id);
      return {
        dataset: activeDataset,
        points,
        isEnforceable: true,
      };
    }

    // Fallback to latest dataset (which may be DRAFT_POSITION_UNVERIFIED)
    const latest = await wardRepository.getLatestDataset();
    const points = latest ? await wardRepository.getBoundaryCoordinates(wardId, latest.id) : [];
    return {
      dataset: latest,
      points,
      isEnforceable: false,
    };
  }

  async getGeoJSONFeatureCollection(datasetId?: string): Promise<{
    geojson: any;
    dataset: BoundaryDataset | null;
  }> {
    let dataset: BoundaryDataset | null = null;
    if (datasetId) {
      dataset = await wardRepository.getDatasetById(datasetId);
    } else {
      dataset = (await wardRepository.getActiveDataset()) || (await wardRepository.getLatestDataset());
    }

    if (!dataset) {
      // If database has no dataset yet, read directly from source layer
      const candidatePaths = [
        path.resolve(process.cwd(), 'data/source/SMKC Map/smkc_wards_approx.geojson'),
        path.resolve(process.cwd(), '../data/source/SMKC Map/smkc_wards_approx.geojson'),
        path.resolve(__dirname, '../../../data/source/SMKC Map/smkc_wards_approx.geojson'),
      ];
      const sourcePath = candidatePaths.find((p) => fs.existsSync(p));
      if (sourcePath) {
        const raw = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
        return { geojson: raw, dataset: null };
      }
      return { geojson: { type: 'FeatureCollection', features: [] }, dataset: null };
    }

    const boundaries = await wardRepository.getAllBoundariesForDataset(dataset.id);
    const features = boundaries.map((b: any) => ({
      type: 'Feature',
      id: b.ward_id,
      geometry: JSON.parse(b.geojson_geometry),
      properties: {
        ward_no: b.ward_number,
        ward_name: b.ward_name,
        locality: b.locality,
        population: b.population,
        sc_pop: b.sc_pop,
        st_pop: b.st_pop,
        area_km2: b.area_km2,
      },
    }));

    return {
      geojson: {
        type: 'FeatureCollection',
        dataset: {
          id: dataset.id,
          name: dataset.name,
          status: dataset.status,
          positional_accuracy_meters: dataset.positional_accuracy_meters,
          crs: dataset.crs,
          source_checksum: dataset.source_checksum,
        },
        features,
      },
      dataset,
    };
  }

  async listBoundaryDatasets(): Promise<BoundaryDataset[]> {
    return await wardRepository.getAllDatasets();
  }

  async getBoundaryDataset(id: string): Promise<BoundaryDataset> {
    const dataset = await wardRepository.getDatasetById(id);
    if (!dataset) throw AppError.notFound(`Boundary dataset with ID ${id} not found`);
    return dataset;
  }

  async verifyBoundaryDataset(
    datasetId: string,
    userId: string,
    notes?: string
  ): Promise<BoundaryDataset> {
    const dataset = await wardRepository.getDatasetById(datasetId);
    if (!dataset) throw AppError.notFound(`Boundary dataset with ID ${datasetId} not found`);

    if (dataset.status !== 'DRAFT_POSITION_UNVERIFIED') {
      throw AppError.badRequest(
        `Only datasets with status 'DRAFT_POSITION_UNVERIFIED' can be verified. Current status: ${dataset.status}`
      );
    }

    const now = new Date().toISOString();
    await wardRepository.updateDatasetStatus(datasetId, 'VERIFIED', userId, now, notes);

    await auditRepository.createAuditLog({
      userId,
      action: 'BOUNDARY_DATASET_VERIFIED',
      entityType: 'BOUNDARY_DATASET',
      entityId: datasetId,
      newValues: { status: 'VERIFIED', previousStatus: dataset.status, notes },
    });

    return (await wardRepository.getDatasetById(datasetId))!;
  }

  async activateBoundaryDataset(datasetId: string, userId: string): Promise<BoundaryDataset> {
    const dataset = await wardRepository.getDatasetById(datasetId);
    if (!dataset) throw AppError.notFound(`Boundary dataset with ID ${datasetId} not found`);

    // Strict Defect 2 Enforcement:
    // Reject direct DRAFT_POSITION_UNVERIFIED -> ACTIVE
    if (dataset.status === 'DRAFT_POSITION_UNVERIFIED') {
      throw AppError.badRequest(
        'Cannot activate dataset directly from DRAFT_POSITION_UNVERIFIED. ' +
        'Dataset must first be VERIFIED with documented georeferencing and approval.'
      );
    }

    if (dataset.status !== 'VERIFIED') {
      throw AppError.badRequest(
        `Only VERIFIED datasets can be activated. Current status: ${dataset.status}`
      );
    }

    if (!userId || userId.trim() === '') {
      throw AppError.badRequest('Approver user ID is required to activate a boundary dataset');
    }

    await wardRepository.activateDataset(datasetId, userId);

    await auditRepository.createAuditLog({
      userId,
      action: 'BOUNDARY_DATASET_ACTIVATED',
      entityType: 'BOUNDARY_DATASET',
      entityId: datasetId,
      newValues: { status: 'ACTIVE', previousStatus: dataset.status },
    });

    return (await wardRepository.getDatasetById(datasetId))!;
  }

  async retireBoundaryDataset(datasetId: string, userId: string): Promise<BoundaryDataset> {
    const dataset = await wardRepository.getDatasetById(datasetId);
    if (!dataset) throw AppError.notFound(`Boundary dataset with ID ${datasetId} not found`);

    if (dataset.status === 'RETIRED') {
      throw AppError.badRequest('Boundary dataset is already RETIRED');
    }

    await wardRepository.updateDatasetStatus(datasetId, 'RETIRED');

    await auditRepository.createAuditLog({
      userId,
      action: 'BOUNDARY_DATASET_RETIRED',
      entityType: 'BOUNDARY_DATASET',
      entityId: datasetId,
      newValues: { status: 'RETIRED', previousStatus: dataset.status },
    });

    return (await wardRepository.getDatasetById(datasetId))!;
  }

  async createWard(
    data: {
      wardNumber: number;
      name: string;
      description?: string;
      locality?: string;
      areaSqKm?: number;
      population?: number;
      scPop?: number;
      stPop?: number;
      boundaryPoints: LatLng[];
    },
    createdByUserId: string
  ): Promise<Ward & { boundaryPoints: LatLng[] }> {
    const existing = await wardRepository.findByNumber(data.wardNumber);
    if (existing) {
      throw AppError.conflict(`Ward number ${data.wardNumber} already exists`);
    }

    const created = await wardRepository.create(data);

    await auditRepository.createAuditLog({
      userId: createdByUserId,
      action: 'WARD_CREATED',
      entityType: 'WARD',
      entityId: created.id,
      newValues: data,
    });

    return {
      ...created,
      boundaryPoints: data.boundaryPoints,
    };
  }

  async updateBoundary(
    wardId: string,
    boundaryPoints: LatLng[],
    updatedByUserId: string
  ): Promise<{ message: string; vertexCount: number }> {
    // Defect 3 Enforcement: Direct editing of points on an existing dataset is prohibited.
    throw AppError.badRequest(
      'Boundary datasets are immutable once created. Direct mutation of boundary points is prohibited. ' +
      'A new boundary dataset version must be imported or created to correct ward boundaries.'
    );
  }
}

export const wardService = new WardService();
