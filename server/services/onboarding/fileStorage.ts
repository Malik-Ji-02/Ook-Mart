import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface DetectedFileType {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  ext: '.jpg' | '.png' | '.webp' | '.pdf';
}

export interface StoredPrivateFile {
  objKey: string;
  mimeType: DetectedFileType['mimeType'];
  byteSize: number;
  sha256Hex: string;
}

export interface IFileStorage {
  putPrivate(buffer: Buffer): Promise<StoredPrivateFile>;
  getPrivate(objKey: string): Promise<Buffer>;
  deletePrivate(objKey: string): Promise<void>;
}

export class FileUploadError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'FileUploadError';
  }
}

/**
 * Validates file type strictly by inspecting magic bytes (ignores filename extensions & declared MIME).
 */
export function detectMagicFileType(buf: Buffer): DetectedFileType {
  if (!Buffer.isBuffer(buf) || buf.length < 8) {
    throw new FileUploadError(400, 'INVALID_FILE_MAGIC', 'File is empty or unsupported format.');
  }
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new FileUploadError(400, 'FILE_TOO_LARGE', 'File exceeds maximum 5 MB upload limit.');
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: '.png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: '.jpg' };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: '.webp' };
  }

  // PDF: "%PDF-"
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mimeType: 'application/pdf', ext: '.pdf' };
  }

  throw new FileUploadError(
    400,
    'INVALID_FILE_MAGIC',
    'Unsupported file signature. Only JPG, PNG, WEBP, and PDF files are permitted.',
  );
}

/**
 * LocalPrivateStorage persists verified documents inside a private gitignored directory
 * outside public/ and dist/, using random UUID keys (never user-supplied paths).
 * Production note: swap for OCI Object Storage / S3 + anti-virus & EXIF re-encoding worker before launch.
 */
export class LocalPrivateStorage implements IFileStorage {
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    this.rootDir = path.resolve(
      rootDir || process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), '.private_uploads'),
    );
  }

  private resolveSafePath(objKey: string): string {
    const clean = path.normalize(objKey).replace(/^(\.\.[/\\])+/, '');
    if (clean.includes('..') || !/^[a-zA-Z0-9._/-]+$/.test(clean)) {
      throw new FileUploadError(400, 'INVALID_OBJECT_KEY', 'Invalid document storage key.');
    }
    const full = path.resolve(this.rootDir, clean);
    if (!full.startsWith(this.rootDir + path.sep) && full !== this.rootDir) {
      throw new FileUploadError(400, 'INVALID_OBJECT_KEY', 'Invalid document path.');
    }
    return full;
  }

  async putPrivate(buffer: Buffer): Promise<StoredPrivateFile> {
    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw new FileUploadError(400, 'FILE_TOO_LARGE', 'File exceeds maximum 5 MB upload limit.');
    }
    const detected = detectMagicFileType(buffer);
    const objKey = `docs/${crypto.randomUUID()}${detected.ext}`;
    const target = this.resolveSafePath(objKey);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    const sha256Hex = crypto.createHash('sha256').update(buffer).digest('hex');
    return {
      objKey,
      mimeType: detected.mimeType,
      byteSize: buffer.length,
      sha256Hex,
    };
  }

  async getPrivate(objKey: string): Promise<Buffer> {
    const target = this.resolveSafePath(objKey);
    try {
      return await fs.readFile(target);
    } catch {
      throw new FileUploadError(404, 'FILE_NOT_FOUND', 'Stored document binary is unavailable.');
    }
  }

  async deletePrivate(objKey: string): Promise<void> {
    const target = this.resolveSafePath(objKey);
    await fs.rm(target, { force: true });
  }
}

/** Tiny deterministic valid PNG placeholder ("SAMPLE DOCUMENT" metadata marker, non-real ID). */
export const SAMPLE_PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC',
  'base64',
);
