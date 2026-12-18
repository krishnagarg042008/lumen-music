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
import {
  DEFAULT_WRAPPED_STATS,
  loadWrappedStats,
  cleanPrimaryArtist,
} from './utils/wrapped';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');

const SILENT_AUDIO_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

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

export default function App() {
  const [activeView, setActiveView] = useState('discover');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [videoMode, setVideoMode] = useState(false);

  const [queue, setQueue] = useState([]);
  const [isShuffle, setIsShuffle] = useState(false);
  const unshuffledQueueRef = useRef([]);

  const [currentTrack, setCurrentTrack] = useState(null);
  const [featuredPreview, setFeaturedPreview] = useState(null);
  const [palette, setPalette] = useState(DEFAULT_PALETTE);
  const [mood, setMood] = useState('auto');

  const [likedSongs, setLikedSongs] = useState(() => readStorage('lumen_liked', []));
  const [recentSongs, setRecentSongs] = useState(() => readStorage('lumen_recent', []));
  const [playlists, setPlaylists] = useState(() => readStorage('lumen_playlists', []));
  const [offsetsMap, setOffsetsMap] = useState(() => readStorage('lumen_offsets', {}));
  const [wrappedStats, setWrappedStats] = useState(loadWrappedStats);

  const [ytApiReady, setYtApiReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [seekTick, setSeekTick] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(85);
  const [isMuted, setIsMuted] = useState(false);
  const [isLoop, setIsLoop] = useState(false);
  const [autoplayRadio, setAutoplayRadio] = useState(true);
  const [radioLoading, setRadioLoading] = useState(false);

  const [rainLevel, setRainLevel] = useState(0);
  const [vinylLevel, setVinylLevel] = useState(0);

  const [pipWindow, setPipWindow] = useState(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const pipSupported =
    typeof window !== 'undefined' && 'documentPictureInPicture' in window;

  const [lyricsData, setLyricsData] = useState({
    synced: [],
    plain: [],
    status: 'empty',
    source: 'None',
  });
  const [pipLyricsData, setPipLyricsData] = useState(lyricsData);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [embedError, setEmbedError] = useState(null);
  const [externalSearch, setExternalSearch] = useState('');

  const playerRef = useRef(null);
  const playerReadyRef = useRef(false);
  const silentAudioRef = useRef(null);
  const countedSessionTrackRef = useRef(null);
  const clockRef = useRef({ baseTime: 0, capturedAt: performance.now(), playing: false });
  const videoSlotRef = useRef(null);
  const [videoBox, setVideoBox] = useState(null);

  const isLoopRef = useRef(isLoop);
  const queueRef = useRef(queue);
  const currentTrackRef = useRef(currentTrack);
  const autoplayRef = useRef(autoplayRadio);

  useEffect(() => { isLoopRef.current = isLoop; }, [isLoop]);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { autoplayRef.current = autoplayRadio; }, [autoplayRadio]);

  useEffect(() => { localStorage.setItem('lumen_liked', JSON.stringify(likedSongs)); }, [likedSongs]);
  useEffect(() => { localStorage.setItem('lumen_recent', JSON.stringify(recentSongs)); }, [recentSongs]);
  useEffect(() => { localStorage.setItem('lumen_playlists', JSON.stringify(playlists)); }, [playlists]);
  useEffect(() => { localStorage.setItem('lumen_offsets', JSON.stringify(offsetsMap)); }, [offsetsMap]);
  useEffect(() => { localStorage.setItem('lumen_wrapped_stats', JSON.stringify(wrappedStats)); }, [wrappedStats]);

  // Batched 15s listening tracker
  useEffect(() => {
    countedSessionTrackRef.current = null;
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!isPlaying || !currentTrack) return;

    const timer = setInterval(() => {
      const tr = currentTrackRef.current;
      if (!tr?.id) return;

      const hr = new Date().getHours();
      const primaryArtist = cleanPrimaryArtist(tr.artist);
      const isNewPlay = countedSessionTrackRef.current !== tr.id;
      if (isNewPlay) countedSessionTrackRef.current = tr.id;

      setWrappedStats((prev) => {
        const nextHours = [...prev.hours];
        nextHours[hr] = (nextHours[hr] || 0) + 15;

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
            seconds: existingTrack.seconds + 15,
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
            seconds: exArt.seconds + 15,
          };
        }

        return {
          ...prev,
          totalSeconds: prev.totalSeconds + 15,
          totalPlays: prev.totalPlays + (isNewPlay ? 1 : 0),
          tracks: nextTracks,
          artists: nextArtists,
          hours: nextHours,
        };
      });
    }, 15000);

    return () => clearInterval(timer);
  }, [isPlaying, currentTrack]);

  const handleRestoreBackup = useCallback((data) => {
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.lumen_liked)) setLikedSongs(data.lumen_liked);
    if (Array.isArray(data.lumen_recent)) setRecentSongs(data.lumen_recent);
    if (Array.isArray(data.lumen_playlists)) setPlaylists(data.lumen_playlists);
    if (data.lumen_offsets && typeof data.lumen_offsets === 'object') {
      setOffsetsMap(data.lumen_offsets);
    }
    if (data.lumen_wrapped_stats) {
      setWrappedStats({
        ...DEFAULT_WRAPPED_STATS,
        ...data.lumen_wrapped_stats,
        hours:
          Array.isArray(data.lumen_wrapped_stats.hours) &&
          data.lumen_wrapped_stats.hours.length === 24
            ? data.lumen_wrapped_stats.hours
            : Array(24).fill(0),
      });
    }
    if (data.lumen_lyric_style) {
      localStorage.setItem('lumen_lyric_style', data.lumen_lyric_style);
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
    if (window.YT && window.YT.Player) {
      setYtApiReady(true);
      return;
    }
    const existing = document.getElementById('yt-iframe-api');
    if (!existing) {
      const tag = document.createElement('script');
      tag.id = 'yt-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
    }
    window.onYouTubeIframeAPIReady = () => setYtApiReady(true);
  }, []);

  useEffect(() => {
    const showVideo = videoMode && activeView === 'player' && !cinemaMode && currentTrack;
    if (!showVideo) {
      setVideoBox(null);
      return;
    }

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
  }, [videoMode, activeView, cinemaMode, currentTrack]);

  const loadRadioTracks = useCallback(async (seedTrack) => {
    if (!seedTrack?.id) return;
    setRadioLoading(true);
    try {
      const params = new URLSearchParams({
        videoId: seedTrack.id,
        title: seedTrack.title || '',
        artist: seedTrack.artist || '',
      });
      const res = await fetch(`${API_BASE}/api/radio?${params.toString()}`);
      const data = await res.json();
      if (data.tracks?.length) {
        setQueue((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          const fresh = data.tracks.filter((t) => !existing.has(t.id));
          return [...prev, ...fresh.slice(0, 10)];
        });
      }
    } catch {}
    finally {
      setRadioLoading(false);
    }
  }, []);

  const handleNext = useCallback(() => {
    const q = queueRef.current;
    if (!q.length || !currentTrackRef.current) return;
    const idx = q.findIndex((t) => t.id === currentTrackRef.current.id);
    if (idx + 1 < q.length) setCurrentTrack(q[idx + 1]);
    else setCurrentTrack(q[0]);
  }, []);

  const handlePrev = useCallback(() => {
    if (!currentTrackRef.current) return;
    if (playerRef.current && playerRef.current.getCurrentTime?.() > 4) {
      playerRef.current.seekTo(0, true);
      clockRef.current = { baseTime: 0, capturedAt: performance.now(), playing: isPlaying };
      setCurrentTime(0);
      setSeekTick((n) => n + 1);
      return;
    }
    const q = queueRef.current;
    const idx = q.findIndex((t) => t.id === currentTrackRef.current.id);
    const prevTrack = q[(idx - 1 + q.length) % q.length];
    if (prevTrack) setCurrentTrack(prevTrack);
  }, [isPlaying]);

  const togglePlay = useCallback(() => {
    if (!playerReadyRef.current || !playerRef.current) return;
    if (isPlaying) playerRef.current.pauseVideo();
    else playerRef.current.playVideo();
  }, [isPlaying]);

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

  // YouTube Player Lifecycle
  useEffect(() => {
    if (!currentTrack || !ytApiReady) return;

    let cancelled = false;
    setEmbedError(null);
    clockRef.current = { baseTime: 0, capturedAt: performance.now(), playing: false };
    setCurrentTime(0);
    setSeekTick((n) => n + 1);

    setLyricsLoading(true);
    fetchSyncedLyrics({
      title: currentTrack.title,
      artist: currentTrack.artist,
      duration: currentTrack.durationSeconds || 0,
      videoId: currentTrack.id,
    }).then((data) => {
      if (!cancelled) {
        setLyricsData(data);
        setPipLyricsData(data);
        setLyricsLoading(false);
      }
    });

    setRecentSongs((prev) =>
      [currentTrack, ...prev.filter((t) => t.id !== currentTrack.id)].slice(0, 20)
    );

    if (!playerRef.current) {
      playerRef.current = new window.YT.Player('yt-hidden-player', {
        height: '100%',
        width: '100%',
        videoId: currentTrack.id,
        playerVars: {
          autoplay: 1,
          controls: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
        },
        events: {
          onReady: (e) => {
            playerReadyRef.current = true;
            e.target.setVolume(volume);
            e.target.playVideo();
          },
          onStateChange: (e) => {
            const YTState = window.YT.PlayerState;
            const nowTime = e.target.getCurrentTime?.() || 0;
            if (e.data === YTState.PLAYING) {
              setIsPlaying(true);
              setEmbedError(null);
              setDuration(e.target.getDuration?.() || 0);
              clockRef.current = { baseTime: nowTime, capturedAt: performance.now(), playing: true };
            } else if (e.data === YTState.PAUSED) {
              setIsPlaying(false);
              clockRef.current = { baseTime: nowTime, capturedAt: performance.now(), playing: false };
            } else if (e.data === YTState.ENDED) {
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
            setIsPlaying(false);
            clockRef.current.playing = false;
            if (e.data === 101 || e.data === 150) {
              setEmbedError('Uploader blocked external playback for this video.');
            } else {
              setEmbedError('Could not play this track.');
            }
          },
        },
      });
    } else if (playerReadyRef.current) {
      playerRef.current.loadVideoById(currentTrack.id);
    }

    if (autoplayRef.current) {
      const q = queueRef.current;
      const idx = q.findIndex((t) => t.id === currentTrack.id);
      if (q.length - idx <= 2) loadRadioTracks(currentTrack);
    }

    return () => {
      cancelled = true;
    };
  }, [currentTrack, ytApiReady, handleNext, loadRadioTracks]);

  // 500ms clock anchor
  useEffect(() => {
    const interval = setInterval(() => {
      if (playerReadyRef.current && playerRef.current && isPlaying) {
        const t = playerRef.current.getCurrentTime?.() || 0;
        const d = playerRef.current.getDuration?.() || 0;
        clockRef.current = { baseTime: t, capturedAt: performance.now(), playing: true };
        if (!document.hidden) setCurrentTime(t);
        if (d > 0) setDuration(d);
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

  const handleSelectTrack = useCallback((track, switchToPlayer = true) => {
    setQueue((prev) =>
      prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
    );
    setCurrentTrack(track);
    if (switchToPlayer) setActiveView('player');
  }, []);

  const handlePlayFromDiscover = useCallback(
    (t) => handleSelectTrack(t, true),
    [handleSelectTrack]
  );

  const handleAddToQueue = useCallback((track) => {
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

  const handleToggleShuffle = useCallback(() => {
    setIsShuffle((prevShuffle) => {
      if (!prevShuffle) {
        const curQ = queueRef.current;
        const cur = currentTrackRef.current;
        unshuffledQueueRef.current = [...curQ];
        const others = curQ.filter((t) => t.id !== cur?.id);
        for (let i = others.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [others[i], others[j]] = [others[j], others[i]];
        }
        setQueue(cur ? [cur, ...others] : others);
        return true;
      } else {
        if (unshuffledQueueRef.current.length) {
          const curQ = queueRef.current;
          const existingIds = new Set(curQ.map((t) => t.id));
          const restored = unshuffledQueueRef.current.filter((t) => existingIds.has(t.id));
          const extras = curQ.filter((t) => !restored.some((r) => r.id === t.id));
          setQueue([...restored, ...extras]);
        }
        return false;
      }
    });
  }, []);

  const handleToggleLike = useCallback(() => {
    const tr = currentTrackRef.current;
    if (!tr) return;
    setLikedSongs((prev) =>
      prev.some((t) => t.id === tr.id)
        ? prev.filter((t) => t.id !== tr.id)
        : [tr, ...prev]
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
      tracks,
    };
    setPlaylists((prev) => [newPl, ...prev]);
    return newPl;
  }, []);

  const handleDeletePlaylist = useCallback((id) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleAddToPlaylist = useCallback((plId, track) => {
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === plId && !p.tracks.some((t) => t.id === track.id)
          ? { ...p, tracks: [...p.tracks, track] }
          : p
      )
    );
  }, []);

  const handlePlayPlaylist = useCallback((tracks, startTrack = null) => {
    if (!tracks.length) return;
    setIsShuffle(false);
    setQueue(tracks);
    setCurrentTrack(startTrack || tracks[0]);
    setActiveView('player');
  }, []);

  // Listening Tarot / Mood Deck applier
  const handleApplyMoodDeck = useCallback(
    ({ card, tracks }) => {
      if (card?.mood) setMood(card.mood);
      if (card?.lyricStyle) {
        try {
          localStorage.setItem('lumen_lyric_style', card.lyricStyle);
        } catch {}
      }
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
    <div className="relative flex h-screen w-screen flex-col justify-between overflow-hidden">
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
          videoBox
            ? {
                position: 'fixed',
                top: videoBox.top,
                left: videoBox.left,
                width: videoBox.width,
                height: videoBox.height,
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
        <header className="relative z-50 pt-5">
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
        <div className="dynamic-island fixed top-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border-amber-400/35 px-4 py-2 text-xs text-amber-100">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>{embedError}</span>
          <button
            onClick={() => setExternalSearch(`${currentTrack.title} audio`)}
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
            palette={palette}
            onRestoreBackup={handleRestoreBackup}
            onResetWrapped={handleResetWrapped}
            onApplyMoodDeck={handleApplyMoodDeck}
          />
        </main>
      ) : cinemaMode ? (
        <main className="flex flex-1 items-center justify-center px-6 pb-20 pt-8">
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
          />
        </main>
      ) : (
        <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 overflow-y-auto px-8 pb-24 pt-2 lg:grid-cols-12 lg:gap-16 lg:overflow-hidden">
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
            />
          </section>
        </main>
      )}

      {currentTrack && (
        <GlassDock
          track={currentTrack}
          isPlaying={isPlaying}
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
