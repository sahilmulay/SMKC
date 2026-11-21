import bcrypt from 'bcryptjs';
import { db } from '../database/db';
import { employeeRepository, EmployeeWithDetails } from '../repositories/employeeRepository';
import { userRepository } from '../repositories/userRepository';
import { assignmentRepository, WardAssignment } from '../repositories/assignmentRepository';
import { wardRepository } from '../repositories/wardRepository';
import { departmentRepository } from '../repositories/departmentRepository';
import { auditRepository } from '../repositories/auditRepository';
import { config } from '../config';
import { AppError } from '../utils/errors';

export class EmployeeService {
  async listEmployees(filters?: { departmentId?: string; wardId?: string; status?: string }): Promise<EmployeeWithDetails[]> {
    return await employeeRepository.findAll(filters);
  }

  async getEmployee(id: string): Promise<EmployeeWithDetails> {
    const emp = await employeeRepository.findById(id);
    if (!emp) throw AppError.notFound(`Employee with ID ${id} not found`);
    return emp;
  }

  async createEmployee(
    data: {
      username: string;
      email: string;
      password: string;
      employeeCode: string;
      firstName: string;
      lastName: string;
      designation: string;
      departmentId: string;
      wardId: string;
      phone: string;
    },
    createdByUserId: string
  ): Promise<EmployeeWithDetails> {
    // 1. Verify uniqueness
    const existingUser = await userRepository.findByUsername(data.username);
    if (existingUser) throw AppError.conflict('Username already exists');

    const existingEmail = await userRepository.findByEmail(data.email);
    if (existingEmail) throw AppError.conflict('Email already registered');

    const existingCode = await employeeRepository.findByCode(data.employeeCode);
    if (existingCode) throw AppError.conflict('Employee code already exists');

    // 2. Validate department and ward
    const dept = await departmentRepository.findById(data.departmentId);
    if (!dept) throw AppError.notFound('Selected department does not exist');

    const ward = await wardRepository.findById(data.wardId);
    if (!ward) throw AppError.notFound('Selected ward does not exist');

    const passwordHash = await bcrypt.hash(data.password, config.bcrypt.saltRounds);

    return await db.transaction(async (trx) => {
      // Create user
      const user = await userRepository.createUser({
        username: data.username,
        email: data.email,
        passwordHash,
        fullName: `${data.firstName} ${data.lastName}`,
        phone: data.phone,
      });

      // Assign FIELD_EMPLOYEE role
      await userRepository.assignRole(user.id, 'FIELD_EMPLOYEE');

      // Create employee
      const employee = await employeeRepository.create({
        userId: user.id,
        employeeCode: data.employeeCode,
        firstName: data.firstName,
        lastName: data.lastName,
        designation: data.designation,
        departmentId: data.departmentId,
        phone: data.phone,
      });

      // Assign permanent ward
      await assignmentRepository.transferPermanentWard(
        employee.id,
        data.wardId,
        createdByUserId,
        'Initial permanent municipal ward assignment'
      );

      // Audit log
      await auditRepository.createAuditLog({
        userId: createdByUserId,
        action: 'EMPLOYEE_CREATED',
        entityType: 'EMPLOYEE',
        entityId: employee.id,
        newValues: {
          employeeCode: employee.employee_code,
          name: employee.full_name,
          department: dept.name,
          ward: ward.name,
        },
      });

      return (await employeeRepository.findById(employee.id))!;
    });
  }

  async updateEmployee(
    id: string,
    data: {
      firstName?: string;
      lastName?: string;
      designation?: string;
      departmentId?: string;
      phone?: string;
      status?: string;
    },
    updatedByUserId: string
  ): Promise<EmployeeWithDetails> {
    const existing = await this.getEmployee(id);

    const updated = await employeeRepository.update(id, data);
    if (!updated) throw AppError.notFound('Employee not found');

    await auditRepository.createAuditLog({
      userId: updatedByUserId,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'EMPLOYEE',
      entityId: id,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  }

  async transferPermanentWard(
    employeeId: string,
    targetWardId: string,
    assignedByUserId: string,
    notes?: string
  ): Promise<WardAssignment> {
    const employee = await this.getEmployee(employeeId);
    const ward = await wardRepository.findById(targetWardId);
    if (!ward) throw AppError.notFound(`Target ward with ID ${targetWardId} not found`);

    if (employee.ward_id === targetWardId) {
      throw AppError.badRequest('Employee is already permanently assigned to this ward');
    }

    const newAssignment = await assignmentRepository.transferPermanentWard(
      employeeId,
      targetWardId,
      assignedByUserId,
      notes
    );

    await auditRepository.createAuditLog({
      userId: assignedByUserId,
      action: 'PERMANENT_WARD_TRANSFERRED',
      entityType: 'EMPLOYEE_WARD_ASSIGNMENT',
      entityId: newAssignment.id,
      oldValues: {
        previousWardId: employee.ward_id,
        previousWardNumber: employee.ward_number,
      },
      newValues: {
        newWardId: targetWardId,
        newWardNumber: ward.ward_number,
        notes,
      },
    });

    return newAssignment;
  }

  async getAssignmentHistory(employeeId: string): Promise<WardAssignment[]> {
    await this.getEmployee(employeeId); // verify exists
    return await assignmentRepository.getAssignmentHistory(employeeId);
  }
}

export const employeeService = new EmployeeService();
