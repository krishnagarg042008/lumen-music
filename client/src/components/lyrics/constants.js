export const LYRIC_STYLES = [
  { id: 'editorial', label: 'Editorial', desc: 'A24 serif + liquid sweep' },
  { id: 'wave', label: 'Silk Wave', desc: 'Flowing ribbon wave lyrics' },
  { id: 'collage', label: 'Cutout Zine', desc: 'Magazine ransom cutout pop' },
  { id: 'constellation', label: 'Star Map', desc: 'Connected constellation sky' },
  { id: 'kinetic', label: 'Kinetic Stage', desc: '3D hyperspace word tunnel' },
  { id: 'vapor', label: 'Vapor Reveal', desc: 'Dreamy blur-to-sharp focus' },
  { id: 'drum3d', label: '3D Drum', desc: 'Curved spatial 3D cylinder' },
  { id: 'neon', label: 'Neon Tokyo', desc: 'Chromatic RGB beat glow' },
  { id: 'ink', label: 'Ink Slash', desc: 'Manga brush-stroke highlight' },
  { id: 'terminal', label: 'Tape Terminal', desc: 'Nothing OS mono + cursor' },
];

export const STAGE_STYLE_IDS = new Set(['kinetic', 'wave', 'collage', 'constellation']);

export const SCRIPT_MODES = [
  { id: 'original', label: 'Original' },
  { id: 'romanize', label: 'Roman' },
  { id: 'translate', label: 'English' },
];

export const FALLBACK_PALETTE = {
  primary: '99, 102, 241',
  secondary: '236, 72, 153',
  tertiary: '14, 165, 233',
};

export const SOFT_RADIAL_MASK = {
  maskImage:
    'radial-gradient(ellipse 74% 72% at 50% 50%, #000 54%, rgba(0,0,0,0.45) 78%, transparent 100%)',
  WebkitMaskImage:
    'radial-gradient(ellipse 74% 72% at 50% 50%, #000 54%, rgba(0,0,0,0.45) 78%, transparent 100%)',
};

export const SOFT_EDGE_FADE_MASK = {
  maskImage:
    'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
  WebkitMaskImage:
    'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
};

export function formatTagTime(secs) {
  const s = Math.max(0, Math.floor(secs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function getWordProgress(word, effectiveTime) {
  return Math.max(
    0,
    Math.min(1, (effectiveTime - word.start) / Math.max(0.08, word.end - word.start))
  );
}

export function readClockTime(clockRef) {
  const c = clockRef?.current;
  if (!c) return 0;
  return c.playing
    ? c.baseTime + (performance.now() - c.capturedAt) / 1000
    : c.baseTime;
}

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function extractLineWords(line) {
  if (line.words && line.words.length) return line.words;
  const tokens = (line.text || '').split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const start = line.time || 0;
  const end = Math.max(start + 1.2, line.endTime || start + 2.6);
  const span = (end - start) / tokens.length;
  return tokens.map((text, idx) => ({
    text,
    start: start + idx * span,
    end: start + (idx + 1) * span,
  }));
}
