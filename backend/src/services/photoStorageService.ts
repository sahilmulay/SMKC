import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { AppError } from '../utils/errors';

export interface StoredPhotoResult {
  id: string;
  filePath: string;
  fileSizeBytes: number;
  mimeType: string;
  photoHash: string;
}

export class PhotoStorageService {
  private uploadDir: string;

  constructor() {
    this.uploadDir = config.storage.uploadDir;
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  /**
   * Validates and saves an uploaded photo to private local storage.
   * Generates a SHA-256 cryptographic digest to guarantee image integrity.
   */
  async savePhoto(
    fileBuffer: Buffer,
    originalMimeType: string
  ): Promise<StoredPhotoResult> {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!allowedMimeTypes.includes(originalMimeType.toLowerCase())) {
      throw AppError.badRequest(
        `Invalid image format ${originalMimeType}. Only JPEG, PNG, and WebP are allowed`,
        'INVALID_IMAGE_FORMAT'
      );
    }

    if (fileBuffer.length > config.storage.maxFileSizeBytes) {
      throw AppError.badRequest(
        `File size exceeds maximum allowable limit of ${config.storage.maxFileSizeBytes / (1024 * 1024)}MB`,
        'FILE_TOO_LARGE'
      );
    }

    const id = uuidv4();
    const photoHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    const ext = originalMimeType.includes('png') ? '.png' : originalMimeType.includes('webp') ? '.webp' : '.jpg';
    const fileName = `${id}_${photoHash.slice(0, 16)}${ext}`;
    const targetPath = path.join(this.uploadDir, fileName);

    await fs.promises.writeFile(targetPath, fileBuffer);

    return {
      id,
      filePath: fileName,
      fileSizeBytes: fileBuffer.length,
      mimeType: originalMimeType,
      photoHash,
    };
  }

  /**
   * Retrieves full filesystem path for an authorized download/view.
   */
  getPhotoPath(fileName: string): string {
    const safePath = path.normalize(fileName).replace(/^(\.\.[\/\\])+/, '');
    const fullPath = path.join(this.uploadDir, safePath);
    if (!fs.existsSync(fullPath)) {
      throw AppError.notFound('Photograph file not found on storage server');
    }
    return fullPath;
  }
}

export const photoStorageService = new PhotoStorageService();
