import { attendanceRepository, AttendanceRecord } from '../repositories/attendanceRepository';
import { assignmentRepository } from '../repositories/assignmentRepository';
import { wardRepository } from '../repositories/wardRepository';
import { employeeRepository } from '../repositories/employeeRepository';
import { photoStorageService } from './photoStorageService';
import { auditRepository } from '../repositories/auditRepository';
import { evaluateGeofenceStatus } from '../utils/geo';
import { config } from '../config';
import { AppError } from '../utils/errors';

export class AttendanceService {
  /**
   * Check-in workflow:
   * 1. Validates employee profile and active permanent ward assignment.
   * 2. Checks single-shift rule for today.
   * 3. Validates GPS accuracy and evaluates point against assigned ward polygon.
   * 4. Stores live camera photograph with SHA-256 integrity hash.
   * 5. Atomically creates attendance record and starts continuous tracking session.
   */
  async checkIn(params: {
    employeeId: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    photoBuffer: Buffer;
    photoMimeType: string;
    deviceTimestamp?: string;
    idempotencyKey?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<AttendanceRecord> {
    const employee = await employeeRepository.findById(params.employeeId);
    if (!employee) {
      throw AppError.notFound('Employee profile not found');
    }

    const assignment = await assignmentRepository.getActiveAssignment(params.employeeId);
    if (!assignment) {
      throw AppError.badRequest(
        'Employee has no active permanent municipal ward assignment. Please contact SMKC administration.',
        'NO_ACTIVE_WARD_ASSIGNMENT'
      );
    }

    const todayDateStr = new Date().toISOString().split('T')[0];

    // Idempotency check: verify if already checked in today
    const existingToday = await attendanceRepository.findTodayAttendance(params.employeeId, todayDateStr);
    if (existingToday) {
      if (existingToday.check_in_time) {
        // Already checked in today
        return existingToday;
      }
    }

    // Evaluate ward geofence
    const wardPolygon = await wardRepository.getBoundaryCoordinates(assignment.ward_id);
    const geofenceResult = evaluateGeofenceStatus(
      { lat: params.latitude, lng: params.longitude },
      wardPolygon,
      params.accuracy,
      config.tracking.geofenceToleranceMeters,
      config.tracking.minAccuracyMeters * 2
    );

    // Save selfie photograph
    const photo = await photoStorageService.savePhoto(params.photoBuffer, params.photoMimeType);

    const checkInTimestamp = params.deviceTimestamp || new Date().toISOString();

    const attendance = await attendanceRepository.createCheckIn({
      employeeId: params.employeeId,
      wardId: assignment.ward_id,
      attendanceDate: todayDateStr,
      checkInTime: checkInTimestamp,
      latitude: params.latitude,
      longitude: params.longitude,
      accuracy: params.accuracy,
      checkInStatus: geofenceResult.status,
      photo,
    });

    await auditRepository.createAuditLog({
      userId: employee.user_id,
      action: 'ATTENDANCE_CHECK_IN',
      entityType: 'ATTENDANCE',
      entityId: attendance.id,
      newValues: {
        wardNumber: assignment.ward_number,
        wardName: assignment.ward_name,
        checkInStatus: geofenceResult.status,
        coordinates: `${params.latitude}, ${params.longitude}`,
        accuracy: params.accuracy,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    return attendance;
  }

  /**
   * Check-out workflow:
   * 1. Validates active attendance and tracking session.
   * 2. Evaluates checkout GPS coordinates against assigned ward.
   * 3. Calculates total duty minutes.
   * 4. Stores checkout photograph.
   * 5. Atomically terminates tracking session and updates attendance record.
   */
  async checkOut(params: {
    employeeId: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    photoBuffer: Buffer;
    photoMimeType: string;
    deviceTimestamp?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<AttendanceRecord> {
    const employee = await employeeRepository.findById(params.employeeId);
    if (!employee) throw AppError.notFound('Employee profile not found');

    const todayDateStr = new Date().toISOString().split('T')[0];
    const attendance = await attendanceRepository.findTodayAttendance(params.employeeId, todayDateStr);

    if (!attendance) {
      throw AppError.badRequest('No active attendance record found for today to check out from', 'NO_CHECK_IN_FOUND');
    }

    if (attendance.check_out_time) {
      throw AppError.badRequest('Employee has already checked out for today', 'ALREADY_CHECKED_OUT');
    }

    const assignment = await assignmentRepository.getActiveAssignment(params.employeeId);
    const wardPolygon = assignment
      ? await wardRepository.getBoundaryCoordinates(assignment.ward_id)
      : [];

    const geofenceResult = evaluateGeofenceStatus(
      { lat: params.latitude, lng: params.longitude },
      wardPolygon,
      params.accuracy,
      config.tracking.geofenceToleranceMeters
    );

    const checkOutTimestamp = params.deviceTimestamp || new Date().toISOString();
    const checkInMs = new Date(attendance.check_in_time).getTime();
    const checkOutMs = new Date(checkOutTimestamp).getTime();
    const totalDutyMinutes = Math.max(0, Math.round((checkOutMs - checkInMs) / (1000 * 60)));

    const photo = await photoStorageService.savePhoto(params.photoBuffer, params.photoMimeType);

    const updated = await attendanceRepository.createCheckOut({
      attendanceId: attendance.id,
      checkOutTime: checkOutTimestamp,
      latitude: params.latitude,
      longitude: params.longitude,
      accuracy: params.accuracy,
      checkOutStatus: geofenceResult.status,
      totalDutyMinutes,
      photo,
    });

    await auditRepository.createAuditLog({
      userId: employee.user_id,
      action: 'ATTENDANCE_CHECK_OUT',
      entityType: 'ATTENDANCE',
      entityId: attendance.id,
      newValues: {
        totalDutyMinutes,
        checkOutStatus: geofenceResult.status,
        coordinates: `${params.latitude}, ${params.longitude}`,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    return updated;
  }

  async getTodayStatus(employeeId: string): Promise<{
    status: 'NOT_CHECKED_IN' | 'PRESENT_TRACKING' | 'CHECKED_OUT';
    attendance: AttendanceRecord | null;
  }> {
    const todayDateStr = new Date().toISOString().split('T')[0];
    const attendance = await attendanceRepository.findTodayAttendance(employeeId, todayDateStr);

    if (!attendance) {
      return { status: 'NOT_CHECKED_IN', attendance: null };
    }

    if (attendance.check_out_time) {
      return { status: 'CHECKED_OUT', attendance };
    }

    return { status: 'PRESENT_TRACKING', attendance };
  }

  async getHistory(filters: {
    employeeId?: string;
    wardId?: string;
    departmentId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<AttendanceRecord[]> {
    return await attendanceRepository.findHistory(filters);
  }
}

export const attendanceService = new AttendanceService();
