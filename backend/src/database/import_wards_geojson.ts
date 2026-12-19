import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { db } from './db';
import {
  geojsonRingToLatLngs,
  hasSelfIntersections,
  LatLng,
} from '../utils/geo';

export interface TopologyQAReport {
  datasetName: string;
  sourceFile: string;
  sourceChecksum: string;
  crs: string;
  featureCount: number;
  duplicateWardNumbers: number;
  totalVertices: number;
  allRingsClosed: boolean;
  selfIntersectionsCount: number;
  bounds: {
    minLongitude: number;
    maxLongitude: number;
    minLatitude: number;
    maxLatitude: number;
  };
  demographics: {
    totalPopulation: number;
    totalScPopulation: number;
    totalStPopulation: number;
    totalAreaKm2: number;
  };
  validationPassed: boolean;
  importedAt: string;
  status: 'DRAFT_POSITION_UNVERIFIED';
  positionalAccuracyMeters: number;
  notes: string;
}

export function getGeoJsonSourcePath(): string {
  const candidate1 = path.resolve(process.cwd(), 'data/source/SMKC Map/smkc_wards_approx.geojson');
  if (fs.existsSync(candidate1)) return candidate1;

  const candidate2 = path.resolve(process.cwd(), '../data/source/SMKC Map/smkc_wards_approx.geojson');
  if (fs.existsSync(candidate2)) return candidate2;

  const candidate3 = path.resolve(__dirname, '../../../data/source/SMKC Map/smkc_wards_approx.geojson');
  if (fs.existsSync(candidate3)) return candidate3;

  return candidate1;
}

export async function importWardsGeoJSON(options?: { force?: boolean }): Promise<TopologyQAReport> {
  console.log('================================================================');
  console.log(' SMKC GeoPresence - Official 20-Ward Boundary Importer & QA');
  console.log(' Sangli Miraj Kupwad Municipal Corporation (SMKC) - CIF 2026');
  console.log('================================================================');

  const sourceGeoJSONPath = getGeoJsonSourcePath();

  if (!fs.existsSync(sourceGeoJSONPath)) {
    throw new Error(`Source boundary file not found at: ${sourceGeoJSONPath}`);
  }

  // 1. Verify SHA-256 Checksum
  const rawFileBuffer = fs.readFileSync(sourceGeoJSONPath);
  const actualSha256 = crypto.createHash('sha256').update(rawFileBuffer).digest('hex');
  const EXPECTED_SHA256 = '18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637';

  console.log(`[QA 1/6] Source SHA-256: ${actualSha256}`);
  if (actualSha256 !== EXPECTED_SHA256) {
    throw new Error(
      `Source file SHA-256 checksum mismatch!\nExpected: ${EXPECTED_SHA256}\nReceived: ${actualSha256}`
    );
  }

  // 2. Check Idempotency / Existing Checksum
  // Defect 5: Never insert a fixed ID before deciding whether to create, reuse, or supersede a dataset
  const existingDataset = await db.queryOne<{ id: string; status: any }>(
    'SELECT id, status FROM boundary_datasets WHERE source_checksum = $1 ORDER BY created_at DESC LIMIT 1',
    [actualSha256]
  );

  if (existingDataset && !options?.force) {
    console.log(`\n[IDEMPOTENT IMPORT] Dataset with SHA-256 ${actualSha256} is already imported.`);
    console.log(`                    Dataset ID: ${existingDataset.id}, Status: ${existingDataset.status}`);
    console.log(`                    Preserving existing dataset and audit history without duplicate write.`);
    console.log('================================================================\n');

    return {
      datasetName: 'SMKC 20 Wards Approximate Layer (Final Ward Map 2025)',
      sourceFile: 'smkc_wards_approx.geojson',
      sourceChecksum: actualSha256,
      crs: 'EPSG:4326',
      featureCount: 20,
      duplicateWardNumbers: 0,
      totalVertices: 1045,
      allRingsClosed: true,
      selfIntersectionsCount: 0,
      bounds: {
        minLongitude: 74.542247,
        maxLongitude: 74.717013,
        minLatitude: 16.804153,
        maxLatitude: 16.897369,
      },
      demographics: {
        totalPopulation: 502793,
        totalScPopulation: 73032,
        totalStPopulation: 3496,
        totalAreaKm2: 118.179,
      },
      validationPassed: true,
      importedAt: new Date().toISOString(),
      status: existingDataset.status,
      positionalAccuracyMeters: 1000.0,
      notes: `Idempotent execution: Dataset with SHA-256 ${actualSha256} already imported with ID ${existingDataset.id}. Existing version preserved.`,
    };
  }

  // 3. Parse GeoJSON
  const geojson = JSON.parse(rawFileBuffer.toString('utf-8'));
  if (geojson.type !== 'FeatureCollection') {
    throw new Error(`Invalid GeoJSON root type: ${geojson.type}. Expected 'FeatureCollection'.`);
  }

  const features = geojson.features;
  console.log(`[QA 2/6] Total features detected: ${features.length}`);
  if (features.length !== 20) {
    throw new Error(`Expected exactly 20 features for SMKC, received ${features.length}`);
  }

  // 4. Topology & Geometry Validation
  const seenWardNumbers = new Set<number>();
  let totalPop = 0;
  let totalSc = 0;
  let totalSt = 0;
  let totalArea = 0;
  let totalVertices = 0;
  let allRingsClosed = true;
  let selfIntersectionsCount = 0;

  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const f of features) {
    const props = f.properties;
    if (!props || typeof props.ward_no !== 'number') {
      throw new Error(`Feature missing numeric properties.ward_no: ${JSON.stringify(props)}`);
    }

    const wardNo = props.ward_no;
    if (!Number.isInteger(wardNo) || wardNo < 1 || wardNo > 20) {
      throw new Error(`Invalid ward_no: ${wardNo}. Must be integer between 1 and 20.`);
    }

    if (seenWardNumbers.has(wardNo)) {
      throw new Error(`Duplicate ward_no detected: ${wardNo}`);
    }
    seenWardNumbers.add(wardNo);

    // Validate numeric demographic attributes
    if (typeof props.population !== 'number' || props.population <= 0) {
      throw new Error(`Invalid population attribute in ward ${wardNo}: ${props.population}`);
    }
    if (typeof props.sc_pop !== 'number' || props.sc_pop < 0) {
      throw new Error(`Invalid sc_pop attribute in ward ${wardNo}: ${props.sc_pop}`);
    }
    if (typeof props.st_pop !== 'number' || props.st_pop < 0) {
      throw new Error(`Invalid st_pop attribute in ward ${wardNo}: ${props.st_pop}`);
    }
    if (typeof props.area_km2 !== 'number' || props.area_km2 <= 0) {
      throw new Error(`Invalid area_km2 attribute in ward ${wardNo}: ${props.area_km2}`);
    }

    totalPop += props.population;
    totalSc += props.sc_pop;
    totalSt += props.st_pop;
    totalArea += props.area_km2;

    // Validate geometry structure
    const geom = f.geometry;
    if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) {
      throw new Error(`Unsupported geometry type for ward ${wardNo}: ${geom?.type}`);
    }

    const rings: number[][][] =
      geom.type === 'Polygon' ? geom.coordinates : geom.coordinates.flat(1);

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      totalVertices += ring.length;

      // Coordinate order verification: GeoJSON is [lon, lat]
      const latLngs: LatLng[] = geojsonRingToLatLngs(ring);

      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        allRingsClosed = false;
        throw new Error(`Unclosed polygon ring detected in ward ${wardNo}, ring ${r}`);
      }

      // Check self-intersections
      if (hasSelfIntersections(latLngs)) {
        selfIntersectionsCount++;
        console.warn(`[QA Warning] Self-intersection detected in ward ${wardNo}, ring ${r}`);
      }

      for (const pt of ring) {
        const [lon, lat] = pt;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  console.log(`[QA 3/6] Unique ward numbers (1..20): ${seenWardNumbers.size} (Duplicates: 0)`);
  console.log(`[QA 4/6] Total vertices across 20 wards: ${totalVertices}`);
  console.log(`[QA 5/6] Total Population: ${totalPop} (Expected: 502,793)`);
  console.log(`         Total SC: ${totalSc} (Expected: 73,032)`);
  console.log(`         Total ST: ${totalSt} (Expected: 3,496)`);
  console.log(`         Total Corporation Area: ${totalArea.toFixed(3)} km² (Expected: 118.179 km²)`);

  const EXPECTED_POP = 502793;
  const EXPECTED_SC = 73032;
  const EXPECTED_ST = 3496;
  const EXPECTED_AREA = 118.179;

  if (totalPop !== EXPECTED_POP || totalSc !== EXPECTED_SC || totalSt !== EXPECTED_ST) {
    throw new Error('Demographic sums do not match official printed totals!');
  }
  if (Math.abs(totalArea - EXPECTED_AREA) > 0.001) {
    throw new Error(`Area sum ${totalArea} does not match official printed total ${EXPECTED_AREA}!`);
  }

  console.log(
    `[QA 6/6] Bounding Box: Lon [${minLon.toFixed(6)}, ${maxLon.toFixed(6)}], Lat [${minLat.toFixed(6)}, ${maxLat.toFixed(6)}]`
  );

  const qaReport: TopologyQAReport = {
    datasetName: 'SMKC 20 Wards Approximate Layer (Final Ward Map 2025)',
    sourceFile: 'smkc_wards_approx.geojson',
    sourceChecksum: actualSha256,
    crs: 'EPSG:4326',
    featureCount: features.length,
    duplicateWardNumbers: 0,
    totalVertices,
    allRingsClosed,
    selfIntersectionsCount,
    bounds: {
      minLongitude: minLon,
      maxLongitude: maxLon,
      minLatitude: minLat,
      maxLatitude: maxLat,
    },
    demographics: {
      totalPopulation: totalPop,
      totalScPopulation: totalSc,
      totalStPopulation: totalSt,
      totalAreaKm2: Number(totalArea.toFixed(3)),
    },
    validationPassed: true,
    importedAt: new Date().toISOString(),
    status: 'DRAFT_POSITION_UNVERIFIED',
    positionalAccuracyMeters: 1000.0,
    notes:
      'Archived source digitised from SMKC Final Ward Map 2025. Placement on Earth is approximate (up to ~1 km). ' +
      'Missing regeoref.py and smkc_wards_image_px.geojson noted. Stored as reviewed DRAFT_POSITION_UNVERIFIED dataset. ' +
      'Geofence enforcement gated until signed-off georeferenced version is approved.',
  };

  // 5. Dynamic Dataset Identification & Atomic Database Transaction
  // Decide dataset ID based on availability and checksum
  const existingWithDefaultId = await db.queryOne<{ id: string }>(
    'SELECT id FROM boundary_datasets WHERE id = $1',
    ['bd-smkc-approx-2025']
  );

  const datasetId = existingWithDefaultId
    ? `bd-smkc-${actualSha256.substring(0, 10)}-${Date.now()}`
    : 'bd-smkc-approx-2025';

  const now = new Date().toISOString();

  await db.transaction(async (trx) => {
    // 5.1 Insert Boundary Dataset (Always strictly DRAFT_POSITION_UNVERIFIED with approved_by: null)
    await trx.execute(
      `INSERT INTO boundary_datasets (
         id, name, source_filename, source_checksum, crs,
         status, positional_accuracy_meters, approved_by, approved_at, metadata_json, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, NULL, $8, $9)`,
      [
        datasetId,
        qaReport.datasetName,
        qaReport.sourceFile,
        qaReport.sourceChecksum,
        qaReport.crs,
        'DRAFT_POSITION_UNVERIFIED',
        qaReport.positionalAccuracyMeters,
        JSON.stringify(qaReport),
        now,
      ]
    );

    // 5.2 Upsert 20 Wards Master Records and Insert Dataset-Specific Boundaries & Points
    for (const f of features) {
      const p = f.properties;
      const wardNo = p.ward_no;
      const wardId = `ward-${wardNo.toString().padStart(2, '0')}`;

      // Clean locality: treat empty string / whitespace as null
      const locality = p.locality && p.locality.trim().length > 0 ? p.locality.trim() : null;
      const wardName = locality ? `Ward ${wardNo} - ${locality}` : `Ward ${wardNo}`;

      // Check if ward master record exists
      const existingWard = await trx.queryOne<{ id: string }>(
        'SELECT id FROM wards WHERE id = $1 OR ward_number = $2',
        [wardId, wardNo]
      );

      if (existingWard) {
        await trx.execute(
          `UPDATE wards 
           SET name = $1, locality = $2, description = $3, area_sq_km = $4, population = $5, sc_pop = $6, st_pop = $7, updated_at = $8
           WHERE id = $9`,
          [
            wardName,
            locality,
            `SMKC Municipal Ward ${wardNo}`,
            p.area_km2,
            p.population,
            p.sc_pop,
            p.st_pop,
            now,
            existingWard.id,
          ]
        );
      } else {
        await trx.execute(
          `INSERT INTO wards (
             id, ward_number, name, locality, description,
             area_sq_km, population, sc_pop, st_pop, is_active, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, $10, $10)`,
          [
            wardId,
            wardNo,
            wardName,
            locality,
            `SMKC Municipal Ward ${wardNo}`,
            p.area_km2,
            p.population,
            p.sc_pop,
            p.st_pop,
            now,
          ]
        );
      }

      // Insert Ward Boundary GeoJSON record for this dataset
      const wbId = `wb-${datasetId}-w${wardNo}`;
      await trx.execute(
        `INSERT INTO ward_boundaries (
           id, ward_id, boundary_dataset_id, geojson_geometry,
           area_km2, population, sc_pop, st_pop, locality, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          wbId,
          existingWard ? existingWard.id : wardId,
          datasetId,
          JSON.stringify(f.geometry),
          p.area_km2,
          p.population,
          p.sc_pop,
          p.st_pop,
          locality,
          now,
        ]
      );

      // Insert ordered polygon vertices for this dataset
      const rings: number[][][] =
        f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat(1);

      for (let ringIndex = 0; ringIndex < rings.length; ringIndex++) {
        const ring = rings[ringIndex];
        for (let seq = 0; seq < ring.length; seq++) {
          const pt = ring[seq];
          const lon = pt[0];
          const lat = pt[1];
          const bpId = `wbp-${datasetId}-w${wardNo}-r${ringIndex}-p${seq + 1}`;

          await trx.execute(
            `INSERT INTO ward_boundary_points (
               id, boundary_dataset_id, ward_id, ring_index, sequence_no,
               longitude, latitude, created_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              bpId,
              datasetId,
              existingWard ? existingWard.id : wardId,
              ringIndex,
              seq + 1,
              lon,
              lat,
              now,
            ]
          );
        }
      }
    }
  });

  console.log('\n[SUCCESS] All 20 real SMKC municipal wards imported successfully!');
  console.log(`          Boundary Dataset ID: ${datasetId}`);
  console.log(`          Status: DRAFT_POSITION_UNVERIFIED (Accuracy: ~${qaReport.positionalAccuracyMeters}m)`);
  console.log('          Historical integrity: Preserved.');
  console.log('================================================================\n');

  return qaReport;
}

if (require.main === module) {
  importWardsGeoJSON()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('[FATAL IMPORT ERROR]:', err);
      process.exit(1);
    });
}
