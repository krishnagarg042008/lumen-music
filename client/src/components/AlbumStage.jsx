import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  MoreHorizontal,
  Video,
  Image as ImageIcon,
  Sparkles,
  ListPlus,
  Check,
  Disc3,
} from 'lucide-react';

const MOOD_OPTIONS = [
  { id: 'auto', label: 'Auto Glow', dot: 'bg-white' },
  { id: 'velvet', label: 'Velvet', dot: 'bg-rose-400' },
  { id: 'midnight', label: 'Midnight', dot: 'bg-sky-400' },
  { id: 'sunset', label: 'Sunset', dot: 'bg-amber-400' },
  { id: 'aurora', label: 'Aurora', dot: 'bg-emerald-400' },
];

const FALLBACK_PALETTE = {
  primary: '99, 102, 241',
  secondary: '236, 72, 153',
  tertiary: '14, 165, 233',
};

const AlbumStage = memo(function AlbumStage({
  track,
  palette = FALLBACK_PALETTE,
  isPlaying,
  mood,
  onMoodChange,
  videoMode,
  onToggleVideoMode,
  videoSlotRef,
  isLiked,
  onToggleLike,
  playlists = [],
  onAddToPlaylist,
}) {
  const [imgState, setImgState] = useState({ key: '', idx: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [justAddedId, setJustAddedId] = useState(null);
  const menuRef = useRef(null);

  const trackKey = `${track?.id || ''}|${track?.thumbnail || ''}`;
  const imgIdx = imgState.key === trackKey ? imgState.idx : 0;

  const coverCandidates = useMemo(() => {
    if (!track) return [];
    const list = [];
    if (track.thumbnail) list.push(track.thumbnail);
    if (track.id) {
      const fallbacks = [
        `https://i.ytimg.com/vi/${track.id}/sddefault.jpg`,
        `https://i.ytimg.com/vi/${track.id}/hqdefault.jpg`,
        `https://i.ytimg.com/vi/${track.id}/mqdefault.jpg`,
      ];
      for (const url of fallbacks) {
        if (!list.includes(url)) list.push(url);
      }
    }
    return list;
  }, [track]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  if (!track) return null;

  const activeSrc = coverCandidates[imgIdx] || null;

  function handleImgError() {
    setImgState((prev) => ({
      key: trackKey,
      idx: (prev.key === trackKey ? prev.idx : 0) + 1,
    }));
  }

  function handleImgLoad(e) {
    // Catch YouTube's tiny 120x90 grey placeholder thumbnail and jump to next fallback
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth <= 120 && naturalHeight <= 90) {
      setImgState((prev) => ({
        key: trackKey,
        idx: (prev.key === trackKey ? prev.idx : 0) + 1,
      }));
    }
  }

  function handlePickPlaylist(plId) {
    onAddToPlaylist?.(plId, track);
    setJustAddedId(plId);
    setTimeout(() => {
      setJustAddedId((cur) => (cur === plId ? null : cur));
    }, 1200);
  }

  return (
    <div className="mx-auto flex w-full max-w-[260px] flex-col items-center sm:max-w-[340px] lg:max-w-[380px] lg:items-start">
      {/* Album Artwork / Video Slot Container */}
      <div className="relative w-full">
        {/* Soft Ambient Glow Behind Cover */}
        <div
          className={`pointer-events-none absolute -inset-6 rounded-3xl blur-3xl transition-all duration-700 ${
            isPlaying ? 'opacity-50 scale-100' : 'opacity-25 scale-95'
          }`}
          style={{
            background: `radial-gradient(circle at 40% 35%, rgba(${palette.primary}, 0.55), rgba(${palette.secondary}, 0.25) 55%, transparent 78%)`,
          }}
        />

        {/* Main Stage Card (videoSlotRef anchors YouTube video overlay here when videoMode is ON) */}
        <div
          ref={videoSlotRef}
          className={`relative w-full overflow-hidden rounded-2xl bg-black/50 shadow-[0_28px_80px_rgba(0,0,0,0.72)] ring-1 ring-white/15 transition-all duration-500 ${
            videoMode ? 'aspect-video' : 'aspect-square'
          }`}
        >
          {activeSrc ? (
            <img
              key={`${track.id}-${imgIdx}`}
              src={activeSrc}
              alt={track.title}
              referrerPolicy="no-referrer"
              decoding="async"
              onError={handleImgError}
              onLoad={handleImgLoad}
              className={`h-full w-full object-cover transition-transform duration-700 ${
                isPlaying && !videoMode ? 'scale-[1.03]' : 'scale-100'
              }`}
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-3"
              style={{
                background: `radial-gradient(circle at 50% 45%, rgba(${palette.primary}, 0.35), rgba(10,10,16,0.95) 75%)`,
              }}
            >
              <Disc3
                className={`h-16 w-16 text-white/45 ${
                  isPlaying ? 'animate-spin' : ''
                }`}
                style={{ animationDuration: '9s' }}
              />
              <span className="font-mono-hud text-[9.5px] tracking-[0.22em] text-white/40">
                LUMEN AUDIO
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Track Metadata & Controls */}
      <div className="mt-6 flex w-full items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1
            title={track.title}
            className="font-editorial truncate text-3xl italic leading-tight text-white sm:text-[36px]"
          >
            {track.title}
          </h1>
          <p
            title={track.artist}
            className="font-mono-hud mt-1.5 truncate text-[10.5px] uppercase tracking-[0.2em] text-white/55"
          >
            {track.artist || 'Unknown Artist'}
          </p>
        </div>

        {/* Heart + Options Popover */}
        <div className="relative mt-1 flex shrink-0 items-center gap-1.5" ref={menuRef}>
          <button
            type="button"
            onClick={onToggleLike}
            title={isLiked ? 'Remove from Liked' : 'Like Track'}
            aria-label={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
            aria-pressed={isLiked}
            className={`rounded-full p-2 transition ${
              isLiked
                ? 'bg-pink-500/15 text-pink-400 hover:bg-pink-500/25'
                : 'text-white/50 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Heart
              className={`h-4 w-4 transition-transform active:scale-90 ${
                isLiked ? 'fill-pink-400 text-pink-400' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            title="Stage Options"
            aria-label="Open stage options"
            aria-expanded={menuOpen}
            className={`rounded-full p-2 transition ${
              menuOpen
                ? 'bg-white/15 text-white'
                : 'text-white/50 hover:bg-white/10 hover:text-white'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="glass-panel absolute bottom-11 right-0 z-50 w-60 rounded-2xl p-2.5 shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
              {/* Toggle Music Video / Artwork */}
              <button
                type="button"
                onClick={() => {
                  onToggleVideoMode?.();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-white/85 transition hover:bg-white/10 hover:text-white"
              >
                <span className="flex items-center gap-2">
                  {videoMode ? (
                    <ImageIcon className="h-3.5 w-3.5 text-white/70" />
                  ) : (
                    <Video className="h-3.5 w-3.5 text-white/70" />
                  )}
                  {videoMode ? 'Show Album Cover' : 'Watch Music Video'}
                </span>
                <span className="font-mono-hud text-[9px] tracking-[0.14em] text-white/45">
                  {videoMode ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Ambient Mood Selector */}
              <div className="mt-2 border-t border-white/10 pt-2">
                <p className="font-mono-hud mb-1.5 flex items-center gap-1.5 px-2 text-[9px] tracking-[0.2em] text-white/45">
                  <Sparkles className="h-2.5 w-2.5" /> AMBIENT GLOW
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {MOOD_OPTIONS.map((m) => {
                    const active = mood === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onMoodChange?.(m.id)}
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] transition ${
                          active
                            ? 'bg-white font-semibold text-black'
                            : 'text-white/70 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            active ? 'bg-black' : m.dot
                          }`}
                        />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Add to Playlist */}
              <div className="mt-2 border-t border-white/10 pt-2">
                <p className="font-mono-hud mb-1.5 flex items-center gap-1.5 px-2 text-[9px] tracking-[0.2em] text-white/45">
                  <ListPlus className="h-3 w-3" /> ADD TO PLAYLIST
                </p>

                {playlists.length === 0 ? (
                  <p className="px-2 py-1 text-[11px] text-white/40">
                    No playlists yet — create one in Archive.
                  </p>
                ) : (
                  <div className="no-scrollbar max-h-32 space-y-0.5 overflow-y-auto">
                    {playlists.map((pl) => {
                      const alreadyIn = pl.tracks?.some((t) => t.id === track.id);
                      const added = alreadyIn || justAddedId === pl.id;
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => handlePickPlaylist(pl.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-white/80 transition hover:bg-white/10 hover:text-white"
                        >
                          <span className="truncate">{pl.name}</span>
                          {added && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default AlbumStage;
