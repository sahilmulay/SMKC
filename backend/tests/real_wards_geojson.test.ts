import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/database/db';
import {
  geojsonCoordToLatLng,
  geojsonRingToLatLngs,
} from '../src/utils/geo';

describe('Official SMKC 20-Ward Layer & Boundary Versioning Validation', () => {
  const candidatePaths = [
    path.resolve(process.cwd(), 'data/source/SMKC Map/smkc_wards_approx.geojson'),
    path.resolve(process.cwd(), '../data/source/SMKC Map/smkc_wards_approx.geojson'),
    path.resolve(__dirname, '../../data/source/SMKC Map/smkc_wards_approx.geojson'),
  ];
  const geojsonPath = candidatePaths.find((p) => fs.existsSync(p)) || candidatePaths[0];
  let rawGeoJson: any;
  let adminToken: string;
  let employeeToken: string;
  let employeeId: string;

  beforeAll(async () => {
    // 1. Read source GeoJSON
    expect(fs.existsSync(geojsonPath)).toBe(true);
    rawGeoJson = JSON.parse(fs.readFileSync(geojsonPath, 'utf-8'));

    // 2. Authenticate admin
    const adminRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123' });
    adminToken = adminRes.body.data.accessToken;

    // 3. Authenticate employee Rahul (assigned permanently to Ward 14)
    const empRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'emp_14', password: 'emp_14' });
    employeeToken = empRes.body.data.accessToken;
    employeeId = empRes.body.data.user.employee.id;

    // 4. Ensure dataset is set to DRAFT_POSITION_UNVERIFIED
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED' WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  afterAll(async () => {
    // Restore boundary dataset to reviewed DRAFT_POSITION_UNVERIFIED status
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED' WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  // --------------------------------------------------------------------------
  // Requirement 1: Exactly 20 wards load
  // --------------------------------------------------------------------------
  it('1. should load exactly 20 wards from the supplied GeoJSON layer', () => {
    expect(rawGeoJson.type).toBe('FeatureCollection');
    expect(rawGeoJson.features).toBeDefined();
    expect(rawGeoJson.features.length).toBe(20);
  });

  // --------------------------------------------------------------------------
  // Requirement 2: ward_no 1–20 are unique
  // --------------------------------------------------------------------------
  it('2. should verify that ward_no 1 to 20 are unique integers without duplicates', () => {
    const wardNumbers = rawGeoJson.features.map((f: any) => f.properties.ward_no);
    expect(wardNumbers.length).toBe(20);

    const uniqueSet = new Set(wardNumbers);
    expect(uniqueSet.size).toBe(20);

    for (let i = 1; i <= 20; i++) {
      expect(uniqueSet.has(i)).toBe(true);
    }
  });

  // --------------------------------------------------------------------------
  // Requirement 3: Demographics total 502,793 / 73,032 / 3,496 and area 118.179 km²
  // --------------------------------------------------------------------------
  it('3. should verify official demographic and area totals: 502,793 pop, 73,032 sc, 3,496 st, 118.179 km²', () => {
    let sumPop = 0;
    let sumSc = 0;
    let sumSt = 0;
    let sumArea = 0;

    for (const f of rawGeoJson.features) {
      const p = f.properties;
      sumPop += p.population;
      sumSc += p.sc_pop;
      sumSt += p.st_pop;
      sumArea += p.area_km2;
    }

    expect(sumPop).toBe(502793);
    expect(sumSc).toBe(73032);
    expect(sumSt).toBe(3496);
    expect(Number(sumArea.toFixed(3))).toBe(118.179);
  });

  // --------------------------------------------------------------------------
  // Requirement 4: Every saved ring retains source vertex order and closure
  // --------------------------------------------------------------------------
  it('4. should verify that every saved database ring retains vertex order and is closed', async () => {
    const wards = await db.query<any>('SELECT * FROM wards ORDER BY ward_number ASC');
    expect(wards.length).toBe(20);

    for (const ward of wards) {
      const points = await db.query<any>(
        `SELECT ring_index, sequence_no, longitude, latitude
         FROM ward_boundary_points
         WHERE ward_id = $1 AND boundary_dataset_id = 'bd-smkc-approx-2025'
         ORDER BY ring_index ASC, sequence_no ASC`,
        [ward.id]
      );

      expect(points.length).toBeGreaterThanOrEqual(4);

      // Verify sequence monotonicity (1, 2, 3...)
      for (let i = 0; i < points.length; i++) {
        expect(points[i].sequence_no).toBe(i + 1);
      }

      // Verify ring closure: first vertex == last vertex
      const first = points[0];
      const last = points[points.length - 1];
      expect(Number(first.longitude)).toBeCloseTo(Number(last.longitude), 6);
      expect(Number(first.latitude)).toBeCloseTo(Number(last.latitude), 6);
    }
  });

  // --------------------------------------------------------------------------
  // Requirement 5: Map endpoint returns 20 features with draft metadata headers
  // --------------------------------------------------------------------------
  it('5. should serve unchanged GeoJSON on GET /api/v1/wards/geojson with 20 features and draft status', async () => {
    const res = await request(app)
      .get('/api/v1/wards/geojson')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.header['x-boundary-status']).toBe('DRAFT_POSITION_UNVERIFIED');
    expect(res.header['x-positional-accuracy']).toBe('1000m');
    expect(res.header['x-feature-count']).toBe('20');

    expect(res.body.type).toBe('FeatureCollection');
    expect(Array.isArray(res.body.features)).toBe(true);
    expect(res.body.features.length).toBe(20);

    // Verify properties of first feature
    const w1 = res.body.features.find((f: any) => f.properties.ward_no === 1);
    expect(w1).toBeDefined();
    expect(w1.properties.locality).toBe('Kupwad (Prakash Nagar, Ramkrishna Nagar)');
    expect(w1.properties.population).toBe(28056);
  });

  // --------------------------------------------------------------------------
  // Requirement 6: DRAFT data cannot create an attendance or violation decision
  // --------------------------------------------------------------------------
  it('6. should reject enforcement for DRAFT data: return BOUNDARY_PENDING_VERIFICATION without penalties', async () => {
    // Clean up test employee attendance for today
    await db.execute('DELETE FROM location_history WHERE employee_id = $1', [employeeId]);
    await db.execute('DELETE FROM geofence_events WHERE employee_id = $1', [employeeId]);
    await db.execute('DELETE FROM tracking_sessions WHERE employee_id = $1', [employeeId]);
    await db.execute(
      'DELETE FROM attendance_photos WHERE attendance_id IN (SELECT id FROM attendance WHERE employee_id = $1)',
      [employeeId]
    );
    await db.execute('DELETE FROM attendance WHERE employee_id = $1', [employeeId]);

    // Ensure status is DRAFT_POSITION_UNVERIFIED
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED' WHERE id = 'bd-smkc-approx-2025'"
    );

    const dummyJpg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x60,
      0x00, 0x60, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
      0xff, 0xd9,
    ]);

    // Check-in during DRAFT boundary status
    const checkInRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${employeeToken}`)
      .attach('photo', dummyJpg, 'selfie_draft_checkin.jpg')
      .field('latitude', '16.8616000')
      .field('longitude', '74.5565000')
      .field('accuracy', '10.0');

    expect([200, 201]).toContain(checkInRes.status);
    expect(checkInRes.body.success).toBe(true);
    // Draft boundary MUST NOT decide attendance: status is BOUNDARY_PENDING_VERIFICATION
    expect(checkInRes.body.data.check_in_status).toBe('BOUNDARY_PENDING_VERIFICATION');

    // Ingest GPS coordinates outside Ward 14 (in Miraj Station: 16.825, 74.645)
    const now = new Date();
    const batchRes = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        locations: [
          {
            latitude: 16.8250000,
            longitude: 74.6450000,
            accuracy: 10.0,
            timestamp: new Date(now.getTime() + 5 * 60000).toISOString(),
          },
        ],
      });

    expect(batchRes.status).toBe(200);
    // Must NOT raise violation or EXITED_WARD event
    expect(batchRes.body.data.currentGeofenceStatus).toBe('BOUNDARY_PENDING_VERIFICATION');
    expect(batchRes.body.data.eventsTriggered).toBe(0);

    // Verify 0 geofence events in database
    const events = await db.query('SELECT * FROM geofence_events WHERE employee_id = $1', [employeeId]);
    expect(events.length).toBe(0);
  });

  // --------------------------------------------------------------------------
  // Requirement 7: Verified active data is the ONLY boundary version used by PIP
  // --------------------------------------------------------------------------
  it('7. should enforce point-in-polygon evaluation ONLY when boundary dataset is ACTIVE', async () => {
    // 1. Activate the boundary dataset in a transaction with approval metadata
    await db.execute(
      "UPDATE boundary_datasets SET status = 'ACTIVE', approved_by = 'user-admin', approved_at = CURRENT_TIMESTAMP WHERE id = 'bd-smkc-approx-2025'"
    );

    const now = new Date();

    // 2. Ingest coordinates inside Ward 14 (Gaonbhag: 16.8616, 74.5565)
    const insideRes = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        locations: [
          {
            latitude: 16.8616000,
            longitude: 74.5565000,
            accuracy: 10.0,
            timestamp: new Date(now.getTime() + 10 * 60000).toISOString(),
          },
        ],
      });

    expect(insideRes.status).toBe(200);
    expect(insideRes.body.data.currentGeofenceStatus).toBe('INSIDE_WARD');
    expect(insideRes.body.data.eventsTriggered).toBe(0);

    // 3. Ingest coordinates clearly outside Ward 14 (Miraj Fort: 16.8250, 74.6450)
    const outsideRes = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        locations: [
          {
            latitude: 16.8250000,
            longitude: 74.6450000,
            accuracy: 10.0,
            timestamp: new Date(now.getTime() + 15 * 60000).toISOString(),
          },
        ],
      });

    expect(outsideRes.status).toBe(200);
    expect(outsideRes.body.data.currentGeofenceStatus).toBe('OUTSIDE_WARD');
    // Active dataset triggers EXITED_WARD transition!
    expect(outsideRes.body.data.eventsTriggered).toBe(1);

    // 4. Retire/Revert to DRAFT status and verify enforcement ceases immediately
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED' WHERE id = 'bd-smkc-approx-2025'"
    );

    const revertRes = await request(app)
      .post('/api/v1/tracking/locations/batch')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        locations: [
          {
            latitude: 16.8250000,
            longitude: 74.6450000,
            accuracy: 10.0,
            timestamp: new Date(now.getTime() + 20 * 60000).toISOString(),
          },
        ],
      });

    expect(revertRes.status).toBe(200);
    expect(revertRes.body.data.currentGeofenceStatus).toBe('BOUNDARY_PENDING_VERIFICATION');
    expect(revertRes.body.data.eventsTriggered).toBe(0);
  });

  // --------------------------------------------------------------------------
  // Requirement 8: Latitude / Longitude reversal test fails loudly
  // --------------------------------------------------------------------------
  it('8. should fail loudly with a fatal error if coordinates are reversed ([lat, lon] instead of [lon, lat])', () => {
    // GeoJSON mandates [longitude, latitude], e.g. [74.56, 16.85]
    // An inverted coordinate is [16.85, 74.56]
    expect(() => {
      geojsonCoordToLatLng([16.8540, 74.5680]);
    }).toThrow(/FATAL COORDINATE REVERSAL DETECTED/);

    // Valid coordinate should convert cleanly to { lat, lng }
    const valid = geojsonCoordToLatLng([74.5680, 16.8540]);
    expect(valid.lat).toBe(16.8540);
    expect(valid.lng).toBe(74.5680);

    // Unclosed ring test fails loudly
    expect(() => {
      geojsonRingToLatLngs([
        [74.56, 16.85],
        [74.57, 16.85],
        [74.57, 16.86],
        [74.56, 16.87], // Not equal to first!
      ]);
    }).toThrow(/Polygon ring is not closed/);
  });
});
