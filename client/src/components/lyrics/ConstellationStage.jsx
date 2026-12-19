import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  SOFT_RADIAL_MASK,
  extractLineWords,
  readClockTime,
} from './constants';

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

    const progress = words.length > 1 ? i / (words.length - 1) : 0.5;
    const idealX = 0.16 + progress * 0.68;

    for (let c = 0; c < 30; c++) {
      const jitterX = (rand() - 0.5) * 0.32;
      const nx = Math.max(0.15, Math.min(0.85, idealX + jitterX));
      const ny = 0.17 + rand() * 0.52;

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

  const [activeState, setActiveState] = useState({ words: allWords, idx: -1 });
  const activeGlobalIdx = activeState.words === allWords ? activeState.idx : -1;
  const activeIdxRef = useRef(-1);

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
        setActiveState({ words: allWords, idx });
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
  const visibleStars = useMemo(() => {
    if (!activeWord) return [];
    const activeChunk = chunks[activeWord.chunkIdx] || [];
    return activeChunk.filter((s) => s.globalIdx <= activeWord.globalIdx);
  }, [activeWord, chunks]);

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

        {activeStarCoords && (
          <circle
            cx={activeStarCoords.nx * box.w}
            cy={activeStarCoords.ny * box.h}
            r={cinemaMode ? 150 : 115}
            fill="url(#lumenConstellationAura)"
            style={{ transition: 'cx 550ms ease-out, cy 550ms ease-out' }}
          />
        )}

        {edges.map((e) => (
          <line
            key={e.key}
            x1={e.x1}
            y1={e.y1}
            x2={e.x2}
            y2={e.y2}
            stroke={e.latest ? '#ffffff' : 'rgba(255,255,255,0.85)'}
            strokeWidth={e.latest ? 1.25 : 0.85}
            strokeOpacity={e.opacity}
            strokeDasharray={e.latest ? 'none' : '2 3'}
            strokeLinecap="round"
          />
        ))}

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

export default ConstellationStage;
