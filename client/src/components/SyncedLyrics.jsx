import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Trash2,
  Loader2,
  Maximize2,
  Minimize2,
  Radio,
  Minus,
  Plus,
  RotateCcw,
  Wand2,
  Check,
  Languages,
  Search,
  X,
  Shuffle,
  GripVertical,
} from 'lucide-react';
import {
  applyTransformedSynced,
  transformLyricsLines,
} from '../utils/lyrics';

const LYRIC_STYLES = [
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

const STAGE_STYLE_IDS = new Set(['kinetic', 'wave', 'collage', 'constellation']);

const SCRIPT_MODES = [
  { id: 'original', label: 'Original' },
  { id: 'romanize', label: 'Roman' },
  { id: 'translate', label: 'English' },
];

const FALLBACK_PALETTE = {
  primary: '99, 102, 241',
  secondary: '236, 72, 153',
  tertiary: '14, 165, 233',
};

const SOFT_RADIAL_MASK = {
  maskImage:
    'radial-gradient(ellipse 74% 72% at 50% 50%, #000 54%, rgba(0,0,0,0.45) 78%, transparent 100%)',
  WebkitMaskImage:
    'radial-gradient(ellipse 74% 72% at 50% 50%, #000 54%, rgba(0,0,0,0.45) 78%, transparent 100%)',
};

const SOFT_EDGE_FADE_MASK = {
  maskImage:
    'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
  WebkitMaskImage:
    'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
};

function formatTagTime(secs) {
  const s = Math.max(0, Math.floor(secs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getWordProgress(word, effectiveTime) {
  return Math.max(
    0,
    Math.min(1, (effectiveTime - word.start) / Math.max(0.08, word.end - word.start))
  );
}

function readClockTime(clockRef) {
  const c = clockRef?.current;
  if (!c) return 0;
  return c.playing
    ? c.baseTime + (performance.now() - c.capturedAt) / 1000
    : c.baseTime;
}

function extractLineWords(line) {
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

// ---------------- ISOLATED 60FPS ACTIVE WORD RENDERER ----------------
const ActiveWordRenderer = memo(function ActiveWordRenderer({
  line,
  lyricStyle,
  clockRef,
  isPlaying,
  syncOffset,
  palette,
  seekTick,
}) {
  const [effTime, setEffTime] = useState(
    () => readClockTime(clockRef) + syncOffset
  );

  useEffect(() => {
    setEffTime(readClockTime(clockRef) + syncOffset);
    if (!isPlaying) return;

    let rafId;
    const tick = () => {
      if (!document.hidden) {
        setEffTime(readClockTime(clockRef) + syncOffset);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clockRef, isPlaying, syncOffset, seekTick, line.time]);

  if (!line.words?.length) return line.text;

  if (lyricStyle === 'editorial' || lyricStyle === 'drum3d') {
    return line.words.map((w, wIdx) => {
      const p = getWordProgress(w, effTime);
      const singing = p > 0 && p < 1;
      return (
        <span
          key={wIdx}
          className="lyric-word mr-[0.24em]"
          style={{
            '--fill': `${(p * 100).toFixed(1)}%`,
            transform: singing ? 'translateY(-2px)' : 'translateY(0)',
            filter:
              p >= 0.95
                ? 'drop-shadow(0 0 14px rgba(255,255,255,0.4))'
                : 'none',
          }}
        >
          {w.text}
        </span>
      );
    });
  }

  if (lyricStyle === 'vapor') {
    return line.words.map((w, wIdx) => {
      const p = getWordProgress(w, effTime);
      const eased = 1 - Math.pow(1 - p, 2.2);
      const blurPx = ((1 - eased) * 7.5).toFixed(2);
      const opacity = (0.2 + eased * 0.8).toFixed(3);
      const liftY = ((1 - eased) * 7).toFixed(2);
      return (
        <span
          key={wIdx}
          className="mr-[0.26em] inline-block text-white will-change-transform"
          style={{
            opacity,
            filter: `blur(${blurPx}px) drop-shadow(0 0 ${(eased * 18).toFixed(
              1
            )}px rgba(255,255,255,${(eased * 0.45).toFixed(2)}))`,
            transform: `translateY(${liftY}px) scale(${(0.96 + eased * 0.05).toFixed(3)})`,
          }}
        >
          {w.text}
        </span>
      );
    });
  }

  if (lyricStyle === 'neon') {
    return line.words.map((w, wIdx) => {
      const p = getWordProgress(w, effTime);
      const singing = p > 0 && p < 1;
      const done = p >= 1;
      return (
        <span
          key={wIdx}
          className="mr-[0.25em] inline-block transition-transform duration-150"
          style={{
            color: p > 0 ? '#ffffff' : 'rgba(255,255,255,0.22)',
            transform: singing ? 'translateY(-3px) scale(1.06)' : 'scale(1)',
            textShadow: singing
              ? `-2.5px 0 rgba(${palette.secondary}, 0.95), 2.5px 0 rgba(${palette.tertiary}, 0.95), 0 0 22px rgba(${palette.primary}, 0.95), 0 0 42px rgba(${palette.primary}, 0.65)`
              : done
              ? `0 0 14px rgba(${palette.primary}, 0.75), 0 0 28px rgba(${palette.secondary}, 0.4)`
              : 'none',
          }}
        >
          {w.text}
        </span>
      );
    });
  }

  if (lyricStyle === 'ink') {
    return line.words.map((w, wIdx) => {
      const p = getWordProgress(w, effTime);
      const lit = p > 0.04;
      const singing = p > 0 && p < 1;
      return (
        <span
          key={wIdx}
          className="relative mb-1.5 mr-[0.28em] inline-block px-1.5 py-0.5"
        >
          <span
            className="pointer-events-none absolute inset-0 -z-10 origin-left"
            style={{
              background: singing
                ? `linear-gradient(90deg, #ffffff, rgba(${palette.primary}, 0.95))`
                : '#ffffff',
              transform: `skewX(-10deg) scaleX(${p.toFixed(3)})`,
              boxShadow: lit ? `0 6px 24px rgba(${palette.primary}, 0.4)` : 'none',
            }}
          />
          <span
            className="relative z-10 transition-colors duration-150"
            style={{
              color: p > 0.35 ? '#050508' : 'rgba(255,255,255,0.42)',
            }}
          >
            {w.text}
          </span>
        </span>
      );
    });
  }

  if (lyricStyle === 'terminal') {
    let currentWordIdx = -1;
    for (let i = 0; i < line.words.length; i++) {
      if (effTime >= line.words[i].start) currentWordIdx = i;
    }

    return line.words.map((w, wIdx) => {
      const p = getWordProgress(w, effTime);
      const isCurrentWord = wIdx === currentWordIdx;
      return (
        <span
          key={wIdx}
          className="mr-[0.38em] inline-block transition-colors duration-150"
          style={{
            color: p > 0.05 ? '#ffffff' : 'rgba(255,255,255,0.25)',
            textShadow: isCurrentWord
              ? `0 0 18px rgba(${palette.primary}, 0.9)`
              : 'none',
          }}
        >
          {w.text}
          {isCurrentWord && (
            <span
              className="terminal-cursor ml-1 inline-block h-[0.85em] w-[0.42em] align-middle"
              style={{ backgroundColor: `rgb(${palette.primary})` }}
            />
          )}
        </span>
      );
    });
  }

  return line.text;
});

// ---------------- 1. SILK WAVE RIBBON STAGE ----------------
const WaveRibbonStage = memo(function WaveRibbonStage({
  syncedLines,
  clockRef,
  isPlaying,
  syncOffset,
  onSeek,
  cinemaMode,
  palette,
}) {
  const canvasRef = useRef(null);
  const wordNodesRef = useRef(new Map());

  const allWords = useMemo(() => {
    const list = [];
    let cursorX = 0;
    const charW = cinemaMode ? 18 : 14;
    const baseGap = cinemaMode ? 52 : 40;

    for (let li = 0; li < syncedLines.length; li++) {
      const words = extractLineWords(syncedLines[li]);
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const estW = Math.max(54, w.text.length * charW + 30);
        const xPos = cursorX + estW / 2;
        cursorX += estW + baseGap + (wi === words.length - 1 ? 26 : 0);
        list.push({
          idx: list.length,
          text: w.text,
          start: w.start,
          end: w.end,
          xPos,
        });
      }
    }
    return list;
  }, [syncedLines, cinemaMode]);

  const [windowAnchor, setWindowAnchor] = useState(0);
  const anchorStateRef = useRef(0);
  const scrollXRef = useRef(0);
  const lastActiveRef = useRef(-1);
  const offsetRef = useRef(syncOffset);
  const playingRef = useRef(isPlaying);
  const paletteRef = useRef(palette);
  const cinemaRef = useRef(cinemaMode);

  useEffect(() => { offsetRef.current = syncOffset; }, [syncOffset]);
  useEffect(() => { playingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { paletteRef.current = palette; }, [palette]);
  useEffect(() => { cinemaRef.current = cinemaMode; }, [cinemaMode]);

  useEffect(() => {
    lastActiveRef.current = -1;
    anchorStateRef.current = 0;
    scrollXRef.current = allWords[0]?.xPos || 0;
    setWindowAnchor(0);
  }, [allWords]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    let rafId;
    let phase = 0;

    function computeWaveY(px, w, h, ph) {
      const nx = (px - w / 2) / Math.max(1, w * 0.5);
      const baseY = h * 0.58;
      const amp = h * 0.068;
      const crest = -Math.exp(-(nx * nx) * 5.2) * (h * 0.055);
      const s1 = Math.sin(nx * Math.PI * 1.35 - ph) * amp;
      const s2 = Math.cos(nx * Math.PI * 2.15 + ph * 0.65) * (amp * 0.34);
      const env = Math.max(0.15, 1 - Math.abs(nx) * 0.38);
      return baseY + (s1 + s2) * env + crest;
    }

    const frame = () => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) return;

      const effTime = readClockTime(clockRef) + offsetRef.current;
      let targetIdx = 0;
      if (allWords.length) {
        let found = -1;
        for (let i = 0; i < allWords.length; i++) {
          if (effTime >= allWords[i].start - 0.08) found = i;
          else break;
        }
        targetIdx = Math.max(0, found);
      }

      if (targetIdx !== lastActiveRef.current) {
        const jump = Math.abs(targetIdx - lastActiveRef.current);
        if (jump > 4 || lastActiveRef.current === -1) {
          scrollXRef.current = allWords[targetIdx]?.xPos || 0;
        }
        lastActiveRef.current = targetIdx;
        if (targetIdx !== anchorStateRef.current) {
          anchorStateRef.current = targetIdx;
          setWindowAnchor(targetIdx);
        }
      }

      const targetX = allWords[targetIdx]?.xPos || 0;
      scrollXRef.current += (targetX - scrollXRef.current) * 0.14;
      phase += playingRef.current ? 0.022 : 0.006;

      if (!canvas || !ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const pRgb = paletteRef.current?.primary || '255, 255, 255';

      const strands = [
        { phaseOff: 0, yOff: 0, width: 2.1, alpha: 0.92, blur: 16, color: '255, 255, 255' },
        { phaseOff: 0.55, yOff: 4, width: 1.25, alpha: 0.34, blur: 10, color: '255, 255, 255' },
        { phaseOff: -0.7, yOff: -3, width: 1.15, alpha: 0.3, blur: 14, color: pRgb },
      ];

      for (const st of strands) {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, `rgba(${st.color}, 0)`);
        grad.addColorStop(0.16, `rgba(${st.color}, ${st.alpha * 0.45})`);
        grad.addColorStop(0.5, `rgba(${st.color}, ${st.alpha})`);
        grad.addColorStop(0.84, `rgba(${st.color}, ${st.alpha * 0.45})`);
        grad.addColorStop(1, `rgba(${st.color}, 0)`);

        ctx.beginPath();
        const step = 6;
        for (let px = 0; px <= w + step; px += step) {
          const py = computeWaveY(px, w, h, phase + st.phaseOff) + st.yOff;
          if (px === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = st.width;
        ctx.shadowColor = `rgba(${st.color}, 0.75)`;
        ctx.shadowBlur = st.blur;
        ctx.stroke();
      }

      const centerY = computeWaveY(w / 2, w, h, phase);
      const glow = ctx.createRadialGradient(w / 2, centerY, 0, w / 2, centerY, 24);
      glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
      glow.addColorStop(0.28, 'rgba(255, 255, 255, 0.48)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(w / 2, centerY, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      const curX = scrollXRef.current;
      const focusSpread = cinemaRef.current ? 115 : 88;
      const liftBase = cinemaRef.current ? 16 : 12;
      const liftActive = cinemaRef.current ? 46 : 36;

      wordNodesRef.current.forEach((el, wordIdx) => {
        const wordObj = allWords[wordIdx];
        if (!el || !wordObj) return;

        const dx = wordObj.xPos - curX;
        const px = w / 2 + dx;
        if (px < -140 || px > w + 140) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }

        const yMid = computeWaveY(px, w, h, phase);
        const yBefore = computeWaveY(px - 6, w, h, phase);
        const yAfter = computeWaveY(px + 6, w, h, phase);
        const slopeRad = Math.atan2(yAfter - yBefore, 12);
        const slopeDeg = (slopeRad * 180) / Math.PI;

        const focus = Math.exp(-(dx * dx) / (focusSpread * focusSpread));
        const edgeFade = Math.max(0, 1 - Math.pow(Math.abs(dx) / (w * 0.52), 1.8));
        const angleDeg = slopeDeg * (1 - focus * 0.92);
        const scale = 0.48 + focus * 0.56;
        const py = yMid - liftBase - focus * liftActive;
        const opacity = edgeFade * (0.38 + focus * 0.62);

        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(
          1
        )}px, 0) translate(-50%, -50%) rotate(${angleDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.filter =
          focus > 0.55
            ? `drop-shadow(0 0 ${(focus * 22).toFixed(1)}px rgba(255,255,255,0.45))`
            : `blur(${((1 - edgeFade) * 1.6).toFixed(1)}px)`;
        el.style.zIndex = String(Math.round(10 + focus * 20));
        el.style.pointerEvents = opacity > 0.15 ? 'auto' : 'none';
      });
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [allWords, clockRef]);

  const visibleWords = useMemo(() => {
    const start = Math.max(0, windowAnchor - 6);
    const end = Math.min(allWords.length, windowAnchor + 7);
    return allWords.slice(start, end);
  }, [allWords, windowAnchor]);

  return (
    <div
      style={SOFT_EDGE_FADE_MASK}
      className="relative flex flex-1 items-center justify-center overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {visibleWords.map((w) => (
        <button
          key={w.idx}
          type="button"
          ref={(el) => {
            if (el) wordNodesRef.current.set(w.idx, el);
            else wordNodesRef.current.delete(w.idx);
          }}
          onClick={() => onSeek(Math.max(0, w.start - syncOffset))}
          style={{ left: 0, top: 0, opacity: 0 }}
          className={`absolute cursor-pointer whitespace-nowrap py-1 font-bold leading-normal tracking-[-0.025em] text-white will-change-transform ${
            cinemaMode ? 'text-6xl sm:text-7xl' : 'text-4xl sm:text-5xl'
          }`}
        >
          {w.text}
        </button>
      ))}
    </div>
  );
});

// ---------------- 2. CUTOUT ZINE COLLAGE STAGE ----------------
const CONNECTOR_WORDS = new Set([
  'the', 'on', 'in', 'of', 'to', 'a', 'an', 'and', 'or', 'is', 'it', 'at', 'by',
  'for', 'my', 'me', 'ya', 'ka', 'ki', 'ke', 'ko', 'se', 'ne', 'pe', 'ho', 'na',
  'hai', 'mein', 'tu', 'te', 'da', 'di', 'de',
]);

function getCutoutVariant(wordText, wIdx, totalWords, lineIdx) {
  const clean = (wordText || '').toLowerCase().replace(/[^a-z\u0900-\u097f\u0a00-\u0a7f]/g, '');
  const hash = (lineIdx * 31 + wIdx * 17 + clean.length * 7) % 100;
  const tilt = (((hash % 7) - 3) * 0.9).toFixed(1);

  if (CONNECTOR_WORDS.has(clean) && totalWords > 2) {
    return { kind: 'italic', tilt: (((hash % 5) - 2) * 1.1).toFixed(1) };
  }
  if (wIdx === totalWords - 1 && totalWords >= 2) {
    return { kind: hash % 2 === 0 ? 'cream' : 'darkbox', tilt };
  }
  if (wIdx === 1 && totalWords >= 3) {
    return { kind: hash % 2 === 0 ? 'silver' : 'darkbox', tilt };
  }
  if (clean.length >= 6 && wIdx > 0 && hash % 3 === 0) {
    return { kind: hash % 2 === 0 ? 'darkbox' : 'cream', tilt };
  }
  return { kind: 'bold', tilt: (((hash % 5) - 2) * 0.6).toFixed(1) };
}

const CutoutCollageStage = memo(function CutoutCollageStage({
  syncedLines,
  clockRef,
  isPlaying,
  syncOffset,
  onSeek,
  cinemaMode,
  seekTick,
}) {
  const [effTime, setEffTime] = useState(
    () => readClockTime(clockRef) + syncOffset
  );

  useEffect(() => {
    setEffTime(readClockTime(clockRef) + syncOffset);
    if (!isPlaying) return;

    let rafId;
    const tick = () => {
      if (!document.hidden) {
        setEffTime(readClockTime(clockRef) + syncOffset);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clockRef, isPlaying, syncOffset, seekTick]);

  const activeLineIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (effTime >= syncedLines[i].time - 0.1) idx = i;
      else break;
    }
    return idx;
  }, [syncedLines, effTime]);

  const activeLine = activeLineIdx >= 0 ? syncedLines[activeLineIdx] : null;
  const words = useMemo(
    () => (activeLine ? extractLineWords(activeLine) : []),
    [activeLine]
  );
  const nextLine =
    activeLineIdx >= 0 ? syncedLines[activeLineIdx + 1] : syncedLines[0];

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 select-none">
      {!activeLine ? (
        <div className="text-center opacity-50">
          <p className="font-mono-hud text-[10px] tracking-[0.28em] text-white/70">
            CUTOUT ZINE // STANDBY
          </p>
          {nextLine && (
            <p className="font-editorial mt-3 text-2xl italic text-white/55">
              {nextLine.text}
            </p>
          )}
        </div>
      ) : (
        <div
          key={`${activeLine.time}-${activeLineIdx}`}
          className={`flex max-w-3xl flex-wrap items-center justify-center ${
            cinemaMode ? 'gap-x-4 gap-y-4' : 'gap-x-3 gap-y-3'
          }`}
        >
          {words.map((w, wIdx) => {
            const revealed = effTime >= w.start - 0.08;
            const isCurrent = effTime >= w.start - 0.08 && effTime <= w.end + 0.12;
            const variant = getCutoutVariant(
              w.text,
              wIdx,
              words.length,
              activeLineIdx
            );

            let styleCls = '';
            if (variant.kind === 'cream') {
              styleCls = `bg-[#efece3] text-[#09090c] font-black uppercase tracking-[-0.03em] shadow-[0_14px_34px_rgba(0,0,0,0.65)] ${
                cinemaMode
                  ? 'px-5 py-1.5 text-5xl sm:text-6xl'
                  : 'px-3.5 py-1 text-3xl sm:text-5xl'
              }`;
            } else if (variant.kind === 'darkbox') {
              styleCls = `bg-[#23252c] text-white font-black uppercase tracking-[-0.02em] border border-white/12 shadow-[0_14px_34px_rgba(0,0,0,0.65)] ${
                cinemaMode
                  ? 'px-5 py-1.5 text-5xl sm:text-6xl'
                  : 'px-3.5 py-1 text-3xl sm:text-5xl'
              }`;
            } else if (variant.kind === 'silver') {
              styleCls = `bg-[#c5c7ce] text-[#09090c] font-extrabold lowercase tracking-[-0.02em] shadow-[0_14px_34px_rgba(0,0,0,0.65)] ${
                cinemaMode
                  ? 'px-4 py-1 text-4xl sm:text-6xl'
                  : 'px-3 py-0.5 text-3xl sm:text-4xl'
              }`;
            } else if (variant.kind === 'italic') {
              styleCls = `font-editorial italic text-white/95 self-start ${
                cinemaMode ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-4xl'
              }`;
            } else {
              styleCls = `font-black tracking-[-0.03em] text-white ${
                wIdx === 0 ? 'uppercase' : ''
              } ${
                cinemaMode ? 'text-5xl sm:text-7xl' : 'text-3xl sm:text-5xl'
              }`;
            }

            return (
              <button
                key={`${activeLineIdx}-${wIdx}`}
                type="button"
                onClick={() => onSeek(Math.max(0, w.start - syncOffset))}
                style={{
                  opacity: revealed ? 1 : 0,
                  transform: revealed
                    ? `rotate(${variant.tilt}deg) scale(${isCurrent ? 1.05 : 1})`
                    : `rotate(${variant.tilt}deg) translateY(18px) scale(0.76)`,
                  transition:
                    'opacity 190ms ease-out, transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className={`inline-flex cursor-pointer items-center justify-center leading-none will-change-transform ${styleCls}`}
              >
                {w.text}
              </button>
            );
          })}
        </div>
      )}

      {nextLine && activeLine && (
        <p className="font-mono-hud pointer-events-none absolute bottom-6 max-w-md truncate text-[10px] tracking-[0.2em] text-white/30">
          NEXT // {nextLine.text.toUpperCase()}
        </p>
      )}
    </div>
  );
});

// ---------------- 3. STAR MAP CONSTELLATION STAGE (SEAMLESS BLEND) ----------------
function seededRandom(seed) {
  let s = (seed * 1664525 + 1013904223) % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function buildConstellationLayout(words, chunkSeed) {
  const rand = seededRandom(chunkSeed + 29);
  const placed = [];

  for (let i = 0; i < words.length; i++) {
    let best = { nx: 0.5, ny: 0.44 };
    let bestScore = -Infinity;
    const prev = placed[i - 1];

    // Gentle left-to-right / organic arc drift so lines never tangle into messy sharp zig-zags
    const progress = words.length > 1 ? i / (words.length - 1) : 0.5;
    const idealX = 0.16 + progress * 0.68;

    for (let c = 0; c < 30; c++) {
      const jitterX = (rand() - 0.5) * 0.32;
      const nx = Math.max(0.15, Math.min(0.85, idealX + jitterX));
      const ny = 0.17 + rand() * 0.52; // Keeps safe headroom at bottom for big active label

      let minDist = 1;
      for (const p of placed) {
        const d = Math.hypot((nx - p.nx) * 1.25, ny - p.ny);
        if (d < minDist) minDist = d;
      }

      let score = minDist * 1.35;
      if (prev) {
        const stepDist = Math.hypot((nx - prev.nx) * 1.25, ny - prev.ny);
        if (stepDist >= 0.17 && stepDist <= 0.36) score += 0.22;
        else if (stepDist > 0.48) score -= 0.25;
      }

      if (score > bestScore) {
        bestScore = score;
        best = { nx, ny };
      }
    }

    placed.push({ ...words[i], ...best, localIdx: i });
  }

  return placed;
}

const ConstellationStage = memo(function ConstellationStage({
  syncedLines,
  clockRef,
  isPlaying,
  syncOffset,
  onSeek,
  cinemaMode,
  seekTick,
  palette,
}) {
  const containerRef = useRef(null);
  const [box, setBox] = useState({ w: 720, h: 460 });
  const [activeGlobalIdx, setActiveGlobalIdx] = useState(-1);
  const activeIdxRef = useRef(-1);

  // Subtle ambient background dust stars (transparent, feathered at edges)
  const ambientDust = useMemo(() => {
    const rand = seededRandom(409);
    return Array.from({ length: 34 }, (_, i) => ({
      id: i,
      nx: 0.08 + rand() * 0.84,
      ny: 0.08 + rand() * 0.84,
      r: 0.6 + rand() * 1.15,
      op: 0.12 + rand() * 0.32,
      tinted: i % 4 === 0,
    }));
  }, []);

  // Group words into breathable constellations of ~8-10 words
  const { allWords, chunks } = useMemo(() => {
    const flat = [];
    const groups = [];
    let current = [];

    for (let li = 0; li < syncedLines.length; li++) {
      const words = extractLineWords(syncedLines[li]);
      if (current.length > 0 && current.length + words.length > 10) {
        groups.push(current);
        current = [];
      }
      for (const w of words) {
        const entry = {
          globalIdx: flat.length,
          chunkIdx: groups.length,
          text: w.text,
          start: w.start,
          end: w.end,
        };
        flat.push(entry);
        current.push(entry);
      }
    }
    if (current.length) groups.push(current);

    const laidOut = groups.map((g, gi) =>
      buildConstellationLayout(g, gi * 97 + g.length)
    );
    return { allWords: flat, chunks: laidOut };
  }, [syncedLines]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setBox({ w: el.clientWidth, h: el.clientHeight });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    activeIdxRef.current = -1;
    setActiveGlobalIdx(-1);
  }, [allWords]);

  useEffect(() => {
    const syncWord = () => {
      const eff = readClockTime(clockRef) + syncOffset;
      let idx = -1;
      for (let i = 0; i < allWords.length; i++) {
        if (eff >= allWords[i].start - 0.08) idx = i;
        else break;
      }
      if (idx !== activeIdxRef.current) {
        activeIdxRef.current = idx;
        setActiveGlobalIdx(idx);
      }
    };

    syncWord();
    if (!isPlaying) return;
    const timer = setInterval(() => {
      if (!document.hidden) syncWord();
    }, 60);
    return () => clearInterval(timer);
  }, [allWords, clockRef, isPlaying, syncOffset, seekTick]);

  const activeWord = activeGlobalIdx >= 0 ? allWords[activeGlobalIdx] : null;
  const activeChunk = activeWord ? chunks[activeWord.chunkIdx] || [] : [];
  const visibleStars = activeWord
    ? activeChunk.filter((s) => s.globalIdx <= activeWord.globalIdx)
    : [];

  // Clean sequential constellation edges (no tangled triangles)
  const edges = useMemo(() => {
    const list = [];
    for (let i = 1; i < visibleStars.length; i++) {
      const a = visibleStars[i - 1];
      const b = visibleStars[i];
      const age = visibleStars.length - 1 - i;
      list.push({
        key: `seq-${a.globalIdx}-${b.globalIdx}`,
        x1: a.nx * box.w,
        y1: a.ny * box.h,
        x2: b.nx * box.w,
        y2: b.ny * box.h,
        latest: i === visibleStars.length - 1,
        opacity: i === visibleStars.length - 1 ? 0.65 : Math.max(0.14, 0.34 - age * 0.035),
      });
    }
    return list;
  }, [visibleStars, box]);

  const activeStarCoords = activeWord
    ? visibleStars[visibleStars.length - 1]
    : null;

  return (
    <div
      ref={containerRef}
      className="relative flex flex-1 items-center justify-center overflow-visible select-none"
    >
      {/* Soft edge-feathered night-sky SVG layer (100% transparent, blends straight into LiquidBackground) */}
      <svg
        width={box.w}
        height={box.h}
        style={SOFT_RADIAL_MASK}
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <radialGradient id="lumenConstellationAura">
            <stop offset="0%" stopColor={`rgb(${palette.primary})`} stopOpacity="0.42" />
            <stop offset="45%" stopColor={`rgb(${palette.secondary})`} stopOpacity="0.16" />
            <stop offset="100%" stopColor={`rgb(${palette.primary})`} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lumenStarCore">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="35%" stopColor={`rgb(${palette.primary})`} stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Faint background ambient dust */}
        {ambientDust.map((d) => (
          <circle
            key={d.id}
            cx={d.nx * box.w}
            cy={d.ny * box.h}
            r={d.r}
            fill={d.tinted ? `rgb(${palette.primary})` : '#ffffff'}
            fillOpacity={d.op}
          />
        ))}

        {/* Soft ambient halo drifting smoothly with the active star */}
        {activeStarCoords && (
          <circle
            cx={activeStarCoords.nx * box.w}
            cy={activeStarCoords.ny * box.h}
            r={cinemaMode ? 150 : 115}
            fill="url(#lumenConstellationAura)"
            style={{ transition: 'cx 550ms ease-out, cy 550ms ease-out' }}
          />
        )}

        {/* Delicate constellation lines */}
        {edges.map((e) => (
          <line
            key={e.key}
            x1={e.x1}
            y1={e.y1}
            x2={e.x2}
            y2={e.y2}
            stroke={e.latest ? '#ffffff' : `rgba(255,255,255,0.85)`}
            strokeWidth={e.latest ? 1.25 : 0.85}
            strokeOpacity={e.opacity}
            strokeDasharray={e.latest ? 'none' : '2 3'}
            strokeLinecap="round"
          />
        ))}

        {/* Star nodes */}
        {visibleStars.map((s, idx) => {
          const cx = s.nx * box.w;
          const cy = s.ny * box.h;
          const isCurrent = s.globalIdx === activeWord.globalIdx;
          const age = visibleStars.length - 1 - idx;
          const arm = isCurrent ? (cinemaMode ? 14 : 11) : 4.5;

          return (
            <g key={s.globalIdx}>
              {isCurrent && (
                <>
                  <circle cx={cx} cy={cy} r={cinemaMode ? 38 : 30} fill="url(#lumenStarCore)" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={cinemaMode ? 26 : 20}
                    fill="none"
                    stroke="rgba(255,255,255,0.38)"
                    strokeWidth="0.9"
                    strokeDasharray="3 4"
                  />
                </>
              )}
              <path
                d={`M ${cx} ${cy - arm} L ${cx + arm * 0.22} ${cy - arm * 0.22} L ${cx + arm} ${cy} L ${cx + arm * 0.22} ${cy + arm * 0.22} L ${cx} ${cy + arm} L ${cx - arm * 0.22} ${cy + arm * 0.22} L ${cx - arm} ${cy} L ${cx - arm * 0.22} ${cy - arm * 0.22} Z`}
                fill="#ffffff"
                fillOpacity={isCurrent ? 1 : Math.max(0.32, 0.72 - age * 0.06)}
              />
            </g>
          );
        })}
      </svg>

      {visibleStars.length === 0 ? (
        <div className="relative z-10 flex flex-col items-center gap-2 opacity-45">
          <span className="text-lg text-white">✦</span>
          <span className="font-mono-hud text-[10px] tracking-[0.26em] text-white/70">
            STAR MAP // STANDBY
          </span>
        </div>
      ) : (
        visibleStars.map((s, idx) => {
          const cx = s.nx * box.w;
          const cy = s.ny * box.h;
          const isCurrent = s.globalIdx === activeWord.globalIdx;
          const age = visibleStars.length - 1 - idx;

          return (
            <button
              key={s.globalIdx}
              type="button"
              onClick={() => onSeek(Math.max(0, s.start - syncOffset))}
              style={{
                left: `${cx}px`,
                top: `${cy + (isCurrent ? (cinemaMode ? 36 : 28) : 13)}px`,
                transform: `translate(-50%, 0) scale(${isCurrent ? 1 : 0.94})`,
                opacity: isCurrent ? 1 : Math.max(0.28, 0.62 - age * 0.055),
                zIndex: isCurrent ? 30 : 10,
                textShadow: isCurrent
                  ? `0 0 26px rgba(${palette.primary}, 0.65), 0 2px 18px rgba(0,0,0,0.55)`
                  : '0 1px 8px rgba(0,0,0,0.4)',
              }}
              className={`absolute cursor-pointer whitespace-nowrap py-1 leading-normal transition-all duration-300 ${
                isCurrent
                  ? `font-editorial italic text-white ${
                      cinemaMode ? 'text-5xl sm:text-6xl' : 'text-4xl sm:text-5xl'
                    }`
                  : 'text-xs font-medium text-white/75 hover:opacity-100 hover:text-white'
              }`}
            >
              {s.text}
            </button>
          );
        })
      )}
    </div>
  );
});

// ---------------- 4. KINETIC HYPERSPACE STAGE (SEAMLESS BLEND) ----------------
function getMicroGlyph(rawWord) {
  const w = (rawWord || '').toLowerCase().replace(/[^a-z\u0900-\u097f]/g, '');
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

  const [windowAnchor, setWindowAnchor] = useState(0);
  const anchorStateRef = useRef(0);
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
    anchorStateRef.current = 0;
    warpRef.current = 0;
    setWindowAnchor(0);
  }, [allWords]);

  useEffect(() => {
    const canvas = starCanvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;

    const starCount = 64;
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
        if (jump > 3 || lastActiveRef.current === -1) {
          animatedIdxRef.current = targetIdx;
          warpRef.current = 0.48;
        } else {
          warpRef.current = 0.85;
        }
        lastActiveRef.current = targetIdx;

        const nextAnchor = Math.max(0, targetIdx);
        if (nextAnchor !== anchorStateRef.current) {
          anchorStateRef.current = nextAnchor;
          setWindowAnchor(nextAnchor);
        }
      }

      const diff = targetIdx - animatedIdxRef.current;
      if (Math.abs(diff) < 0.002) animatedIdxRef.current = targetIdx;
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
          const speed = (playingRef.current ? 0.002 : 0.0006) + warp * 0.04;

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

            if (warp > 0.08) {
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
          sc = 1 + easeIn * 2.6;
          ty = easeIn * (isCin ? 145 : 115);
          tx = wordObj.exitDrift * easeIn * 68;
          bl = easeIn * 18;
          op = Math.max(0, 1 - Math.pow(p, 1.05) * 1.35);
          zIdx = 30;
        } else {
          sc = 1 / (1 + rel * 1.18);
          ty = -(1 - Math.pow(0.5, rel)) * yRange;
          const xFactor = Math.min(1, rel) * Math.pow(0.86, Math.max(0, rel - 1));
          tx = wordObj.staggerX * xScale * xFactor;
          op = Math.max(0, Math.pow(0.4, rel));
          bl = rel * 1.35 + (rel < 0.35 ? motionSpeed * 4.5 : 0);
          zIdx = Math.round(25 - rel * 4);
        }

        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
        el.style.opacity = op.toFixed(3);
        el.style.filter = bl > 0.15 ? `blur(${bl.toFixed(2)}px)` : 'none';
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
      {/* Feathered transparent starfield — melts seamlessly into LiquidBackground */}
      <canvas
        ref={starCanvasRef}
        style={SOFT_RADIAL_MASK}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Subtle palette-tinted focal glow behind the active word (no dark box) */}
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

        {allWords.length > 0 && lastActiveRef.current === -1 && (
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

// ---------------- MAIN SYNCED LYRICS COMPONENT ----------------
const SyncedLyrics = memo(function SyncedLyrics({
  lyricsData,
  lyricsLoading,
  clockRef,
  isPlaying,
  seekTick,
  syncOffset,
  onAdjustOffset,
  onResetOffset,
  onSeek,
  queue,
  currentTrackId,
  onSelectTrack,
  onRemoveFromQueue,
  onReorderQueue,
  isShuffle,
  onToggleShuffle,
  autoplayRadio,
  onToggleAutoplayRadio,
  radioLoading,
  cinemaMode,
  onToggleCinemaMode,
  palette = FALLBACK_PALETTE,
  onDisplayLyricsChange,
}) {
  const [tab, setTab] = useState('lyrics');
  const [lyricStyle, setLyricStyle] = useState(() => {
    try {
      return localStorage.getItem('lumen_lyric_style') || 'editorial';
    } catch {
      return 'editorial';
    }
  });
  const [scriptMode, setScriptMode] = useState('original');
  const [transformedCache, setTransformedCache] = useState({});
  const [transformLoading, setTransformLoading] = useState(false);

  const [queueSearch, setQueueSearch] = useState('');
  const [dragIdx, setDragIdx] = useState(null);
  const [overIdx, setOverIdx] = useState(null);

  const [showStyleMenu, setShowStyleMenu] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const scrollContainerRef = useRef(null);
  const parallaxRef = useRef(null);
  const styleMenuRef = useRef(null);
  const lineRefs = useRef([]);
  const activeIndexRef = useRef(-1);

  useEffect(() => {
    try {
      localStorage.setItem('lumen_lyric_style', lyricStyle);
    } catch {}
  }, [lyricStyle]);

  useEffect(() => {
    setTransformedCache({});
    setScriptMode('original');
    setTransformLoading(false);
  }, [lyricsData]);

  useEffect(() => {
    if (
      scriptMode === 'original' ||
      transformedCache[scriptMode] ||
      (lyricsData.status !== 'synced' && lyricsData.status !== 'plain')
    ) {
      return;
    }

    let cancelled = false;
    setTransformLoading(true);

    const rawLines =
      lyricsData.status === 'synced'
        ? lyricsData.synced.map((l) => l.text)
        : lyricsData.plain;

    transformLyricsLines(rawLines, scriptMode)
      .then((converted) => {
        if (cancelled) return;
        const transformedObj =
          lyricsData.status === 'synced'
            ? {
                ...lyricsData,
                synced: applyTransformedSynced(lyricsData.synced, converted),
              }
            : { ...lyricsData, plain: converted };

        setTransformedCache((prev) => ({ ...prev, [scriptMode]: transformedObj }));
      })
      .catch(() => {
        if (!cancelled) setScriptMode('original');
      })
      .finally(() => {
        if (!cancelled) setTransformLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [scriptMode, lyricsData, transformedCache]);

  const displayLyrics =
    scriptMode === 'original'
      ? lyricsData
      : transformedCache[scriptMode] || lyricsData;

  useEffect(() => {
    onDisplayLyricsChange?.(displayLyrics);
  }, [displayLyrics, onDisplayLyricsChange]);

  useEffect(() => {
    const onDown = (e) => {
      if (styleMenuRef.current && !styleMenuRef.current.contains(e.target)) {
        setShowStyleMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        setLyricStyle((prev) => {
          const i = LYRIC_STYLES.findIndex((x) => x.id === prev);
          return LYRIC_STYLES[(i + 1) % LYRIC_STYLES.length].id;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showLyricsPane = cinemaMode || tab === 'lyrics';
  const isStageMode = STAGE_STYLE_IDS.has(lyricStyle);

  // Active-line tracking for scrollable lyric modes
  useEffect(() => {
    if (!showLyricsPane || isStageMode || displayLyrics.status !== 'synced') {
      return;
    }

    const lines = displayLyrics.synced;
    const syncActiveLine = () => {
      const eff = readClockTime(clockRef) + syncOffset;
      let idx = -1;
      for (let i = 0; i < lines.length; i++) {
        if (eff >= lines[i].time - 0.12) idx = i;
        else break;
      }
      if (idx !== activeIndexRef.current) {
        activeIndexRef.current = idx;
        setActiveIndex(idx);
      }
    };

    syncActiveLine();
    if (!isPlaying) return;

    const timer = setInterval(() => {
      if (!document.hidden) syncActiveLine();
    }, 100);

    return () => clearInterval(timer);
  }, [showLyricsPane, isStageMode, displayLyrics, clockRef, syncOffset, isPlaying, seekTick]);

  // Subtle 3D Spatial Mouse Parallax for scrollable modes
  useEffect(() => {
    if (!showLyricsPane || isStageMode) return;
    const state = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      state.tx = (e.clientX / window.innerWidth - 0.5) * -10;
      state.ty = (e.clientY / window.innerHeight - 0.5) * -6;
    };
    window.addEventListener('mousemove', onMove, { passive: true });

    let rafId;
    const loop = () => {
      rafId = requestAnimationFrame(loop);
      if (document.hidden) return;
      state.x += (state.tx - state.x) * 0.06;
      state.y += (state.ty - state.y) * 0.06;
      if (
        parallaxRef.current &&
        (Math.abs(state.tx - state.x) > 0.02 || Math.abs(state.ty - state.y) > 0.02)
      ) {
        parallaxRef.current.style.transform = `translate3d(${state.x.toFixed(
          2
        )}px, ${state.y.toFixed(2)}px, 0)`;
      }
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
    };
  }, [showLyricsPane, isStageMode]);

  useEffect(() => {
    if (!showLyricsPane || activeIndex < 0 || isStageMode) return;
    const container = scrollContainerRef.current;
    const activeEl = lineRefs.current[activeIndex];
    if (!container || !activeEl) return;

    const targetScroll =
      activeEl.offsetTop -
      container.clientHeight / 2 +
      activeEl.clientHeight / 2;

    container.scrollTo({
      top: Math.max(0, targetScroll),
      behavior: 'smooth',
    });
  }, [activeIndex, showLyricsPane, isStageMode]);

  const filteredQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return queue
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        if (!q) return true;
        return (
          (item.title || '').toLowerCase().includes(q) ||
          (item.artist || '').toLowerCase().includes(q)
        );
      });
  }, [queue, queueSearch]);

  function getLineTypographyClass() {
    switch (lyricStyle) {
      case 'editorial':
        return cinemaMode
          ? 'font-editorial text-4xl sm:text-6xl leading-[1.18]'
          : 'font-editorial text-3xl sm:text-[40px] leading-[1.2]';
      case 'vapor':
        return cinemaMode
          ? 'font-editorial text-4xl sm:text-6xl leading-[1.2] tracking-wide'
          : 'font-editorial text-3xl sm:text-[38px] leading-[1.22] tracking-wide';
      case 'drum3d':
        return cinemaMode
          ? 'font-cyber font-bold text-3xl sm:text-5xl leading-[1.16] tracking-tight'
          : 'font-cyber font-bold text-2xl sm:text-[35px] leading-[1.18] tracking-tight';
      case 'neon':
        return cinemaMode
          ? 'font-cyber font-bold uppercase text-3xl sm:text-5xl leading-[1.18] tracking-[0.04em]'
          : 'font-cyber font-bold uppercase text-2xl sm:text-[33px] leading-[1.2] tracking-[0.03em]';
      case 'ink':
        return cinemaMode
          ? 'font-display font-extrabold uppercase text-3xl sm:text-5xl leading-[1.22] tracking-tight'
          : 'font-display font-extrabold uppercase text-2xl sm:text-[31px] leading-[1.24] tracking-tight';
      case 'terminal':
        return cinemaMode
          ? 'font-mono-hud text-xl sm:text-3xl leading-relaxed tracking-wide'
          : 'font-mono-hud text-base sm:text-[22px] leading-relaxed tracking-wide';
      default:
        return 'font-editorial text-3xl sm:text-4xl';
    }
  }

  return (
    <div
      className={`flex w-full flex-col overflow-hidden transition-all duration-500 ${
        cinemaMode
          ? 'mx-auto h-[78vh] max-w-5xl px-4'
          : 'h-[52vh] lg:h-[68vh]'
      }`}
    >
      {/* Top-Right Ghost Controls */}
      <div className="relative z-30 mb-1 flex items-center justify-end gap-4">
        {!cinemaMode && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setTab('lyrics')}
              className={`relative pb-1.5 text-xs font-medium transition ${
                tab === 'lyrics'
                  ? 'text-white'
                  : 'text-white/40 hover:text-white/75'
              }`}
            >
              Lyrics
              {tab === 'lyrics' && (
                <span className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-white" />
              )}
            </button>

            <span className="mb-1 text-[10px] text-white/25">•</span>

            <button
              onClick={() => setTab('queue')}
              className={`relative pb-1.5 text-xs font-medium transition ${
                tab === 'queue'
                  ? 'text-white'
                  : 'text-white/40 hover:text-white/75'
              }`}
            >
              Up Next
              {tab === 'queue' && (
                <span className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-white" />
              )}
            </button>
          </div>
        )}

        <div className="mb-1 flex items-center gap-1.5 border-l border-white/12 pl-3">
          {showLyricsPane && (
            <div ref={styleMenuRef} className="relative">
              <button
                onClick={() => setShowStyleMenu((s) => !s)}
                title="Lyrics Style, Script & Sync Offset (Press S to cycle style)"
                className={`relative rounded-full p-1.5 transition ${
                  showStyleMenu || scriptMode !== 'original'
                    ? 'bg-white/15 text-white'
                    : 'text-white/45 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {transformLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                {scriptMode !== 'original' && !transformLoading && (
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </button>

              {showStyleMenu && (
                <div className="glass-panel absolute right-0 top-9 z-50 w-68 rounded-2xl p-2.5">
                  {(lyricsData.status === 'synced' ||
                    lyricsData.status === 'plain') && (
                    <div className="mb-2.5 border-b border-white/10 pb-2.5">
                      <div className="mb-1.5 flex items-center justify-between px-1.5">
                        <span className="font-mono-hud flex items-center gap-1.5 text-[9px] tracking-[0.2em] text-white/45">
                          <Languages className="h-3 w-3" /> SCRIPT / TRANSLATE
                        </span>
                        {transformLoading && (
                          <Loader2 className="h-3 w-3 animate-spin text-white/60" />
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.05] p-1">
                        {SCRIPT_MODES.map((m) => (
                          <button
                            key={m.id}
                            onClick={() => setScriptMode(m.id)}
                            className={`rounded-lg py-1 text-[11px] font-medium transition ${
                              scriptMode === m.id
                                ? 'bg-white text-black'
                                : 'text-white/60 hover:text-white'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mb-1 flex items-center justify-between px-2 py-0.5">
                    <span className="font-mono-hud text-[9px] tracking-[0.22em] text-white/45">
                      LYRICS STYLE ({LYRIC_STYLES.length})
                    </span>
                    <span className="font-mono-hud text-[9px] text-white/35">
                      KEY: S
                    </span>
                  </div>

                  <div className="no-scrollbar max-h-64 space-y-0.5 overflow-y-auto pr-0.5">
                    {LYRIC_STYLES.map((st) => {
                      const active = st.id === lyricStyle;
                      return (
                        <button
                          key={st.id}
                          onClick={() => {
                            setLyricStyle(st.id);
                            setShowStyleMenu(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left transition ${
                            active
                              ? 'bg-white text-black'
                              : 'text-white/85 hover:bg-white/10'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-semibold">{st.label}</p>
                            <p
                              className={`text-[10px] ${
                                active ? 'text-black/65' : 'text-white/45'
                              }`}
                            >
                              {st.desc}
                            </p>
                          </div>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {lyricsData.status === 'synced' && (
                    <div className="mt-2.5 flex items-center justify-between border-t border-white/10 px-2 pt-2.5">
                      <span className="font-mono-hud text-[9px] tracking-[0.18em] text-white/45">
                        TIMING SYNC
                      </span>
                      <div className="flex items-center gap-1 rounded-full bg-white/[0.08] px-1.5 py-0.5 text-white/85">
                        <button
                          onClick={() => onAdjustOffset(-0.25)}
                          className="rounded-full p-1 transition hover:text-white"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-mono-hud min-w-[40px] text-center text-[10px]">
                          {syncOffset === 0
                            ? '0.00s'
                            : `${syncOffset > 0 ? '+' : ''}${syncOffset.toFixed(2)}s`}
                        </span>
                        <button
                          onClick={() => onAdjustOffset(0.25)}
                          className="rounded-full p-1 transition hover:text-white"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        {syncOffset !== 0 && (
                          <button
                            onClick={onResetOffset}
                            className="rounded-full p-1 text-amber-300"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            onClick={onToggleCinemaMode}
            title={cinemaMode ? 'Exit Fullscreen' : 'Fullscreen Lyrics'}
            className="rounded-full p-1.5 text-white/45 transition hover:bg-white/[0.08] hover:text-white"
          >
            {cinemaMode ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Content */}
      {showLyricsPane ? (
        lyricsLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-white/45">
            <Loader2 className="h-5 w-5 animate-spin" />
            <p className="font-mono-hud text-[10px] tracking-[0.22em]">
              SYNCING LYRICS...
            </p>
          </div>
        ) : displayLyrics.status === 'synced' ? (
          lyricStyle === 'wave' ? (
            <WaveRibbonStage
              syncedLines={displayLyrics.synced}
              clockRef={clockRef}
              isPlaying={isPlaying}
              syncOffset={syncOffset}
              onSeek={onSeek}
              cinemaMode={cinemaMode}
              palette={palette}
            />
          ) : lyricStyle === 'collage' ? (
            <CutoutCollageStage
              syncedLines={displayLyrics.synced}
              clockRef={clockRef}
              isPlaying={isPlaying}
              syncOffset={syncOffset}
              onSeek={onSeek}
              cinemaMode={cinemaMode}
              seekTick={seekTick}
            />
          ) : lyricStyle === 'constellation' ? (
            <ConstellationStage
              syncedLines={displayLyrics.synced}
              clockRef={clockRef}
              isPlaying={isPlaying}
              syncOffset={syncOffset}
              onSeek={onSeek}
              cinemaMode={cinemaMode}
              seekTick={seekTick}
              palette={palette}
            />
          ) : lyricStyle === 'kinetic' ? (
            <KineticHyperspaceStage
              syncedLines={displayLyrics.synced}
              clockRef={clockRef}
              isPlaying={isPlaying}
              syncOffset={syncOffset}
              onSeek={onSeek}
              cinemaMode={cinemaMode}
              palette={palette}
            />
          ) : (
            <div
              ref={scrollContainerRef}
              style={
                lyricStyle === 'drum3d'
                  ? { perspective: '950px', perspectiveOrigin: '50% 50%' }
                  : undefined
              }
              className="lyrics-mask no-scrollbar relative flex-1 overflow-y-auto px-2 py-28"
            >
              <div
                ref={parallaxRef}
                className={`will-change-transform ${
                  cinemaMode || lyricStyle === 'drum3d'
                    ? 'space-y-8 text-center'
                    : lyricStyle === 'terminal'
                    ? 'space-y-5'
                    : 'space-y-7'
                }`}
              >
                {displayLyrics.synced.map((line, idx) => {
                  const isActive = idx === activeIndex;
                  const isPast = idx < activeIndex;
                  const delta = idx - activeIndex;
                  const absDist = Math.abs(delta);

                  const drumStyle =
                    lyricStyle === 'drum3d'
                      ? {
                          transform: isActive
                            ? 'rotateX(0deg) translateZ(36px) scale(1.05)'
                            : `rotateX(${Math.max(
                                -58,
                                Math.min(58, delta * -15)
                              )}deg) translateZ(${Math.max(
                                -120,
                                -absDist * 28
                              )}px) scale(${Math.max(0.76, 1 - absDist * 0.065)})`,
                          opacity: isActive
                            ? 1
                            : Math.max(0.12, 0.55 - absDist * 0.12),
                          transformStyle: 'preserve-3d',
                        }
                      : undefined;

                  return (
                    <div
                      key={`${line.time}-${idx}`}
                      ref={(el) => (lineRefs.current[idx] = el)}
                      onClick={() => onSeek(Math.max(0, line.time - syncOffset))}
                      style={drumStyle}
                      className={`cursor-pointer transition-all duration-500 ${getLineTypographyClass()} ${
                        lyricStyle === 'drum3d'
                          ? ''
                          : isActive
                          ? `${
                              lyricStyle === 'editorial' ? 'italic' : ''
                            } scale-[1.02] text-white`
                          : isPast
                          ? 'text-white/25 hover:text-white/75'
                          : absDist <= 2
                          ? 'text-white/42 hover:text-white/85'
                          : 'text-white/20 hover:text-white/70'
                      } ${
                        lyricStyle === 'terminal'
                          ? 'flex items-baseline gap-4'
                          : ''
                      }`}
                    >
                      {lyricStyle === 'terminal' && (
                        <span
                          className={`shrink-0 text-xs transition-colors ${
                            isActive ? 'text-white/60' : 'text-white/25'
                          }`}
                        >
                          [{formatTagTime(line.time)}]
                        </span>
                      )}

                      <span className="flex-1">
                        {isActive ? (
                          <ActiveWordRenderer
                            line={line}
                            lyricStyle={lyricStyle}
                            clockRef={clockRef}
                            isPlaying={isPlaying}
                            syncOffset={syncOffset}
                            palette={palette}
                            seekTick={seekTick}
                          />
                        ) : (
                          line.text
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : displayLyrics.status === 'plain' ? (
          <div className="lyrics-mask no-scrollbar flex-1 overflow-y-auto px-2 py-20">
            <div className={cinemaMode ? 'space-y-5 text-center' : 'space-y-4'}>
              {displayLyrics.plain.map((line, idx) => (
                <p
                  key={idx}
                  className={`${getLineTypographyClass()} text-white/75`}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="font-editorial text-3xl italic text-white/55">
              No Lyrics Available
            </p>
          </div>
        )
      ) : (
        /* Up Next Queue */
        <div className="flex flex-1 flex-col overflow-hidden pt-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2.5">
              <Radio
                className={`h-3.5 w-3.5 ${
                  autoplayRadio ? 'text-emerald-300' : 'text-white/35'
                }`}
              />
              <span className="text-xs font-medium text-white/80">
                {radioLoading ? 'Loading similar...' : 'Autoplay Radio'}
              </span>
              <button
                onClick={onToggleAutoplayRadio}
                className={`relative h-5 w-9 rounded-full transition-colors ${
                  autoplayRadio ? 'bg-white' : 'bg-white/20'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full transition-transform ${
                    autoplayRadio
                      ? 'left-0.5 translate-x-4 bg-black'
                      : 'left-0.5 bg-white'
                  }`}
                />
              </button>
            </div>

            <button
              onClick={onToggleShuffle}
              title={isShuffle ? 'Unshuffle Queue' : 'Shuffle Queue'}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                isShuffle
                  ? 'border-white bg-white text-black'
                  : 'border-white/12 bg-white/[0.04] text-white/65 hover:border-white/30 hover:text-white'
              }`}
            >
              <Shuffle className="h-3 w-3" />
              Shuffle
            </button>
          </div>

          <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-white/35" />
            <input
              type="text"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              placeholder={`Filter ${queue.length} tracks in queue...`}
              className="w-full bg-transparent text-xs text-white placeholder-white/35 outline-none"
            />
            {queueSearch && (
              <button
                onClick={() => setQueueSearch('')}
                className="text-white/40 transition hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="no-scrollbar flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredQueue.length === 0 ? (
              <p className="py-10 text-center text-xs text-white/40">
                No matching tracks in queue.
              </p>
            ) : (
              filteredQueue.map(({ item, originalIndex }) => {
                const isCurrent = item.id === currentTrackId;
                const canDrag = !queueSearch.trim();
                const isDropTarget = overIdx === originalIndex && dragIdx !== originalIndex;

                return (
                  <div
                    key={`${item.id}-${originalIndex}`}
                    draggable={canDrag}
                    onDragStart={() => setDragIdx(originalIndex)}
                    onDragOver={(e) => {
                      if (!canDrag) return;
                      e.preventDefault();
                      setOverIdx(originalIndex);
                    }}
                    onDragLeave={() => {
                      if (overIdx === originalIndex) setOverIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (canDrag && dragIdx !== null && dragIdx !== originalIndex) {
                        onReorderQueue?.(dragIdx, originalIndex);
                      }
                      setDragIdx(null);
                      setOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragIdx(null);
                      setOverIdx(null);
                    }}
                    onClick={() => onSelectTrack(item)}
                    className={`group flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition ${
                      isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                    } ${dragIdx === originalIndex ? 'opacity-40' : ''} ${
                      isDropTarget ? 'border-t-2 border-white' : 'border-t-2 border-transparent'
                    }`}
                  >
                    {canDrag && (
                      <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-white/20 transition group-hover:text-white/55 active:cursor-grabbing" />
                    )}

                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-black/50">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                      {!isCurrent && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                          <Play className="h-3.5 w-3.5 fill-white text-white" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm ${
                          isCurrent ? 'font-medium text-white' : 'text-white/75'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-white/40">{item.artist}</p>
                    </div>

                    {isCurrent ? (
                      <span className="mr-1 h-1.5 w-1.5 rounded-full bg-white" />
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveFromQueue(item.id);
                        }}
                        className="p-1.5 text-white/30 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export default SyncedLyrics;
