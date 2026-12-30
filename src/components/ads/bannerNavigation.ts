/** Validate again at the navigation boundary before offering an external link. */
export function safeBannerUrl(target: string): URL | null {
  try {
    const url = new URL(target), host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (url.protocol !== 'https:' || url.username || url.password || !host.includes('.') ||
        /(?:^|\.)(localhost|local|localdomain|internal|lan|home)$/.test(host) || host.includes(':')) return null;
    const parts = host.split('.').map(Number);
    if (parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
          (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))) return null;
    }
    return url;
  } catch { return null; }
}
