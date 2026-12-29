import { attendanceRepository, AttendanceRecord } from '../repositories/attendanceRepository';
import { assignmentRepository } from '../repositories/assignmentRepository';
import { wardRepository } from '../repositories/wardRepository';
import { wardService } from './wardService';
import { employeeRepository } from '../repositories/employeeRepository';
import { photoStorageService } from './photoStorageService';
import { auditRepository } from '../repositories/auditRepository';
import { evaluateGeofenceStatus, GeofenceStatus } from '../utils/geo';
import { getIstDateString, evaluatePunctuality } from '../utils/istDate';
import { config } from '../config';
import { AppError } from '../utils/errors';

const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MAX_PAST_OFFLINE_MS = 24 * 60 * 60 * 1000;

function validateDeviceTimestamp(raw?: string): string {
  if (!raw) return new Date().toISOString();
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    throw AppError.badRequest('Invalid deviceTimestamp format', 'INVALID_DEVICE_TIMESTAMP');
  }
  const now = Date.now();
  if (parsed - now > MAX_FUTURE_SKEW_MS || now - parsed > MAX_PAST_OFFLINE_MS) {
    throw AppError.badRequest(
      'Device clock differs significantly from server time. Sync phone time and retry.',
      'CLOCK_SKEW_REJECTED'
    );
  }
  return new Date(parsed).toISOString();
}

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
    isMock?: boolean;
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

    const checkInTimestamp = validateDeviceTimestamp(params.deviceTimestamp);
    const todayDateStr = getIstDateString(checkInTimestamp);

    // Idempotency check: if currently checked in (active shift), return it.
    // In non-production testing mode, allow starting a new shift after check-out.
    const existingToday = await attendanceRepository.findTodayAttendance(params.employeeId, todayDateStr);
    if (existingToday && existingToday.check_in_time) {
      if (!existingToday.check_out_time || config.isProduction) {
        return existingToday;
      }
    }

    // Evaluate ward geofence with boundary versioning check
    const boundaryEval = await wardService.getWardBoundaryForEvaluation(assignment.ward_id);

    let checkInStatus: GeofenceStatus;

    if (!boundaryEval.isEnforceable || !boundaryEval.dataset || boundaryEval.dataset.status !== 'ACTIVE') {
      // DRAFT_POSITION_UNVERIFIED or pending verification: cannot determine attendance or penalty
      checkInStatus = 'BOUNDARY_PENDING_VERIFICATION';
    } else {
      const geofenceResult = evaluateGeofenceStatus(
        { lat: params.latitude, lng: params.longitude },
        boundaryEval.points,
        params.accuracy,
        config.tracking.geofenceToleranceMeters,
        config.tracking.minAccuracyMeters * 2
      );
      checkInStatus = geofenceResult.status;
    }

    // Save selfie photograph
    const photo = await photoStorageService.savePhoto(params.photoBuffer, params.photoMimeType);

    const punctuality = evaluatePunctuality(
      checkInTimestamp,
      config.tracking.shiftStartTime,
      config.tracking.gracePeriodMinutes
    );

    const attendance = await attendanceRepository.createCheckIn({
      employeeId: params.employeeId,
      wardId: assignment.ward_id,
      attendanceDate: todayDateStr,
      checkInTime: checkInTimestamp,
      latitude: params.latitude,
      longitude: params.longitude,
      accuracy: params.accuracy,
      checkInStatus,
      boundaryDatasetId: boundaryEval.dataset?.id || null,
      shiftStartTime: punctuality.shiftStartTime,
      gracePeriodMinutes: punctuality.gracePeriodMinutes,
      punctualityStatus: punctuality.punctualityStatus,
      lateMinutes: punctuality.lateMinutes,
      photo,
    });

    await auditRepository.createAuditLog({
      userId: employee.user_id,
      action: params.isMock ? 'SPOOFING_MOCK_GPS_DETECTED' : 'ATTENDANCE_CHECK_IN',
      entityType: 'ATTENDANCE',
      entityId: attendance.id,
      newValues: {
        wardNumber: assignment.ward_number,
        wardName: assignment.ward_name,
        checkInStatus: checkInStatus,
        coordinates: `${params.latitude}, ${params.longitude}`,
        accuracy: params.accuracy,
        isMock: Boolean(params.isMock),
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
    isMock?: boolean;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<AttendanceRecord> {
    const employee = await employeeRepository.findById(params.employeeId);
    if (!employee) throw AppError.notFound('Employee profile not found');

    const todayDateStr = getIstDateString();
    const attendance = await attendanceRepository.findTodayAttendance(params.employeeId, todayDateStr);

    if (!attendance) {
      throw AppError.badRequest('No active attendance record found for today to check out from', 'NO_CHECK_IN_FOUND');
    }

    if (attendance.check_out_time) {
      throw AppError.badRequest('Employee has already checked out for today', 'ALREADY_CHECKED_OUT');
    }

    const assignment = await assignmentRepository.getActiveAssignment(params.employeeId);
    let checkOutStatus: GeofenceStatus = 'BOUNDARY_PENDING_VERIFICATION';
    if (assignment) {
      const boundaryEval = await wardService.getWardBoundaryForEvaluation(assignment.ward_id);
      if (boundaryEval.isEnforceable && boundaryEval.dataset?.status === 'ACTIVE') {
        const geofenceResult = evaluateGeofenceStatus(
          { lat: params.latitude, lng: params.longitude },
          boundaryEval.points,
          params.accuracy,
          config.tracking.geofenceToleranceMeters
        );
        checkOutStatus = geofenceResult.status;
      }
    }

    const checkOutTimestamp = validateDeviceTimestamp(params.deviceTimestamp);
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
      checkOutStatus,
      totalDutyMinutes,
      photo,
    });

    await auditRepository.createAuditLog({
      userId: employee.user_id,
      action: params.isMock ? 'SPOOFING_MOCK_GPS_DETECTED' : 'ATTENDANCE_CHECK_OUT',
      entityType: 'ATTENDANCE',
      entityId: attendance.id,
      newValues: {
        totalDutyMinutes,
        checkOutStatus: checkOutStatus,
        coordinates: `${params.latitude}, ${params.longitude}`,
        isMock: Boolean(params.isMock),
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
    const todayDateStr = getIstDateString();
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
    wardIds?: string[];
    departmentId?: string;
    startDate?: string;
    endDate?: string;
    subjectType?: 'SUPERVISOR' | 'EMPLOYEE' | 'ALL';
  }): Promise<AttendanceRecord[]> {
    return await attendanceRepository.findHistory(filters);
  }
}

export const attendanceService = new AttendanceService();
