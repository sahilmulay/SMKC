import { trackingRepository, LocationPoint, GeofenceEvent, LiveTrackingStatus } from '../repositories/trackingRepository';
import { assignmentRepository } from '../repositories/assignmentRepository';
import { wardRepository } from '../repositories/wardRepository';
import { wardService } from './wardService';
import { auditRepository } from '../repositories/auditRepository';
import { evaluateGeofenceStatus, GeofenceStatus } from '../utils/geo';
import { getIstDateString } from '../utils/istDate';
import { config } from '../config';
import { AppError } from '../utils/errors';

export class TrackingService {
  /**
   * Continuous Location Batch Ingestion:
   * Processes 5-minute periodic updates (or batches recovered from offline queue).
   * Evaluates geofencing and state transitions (EXITED_WARD / RE_ENTERED_WARD).
   */
  async ingestLocationBatch(
    employeeId: string,
    points: Array<{
      id?: string;
      latitude: number;
      longitude: number;
      accuracy: number;
      timestamp: string;
      isMock?: boolean;
    }>
  ): Promise<{
    ingestedCount: number;
    skippedDuplicates: number;
    currentGeofenceStatus: GeofenceStatus;
    eventsTriggered: number;
  }> {
    const session = await trackingRepository.findActiveSession(employeeId);
    if (!session) {
      throw AppError.badRequest('No active tracking session found for this employee', 'NO_ACTIVE_TRACKING_SESSION');
    }

    const assignment = await assignmentRepository.getActiveAssignment(employeeId);
    if (!assignment) {
      throw AppError.badRequest('Employee has no active permanent ward assignment');
    }

    const boundaryEval = await wardService.getWardBoundaryForEvaluation(assignment.ward_id);

    // Fetch the most recent recorded location to detect state transitions
    const lastPoint = await trackingRepository.getLatestLocation(session.id);
    let previousStatus: GeofenceStatus = (lastPoint?.geofence_status as GeofenceStatus) || 'INSIDE_WARD';

    const preparedBatch: any[] = [];
    let eventsCount = 0;
    let latestStatus: GeofenceStatus = previousStatus;

    // Sort batch points by chronological device timestamp and reject future clock skew (>5 min)
    const maxAllowedMs = Date.now() + 5 * 60 * 1000;
    for (const p of points) {
      const ts = Date.parse(p.timestamp);
      if (Number.isNaN(ts) || ts > maxAllowedMs) {
        throw AppError.badRequest(
          'Location batch contains an invalid or future device timestamp',
          'CLOCK_SKEW_REJECTED'
        );
      }
    }

    const sortedPoints = [...points].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    for (const p of sortedPoints) {
      if (!boundaryEval.isEnforceable || boundaryEval.dataset?.status !== 'ACTIVE') {
        // GEOFENCE ENGINE GATE:
        // Draft / unverified boundaries cannot create geofence violations or exit alerts.
        latestStatus = 'BOUNDARY_PENDING_VERIFICATION';
      } else {
        const evaluation = evaluateGeofenceStatus(
          { lat: p.latitude, lng: p.longitude },
          boundaryEval.points,
          p.accuracy,
          config.tracking.geofenceToleranceMeters
        );

        latestStatus = evaluation.status;

        // Geofence State Machine: Detect Boundary Transitions
        if (previousStatus === 'INSIDE_WARD' && latestStatus === 'OUTSIDE_WARD') {
          // Employee left the assigned ward
          await trackingRepository.recordGeofenceEvent({
            trackingSessionId: session.id,
            employeeId,
            wardId: assignment.ward_id,
            eventType: 'EXITED_WARD',
            eventTimestamp: p.timestamp,
            latitude: p.latitude,
            longitude: p.longitude,
            accuracy: p.accuracy,
            boundaryDatasetId: boundaryEval.dataset?.id || null,
          });
          eventsCount++;
          previousStatus = 'OUTSIDE_WARD';
        } else if (previousStatus === 'OUTSIDE_WARD' && latestStatus === 'INSIDE_WARD') {
          // Employee returned to the assigned ward
          await trackingRepository.recordGeofenceEvent({
            trackingSessionId: session.id,
            employeeId,
            wardId: assignment.ward_id,
            eventType: 'RE_ENTERED_WARD',
            eventTimestamp: p.timestamp,
            latitude: p.latitude,
            longitude: p.longitude,
            accuracy: p.accuracy,
            boundaryDatasetId: boundaryEval.dataset?.id || null,
          });
          eventsCount++;
          previousStatus = 'INSIDE_WARD';
        }
      }

      preparedBatch.push({
        id: p.id,
        trackingSessionId: session.id,
        employeeId,
        attendanceId: session.attendance_id,
        latitude: p.latitude,
        longitude: p.longitude,
        accuracy: p.accuracy,
        deviceTimestamp: p.timestamp,
        geofenceStatus: latestStatus,
        isMock: p.isMock ? 1 : 0,
        syncStatus: 'SYNCED',
      });
    }

    const ingested = await trackingRepository.insertBatch(preparedBatch);

    const mockCount = preparedBatch.filter((p) => p.isMock === 1).length;
    if (mockCount > 0) {
      await auditRepository.createAuditLog({
        userId: null,
        action: 'SPOOFING_MOCK_GPS_DETECTED',
        entityType: 'TRACKING_SESSION',
        entityId: session.id,
        newValues: { employeeId, mockPointCount: mockCount },
      });
    }

    return {
      ingestedCount: ingested,
      skippedDuplicates: Math.max(0, preparedBatch.length - ingested),
      currentGeofenceStatus: latestStatus,
      eventsTriggered: eventsCount,
    };
  }

  async getLiveMap(filters?: { wardId?: string; departmentId?: string }): Promise<LiveTrackingStatus[]> {
    return await trackingRepository.getLiveTracking(filters);
  }

  async getTrail(employeeId: string, dateStr?: string): Promise<LocationPoint[]> {
    const targetDate = dateStr || getIstDateString();
    return await trackingRepository.getTrail(employeeId, targetDate);
  }

  async getGeofenceEvents(filters?: { employeeId?: string; wardId?: string; wardIds?: string[]; resolved?: number }): Promise<GeofenceEvent[]> {
    return await trackingRepository.getGeofenceEvents(filters);
  }

  async reviewGeofenceEvent(
    eventId: string,
    reviewedByUserId: string,
    notes: string
  ): Promise<GeofenceEvent> {
    const reviewed = await trackingRepository.reviewGeofenceEvent(eventId, reviewedByUserId, notes);
    if (!reviewed) throw AppError.notFound('Geofence event not found');

    await auditRepository.createAuditLog({
      userId: reviewedByUserId,
      action: 'GEOFENCE_EVENT_RESOLVED',
      entityType: 'GEOFENCE_EVENT',
      entityId: eventId,
      newValues: { notes, reviewerId: reviewedByUserId },
    });

    return reviewed;
  }
}

export const trackingService = new TrackingService();
