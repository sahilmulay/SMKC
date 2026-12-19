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

export type GeofenceStatus =
  | 'INSIDE_WARD'
  | 'OUTSIDE_WARD'
  | 'UNCERTAIN'
  | 'BOUNDARY_PENDING_VERIFICATION';

/**
 * Converts a GeoJSON [longitude, latitude] coordinate pair to a domain LatLng { lat, lng }.
 * Explicitly guards against and rejects coordinate reversal (e.g. passing [lat, lon]).
 */
export function geojsonCoordToLatLng(coord: [number, number] | number[]): LatLng {
  if (!Array.isArray(coord) || coord.length < 2) {
    throw new Error(`Invalid GeoJSON coordinate array: ${JSON.stringify(coord)}`);
  }
  const lon = Number(coord[0]);
  const lat = Number(coord[1]);

  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    throw new Error(`Non-finite coordinates encountered: [${coord[0]}, ${coord[1]}]`);
  }

  // Global WGS84 range validation
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new Error(
      `Coordinate out of WGS84 range: [lon=${lon}, lat=${lat}]. Inverted coordinates suspected.`
    );
  }

  // SMKC regional sanity check:
  // Sangli Miraj Kupwad lies within Longitude ~74.0 - ~75.2 E and Latitude ~16.4 - ~17.4 N.
  // If coord[0] is in [16, 18] and coord[1] is in [74, 76], coordinates are unquestionably reversed!
  if (lon >= 15.0 && lon <= 18.0 && lat >= 73.0 && lat <= 76.0) {
    throw new Error(
      `FATAL COORDINATE REVERSAL DETECTED: [${lon}, ${lat}] appears to be [latitude, longitude]. ` +
      `GeoJSON standard mandates [longitude, latitude]. Application boundary strictly rejects reversed coordinates.`
    );
  }

  return { lat, lng: lon };
}

/**
 * Converts a GeoJSON polygon ring (array of [lon, lat]) to LatLng array.
 * Validates closure and minimum vertex count.
 */
export function geojsonRingToLatLngs(ring: [number, number][] | number[][]): LatLng[] {
  if (!Array.isArray(ring) || ring.length < 4) {
    throw new Error(
      `Polygon ring must contain at least 4 coordinates (3 unique vertices + closure). Received ${ring?.length || 0}.`
    );
  }

  // Validate ring closure: first coordinate must equal last coordinate
  const first = ring[0];
  const last = ring[ring.length - 1];
  const EPSILON = 1e-7;
  if (Math.abs(first[0] - last[0]) > EPSILON || Math.abs(first[1] - last[1]) > EPSILON) {
    throw new Error(
      `Polygon ring is not closed: first vertex [${first[0]}, ${first[1]}] != last vertex [${last[0]}, ${last[1]}].`
    );
  }

  return ring.map((c) => geojsonCoordToLatLng(c));
}

/**
 * Checks if two line segments (p1-p2 and p3-p4) intersect.
 */
function ccw(p1: LatLng, p2: LatLng, p3: LatLng): number {
  return (p3.lat - p1.lat) * (p2.lng - p1.lng) - (p2.lat - p1.lat) * (p3.lng - p1.lng);
}

export function doSegmentsIntersect(
  p1: LatLng,
  p2: LatLng,
  p3: LatLng,
  p4: LatLng
): boolean {
  // If sharing an endpoint, they do not self-intersect
  if (
    (p1.lat === p3.lat && p1.lng === p3.lng) ||
    (p1.lat === p4.lat && p1.lng === p4.lng) ||
    (p2.lat === p3.lat && p2.lng === p3.lng) ||
    (p2.lat === p4.lat && p2.lng === p4.lng)
  ) {
    return false;
  }

  const d1 = ccw(p3, p4, p1);
  const d2 = ccw(p3, p4, p2);
  const d3 = ccw(p1, p2, p3);
  const d4 = ccw(p1, p2, p4);

  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Tests whether a polygon ring contains self-intersecting non-adjacent edges.
 */
export function hasSelfIntersections(ring: LatLng[]): boolean {
  const n = ring.length - 1; // ignore duplicate closing vertex
  for (let i = 0; i < n; i++) {
    const p1 = ring[i];
    const p2 = ring[i + 1];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent at loop closure
      const p3 = ring[j];
      const p4 = ring[j + 1];
      if (doSegmentsIntersect(p1, p2, p3, p4)) {
        return true;
      }
    }
  }
  return false;
}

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
