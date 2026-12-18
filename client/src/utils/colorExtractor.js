const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');

export const DEFAULT_PALETTE = {
  primary: '99, 102, 241',
  secondary: '236, 72, 153',
  tertiary: '14, 165, 233',
};

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h: h * 360, s, l };
}

export function extractPalette(thumbnailUrl) {
  return new Promise((resolve) => {
    if (!thumbnailUrl) return resolve(DEFAULT_PALETTE);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = thumbnailUrl.startsWith(`${API_BASE}/api/thumbnail`)
      ? thumbnailUrl
      : `${API_BASE}/api/thumbnail?url=${encodeURIComponent(thumbnailUrl)}`;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const size = 48;
        canvas.width = size;
        canvas.height = size;
        ctx.drawImage(img, 0, 0, size, size);

        const { data } = ctx.getImageData(0, 0, size, size);
        const buckets = Array.from({ length: 6 }, () => ({
          r: 0,
          g: 0,
          b: 0,
          weight: 0,
        }));

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const { h, s, l } = rgbToHsl(r, g, b);
          if (l < 0.14 || l > 0.88 || s < 0.18) continue;

          const bucketIdx = Math.floor(h / 60) % 6;
          const weight = s * (1 - Math.abs(l - 0.52) * 1.4);

          buckets[bucketIdx].r += r * weight;
          buckets[bucketIdx].g += g * weight;
          buckets[bucketIdx].b += b * weight;
          buckets[bucketIdx].weight += weight;
        }

        const ranked = buckets
          .filter((b) => b.weight > 0.5)
          .sort((a, b) => b.weight - a.weight)
          .map((b) => {
            const r = Math.min(255, Math.round(b.r / b.weight));
            const g = Math.min(255, Math.round(b.g / b.weight));
            const bl = Math.min(255, Math.round(b.b / b.weight));
            return `${r}, ${g}, ${bl}`;
          });

        if (ranked.length === 0) return resolve(DEFAULT_PALETTE);

        resolve({
          primary: ranked[0],
          secondary: ranked[1] || ranked[0],
          tertiary: ranked[2] || ranked[1] || DEFAULT_PALETTE.tertiary,
        });
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };

    img.onerror = () => resolve(DEFAULT_PALETTE);
  });
}
