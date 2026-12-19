import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  SOFT_EDGE_FADE_MASK,
  extractLineWords,
  prefersReducedMotion,
  readClockTime,
} from './constants';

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

  const [anchorState, setAnchorState] = useState({ words: allWords, anchor: 0 });
  const windowAnchor = anchorState.words === allWords ? anchorState.anchor : 0;

  const anchorRef = useRef(0);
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
    anchorRef.current = 0;
    scrollXRef.current = allWords[0]?.xPos || 0;
  }, [allWords]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    const reduced = prefersReducedMotion();
    let rafId;
    let phase = 0;

    function computeWaveY(px, w, h, ph) {
      const nx = (px - w / 2) / Math.max(1, w * 0.5);
      const baseY = h * 0.58;
      if (reduced) return baseY;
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
        if (jump > 4 || lastActiveRef.current === -1 || reduced) {
          scrollXRef.current = allWords[targetIdx]?.xPos || 0;
        }
        lastActiveRef.current = targetIdx;
        if (targetIdx !== anchorRef.current) {
          anchorRef.current = targetIdx;
          setAnchorState({ words: allWords, anchor: targetIdx });
        }
      }

      const targetX = allWords[targetIdx]?.xPos || 0;
      scrollXRef.current += (targetX - scrollXRef.current) * (reduced ? 1 : 0.14);
      if (!reduced) phase += playingRef.current ? 0.022 : 0.006;

      if (!canvas || !ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const pRgb = paletteRef.current?.primary || '255, 255, 255';
      const strands = [
        { phaseOff: 0, yOff: 0, width: 2.1, glowWidth: 9, alpha: 0.92, glowAlpha: 0.16, color: '255, 255, 255' },
        { phaseOff: 0.55, yOff: 4, width: 1.25, glowWidth: 0, alpha: 0.34, glowAlpha: 0, color: '255, 255, 255' },
        { phaseOff: -0.7, yOff: -3, width: 1.15, glowWidth: 7, alpha: 0.32, glowAlpha: 0.12, color: pRgb },
      ];

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Two-pass translucent stroke avoids expensive per-frame canvas shadowBlur on mobile GPUs
      for (const st of strands) {
        ctx.beginPath();
        const step = 8;
        for (let px = 0; px <= w + step; px += step) {
          const py = computeWaveY(px, w, h, phase + st.phaseOff) + st.yOff;
          if (px === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }

        if (st.glowWidth > 0) {
          const haloGrad = ctx.createLinearGradient(0, 0, w, 0);
          haloGrad.addColorStop(0, `rgba(${st.color}, 0)`);
          haloGrad.addColorStop(0.5, `rgba(${st.color}, ${st.glowAlpha})`);
          haloGrad.addColorStop(1, `rgba(${st.color}, 0)`);
          ctx.strokeStyle = haloGrad;
          ctx.lineWidth = st.glowWidth;
          ctx.stroke();
        }

        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, `rgba(${st.color}, 0)`);
        grad.addColorStop(0.16, `rgba(${st.color}, ${st.alpha * 0.45})`);
        grad.addColorStop(0.5, `rgba(${st.color}, ${st.alpha})`);
        grad.addColorStop(0.84, `rgba(${st.color}, ${st.alpha * 0.45})`);
        grad.addColorStop(1, `rgba(${st.color}, 0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = st.width;
        ctx.stroke();
      }

      const centerY = computeWaveY(w / 2, w, h, phase);
      const glow = ctx.createRadialGradient(w / 2, centerY, 0, w / 2, centerY, 24);
      glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
      glow.addColorStop(0.28, 'rgba(255, 255, 255, 0.48)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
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
        const slopeDeg = (Math.atan2(yAfter - yBefore, 12) * 180) / Math.PI;

        const focus = Math.exp(-(dx * dx) / (focusSpread * focusSpread));
        const edgeFade = Math.max(0, 1 - Math.pow(Math.abs(dx) / (w * 0.52), 1.8));
        const angleDeg = reduced ? 0 : slopeDeg * (1 - focus * 0.92);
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
            : 'none';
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

export default WaveRibbonStage;
