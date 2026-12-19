import { proxiedCanvasThumbUrl } from './thumb';

function safeReadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const DEFAULT_WRAPPED_STATS = {
  totalSeconds: 0,
  totalPlays: 0,
  tracks: {}, // { [id]: { id, title, artist, thumbnail, plays, seconds } }
  artists: {}, // { [artistName]: { name, plays, seconds } }
  hours: Array(24).fill(0), // listening seconds per hour of day (0-23)
  firstTrackedAt: Date.now(),
};

export function loadWrappedStats() {
  try {
    const raw = localStorage.getItem('lumen_wrapped_stats');
    if (!raw) return { ...DEFAULT_WRAPPED_STATS, hours: Array(24).fill(0) };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_WRAPPED_STATS,
      ...parsed,
      tracks: parsed.tracks || {},
      artists: parsed.artists || {},
      hours:
        Array.isArray(parsed.hours) && parsed.hours.length === 24
          ? parsed.hours
          : Array(24).fill(0),
    };
  } catch {
    return { ...DEFAULT_WRAPPED_STATS, hours: Array(24).fill(0) };
  }
}

export function cleanPrimaryArtist(artist = '') {
  const first = artist
    .replace(/-\s*topic/gi, '')
    .replace(/official/gi, '')
    .split(/,|&|•|feat\.?|ft\.?| x /i)[0];
  return (first || 'Unknown Artist').trim();
}

export function formatDurationCompact(totalSecs) {
  const mins = Math.max(0, Math.round(totalSecs / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function getTimeSlotInfo(peakHour) {
  if (peakHour >= 0 && peakHour < 5) {
    return {
      slot: 'AFTER HOURS',
      range: '12 AM – 5 AM',
      persona: 'The After-Hours Lyricist',
      note: 'You do your deepest listening while the rest of the world sleeps.',
    };
  }
  if (peakHour >= 5 && peakHour < 12) {
    return {
      slot: 'MORNING DRIFT',
      range: '5 AM – 12 PM',
      persona: 'The Daylight Curator',
      note: 'Clean melodies and calm rhythms set the tone for your day.',
    };
  }
  if (peakHour >= 12 && peakHour < 17) {
    return {
      slot: 'MIDDAY PULSE',
      range: '12 PM – 5 PM',
      persona: 'The High-Focus Architect',
      note: 'Music powers your afternoon flow and creative sprints.',
    };
  }
  if (peakHour >= 17 && peakHour < 21) {
    return {
      slot: 'GOLDEN HOUR',
      range: '5 PM – 9 PM',
      persona: 'The Sunset Cruiser',
      note: 'Warm hooks and main-character energy carry your evenings.',
    };
  }
  return {
    slot: 'LATE NIGHT',
    range: '9 PM – 12 AM',
    persona: 'The Midnight Minimalist',
    note: 'Dim lights, ambient glow, and heavy replay value after dark.',
  };
}

export function computeWrappedSummary(
  stats,
  recentSongs = [],
  likedSongs = [],
  tasteTags = [],
  activeLyricStyle = null
) {
  const trackedList = Object.values(stats.tracks || {});
  const hasRealStats = trackedList.length > 0 && stats.totalSeconds >= 10;

  // Build Top Tracks (real tracked stats first, gently seeded from recent/liked if brand new)
  let topTracks = [];
  if (trackedList.length > 0) {
    topTracks = [...trackedList]
      .sort((a, b) => b.seconds - a.seconds || b.plays - a.plays)
      .slice(0, 5);
  } else {
    const seed = [...likedSongs, ...recentSongs];
    const seen = new Set();
    for (const t of seed) {
      if (!t?.id || seen.has(t.id)) continue;
      seen.add(t.id);
      topTracks.push({
        id: t.id,
        title: t.title,
        artist: t.artist,
        thumbnail: t.thumbnail,
        plays: 1,
        seconds: t.durationSeconds || 180,
      });
      if (topTracks.length >= 5) break;
    }
  }

  // Build Top Artists
  let topArtists = [];
  const artistEntries = Object.values(stats.artists || {});
  if (artistEntries.length > 0) {
    topArtists = [...artistEntries]
      .sort((a, b) => b.seconds - a.seconds || b.plays - a.plays)
      .slice(0, 5);
  } else {
    const map = new Map();
    for (const t of [...likedSongs, ...recentSongs]) {
      const name = cleanPrimaryArtist(t.artist);
      if (!name || name === 'Unknown Artist') continue;
      const cur = map.get(name) || { name, plays: 0, seconds: 0 };
      cur.plays += 1;
      cur.seconds += t.durationSeconds || 180;
      map.set(name, cur);
    }
    topArtists = [...map.values()]
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 5);
  }

  // Peak listening hour
  const hours = stats.hours || Array(24).fill(0);
  let peakHour = new Date().getHours();
  let maxHourVal = 0;
  hours.forEach((sec, hr) => {
    if (sec > maxHourVal) {
      maxHourVal = sec;
      peakHour = hr;
    }
  });

  const timeInfo = getTimeSlotInfo(peakHour);
  const favStyle = activeLyricStyle || (() => {
    try {
      return localStorage.getItem('lumen_lyric_style') || 'editorial';
    } catch {
      return 'editorial';
    }
  })();

  const estimatedSecs = hasRealStats
    ? stats.totalSeconds
    : topTracks.reduce((acc, t) => acc + (t.seconds || 0), 0);

  return {
    year: new Date().getFullYear(),
    hasRealStats,
    totalSeconds: estimatedSecs,
    totalMinutes: Math.max(1, Math.round(estimatedSecs / 60)),
    totalTimeLabel: formatDurationCompact(estimatedSecs),
    totalPlays: hasRealStats ? stats.totalPlays : topTracks.length,
    uniqueTracks: hasRealStats ? trackedList.length : topTracks.length,
    topTracks,
    topArtists,
    hours,
    peakHour,
    ...timeInfo,
    favStyle: favStyle.toUpperCase(),
    topVibe: tasteTags[0] || 'Late Night Chill',
  };
}

// ---------------- FULL JSON BACKUP / RESTORE ----------------
export function exportLumenBackup({
  likedSongs,
  recentSongs,
  playlists,
  wrappedStats,
  tasteTags,
  offsetsMap,
  lyricStyle,
}) {
  const payload = {
    app: 'Lumen Music',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      lumen_liked: likedSongs,
      lumen_recent: recentSongs,
      lumen_playlists: playlists,
      lumen_wrapped_stats: wrappedStats,
      lumen_taste_dna: tasteTags ?? safeReadJSON('lumen_taste_dna', []),
      lumen_offsets: offsetsMap ?? safeReadJSON('lumen_offsets', {}),
      lumen_lyric_style:
        lyricStyle || localStorage.getItem('lumen_lyric_style') || 'editorial',
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lumen-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------- HIGH-RES EDITORIAL WRAPPED PNG GENERATOR ----------------
function loadCanvasImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = proxiedCanvasThumbUrl(url);
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateCanvasText(ctx, text, maxWidth) {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export async function downloadWrappedCardPNG({
  summary,
  palette,
  format = 'story', // 'story' (1080x1920) | 'square' (1080x1080)
}) {
  try {
    await document.fonts.ready;
  } catch {}

  const isStory = format === 'story';
  const W = 1080;
  const H = isStory ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const p1 = palette?.primary || '204, 134, 72';
  const p2 = palette?.secondary || '138, 72, 114';

  // 1. Deep Obsidian Base + Rich Ambient Glow
  ctx.fillStyle = '#070608';
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(W * 0.25, H * 0.22, 40, W * 0.25, H * 0.22, W * 0.95);
  g1.addColorStop(0, `rgba(${p1}, 0.44)`);
  g1.addColorStop(0.55, `rgba(${p1}, 0.12)`);
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.82, H * 0.78, 40, W * 0.82, H * 0.78, W * 0.88);
  g2.addColorStop(0, `rgba(${p2}, 0.34)`);
  g2.addColorStop(0.55, `rgba(${p2}, 0.1)`);
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural border
  const pad = 72;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 34);
  ctx.stroke();

  // 2. Top Masthead
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText(`LUMEN WRAPPED // ${summary.year}`, pad, isStory ? 116 : 104);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillText(summary.slot, W - pad, isStory ? 116 : 104);
  ctx.textAlign = 'left';

  // Hairline divider
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(pad, isStory ? 142 : 126, W - pad * 2, 1);

  // 3. Top Track Cover + Hero Persona
  const topTrack = summary.topTracks[0];
  const coverImg = await loadCanvasImage(topTrack?.thumbnail);

  if (isStory) {
    // --- 9:16 INSTAGRAM STORY LAYOUT ---
    const coverSize = 440;
    const coverX = (W - coverSize) / 2;
    const coverY = 205;

    // Cover shadow halo
    ctx.save();
    ctx.shadowColor = `rgba(${p1}, 0.5)`;
    ctx.shadowBlur = 90;
    drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 32);
    ctx.fillStyle = '#111015';
    ctx.fill();
    ctx.restore();

    if (coverImg) {
      ctx.save();
      drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 32);
      ctx.clip();
      ctx.drawImage(coverImg, coverX, coverY, coverSize, coverSize);
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 32);
    ctx.stroke();

    // Persona Headline
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText('LISTENING PERSONA', W / 2, 725);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 78px "Instrument Serif", Georgia, serif';
    ctx.fillText(summary.persona, W / 2, 815);

    // 3 Clean Stat Columns
    const statY = 915;
    const statsCols = [
      { label: 'TIME LISTENED', val: summary.totalTimeLabel },
      { label: 'PEAK HOURS', val: summary.range },
      { label: 'SIGNATURE VIBE', val: summary.topVibe.toUpperCase() },
    ];
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(pad, statY - 45, W - pad * 2, 1);
    ctx.fillRect(pad, statY + 75, W - pad * 2, 1);

    statsCols.forEach((st, i) => {
      const cx = pad + ((W - pad * 2) / 3) * (i + 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '500 17px "JetBrains Mono", monospace';
      ctx.fillText(st.label, cx, statY);

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 26px "Inter", sans-serif';
      ctx.fillText(truncateCanvasText(ctx, st.val, 270), cx, statY + 42);
    });

    // Top 5 Tracks List
    ctx.textAlign = 'left';
    let listY = 1075;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText('TOP TRACKS', pad, listY);

    listY += 54;
    summary.topTracks.slice(0, 5).forEach((t, idx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.font = '500 22px "JetBrains Mono", monospace';
      ctx.fillText(String(idx + 1).padStart(2, '0'), pad, listY);

      ctx.fillStyle = '#ffffff';
      ctx.font = idx === 0 ? 'italic 38px "Instrument Serif", Georgia, serif' : '500 28px "Inter", sans-serif';
      ctx.fillText(truncateCanvasText(ctx, t.title, 760), pad + 56, listY);

      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.font = '400 20px "Inter", sans-serif';
      ctx.fillText(truncateCanvasText(ctx, t.artist, 760), pad + 56, listY + 32);

      listY += 96;
    });

    // Top Artists Strip
    const artistY = 1625;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(pad, artistY - 38, W - pad * 2, 1);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 19px "JetBrains Mono", monospace';
    ctx.fillText('TOP ARTISTS', pad, artistY);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 38px "Instrument Serif", Georgia, serif';
    const artistLine =
      summary.topArtists
        .slice(0, 4)
        .map((a) => a.name)
        .join('  •  ') || 'Your Personal Mix';
    ctx.fillText(truncateCanvasText(ctx, artistLine, W - pad * 2), pad, artistY + 54);
  } else {
    // --- 1:1 SQUARE POSTER LAYOUT ---
    const coverSize = 310;
    const coverX = pad;
    const coverY = 172;

    if (coverImg) {
      ctx.save();
      drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 26);
      ctx.clip();
      ctx.drawImage(coverImg, coverX, coverY, coverSize, coverSize);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, coverX, coverY, coverSize, coverSize, 26);
    ctx.stroke();

    // Right of cover: Persona & Stats
    const rx = coverX + coverSize + 48;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText('PERSONA', rx, 220);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 58px "Instrument Serif", Georgia, serif';
    ctx.fillText(truncateCanvasText(ctx, summary.persona, W - rx - pad), rx, 286);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 24px "Inter", sans-serif';
    ctx.fillText(`${summary.totalTimeLabel} listened  •  ${summary.range}`, rx, 350);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`STYLE: ${summary.favStyle}  //  ${summary.topVibe.toUpperCase()}`, rx, 404);

    // Bottom split: Top Tracks + Top Artists
    let listY = 560;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(pad, listY - 38, W - pad * 2, 1);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText('TOP TRACKS', pad, listY);
    ctx.fillText('TOP ARTISTS', W * 0.58, listY);

    let ty = listY + 52;
    summary.topTracks.slice(0, 5).forEach((t, idx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText(String(idx + 1).padStart(2, '0'), pad, ty);

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 24px "Inter", sans-serif';
      ctx.fillText(truncateCanvasText(ctx, t.title, 440), pad + 44, ty);

      ctx.fillStyle = 'rgba(255,255,255,0.46)';
      ctx.font = '400 17px "Inter", sans-serif';
      ctx.fillText(truncateCanvasText(ctx, t.artist, 440), pad + 44, ty + 25);
      ty += 76;
    });

    let ay = listY + 52;
    summary.topArtists.slice(0, 5).forEach((a, idx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText(String(idx + 1).padStart(2, '0'), W * 0.58, ay);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 32px "Instrument Serif", Georgia, serif';
      ctx.fillText(truncateCanvasText(ctx, a.name, 320), W * 0.58 + 44, ay + 4);
      ay += 76;
    });
  }

  // Footer
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('LUMEN // SPATIAL AUDIO', pad, H - 72);

  ctx.textAlign = 'right';
  ctx.fillText(`${summary.favStyle} MODE`, W - pad, H - 72);

  const link = document.createElement('a');
  link.download = `lumen-wrapped-${summary.year}-${format}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
