import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { app } from '../src/app';
import { createDownloadRouter } from '../src/routes/downloadRoutes';

describe('Development-only APK /download endpoint', () => {
  let tmpDir: string;
  let fakeApkPath: string;
  let fakeApkSha256: string;
  const fakeApkBytes = Buffer.from('PK\x03\x04SMKC_TEST_DEBUG_APK_PAYLOAD_v2');
  const originalDevApkPath = process.env.DEV_APK_PATH;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smkc-apk-dl-test-'));
    fakeApkPath = path.join(tmpDir, 'app-debug.apk');
    fs.writeFileSync(fakeApkPath, fakeApkBytes);
    fs.writeFileSync(
      path.join(tmpDir, 'apk-metadata.json'),
      JSON.stringify({
        versionName: '1.0.0',
        versionCode: 2,
        builtAt: '2026-11-26T15:10:00.000Z',
        signingCertSha256: '396789dba20a4450be8351bebb256482a13e84f377aedee68ff8526d8c98f4fd',
      })
    );
    // Sibling sensitive file in same temp folder must never be accessible
    fs.writeFileSync(path.join(tmpDir, '.env'), 'SECRET=should_never_leak');
    fs.writeFileSync(path.join(tmpDir, 'geopresence.sqlite'), 'SQLITE_DATA');

    fakeApkSha256 = crypto.createHash('sha256').update(fakeApkBytes).digest('hex');
    process.env.DEV_APK_PATH = fakeApkPath;
  });

  afterAll(() => {
    if (originalDevApkPath === undefined) {
      delete process.env.DEV_APK_PATH;
    } else {
      process.env.DEV_APK_PATH = originalDevApkPath;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /download renders HTML with version, build number, build time, SHA-256, and install guidance', async () => {
    const res = await request(app).get('/download');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(res.text).toContain('v1.0.0');
    expect(res.text).toContain('Build #2');
    expect(res.text).toContain('2026-11-26T15:10:00.000Z');
    expect(res.text).toContain(fakeApkSha256);
    expect(res.text).toContain('Allow from this source');
    expect(res.text).toContain('/download/smkc-geopresence-debug.apk');
  });

  it('GET /download/smkc-geopresence-debug.apk downloads the exact binary with Android APK MIME type', async () => {
    const res = await request(app)
      .get('/download/smkc-geopresence-debug.apk')
      .buffer(true)
      .parse((resObj, callback) => {
        const chunks: Buffer[] = [];
        resObj.on('data', (chunk) => chunks.push(chunk));
        resObj.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/vnd.android.package-archive');
    expect(res.headers['x-apk-sha256']).toBe(fakeApkSha256);
    expect(res.headers['x-apk-version-code']).toBe('2');
    expect(Buffer.compare(res.body, fakeApkBytes)).toBe(0);
  });

  it('blocks traversal, sibling files, env files, database files, uploads, and directories under /download', async () => {
    const forbiddenPaths = [
      '/download/.env',
      '/download/apk-metadata.json',
      '/download/geopresence.sqlite',
      '/download/..%2f.env',
      '/download/../backend/.env',
      '/download/uploads/attendance_photos',
      '/download/pubspec.yaml',
    ];

    for (const p of forbiddenPaths) {
      const res = await request(app).get(p);
      expect(res.status).toBe(404);
    }
  });

  it('rejects /download when disabled (production gating)', async () => {
    const prodApp = express();
    prodApp.use('/download', createDownloadRouter({ allowInEnv: false }));

    const res = await request(prodApp).get('/download');
    expect(res.status).toBe(404);

    const apkRes = await request(prodApp).get('/download/smkc-geopresence-debug.apk');
    expect(apkRes.status).toBe(404);
  });
});
