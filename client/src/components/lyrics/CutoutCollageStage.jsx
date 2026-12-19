import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { extractLineWords, readClockTime } from './constants';

const CONNECTOR_WORDS = new Set([
  'the', 'on', 'in', 'of', 'to', 'a', 'an', 'and', 'or', 'is', 'it', 'at', 'by',
  'for', 'my', 'me', 'ya', 'ka', 'ki', 'ke', 'ko', 'se', 'ne', 'pe', 'ho', 'na',
  'hai', 'mein', 'tu', 'te', 'da', 'di', 'de',
]);

function getCutoutVariant(wordText, wIdx, totalWords, lineIdx) {
  const clean = (wordText || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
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

/**
 * Only re-renders when the active *line* changes; individual word reveal & pop
 * animations run via direct DOM style updates on requestAnimationFrame.
 */
const CutoutCollageStage = memo(function CutoutCollageStage({
  syncedLines,
  clockRef,
  isPlaying,
  syncOffset,
  onSeek,
  cinemaMode,
  seekTick,
}) {
  const [lineState, setLineState] = useState({ lines: syncedLines, idx: -1 });
  const activeLineIdx = lineState.lines === syncedLines ? lineState.idx : -1;
  const activeIdxRef = useRef(-1);
  const wordRefs = useRef([]);

  const activeLine = activeLineIdx >= 0 ? syncedLines[activeLineIdx] : null;
  const words = useMemo(
    () => (activeLine ? extractLineWords(activeLine) : []),
    [activeLine]
  );
  const nextLine =
    activeLineIdx >= 0 ? syncedLines[activeLineIdx + 1] : syncedLines[0];

  const variants = useMemo(
    () =>
      words.map((w, wIdx) =>
        getCutoutVariant(w.text, wIdx, words.length, Math.max(0, activeLineIdx))
      ),
    [words, activeLineIdx]
  );

  useEffect(() => {
    activeIdxRef.current = -1;
  }, [syncedLines]);

  useEffect(() => {
    const syncFrame = () => {
      const effTime = readClockTime(clockRef) + syncOffset;
      let idx = -1;
      for (let i = 0; i < syncedLines.length; i++) {
        if (effTime >= syncedLines[i].time - 0.1) idx = i;
        else break;
      }

      if (idx !== activeIdxRef.current) {
        activeIdxRef.current = idx;
        setLineState({ lines: syncedLines, idx });
        return;
      }

      if (idx >= 0) {
        const curWords = extractLineWords(syncedLines[idx]);
        for (let i = 0; i < curWords.length; i++) {
          const el = wordRefs.current[i];
          const w = curWords[i];
          const variant = variants[i];
          if (!el || !w || !variant) continue;
          const revealed = effTime >= w.start - 0.08;
          const isCurrent = effTime >= w.start - 0.08 && effTime <= w.end + 0.12;
          el.style.opacity = revealed ? '1' : '0';
          el.style.transform = revealed
            ? `rotate(${variant.tilt}deg) scale(${isCurrent ? 1.05 : 1})`
            : `rotate(${variant.tilt}deg) translateY(18px) scale(0.76)`;
        }
      }
    };

    syncFrame();
    if (!isPlaying) return;

    let rafId;
    const tick = () => {
      if (!document.hidden) syncFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [syncedLines, clockRef, isPlaying, syncOffset, seekTick, variants]);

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
            const variant = variants[wIdx];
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
                ref={(el) => {
                  wordRefs.current[wIdx] = el;
                }}
                type="button"
                onClick={() => onSeek(Math.max(0, w.start - syncOffset))}
                style={{
                  opacity: 0,
                  transform: `rotate(${variant.tilt}deg) translateY(18px) scale(0.76)`,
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

export default CutoutCollageStage;
