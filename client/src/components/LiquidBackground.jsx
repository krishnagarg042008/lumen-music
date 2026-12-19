import React, { memo, useEffect, useRef } from 'react';

const MOOD_OVERRIDES = {
  auto: null,
  midnight: {
    primary: '37, 99, 235',
    secondary: '109, 40, 217',
    tertiary: '14, 165, 233',
  },
  velvet: {
    primary: '225, 29, 72',
    secondary: '147, 51, 234',
    tertiary: '245, 158, 11',
  },
  aurora: {
    primary: '16, 185, 129',
    secondary: '6, 182, 212',
    tertiary: '99, 102, 241',
  },
  sunset: {
    primary: '249, 115, 22',
    secondary: '236, 72, 153',
    tertiary: '168, 85, 247',
  },
};

function parseRGB(str) {
  const parts = (str || '99, 102, 241').split(',').map((n) => Number(n.trim()));
  return parts.length === 3 ? parts : [99, 102, 241];
}

const LiquidBackground = memo(function LiquidBackground({
  palette,
  mood,
  isPlaying,
}) {
  const canvasRef = useRef(null);
  const targetRef = useRef({
    c1: parseRGB(palette.primary),
    c2: parseRGB(palette.secondary),
    c3: parseRGB(palette.tertiary),
    playing: isPlaying,
  });

  useEffect(() => {
    const active = MOOD_OVERRIDES[mood] || palette;
    targetRef.current = {
      c1: parseRGB(active.primary),
      c2: parseRGB(active.secondary),
      c3: parseRGB(active.tertiary),
      playing: isPlaying,
    };
  }, [palette, mood, isPlaying]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const onMove = (e) => {
      mouse.tx = e.clientX / window.innerWidth;
      mouse.ty = e.clientY / window.innerHeight;
    };
    if (!reduced) {
      window.addEventListener('mousemove', onMove, { passive: true });
    }

    let cur1 = [...targetRef.current.c1];
    let cur2 = [...targetRef.current.c2];
    let cur3 = [...targetRef.current.c3];

    // Fixed tiny offscreen-like canvas (220x140) upscaled by GPU = ultra-smooth blur at <1% GPU cost
    canvas.width = 220;
    canvas.height = 140;

    let t = 0;
    let rafId;
    let lastDraw = 0;
    const lerp = (a, b, f) => a + (b - a) * f;

    const render = (now) => {
      if (!reduced) rafId = requestAnimationFrame(render);

      // Pause GPU rendering completely when browser tab is in background
      if (!reduced && document.hidden) return;

      const tgt = targetRef.current;
      // 30fps while playing, 12fps while paused — identical look, huge battery win
      const minDelta = tgt.playing ? 33 : 80;
      if (!reduced && now - lastDraw < minDelta) return;
      lastDraw = now;

      const w = canvas.width;
      const h = canvas.height;

      const factor = reduced ? 1 : 0.06;
      for (let i = 0; i < 3; i++) {
        cur1[i] = lerp(cur1[i], tgt.c1[i], factor);
        cur2[i] = lerp(cur2[i], tgt.c2[i], factor);
        cur3[i] = lerp(cur3[i], tgt.c3[i], factor);
      }

      mouse.x = lerp(mouse.x, mouse.tx, factor);
      mouse.y = lerp(mouse.y, mouse.ty, factor);

      if (!reduced) t += tgt.playing ? 0.015 : 0.005;
      const pulse = tgt.playing
        ? 1 + Math.sin(t * 2.2) * 0.06 + Math.cos(t * 3.5) * 0.03
        : 0.92;

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#070608';
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'lighter';

      const orbs = [
        {
          x: w * (0.3 + Math.sin(t * 0.8) * 0.12 + (mouse.x - 0.5) * 0.14),
          y: h * (0.44 + Math.cos(t * 0.65) * 0.12 + (mouse.y - 0.5) * 0.14),
          r: Math.max(w, h) * 0.62 * pulse,
          rgb: cur1,
          alpha: tgt.playing ? 0.46 : 0.3,
        },
        {
          x: w * (0.7 + Math.cos(t * 0.75) * 0.14 - (mouse.x - 0.5) * 0.12),
          y: h * (0.56 + Math.sin(t * 0.6) * 0.14 - (mouse.y - 0.5) * 0.12),
          r: Math.max(w, h) * 0.58 * pulse,
          rgb: cur2,
          alpha: tgt.playing ? 0.38 : 0.24,
        },
        {
          x: w * (0.5 + Math.sin(t * 1.05) * 0.18),
          y: h * (0.82 + Math.cos(t * 0.85) * 0.1),
          r: Math.max(w, h) * 0.48 * pulse,
          rgb: cur3,
          alpha: tgt.playing ? 0.26 : 0.16,
        },
        {
          x: w * mouse.x,
          y: h * mouse.y,
          r: Math.max(w, h) * 0.32,
          rgb: cur1,
          alpha: 0.16,
        },
      ];

      for (const orb of orbs) {
        const grad = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
        const r = Math.round(orb.rgb[0]);
        const g = Math.round(orb.rgb[1]);
        const b = Math.round(orb.rgb[2]);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${orb.alpha})`);
        grad.addColorStop(0.52, `rgba(${r}, ${g}, ${b}, ${orb.alpha * 0.32})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    };

    if (reduced) {
      render(performance.now());
      return undefined;
    }

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-[#070608]">
      <canvas
        ref={canvasRef}
        className="h-full w-full scale-110 opacity-95 blur-2xl"
      />
      <div className="film-grain pointer-events-none absolute inset-0 opacity-70" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(0,0,0,0.06) 0%, rgba(5,5,8,0.68) 88%)',
        }}
      />
    </div>
  );
});

export default LiquidBackground;
