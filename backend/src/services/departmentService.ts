import { departmentRepository, Department } from '../repositories/departmentRepository';
import { auditRepository } from '../repositories/auditRepository';
import { AppError } from '../utils/errors';

export class DepartmentService {
  async listDepartments(): Promise<Department[]> {
    return await departmentRepository.findAll();
  }

  async getDepartment(id: string): Promise<Department> {
    const dept = await departmentRepository.findById(id);
    if (!dept) throw AppError.notFound(`Department with ID ${id} not found`);
    return dept;
  }

  async createDepartment(
    data: { code: string; name: string; description?: string },
    createdByUserId: string
  ): Promise<Department> {
    const existing = await departmentRepository.findByCode(data.code);
    if (existing) {
      throw AppError.conflict(`Department code ${data.code} already exists`);
    }

    const created = await departmentRepository.create(data);

    await auditRepository.createAuditLog({
      userId: createdByUserId,
      action: 'DEPARTMENT_CREATED',
      entityType: 'DEPARTMENT',
      entityId: created.id,
      newValues: data,
    });

    return created;
  }

  async updateDepartment(
    id: string,
    data: { name?: string; description?: string; isActive?: number },
    updatedByUserId: string
  ): Promise<Department> {
    const existing = await this.getDepartment(id);

    const updated = await departmentRepository.update(id, {
      name: data.name,
      description: data.description,
      is_active: data.isActive,
    });
    if (!updated) throw AppError.notFound('Department not found');

    await auditRepository.createAuditLog({
      userId: updatedByUserId,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'DEPARTMENT',
      entityId: id,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  }
}

export const departmentService = new DepartmentService();
