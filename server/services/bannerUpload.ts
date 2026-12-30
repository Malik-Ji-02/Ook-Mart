import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Request } from 'express';
import Busboy from 'busboy';
import sharp from 'sharp';
import { newUuid } from '../db/rowMapper.js';
import { AuthError } from './otpService.js';
import { inspectVideo } from './bannerVideo.js';
import type { BannerAssets } from './bannerTypes.js';

const imageMimes = ['image/jpeg', 'image/png', 'image/webp'];
const videoMimes = ['video/mp4', 'video/webm'];
type UploadFile = { path: string; mime: string; size: number };
export class BannerUploads {
  readonly root: string;
  constructor(env: NodeJS.ProcessEnv) {
    this.root = path.resolve(env.HOME_BANNER_DIR || path.join(process.cwd(), '.local', 'banners'));
  }
  async receive(req: Request): Promise<{ input: Record<string, unknown>; assets: BannerAssets }> {
    await fs.mkdir(this.root, { recursive: true });
    const temp = await fs.mkdtemp(path.join(this.root, 'upload-'));
    const files: Record<string, UploadFile> = {};
    const writes: Promise<void>[] = [];
    let details = '', failure: Error | null = null;
    try {
      let parser: ReturnType<typeof Busboy>;
      try { parser = Busboy({ headers: req.headers, limits: { files: 2, fields: 1, fieldSize: 8192, fileSize: 20 * 1024 * 1024, parts: 4 } }); }
      catch { throw new AuthError(400, 'INVALID_UPLOAD', 'Use a multipart upload.'); }
      await new Promise<void>((resolve, reject) => {
        parser.on('field', (name, value, info) => {
          if (name !== 'details' || info.valueTruncated) failure = new Error('Invalid details');
          else details = value;
        });
        parser.on('file', (name, stream, info) => {
          if (!['media', 'poster'].includes(name) || files[name] || ![...imageMimes, ...videoMimes].includes(info.mimeType)) {
            failure = new Error('Unsupported file'); stream.resume(); return;
          }
          const file = { path: path.join(temp, name), mime: info.mimeType, size: 0 };
          files[name] = file;
          stream.on('data', (chunk: Buffer) => { file.size += chunk.length; });
          stream.on('limit', () => { failure = new Error('File too large'); });
          writes.push(pipeline(stream, createWriteStream(file.path, { flags: 'wx' })).catch((err: Error) => { failure = err; }));
        });
        parser.on('filesLimit', () => { failure = new Error('Too many files'); });
        parser.on('fieldsLimit', () => { failure = new Error('Too many fields'); });
        parser.on('partsLimit', () => { failure = new Error('Too many parts'); });
        parser.on('error', reject);
        req.on('aborted', () => reject(new Error('Upload aborted')));
        parser.on('close', resolve);
        req.pipe(parser);
      });
      await Promise.all(writes);
      if (failure || !files.media || !details) throw new AuthError(400, 'INVALID_UPLOAD', 'Invalid or oversized banner upload.');
      let input: Record<string, unknown>;
      try { input = JSON.parse(details); } catch { throw new AuthError(400, 'INVALID_UPLOAD', 'Invalid banner details.'); }
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AuthError(400, 'INVALID_UPLOAD', 'Invalid banner details.');
      const media = files.media;
      const keys: string[] = [];
      const image = async (file: UploadFile, width: number) => {
        if (!imageMimes.includes(file.mime) || file.size > 5 * 1024 * 1024) throw new AuthError(400, 'INVALID_IMAGE', 'Images must be JPG, PNG or WebP, up to 5 MB.');
        try {
          const source = sharp(file.path, { limitInputPixels: 25_000_000, failOn: 'error' });
          const meta = await source.metadata();
          const expected = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[meta.format as 'jpeg' | 'png' | 'webp'];
          if (!expected || expected !== file.mime || !meta.width || !meta.height || meta.width < 800 || meta.width > 5000) throw new Error();
          const key = newUuid() + '.webp';
          await source.rotate().resize({ width }).webp({ quality: 82 }).toFile(path.join(this.root, key));
          keys.push(key);
          return { key, width: meta.width, height: meta.height };
        } catch { throw new AuthError(400, 'INVALID_IMAGE', 'Use a valid image between 800 and 5000 pixels wide.'); }
      };
      try {
        let assets: BannerAssets;
        if (imageMimes.includes(media.mime)) {
          if (files.poster) throw new AuthError(400, 'INVALID_UPLOAD', 'An image does not need a poster.');
          const main = await image(media, 1200), small = await image(media, 600);
          assets = { mediaKey: main.key, smallKey: small.key, posterKey: null, mediaKind: 'image', mediaMime: 'image/webp',
            mediaBytes: (await fs.stat(path.join(this.root, main.key))).size, width: main.width, height: main.height, durationMs: null };
        } else {
          if (!videoMimes.includes(media.mime) || !files.poster) throw new AuthError(400, 'POSTER_REQUIRED', 'Video banners require a poster image.');
          const info = await inspectVideo(media.path, media.mime, media.size);
          const poster = await image(files.poster, 1200);
          const key = newUuid() + '.' + info.extension;
          await fs.rename(media.path, path.join(this.root, key)); keys.push(key);
          assets = { mediaKey: key, smallKey: null, posterKey: poster.key, mediaKind: 'video', mediaMime: info.mime,
            mediaBytes: media.size, width: info.width, height: info.height, durationMs: info.durationMs };
        }
        return { input, assets };
      } catch (err) { await this.remove(keys); throw err; }
    } finally { await fs.rm(temp, { recursive: true, force: true }); }
  }
  async remove(keys: Array<string | null>) {
    await Promise.all(keys.filter((k): k is string => !!k && /^[0-9a-f-]{36}\.(webp|mp4|webm)$/.test(k))
      .map(k => fs.unlink(path.join(this.root, k)).catch(() => {})));
  }
}
