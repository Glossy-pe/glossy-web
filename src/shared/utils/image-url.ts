export const IMAGE_SIZES = {
  mini: 200,
  thumb: 400,
  medium: 900,
  large: 1600,
} as const;

// Dominio propio de tu bucket R2 (proxied por Cloudflare)
const CDN_ORIGIN = 'https://img.mimarca.pe';
const CLOUDINARY_HOST = 'res.cloudinary.com';

function qualityForWidth(width: number): number {
  if (width <= 200) return 60;
  if (width <= 450) return 70;
  if (width <= 1000) return 78;
  return 85;
}

export function cfImage(url: string | null | undefined, width: number): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    const quality = qualityForWidth(width);

    // 1. Cloudflare R2 (img.mimarca.pe)
    if (u.origin === CDN_ORIGIN) {
      if (u.pathname.startsWith('/cdn-cgi/')) return url;
      return `${CDN_ORIGIN}/cdn-cgi/image/width=${width},quality=${quality},format=auto,fit=scale-down,onerror=redirect${u.pathname}`;
    }

    // 2. Cloudinary (res.cloudinary.com/.../image/upload/...)
    if (u.hostname === CLOUDINARY_HOST && u.pathname.includes('/image/upload/')) {
      const marker = '/image/upload/';
      const idx = u.pathname.indexOf(marker);
      const after = u.pathname.slice(idx + marker.length);
      // Evita duplicar si ya tiene transformaciones (ej. w_400,...)
      if (/^(?:[a-z]{1,3}_[^/]+,?)+\//.test(after)) return url;
      const transformedPath = `${u.pathname.slice(0, idx + marker.length)}w_${width},q_${quality},f_auto,c_limit/${after}`;
      return `${u.origin}${transformedPath}${u.search}`;
    }

    return url;
  } catch {
    return url;
  }
}
