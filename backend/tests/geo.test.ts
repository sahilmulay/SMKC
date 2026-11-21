import {
  isPointInPolygon,
  calculateHaversineDistance,
  distanceToPolygonBoundary,
  evaluateGeofenceStatus,
  LatLng,
} from '../src/utils/geo';

describe('GIS & Geofencing Mathematical Engine', () => {
  // Ward 1 (Sangli Gaonthan) polygon vertices
  const sangliWard1Polygon: LatLng[] = [
    { lat: 16.8580000, lng: 74.5600000 },
    { lat: 16.8620000, lng: 74.5750000 },
    { lat: 16.8510000, lng: 74.5800000 },
    { lat: 16.8450000, lng: 74.5650000 },
    { lat: 16.8520000, lng: 74.5580000 },
  ];

  describe('Ray-Casting Algorithm (isPointInPolygon)', () => {
    it('should correctly identify a point inside the municipal ward polygon', () => {
      // Ganpati Temple area, central Sangli
      const insidePoint: LatLng = { lat: 16.8540000, lng: 74.5680000 };
      expect(isPointInPolygon(insidePoint, sangliWard1Polygon)).toBe(true);
    });

    it('should correctly identify a point outside the municipal ward polygon', () => {
      // Miraj station area (approx 8km away)
      const outsidePoint: LatLng = { lat: 16.8250000, lng: 74.6450000 };
      expect(isPointInPolygon(outsidePoint, sangliWard1Polygon)).toBe(false);
    });
  });

  describe('Haversine Distance & Boundary Calculations', () => {
    it('should accurately calculate distance between known coordinates', () => {
      const p1 = { lat: 16.854, lng: 74.568 };
      const p2 = { lat: 16.854, lng: 74.578 }; // ~1.06km east
      const dist = calculateHaversineDistance(p1.lat, p1.lng, p2.lat, p2.lng);
      expect(dist).toBeGreaterThan(1000);
      expect(dist).toBeLessThan(1100);
    });

    it('should calculate minimum perpendicular distance to polygon boundary', () => {
      const p = { lat: 16.854, lng: 74.568 };
      const dist = distanceToPolygonBoundary(p, sangliWard1Polygon);
      expect(dist).toBeGreaterThan(0);
      expect(dist).toBeLessThan(2000);
    });
  });

  describe('Geofence Status with Jitter Tolerance (evaluateGeofenceStatus)', () => {
    it('should return INSIDE_WARD for valid coordinates inside with good GPS accuracy', () => {
      const insidePoint: LatLng = { lat: 16.8540000, lng: 74.5680000 };
      const result = evaluateGeofenceStatus(insidePoint, sangliWard1Polygon, 12.5, 25.0);
      expect(result.status).toBe('INSIDE_WARD');
    });

    it('should return OUTSIDE_WARD for coordinates clearly outside beyond tolerance', () => {
      const outsidePoint: LatLng = { lat: 16.8250000, lng: 74.6450000 };
      const result = evaluateGeofenceStatus(outsidePoint, sangliWard1Polygon, 10.0, 25.0);
      expect(result.status).toBe('OUTSIDE_WARD');
      expect(result.distanceToBoundaryMeters).toBeGreaterThan(1000);
    });

    it('should return UNCERTAIN when GPS accuracy is degraded (> 60m threshold)', () => {
      const point: LatLng = { lat: 16.8540000, lng: 74.5680000 };
      // Poor GPS accuracy: 85 meters error radius
      const result = evaluateGeofenceStatus(point, sangliWard1Polygon, 85.0, 25.0, 60.0);
      expect(result.status).toBe('UNCERTAIN');
    });

    it('should apply boundary tolerance buffer to avoid false alarms when close to edge', () => {
      // Point right outside polygon edge (~15m away) with 20m accuracy
      const nearEdgePoint: LatLng = { lat: 16.8581000, lng: 74.5599000 };
      const result = evaluateGeofenceStatus(nearEdgePoint, sangliWard1Polygon, 20.0, 25.0);
      expect(result.status).toBe('UNCERTAIN');
    });
  });
});
