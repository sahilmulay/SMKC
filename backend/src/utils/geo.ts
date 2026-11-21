/**
 * GeoPresence: GIS & Spatial Calculation Utilities
 * Sangli Miraj Kupwad Municipal Corporation (SMKC)
 * 
 * Database-independent mathematical point-in-polygon & distance algorithms.
 * Zero dependency on PostGIS or database-specific spatial extensions.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export type GeofenceStatus = 'INSIDE_WARD' | 'OUTSIDE_WARD' | 'UNCERTAIN';

/**
 * Standard Haversine distance formula between two GPS coordinates in meters.
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Minimum distance from a point to a line segment (in meters).
 */
export function distanceToSegment(
  p: LatLng,
  v: LatLng,
  w: LatLng
): number {
  // Approximate projection in local meter coordinates
  const latMid = ((v.lat + w.lat) / 2) * (Math.PI / 180);
  const metersPerDegLat = 111132.92 - 559.82 * Math.cos(2 * latMid);
  const metersPerDegLng = 111412.84 * Math.cos(latMid);

  const px = p.lng * metersPerDegLng;
  const py = p.lat * metersPerDegLat;
  const vx = v.lng * metersPerDegLng;
  const vy = v.lat * metersPerDegLat;
  const wx = w.lng * metersPerDegLng;
  const wy = w.lat * metersPerDegLat;

  const l2 = (wx - vx) * (wx - vx) + (wy - vy) * (wy - vy);
  if (l2 === 0) return Math.hypot(px - vx, py - vy);

  const t = Math.max(0, Math.min(1, ((px - vx) * (wx - vx) + (py - vy) * (wy - vy)) / l2));
  const projX = vx + t * (wx - vx);
  const projY = vy + t * (wy - vy);

  return Math.hypot(px - projX, py - projY);
}

/**
 * Minimum distance from a point to any boundary edge of a polygon (in meters).
 */
export function distanceToPolygonBoundary(
  point: LatLng,
  polygon: LatLng[]
): number {
  if (polygon.length < 3) return Infinity;
  let minDistance = Infinity;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const d = distanceToSegment(point, polygon[i], polygon[j]);
    if (d < minDistance) {
      minDistance = d;
    }
  }

  return minDistance;
}

/**
 * Ray-Casting Algorithm for Point-in-Polygon (PIP) determination.
 * Casts a horizontal ray along longitude and counts edge intersections.
 * An odd number of intersections indicates the point lies inside the polygon.
 */
export function isPointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  if (polygon.length < 3) return false;

  let inside = false;
  const x = point.lng;
  const y = point.lat;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;

    if (intersect) {
      inside = !inside;
    }
  }

  return inside;
}

/**
 * Evaluates geofence status with GPS jitter filtering and accuracy tolerance.
 * 
 * Rules:
 * 1. If GPS accuracy is degraded (> maxAccuracyThreshold, e.g. 50m), return 'UNCERTAIN'
 * 2. If point is geometrically inside:
 *    - Status is 'INSIDE_WARD'
 * 3. If point is geometrically outside:
 *    - If distance to boundary is within tolerance (e.g. 25m) AND accuracy exceeds that distance,
 *      classify as 'UNCERTAIN' to prevent jitter alarms near ward borders.
 *    - Otherwise, classify as 'OUTSIDE_WARD'.
 */
export function evaluateGeofenceStatus(
  point: LatLng,
  polygon: LatLng[],
  accuracyMeters: number,
  toleranceMeters: number = 25.0,
  maxAccuracyThreshold: number = 60.0
): { status: GeofenceStatus; distanceToBoundaryMeters: number } {
  if (!polygon || polygon.length < 3) {
    return { status: 'UNCERTAIN', distanceToBoundaryMeters: Infinity };
  }

  const boundaryDistance = distanceToPolygonBoundary(point, polygon);
  const inside = isPointInPolygon(point, polygon);

  // If GPS accuracy is excessively poor, cannot reliably attest
  if (accuracyMeters > maxAccuracyThreshold) {
    return { status: 'UNCERTAIN', distanceToBoundaryMeters: boundaryDistance };
  }

  if (inside) {
    return { status: 'INSIDE_WARD', distanceToBoundaryMeters: boundaryDistance };
  }

  // Point is outside: check if within border tolerance buffer considering GPS error radius
  if (boundaryDistance <= toleranceMeters || boundaryDistance <= accuracyMeters * 0.5) {
    return { status: 'UNCERTAIN', distanceToBoundaryMeters: boundaryDistance };
  }

  return { status: 'OUTSIDE_WARD', distanceToBoundaryMeters: boundaryDistance };
}
