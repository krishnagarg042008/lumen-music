import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Search,
  Plus,
  Play,
  Loader2,
  X,
  ArrowUpLeft,
  Clock,
} from 'lucide-react';
import { normalizeTrack } from '../utils/thumb';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

function readRecentSearches() {
  try {
    const raw = localStorage.getItem('lumen_recent_searches');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function handleImgFallback(e, videoId) {
  if (!e.currentTarget.dataset.fallback && videoId) {
    e.currentTarget.dataset.fallback = '1';
    e.currentTarget.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
}

export default function SpotlightSearch({
  onSelectTrack,
  onAddToQueue,
  externalQuery,
  onExternalQueryHandled,
  currentTrack,
  isPlaying,
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('suggest'); // 'suggest' | 'results'

  const [suggestions, setSuggestions] = useState({ queries: [], tracks: [] });
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState(readRecentSearches);

  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const searchAbortRef = useRef(null);

  useEffect(() => {
    return () => searchAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        'lumen_recent_searches',
        JSON.stringify(recentSearches)
      );
    } catch {}
  }, [recentSearches]);

  // Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setExpanded(true);
        setTimeout(() => inputRef.current?.focus(), 60);
      }
      if (e.key === 'Escape') {
        setExpanded(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Collapse on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const saveRecent = useCallback((term) => {
    const clean = term.trim();
    if (!clean || /^https?:\/\//i.test(clean)) return;
    setRecentSearches((prev) =>
      [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        5
      )
    );
  }, []);

  const runSearch = useCallback(
    async (searchTerm) => {
      const q = searchTerm.trim();
      if (!q) return;
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setQuery(q);
      setMode('results');
      setLoading(true);
      setExpanded(true);
      setActiveIdx(-1);
      saveRecent(q);

      try {
        const res = await fetch(
          `${API_BASE}/api/search?q=${encodeURIComponent(q)}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!controller.signal.aborted) {
          setResults((data.results || []).map(normalizeTrack));
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !controller.signal.aborted) {
          console.error('Search error:', err);
          setResults([]);
        }
      } finally {
        if (searchAbortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [saveRecent]
  );

  // External search trigger (e.g., "Find Working Upload")
  useEffect(() => {
    if (!externalQuery) return;
    const timer = setTimeout(() => {
      runSearch(externalQuery);
      onExternalQueryHandled?.();
    }, 0);
    return () => clearTimeout(timer);
  }, [externalQuery, onExternalQueryHandled, runSearch]);

  // Debounced live suggestions while typing
  useEffect(() => {
    if (!expanded || mode !== 'suggest') return;

    const trimmed = query.trim();
    if (trimmed.length < 2 || /^https?:\/\//i.test(trimmed)) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setSuggestLoading(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/suggest?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Suggest failed');
        const data = await res.json();
        setSuggestions({
          queries: data.queries || [],
          tracks: (data.tracks || []).map(normalizeTrack),
        });
        setActiveIdx(-1);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setSuggestions({ queries: [], tracks: [] });
        }
      } finally {
        if (!controller.signal.aborted) setSuggestLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, expanded, mode]);

  function handleSubmit(e) {
    e.preventDefault();
    if (
      mode === 'suggest' &&
      activeIdx >= 0 &&
      suggestions.queries[activeIdx]
    ) {
      runSearch(suggestions.queries[activeIdx]);
      return;
    }
    runSearch(query);
  }

  function handleInputKeyDown(e) {
    if (mode !== 'suggest' || !suggestions.queries.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % suggestions.queries.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) =>
        prev <= 0 ? suggestions.queries.length - 1 : prev - 1
      );
    }
  }

  function openIsland() {
    setExpanded(true);
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  const showRecent =
    mode === 'suggest' && !query.trim() && recentSearches.length > 0;
  const showSuggestions =
    mode === 'suggest' &&
    query.trim().length >= 2 &&
    (suggestions.queries.length > 0 ||
      suggestions.tracks.length > 0 ||
      suggestLoading);
  const showResults = mode === 'results' && (results.length > 0 || loading);

  return (
    <div
      ref={containerRef}
      className="relative z-50 mx-auto flex justify-center px-4"
    >
      <div
        className={`transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded
            ? 'dynamic-island w-full max-w-xl rounded-[24px]'
            : 'w-auto min-w-[235px] max-w-xs cursor-pointer rounded-full border border-white/[0.11] bg-white/[0.045] backdrop-blur-2xl hover:border-white/25 hover:bg-white/[0.08]'
        }`}
      >
        {!expanded ? (
          <button
            type="button"
            onClick={openIsland}
            className="flex w-full items-center justify-between gap-4 px-4 py-1.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-3 items-end gap-[2px]">
                {[0, 150, 300, 90].map((delay, idx) => (
                  <span
                    key={idx}
                    style={{
                      animationDelay: `${delay}ms`,
                      animationPlayState: isPlaying ? 'running' : 'paused',
                    }}
                    className={`eq-bar w-[1.8px] rounded-full ${
                      isPlaying ? 'h-3 bg-white/90' : 'h-1.5 bg-white/35'
                    }`}
                  />
                ))}
              </div>
              <span className="truncate text-xs font-medium tracking-wide text-white/85">
                {currentTrack?.title || 'Search music'}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 border-l border-white/10 pl-3 text-white/50">
              <Search className="h-3 w-3" />
              <kbd className="font-mono-hud text-[9.5px] opacity-80">⌘K</kbd>
            </div>
          </button>
        ) : (
          <div>
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-3 px-5 py-3.5"
            >
              {loading || suggestLoading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white/75" />
              ) : (
                <Search className="h-4 w-4 shrink-0 text-white/55" />
              )}

              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  setMode('suggest');
                  if (next.trim().length < 2 || /^https?:\/\//i.test(next.trim())) {
                    setSuggestions({ queries: [], tracks: [] });
                    setSuggestLoading(false);
                    setActiveIdx(-1);
                  }
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search any song, artist, or paste YouTube Music URL..."
                className="w-full bg-transparent text-sm text-white placeholder-white/40 outline-none"
              />

              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setSuggestions({ queries: [], tracks: [] });
                    setMode('suggest');
                    inputRef.current?.focus();
                  }}
                  className="rounded-full p-1 text-white/45 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="font-mono-hud rounded-full border border-white/12 px-2 py-0.5 text-[10px] text-white/50 transition hover:border-white/30 hover:text-white"
              >
                ESC
              </button>
            </form>

            {/* 1. RECENT SEARCHES (when input is empty) */}
            {showRecent && (
              <div className="border-t border-white/10 p-2">
                <p className="font-mono-hud px-3 pb-1.5 pt-1 text-[9px] tracking-[0.2em] text-white/40">
                  RECENT SEARCHES
                </p>
                <div className="space-y-0.5">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      onClick={() => runSearch(term)}
                      className="group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs text-white/75 transition hover:bg-white/[0.08] hover:text-white"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-white/35" />
                        <span className="truncate">{term}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRecentSearches((prev) =>
                            prev.filter((x) => x !== term)
                          );
                        }}
                        className="rounded-full p-1 text-white/30 opacity-0 transition hover:text-white group-hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. LIVE SUGGESTIONS + INSTANT PLAYABLE TRACKS (while typing) */}
            {showSuggestions && (
              <div className="no-scrollbar max-h-[56vh] overflow-y-auto border-t border-white/10 p-2">
                {/* Instant Song Matches */}
                {suggestions.tracks.length > 0 && (
                  <div className="mb-2 border-b border-white/[0.08] pb-2">
                    <p className="font-mono-hud px-3 pb-1 pt-0.5 text-[9px] tracking-[0.2em] text-white/40">
                      TOP MATCHES
                    </p>
                    {suggestions.tracks.map((track) => (
                      <div
                        key={track.id}
                        onClick={() => {
                          saveRecent(track.title);
                          onSelectTrack(track);
                          setExpanded(false);
                        }}
                        className="group flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 transition hover:bg-white/[0.08]"
                      >
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/10">
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            onError={(e) => handleImgFallback(e, track.id)}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                            <Play className="h-3.5 w-3.5 fill-white text-white" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">
                            {track.title}
                          </p>
                          <p className="font-mono-hud truncate text-[10px] text-white/45">
                            {track.artist}
                            {track.duration ? ` • ${track.duration}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          title="Add to Queue"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToQueue(track);
                          }}
                          className="rounded-full border border-white/12 p-1.5 text-white/55 transition hover:border-white/40 hover:bg-white hover:text-black"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Autocomplete Text Queries */}
                {suggestions.queries.length > 0 ? (
                  <div className="space-y-0.5">
                    {suggestions.queries.map((sug, idx) => (
                      <div
                        key={sug}
                        onClick={() => runSearch(sug)}
                        onMouseEnter={() => setActiveIdx(idx)}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition ${
                          idx === activeIdx
                            ? 'bg-white/[0.12] text-white'
                            : 'text-white/80 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Search className="h-3.5 w-3.5 shrink-0 text-white/40" />
                          <span className="truncate">{sug}</span>
                        </div>
                        <button
                          type="button"
                          title="Fill search bar"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuery(sug);
                            inputRef.current?.focus();
                          }}
                          className="rounded-full p-1 text-white/35 transition hover:bg-white/10 hover:text-white"
                        >
                          <ArrowUpLeft className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  suggestLoading &&
                  suggestions.tracks.length === 0 && (
                    <p className="font-mono-hud py-5 text-center text-[10px] tracking-[0.2em] text-white/40">
                      FINDING SUGGESTIONS...
                    </p>
                  )
                )}
              </div>
            )}

            {/* 3. FULL SEARCH RESULTS (after pressing Enter / clicking suggestion) */}
            {showResults && (
              <div className="no-scrollbar max-h-[54vh] overflow-y-auto border-t border-white/10 p-2">
                {loading && results.length === 0 ? (
                  <p className="font-mono-hud py-8 text-center text-[10px] tracking-[0.22em] text-white/45">
                    SEARCHING YOUTUBE MUSIC...
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {results.map((track) => (
                      <div
                        key={track.id}
                        onClick={() => {
                          onSelectTrack(track);
                          setExpanded(false);
                        }}
                        className="group flex cursor-pointer items-center gap-3.5 rounded-xl px-2.5 py-2 transition hover:bg-white/[0.08]"
                      >
                        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-white/10">
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            onError={(e) => handleImgFallback(e, track.id)}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                            <Play className="h-3.5 w-3.5 fill-white text-white" />
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">
                            {track.title}
                          </p>
                          <p className="font-mono-hud truncate text-[10.5px] text-white/45">
                            {track.artist}
                            {track.duration ? ` • ${track.duration}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          title="Add to Queue"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToQueue(track);
                          }}
                          className="rounded-full border border-white/12 p-1.5 text-white/60 transition hover:border-white/40 hover:bg-white hover:text-black"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
