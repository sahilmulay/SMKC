import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

const defaultAccessSecret = 'smkc_geopresence_access_secret_key_2026_super_secure';
const defaultRefreshSecret = 'smkc_geopresence_refresh_secret_key_2026_super_secure';
const defaultDbPassword = 'smkc_secure_password';

// Enforce strict production secret gating
if (isProduction) {
  if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET === defaultAccessSecret) {
    throw new Error('SECURITY VIOLATION: Production environment requires an explicit, non-default JWT_ACCESS_SECRET');
  }
  if (!process.env.JWT_REFRESH_SECRET || process.env.JWT_REFRESH_SECRET === defaultRefreshSecret) {
    throw new Error('SECURITY VIOLATION: Production environment requires an explicit, non-default JWT_REFRESH_SECRET');
  }
  if (!process.env.DATABASE_URL && process.env.DB_PASSWORD === defaultDbPassword) {
    throw new Error('SECURITY VIOLATION: Production environment requires an explicit, non-default DB_PASSWORD');
  }
}

export const config = {
  env,
  isProduction,
  host: process.env.HOST || (isProduction || process.env.PORT ? '0.0.0.0' : '127.0.0.1'),
  port: parseInt(process.env.PORT || '5001', 10),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:8080').split(','),

  db: {
    driver: (process.env.DB_DRIVER || (process.env.DATABASE_URL ? 'postgres' : 'sqlite')) as 'postgres' | 'sqlite',
    url: process.env.DATABASE_URL || '',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USER || 'smkc_user',
    password: process.env.DB_PASSWORD || 'smkc_secure_password',
    name: process.env.DB_NAME || 'geopresence_db',
    ssl: process.env.DB_SSL === 'true',
    sqlitePath: process.env.SQLITE_PATH || path.resolve(__dirname, '../../data/geopresence.sqlite'),
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || defaultAccessSecret,
    refreshSecret: process.env.JWT_REFRESH_SECRET || defaultRefreshSecret,
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  },

  bcrypt: {
    saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10),
  },

  storage: {
    uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads/attendance_photos'),
    maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_BYTES || '10485760', 10), // 10MB
  },

  tracking: {
    intervalSeconds: parseInt(process.env.TRACKING_INTERVAL_SECONDS || '300', 10), // 5 minutes
    minAccuracyMeters: parseFloat(process.env.MIN_GPS_ACCURACY_METERS || '35.0'),
    geofenceToleranceMeters: parseFloat(process.env.GEOFENCE_TOLERANCE_METERS || '25.0'),
    appMinSupportedVersion: process.env.APP_MIN_SUPPORTED_VERSION || '1.0.0',
    appLatestVersion: process.env.APP_LATEST_VERSION || '1.0.0',
    shiftStartTime: process.env.SHIFT_START_TIME || '09:00',
    gracePeriodMinutes: parseInt(process.env.GRACE_PERIOD_MINUTES || '15', 10),
    stationaryMinutes: parseInt(process.env.STATIONARY_FLAG_MINUTES || '30', 10),
    stationaryRadiusMeters: parseFloat(process.env.STATIONARY_RADIUS_METERS || '25.0'),
  },
};
