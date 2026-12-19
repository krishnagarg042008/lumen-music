import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  SOFT_RADIAL_MASK,
  extractLineWords,
  prefersReducedMotion,
  readClockTime,
} from './constants';

function getMicroGlyph(rawWord) {
  const w = (rawWord || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (!w) return null;
  if (['down', 'low', 'fall', 'falling', 'drop', 'deep', 'neeche', 'niche'].includes(w)) return 'down';
  if (['up', 'high', 'rise', 'sky', 'fly', 'upar', 'aasman', 'aasmaan'].includes(w)) return 'up';
  if (['song', 'music', 'melody', 'tune', 'beat', 'gaana', 'dhun', 'geet'].includes(w)) return 'music';
  if (['time', 'clock', 'hour', 'moment', 'wait', 'waqt', 'samay', 'pal'].includes(w)) return 'clock';
  if (['heart', 'love', 'dil', 'pyar', 'pyaar', 'ishq', 'mohabbat', 'jaan'].includes(w)) return 'heart';
  if (['night', 'moon', 'midnight', 'raat', 'chaand', 'chand'].includes(w)) return 'moon';
  if (['star', 'stars', 'shine', 'light', 'spark', 'taare', 'sitare'].includes(w)) return 'star';
  if (['forever', 'always', 'endless', 'infinite', 'hamesha'].includes(w)) return 'infinity';
  return null;
}

function MicroGlyphIcon({ type }) {
  if (!type) return null;
  if (type === 'clock') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="ml-[0.2em] inline-block h-[0.68em] w-[0.68em] align-[-0.08em]"
        fill="currentColor"
      >
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path
          d="M12 6.8v5.4l3.6 2.1"
          stroke="#050508"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    );
  }
  if (type === 'heart') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="ml-[0.2em] inline-block h-[0.66em] w-[0.66em] align-[-0.06em]"
        fill="currentColor"
      >
        <path d="M12 21s-7.2-4.6-9.5-8.9C.7 8.7 2.5 4.5 6.4 4.5c2.2 0 3.7 1.2 4.6 2.6.9-1.4 2.4-2.6 4.6-2.6 3.9 0 5.7 4.2 3.9 7.6C19.2 16.4 12 21 12 21z" />
      </svg>
    );
  }
  const map = { down: '↓', up: '↑', music: '♪', moon: '☾', star: '✦', infinity: '∞' };
  return (
    <span className="ml-[0.18em] inline-block text-[0.78em] font-semibold opacity-95">
      {map[type]}
    </span>
  );
}

const STAGGER_PATTERN = [-62, 58, -36, 68, -46, 38, -66, 50];

const KineticHyperspaceStage = memo(function KineticHyperspaceStage({
  syncedLines,
  clockRef,
  isPlaying,
  syncOffset,
  onSeek,
  cinemaMode,
  palette,
}) {
  const starCanvasRef = useRef(null);
  const wordNodesRef = useRef(new Map());

  const allWords = useMemo(() => {
    const list = [];
    for (let li = 0; li < syncedLines.length; li++) {
      const words = extractLineWords(syncedLines[li]);
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const idx = list.length;
        list.push({
          idx,
          text: w.text,
          start: w.start,
          end: w.end,
          staggerX: STAGGER_PATTERN[idx % STAGGER_PATTERN.length],
          exitDrift: idx % 2 === 0 ? -1 : 1,
          glyph: getMicroGlyph(w.text),
        });
      }
    }
    return list;
  }, [syncedLines]);

  const [anchorState, setAnchorState] = useState({ words: allWords, anchor: -1 });
  const activeAnchor = anchorState.words === allWords ? anchorState.anchor : -1;
  const windowAnchor = Math.max(0, activeAnchor);

  const anchorRef = useRef(-1);
  const animatedIdxRef = useRef(-1);
  const lastActiveRef = useRef(-1);
  const warpRef = useRef(0);
  const offsetRef = useRef(syncOffset);
  const playingRef = useRef(isPlaying);
  const cinemaRef = useRef(cinemaMode);
  const paletteRef = useRef(palette);

  useEffect(() => { offsetRef.current = syncOffset; }, [syncOffset]);
  useEffect(() => { playingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { cinemaRef.current = cinemaMode; }, [cinemaMode]);
  useEffect(() => { paletteRef.current = palette; }, [palette]);

  useEffect(() => {
    animatedIdxRef.current = -1;
    lastActiveRef.current = -1;
    anchorRef.current = -1;
    warpRef.current = 0;
  }, [allWords]);

  useEffect(() => {
    const canvas = starCanvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    const reduced = prefersReducedMotion();

    const starCount = reduced ? 24 : 56;
    const stars = Array.from({ length: starCount }, (_, i) => ({
      x: (Math.random() - 0.5) * 2.1,
      y: (Math.random() - 0.5) * 2.1,
      z: Math.random() * 1.4 + 0.12,
      pz: 1.5,
      size: Math.random() * 1.15 + 0.45,
      tinted: i % 3 === 0,
    }));

    let rafId;

    const frame = () => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) return;

      const effTime = readClockTime(clockRef) + offsetRef.current;

      let targetIdx = -1;
      if (allWords.length) {
        for (let i = 0; i < allWords.length; i++) {
          if (effTime >= allWords[i].start - 0.05) targetIdx = i;
          else break;
        }
      }

      if (targetIdx !== lastActiveRef.current) {
        const jump = Math.abs(targetIdx - lastActiveRef.current);
        if (jump > 3 || lastActiveRef.current === -1 || reduced) {
          animatedIdxRef.current = targetIdx;
          warpRef.current = reduced ? 0 : 0.48;
        } else {
          warpRef.current = reduced ? 0 : 0.85;
        }
        lastActiveRef.current = targetIdx;

        if (targetIdx !== anchorRef.current) {
          anchorRef.current = targetIdx;
          setAnchorState({ words: allWords, anchor: targetIdx });
        }
      }

      const diff = targetIdx - animatedIdxRef.current;
      if (Math.abs(diff) < 0.002 || reduced) animatedIdxRef.current = targetIdx;
      else animatedIdxRef.current += diff * 0.18;

      warpRef.current *= playingRef.current ? 0.89 : 0.84;
      if (warpRef.current < 0.004) warpRef.current = 0;

      const curAnim = animatedIdxRef.current;
      const warp = warpRef.current;
      const isCin = cinemaRef.current;
      const pRgb = paletteRef.current?.primary || '255, 255, 255';

      if (canvas && ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w > 0 && h > 0) {
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          const cx = w / 2;
          const cy = h * 0.5;
          const speed = reduced ? 0 : (playingRef.current ? 0.002 : 0.0006) + warp * 0.04;

          for (let i = 0; i < starCount; i++) {
            const s = stars[i];
            s.pz = s.z;
            s.z -= speed;

            if (s.z <= 0.06) {
              s.x = (Math.random() - 0.5) * 2.1;
              s.y = (Math.random() - 0.5) * 2.1;
              s.z = 1.45;
              s.pz = 1.45;
            }

            const sx = cx + (s.x / s.z) * (w * 0.42);
            const sy = cy + (s.y / s.z) * (h * 0.42);
            const px = cx + (s.x / s.pz) * (w * 0.42);
            const py = cy + (s.y / s.pz) * (h * 0.42);
            const depthAlpha = Math.max(0, Math.min(0.65, (1.4 - s.z) * 0.55));
            const color = s.tinted ? pRgb : '255, 255, 255';

            if (!reduced && warp > 0.08) {
              ctx.strokeStyle = `rgba(${color}, ${(depthAlpha * (0.28 + warp * 0.55)).toFixed(3)})`;
              ctx.lineWidth = Math.max(0.6, (1.35 - s.z) * s.size);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(sx, sy);
              ctx.stroke();
            } else {
              ctx.fillStyle = `rgba(${color}, ${(depthAlpha * 0.48).toFixed(3)})`;
              const rad = Math.max(0.55, (1.35 - s.z) * s.size * 0.8);
              ctx.beginPath();
              ctx.arc(sx, sy, rad, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }

      const yRange = isCin ? 186 : 152;
      const xScale = isCin ? 1.25 : 0.95;
      const motionSpeed = Math.min(1, Math.abs(diff));

      wordNodesRef.current.forEach((el, wordIdx) => {
        const wordObj = allWords[wordIdx];
        if (!el || !wordObj) return;

        const rel = wordIdx - curAnim;
        if (rel < -1.05 || rel > 3.8) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }

        let tx = 0, ty = 0, sc = 1, op = 1, bl = 0, zIdx = 20;

        if (rel < 0) {
          const p = Math.min(1, -rel);
          const easeIn = p * p;
          sc = reduced ? 1 : 1 + easeIn * 2.6;
          ty = easeIn * (isCin ? 145 : 115);
          tx = wordObj.exitDrift * easeIn * 68;
          bl = reduced ? 0 : easeIn * 14;
          op = Math.max(0, 1 - Math.pow(p, 1.05) * 1.35);
          zIdx = 30;
        } else {
          sc = 1 / (1 + rel * 1.18);
          ty = -(1 - Math.pow(0.5, rel)) * yRange;
          const xFactor = Math.min(1, rel) * Math.pow(0.86, Math.max(0, rel - 1));
          tx = wordObj.staggerX * xScale * xFactor;
          op = Math.max(0, Math.pow(0.4, rel));
          bl = reduced ? 0 : rel * 1.2 + (rel < 0.35 ? motionSpeed * 3.5 : 0);
          zIdx = Math.round(25 - rel * 4);
        }

        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
        el.style.opacity = op.toFixed(3);
        el.style.filter = bl > 0.2 ? `blur(${bl.toFixed(1)}px)` : 'none';
        el.style.zIndex = String(zIdx);
        el.style.pointerEvents = rel >= -0.15 && rel <= 2.6 ? 'auto' : 'none';
        el.style.textShadow =
          Math.abs(rel) < 0.32
            ? `0 0 32px rgba(${pRgb}, 0.55), 0 0 18px rgba(255,255,255,0.32)`
            : 'none';
      });
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [allWords, clockRef]);

  const visibleWords = useMemo(() => {
    const start = Math.max(0, windowAnchor - 2);
    const end = Math.min(allWords.length, windowAnchor + 5);
    return allWords.slice(start, end);
  }, [allWords, windowAnchor]);

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden select-none">
      <canvas
        ref={starCanvasRef}
        style={SOFT_RADIAL_MASK}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <div
        className="pointer-events-none absolute h-64 w-64 rounded-full blur-3xl opacity-25"
        style={{
          background: `radial-gradient(circle, rgba(${palette.primary}, 0.65), transparent 72%)`,
        }}
      />

      <div className="relative flex h-full w-full items-center justify-center">
        {visibleWords.map((w) => (
          <button
            key={w.idx}
            type="button"
            ref={(el) => {
              if (el) wordNodesRef.current.set(w.idx, el);
              else wordNodesRef.current.delete(w.idx);
            }}
            onClick={() => onSeek(Math.max(0, w.start - syncOffset))}
            style={{ opacity: 0 }}
            className={`absolute flex cursor-pointer items-center justify-center whitespace-nowrap py-2 font-bold leading-normal tracking-[-0.02em] text-white will-change-transform ${
              cinemaMode ? 'text-6xl sm:text-8xl' : 'text-5xl sm:text-7xl'
            }`}
          >
            <span>{w.text}</span>
            <MicroGlyphIcon type={w.glyph} />
          </button>
        ))}

        {allWords.length > 0 && activeAnchor === -1 && (
          <div className="pointer-events-none absolute bottom-12 flex items-center gap-2 opacity-40">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            <span className="font-mono-hud text-[10px] tracking-[0.26em] text-white/75">
              HYPERSPACE STANDBY
            </span>
          </div>
        )}
      </div>
    </div>
  );
});

export default KineticHyperspaceStage;
