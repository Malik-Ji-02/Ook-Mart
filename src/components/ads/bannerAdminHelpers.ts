import { getAccessToken } from '../../app/authClient';
import { getAdminToken } from '../../admin/adminApi';
import type { AdminBanner } from '../../data/homeBannersApi';

export const istInput = (utc: string | null) => utc ? new Date(Date.parse(utc) + 330 * 60000).toISOString().slice(0, 16) : '';
export const utcInput = (ist: string) => ist ? new Date(new Date(ist + 'Z').getTime() - 330 * 60000).toISOString() : null;
export function initialFields(b?: AdminBanner) {
  return { cityCode: b?.cityCode || '', titleInternal: b?.titleInternal || '', advertiserName: b?.advertiserName || '', notes: b?.notes || '',
    altText: b?.altText || '', clickKind: b?.clickKind || 'none', clickTarget: b?.clickTarget || '',
    startUtc: istInput(b?.startUtc || null), endUtc: istInput(b?.endUtc || null),
    isActive: b?.isActive ?? true, sortOrder: b?.sortOrder ?? 0 };
}
export function uploadBanner(url: string, form: FormData, progress: (n: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(url.endsWith('/media') ? 'PUT' : 'POST', url);
    xhr.withCredentials = true;
    const token = getAdminToken() || getAccessToken();
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.upload.onprogress = e => { if (e.lengthComputable) progress(Math.round(e.loaded / e.total * 100)); };
    xhr.onerror = () => reject(new Error('Upload failed.'));
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && body.success) resolve();
        else reject(new Error(body.error?.message || 'Upload failed.'));
      } catch { reject(new Error('Upload failed.')); }
    };
    xhr.send(form);
  });
}
export async function capturePoster(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true; video.preload = 'auto'; video.src = url;
    await new Promise<void>((resolve, reject) => { video.onloadeddata = () => resolve(); video.onerror = () => reject(new Error('Unable to read video.')); });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width < 800) throw new Error('The video frame must be at least 800 pixels wide.');
    ctx.drawImage(video, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Unable to capture frame.')), 'image/webp'));
    return new File([blob], 'poster.webp', { type: 'image/webp' });
  } finally { URL.revokeObjectURL(url); }
}
