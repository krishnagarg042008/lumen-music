import React, { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import {
  applyTransformedSynced,
  transformLyricsLines,
} from '../utils/lyrics';
import ActiveWordRenderer from './lyrics/ActiveWordRenderer';
import {
  FALLBACK_PALETTE,
  LYRIC_STYLES,
  SCRIPT_MODES,
  STAGE_STYLE_IDS,
  formatTagTime,
  prefersReducedMotion,
  readClockTime,
} from './lyrics/constants';

const EMPTY_CACHE = {};

const WaveRibbonStage = lazy(() => import('./lyrics/WaveRibbonStage'));
const CutoutCollageStage = lazy(() => import('./lyrics/CutoutCollageStage'));
const ConstellationStage = lazy(() => import('./lyrics/ConstellationStage'));
const KineticHyperspaceStage = lazy(() => import('./lyrics/KineticHyperspaceStage'));

function StageFallback() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-white/45">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span className="font-mono-hud text-[10px] tracking-[0.22em]">
        LOADING STAGE...
      </span>
    </div>
  );
}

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
  lyricStyle = 'editorial',
  onLyricStyleChange,
}) {
  const [tab, setTab] = useState('lyrics');
  // Scope scriptMode and transformedCache to the current lyricsData object
  // so track changes automatically revert to 'original' without setState in effects.
  const [scriptState, setScriptState] = useState({
    source: lyricsData,
    mode: 'original',
    cache: {},
  });
  const [transformPendingKey, setTransformPendingKey] = useState('');

  const scriptMode = scriptState.source === lyricsData ? scriptState.mode : 'original';
  const transformedCache =
    scriptState.source === lyricsData ? scriptState.cache : EMPTY_CACHE;

  const activeTransformKey =
    scriptMode !== 'original' &&
    !transformedCache[scriptMode] &&
    (lyricsData.status === 'synced' || lyricsData.status === 'plain')
      ? `${scriptMode}:${lyricsData.source}`
      : '';
  const transformLoading =
    Boolean(activeTransformKey) && transformPendingKey === activeTransformKey;

  const [queueSearch, setQueueSearch] = useState('');
  const [dragIdx, setDragIdx] = useState(null);
  const [overIdx, setOverIdx] = useState(null);

  const [showStyleMenu, setShowStyleMenu] = useState(false);
  const [activeState, setActiveState] = useState({ lines: null, idx: -1 });

  const scrollContainerRef = useRef(null);
  const parallaxRef = useRef(null);
  const styleMenuRef = useRef(null);
  const lineRefs = useRef([]);
  const activeIndexRef = useRef(-1);

  const handleSelectScriptMode = (nextMode) => {
    setScriptState((prev) =>
      prev.source === lyricsData
        ? { ...prev, mode: nextMode }
        : { source: lyricsData, mode: nextMode, cache: {} }
    );
    if (
      nextMode !== 'original' &&
      !(scriptState.source === lyricsData && scriptState.cache[nextMode]) &&
      (lyricsData.status === 'synced' || lyricsData.status === 'plain')
    ) {
      setTransformPendingKey(`${nextMode}:${lyricsData.source}`);
    }
  };

  useEffect(() => {
    if (
      scriptMode === 'original' ||
      transformedCache[scriptMode] ||
      (lyricsData.status !== 'synced' && lyricsData.status !== 'plain')
    ) {
      return;
    }

    let cancelled = false;
    const reqKey = `${scriptMode}:${lyricsData.source}`;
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

        setScriptState((prev) => {
          const base =
            prev.source === lyricsData
              ? prev
              : { source: lyricsData, mode: scriptMode, cache: {} };
          return {
            ...base,
            cache: { ...base.cache, [scriptMode]: transformedObj },
          };
        });
      })
      .catch(() => {
        if (!cancelled) {
          setScriptState({ source: lyricsData, mode: 'original', cache: {} });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTransformPendingKey((cur) => (cur === reqKey ? '' : cur));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [scriptMode, lyricsData, transformedCache]);

  const displayLyrics =
    scriptMode === 'original'
      ? lyricsData
      : transformedCache[scriptMode] || lyricsData;

  const activeIndex =
    activeState.lines === displayLyrics.synced ? activeState.idx : -1;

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
      if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const i = LYRIC_STYLES.findIndex((x) => x.id === lyricStyle);
        const nextStyle = LYRIC_STYLES[(i + 1) % LYRIC_STYLES.length].id;
        onLyricStyleChange?.(nextStyle);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lyricStyle, onLyricStyleChange]);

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
      if (idx !== activeIndexRef.current || activeState.lines !== lines) {
        activeIndexRef.current = idx;
        setActiveState({ lines, idx });
      }
    };

    syncActiveLine();
    if (!isPlaying) return;

    const timer = setInterval(() => {
      if (!document.hidden) syncActiveLine();
    }, 100);

    return () => clearInterval(timer);
  }, [showLyricsPane, isStageMode, displayLyrics, clockRef, syncOffset, isPlaying, seekTick, activeState.lines]);

  // Subtle 3D Spatial Mouse Parallax for scrollable modes
  useEffect(() => {
    if (!showLyricsPane || isStageMode || prefersReducedMotion()) return;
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
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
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
          ? 'mx-auto h-[78dvh] max-w-5xl px-4'
          : 'h-[34dvh] sm:h-[46dvh] lg:h-[68dvh]'
      }`}
    >
      {/* Top-Right Ghost Controls */}
      <div className="relative z-30 mb-1 flex items-center justify-end gap-4">
        {!cinemaMode && (
          <div className="flex items-center gap-3">
            <button
              type="button"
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
              type="button"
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
                type="button"
                onClick={() => setShowStyleMenu((s) => !s)}
                title="Lyrics Style, Script & Sync Offset (Press S to cycle style)"
                aria-label="Lyrics style, script, and sync offset"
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
                            type="button"
                            onClick={() => handleSelectScriptMode(m.id)}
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
                          type="button"
                          onClick={() => {
                            onLyricStyleChange?.(st.id);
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
                          type="button"
                          aria-label="Shift lyrics earlier"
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
                          type="button"
                          aria-label="Shift lyrics later"
                          onClick={() => onAdjustOffset(0.25)}
                          className="rounded-full p-1 transition hover:text-white"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        {syncOffset !== 0 && (
                          <button
                            type="button"
                            aria-label="Reset sync offset"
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
            type="button"
            onClick={onToggleCinemaMode}
            title={cinemaMode ? 'Exit Fullscreen' : 'Fullscreen Lyrics'}
            aria-label={cinemaMode ? 'Exit fullscreen lyrics' : 'Enter fullscreen lyrics'}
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
          isStageMode ? (
            <Suspense fallback={<StageFallback />}>
              {lyricStyle === 'wave' ? (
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
              ) : (
                <KineticHyperspaceStage
                  syncedLines={displayLyrics.synced}
                  clockRef={clockRef}
                  isPlaying={isPlaying}
                  syncOffset={syncOffset}
                  onSeek={onSeek}
                  cinemaMode={cinemaMode}
                  palette={palette}
                />
              )}
            </Suspense>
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
                      role="button"
                      tabIndex={0}
                      onClick={() => onSeek(Math.max(0, line.time - syncOffset))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSeek(Math.max(0, line.time - syncOffset));
                        }
                      }}
                      style={drumStyle}
                      className={`cursor-pointer rounded-lg transition-all duration-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${getLineTypographyClass()} ${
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
                type="button"
                role="switch"
                aria-checked={autoplayRadio}
                aria-label="Toggle autoplay radio"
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
              type="button"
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
                type="button"
                aria-label="Clear queue filter"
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
                      <GripVertical className="hidden h-3.5 w-3.5 shrink-0 cursor-grab text-white/20 transition group-hover:text-white/55 active:cursor-grabbing sm:block" />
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

                    <div className="flex shrink-0 items-center gap-0.5">
                      {canDrag && queue.length > 1 && (
                        <div className="flex flex-col sm:opacity-0 sm:transition sm:group-hover:opacity-100">
                          <button
                            type="button"
                            aria-label={`Move ${item.title} up`}
                            disabled={originalIndex === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderQueue?.(originalIndex, originalIndex - 1);
                            }}
                            className="rounded p-0.5 text-white/40 transition hover:text-white disabled:opacity-20"
                          >
                            <ChevronUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${item.title} down`}
                            disabled={originalIndex === queue.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderQueue?.(originalIndex, originalIndex + 1);
                            }}
                            className="rounded p-0.5 text-white/40 transition hover:text-white disabled:opacity-20"
                          >
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      {isCurrent ? (
                        <span className="ml-1 mr-1 h-1.5 w-1.5 rounded-full bg-white" />
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove ${item.title} from queue`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveFromQueue(item.id);
                          }}
                          className="p-1.5 text-white/30 transition hover:text-red-300 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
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
