-- ============================================================================
-- GeoPresence: Migration 003 - Forward-Only Versioned Municipal Boundaries (PostgreSQL)
-- Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026
-- Preserves all existing boundary points, historical events, and audit logs.
-- ============================================================================

-- 1. Boundary Datasets Table (Dataset lifecycle, immutability & positional accuracy tracking)
CREATE TABLE IF NOT EXISTS boundary_datasets (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    source_filename VARCHAR(255) NOT NULL,
    source_checksum VARCHAR(64) NOT NULL,
    crs VARCHAR(50) NOT NULL,
    status VARCHAR(40) NOT NULL CHECK (status IN ('DRAFT_POSITION_UNVERIFIED', 'VERIFIED', 'ACTIVE', 'RETIRED')),
    positional_accuracy_meters NUMERIC(10, 2),
    approved_by VARCHAR(36) REFERENCES users(id) ON DELETE RESTRICT,
    approved_at TIMESTAMP,
    metadata_json TEXT,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT chk_bd_active_approval CHECK (status != 'ACTIVE' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_bd_status ON boundary_datasets(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bd_single_active ON boundary_datasets (status) WHERE status = 'ACTIVE';

-- 2. Insert Legacy Baseline Dataset to anchor pre-existing boundary points
INSERT INTO boundary_datasets (
    id, name, source_filename, source_checksum, crs, status, positional_accuracy_meters, metadata_json, created_at
) VALUES (
    'bd-legacy-baseline',
    'Legacy Baseline Ward Boundaries',
    'legacy_schema.sql',
    'legacy_migration_baseline',
    'EPSG:4326',
    'RETIRED',
    100.0,
    '{"migratedFromLegacy": true}',
    CURRENT_TIMESTAMP
) ON CONFLICT (id) DO NOTHING;

-- 3. Forward Alter Wards Table (Add demographic attributes and locality)
ALTER TABLE wards ADD COLUMN IF NOT EXISTS locality VARCHAR(255);
ALTER TABLE wards ADD COLUMN IF NOT EXISTS population INTEGER;
ALTER TABLE wards ADD COLUMN IF NOT EXISTS sc_pop INTEGER;
ALTER TABLE wards ADD COLUMN IF NOT EXISTS st_pop INTEGER;

-- 4. Ward Boundaries Table (Versioned GeoJSON polygons per dataset)
CREATE TABLE IF NOT EXISTS ward_boundaries (
    id VARCHAR(36) PRIMARY KEY,
    ward_id VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
    boundary_dataset_id VARCHAR(36) NOT NULL REFERENCES boundary_datasets(id) ON DELETE CASCADE,
    geojson_geometry TEXT NOT NULL,
    area_km2 NUMERIC(8, 3),
    population INTEGER,
    sc_pop INTEGER,
    st_pop INTEGER,
    locality VARCHAR(255),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_ward_dataset UNIQUE (ward_id, boundary_dataset_id)
);
CREATE INDEX IF NOT EXISTS idx_wb_dataset ON ward_boundaries(boundary_dataset_id);
CREATE INDEX IF NOT EXISTS idx_wb_ward ON ward_boundaries(ward_id);

-- 5. Non-Destructive Forward Alter of Ward Boundary Points (Preserves all historical vertices)
ALTER TABLE ward_boundary_points ADD COLUMN IF NOT EXISTS boundary_dataset_id VARCHAR(36) REFERENCES boundary_datasets(id);
ALTER TABLE ward_boundary_points ADD COLUMN IF NOT EXISTS ring_index INTEGER DEFAULT 0;
ALTER TABLE ward_boundary_points ADD COLUMN IF NOT EXISTS sequence_no INTEGER;
ALTER TABLE ward_boundary_points ADD COLUMN IF NOT EXISTS sequence_order INTEGER;

-- Migrate legacy rows to populate new versioning columns
UPDATE ward_boundary_points 
SET boundary_dataset_id = 'bd-legacy-baseline' 
WHERE boundary_dataset_id IS NULL;

UPDATE ward_boundary_points 
SET sequence_no = sequence_order 
WHERE sequence_no IS NULL AND sequence_order IS NOT NULL;

UPDATE ward_boundary_points 
SET ring_index = 0 
WHERE ring_index IS NULL;

ALTER TABLE ward_boundary_points DROP COLUMN IF EXISTS sequence_order;

CREATE INDEX IF NOT EXISTS idx_wbp_ds_ward ON ward_boundary_points(boundary_dataset_id, ward_id);
CREATE INDEX IF NOT EXISTS idx_wbp_ds_ward_ring ON ward_boundary_points(boundary_dataset_id, ward_id, ring_index, sequence_no);

-- 6. Forward Alter Attendance and Geofence Events for Historical Boundary Replay
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS boundary_dataset_id VARCHAR(36) REFERENCES boundary_datasets(id);
ALTER TABLE geofence_events ADD COLUMN IF NOT EXISTS boundary_dataset_id VARCHAR(36) REFERENCES boundary_datasets(id);
