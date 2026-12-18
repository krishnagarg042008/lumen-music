import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Repeat,
  Shuffle,
  Compass,
  Disc3,
  CloudRain,
  PictureInPicture2,
  Download,
} from 'lucide-react';

function formatTime(secs) {
  if (!secs || Number.isNaN(secs)) return '00:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function GlassDock({
  track,
  isPlaying,
  onTogglePlay,
  onNext,
  onPrev,
  currentTime,
  duration,
  onSeek,
  volume,
  isMuted,
  onVolumeChange,
  onToggleMute,
  isLoop,
  onToggleLoop,
  isShuffle,
  onToggleShuffle,
  activeView,
  onSwitchView,
  rainLevel,
  vinylLevel,
  onRainChange,
  onVinylChange,
  pipSupported,
  pipActive,
  onTogglePiP,
  canInstallPWA,
  onInstallPWA,
}) {
  const [showAmbience, setShowAmbience] = useState(false);
  const ambienceRef = useRef(null);
  const progress =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const ambienceActive = rainLevel > 0 || vinylLevel > 0;

  useEffect(() => {
    const onDown = (e) => {
      if (ambienceRef.current && !ambienceRef.current.contains(e.target)) {
        setShowAmbience(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  return (
    <footer className="fixed bottom-0 left-0 right-0 z-40 pb-5 pt-2">
      <div className="mx-auto max-w-6xl px-6 lg:px-10">
        {/* Inset Razor-Thin Progress Scrubber */}
        <div className="group relative mb-3.5 flex h-3 w-full cursor-pointer items-center">
          <div className="h-[1.5px] w-full rounded-full bg-white/15 transition-all group-hover:h-[3px]">
            <div
              className="relative h-full rounded-full bg-white/95 transition-all duration-150"
              style={{ width: `${progress}%` }}
            >
              <span className="absolute -right-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)] transition-transform group-hover:scale-125" />
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Ultra-Minimal Floating Transport Row */}
        <div className="flex items-center justify-between gap-4">
          {/* Left: Discover / Stage + optional PWA Install */}
          <div className="flex min-w-0 items-center gap-2.5 md:w-64">
            <button
              onClick={() =>
                onSwitchView(activeView === 'player' ? 'discover' : 'player')
              }
              className="flex shrink-0 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-white/80 backdrop-blur-xl transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white"
            >
              {activeView === 'player' ? (
                <>
                  <Compass className="h-3.5 w-3.5 opacity-80" /> Discover
                </>
              ) : (
                <>
                  <Disc3
                    className="h-3.5 w-3.5 animate-spin"
                    style={{ animationDuration: '6s' }}
                  />{' '}
                  Stage
                </>
              )}
            </button>

            {canInstallPWA && (
              <button
                onClick={onInstallPWA}
                title="Install Lumen as Desktop App"
                className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-white/70 transition hover:border-white/30 hover:text-white sm:flex"
              >
                <Download className="h-3 w-3" /> App
              </button>
            )}

            {activeView === 'discover' && !canInstallPWA && (
              <div
                onClick={() => onSwitchView('player')}
                className="hidden min-w-0 cursor-pointer items-center gap-2 sm:flex"
              >
                <img
                  src={track.thumbnail}
                  alt={track.title}
                  className="h-7 w-7 shrink-0 rounded-md object-cover opacity-90"
                />
                <p className="truncate text-xs text-white/75">{track.title}</p>
              </div>
            )}
          </div>

          {/* Center: Clean Transport with Shuffle & Repeat */}
          <div className="flex items-center gap-4">
            <span className="font-mono-hud hidden text-[11px] text-white/40 sm:inline-block">
              {formatTime(currentTime)}
            </span>

            <span className="hidden h-3 w-[1px] bg-white/12 sm:inline-block" />

            <div className="flex items-center gap-4">
              <button
                onClick={onToggleShuffle}
                title="Shuffle"
                className={`transition ${
                  isShuffle ? 'text-white' : 'text-white/35 hover:text-white/75'
                }`}
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={onPrev}
                className="text-white/60 transition hover:scale-110 hover:text-white"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                onClick={onTogglePlay}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.28)] transition hover:scale-105 active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                onClick={onNext}
                className="text-white/60 transition hover:scale-110 hover:text-white"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>

              <button
                onClick={onToggleLoop}
                title="Repeat"
                className={`transition ${
                  isLoop ? 'text-white' : 'text-white/35 hover:text-white/75'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="hidden h-3 w-[1px] bg-white/12 sm:inline-block" />

            <span className="font-mono-hud hidden text-[11px] text-white/40 sm:inline-block">
              {formatTime(duration)}
            </span>
          </div>

          {/* Right: PiP Mini-Player + FX + Volume */}
          <div
            ref={ambienceRef}
            className="relative hidden items-center justify-end gap-2.5 md:flex md:w-64"
          >
            {showAmbience && (
              <div className="glass-panel absolute bottom-12 right-0 w-60 rounded-2xl p-4">
                <p className="font-mono-hud mb-3 text-[9.5px] tracking-[0.22em] text-white/55">
                  AMBIENCE LAYER
                </p>
                <div className="space-y-3.5">
                  <div>
                    <div className="font-mono-hud mb-1 flex justify-between text-[10px] text-white/75">
                      <span>Rain</span>
                      <span>{rainLevel}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={rainLevel}
                      onChange={(e) => onRainChange(Number(e.target.value))}
                      className="glass-range h-1 w-full rounded-full bg-white/20"
                    />
                  </div>
                  <div>
                    <div className="font-mono-hud mb-1 flex justify-between text-[10px] text-white/75">
                      <span>Vinyl</span>
                      <span>{vinylLevel}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={vinylLevel}
                      onChange={(e) => onVinylChange(Number(e.target.value))}
                      className="glass-range h-1 w-full rounded-full bg-white/20"
                    />
                  </div>
                </div>
              </div>
            )}

            {pipSupported && (
              <button
                onClick={onTogglePiP}
                title={
                  pipActive
                    ? 'Close Floating Mini-Player'
                    : 'Pop-Out Floating Mini Lyrics'
                }
                className={`rounded-full p-1.5 transition ${
                  pipActive
                    ? 'bg-white text-black'
                    : 'text-white/50 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              onClick={() => setShowAmbience((s) => !s)}
              title="Rain & Vinyl Ambience"
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                ambienceActive || showAmbience
                  ? 'border-sky-300/45 bg-sky-400/15 text-sky-200'
                  : 'border-white/[0.12] bg-white/[0.04] text-white/60 hover:border-white/30 hover:text-white'
              }`}
            >
              <CloudRain className="h-3.5 w-3.5" />
              FX
            </button>

            <button
              onClick={onToggleMute}
              className="text-white/55 transition hover:text-white"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <div className="relative flex w-20 items-center">
              <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-white"
                  style={{ width: `${isMuted ? 0 : volume}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="glass-range absolute inset-0 w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
