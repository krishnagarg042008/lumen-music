import React, { memo, useEffect, useRef } from 'react';
import { getWordProgress, prefersReducedMotion, readClockTime } from './constants';

/**
 * Direct-DOM 60fps word highlighter:
 * Updates styles via refs instead of calling setState on every rAF frame.
 */
const ActiveWordRenderer = memo(function ActiveWordRenderer({
  line,
  lyricStyle,
  clockRef,
  isPlaying,
  syncOffset,
  palette,
  seekTick,
}) {
  const wordRefs = useRef([]);
  const inkBgRefs = useRef([]);
  const inkTextRefs = useRef([]);
  const cursorRefs = useRef([]);

  useEffect(() => {
    const words = line.words || [];
    if (!words.length) return;

    const pRgb = palette?.primary || '99, 102, 241';
    const sRgb = palette?.secondary || '236, 72, 153';
    const tRgb = palette?.tertiary || '14, 165, 233';
    const reduced = prefersReducedMotion();

    const applyFrame = () => {
      const effTime = readClockTime(clockRef) + syncOffset;

      let currentWordIdx = -1;
      if (lyricStyle === 'terminal') {
        for (let i = 0; i < words.length; i++) {
          if (effTime >= words[i].start) currentWordIdx = i;
        }
      }

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const p = getWordProgress(w, effTime);
        const singing = p > 0 && p < 1;
        const done = p >= 1;
        const el = wordRefs.current[i];

        if (lyricStyle === 'editorial' || lyricStyle === 'drum3d') {
          if (!el) continue;
          el.style.setProperty('--fill', `${(p * 100).toFixed(1)}%`);
          el.style.transform = !reduced && singing ? 'translateY(-2px)' : 'translateY(0)';
          el.style.filter =
            p >= 0.95 ? 'drop-shadow(0 0 14px rgba(255,255,255,0.4))' : 'none';
        } else if (lyricStyle === 'vapor') {
          if (!el) continue;
          const eased = 1 - Math.pow(1 - p, 2.2);
          el.style.opacity = (0.2 + eased * 0.8).toFixed(3);
          if (reduced) {
            el.style.filter = 'none';
            el.style.transform = 'none';
          } else {
            const blurPx = ((1 - eased) * 7.5).toFixed(2);
            const liftY = ((1 - eased) * 7).toFixed(2);
            el.style.filter = `blur(${blurPx}px) drop-shadow(0 0 ${(eased * 18).toFixed(
              1
            )}px rgba(255,255,255,${(eased * 0.45).toFixed(2)}))`;
            el.style.transform = `translateY(${liftY}px) scale(${(0.96 + eased * 0.05).toFixed(3)})`;
          }
        } else if (lyricStyle === 'neon') {
          if (!el) continue;
          el.style.color = p > 0 ? '#ffffff' : 'rgba(255,255,255,0.22)';
          el.style.transform = !reduced && singing ? 'translateY(-3px) scale(1.06)' : 'scale(1)';
          el.style.textShadow = singing
            ? `-2.5px 0 rgba(${sRgb}, 0.95), 2.5px 0 rgba(${tRgb}, 0.95), 0 0 22px rgba(${pRgb}, 0.95), 0 0 42px rgba(${pRgb}, 0.65)`
            : done
            ? `0 0 14px rgba(${pRgb}, 0.75), 0 0 28px rgba(${sRgb}, 0.4)`
            : 'none';
        } else if (lyricStyle === 'ink') {
          const bg = inkBgRefs.current[i];
          const txt = inkTextRefs.current[i];
          if (bg) {
            bg.style.background = singing
              ? `linear-gradient(90deg, #ffffff, rgba(${pRgb}, 0.95))`
              : '#ffffff';
            bg.style.transform = `skewX(-10deg) scaleX(${p.toFixed(3)})`;
            bg.style.boxShadow = p > 0.04 ? `0 6px 24px rgba(${pRgb}, 0.4)` : 'none';
          }
          if (txt) {
            txt.style.color = p > 0.35 ? '#050508' : 'rgba(255,255,255,0.42)';
          }
        } else if (lyricStyle === 'terminal') {
          const isCurrentWord = i === currentWordIdx;
          if (el) {
            el.style.color = p > 0.05 ? '#ffffff' : 'rgba(255,255,255,0.25)';
            el.style.textShadow = isCurrentWord
              ? `0 0 18px rgba(${pRgb}, 0.9)`
              : 'none';
          }
          const cur = cursorRefs.current[i];
          if (cur) {
            cur.style.display = isCurrentWord ? 'inline-block' : 'none';
            cur.style.backgroundColor = `rgb(${pRgb})`;
          }
        }
      }
    };

    applyFrame();
    if (!isPlaying) return;

    let rafId;
    const tick = () => {
      if (!document.hidden) applyFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [line, lyricStyle, clockRef, isPlaying, syncOffset, palette, seekTick]);

  if (!line.words?.length) return line.text;

  if (lyricStyle === 'editorial' || lyricStyle === 'drum3d') {
    return line.words.map((w, wIdx) => (
      <span
        key={wIdx}
        ref={(el) => {
          wordRefs.current[wIdx] = el;
        }}
        className="lyric-word mr-[0.24em]"
      >
        {w.text}
      </span>
    ));
  }

  if (lyricStyle === 'vapor') {
    return line.words.map((w, wIdx) => (
      <span
        key={wIdx}
        ref={(el) => {
          wordRefs.current[wIdx] = el;
        }}
        className="mr-[0.26em] inline-block text-white will-change-transform"
        style={{ opacity: 0.2 }}
      >
        {w.text}
      </span>
    ));
  }

  if (lyricStyle === 'neon') {
    return line.words.map((w, wIdx) => (
      <span
        key={wIdx}
        ref={(el) => {
          wordRefs.current[wIdx] = el;
        }}
        className="mr-[0.25em] inline-block transition-transform duration-150"
        style={{ color: 'rgba(255,255,255,0.22)' }}
      >
        {w.text}
      </span>
    ));
  }

  if (lyricStyle === 'ink') {
    return line.words.map((w, wIdx) => (
      <span
        key={wIdx}
        className="relative mb-1.5 mr-[0.28em] inline-block px-1.5 py-0.5"
      >
        <span
          ref={(el) => {
            inkBgRefs.current[wIdx] = el;
          }}
          className="pointer-events-none absolute inset-0 -z-10 origin-left"
          style={{ transform: 'skewX(-10deg) scaleX(0)' }}
        />
        <span
          ref={(el) => {
            inkTextRefs.current[wIdx] = el;
          }}
          className="relative z-10 transition-colors duration-150"
          style={{ color: 'rgba(255,255,255,0.42)' }}
        >
          {w.text}
        </span>
      </span>
    ));
  }

  if (lyricStyle === 'terminal') {
    return line.words.map((w, wIdx) => (
      <span
        key={wIdx}
        ref={(el) => {
          wordRefs.current[wIdx] = el;
        }}
        className="mr-[0.38em] inline-block transition-colors duration-150"
        style={{ color: 'rgba(255,255,255,0.25)' }}
      >
        {w.text}
        <span
          ref={(el) => {
            cursorRefs.current[wIdx] = el;
          }}
          className="terminal-cursor ml-1 h-[0.85em] w-[0.42em] align-middle"
          style={{ display: 'none' }}
        />
      </span>
    ));
  }

  return line.text;
});

export default ActiveWordRenderer;
