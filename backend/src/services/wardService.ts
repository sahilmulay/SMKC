import { wardRepository, Ward, WardBoundaryPoint } from '../repositories/wardRepository';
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

  async createWard(
    data: {
      wardNumber: number;
      name: string;
      description?: string;
      areaSqKm?: number;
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
    const ward = await wardRepository.findById(wardId);
    if (!ward) throw AppError.notFound(`Ward with ID ${wardId} not found`);

    if (boundaryPoints.length < 3) {
      throw AppError.badRequest('A polygon must contain at least 3 vertices to form an enclosed boundary');
    }

    await wardRepository.updateBoundary(wardId, boundaryPoints);

    await auditRepository.createAuditLog({
      userId: updatedByUserId,
      action: 'WARD_BOUNDARY_UPDATED',
      entityType: 'WARD',
      entityId: wardId,
      newValues: { vertexCount: boundaryPoints.length },
    });

    return {
      message: 'Ward polygon boundary successfully updated',
      vertexCount: boundaryPoints.length,
    };
  }
}

export const wardService = new WardService();
