import { Router, Request, Response } from 'express';
import { config } from '../config';

const router = Router();

/**
 * GET /api/v1/config/mobile
 * Dynamic runtime parameters for the Flutter mobile application
 */
router.get('/mobile', (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      gpsIntervalSeconds: config.tracking.intervalSeconds,
      minGpsAccuracyMeters: config.tracking.minAccuracyMeters,
      geofenceToleranceMeters: config.tracking.geofenceToleranceMeters,
      offlineQueueBatchLimit: 50,
      maintenanceMode: false,
      maintenanceMessage: 'SMKC GeoPresence system is fully operational.',
      syncRetryIntervalSeconds: 60,
    },
    meta: { timestamp: new Date().toISOString() },
  });
});

/**
 * GET /api/v1/config/version-check
 * Hybrid OTA & Binary Application Update Status
 */
router.get('/version-check', (req: Request, res: Response) => {
  const clientVersion = (req.query.version as string) || '1.0.0';
  const minSupported = config.tracking.appMinSupportedVersion;
  const latest = config.tracking.appLatestVersion;

  const isMandatoryUpdate = compareVersions(clientVersion, minSupported) < 0;
  const hasUpdate = compareVersions(clientVersion, latest) < 0;

  res.status(200).json({
    success: true,
    data: {
      clientVersion,
      minSupportedVersion: minSupported,
      latestVersion: latest,
      updateAvailable: hasUpdate,
      mandatoryUpdate: isMandatoryUpdate,
      downloadUrl: 'https://smkc.gov.in/downloads/geopresence-release.apk',
      releaseNotes: 'SMKC Civic Innovation Forum 2026 Production Release with background GPS and ward geofencing.',
      ota: {
        provider: 'shorebird',
        channel: 'production',
        patchAvailable: false,
      },
    },
    meta: { timestamp: new Date().toISOString() },
  });
});

function compareVersions(v1: string, v2: string): number {
  const p1 = v1.split('.').map(Number);
  const p2 = v2.split('.').map(Number);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

export default router;
