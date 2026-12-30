import fs from 'node:fs/promises';
import { AuthError } from './otpService.js';

type VideoInfo = { width: number; height: number; durationMs: number; mime: string; extension: string };
function bad(): never { throw new AuthError(400, 'INVALID_VIDEO', 'Use a valid H.264 MP4 or WebM video up to 30 seconds.'); }

function boxes(buf: Buffer, start = 0, end = buf.length): Array<{ type: string; data: number; end: number }> {
  const result = [];
  for (let p = start; p + 8 <= end;) {
    const size = buf.readUInt32BE(p);
    if (size < 8 || p + size > end) return bad();
    result.push({ type: buf.toString('ascii', p + 4, p + 8), data: p + 8, end: p + size });
    p += size;
  }
  return result;
}
async function mp4(file: string, size: number): Promise<VideoInfo> {
  const handle = await fs.open(file, 'r');
  try {
    let moov: Buffer | null = null;
    let ftyp = false, mdat = false;
    for (let p = 0; p + 8 <= size;) {
      const head = Buffer.alloc(8);
      if ((await handle.read(head, 0, 8, p)).bytesRead !== 8) return bad();
      const length = head.readUInt32BE(0), type = head.toString('ascii', 4, 8);
      if (length < 8 || p + length > size) return bad();
      if (type === 'ftyp') ftyp = p === 0 && length >= 16;
      if (type === 'mdat') mdat = true;
      if (type === 'moov') {
        if (length > 4 * 1024 * 1024) return bad();
        moov = Buffer.alloc(length - 8);
        if ((await handle.read(moov, 0, moov.length, p + 8)).bytesRead !== moov.length) return bad();
      }
      p += length;
    }
    if (!ftyp || !mdat || !moov) return bad();
    const top = boxes(moov);
    const mvhd = top.find(b => b.type === 'mvhd');
    if (!mvhd || moov[mvhd.data] !== 0 || mvhd.end - mvhd.data < 20) return bad();
    const scale = moov.readUInt32BE(mvhd.data + 12), ticks = moov.readUInt32BE(mvhd.data + 16);
    const durationMs = Math.round(ticks / scale * 1000);
    for (const track of top.filter(b => b.type === 'trak')) {
      const children = boxes(moov, track.data, track.end);
      const tkhd = children.find(b => b.type === 'tkhd');
      const mdia = children.find(b => b.type === 'mdia');
      if (!tkhd || !mdia || tkhd.end - tkhd.data < 84) continue;
      const md = boxes(moov, mdia.data, mdia.end).find(b => b.type === 'minf');
      if (!md) continue;
      const stbl = boxes(moov, md.data, md.end).find(b => b.type === 'stbl');
      if (!stbl) continue;
      const stsd = boxes(moov, stbl.data, stbl.end).find(b => b.type === 'stsd');
      if (!stsd || stsd.data + 16 > stsd.end) continue;
      const codec = moov.toString('ascii', stsd.data + 12, stsd.data + 16);
      if (!['avc1', 'avc3'].includes(codec)) continue;
      const width = moov.readUInt32BE(tkhd.end - 8) / 65536;
      const height = moov.readUInt32BE(tkhd.end - 4) / 65536;
      if (!width || !height || !Number.isFinite(durationMs) || durationMs <= 0 || durationMs > 30000) return bad();
      return { width: Math.round(width), height: Math.round(height), durationMs, mime: 'video/mp4', extension: 'mp4' };
    }
    return bad();
  } finally { await handle.close(); }
}

// Read bounded WebM metadata, including Info and the first video track.
function vint(buf: Buffer, p: number, id = false): { value: number; next: number } {
  if (p >= buf.length || !buf[p]) return bad();
  let n = 1, mask = 0x80;
  while (!(buf[p] & mask) && n < 8) { n++; mask >>= 1; }
  if (p + n > buf.length || (id && n > 4)) return bad();
  let value = id ? buf[p] : buf[p] & (mask - 1);
  for (let i = 1; i < n; i++) value = value * 256 + buf[p + i];
  return { value, next: p + n };
}
function elements(buf: Buffer, from: number, end: number) {
  const out: Array<{ id: number; from: number; end: number }> = [];
  for (let p = from; p < end;) {
    const id = vint(buf, p, true), size = vint(buf, id.next);
    const finish = size.next + size.value;
    if (finish > end || !Number.isSafeInteger(finish)) {
      out.push({ id: id.value, from: size.next, end }); break;
    }
    out.push({ id: id.value, from: size.next, end: finish });
    p = finish;
  }
  return out;
}
function uint(buf: Buffer, from: number, end: number) {
  if (end - from > 6 || end <= from) return bad();
  return buf.readUIntBE(from, end - from);
}
async function webm(file: string): Promise<VideoInfo> {
  const handle = await fs.open(file, 'r');
  const buf = Buffer.alloc(1024 * 1024);
  try {
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    const b = buf.subarray(0, bytesRead);
    const root = elements(b, 0, b.length);
    const header = root.find(e => e.id === 0x1a45dfa3);
    const segment = root.find(e => e.id === 0x18538067);
    if (!header || !segment || !b.subarray(header.from, header.end).includes(Buffer.from('webm'))) return bad();
    const seg = elements(b, segment.from, segment.end);
    const info = seg.find(e => e.id === 0x1549a966), tracks = seg.find(e => e.id === 0x1654ae6b);
    if (!info || !tracks) return bad();
    const fields = elements(b, info.from, info.end);
    const scale = fields.find(e => e.id === 0x2ad7b1), dur = fields.find(e => e.id === 0x4489);
    if (!dur || ![4, 8].includes(dur.end - dur.from)) return bad();
    const durationMs = Math.round((dur.end - dur.from === 4 ? b.readFloatBE(dur.from) : b.readDoubleBE(dur.from)) *
      (scale ? uint(b, scale.from, scale.end) : 1000000) / 1000000);
    for (const track of elements(b, tracks.from, tracks.end).filter(e => e.id === 0xae)) {
      const tf = elements(b, track.from, track.end);
      const video = tf.find(e => e.id === 0xe0);
      const codec = tf.find(e => e.id === 0x86);
      if (!video || !codec || !['V_VP8', 'V_VP9', 'V_AV1'].includes(b.toString('ascii', codec.from, codec.end))) continue;
      const vf = elements(b, video.from, video.end);
      const w = vf.find(e => e.id === 0xb0), h = vf.find(e => e.id === 0xba);
      if (!w || !h || !Number.isFinite(durationMs) || durationMs <= 0 || durationMs > 30000) return bad();
      const width = uint(b, w.from, w.end), height = uint(b, h.from, h.end);
      if (!width || !height) return bad();
      return { width, height, durationMs, mime: 'video/webm', extension: 'webm' };
    }
    return bad();
  } finally { await handle.close(); }
}
export async function inspectVideo(file: string, mime: string, size: number): Promise<VideoInfo> {
  if (mime === 'video/mp4') return mp4(file, size);
  if (mime === 'video/webm') return webm(file);
  return bad();
}
