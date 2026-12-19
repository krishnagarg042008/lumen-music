import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Play,
  Sparkles,
  Clock,
  Disc3,
  Check,
  RotateCcw,
  HardDrive,
  Loader2,
  Flame,
} from 'lucide-react';
import {
  computeWrappedSummary,
  downloadWrappedCardPNG,
  exportLumenBackup,
  formatDurationCompact,
} from '../utils/wrapped';

function handleImgFallback(e, videoId) {
  if (!e.currentTarget.dataset.fallback && videoId) {
    e.currentTarget.dataset.fallback = '1';
    e.currentTarget.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
}

export default function WrappedView({
  stats,
  recentSongs,
  likedSongs,
  playlists,
  tasteTags,
  offsetsMap,
  lyricStyle,
  palette,
  onPlayTrack,
  onPlayPlaylist,
  onRestoreBackup,
  onResetStats,
}) {
  const [exporting, setExporting] = useState(null); // 'story' | 'square' | null
  const [backupNotice, setBackupNotice] = useState(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const fileInputRef = useRef(null);

  const summary = useMemo(
    () => computeWrappedSummary(stats, recentSongs, likedSongs, tasteTags, lyricStyle),
    [stats, recentSongs, likedSongs, tasteTags, lyricStyle]
  );

  const topTrack = summary.topTracks[0];
  const maxHour = Math.max(...summary.hours, 1);

  async function handleDownloadCard(format) {
    setExporting(format);
    try {
      await downloadWrappedCardPNG({ summary, palette, format });
    } finally {
      setExporting(null);
    }
  }

  function handleExportJSON() {
    exportLumenBackup({
      likedSongs,
      recentSongs,
      playlists,
      wrappedStats: stats,
      tasteTags,
      offsetsMap,
      lyricStyle,
    });
    setBackupNotice('Backup downloaded safely.');
    setTimeout(() => setBackupNotice(null), 3500);
  }

  function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const data = parsed.data || parsed;
        onRestoreBackup?.(data);
        setBackupNotice('Library & Wrapped stats restored!');
      } catch {
        setBackupNotice('Invalid backup file.');
      }
      setTimeout(() => setBackupNotice(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-10 pb-12">
      {/* HERO WRAPPED EDITORIAL CARD */}
      <section className="grid grid-cols-1 items-center gap-8 border-b border-white/10 pb-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="font-mono-hud border border-white/20 px-2.5 py-0.5 text-[9.5px] tracking-[0.22em] text-white/80">
              LUMEN WRAPPED // {summary.year}
            </span>
            <span className="font-mono-hud flex items-center gap-1.5 text-[10px] tracking-[0.18em] text-emerald-300/85">
              <Flame className="h-3 w-3" /> {summary.slot} ({summary.range})
            </span>
          </div>

          <h1 className="font-editorial text-5xl italic leading-[1.03] tracking-tight text-white sm:text-6xl">
            {summary.persona}
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/55">
            {summary.note}
            {!summary.hasRealStats &&
              ' Play a few tracks and your live listening minutes will start stacking here automatically.'}
          </p>

          {/* Compact Editorial KPI Strip */}
          <div className="mt-7 grid grid-cols-3 gap-4 border-y border-white/10 py-4">
            <div>
              <p className="font-mono-hud text-[9.5px] tracking-[0.2em] text-white/40">
                TIME LISTENED
              </p>
              <p className="font-editorial mt-1 text-3xl italic text-white">
                {summary.totalTimeLabel}
              </p>
            </div>
            <div>
              <p className="font-mono-hud text-[9.5px] tracking-[0.2em] text-white/40">
                TRACKS PLAYED
              </p>
              <p className="font-editorial mt-1 text-3xl italic text-white">
                {summary.totalPlays}
              </p>
            </div>
            <div>
              <p className="font-mono-hud text-[9.5px] tracking-[0.2em] text-white/40">
                LYRIC STYLE
              </p>
              <p className="font-editorial mt-1 truncate text-3xl italic text-white">
                {summary.favStyle.charAt(0) +
                  summary.favStyle.slice(1).toLowerCase()}
              </p>
            </div>
          </div>

          {/* 1-Click PNG Shareable Card Downloads */}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => handleDownloadCard('story')}
              disabled={Boolean(exporting)}
              className="font-mono-hud flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[10.5px] font-semibold tracking-[0.16em] text-black shadow-[0_0_26px_rgba(255,255,255,0.25)] transition hover:scale-[1.03] disabled:opacity-50"
            >
              {exporting === 'story' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              STORY CARD (9:16 PNG)
            </button>

            <button
              onClick={() => handleDownloadCard('square')}
              disabled={Boolean(exporting)}
              className="font-mono-hud flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.05] px-4 py-2.5 text-[10.5px] tracking-[0.16em] text-white/85 transition hover:border-white/50 hover:bg-white/12 disabled:opacity-50"
            >
              {exporting === 'square' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              POSTER (1:1 PNG)
            </button>

            {summary.topTracks.length > 0 && (
              <button
                onClick={() => onPlayPlaylist(summary.topTracks)}
                className="font-mono-hud flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[10.5px] tracking-[0.16em] text-white/75 transition hover:border-white/45 hover:text-white"
              >
                <Play className="h-3 w-3 fill-current" />
                PLAY TOP 5
              </button>
            )}
          </div>
        </div>

        {/* Right: #1 Track Spotlight Cover */}
        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          {topTrack ? (
            <div
              onClick={() => onPlayTrack(topTrack)}
              className="group relative cursor-pointer"
            >
              <div
                className="pointer-events-none absolute -inset-6 rounded-3xl blur-3xl opacity-55"
                style={{
                  background: `radial-gradient(circle, rgba(${palette.primary}, 0.65), transparent 72%)`,
                }}
              />
              <div className="relative h-64 w-64 overflow-hidden rounded-2xl bg-black/50 shadow-[0_30px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/15 sm:h-72 sm:w-72">
                <img
                  src={topTrack.thumbnail}
                  alt={topTrack.title}
                  onError={(e) => handleImgFallback(e, topTrack.id)}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4">
                  <p className="font-mono-hud text-[9px] tracking-[0.22em] text-emerald-300">
                    #01 MOST PLAYED
                  </p>
                  <p className="font-editorial truncate text-2xl italic text-white">
                    {topTrack.title}
                  </p>
                  <p className="truncate text-[11px] text-white/60">
                    {topTrack.artist}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-64 w-64 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-center">
              <Disc3 className="mb-3 h-8 w-8 text-white/30" />
              <p className="font-editorial text-2xl italic text-white/60">
                Your #1 Awaits
              </p>
              <p className="font-mono-hud mt-1 text-[9.5px] tracking-[0.18em] text-white/35">
                PLAY A SONG TO BEGIN
              </p>
            </div>
          )}
        </div>
      </section>

      {/* TOP 5 TRACKS + TOP 5 ARTISTS */}
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Top Tracks */}
        <div className="lg:col-span-7">
          <h2 className="font-editorial mb-4 text-3xl italic text-white">
            Top Tracks
          </h2>
          {summary.topTracks.length === 0 ? (
            <p className="font-mono-hud py-10 text-[11px] tracking-[0.18em] text-white/40">
              START LISTENING TO UNLOCK YOUR TOP TRACKS
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {summary.topTracks.map((track, idx) => (
                <div
                  key={track.id}
                  onClick={() => onPlayTrack(track)}
                  className="group flex cursor-pointer items-center gap-4 rounded-xl px-2 py-2.5 transition hover:bg-white/[0.05]"
                >
                  <span className="font-mono-hud w-6 text-xs text-white/35">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <img
                    src={track.thumbnail}
                    alt={track.title}
                    onError={(e) => handleImgFallback(e, track.id)}
                    className="h-11 w-11 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">
                      {track.title}
                    </p>
                    <p className="truncate text-xs text-white/45">
                      {track.artist}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-hud text-[10px] text-white/65">
                      {track.plays} {track.plays === 1 ? 'PLAY' : 'PLAYS'}
                    </p>
                    <p className="font-mono-hud text-[9.5px] text-white/35">
                      {formatDurationCompact(track.seconds)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Artists + 24h Rhythm Sparkline */}
        <div className="space-y-8 lg:col-span-5">
          <div>
            <h2 className="font-editorial mb-4 text-3xl italic text-white">
              Top Artists
            </h2>
            {summary.topArtists.length === 0 ? (
              <p className="font-mono-hud py-6 text-[11px] tracking-[0.18em] text-white/40">
                NO ARTISTS TRACKED YET
              </p>
            ) : (
              <div className="space-y-3">
                {summary.topArtists.map((a, idx) => {
                  const maxArtistSec = Math.max(
                    summary.topArtists[0]?.seconds || 1,
                    1
                  );
                  const pct = Math.max(10, (a.seconds / maxArtistSec) * 100);
                  return (
                    <div key={a.name}>
                      <div className="mb-1 flex items-baseline justify-between">
                        <span className="text-sm font-medium text-white">
                          <span className="font-mono-hud mr-2.5 text-[10px] text-white/35">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {a.name}
                        </span>
                        <span className="font-mono-hud text-[10px] text-white/45">
                          {formatDurationCompact(a.seconds)}
                        </span>
                      </div>
                      <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-white/85"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 24-Hour Listening Rhythm */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono-hud flex items-center gap-1.5 text-[9.5px] tracking-[0.2em] text-white/55">
                <Clock className="h-3 w-3" /> 24H LISTENING RHYTHM
              </span>
              <span className="font-mono-hud text-[9.5px] text-white/40">
                PEAK {summary.range}
              </span>
            </div>
            <div className="flex h-16 items-end gap-1">
              {summary.hours.map((sec, hr) => {
                const hPct = sec > 0 ? Math.max(12, (sec / maxHour) * 100) : 6;
                const isPeak = hr === summary.peakHour && sec > 0;
                return (
                  <div
                    key={hr}
                    title={`${hr}:00 — ${formatDurationCompact(sec)}`}
                    className={`flex-1 rounded-t-sm transition-all ${
                      isPeak
                        ? 'bg-white shadow-[0_0_12px_rgba(255,255,255,0.7)]'
                        : sec > 0
                        ? 'bg-white/45'
                        : 'bg-white/10'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
            <div className="font-mono-hud mt-1.5 flex justify-between text-[8.5px] text-white/35">
              <span>12AM</span>
              <span>6AM</span>
              <span>12PM</span>
              <span>6PM</span>
              <span>11PM</span>
            </div>
          </div>
        </div>
      </section>

      {/* BACKUP & DATA VAULT */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.025] px-5 py-4">
        <div className="flex items-center gap-3">
          <HardDrive className="h-4 w-4 shrink-0 text-white/50" />
          <div>
            <p className="text-xs font-medium text-white">
              Library & Wrapped Vault
            </p>
            <p className="text-[11px] text-white/45">
              Export or restore all playlists, liked songs, Taste DNA & Wrapped
              stats as a single JSON file.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {backupNotice && (
            <span className="flex items-center gap-1 text-xs text-emerald-300">
              <Check className="h-3.5 w-3.5" /> {backupNotice}
            </span>
          )}

          <button
            onClick={handleExportJSON}
            className="font-mono-hud flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-[10px] tracking-[0.14em] text-white/80 transition hover:border-white/40 hover:text-white"
          >
            <Download className="h-3 w-3" /> EXPORT JSON
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="font-mono-hud flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-[10px] tracking-[0.14em] text-white/80 transition hover:border-white/40 hover:text-white"
          >
            <Upload className="h-3 w-3" /> RESTORE
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          {confirmingReset ? (
            <div className="flex items-center gap-1.5 rounded-full border border-red-400/35 bg-red-500/15 px-2.5 py-1">
              <span className="font-mono-hud text-[9.5px] tracking-[0.12em] text-red-200">
                RESET STATS?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetStats?.();
                  setConfirmingReset(false);
                }}
                className="font-mono-hud rounded-full bg-red-400 px-2 py-0.5 text-[9.5px] font-semibold text-black transition hover:bg-red-300"
              >
                YES
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="font-mono-hud rounded-full px-2 py-0.5 text-[9.5px] text-white/70 transition hover:text-white"
              >
                NO
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              title="Reset Wrapped Stats"
              aria-label="Reset Wrapped Stats"
              className="rounded-full p-2 text-white/35 transition hover:bg-white/10 hover:text-red-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
