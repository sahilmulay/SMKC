import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { AppError } from '../utils/errors';

interface ApkMetadataFile {
  versionName?: string;
  versionCode?: number;
  builtAt?: string;
  signingCertSha256?: string;
}

interface ResolvedApkInfo {
  apkPath: string;
  sizeBytes: number;
  mtimeMs: number;
  builtAt: string;
  sha256: string;
  versionName: string;
  versionCode: number;
  signingCertSha256: string;
}

let cachedApkInfo: ResolvedApkInfo | null = null;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTargetApkPath(): string {
  if (process.env.DEV_APK_PATH) {
    return path.resolve(process.env.DEV_APK_PATH);
  }
  return path.resolve(__dirname, '../../../mobile/build/app/outputs/flutter-apk/app-debug.apk');
}

function readPubspecVersion(): { versionName: string; versionCode: number } {
  try {
    const pubspecPath = path.resolve(__dirname, '../../../mobile/pubspec.yaml');
    const content = fs.readFileSync(pubspecPath, 'utf8');
    const match = content.match(/^version:\s*([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]+)/m);
    if (match) {
      return {
        versionName: match[1],
        versionCode: parseInt(match[2], 10),
      };
    }
  } catch {
    // Fallback if pubspec is unreadable
  }
  return { versionName: '1.0.0', versionCode: 1 };
}

function readSiblingMetadata(apkPath: string): ApkMetadataFile | null {
  try {
    const metaPath = path.join(path.dirname(apkPath), 'apk-metadata.json');
    if (fs.existsSync(metaPath)) {
      return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as ApkMetadataFile;
    }
  } catch {
    // Ignore malformed metadata file
  }
  return null;
}

async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function getApkInfo(): Promise<ResolvedApkInfo | null> {
  const apkPath = getTargetApkPath();
  if (!fs.existsSync(apkPath)) {
    return null;
  }

  const stat = fs.statSync(apkPath);
  if (!stat.isFile()) {
    return null;
  }

  if (
    cachedApkInfo &&
    cachedApkInfo.apkPath === apkPath &&
    cachedApkInfo.sizeBytes === stat.size &&
    cachedApkInfo.mtimeMs === stat.mtimeMs
  ) {
    return cachedApkInfo;
  }

  const sha256 = await computeFileSha256(apkPath);
  const pubspecVersion = readPubspecVersion();
  const siblingMeta = readSiblingMetadata(apkPath);

  const info: ResolvedApkInfo = {
    apkPath,
    sizeBytes: stat.size,
    mtimeMs: stat.mtimeMs,
    builtAt: siblingMeta?.builtAt || stat.mtime.toISOString(),
    sha256,
    versionName: siblingMeta?.versionName || pubspecVersion.versionName,
    versionCode:
      typeof siblingMeta?.versionCode === 'number'
        ? siblingMeta.versionCode
        : pubspecVersion.versionCode,
    signingCertSha256:
      siblingMeta?.signingCertSha256 ||
      'Android Debug Keystore (androiddebugkey)',
  };

  cachedApkInfo = info;
  return info;
}

function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB (${bytes.toLocaleString('en-US')} bytes)`;
}

export function createDownloadRouter(options?: { allowInEnv?: boolean }): Router {
  const router = Router();
  const allowed =
    options?.allowInEnv !== undefined
      ? options.allowInEnv
      : !config.isProduction && (config.env === 'development' || config.env === 'test');

  // Defense-in-depth: block all access if mounted in production
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (!allowed || config.isProduction) {
      return next(AppError.notFound('Download endpoint is available in local development only', 'ENDPOINT_NOT_FOUND'));
    }
    return next();
  });

  // Landing HTML page exposing ONLY debug APK metadata & single APK download link
  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const info = await getApkInfo();
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'self'; form-action 'self'"
      );

      if (!info) {
        return res.status(404).type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SMKC GeoPresence — Local APK Unavailable</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #ffffff; color: #0f172a; margin: 0; padding: 24px; }
    .card { max-width: 600px; margin: 24px auto; border: 1px solid #cbd5e1; border-radius: 10px; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 8px 0; }
    p { color: #334155; font-size: 14px; line-height: 1.5; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>SMKC GeoPresence — Development APK Not Built Yet</h1>
    <p>No local debug APK binary was found on the development host. Run <code>npm run publish:apk:local</code> from the repository root to build and publish the signed debug APK.</p>
  </div>
</body>
</html>`);
      }

      const downloadFileName = `smkc-geopresence-v${info.versionName}-b${info.versionCode}-debug.apk`;

      return res.status(200).type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SMKC GeoPresence — Local Beta APK Download</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #ffffff; color: #0f172a; margin: 0; padding: 20px; }
    .container { max-width: 640px; margin: 16px auto; }
    .header { border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 16px; }
    .title { font-size: 20px; font-weight: 700; margin: 0 0 4px 0; }
    .subtitle { font-size: 13px; color: #475569; margin: 0; }
    .notice { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; border-radius: 8px; padding: 12px 14px; font-size: 13px; line-height: 1.45; margin-bottom: 16px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 18px; margin-bottom: 16px; background: #ffffff; }
    .row { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .label { color: #475569; font-weight: 600; flex-shrink: 0; }
    .value { color: #0f172a; font-weight: 600; text-align: right; word-break: break-all; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #f8fafc; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 6px; word-break: break-all; margin-top: 6px; }
    .btn { display: block; text-align: center; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 16px; padding: 14px 18px; border-radius: 8px; margin-top: 16px; }
    .steps { margin: 8px 0 0 0; padding-left: 18px; color: #334155; font-size: 13px; line-height: 1.55; }
    .steps li { margin-bottom: 6px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 class="title">SMKC GeoPresence — Android Development APK</h1>
      <p class="subtitle">Trusted Local Wi-Fi Testing Only • Package: <code>in.gov.smkc.geopresence</code></p>
    </div>

    <div class="notice">
      <strong>Development Only:</strong> Draft ward boundaries (<code>bd-smkc-approx-2025</code>) remain <code>DRAFT_POSITION_UNVERIFIED</code>. Geofence penalties are disabled. Keep your phone on the same trusted Wi-Fi or hotspot as the Mac host.
    </div>

    <div class="card">
      <div class="row">
        <span class="label">App Version</span>
        <span class="value">v${escapeHtml(info.versionName)} (Build #${info.versionCode})</span>
      </div>
      <div class="row">
        <span class="label">Android versionCode</span>
        <span class="value">${info.versionCode}</span>
      </div>
      <div class="row">
        <span class="label">Build Time</span>
        <span class="value">${escapeHtml(info.builtAt)}</span>
      </div>
      <div class="row">
        <span class="label">File Size</span>
        <span class="value">${escapeHtml(formatBytes(info.sizeBytes))}</span>
      </div>
      <div class="row">
        <span class="label">Signing Identity</span>
        <span class="value">${escapeHtml(info.signingCertSha256)}</span>
      </div>
      <div style="padding-top: 10px;">
        <div class="label">APK SHA-256 Checksum</div>
        <div class="mono">${escapeHtml(info.sha256)}</div>
      </div>

      <a class="btn" href="/download/smkc-geopresence-debug.apk" download="${escapeHtml(downloadFileName)}">
        Download APK (v${escapeHtml(info.versionName)} • Build #${info.versionCode})
      </a>
    </div>

    <div class="card">
      <div style="font-size: 14px; font-weight: 700; margin-bottom: 6px;">Browser Update Instructions (Android Chrome)</div>
      <ol class="steps">
        <li>Tap <strong>Download APK</strong> above and wait for Chrome to finish downloading.</li>
        <li>Tap <strong>Open</strong> on the download bar (or open the downloaded file from Chrome Downloads).</li>
        <li><strong>First-time permission prompt:</strong> Android may ask you to allow Chrome to install unknown apps. Tap <strong>Settings</strong>, switch ON <strong>Allow from this source</strong>, press Back, then tap <strong>Install / Update</strong>.</li>
        <li>Every local test build increments <code>versionCode</code> while keeping the same debug signing key, so your app updates in place and keeps your saved credentials.</li>
      </ol>
    </div>
  </div>
</body>
</html>`);
    } catch (err) {
      return next(err);
    }
  });

  // Strict allowlisted APK download endpoints — serves ONLY the single compiled debug APK
  const serveApkHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const info = await getApkInfo();
      if (!info) {
        return next(AppError.notFound('Debug APK binary has not been built yet', 'APK_NOT_FOUND'));
      }

      const fileName = `smkc-geopresence-v${info.versionName}-b${info.versionCode}-debug.apk`;
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-APK-SHA256', info.sha256);
      res.setHeader('X-APK-Version-Code', String(info.versionCode));

      return res.sendFile(info.apkPath, { dotfiles: 'deny' }, (err) => {
        if (err && !res.headersSent) {
          next(err);
        }
      });
    } catch (err) {
      return next(err);
    }
  };

  router.get('/smkc-geopresence-debug.apk', serveApkHandler);
  router.get('/app-debug.apk', serveApkHandler);

  // JSON metadata endpoint for in-app self-update checks (exposes ONLY debug APK metadata)
  router.get('/latest.json', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const info = await getApkInfo();
      if (!info) {
        return next(AppError.notFound('Debug APK binary has not been built yet', 'APK_NOT_FOUND'));
      }

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).json({
        success: true,
        data: {
          versionName: info.versionName,
          versionCode: info.versionCode,
          builtAt: info.builtAt,
          sizeBytes: info.sizeBytes,
          sha256: info.sha256,
          downloadPath: '/download/smkc-geopresence-debug.apk',
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Explicitly block any other path under /download/*
  router.use((req: Request, res: Response, next: NextFunction) => {
    return next(AppError.notFound('Resource not available under /download', 'ENDPOINT_NOT_FOUND'));
  });

  return router;
}

export default createDownloadRouter();
