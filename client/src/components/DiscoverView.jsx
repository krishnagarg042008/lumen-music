import React, { lazy, memo, Suspense, useEffect, useState } from 'react';
import {
  Play,
  Heart,
  Trash2,
  Loader2,
  Plus,
  ArrowUpRight,
  Disc3,
  RefreshCw,
  SlidersHorizontal,
  X,
  Sparkles,
  Link2,
  FileText,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import MoodDeckModal from './MoodDeckModal';
import { normalizeTrack } from '../utils/thumb';

const WrappedView = lazy(() => import('./WrappedView'));

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const forYouMemoryCache = new Map();
const exploreMemoryCache = new Map();

const PRESET_TASTES = [
  'Bollywood Romantic',
  'Punjabi Hits',
  'Late Night Chill',
  '90s / 2000s Bollywood',
  'DHH / Hip-Hop',
  'English Pop',
  'Bhojpuri Vibes',
  'Anime OST',
  'Lo-Fi & Study',
  'Phonk / Gym',
];

const FEED_MOODS = [
  { id: 'trending', label: 'TRENDING' },
  { id: 'latenight', label: 'LATE NIGHT' },
  { id: 'bollywood', label: 'BOLLYWOOD' },
  { id: 'punjabi', label: 'PUNJABI' },
  { id: 'lofi', label: 'LO-FI' },
  { id: 'hype', label: 'HYPE' },
];

function getSessionLabel() {
  const hr = new Date().getHours();
  if (hr < 5) return 'AFTER HOURS MIX';
  if (hr < 12) return 'MORNING MIX';
  if (hr < 18) return 'DAYLIGHT MIX';
  return 'NIGHT EDITION';
}

function handleImgFallback(e, videoId) {
  if (!e.currentTarget.dataset.fallback && videoId) {
    e.currentTarget.dataset.fallback = '1';
    e.currentTarget.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
}

function detectPlatform(url = '') {
  if (/music\.youtube\.com/i.test(url)) return { label: 'YouTube Music', color: 'text-red-300 border-red-400/35 bg-red-500/15' };
  if (/youtube\.com|youtu\.be/i.test(url)) return { label: 'YouTube', color: 'text-red-300 border-red-400/35 bg-red-500/15' };
  if (/open\.spotify\.com/i.test(url)) return { label: 'Spotify', color: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/15' };
  if (/music\.apple\.com/i.test(url)) return { label: 'Apple Music', color: 'text-pink-300 border-pink-400/35 bg-pink-500/15' };
  return null;
}

function loadSavedTastes() {
  try {
    const raw = localStorage.getItem('lumen_taste_dna');
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return ['Bollywood Romantic', 'Punjabi Hits', 'Late Night Chill'];
}

const DiscoverView = memo(function DiscoverView({
  onPlayTrack,
  onAddToQueue,
  likedSongs,
  recentSongs,
  playlists,
  onCreatePlaylist,
  onImportPlaylist,
  onDeletePlaylist,
  onPlayPlaylist,
  currentTrackId,
  onFeaturedChange,
  wrappedStats,
  offsetsMap,
  lyricStyle,
  palette,
  onRestoreBackup,
  onResetWrapped,
  onApplyMoodDeck,
}) {
  const [section, setSection] = useState('foryou');
  const [activeMood, setActiveMood] = useState('trending');
  const [showDeck, setShowDeck] = useState(false);

  const [tasteTags, setTasteTags] = useState(loadSavedTastes);
  const [showTuner, setShowTuner] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [refreshSeed, setRefreshSeed] = useState(0);
  const [exploreRefreshSeed, setExploreRefreshSeed] = useState(0);

  const [forYouState, setForYouState] = useState({
    key: '',
    tracks: [],
    becauseShelf: null,
    learnedArtists: [],
  });

  const [exploreState, setExploreState] = useState({
    key: '',
    tracks: [],
  });
  const [loadingMore, setLoadingMore] = useState(false);

  const [plMode, setPlMode] = useState('import');
  const [newPlName, setNewPlName] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [pasteName, setPasteName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importStatus, setImportStatus] = useState(null);
  const [expandedPlId, setExpandedPlId] = useState(null);

  const likedRef = React.useRef(likedSongs);
  const recentRef = React.useRef(recentSongs);
  const tasteRef = React.useRef(tasteTags);
  const loadMoreAbortRef = React.useRef(null);

  useEffect(() => {
    likedRef.current = likedSongs;
    recentRef.current = recentSongs;
    tasteRef.current = tasteTags;
  }, [likedSongs, recentSongs, tasteTags]);

  useEffect(() => {
    return () => loadMoreAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    localStorage.setItem('lumen_taste_dna', JSON.stringify(tasteTags));
  }, [tasteTags]);

  const historyKey = [...likedSongs.slice(0, 4), ...recentSongs.slice(0, 4)]
    .map((t) => t.id)
    .join(',');
  const tasteKey = tasteTags.join('|');
  const forYouCacheKey = `${historyKey}|${tasteKey}|${refreshSeed}`;
  const exploreCacheKey = `${activeMood}|${exploreRefreshSeed}`;

  const cachedForYou = forYouMemoryCache.get(forYouCacheKey);
  const forYouTracks = cachedForYou
    ? cachedForYou.forYou
    : forYouState.key === forYouCacheKey
    ? forYouState.tracks
    : [];
  const becauseShelf = cachedForYou
    ? cachedForYou.becauseYouPlayed
    : forYouState.key === forYouCacheKey
    ? forYouState.becauseShelf
    : null;
  const learnedArtists = cachedForYou
    ? cachedForYou.topArtists
    : forYouState.key === forYouCacheKey
    ? forYouState.learnedArtists
    : [];
  const forYouLoading = !cachedForYou && forYouState.key !== forYouCacheKey;

  const cachedExplore = exploreMemoryCache.get(exploreCacheKey);
  const exploreTracks = cachedExplore
    ? cachedExplore
    : exploreState.key === exploreCacheKey
    ? exploreState.tracks
    : [];
  const exploreLoading = !cachedExplore && exploreState.key !== exploreCacheKey;

  useEffect(() => {
    if (section !== 'foryou') return;
    if (cachedForYou) {
      if (cachedForYou.forYou[0]) onFeaturedChange?.(cachedForYou.forYou[0]);
      return;
    }

    let excludeIds = [];
    try {
      const saved = JSON.parse(localStorage.getItem('lumen_last_shown_ids') || '[]');
      if (Array.isArray(saved)) excludeIds = saved;
    } catch {}

    const controller = new AbortController();
    fetch(`${API_BASE}/api/recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        likedTracks: likedRef.current.slice(0, 12),
        recentTracks: recentRef.current.slice(0, 10),
        tasteTags: tasteRef.current,
        excludeIds,
        limit: 21,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        const tracks = (data.forYou || []).map(normalizeTrack);
        const shelf = data.becauseYouPlayed
          ? {
              ...data.becauseYouPlayed,
              tracks: (data.becauseYouPlayed.tracks || []).map(normalizeTrack),
            }
          : null;
        const payload = {
          forYou: tracks,
          becauseYouPlayed: shelf,
          topArtists: data.topArtists || [],
        };
        if (payload.forYou.length) {
          if (forYouMemoryCache.size > 8) forYouMemoryCache.clear();
          forYouMemoryCache.set(forYouCacheKey, payload);

          try {
            const newHeroId = payload.forYou[0]?.id;
            const nextExcluded = [
              ...(newHeroId ? [newHeroId] : []),
              ...payload.forYou.slice(1, 4).map((t) => t.id),
              ...excludeIds,
            ];
            const deduped = [...new Set(nextExcluded)].slice(0, 12);
            localStorage.setItem('lumen_last_shown_ids', JSON.stringify(deduped));
          } catch {}
        }
        setForYouState({
          key: forYouCacheKey,
          tracks: payload.forYou,
          becauseShelf: payload.becauseYouPlayed,
          learnedArtists: payload.topArtists,
        });
        if (payload.forYou[0]) onFeaturedChange?.(payload.forYou[0]);
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setForYouState({
          key: forYouCacheKey,
          tracks: [],
          becauseShelf: null,
          learnedArtists: [],
        });
      });

    return () => controller.abort();
  }, [section, forYouCacheKey, cachedForYou, onFeaturedChange]);

  useEffect(() => {
    if (section !== 'explore') return;
    if (cachedExplore) {
      if (cachedExplore[0]) onFeaturedChange?.(cachedExplore[0]);
      return;
    }

    let excludeIds = [];
    try {
      const saved = JSON.parse(
        localStorage.getItem(`lumen_explore_seen_${activeMood}`) || '[]'
      );
      if (Array.isArray(saved)) excludeIds = saved;
    } catch {}

    const controller = new AbortController();
    const params = new URLSearchParams({
      mood: activeMood,
      limit: '26',
    });
    if (excludeIds.length) {
      params.set('exclude', excludeIds.slice(0, 12).join(','));
    }

    fetch(`${API_BASE}/api/discover?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        const tracks = (data.tracks || []).map(normalizeTrack);
        if (tracks.length) {
          if (exploreMemoryCache.size > 12) exploreMemoryCache.clear();
          exploreMemoryCache.set(exploreCacheKey, tracks);

          try {
            const seen = [...tracks.slice(0, 8).map((t) => t.id), ...excludeIds];
            localStorage.setItem(
              `lumen_explore_seen_${activeMood}`,
              JSON.stringify([...new Set(seen)].slice(0, 18))
            );
          } catch {}
        }
        setExploreState({ key: exploreCacheKey, tracks });
        if (tracks[0]) onFeaturedChange?.(tracks[0]);
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setExploreState({ key: exploreCacheKey, tracks: [] });
      });

    return () => controller.abort();
  }, [section, activeMood, exploreCacheKey, cachedExplore, onFeaturedChange]);

  async function handleLoadMore() {
    if (loadingMore) return;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    setLoadingMore(true);

    try {
      if (section === 'explore') {
        const existingIds = exploreTracks.map((t) => t.id);
        const params = new URLSearchParams({
          mood: activeMood,
          limit: '15',
          exclude: existingIds.slice(-45).join(','),
        });
        const res = await fetch(`${API_BASE}/api/discover?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        const incoming = (data.tracks || [])
          .map(normalizeTrack)
          .filter((t) => !existingIds.includes(t.id));
        if (incoming.length) {
          const merged = [...exploreTracks, ...incoming];
          exploreMemoryCache.set(exploreCacheKey, merged);
          setExploreState({ key: exploreCacheKey, tracks: merged });
        }
      } else if (section === 'foryou') {
        const existingIds = forYouTracks.map((t) => t.id);
        const res = await fetch(`${API_BASE}/api/recommendations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            likedTracks: likedSongs.slice(0, 12),
            recentTracks: recentSongs.slice(0, 10),
            tasteTags,
            excludeIds: existingIds,
            limit: 15,
          }),
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        const incoming = (data.forYou || [])
          .map(normalizeTrack)
          .filter((t) => !existingIds.includes(t.id));
        if (incoming.length) {
          const merged = [...forYouTracks, ...incoming];
          const prevCache = forYouMemoryCache.get(forYouCacheKey);
          if (prevCache) {
            forYouMemoryCache.set(forYouCacheKey, { ...prevCache, forYou: merged });
          }
          setForYouState({
            key: forYouCacheKey,
            tracks: merged,
            becauseShelf,
            learnedArtists,
          });
        }
      }
    } catch {}
    finally {
      if (loadMoreAbortRef.current === controller) {
        setLoadingMore(false);
      }
    }
  }

  function toggleTasteTag(tag) {
    setTasteTags((prev) => {
      if (prev.includes(tag)) {
        return prev.length > 1 ? prev.filter((t) => t !== tag) : prev;
      }
      return [...prev, tag];
    });
  }

  function handleAddCustomTaste(e) {
    e.preventDefault();
    const val = customTagInput.trim();
    if (!val) return;
    if (!tasteTags.some((t) => t.toLowerCase() === val.toLowerCase())) {
      setTasteTags((prev) => [...prev, val]);
    }
    setCustomTagInput('');
  }

  function handleCreatePlaylist(e) {
    e.preventDefault();
    const name = newPlName.trim();
    if (!name) return;
    onCreatePlaylist(name);
    setNewPlName('');
  }

  async function handleImportSubmit(e) {
    e.preventDefault();
    setImportStatus(null);
    setImportProgress('');
    const isPaste = plMode === 'paste';
    if (isPaste ? !pasteText.trim() : !importUrl.trim()) return;

    setImporting(true);
    try {
      setImportProgress('Reading playlist...');
      const extractRes = await fetch(`${API_BASE}/api/import-playlist/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isPaste
            ? { rawText: pasteText, customName: pasteName }
            : { url: importUrl }
        ),
      });
      const extracted = await extractRes.json();
      if (!extractRes.ok) throw new Error(extracted.error || 'Import failed');

      let matchedTracks = (extracted.tracks || []).map(normalizeTrack);

      if (extracted.needsMatching && Array.isArray(extracted.rawTracks)) {
        const rawList = extracted.rawTracks;
        const batchSize = 8;
        const seenIds = new Set();
        const collected = [];

        for (let i = 0; i < rawList.length; i += batchSize) {
          const batch = rawList.slice(i, i + batchSize);
          setImportProgress(
            `Matching ${Math.min(i + batch.length, rawList.length)}/${rawList.length}...`
          );
          try {
            const matchRes = await fetch(`${API_BASE}/api/import-playlist/match`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ rawTracks: batch }),
            });
            if (matchRes.ok) {
              const matchData = await matchRes.json();
              for (const t of matchData.tracks || []) {
                const norm = normalizeTrack(t);
                if (norm?.id && !seenIds.has(norm.id)) {
                  seenIds.add(norm.id);
                  collected.push(norm);
                }
              }
            }
          } catch {}
        }

        matchedTracks = collected;
      }

      if (!matchedTracks.length) {
        throw new Error(`Could not match tracks from ${extracted.source} on YouTube Music.`);
      }

      const created = onImportPlaylist(extracted.name, matchedTracks, extracted.source);
      setExpandedPlId(created?.id || null);
      setImportStatus({
        type: 'ok',
        msg: `Imported ${matchedTracks.length}/${extracted.totalFound} tracks from ${extracted.source} into "${extracted.name}".`,
      });
      setImportUrl('');
      setPasteText('');
      setPasteName('');
    } catch (err) {
      setImportStatus({
        type: 'err',
        msg: err.message || 'Could not import playlist.',
      });
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  }

  function handleRestoreWithTastes(data) {
    if (Array.isArray(data.lumen_taste_dna) && data.lumen_taste_dna.length) {
      setTasteTags(data.lumen_taste_dna);
    }
    onRestoreBackup?.(data);
  }

  const detected = detectPlatform(importUrl);
  const featured = section === 'foryou' ? forYouTracks[0] : exploreTracks[0];
  const gridTracks =
    section === 'foryou' ? forYouTracks.slice(1) : exploreTracks.slice(1);
  const isFeedLoading = section === 'foryou' ? forYouLoading : exploreLoading;

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden px-6 pb-24 pt-3 lg:px-10">
      <MoodDeckModal
        isOpen={showDeck}
        onClose={() => setShowDeck(false)}
        likedSongs={likedSongs}
        recentSongs={recentSongs}
        onApplyDeck={onApplyMoodDeck}
      />

      {/* Top Architectural Masthead */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3.5">
        <div className="flex flex-wrap items-center gap-5 sm:gap-6">
          <button
            onClick={() => setSection('foryou')}
            className={`font-mono-hud text-[11px] tracking-[0.22em] transition ${
              section === 'foryou'
                ? 'font-semibold text-white'
                : 'text-white/40 hover:text-white/75'
            }`}
          >
            01 // FOR YOU
          </button>
          <button
            onClick={() => setSection('explore')}
            className={`font-mono-hud text-[11px] tracking-[0.22em] transition ${
              section === 'explore'
                ? 'font-semibold text-white'
                : 'text-white/40 hover:text-white/75'
            }`}
          >
            02 // EXPLORE
          </button>
          <button
            onClick={() => setSection('library')}
            className={`font-mono-hud text-[11px] tracking-[0.22em] transition ${
              section === 'library'
                ? 'font-semibold text-white'
                : 'text-white/40 hover:text-white/75'
            }`}
          >
            03 // ARCHIVE ({likedSongs.length + playlists.length})
          </button>
          <button
            onClick={() => setSection('wrapped')}
            className={`font-mono-hud text-[11px] tracking-[0.22em] transition ${
              section === 'wrapped'
                ? 'font-semibold text-white'
                : 'text-white/40 hover:text-white/75'
            }`}
          >
            04 // WRAPPED
          </button>

          <button
            onClick={() => setShowDeck(true)}
            title="Draw a Listening Tarot Card"
            className="font-mono-hud flex items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.06] px-3 py-1 text-[10px] tracking-[0.2em] text-white/90 transition hover:border-white hover:bg-white hover:text-black"
          >
            <Sparkles className="h-3 w-3" />
            TAROT
          </button>
        </div>

        {section === 'foryou' && (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setShowTuner((s) => !s)}
              className={`font-mono-hud flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] tracking-[0.16em] transition ${
                showTuner
                  ? 'border-white bg-white font-semibold text-black'
                  : 'border-white/20 text-white/75 hover:border-white/50 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              TUNE TASTE ({tasteTags.length})
            </button>

            <button
              onClick={() => setRefreshSeed((n) => n + 1)}
              disabled={forYouLoading}
              title="Refresh Personal Mix"
              className="font-mono-hud flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-[10px] tracking-[0.16em] text-white/65 transition hover:border-white/45 hover:text-white disabled:opacity-40"
            >
              <RefreshCw
                className={`h-3 w-3 ${forYouLoading ? 'animate-spin' : ''}`}
              />
              REFRESH
            </button>
          </div>
        )}

        {section === 'explore' && (
          <div className="flex items-center gap-4">
            <div className="no-scrollbar flex items-center gap-4 overflow-x-auto">
              {FEED_MOODS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setActiveMood(m.id)}
                  className={`font-mono-hud shrink-0 pb-0.5 text-[10px] tracking-[0.18em] transition ${
                    activeMood === m.id
                      ? 'border-b border-white font-semibold text-white'
                      : 'text-white/40 hover:text-white/80'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setExploreRefreshSeed((n) => n + 1)}
              disabled={exploreLoading}
              title="Shuffle & Refresh Explore"
              className="font-mono-hud flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[10px] tracking-[0.14em] text-white/65 transition hover:border-white/45 hover:text-white disabled:opacity-40"
            >
              <RefreshCw
                className={`h-3 w-3 ${exploreLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Taste DNA Tuner Drawer */}
      {section === 'foryou' && showTuner && (
        <div className="glass-panel mb-6 rounded-2xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono-hud flex items-center gap-1.5 text-[10px] tracking-[0.22em] text-white/80">
                <Sparkles className="h-3 w-3" /> YOUR MUSIC TASTE DNA
              </p>
              <p className="mt-0.5 text-xs text-white/45">
                Select vibes or add your favorite artists — your homepage & radio adapt automatically.
              </p>
            </div>
            {learnedArtists.length > 0 && (
              <span className="font-mono-hud text-[10px] tracking-[0.16em] text-emerald-300/85">
                AUTO-LEARNED: {learnedArtists.join(' • ').toUpperCase()}
              </span>
            )}
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {PRESET_TASTES.map((tag) => {
              const active = tasteTags.includes(tag);
              return (
                <button
                  key={tag}
                  onClick={() => toggleTasteTag(tag)}
                  className={`font-mono-hud rounded-full border px-3 py-1 text-[10.5px] tracking-[0.08em] transition ${
                    active
                      ? 'border-white bg-white font-semibold text-black'
                      : 'border-white/15 bg-white/[0.04] text-white/65 hover:border-white/40 hover:text-white'
                  }`}
                >
                  {tag}
                </button>
              );
            })}

            {tasteTags
              .filter((t) => !PRESET_TASTES.includes(t))
              .map((custom) => (
                <button
                  key={custom}
                  onClick={() => toggleTasteTag(custom)}
                  className="font-mono-hud flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-400/20 px-3 py-1 text-[10.5px] font-semibold text-emerald-100 transition hover:bg-emerald-400/30"
                >
                  {custom}
                  <X className="h-3 w-3" />
                </button>
              ))}
          </div>

          <form onSubmit={handleAddCustomTaste} className="flex gap-2">
            <input
              type="text"
              value={customTagInput}
              onChange={(e) => setCustomTagInput(e.target.value)}
              placeholder="Add any artist or vibe (e.g. Arijit Singh, Karan Aujla, Kishore Kumar)..."
              className="flex-1 rounded-full border border-white/15 bg-black/35 px-4 py-2 text-xs text-white placeholder-white/40 outline-none focus:border-white/45"
            />
            <button
              type="submit"
              className="font-mono-hud rounded-full bg-white px-5 py-2 text-[10px] font-semibold tracking-[0.18em] text-black transition hover:bg-white/90"
            >
              ADD
            </button>
          </form>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="no-scrollbar flex-1 overflow-y-auto pr-1">
        {section === 'wrapped' ? (
          <Suspense
            fallback={
              <div className="flex h-[56vh] items-center justify-center gap-2 text-white/45">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="font-mono-hud text-[10px] tracking-[0.22em]">
                  LOADING WRAPPED...
                </span>
              </div>
            }
          >
            <WrappedView
              stats={wrappedStats}
              recentSongs={recentSongs}
              likedSongs={likedSongs}
              playlists={playlists}
              tasteTags={tasteTags}
              offsetsMap={offsetsMap}
              lyricStyle={lyricStyle}
              palette={palette}
              onPlayTrack={onPlayTrack}
              onPlayPlaylist={onPlayPlaylist}
              onRestoreBackup={handleRestoreWithTastes}
              onResetStats={onResetWrapped}
            />
          </Suspense>
        ) : section === 'foryou' || section === 'explore' ? (
          isFeedLoading ? (
            <div className="flex h-[56vh] flex-col items-center justify-center gap-3 text-white/50">
              <Loader2 className="h-5 w-5 animate-spin" />
              <p className="font-mono-hud text-[10px] tracking-[0.26em]">
                {section === 'foryou'
                  ? 'BUILDING YOUR PERSONAL TASTE MIX...'
                  : `CURATING ${activeMood.toUpperCase()} SELECTION...`}
              </p>
            </div>
          ) : (
            <div className="space-y-12 pb-10">
              {featured && (
                <section className="grid grid-cols-1 items-center gap-8 border-b border-white/10 pb-10 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <div className="mb-4 flex flex-wrap items-center gap-3">
                      <span className="font-mono-hud border border-white/20 px-2.5 py-0.5 text-[9.5px] tracking-[0.22em] text-white/80">
                        {section === 'foryou'
                          ? getSessionLabel()
                          : `${activeMood.toUpperCase()} EDITION`}
                      </span>
                      <span className="font-mono-hud truncate text-[10px] tracking-[0.18em] text-emerald-300/80">
                        {featured.reason || 'FEATURED // 01'}
                      </span>
                    </div>

                    <h1 className="font-editorial text-5xl italic leading-[1.02] tracking-tight text-white sm:text-6xl xl:text-7xl">
                      {featured.title}
                    </h1>

                    <p className="font-mono-hud mt-4 text-xs uppercase tracking-[0.22em] text-white/60">
                      {featured.artist}
                      {featured.duration ? ` — ${featured.duration}` : ''}
                    </p>

                    <div className="mt-7 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => onPlayTrack(featured)}
                        className="font-mono-hud flex items-center gap-2.5 rounded-full bg-white px-6 py-3 text-[11px] font-semibold tracking-[0.18em] text-black shadow-[0_0_30px_rgba(255,255,255,0.28)] transition hover:scale-[1.03] active:scale-95"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        PLAY PICK
                      </button>

                      <button
                        onClick={() =>
                          onPlayPlaylist(
                            section === 'foryou' ? forYouTracks : exploreTracks
                          )
                        }
                        className="font-mono-hud flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.05] px-5 py-3 text-[11px] tracking-[0.16em] text-white/85 backdrop-blur-md transition hover:border-white/50 hover:bg-white/12"
                      >
                        <Disc3 className="h-3.5 w-3.5" />
                        PLAY MIX (
                        {(section === 'foryou' ? forYouTracks : exploreTracks)
                          .length}
                        )
                      </button>

                      <button
                        onClick={() => onAddToQueue(featured)}
                        title="Add to Queue"
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:border-white/45 hover:text-white"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-center lg:col-span-5 lg:justify-end">
                    <div
                      onClick={() => onPlayTrack(featured)}
                      className="group relative cursor-pointer"
                    >
                      <div className="relative h-64 w-64 overflow-hidden rounded-2xl bg-black/50 shadow-[0_30px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/15 sm:h-72 sm:w-72">
                        <img
                          src={featured.thumbnail}
                          alt={featured.title}
                          decoding="async"
                          onError={(e) => handleImgFallback(e, featured.id)}
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition duration-300 group-hover:opacity-100">
                          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-xl">
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {section === 'foryou' && becauseShelf?.tracks?.length > 0 && (
                <section>
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-mono-hud text-[10px] tracking-[0.22em] text-white/55">
                      BECAUSE YOU PLAYED //{' '}
                      <span className="text-white">
                        {becauseShelf.seedTitle.toUpperCase()}
                      </span>
                    </h2>
                  </div>
                  <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-1">
                    {becauseShelf.tracks.map((track) => (
                      <div
                        key={track.id}
                        onClick={() => onPlayTrack(track)}
                        className="group flex w-64 shrink-0 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 backdrop-blur-md transition hover:border-white/30 hover:bg-white/[0.08]"
                      >
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => handleImgFallback(e, track.id)}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-white">
                            {track.title}
                          </p>
                          <p className="font-mono-hud truncate text-[10px] text-white/45">
                            {track.artist}
                          </p>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-white/30 transition group-hover:text-white" />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {recentSongs.length > 0 && (
                <section>
                  <h2 className="font-mono-hud mb-4 text-[10px] tracking-[0.24em] text-white/45">
                    RECENTLY PLAYED // JUMP BACK IN
                  </h2>
                  <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-1">
                    {recentSongs.slice(0, 8).map((track, idx) => (
                      <div
                        key={track.id}
                        onClick={() => onPlayTrack(track)}
                        className="group flex w-56 shrink-0 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-2 transition hover:border-white/30 hover:bg-white/[0.08]"
                      >
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => handleImgFallback(e, track.id)}
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-white">
                            {track.title}
                          </p>
                          <p className="font-mono-hud truncate text-[10px] text-white/45">
                            {String(idx + 1).padStart(2, '0')} • {track.artist}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <div className="mb-5 flex items-baseline justify-between">
                  <h2 className="font-editorial text-3xl italic text-white">
                    {section === 'foryou'
                      ? 'Picked For Your Taste'
                      : `${
                          activeMood.charAt(0).toUpperCase() +
                          activeMood.slice(1)
                        } Index`}
                  </h2>
                  <span className="font-mono-hud text-[10px] tracking-[0.2em] text-white/40">
                    {gridTracks.length} TRACKS
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {gridTracks.map((track, idx) => {
                    const isCurrent = track.id === currentTrackId;
                    return (
                      <div
                        key={track.id}
                        onClick={() => onPlayTrack(track)}
                        className={`group relative cursor-pointer rounded-2xl border p-3 transition-all duration-300 hover:-translate-y-1 ${
                          isCurrent
                            ? 'border-white/50 bg-white/[0.1]'
                            : 'border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="font-mono-hud truncate text-[8.5px] tracking-[0.14em] text-white/40">
                            {track.reason
                              ? track.reason.replace(/^TASTE \/\/ /, '')
                              : String(idx + 2).padStart(2, '0')}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToQueue(track);
                            }}
                            title="Add to Queue"
                            className="shrink-0 text-white/35 transition hover:text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="relative aspect-square overflow-hidden rounded-xl bg-black/50">
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => handleImgFallback(e, track.id)}
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-lg">
                              <Play className="ml-0.5 h-4 w-4 fill-current" />
                            </span>
                          </div>
                        </div>

                        <p className="mt-3 truncate text-sm font-medium text-white">
                          {track.title}
                        </p>
                        <p className="font-mono-hud mt-0.5 truncate text-[10px] text-white/45">
                          {track.artist}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {gridTracks.length > 0 && (
                  <div className="mt-9 flex justify-center">
                    <button
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="font-mono-hud flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-2.5 text-[10.5px] tracking-[0.18em] text-white/80 backdrop-blur-md transition hover:border-white/45 hover:bg-white/[0.1] hover:text-white disabled:opacity-45"
                    >
                      {loadingMore ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          LOADING MORE...
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          LOAD MORE TRACKS
                        </>
                      )}
                    </button>
                  </div>
                )}
              </section>
            </div>
          )
        ) : (
          /* ARCHIVE / LIBRARY VIEW */
          <div className="grid grid-cols-1 gap-10 pb-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="font-editorial flex items-center gap-2.5 text-3xl italic text-white">
                  <Heart className="h-4 w-4 fill-pink-400 text-pink-400" />
                  Liked Archive
                </h3>
                {likedSongs.length > 0 && (
                  <button
                    onClick={() => onPlayPlaylist(likedSongs)}
                    className="font-mono-hud rounded-full bg-white px-4 py-1.5 text-[10px] font-semibold tracking-[0.18em] text-black transition hover:scale-105"
                  >
                    PLAY ALL
                  </button>
                )}
              </div>

              {likedSongs.length === 0 ? (
                <p className="font-mono-hud py-14 text-center text-[11px] tracking-[0.18em] text-white/40">
                  NO LIKED TRACKS YET — TAP THE HEART ON ANY SONG
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {likedSongs.map((track, idx) => (
                    <div
                      key={track.id}
                      onClick={() => onPlayTrack(track)}
                      className="group flex cursor-pointer items-center gap-3.5 rounded-xl px-2 py-2.5 transition hover:bg-white/[0.05]"
                    >
                      <span className="font-mono-hud w-5 text-[10px] text-white/35">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <img
                        src={track.thumbnail}
                        alt={track.title}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => handleImgFallback(e, track.id)}
                        className="h-10 w-10 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">
                          {track.title}
                        </p>
                        <p className="font-mono-hud truncate text-[10px] text-white/45">
                          {track.artist}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <h3 className="font-editorial text-3xl italic text-white">
                  Playlists
                </h3>

                <div className="inline-flex rounded-full border border-white/12 bg-white/[0.04] p-0.5">
                  <button
                    onClick={() => { setPlMode('import'); setImportStatus(null); }}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      plMode === 'import'
                        ? 'bg-white text-black'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    <Link2 className="h-3 w-3" /> Import Link
                  </button>
                  <button
                    onClick={() => { setPlMode('paste'); setImportStatus(null); }}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      plMode === 'paste'
                        ? 'bg-white text-black'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    <FileText className="h-3 w-3" /> Paste List
                  </button>
                  <button
                    onClick={() => { setPlMode('create'); setImportStatus(null); }}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      plMode === 'create'
                        ? 'bg-white text-black'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    + New
                  </button>
                </div>
              </div>

              <div className="mb-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                {plMode === 'import' && (
                  <form onSubmit={handleImportSubmit} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-hud text-[9.5px] tracking-[0.18em] text-white/50">
                        YT MUSIC • SPOTIFY • APPLE MUSIC (PUBLIC)
                      </span>
                      {detected && (
                        <span
                          className={`font-mono-hud rounded-full border px-2 py-0.5 text-[9px] font-semibold ${detected.color}`}
                        >
                          {detected.label}
                        </span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={importUrl}
                        onChange={(e) => setImportUrl(e.target.value)}
                        disabled={importing}
                        placeholder="Paste public playlist or album link..."
                        className="flex-1 rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-white/35 outline-none focus:border-white/40 disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={importing || !importUrl.trim()}
                        className="font-mono-hud flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-[10px] font-semibold tracking-[0.16em] text-black transition hover:bg-white/90 disabled:opacity-40"
                      >
                        {importing ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {importProgress || 'MATCHING'}
                          </>
                        ) : (
                          'IMPORT'
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {plMode === 'paste' && (
                  <form onSubmit={handleImportSubmit} className="space-y-2.5">
                    <p className="font-mono-hud text-[9.5px] tracking-[0.16em] text-white/50">
                      PRIVATE PLAYLIST BACKUP — ONE SONG PER LINE OR EXPORTIFY CSV
                    </p>
                    <input
                      type="text"
                      value={pasteName}
                      onChange={(e) => setPasteName(e.target.value)}
                      disabled={importing}
                      placeholder="Playlist name (e.g. Late Night Private Mix)"
                      className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2 text-xs text-white placeholder-white/35 outline-none focus:border-white/40"
                    />
                    <textarea
                      rows={4}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      disabled={importing}
                      placeholder={
                        'Pal - Arijit Singh\nSoftly - Karan Aujla\nBlinding Lights - The Weeknd\n(or paste Exportify CSV here)'
                      }
                      className="w-full resize-none rounded-xl border border-white/12 bg-black/35 p-3 text-xs text-white placeholder-white/30 outline-none focus:border-white/40"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={importing || !pasteText.trim()}
                        className="font-mono-hud flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[10px] font-semibold tracking-[0.16em] text-black transition hover:bg-white/90 disabled:opacity-40"
                      >
                        {importing ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {importProgress || 'MATCHING TRACKS...'}
                          </>
                        ) : (
                          'IMPORT SONGS'
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {plMode === 'create' && (
                  <form onSubmit={handleCreatePlaylist} className="flex gap-2">
                    <input
                      type="text"
                      value={newPlName}
                      onChange={(e) => setNewPlName(e.target.value)}
                      placeholder="New empty playlist name..."
                      className="flex-1 rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-white/35 outline-none focus:border-white/40"
                    />
                    <button
                      type="submit"
                      className="font-mono-hud rounded-xl bg-white px-4 py-2.5 text-[10px] font-semibold tracking-[0.16em] text-black transition hover:bg-white/90"
                    >
                      CREATE
                    </button>
                  </form>
                )}

                {importStatus && (
                  <div
                    className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs ${
                      importStatus.type === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {importStatus.type === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{importStatus.msg}</span>
                  </div>
                )}
              </div>

              {playlists.length === 0 ? (
                <p className="font-mono-hud py-8 text-center text-[11px] tracking-[0.16em] text-white/40">
                  IMPORT A LINK ABOVE OR CREATE A PLAYLIST
                </p>
              ) : (
                <div className="space-y-2.5">
                  {playlists.map((pl) => {
                    const isOpen = expandedPlId === pl.id;
                    return (
                      <div
                        key={pl.id}
                        className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]"
                      >
                        <div className="flex items-center justify-between gap-3 p-3.5">
                          <div
                            onClick={() =>
                              setExpandedPlId(isOpen ? null : pl.id)
                            }
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                          >
                            {pl.tracks[0]?.thumbnail ? (
                              <img
                                src={pl.tracks[0].thumbnail}
                                alt={pl.name}
                                loading="lazy"
                                decoding="async"
                                onError={(e) =>
                                  handleImgFallback(e, pl.tracks[0].id)
                                }
                                className="h-11 w-11 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/40">
                                <Disc3 className="h-5 w-5" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-white">
                                {pl.name}
                              </p>
                              <p className="font-mono-hud text-[10px] text-white/45">
                                {pl.tracks.length} TRACKS
                                {pl.source ? ` • ${pl.source.toUpperCase()}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {pl.tracks.length > 0 && (
                              <button
                                onClick={() => onPlayPlaylist(pl.tracks)}
                                className="font-mono-hud rounded-full bg-white px-3.5 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-black transition hover:scale-105"
                              >
                                PLAY
                              </button>
                            )}
                            <button
                              onClick={() =>
                                setExpandedPlId(isOpen ? null : pl.id)
                              }
                              className="rounded-full p-1.5 text-white/45 transition hover:bg-white/10 hover:text-white"
                            >
                              {isOpen ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              onClick={() => onDeletePlaylist(pl.id)}
                              className="rounded-full p-1.5 text-white/35 transition hover:bg-white/10 hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isOpen && pl.tracks.length > 0 && (
                          <div className="no-scrollbar max-h-64 divide-y divide-white/[0.05] overflow-y-auto border-t border-white/10 bg-black/25 px-2 py-1.5">
                            {pl.tracks.map((t, idx) => (
                              <div
                                key={`${t.id}-${idx}`}
                                onClick={() => onPlayPlaylist(pl.tracks, t)}
                                className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 transition hover:bg-white/[0.08]"
                              >
                                <span className="font-mono-hud w-5 text-[9.5px] text-white/35">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <img
                                  src={t.thumbnail}
                                  alt={t.title}
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => handleImgFallback(e, t.id)}
                                  className="h-8 w-8 shrink-0 rounded object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-medium text-white/90">
                                    {t.title}
                                  </p>
                                  <p className="truncate text-[10px] text-white/45">
                                    {t.artist}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default DiscoverView;
