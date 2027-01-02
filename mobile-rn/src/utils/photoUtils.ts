const OFFLINE_PHOTOS_DIR_NAME = 'smkc_offline_photos';

type ImageManipulatorModule = typeof import('expo-image-manipulator');
type FileSystemModule = typeof import('expo-file-system');

function loadImageManipulator(): ImageManipulatorModule | null {
  try {
    return require('expo-image-manipulator') as ImageManipulatorModule;
  } catch {
    return null;
  }
}

function loadFileSystem(): FileSystemModule | null {
  try {
    return require('expo-file-system') as FileSystemModule;
  } catch {
    return null;
  }
}

/**
 * Resizes and compresses a camera photo before upload so large 12MP-48MP Android
 * photos upload reliably over slow cellular connections.
 */
export async function compressPhotoForUpload(
  uri: string,
  maxWidth = 1280,
  compress = 0.72
): Promise<string> {
  if (!uri) return uri;
  const normalized =
    uri.startsWith('file://') || uri.startsWith('content://') ? uri : `file://${uri}`;
  try {
    const mod = loadImageManipulator();
    if (!mod?.ImageManipulator || !mod?.SaveFormat) return normalized;
    const ctx = mod.ImageManipulator.manipulate(normalized, { maxWidth });
    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({
      compress,
      format: mod.SaveFormat.JPEG,
    });
    return saved?.uri || normalized;
  } catch {
    // Gracefully fall back to original URI (e.g., in Jest or older environments)
    return normalized;
  }
}

/**
 * Copies a queued offline photo from the volatile cache directory into the app's
 * document directory so Android does not evict it before network connectivity returns.
 */
export async function persistOfflinePhoto(uri: string, id: string): Promise<string> {
  const normalized =
    uri.startsWith('file://') || uri.startsWith('content://') ? uri : `file://${uri}`;
  try {
    const fs = loadFileSystem();
    if (!fs?.Directory || !fs?.File || !fs?.Paths) return normalized;
    const dir = new fs.Directory(fs.Paths.document, OFFLINE_PHOTOS_DIR_NAME);
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    const sourceFile = new fs.File(normalized);
    const destFile = new fs.File(dir, `${id}.jpg`);
    if (destFile.exists) {
      destFile.delete();
    }
    sourceFile.copy(destFile);
    return destFile.uri;
  } catch {
    return normalized;
  }
}

/**
 * Removes a persisted offline photo after successful upload or cancellation.
 */
export async function deleteOfflinePhotoFile(uri: string): Promise<void> {
  if (!uri || !uri.includes(OFFLINE_PHOTOS_DIR_NAME)) return;
  try {
    const fs = loadFileSystem();
    if (!fs?.File) return;
    const file = new fs.File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // ignore cleanup failures
  }
}
