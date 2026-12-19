import React, { useEffect, useState } from 'react';
import { X, Sparkles, Shuffle, Play, Loader2, Check } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const ARCANA_DECK = [
  {
    id: 'velvet',
    numeral: 'I',
    title: 'Velvet',
    subtitle: 'SLOW BURN & SILK',
    note: 'Warm crimson haze, serif poetry, and late-night confessions.',
    mood: 'velvet',
    lyricStyle: 'editorial',
    lyricLabel: 'Editorial Serif',
    accentRgb: '225, 29, 72',
    secondaryRgb: '245, 158, 11',
    tasteTags: ['Bollywood Romantic', 'Late Night Chill'],
    sigil: 'crescent',
  },
  {
    id: 'static',
    numeral: 'II',
    title: 'Static',
    subtitle: 'HIGH FOCUS PULSE',
    note: 'Crisp indigo edges, monospace tape lyrics, and sharp momentum.',
    mood: 'midnight',
    lyricStyle: 'terminal',
    lyricLabel: 'Tape Terminal',
    accentRgb: '56, 189, 248',
    secondaryRgb: '109, 40, 217',
    tasteTags: ['DHH / Hip-Hop', 'English Pop', 'Phonk / Gym'],
    sigil: 'diamond',
  },
  {
    id: 'afterglow',
    numeral: 'III',
    title: 'Afterglow',
    subtitle: 'SOFT REVERB HAZE',
    note: 'Amber-violet twilight, dreamy vapor focus, and nostalgic hooks.',
    mood: 'sunset',
    lyricStyle: 'vapor',
    lyricLabel: 'Vapor Reveal',
    accentRgb: '249, 115, 22',
    secondaryRgb: '236, 72, 153',
    tasteTags: ['Lo-Fi & Study', '90s / 2000s Bollywood', 'Late Night Chill'],
    sigil: 'sun',
  },
  {
    id: 'eclipse',
    numeral: 'IV',
    title: 'Eclipse',
    subtitle: 'HYPERSPACE ENERGY',
    note: 'Emerald aurora depth, 3D hyperspace word tunnel, pure adrenaline.',
    mood: 'aurora',
    lyricStyle: 'kinetic',
    lyricLabel: 'Kinetic Stage',
    accentRgb: '16, 185, 129',
    secondaryRgb: '6, 182, 212',
    tasteTags: ['Punjabi Hits', 'Phonk / Gym', 'DHH / Hip-Hop'],
    sigil: 'ring',
  },
  {
    id: 'neondrift',
    numeral: 'V',
    title: 'Neon Drift',
    subtitle: 'RAINY TOKYO NIGHT',
    note: 'Chromatic RGB glow, midnight synth trails, and cinematic escapism.',
    mood: 'midnight',
    lyricStyle: 'neon',
    lyricLabel: 'Neon Tokyo',
    accentRgb: '168, 85, 247',
    secondaryRgb: '236, 72, 153',
    tasteTags: ['Anime OST', 'English Pop', 'Late Night Chill'],
    sigil: 'star',
  },
];

function dealThreeCards() {
  const pool = [...ARCANA_DECK];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadDailyFate() {
  try {
    const raw = JSON.parse(localStorage.getItem('lumen_daily_tarot') || 'null');
    if (raw && raw.date === getTodayKey()) return raw.cardId;
  } catch {}
  return null;
}

function TarotSigil({ type, accentRgb }) {
  const stroke = `rgba(${accentRgb}, 0.9)`;
  const faint = `rgba(${accentRgb}, 0.25)`;

  return (
    <svg viewBox="0 0 120 120" className="h-20 w-20" fill="none">
      <circle cx="60" cy="60" r="46" stroke={faint} strokeWidth="1" strokeDasharray="3 4" />
      <circle cx="60" cy="60" r="34" stroke={stroke} strokeWidth="1.2" opacity="0.65" />
      {type === 'crescent' && (
        <path
          d="M66 36a24 24 0 1 0 16 42 20 20 0 1 1-16-42Z"
          stroke={stroke}
          strokeWidth="1.6"
          fill={`rgba(${accentRgb}, 0.14)`}
        />
      )}
      {type === 'diamond' && (
        <>
          <polygon
            points="60,26 86,60 60,94 34,60"
            stroke={stroke}
            strokeWidth="1.5"
            fill={`rgba(${accentRgb}, 0.12)`}
          />
          <line x1="60" y1="26" x2="60" y2="94" stroke={stroke} strokeWidth="1" opacity="0.6" />
          <line x1="34" y1="60" x2="86" y2="60" stroke={stroke} strokeWidth="1" opacity="0.6" />
        </>
      )}
      {type === 'sun' && (
        <>
          <circle cx="60" cy="60" r="14" stroke={stroke} strokeWidth="1.6" fill={`rgba(${accentRgb}, 0.18)`} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="60"
              y1="26"
              x2="60"
              y2="37"
              stroke={stroke}
              strokeWidth="1.3"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
        </>
      )}
      {type === 'ring' && (
        <>
          <circle cx="60" cy="60" r="18" stroke={stroke} strokeWidth="1.8" fill={`rgba(${accentRgb}, 0.16)`} />
          <ellipse cx="60" cy="60" rx="44" ry="14" stroke={stroke} strokeWidth="1.2" transform="rotate(-24 60 60)" />
        </>
      )}
      {type === 'star' && (
        <path
          d="M60 24 L67 53 L96 60 L67 67 L60 96 L53 67 L24 60 L53 53 Z"
          stroke={stroke}
          strokeWidth="1.5"
          fill={`rgba(${accentRgb}, 0.15)`}
        />
      )}
    </svg>
  );
}

export default function MoodDeckModal({
  isOpen,
  onClose,
  likedSongs,
  recentSongs,
  onApplyDeck,
}) {
  const [dealt, setDealt] = useState(() => dealThreeCards());
  const [pickedId, setPickedId] = useState(null);
  const [dailyFateId, setDailyFateId] = useState(loadDailyFate);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onClose]);

  const handleSafeClose = () => {
    if (loading) return;
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  const selectedCard = dealt.find((c) => c.id === pickedId) || null;
  const dailyCard = ARCANA_DECK.find((c) => c.id === dailyFateId) || null;

  function handleFlip(card) {
    if (loading) return;
    setPickedId(card.id);
    setError(null);
    if (!dailyFateId) {
      setDailyFateId(card.id);
      try {
        localStorage.setItem(
          'lumen_daily_tarot',
          JSON.stringify({ date: getTodayKey(), cardId: card.id })
        );
      } catch {}
    }
  }

  function handleReshuffle() {
    if (loading) return;
    setPickedId(null);
    setError(null);
    setDealt(dealThreeCards());
  }

  async function handleEnterVibe(card) {
    if (!card || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/recommendations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          likedTracks: likedSongs.slice(0, 8),
          recentTracks: recentSongs.slice(0, 8),
          tasteTags: card.tasteTags,
          limit: 18,
        }),
      });
      const data = await res.json();
      const tracks = data.forYou || [];
      if (!tracks.length) {
        throw new Error('Could not conjure tracks right now. Tap to try again.');
      }

      onApplyDeck?.({ card, tracks });
      onClose();
    } catch (err) {
      setError(err.message || 'Server waking up — tap Enter Vibe again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      onClick={handleSafeClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-2xl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-white/12 bg-[#09080d]/95 p-6 shadow-[0_40px_120px_rgba(0,0,0,0.9)] sm:p-8"
      >
        {/* Subtle ambient corner glow matching picked card */}
        <div
          className="pointer-events-none absolute -top-28 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full blur-3xl transition-all duration-700"
          style={{
            background: selectedCard
              ? `radial-gradient(circle, rgba(${selectedCard.accentRgb}, 0.32), transparent 70%)`
              : 'radial-gradient(circle, rgba(255,255,255,0.08), transparent 70%)',
          }}
        />

        {/* Header */}
        <div className="relative z-10 mb-7 flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
              <span className="font-mono-hud flex items-center gap-1.5 text-[10px] tracking-[0.24em] text-white/65">
                <Sparkles className="h-3 w-3" /> LISTENING TAROT // MOOD DECK
              </span>
              {dailyCard && (
                <span className="font-mono-hud flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[9px] tracking-[0.16em] text-emerald-300/90">
                  <Check className="h-2.5 w-2.5" /> TODAY&apos;S FATE: {dailyCard.title.toUpperCase()}
                </span>
              )}
            </div>
            <h2 className="font-editorial text-3xl italic text-white sm:text-4xl">
              {selectedCard
                ? `You drew ${selectedCard.title}`
                : 'Pick a face-down card to set your frequency'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleReshuffle}
              disabled={loading}
              className="font-mono-hud flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-[10px] tracking-[0.16em] text-white/70 transition hover:border-white/45 hover:text-white disabled:opacity-40"
            >
              <Shuffle className="h-3 w-3" /> RESHUFFLE
            </button>
            <button
              onClick={handleSafeClose}
              disabled={loading}
              aria-label="Close Listening Tarot modal"
              className="rounded-full p-2 text-white/45 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3 Face-Down / Flippable Cards */}
        <div className="relative z-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
          {dealt.map((card, idx) => {
            const isFlipped = pickedId === card.id;
            const dimmed = pickedId && !isFlipped;

            return (
              <div
                key={`${card.id}-${idx}`}
                style={{ perspective: '1200px' }}
                className={`h-[340px] cursor-pointer transition-opacity duration-500 ${
                  dimmed ? 'opacity-45 hover:opacity-80' : 'opacity-100'
                }`}
                onClick={() => handleFlip(card)}
              >
                <div
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className="relative h-full w-full"
                >
                  {/* FACE-DOWN BACK */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                    className="group absolute inset-0 flex flex-col items-center justify-between rounded-2xl border border-white/15 bg-gradient-to-b from-white/[0.06] to-white/[0.015] p-6 transition hover:-translate-y-1.5 hover:border-white/40"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-mono-hud text-[9.5px] tracking-[0.22em] text-white/35">
                        ARCANA // 0{idx + 1}
                      </span>
                      <span className="h-1.5 w-1.5 rounded-full bg-white/30 transition group-hover:bg-white" />
                    </div>

                    <div className="flex flex-col items-center gap-4">
                      <div className="flex h-24 w-24 items-center justify-center rounded-full border border-white/12 bg-black/40 transition duration-500 group-hover:scale-105 group-hover:border-white/35">
                        <div className="flex h-14 w-14 rotate-45 items-center justify-center border border-white/25 transition duration-500 group-hover:rotate-90">
                          <span className="font-editorial -rotate-45 text-xl italic text-white/75 transition duration-500 group-hover:-rotate-90">
                            L
                          </span>
                        </div>
                      </div>
                      <p className="font-mono-hud text-[10px] tracking-[0.24em] text-white/45 transition group-hover:text-white/80">
                        TAP TO REVEAL
                      </p>
                    </div>

                    <div className="h-[1px] w-16 bg-white/15" />
                  </div>

                  {/* REVEALED FRONT */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background: `radial-gradient(circle at 50% 24%, rgba(${card.accentRgb}, 0.28), transparent 64%), radial-gradient(circle at 80% 90%, rgba(${card.secondaryRgb}, 0.2), transparent 58%), #0c0b12`,
                      borderColor: `rgba(${card.accentRgb}, 0.55)`,
                    }}
                    className="absolute inset-0 flex flex-col items-center justify-between rounded-2xl border p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.65)]"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-mono-hud text-[10px] tracking-[0.22em] text-white/60">
                        {card.numeral} // {card.mood.toUpperCase()}
                      </span>
                      <span className="font-mono-hud rounded-full border border-white/20 bg-black/35 px-2 py-0.5 text-[8.5px] tracking-[0.14em] text-white/80">
                        {card.lyricLabel.toUpperCase()}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <TarotSigil type={card.sigil} accentRgb={card.accentRgb} />
                      <h3 className="font-editorial mt-3 text-4xl italic text-white">
                        {card.title}
                      </h3>
                      <p className="font-mono-hud mt-1 text-[9.5px] tracking-[0.22em] text-white/60">
                        {card.subtitle}
                      </p>
                      <p className="mt-3 text-xs leading-relaxed text-white/65">
                        {card.note}
                      </p>
                    </div>

                    <div className="flex flex-wrap justify-center gap-1.5">
                      {card.tasteTags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="font-mono-hud rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[9px] text-white/75"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Bar */}
        <div className="relative z-10 mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
          <div className="text-xs text-white/50">
            {error ? (
              <span className="text-amber-300">{error}</span>
            ) : selectedCard ? (
              <span>
                Applies <strong className="text-white">{selectedCard.mood}</strong> glow,{' '}
                <strong className="text-white">{selectedCard.lyricLabel}</strong> lyrics & a fresh 18-track queue.
              </span>
            ) : (
              <span>No search, no overthinking — flip a card and let Lumen tune the room.</span>
            )}
          </div>

          <button
            onClick={() => handleEnterVibe(selectedCard)}
            disabled={!selectedCard || loading}
            className="font-mono-hud flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-[11px] font-semibold tracking-[0.18em] text-black shadow-[0_0_28px_rgba(255,255,255,0.28)] transition hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-35"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                TUNING ROOM...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                ENTER THIS VIBE
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
