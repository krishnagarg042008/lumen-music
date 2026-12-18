import React, { useEffect, useRef, useState } from 'react';
import {
  Tv,
  Image as ImageIcon,
  Heart,
  MoreHorizontal,
  Check,
  Sparkles,
  FolderPlus,
} from 'lucide-react';

const MOODS = [
  { id: 'auto', label: 'Auto' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'velvet', label: 'Velvet' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'sunset', label: 'Sunset' },
];

export default function AlbumStage({
  track,
  palette,
  isPlaying,
  mood,
  onMoodChange,
  videoMode,
  onToggleVideoMode,
  videoSlotRef,
  isLiked,
  onToggleLike,
  playlists,
  onAddToPlaylist,
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  function handleMouseMove(e) {
    if (videoMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 10,
      ry: (px - 0.5) * 10,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  }

  function handleMouseLeave() {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  }

  return (
    <div className="flex flex-col items-center justify-center lg:items-start">
      {/* Pure Clean Glowing Album Cover / Video Slot */}
      <div
        className="relative"
        style={{ perspective: '1000px' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {/* Warm ambient halo behind cover */}
        <div
          className="pointer-events-none absolute -inset-8 rounded-[32px] blur-3xl transition-all duration-1000"
          style={{
            background: `radial-gradient(circle, rgba(${palette.primary}, ${
              isPlaying ? 0.52 : 0.24
            }), rgba(${palette.secondary}, 0.18), transparent 72%)`,
          }}
        />

        <div
          ref={videoSlotRef}
          style={{
            transform: videoMode
              ? 'none'
              : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${
                  isPlaying ? 1 : 0.97
                })`,
            transition: tilt.active
              ? 'transform 0.08s ease-out'
              : 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="relative h-72 w-72 overflow-hidden rounded-2xl bg-black/50 shadow-[0_32px_85px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.12] sm:h-80 sm:w-80 xl:h-[360px] xl:w-[360px]"
        >
          {!videoMode && (
            <>
              <img
                src={track.thumbnail}
                alt={track.title}
                className="h-full w-full object-cover"
              />
              {/* Subtle glass glare on hover */}
              <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                style={{
                  opacity: tilt.active ? 0.35 : 0.1,
                  background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.6), transparent 55%)`,
                }}
              />
            </>
          )}
        </div>
      </div>

      {/* Minimal Metadata Row: Serif Title & Artist (Left) + Ghost Heart & ••• (Right) */}
      <div className="mt-6 flex w-full max-w-[360px] items-start justify-between gap-4">
        <div className="min-w-0 flex-1 text-left">
          <h1 className="font-editorial line-clamp-2 text-[38px] italic leading-[1.06] tracking-tight text-white sm:text-[42px]">
            {track.title}
          </h1>
          <p className="font-mono-hud mt-2 truncate text-[11px] uppercase tracking-[0.22em] text-white/45">
            {track.artist}
          </p>
        </div>

        <div ref={menuRef} className="relative mt-2 flex shrink-0 items-center gap-1">
          {videoMode && (
            <button
              onClick={onToggleVideoMode}
              title="Back to Cover Art"
              className="mr-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/80 transition hover:bg-white hover:text-black"
            >
              Cover
            </button>
          )}

          <button
            onClick={onToggleLike}
            title={isLiked ? 'Remove from Liked' : 'Like Song'}
            className={`rounded-full p-2 transition ${
              isLiked
                ? 'text-pink-400'
                : 'text-white/45 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>

          <button
            onClick={() => setShowMenu((s) => !s)}
            title="Video, Mood & Playlists"
            className={`rounded-full p-2 transition ${
              showMenu
                ? 'bg-white/15 text-white'
                : 'text-white/45 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {/* Clean Consolidated Power Popover */}
          {showMenu && (
            <div className="glass-panel absolute bottom-11 right-0 z-50 w-60 rounded-2xl p-3">
              {/* Cover / Video Switch */}
              <p className="font-mono-hud mb-2 px-1 text-[9px] tracking-[0.22em] text-white/45">
                STAGE VIEW
              </p>
              <div className="mb-3.5 grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    if (videoMode) onToggleVideoMode();
                    setShowMenu(false);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium transition ${
                    !videoMode
                      ? 'bg-white text-black'
                      : 'bg-white/[0.06] text-white/70 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Cover
                </button>
                <button
                  onClick={() => {
                    if (!videoMode) onToggleVideoMode();
                    setShowMenu(false);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium transition ${
                    videoMode
                      ? 'bg-white text-black'
                      : 'bg-white/[0.06] text-white/70 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Tv className="h-3.5 w-3.5" /> Video
                </button>
              </div>

              {/* Ambient Mood */}
              <p className="font-mono-hud mb-2 flex items-center gap-1.5 px-1 text-[9px] tracking-[0.22em] text-white/45">
                <Sparkles className="h-2.5 w-2.5" /> AMBIENT MOOD
              </p>
              <div className="mb-3.5 flex flex-wrap gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onMoodChange(m.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      mood === m.id
                        ? 'bg-white text-black'
                        : 'bg-white/[0.07] text-white/65 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Add to Playlist */}
              <p className="font-mono-hud mb-1.5 flex items-center gap-1.5 border-t border-white/10 px-1 pt-2.5 text-[9px] tracking-[0.22em] text-white/45">
                <FolderPlus className="h-2.5 w-2.5" /> ADD TO PLAYLIST
              </p>
              {playlists.length === 0 ? (
                <p className="px-1 py-1.5 text-[11px] text-white/45">
                  Create one in Discover → Archive
                </p>
              ) : (
                <div className="max-h-32 space-y-0.5 overflow-y-auto">
                  {playlists.map((pl) => {
                    const has = pl.tracks.some((t) => t.id === track.id);
                    return (
                      <button
                        key={pl.id}
                        onClick={() => {
                          onAddToPlaylist(pl.id, track);
                          setShowMenu(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs text-white/85 transition hover:bg-white/12"
                      >
                        <span className="truncate">{pl.name}</span>
                        {has && <Check className="h-3.5 w-3.5 text-emerald-300" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
