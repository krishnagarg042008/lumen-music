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
  Loader2,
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
  isBuffering = false,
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
    <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-[#050508]/92 via-[#050508]/55 to-transparent pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-8">
      <div className="pointer-events-auto mx-auto max-w-6xl px-4 sm:px-6 lg:px-10">
        {/* Inset Razor-Thin Progress Scrubber */}
        <div className="group relative mb-3 flex h-4 w-full cursor-pointer items-center sm:mb-3.5 sm:h-3">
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
            aria-label="Seek track position"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Ultra-Minimal Floating Transport Row */}
        <div ref={ambienceRef} className="relative flex items-center justify-between gap-2 sm:gap-4">
          {showAmbience && (
            <div className="glass-panel absolute bottom-[4.75rem] right-0 w-64 rounded-2xl p-4 sm:w-60">
              <p className="font-mono-hud mb-3 text-[9.5px] tracking-[0.22em] text-white/55">
                AMBIENCE & AUDIO
              </p>
              <div className="space-y-3.5">
                <div>
                  <div className="font-mono-hud mb-1.5 flex justify-between text-[10px] text-white/75">
                    <span>Rain</span>
                    <span>{rainLevel}%</span>
                  </div>
                  <div className="relative flex h-3 w-full items-center">
                    <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full bg-white"
                        style={{ width: `${rainLevel}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label="Rain ambience volume"
                      min={0}
                      max={100}
                      value={rainLevel}
                      onChange={(e) => onRainChange(Number(e.target.value))}
                      className="glass-range absolute inset-0 w-full"
                    />
                  </div>
                </div>
                <div>
                  <div className="font-mono-hud mb-1.5 flex justify-between text-[10px] text-white/75">
                    <span>Vinyl</span>
                    <span>{vinylLevel}%</span>
                  </div>
                  <div className="relative flex h-3 w-full items-center">
                    <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full bg-white"
                        style={{ width: `${vinylLevel}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label="Vinyl crackle volume"
                      min={0}
                      max={100}
                      value={vinylLevel}
                      onChange={(e) => onVinylChange(Number(e.target.value))}
                      className="glass-range absolute inset-0 w-full"
                    />
                  </div>
                </div>
                <div className="border-t border-white/10 pt-3 md:hidden">
                  <div className="font-mono-hud mb-1.5 flex items-center justify-between text-[10px] text-white/75">
                    <span>Track Volume</span>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      className="text-white/70 hover:text-white"
                    >
                      {isMuted || volume === 0 ? 'Unmute' : `${volume}%`}
                    </button>
                  </div>
                  <div className="relative flex h-3 w-full items-center">
                    <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full bg-white"
                        style={{ width: `${isMuted ? 0 : volume}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label="Track volume"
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
          )}

          {/* Left: Discover / Stage + optional PWA Install */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5 md:w-64">
            <button
              type="button"
              onClick={() =>
                onSwitchView(activeView === 'player' ? 'discover' : 'player')
              }
              aria-label={activeView === 'player' ? 'Switch to Discover view' : 'Switch to Player stage'}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur-xl transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white sm:gap-2 sm:px-3.5"
            >
              {activeView === 'player' ? (
                <>
                  <Compass className="h-3.5 w-3.5 opacity-80" />
                  <span className="hidden sm:inline">Discover</span>
                </>
              ) : (
                <>
                  <Disc3
                    className="h-3.5 w-3.5 animate-spin"
                    style={{ animationDuration: '6s' }}
                  />
                  <span className="hidden sm:inline">Stage</span>
                </>
              )}
            </button>

            {canInstallPWA && (
              <button
                type="button"
                onClick={onInstallPWA}
                title="Install Lumen as Desktop App"
                aria-label="Install Lumen app"
                className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-white/70 transition hover:border-white/30 hover:text-white sm:flex"
              >
                <Download className="h-3 w-3" /> App
              </button>
            )}

            {activeView === 'discover' && !canInstallPWA && (
              <button
                type="button"
                onClick={() => onSwitchView('player')}
                className="hidden min-w-0 cursor-pointer items-center gap-2 text-left sm:flex"
              >
                <img
                  src={track.thumbnail}
                  alt={track.title}
                  className="h-7 w-7 shrink-0 rounded-md object-cover opacity-90"
                />
                <p className="truncate text-xs text-white/75">{track.title}</p>
              </button>
            )}
          </div>

          {/* Center: Clean Transport with Shuffle & Repeat */}
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="font-mono-hud hidden text-[11px] text-white/40 sm:inline-block">
              {formatTime(currentTime)}
            </span>

            <span className="hidden h-3 w-[1px] bg-white/12 sm:inline-block" />

            <div className="flex items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={onToggleShuffle}
                title="Shuffle"
                aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
                aria-pressed={isShuffle}
                className={`transition ${
                  isShuffle ? 'text-white' : 'text-white/35 hover:text-white/75'
                }`}
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="text-white/60 transition hover:scale-110 hover:text-white"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.28)] transition hover:scale-105 active:scale-95"
              >
                {isBuffering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="text-white/60 transition hover:scale-110 hover:text-white"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onToggleLoop}
                title="Repeat"
                aria-label={isLoop ? 'Disable repeat' : 'Enable repeat'}
                aria-pressed={isLoop}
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

          {/* Right: PiP Mini-Player + FX (accessible on mobile too!) + Volume */}
          <div className="flex items-center justify-end gap-2 sm:gap-2.5 md:w-64">
            {pipSupported && (
              <button
                type="button"
                onClick={onTogglePiP}
                title={
                  pipActive
                    ? 'Close Floating Mini-Player'
                    : 'Pop-Out Floating Mini Lyrics'
                }
                aria-label={pipActive ? 'Close floating mini-player' : 'Open floating mini-player'}
                className={`hidden rounded-full p-1.5 transition sm:inline-flex ${
                  pipActive
                    ? 'bg-white text-black'
                    : 'text-white/50 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAmbience((s) => !s)}
              title="Rain & Vinyl Ambience"
              aria-label="Toggle ambience and audio settings"
              aria-expanded={showAmbience}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition sm:px-3 sm:py-1 ${
                ambienceActive || showAmbience
                  ? 'border-sky-300/45 bg-sky-400/15 text-sky-200'
                  : 'border-white/[0.12] bg-white/[0.04] text-white/60 hover:border-white/30 hover:text-white'
              }`}
            >
              <CloudRain className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">FX</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
              className="hidden text-white/55 transition hover:text-white md:inline-flex"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <div className="relative hidden w-20 items-center md:flex">
              <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-white"
                  style={{ width: `${isMuted ? 0 : volume}%` }}
                />
              </div>
              <input
                type="range"
                aria-label="Volume"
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
