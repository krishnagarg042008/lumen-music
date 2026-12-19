import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AlertCircle } from 'lucide-react';
import LiquidBackground from './components/LiquidBackground';
import SpotlightSearch from './components/SpotlightSearch';
import AlbumStage from './components/AlbumStage';
import SyncedLyrics from './components/SyncedLyrics';
import DiscoverView from './components/DiscoverView';
import GlassDock from './components/GlassDock';
import MiniPlayerPiP from './components/MiniPlayerPiP';
import { extractPalette, DEFAULT_PALETTE } from './utils/colorExtractor';
import { fetchSyncedLyrics } from './utils/lyrics';
import { ambienceEngine } from './utils/ambience';
import { normalizeTrack } from './utils/thumb';
import {
  DEFAULT_WRAPPED_STATS,
  loadWrappedStats,
  cleanPrimaryArtist,
} from './utils/wrapped';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const SILENT_AUDIO_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const EMPTY_LYRICS = {
  synced: [],
  plain: [],
  status: 'empty',
  source: 'None',
};

const PIP_STYLES = `
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #07060a; color: #fff; user-select: none; }
  .pip-root { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; padding: 14px 16px 12px; position: relative; }
  .pip-top { display: flex; align-items: center; gap: 11px; }
  .pip-cover { width: 42px; height: 42px; border-radius: 9px; object-fit: cover; flex-shrink: 0; box-shadow: 0 6px 20px rgba(0,0,0,0.6); }
  .pip-meta { flex: 1; min-width: 0; }
  .pip-title { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #fff; }
  .pip-artist { font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: rgba(255,255,255,0.52); margin-top: 2px; }
  .pip-controls { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .pip-btn { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); color: rgba(255,255,255,0.85); width: 28px; height: 28px; border-radius: 999px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform 0.15s ease, background 0.15s ease; }
  .pip-btn:hover { background: rgba(255,255,255,0.18); color: #fff; transform: scale(1.06); }
  .pip-play { background: #fff; color: #050508; width: 32px; height: 32px; border: none; }
  .pip-play:hover { background: #fff; color: #050508; }
  .pip-lyrics { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 8px 2px 4px; overflow: hidden; }
  .pip-line-active { font-family: 'Instrument Serif', Georgia, serif; font-style: italic; font-size: 22px; line-height: 1.22; color: #fff; text-shadow: 0 0 22px rgba(255,255,255,0.28); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .pip-line-next { font-size: 11.5px; color: rgba(255,255,255,0.38); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 5px; }
  .pip-bar-bg { width: 100%; height: 2px; background: rgba(255,255,255,0.14); border-radius: 99px; overflow: hidden; }
  .pip-bar-fill { height: 100%; background: #fff; transition: width 0.2s linear; }
`;

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function readStringStorage(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function sanitizeTrackList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string')
    .map(normalizeTrack);
}

function sanitizePlaylists(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    .map((p) => ({ ...p, tracks: sanitizeTrackList(p.tracks) }));
}

function loadNormalizedWrappedStats() {
  const stats = loadWrappedStats();
  const nextTracks = {};
  for (const [id, tr] of Object.entries(stats.tracks || {})) {
    if (tr && typeof tr === 'object') nextTracks[id] = normalizeTrack(tr);
  }
  return { ...stats, tracks: nextTracks };
}

export default function App() {
  const [activeView, setActiveView] = useState('discover');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [videoMode, setVideoMode] = useState(false);

  const [queue, setQueue] = useState(() => sanitizeTrackList(readStorage('lumen_queue', [])));
  const [isShuffle, setIsShuffle] = useState(false);
  const unshuffledQueueRef = useRef([]);

  const [currentTrack, setCurrentTrack] = useState(() => {
    const saved = readStorage('lumen_current_track', null);
    return saved && typeof saved.id === 'string' ? normalizeTrack(saved) : null;
  });
  const [featuredPreview, setFeaturedPreview] = useState(null);
  const [palette, setPalette] = useState(DEFAULT_PALETTE);
  const [mood, setMood] = useState(() => readStringStorage('lumen_mood', 'auto'));
  const [lyricStyle, setLyricStyle] = useState(() =>
    readStringStorage('lumen_lyric_style', 'editorial')
  );

  const [likedSongs, setLikedSongs] = useState(() => sanitizeTrackList(readStorage('lumen_liked', [])));
  const [recentSongs, setRecentSongs] = useState(() => sanitizeTrackList(readStorage('lumen_recent', [])));
  const [playlists, setPlaylists] = useState(() => sanitizePlaylists(readStorage('lumen_playlists', [])));
  const [offsetsMap, setOffsetsMap] = useState(() => readStorage('lumen_offsets', {}));
  const [wrappedStats, setWrappedStats] = useState(loadNormalizedWrappedStats);

  const [ytApiReady, setYtApiReady] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.YT && window.YT.Player)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => {
    const t = Number(readStorage('lumen_last_time', 0));
    return Number.isFinite(t) && t > 0 ? t : 0;
  });
  const [seekTick, setSeekTick] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => {
    const v = Number(readStorage('lumen_volume', 85));
    return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 85;
  });
  const [isMuted, setIsMuted] = useState(() => Boolean(readStorage('lumen_muted', false)));
  const [isLoop, setIsLoop] = useState(() => Boolean(readStorage('lumen_loop', false)));
  const [autoplayRadio, setAutoplayRadio] = useState(() =>
    Boolean(readStorage('lumen_autoplay_radio', true))
  );
  const [radioLoading, setRadioLoading] = useState(false);

  const [rainLevel, setRainLevel] = useState(0);
  const [vinylLevel, setVinylLevel] = useState(0);

  const [pipWindow, setPipWindow] = useState(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const pipSupported =
    typeof window !== 'undefined' && 'documentPictureInPicture' in window;

  const [lyricsState, setLyricsState] = useState({ trackId: null, data: EMPTY_LYRICS });
  const [pipLyricsData, setPipLyricsData] = useState(EMPTY_LYRICS);
  const [embedErrorState, setEmbedErrorState] = useState({
    trackId: null,
    msg: null,
    autoSkipIn: 0,
  });
  const [externalSearch, setExternalSearch] = useState('');

  const playerRef = useRef(null);
  const playerReadyRef = useRef(false);
  const silentAudioRef = useRef(null);
  const radioAbortRef = useRef(null);
  const autoSkipTimerRef = useRef(null);
  const hasUserInteractedRef = useRef(false);
  const restoredStartTimeRef = useRef(
    Number(readStorage('lumen_last_time', 0)) || 0
  );

  // Accurate listening session accumulator (flushes on pause/end/switch/unload)
  const countedSessionTrackRef = useRef(null);
  const playSegmentStartRef = useRef(null);
  const activeTimeRef = useRef(0);

  const clockRef = useRef({ baseTime: 0, capturedAt: 0, playing: false });
  const videoSlotRef = useRef(null);
  const [videoBox, setVideoBox] = useState(null);

  const isLoopRef = useRef(isLoop);
  const isShuffleRef = useRef(isShuffle);
  const queueRef = useRef(queue);
  const currentTrackRef = useRef(currentTrack);
  const autoplayRef = useRef(autoplayRadio);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);

  useEffect(() => { isLoopRef.current = isLoop; }, [isLoop]);
  useEffect(() => { isShuffleRef.current = isShuffle; }, [isShuffle]);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { autoplayRef.current = autoplayRadio; }, [autoplayRadio]);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { activeTimeRef.current = currentTime; }, [currentTime]);

  useEffect(() => { try { localStorage.setItem('lumen_liked', JSON.stringify(likedSongs)); } catch {} }, [likedSongs]);
  useEffect(() => { try { localStorage.setItem('lumen_recent', JSON.stringify(recentSongs)); } catch {} }, [recentSongs]);
  useEffect(() => { try { localStorage.setItem('lumen_playlists', JSON.stringify(playlists)); } catch {} }, [playlists]);
  useEffect(() => { try { localStorage.setItem('lumen_offsets', JSON.stringify(offsetsMap)); } catch {} }, [offsetsMap]);
  useEffect(() => { try { localStorage.setItem('lumen_wrapped_stats', JSON.stringify(wrappedStats)); } catch {} }, [wrappedStats]);
  useEffect(() => { try { localStorage.setItem('lumen_queue', JSON.stringify(queue.slice(0, 100))); } catch {} }, [queue]);
  useEffect(() => {
    try {
      if (currentTrack) localStorage.setItem('lumen_current_track', JSON.stringify(currentTrack));
      else localStorage.removeItem('lumen_current_track');
    } catch {}
  }, [currentTrack]);
  useEffect(() => { try { localStorage.setItem('lumen_volume', JSON.stringify(volume)); } catch {} }, [volume]);
  useEffect(() => { try { localStorage.setItem('lumen_muted', JSON.stringify(isMuted)); } catch {} }, [isMuted]);
  useEffect(() => { try { localStorage.setItem('lumen_loop', JSON.stringify(isLoop)); } catch {} }, [isLoop]);
  useEffect(() => { try { localStorage.setItem('lumen_autoplay_radio', JSON.stringify(autoplayRadio)); } catch {} }, [autoplayRadio]);
  useEffect(() => { try { localStorage.setItem('lumen_mood', mood); } catch {} }, [mood]);
  useEffect(() => { try { localStorage.setItem('lumen_lyric_style', lyricStyle); } catch {} }, [lyricStyle]);

  const lyricsData =
    currentTrack && lyricsState.trackId === currentTrack.id
      ? lyricsState.data
      : EMPTY_LYRICS;
  const lyricsLoading = Boolean(currentTrack && lyricsState.trackId !== currentTrack.id);
  const embedError =
    currentTrack && embedErrorState.trackId === currentTrack.id
      ? embedErrorState.msg
      : null;
  const autoSkipIn =
    currentTrack && embedErrorState.trackId === currentTrack.id
      ? embedErrorState.autoSkipIn
      : 0;

  const flushListeningSegment = useCallback(() => {
    const startMs = playSegmentStartRef.current;
    const tr = currentTrackRef.current;
    if (!startMs || !tr?.id) return;

    const elapsedSec = Math.min(60, Math.round((performance.now() - startMs) / 1000));
    playSegmentStartRef.current = performance.now();
    if (elapsedSec < 1) return;

    const hr = new Date().getHours();
    const primaryArtist = cleanPrimaryArtist(tr.artist);
    const isNewPlay = countedSessionTrackRef.current !== tr.id;
    if (isNewPlay) countedSessionTrackRef.current = tr.id;

    setWrappedStats((prev) => {
      const nextHours = [...prev.hours];
      nextHours[hr] = (nextHours[hr] || 0) + elapsedSec;

      const existingTrack = prev.tracks[tr.id] || {
        id: tr.id,
        title: tr.title,
        artist: tr.artist,
        thumbnail: tr.thumbnail,
        plays: 0,
        seconds: 0,
      };

      const nextTracks = {
        ...prev.tracks,
        [tr.id]: {
          ...existingTrack,
          title: tr.title,
          artist: tr.artist,
          thumbnail: tr.thumbnail,
          plays: existingTrack.plays + (isNewPlay ? 1 : 0),
          seconds: existingTrack.seconds + elapsedSec,
        },
      };

      const nextArtists = { ...prev.artists };
      if (primaryArtist && primaryArtist !== 'Unknown Artist') {
        const exArt = nextArtists[primaryArtist] || {
          name: primaryArtist,
          plays: 0,
          seconds: 0,
        };
        nextArtists[primaryArtist] = {
          ...exArt,
          plays: exArt.plays + (isNewPlay ? 1 : 0),
          seconds: exArt.seconds + elapsedSec,
        };
      }

      return {
        ...prev,
        totalSeconds: prev.totalSeconds + elapsedSec,
        totalPlays: prev.totalPlays + (isNewPlay ? 1 : 0),
        tracks: nextTracks,
        artists: nextArtists,
        hours: nextHours,
      };
    });
  }, []);

  // Track-accurate listening telemetry: checkpoint every 15s + flush on pause/switch/unload
  useEffect(() => {
    if (!isPlaying || !currentTrack) {
      flushListeningSegment();
      playSegmentStartRef.current = null;
      return;
    }

    playSegmentStartRef.current = performance.now();
    const timer = setInterval(() => {
      flushListeningSegment();
    }, 15000);

    const onVisibilityOrUnload = () => {
      flushListeningSegment();
      try {
        localStorage.setItem('lumen_last_time', JSON.stringify(activeTimeRef.current));
      } catch {}
    };
    window.addEventListener('beforeunload', onVisibilityOrUnload);
    document.addEventListener('visibilitychange', onVisibilityOrUnload);

    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', onVisibilityOrUnload);
      document.removeEventListener('visibilitychange', onVisibilityOrUnload);
      flushListeningSegment();
      playSegmentStartRef.current = null;
    };
  }, [isPlaying, currentTrack, flushListeningSegment]);

  useEffect(() => {
    countedSessionTrackRef.current = null;
  }, [currentTrack?.id]);

  const handleRestoreBackup = useCallback((data) => {
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.lumen_liked)) setLikedSongs(sanitizeTrackList(data.lumen_liked));
    if (Array.isArray(data.lumen_recent)) setRecentSongs(sanitizeTrackList(data.lumen_recent));
    if (Array.isArray(data.lumen_playlists)) setPlaylists(sanitizePlaylists(data.lumen_playlists));
    if (data.lumen_offsets && typeof data.lumen_offsets === 'object' && !Array.isArray(data.lumen_offsets)) {
      setOffsetsMap(data.lumen_offsets);
    }
    if (data.lumen_wrapped_stats && typeof data.lumen_wrapped_stats === 'object') {
      const ws = data.lumen_wrapped_stats;
      const nextTracks = {};
      if (ws.tracks && typeof ws.tracks === 'object') {
        for (const [id, tr] of Object.entries(ws.tracks)) {
          if (tr && typeof tr === 'object') nextTracks[id] = normalizeTrack(tr);
        }
      }
      setWrappedStats({
        ...DEFAULT_WRAPPED_STATS,
        ...ws,
        tracks: nextTracks,
        artists: ws.artists && typeof ws.artists === 'object' ? ws.artists : {},
        hours:
          Array.isArray(ws.hours) && ws.hours.length === 24
            ? ws.hours
            : Array(24).fill(0),
      });
    }
    if (typeof data.lumen_lyric_style === 'string' && data.lumen_lyric_style) {
      setLyricStyle(data.lumen_lyric_style);
    }
  }, []);

  const handleResetWrapped = useCallback(() => {
    setWrappedStats({
      ...DEFAULT_WRAPPED_STATS,
      hours: Array(24).fill(0),
      firstTrackedAt: Date.now(),
    });
  }, []);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const onInstalled = () => setDeferredInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function handleInstallPWA() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
  }

  async function handleTogglePiP() {
    if (!pipSupported) return;
    if (pipWindow) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }
    try {
      const win = await window.documentPictureInPicture.requestWindow({
        width: 390,
        height: 175,
      });

      const fontLink = win.document.createElement('link');
      fontLink.rel = 'stylesheet';
      fontLink.href =
        'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&display=swap';
      win.document.head.appendChild(fontLink);

      const style = win.document.createElement('style');
      style.textContent = PIP_STYLES;
      win.document.head.appendChild(style);
      win.document.title = 'Lumen Mini';

      win.addEventListener('pagehide', () => setPipWindow(null));
      setPipWindow(win);
    } catch (err) {
      console.warn('PiP failed:', err);
    }
  }

  const visualTrack = currentTrack || featuredPreview;
  useEffect(() => {
    if (!visualTrack?.thumbnail) return;
    let cancelled = false;
    extractPalette(visualTrack.thumbnail).then((colors) => {
      if (!cancelled) setPalette(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [visualTrack?.thumbnail]);

  useEffect(() => {
    if (window.YT && window.YT.Player) return;
    const existing = document.getElementById('yt-iframe-api');
    if (!existing) {
      const tag = document.createElement('script');
      tag.id = 'yt-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
    }
    window.onYouTubeIframeAPIReady = () => setYtApiReady(true);
  }, []);

  const showVideoSlot = Boolean(videoMode && activeView === 'player' && !cinemaMode && currentTrack);

  useEffect(() => {
    if (!showVideoSlot) return;

    const measure = () => {
      const el = videoSlotRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setVideoBox({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (videoSlotRef.current) ro.observe(videoSlotRef.current);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [showVideoSlot]);

  const activeVideoBox = showVideoSlot ? videoBox : null;

  const cancelAutoSkip = useCallback(() => {
    if (autoSkipTimerRef.current) {
      clearInterval(autoSkipTimerRef.current);
      autoSkipTimerRef.current = null;
    }
    setEmbedErrorState((prev) =>
      prev.autoSkipIn > 0 ? { ...prev, autoSkipIn: 0 } : prev
    );
  }, []);

  const loadRadioTracks = useCallback(async (seedTrack) => {
    if (!seedTrack?.id) return;
    radioAbortRef.current?.abort();
    const controller = new AbortController();
    radioAbortRef.current = controller;
    setRadioLoading(true);
    try {
      const params = new URLSearchParams({
        videoId: seedTrack.id,
        title: seedTrack.title || '',
        artist: seedTrack.artist || '',
      });
      const res = await fetch(`${API_BASE}/api/radio?${params.toString()}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (data.tracks?.length) {
        const freshList = data.tracks.map(normalizeTrack);
        setQueue((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          const fresh = freshList.filter((t) => !existing.has(t.id));
          return [...prev, ...fresh.slice(0, 10)];
        });
      }
    } catch {}
    finally {
      if (radioAbortRef.current === controller) {
        setRadioLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      radioAbortRef.current?.abort();
      if (autoSkipTimerRef.current) clearInterval(autoSkipTimerRef.current);
      if (playerRef.current?.destroy) {
        try { playerRef.current.destroy(); } catch {}
        playerRef.current = null;
        playerReadyRef.current = false;
      }
    };
  }, []);

  const handleNext = useCallback(() => {
    cancelAutoSkip();
    hasUserInteractedRef.current = true;
    const q = queueRef.current;
    if (!q.length || !currentTrackRef.current) return;
    const idx = q.findIndex((t) => t.id === currentTrackRef.current.id);
    if (idx + 1 < q.length) setCurrentTrack(q[idx + 1]);
    else setCurrentTrack(q[0]);
  }, [cancelAutoSkip]);

  const handlePrev = useCallback(() => {
    cancelAutoSkip();
    hasUserInteractedRef.current = true;
    if (!currentTrackRef.current) return;
    if (playerRef.current && playerRef.current.getCurrentTime?.() > 4) {
      playerRef.current.seekTo(0, true);
      clockRef.current = { baseTime: 0, capturedAt: performance.now(), playing: isPlaying };
      setCurrentTime(0);
      setSeekTick((n) => n + 1);
      return;
    }
    const q = queueRef.current;
    if (!q.length) return;
    const idx = q.findIndex((t) => t.id === currentTrackRef.current.id);
    const prevTrack = q[(idx - 1 + q.length) % q.length];
    if (prevTrack) setCurrentTrack(prevTrack);
  }, [isPlaying, cancelAutoSkip]);

  const togglePlay = useCallback(() => {
    cancelAutoSkip();
    hasUserInteractedRef.current = true;
    if (!playerReadyRef.current || !playerRef.current) return;
    if (isPlaying) playerRef.current.pauseVideo();
    else playerRef.current.playVideo();
  }, [isPlaying, cancelAutoSkip]);

  const handleSeek = useCallback(
    (seconds) => {
      if (!playerReadyRef.current || !playerRef.current) return;
      const clamped = Math.max(0, seconds);
      playerRef.current.seekTo(clamped, true);
      clockRef.current = {
        baseTime: clamped,
        capturedAt: performance.now(),
        playing: isPlaying,
      };
      setCurrentTime(clamped);
      setSeekTick((n) => n + 1);
      try { localStorage.setItem('lumen_last_time', JSON.stringify(clamped)); } catch {}
    },
    [isPlaying]
  );

  // OS Media Keys + Control Center
  useEffect(() => {
    if (!silentAudioRef.current) return;
    if (isPlaying) silentAudioRef.current.play().catch(() => {});
    else silentAudioRef.current.pause();
  }, [isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || 'Lumen',
        album: 'Lumen Music',
        artwork: [{ src: currentTrack.thumbnail, sizes: '544x544', type: 'image/jpeg' }],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {}
  }, [currentTrack, isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const handlers = [
      ['play', () => playerRef.current?.playVideo?.()],
      ['pause', () => playerRef.current?.pauseVideo?.()],
      ['previoustrack', () => handlePrev()],
      ['nexttrack', () => handleNext()],
      ['seekbackward', (d) => handleSeek((playerRef.current?.getCurrentTime?.() || 0) - (d.seekOffset || 10))],
      ['seekforward', (d) => handleSeek((playerRef.current?.getCurrentTime?.() || 0) + (d.seekOffset || 10))],
      ['seekto', (d) => typeof d.seekTime === 'number' && handleSeek(d.seekTime)],
    ];
    for (const [action, fn] of handlers) {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch {}
    }
    return () => {
      for (const [action] of handlers) {
        try { navigator.mediaSession.setActionHandler(action, null); } catch {}
      }
    };
  }, [handleNext, handlePrev, handleSeek]);

  useEffect(() => {
    if (!('mediaSession' in navigator) || !duration || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(currentTime, duration),
      });
    } catch {}
  }, [currentTime, duration]);

  // YouTube Player Lifecycle + Lyrics fetch
  useEffect(() => {
    if (!currentTrack || !ytApiReady) return;

    let cancelled = false;
    const controller = new AbortController();
    const shouldAutoPlay = hasUserInteractedRef.current;
    const startAt = shouldAutoPlay ? 0 : Math.max(0, restoredStartTimeRef.current || 0);
    restoredStartTimeRef.current = 0;

    clockRef.current = { baseTime: startAt, capturedAt: performance.now(), playing: false };
    if (autoSkipTimerRef.current) {
      clearInterval(autoSkipTimerRef.current);
      autoSkipTimerRef.current = null;
    }

    fetchSyncedLyrics({
      title: currentTrack.title,
      artist: currentTrack.artist,
      duration: currentTrack.durationSeconds || 0,
      videoId: currentTrack.id,
      signal: controller.signal,
    }).then((data) => {
      if (!cancelled) {
        setLyricsState({ trackId: currentTrack.id, data });
        setPipLyricsData(data);
      }
    });

    if (shouldAutoPlay) {
      setRecentSongs((prev) =>
        [currentTrack, ...prev.filter((t) => t.id !== currentTrack.id)].slice(0, 20)
      );
    }

    const startAutoSkipCountdown = (msg) => {
      const canSkip = hasUserInteractedRef.current && queueRef.current.length > 1;
      if (!canSkip) {
        setEmbedErrorState({ trackId: currentTrack.id, msg, autoSkipIn: 0 });
        return;
      }
      let remaining = 3;
      setEmbedErrorState({ trackId: currentTrack.id, msg, autoSkipIn: remaining });
      if (autoSkipTimerRef.current) clearInterval(autoSkipTimerRef.current);
      autoSkipTimerRef.current = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(autoSkipTimerRef.current);
          autoSkipTimerRef.current = null;
          handleNext();
        } else {
          setEmbedErrorState({ trackId: currentTrack.id, msg, autoSkipIn: remaining });
        }
      }, 1000);
    };

    if (!playerRef.current) {
      playerRef.current = new window.YT.Player('yt-hidden-player', {
        height: '100%',
        width: '100%',
        videoId: currentTrack.id,
        playerVars: {
          autoplay: shouldAutoPlay ? 1 : 0,
          start: Math.floor(startAt),
          controls: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
        },
        events: {
          onReady: (e) => {
            playerReadyRef.current = true;
            e.target.setVolume(volumeRef.current);
            if (isMutedRef.current) e.target.mute();
            else e.target.unMute();
            setDuration(e.target.getDuration?.() || currentTrack.durationSeconds || 0);
            if (shouldAutoPlay) e.target.playVideo();
          },
          onStateChange: (e) => {
            const YTState = window.YT.PlayerState;
            const nowTime = e.target.getCurrentTime?.() || 0;
            if (e.data === YTState.BUFFERING) {
              setIsBuffering(true);
            } else if (e.data === YTState.PLAYING) {
              cancelAutoSkip();
              setIsBuffering(false);
              setIsPlaying(true);
              setEmbedErrorState({ trackId: null, msg: null, autoSkipIn: 0 });
              setDuration(e.target.getDuration?.() || 0);
              clockRef.current = { baseTime: nowTime, capturedAt: performance.now(), playing: true };
            } else if (e.data === YTState.PAUSED) {
              setIsBuffering(false);
              setIsPlaying(false);
              clockRef.current = { baseTime: nowTime, capturedAt: performance.now(), playing: false };
              try { localStorage.setItem('lumen_last_time', JSON.stringify(nowTime)); } catch {}
            } else if (e.data === YTState.ENDED) {
              setIsBuffering(false);
              clockRef.current.playing = false;
              if (isLoopRef.current) {
                e.target.seekTo(0, true);
                e.target.playVideo();
              } else {
                handleNext();
              }
            }
          },
          onError: (e) => {
            setIsBuffering(false);
            setIsPlaying(false);
            clockRef.current.playing = false;
            const msg =
              e.data === 101 || e.data === 150
                ? 'Uploader blocked external playback for this video.'
                : 'Could not play this track.';
            startAutoSkipCountdown(msg);
          },
        },
      });
    } else if (playerReadyRef.current) {
      if (shouldAutoPlay) {
        playerRef.current.loadVideoById(currentTrack.id, 0);
      } else {
        playerRef.current.cueVideoById(currentTrack.id, startAt);
      }
      if (isMutedRef.current) playerRef.current.mute();
      else {
        playerRef.current.unMute();
        playerRef.current.setVolume(volumeRef.current);
      }
    }

    if (autoplayRef.current && shouldAutoPlay) {
      const q = queueRef.current;
      const idx = q.findIndex((t) => t.id === currentTrack.id);
      if (q.length - idx <= 2) loadRadioTracks(currentTrack);
    }

    return () => {
      cancelled = true;
      controller.abort();
      if (autoSkipTimerRef.current) {
        clearInterval(autoSkipTimerRef.current);
        autoSkipTimerRef.current = null;
      }
    };
  }, [currentTrack, ytApiReady, handleNext, loadRadioTracks, cancelAutoSkip]);

  // 500ms clock anchor + periodic position save
  useEffect(() => {
    let ticks = 0;
    const interval = setInterval(() => {
      if (playerReadyRef.current && playerRef.current && isPlaying) {
        const t = playerRef.current.getCurrentTime?.() || 0;
        const d = playerRef.current.getDuration?.() || 0;
        clockRef.current = { baseTime: t, capturedAt: performance.now(), playing: true };
        if (!document.hidden) setCurrentTime(t);
        if (d > 0) setDuration(d);
        ticks += 1;
        if (ticks % 10 === 0) {
          try { localStorage.setItem('lumen_last_time', JSON.stringify(t)); } catch {}
        }
      }
    }, 500);
    return () => clearInterval(interval);
  }, [isPlaying]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space' && currentTrack) {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Escape' && cinemaMode) {
        setCinemaMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, cinemaMode, currentTrack]);

  function handleVolumeChange(val) {
    setVolume(val);
    setIsMuted(val === 0);
    if (playerReadyRef.current && playerRef.current) {
      playerRef.current.unMute();
      playerRef.current.setVolume(val);
    }
  }

  function handleToggleMute() {
    if (!playerReadyRef.current || !playerRef.current) return;
    if (isMuted) {
      playerRef.current.unMute();
      playerRef.current.setVolume(volume || 70);
      setIsMuted(false);
    } else {
      playerRef.current.mute();
      setIsMuted(true);
    }
  }

  const handleSelectTrack = useCallback((rawTrack, switchToPlayer = true) => {
    const track = normalizeTrack(rawTrack);
    hasUserInteractedRef.current = true;
    cancelAutoSkip();
    setCurrentTime(0);
    setSeekTick((n) => n + 1);
    setQueue((prev) =>
      prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
    );
    setCurrentTrack(track);
    if (switchToPlayer) setActiveView('player');
  }, [cancelAutoSkip]);

  const handlePlayFromDiscover = useCallback(
    (t) => handleSelectTrack(t, true),
    [handleSelectTrack]
  );

  const handleAddToQueue = useCallback((rawTrack) => {
    const track = normalizeTrack(rawTrack);
    setQueue((prev) =>
      prev.some((t) => t.id === track.id) ? prev : [...prev, track]
    );
    setCurrentTrack((cur) => cur || track);
  }, []);

  const handleRemoveFromQueue = useCallback((id) => {
    setQueue((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleReorderQueue = useCallback((fromIdx, toIdx) => {
    setQueue((prev) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }, []);

  // StrictMode-safe shuffle toggle (no side-effects inside state updater)
  const handleToggleShuffle = useCallback(() => {
    const prevShuffle = isShuffleRef.current;
    const curQ = queueRef.current;
    const cur = currentTrackRef.current;

    if (!prevShuffle) {
      unshuffledQueueRef.current = [...curQ];
      const others = curQ.filter((t) => t.id !== cur?.id);
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      setQueue(cur ? [cur, ...others] : others);
      setIsShuffle(true);
    } else {
      if (unshuffledQueueRef.current.length) {
        const existingIds = new Set(curQ.map((t) => t.id));
        const restored = unshuffledQueueRef.current.filter((t) => existingIds.has(t.id));
        const extras = curQ.filter((t) => !restored.some((r) => r.id === t.id));
        setQueue([...restored, ...extras]);
      }
      unshuffledQueueRef.current = [];
      setIsShuffle(false);
    }
  }, []);

  const handleToggleLike = useCallback(() => {
    const tr = currentTrackRef.current;
    if (!tr) return;
    setLikedSongs((prev) =>
      prev.some((t) => t.id === tr.id)
        ? prev.filter((t) => t.id !== tr.id)
        : [normalizeTrack(tr), ...prev]
    );
  }, []);

  const handleCreatePlaylist = useCallback((name) => {
    setPlaylists((prev) => [{ id: String(Date.now()), name, tracks: [] }, ...prev]);
  }, []);

  const handleImportPlaylist = useCallback((name, tracks, source) => {
    const newPl = {
      id: String(Date.now()),
      name,
      source: source || 'Imported',
      tracks: sanitizeTrackList(tracks),
    };
    setPlaylists((prev) => [newPl, ...prev]);
    return newPl;
  }, []);

  const handleDeletePlaylist = useCallback((id) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleAddToPlaylist = useCallback((plId, rawTrack) => {
    const track = normalizeTrack(rawTrack);
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === plId && !p.tracks.some((t) => t.id === track.id)
          ? { ...p, tracks: [...p.tracks, track] }
          : p
      )
    );
  }, []);

  const handlePlayPlaylist = useCallback((rawTracks, startTrack = null) => {
    const tracks = sanitizeTrackList(rawTracks);
    if (!tracks.length) return;
    hasUserInteractedRef.current = true;
    cancelAutoSkip();
    unshuffledQueueRef.current = [];
    setIsShuffle(false);
    setCurrentTime(0);
    setSeekTick((n) => n + 1);
    setQueue(tracks);
    setCurrentTrack(startTrack ? normalizeTrack(startTrack) : tracks[0]);
    setActiveView('player');
  }, [cancelAutoSkip]);

  // Listening Tarot / Mood Deck applier
  const handleApplyMoodDeck = useCallback(
    ({ card, tracks }) => {
      if (card?.mood) setMood(card.mood);
      if (card?.lyricStyle) setLyricStyle(card.lyricStyle);
      if (tracks?.length) {
        handlePlayPlaylist(tracks);
      }
    },
    [handlePlayPlaylist]
  );

  const currentOffset = currentTrack ? offsetsMap[currentTrack.id] || 0 : 0;

  const handleAdjustOffset = useCallback((delta) => {
    const tr = currentTrackRef.current;
    if (!tr) return;
    setOffsetsMap((prev) => ({
      ...prev,
      [tr.id]: Number(((prev[tr.id] || 0) + delta).toFixed(2)),
    }));
  }, []);

  const handleResetOffset = useCallback(() => {
    const tr = currentTrackRef.current;
    if (!tr) return;
    setOffsetsMap((prev) => {
      const next = { ...prev };
      delete next[tr.id];
      return next;
    });
  }, []);

  const handleToggleAutoplay = useCallback(() => setAutoplayRadio((r) => !r), []);
  const handleEnterCinema = useCallback(() => setCinemaMode(true), []);
  const handleExitCinema = useCallback(() => setCinemaMode(false), []);
  const handleToggleVideo = useCallback(() => setVideoMode((v) => !v), []);
  const handleClearExternalSearch = useCallback(() => setExternalSearch(''), []);

  const isLiked = currentTrack
    ? likedSongs.some((t) => t.id === currentTrack.id)
    : false;

  return (
    <div className="relative flex h-dvh w-screen flex-col justify-between overflow-hidden">
      <audio ref={silentAudioRef} src={SILENT_AUDIO_URI} loop className="hidden" />

      <MiniPlayerPiP
        pipWindow={pipWindow}
        track={currentTrack}
        palette={palette}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        onNext={handleNext}
        onPrev={handlePrev}
        clockRef={clockRef}
        duration={duration}
        lyricsData={pipLyricsData}
        syncOffset={currentOffset}
      />

      <div
        id="yt-player-wrapper"
        style={
          activeVideoBox
            ? {
                position: 'fixed',
                top: activeVideoBox.top,
                left: activeVideoBox.left,
                width: activeVideoBox.width,
                height: activeVideoBox.height,
                borderRadius: '16px',
                overflow: 'hidden',
                zIndex: 25,
                opacity: 1,
                pointerEvents: 'auto',
              }
            : {
                position: 'fixed',
                bottom: 0,
                right: 0,
                width: 2,
                height: 2,
                opacity: 0,
                pointerEvents: 'none',
                zIndex: -1,
              }
        }
      >
        <div id="yt-hidden-player" />
      </div>

      <LiquidBackground
        palette={palette}
        mood={mood}
        isPlaying={isPlaying}
      />

      {!cinemaMode && (
        <header className="relative z-50 pt-4 sm:pt-5">
          <SpotlightSearch
            onSelectTrack={handlePlayFromDiscover}
            onAddToQueue={handleAddToQueue}
            externalQuery={externalSearch}
            onExternalQueryHandled={handleClearExternalSearch}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
          />
        </header>
      )}

      {embedError && currentTrack && (
        <div className="dynamic-island fixed top-20 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border-amber-400/35 px-4 py-2 text-xs text-amber-100 sm:rounded-full sm:gap-3">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>
            {embedError}
            {autoSkipIn > 0 ? ` Skipping in ${autoSkipIn}s...` : ''}
          </span>
          {autoSkipIn > 0 && (
            <button
              type="button"
              onClick={cancelAutoSkip}
              className="rounded-full border border-white/25 px-2.5 py-0.5 text-[11px] text-white/85 transition hover:bg-white/10"
            >
              Stay
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              cancelAutoSkip();
              setExternalSearch(`${currentTrack.title} audio`);
            }}
            className="rounded-full bg-white/20 px-3 py-0.5 font-semibold text-white transition hover:bg-white/30"
          >
            Find Working Upload
          </button>
        </div>
      )}

      {activeView === 'discover' || !currentTrack ? (
        <main className="flex-1 overflow-hidden">
          <DiscoverView
            onPlayTrack={handlePlayFromDiscover}
            onAddToQueue={handleAddToQueue}
            likedSongs={likedSongs}
            recentSongs={recentSongs}
            playlists={playlists}
            onCreatePlaylist={handleCreatePlaylist}
            onImportPlaylist={handleImportPlaylist}
            onDeletePlaylist={handleDeletePlaylist}
            onPlayPlaylist={handlePlayPlaylist}
            currentTrackId={currentTrack?.id}
            onFeaturedChange={setFeaturedPreview}
            wrappedStats={wrappedStats}
            offsetsMap={offsetsMap}
            lyricStyle={lyricStyle}
            palette={palette}
            onRestoreBackup={handleRestoreBackup}
            onResetWrapped={handleResetWrapped}
            onApplyMoodDeck={handleApplyMoodDeck}
          />
        </main>
      ) : cinemaMode ? (
        <main className="flex flex-1 items-center justify-center px-4 pb-20 pt-6 sm:px-6 sm:pt-8">
          <SyncedLyrics
            lyricsData={lyricsData}
            lyricsLoading={lyricsLoading}
            clockRef={clockRef}
            isPlaying={isPlaying}
            seekTick={seekTick}
            syncOffset={currentOffset}
            onAdjustOffset={handleAdjustOffset}
            onResetOffset={handleResetOffset}
            onSeek={handleSeek}
            queue={queue}
            currentTrackId={currentTrack.id}
            onSelectTrack={handlePlayFromDiscover}
            onRemoveFromQueue={handleRemoveFromQueue}
            onReorderQueue={handleReorderQueue}
            isShuffle={isShuffle}
            onToggleShuffle={handleToggleShuffle}
            autoplayRadio={autoplayRadio}
            onToggleAutoplayRadio={handleToggleAutoplay}
            radioLoading={radioLoading}
            cinemaMode={true}
            onToggleCinemaMode={handleExitCinema}
            palette={palette}
            onDisplayLyricsChange={setPipLyricsData}
            lyricStyle={lyricStyle}
            onLyricStyleChange={setLyricStyle}
          />
        </main>
      ) : (
        <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-6 overflow-y-auto px-5 pb-24 pt-2 sm:gap-8 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:overflow-hidden">
          <section className="lg:col-span-5">
            <AlbumStage
              track={currentTrack}
              palette={palette}
              isPlaying={isPlaying}
              mood={mood}
              onMoodChange={setMood}
              videoMode={videoMode}
              onToggleVideoMode={handleToggleVideo}
              videoSlotRef={videoSlotRef}
              isLiked={isLiked}
              onToggleLike={handleToggleLike}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
            />
          </section>

          <section className="lg:col-span-7">
            <SyncedLyrics
              lyricsData={lyricsData}
              lyricsLoading={lyricsLoading}
              clockRef={clockRef}
              isPlaying={isPlaying}
              seekTick={seekTick}
              syncOffset={currentOffset}
              onAdjustOffset={handleAdjustOffset}
              onResetOffset={handleResetOffset}
              onSeek={handleSeek}
              queue={queue}
              currentTrackId={currentTrack.id}
              onSelectTrack={handlePlayFromDiscover}
              onRemoveFromQueue={handleRemoveFromQueue}
              onReorderQueue={handleReorderQueue}
              isShuffle={isShuffle}
              onToggleShuffle={handleToggleShuffle}
              autoplayRadio={autoplayRadio}
              onToggleAutoplayRadio={handleToggleAutoplay}
              radioLoading={radioLoading}
              cinemaMode={false}
              onToggleCinemaMode={handleEnterCinema}
              palette={palette}
              onDisplayLyricsChange={setPipLyricsData}
              lyricStyle={lyricStyle}
              onLyricStyleChange={setLyricStyle}
            />
          </section>
        </main>
      )}

      {currentTrack && (
        <GlassDock
          track={currentTrack}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          onTogglePlay={togglePlay}
          onNext={handleNext}
          onPrev={handlePrev}
          currentTime={currentTime}
          duration={duration}
          onSeek={handleSeek}
          volume={volume}
          isMuted={isMuted}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          isLoop={isLoop}
          onToggleLoop={() => setIsLoop((l) => !l)}
          isShuffle={isShuffle}
          onToggleShuffle={handleToggleShuffle}
          activeView={activeView}
          onSwitchView={(v) => {
            setCinemaMode(false);
            setActiveView(v);
          }}
          rainLevel={rainLevel}
          vinylLevel={vinylLevel}
          onRainChange={(val) => {
            setRainLevel(val);
            ambienceEngine.setRain(val);
          }}
          onVinylChange={(val) => {
            setVinylLevel(val);
            ambienceEngine.setVinyl(val);
          }}
          pipSupported={pipSupported}
          pipActive={Boolean(pipWindow)}
          onTogglePiP={handleTogglePiP}
          canInstallPWA={Boolean(deferredInstallPrompt)}
          onInstallPWA={handleInstallPWA}
        />
      )}
    </div>
  );
}
