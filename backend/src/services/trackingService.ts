import { trackingRepository, LocationPoint, GeofenceEvent, LiveTrackingStatus } from '../repositories/trackingRepository';
import { assignmentRepository } from '../repositories/assignmentRepository';
import { wardRepository } from '../repositories/wardRepository';
import { wardService } from './wardService';
import { auditRepository } from '../repositories/auditRepository';
import { evaluateGeofenceStatus, GeofenceStatus, calculateHaversineDistance } from '../utils/geo';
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

    // Sort batch points by chronological device timestamp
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

    return {
      ingestedCount: ingested,
      skippedDuplicates: Math.max(0, preparedBatch.length - ingested),
      currentGeofenceStatus: latestStatus,
      eventsTriggered: eventsCount,
    };
  }

  async getLiveMap(filters?: { wardId?: string; departmentId?: string }): Promise<LiveTrackingStatus[]> {
    const staff = await trackingRepository.getLiveTracking(filters);
    const thresholdMinutes = config.tracking.stationaryMinutes;
    const radiusMeters = config.tracking.stationaryRadiusMeters;

    await Promise.all(
      staff.map(async (member) => {
        try {
          const points = await trackingRepository.getLocationsForSession(member.tracking_session_id, 30);
          if (points.length < 2) {
            member.stationary_flag = false;
            member.stationary_minutes = 0;
            return;
          }

          const latest = points[0];
          const latestMs = new Date(latest.device_timestamp).getTime();
          let oldestSameSpotMs = latestMs;

          for (let i = 1; i < points.length; i++) {
            const pt = points[i];
            const dist = calculateHaversineDistance(
              Number(latest.latitude),
              Number(latest.longitude),
              Number(pt.latitude),
              Number(pt.longitude)
            );
            if (dist <= radiusMeters) {
              const ptMs = new Date(pt.device_timestamp).getTime();
              if (!Number.isNaN(ptMs) && ptMs < oldestSameSpotMs) {
                oldestSameSpotMs = ptMs;
              }
            } else {
              break;
            }
          }

          const stationaryMins = Math.max(0, Math.round((latestMs - oldestSameSpotMs) / 60000));
          member.stationary_minutes = stationaryMins;
          member.stationary_flag = stationaryMins >= thresholdMinutes;
        } catch {
          member.stationary_flag = false;
          member.stationary_minutes = 0;
        }
      })
    );

    return staff;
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
