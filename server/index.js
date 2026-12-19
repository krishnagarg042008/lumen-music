const express = require('express');
const cors = require('cors');
const yts = require('yt-search');
const {
  isAllowedThumbnailUrl,
  classifyPlaylistUrl,
  buildProxiedThumbPath,
  isAllowedOrigin,
  hashTransformKey,
  setEdgeCache,
  createRateLimiter,
  buildDiscoverQueryPools,
} = require('./security');

const app = express();
const PORT = process.env.PORT || 3001;
// Only use an explicit public origin when frontend/backend are hosted separately.
// Otherwise emit relative `/api/thumbnail?...` URLs so Vercel prod, previews, and Vite proxy all work.
const EXPLICIT_PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');

app.set('trust proxy', 1);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  cors({
    origin: (reqOrigin, cb) => {
      if (isAllowedOrigin(reqOrigin, host)) return cb(null, true);
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600,
  })(req, res, (err) => {
    if (err) return next(err);
    if (origin && !isAllowedOrigin(origin, host)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    next();
  });
});

app.use(express.json({ limit: '2mb' }));

const generalLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 180 });
const heavyLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 45 });
app.use('/api', generalLimiter);

const YTM_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
};

const YTM_CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20250101.01.00',
    hl: 'en',
    gl: 'IN',
  },
};

// ---------------- LIGHTWEIGHT LRU TTL CACHE ----------------
function createTTLCache(maxSize = 150, ttlMs = 15 * 60 * 1000) {
  const map = new Map();
  return {
    get(key) {
      const entry = map.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.exp) {
        map.delete(key);
        return undefined;
      }
      map.delete(key);
      map.set(key, entry);
      return entry.val;
    },
    set(key, val, customTtl) {
      if (map.has(key)) map.delete(key);
      else if (map.size >= maxSize) {
        const oldest = map.keys().next().value;
        map.delete(oldest);
      }
      map.set(key, { val, exp: Date.now() + (customTtl || ttlMs) });
    },
  };
}

const searchCache = createTTLCache(250, 15 * 60 * 1000);
const suggestCache = createTTLCache(200, 10 * 60 * 1000);
const radioCache = createTTLCache(120, 30 * 60 * 1000);
const lyricsCache = createTTLCache(300, 24 * 60 * 60 * 1000);
const thumbCache = createTTLCache(40, 60 * 60 * 1000);
const lyricsTransformCache = createTTLCache(80, 24 * 60 * 60 * 1000);

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPlaylistWithAllowedRedirects(initialUrl, expectedPlatform, options = {}, timeoutMs = 6000) {
  let currentUrl = initialUrl;
  for (let hop = 0; hop < 4; hop++) {
    if (classifyPlaylistUrl(currentUrl) !== expectedPlatform) {
      throw new Error('Playlist URL redirected to an unsupported host.');
    }
    const res = await fetchWithTimeout(
      currentUrl,
      { ...options, redirect: 'manual' },
      timeoutMs
    );
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return res;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects while fetching playlist.');
}

function extractVideoId(input) {
  const trimmed = input.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|music\.youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function proxiedThumb(rawUrl, videoId) {
  return buildProxiedThumbPath(rawUrl, videoId, EXPLICIT_PUBLIC_URL);
}

function parseDurationToSeconds(str) {
  if (!str || typeof str !== 'string') return 0;
  const parts = str.split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function collectNodes(node, keyName, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectNodes(item, keyName, out);
    return out;
  }
  if (node[keyName]) out.push(node[keyName]);
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectNodes(val, keyName, out);
  }
  return out;
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\u00a0/g, ' ')
    .trim();
}

// ---------------- YOUTUBE MUSIC SEARCH ----------------
function parseYTMListItems(items, limit = 12) {
  const seen = new Set();
  const songs = [];

  for (const item of items) {
    const videoId =
      item.playlistItemData?.videoId ||
      item.overlay?.musicItemThumbnailOverlayRenderer?.content
        ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
        ?.videoId ||
      item.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
        ?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;

    if (!videoId || seen.has(videoId)) continue;

    const titleRuns =
      item.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
        ?.runs || [];
    const title = titleRuns.map((r) => r.text).join('').trim();
    if (!title) continue;

    const metaRuns =
      item.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text
        ?.runs || [];
    const metaParts = metaRuns
      .map((r) => r.text.trim())
      .filter((t) => t && t !== '•' && t !== 'Song' && t !== 'Video');

    const fixedDuration =
      item.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text
        ?.runs?.[0]?.text || '';
    const duration =
      fixedDuration ||
      metaParts.find((p) => /^\d{1,2}:\d{2}(:\d{2})?$/.test(p)) ||
      '';
    const artist =
      metaParts.find(
        (p) =>
          !/^\d{1,2}:\d{2}(:\d{2})?$/.test(p) && !/plays|views/i.test(p)
      ) || 'Unknown Artist';

    const thumbs =
      item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
    const bestThumb = thumbs[thumbs.length - 1]?.url || '';

    seen.add(videoId);
    songs.push({
      id: videoId,
      title,
      artist,
      duration,
      durationSeconds: parseDurationToSeconds(duration),
      thumbnail: proxiedThumb(bestThumb, videoId),
    });

    if (songs.length >= limit) break;
  }

  return songs;
}

async function searchYouTubeMusic(query, limit = 12) {
  const cacheKey = `${query.toLowerCase().trim()}|${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const res = await fetchWithTimeout(
    'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
    {
      method: 'POST',
      headers: YTM_HEADERS,
      body: JSON.stringify({
        context: YTM_CONTEXT,
        query,
        params: 'EgWKAQIIAQ==',
      }),
    },
    5000
  );

  if (!res.ok) throw new Error(`YT Music HTTP ${res.status}`);
  const data = await res.json();
  const items = collectNodes(data, 'musicResponsiveListItemRenderer');
  const songs = parseYTMListItems(items, limit);
  if (songs.length) searchCache.set(cacheKey, songs);
  return songs;
}

// ---------------- YOUTUBE MUSIC AUTOPLAY RADIO ----------------
async function fetchYTMusicRadio(videoId) {
  const cached = radioCache.get(videoId);
  if (cached) return cached;

  const res = await fetchWithTimeout(
    'https://music.youtube.com/youtubei/v1/next?prettyPrint=false',
    {
      method: 'POST',
      headers: YTM_HEADERS,
      body: JSON.stringify({
        context: YTM_CONTEXT,
        videoId,
        playlistId: `RDAMVM${videoId}`,
        enablePersistentPlaylistPanel: true,
        isAudioOnly: true,
      }),
    },
    5000
  );
  if (!res.ok) throw new Error('YT Radio failed');
  const data = await res.json();
  const panelItems = collectNodes(data, 'playlistPanelVideoRenderer');

  const seen = new Set([videoId]);
  const tracks = [];

  for (const item of panelItems) {
    const id = item.videoId;
    if (!id || seen.has(id)) continue;

    const title = (item.title?.runs || []).map((r) => r.text).join('').trim();
    if (!title) continue;

    const bylineRuns =
      item.shortBylineText?.runs || item.longBylineText?.runs || [];
    const artist =
      bylineRuns
        .map((r) => r.text.trim())
        .find((t) => t && t !== '•' && t !== '&') || 'Unknown Artist';

    const duration =
      (item.lengthText?.runs || []).map((r) => r.text).join('').trim() || '';
    const thumbs = item.thumbnail?.thumbnails || [];
    const bestThumb = thumbs[thumbs.length - 1]?.url || '';

    seen.add(id);
    tracks.push({
      id,
      title,
      artist,
      duration,
      durationSeconds: parseDurationToSeconds(duration),
      thumbnail: proxiedThumb(bestThumb, id),
    });

    if (tracks.length >= 18) break;
  }

  if (tracks.length) radioCache.set(videoId, tracks);
  return tracks;
}

// ---------------- MULTI-PLATFORM PLAYLIST IMPORTER ----------------
async function matchRawTracksOnYTM(rawTracks, maxTracks = 80) {
  const slice = rawTracks.slice(0, maxTracks);
  const results = new Array(slice.length).fill(null);
  let cursor = 0;
  const concurrency = 6;

  async function worker() {
    while (cursor < slice.length) {
      const idx = cursor++;
      const item = slice[idx];
      const q = `${item.title || ''} ${item.artist || ''}`.trim();
      if (!q) continue;

      try {
        const ytm = await searchYouTubeMusic(q, 1);
        if (ytm[0]) {
          results[idx] = ytm[0];
          continue;
        }
      } catch {}

      try {
        const fallback = await yts(`${q} official audio`);
        const v = fallback.videos?.[0];
        if (v) {
          results[idx] = {
            id: v.videoId,
            title: item.title || v.title,
            artist:
              item.artist ||
              (v.author?.name || 'Unknown Artist').replace(/ - Topic$/i, ''),
            duration: v.timestamp || '0:00',
            durationSeconds: v.seconds || 0,
            thumbnail: proxiedThumb('', v.videoId),
          };
        }
      } catch {}
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const seen = new Set();
  return results.filter((t) => {
    if (!t || seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });
}

async function importYouTubePlaylist(urlStr) {
  const parsed = new URL(urlStr);
  const listId = parsed.searchParams.get('list');
  if (!listId) throw new Error('Invalid YouTube playlist URL (missing list ID).');

  try {
    const browseId = listId.startsWith('VL') ? listId : `VL${listId}`;
    const res = await fetchWithTimeout(
      'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
      {
        method: 'POST',
        headers: YTM_HEADERS,
        body: JSON.stringify({ context: YTM_CONTEXT, browseId }),
      },
      6000
    );
    if (res.ok) {
      const data = await res.json();
      const header =
        collectNodes(data, 'musicResponsiveHeaderRenderer')[0] ||
        collectNodes(data, 'musicDetailHeaderRenderer')[0];
      const title =
        (header?.title?.runs || []).map((r) => r.text).join('').trim() ||
        'YouTube Music Playlist';
      const items = collectNodes(data, 'musicResponsiveListItemRenderer');
      const tracks = parseYTMListItems(items, 100);
      if (tracks.length > 0) {
        return { name: title, source: 'YouTube Music', totalFound: tracks.length, tracks };
      }
    }
  } catch {}

  const list = await yts({ listId });
  const videos = list?.videos || [];
  if (!videos.length) throw new Error('Playlist is private or empty.');

  const tracks = videos.slice(0, 100).map((v) => ({
    id: v.videoId,
    title: v.title,
    artist: (v.author?.name || 'YouTube').replace(/ - Topic$/i, ''),
    duration: v.duration?.timestamp || '',
    durationSeconds: v.duration?.seconds || 0,
    thumbnail: proxiedThumb('', v.videoId),
  }));

  return {
    name: list.title || 'YouTube Playlist',
    source: 'YouTube',
    totalFound: tracks.length,
    tracks,
  };
}

async function importSpotifyPlaylist(urlStr, { extractOnly = false } = {}) {
  const match = urlStr.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album)\/([a-zA-Z0-9]+)/i);
  if (!match) throw new Error('Paste a valid Spotify playlist or album link.');
  const [, type, id] = match;

  const res = await fetchPlaylistWithAllowedRedirects(
    `https://open.spotify.com/embed/${type}/${id}`,
    'spotify',
    {
      headers: {
        'User-Agent': YTM_HEADERS['User-Agent'],
        Accept: 'text/html,application/xhtml+xml',
      },
    },
    6000
  );
  if (!res.ok) throw new Error('Could not reach Spotify playlist. Make sure it is Public.');

  const html = await res.text();
  const nextDataMatch = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  );
  if (!nextDataMatch) throw new Error('Could not read Spotify tracks. Is the playlist Public?');

  const json = JSON.parse(nextDataMatch[1]);
  const entity =
    json?.props?.pageProps?.state?.data?.entity ||
    collectNodes(json, 'entity').find((e) => Array.isArray(e?.trackList));

  const trackList = entity?.trackList || [];
  if (!trackList.length) throw new Error('No tracks found. Make sure the Spotify playlist is Public.');

  const rawTracks = trackList
    .map((t) => ({
      title: decodeHtmlEntities(t.title || ''),
      artist: decodeHtmlEntities(t.subtitle || ''),
    }))
    .filter((t) => t.title);

  const name = decodeHtmlEntities(entity?.name || entity?.title || 'Spotify Import');
  if (extractOnly) {
    return {
      name,
      source: 'Spotify',
      totalFound: rawTracks.length,
      rawTracks: rawTracks.slice(0, 80),
      needsMatching: true,
    };
  }

  const tracks = await matchRawTracksOnYTM(rawTracks, 80);
  if (!tracks.length) throw new Error('Could not match Spotify tracks on YouTube Music.');

  return {
    name,
    source: 'Spotify',
    totalFound: rawTracks.length,
    tracks,
  };
}

async function importAppleMusicPlaylist(urlStr, { extractOnly = false } = {}) {
  const res = await fetchPlaylistWithAllowedRedirects(
    urlStr,
    'apple',
    {
      headers: {
        'User-Agent': YTM_HEADERS['User-Agent'],
        'Accept-Language': 'en-US,en;q=0.9',
      },
    },
    6000
  );
  if (!res.ok) throw new Error('Could not fetch Apple Music page. Make sure it is Public.');

  const html = await res.text();
  let playlistName = '';
  const rawTracks = [];
  const seenKeys = new Set();

  const pushTrack = (title, artist) => {
    const cleanT = decodeHtmlEntities(title || '');
    const cleanA = decodeHtmlEntities(artist || '');
    if (!cleanT) return;
    const key = `${cleanT.toLowerCase()}|${cleanA.toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    rawTracks.push({ title: cleanT, artist: cleanA });
  };

  const ldMatches = [
    ...html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    ),
  ];

  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const nodes = Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
      for (const n of nodes) {
        if (n?.name && !playlistName && (n['@type'] === 'MusicPlaylist' || n['@type'] === 'MusicAlbum')) {
          playlistName = decodeHtmlEntities(n.name);
        }
        const tracksArr = Array.isArray(n?.track)
          ? n.track
          : n?.track?.itemListElement || [];
        for (const entry of tracksArr) {
          const t = entry?.item || entry;
          if (!t?.name) continue;
          let artist = '';
          if (typeof t.byArtist === 'string') artist = t.byArtist;
          else if (Array.isArray(t.byArtist))
            artist = t.byArtist.map((a) => a?.name || a).filter(Boolean).join(', ');
          else if (t.byArtist?.name) artist = t.byArtist.name;
          pushTrack(t.name, artist);
        }
      }
    } catch {}
  }

  if (rawTracks.length === 0) {
    const serverDataMatch = html.match(
      /<script[^>]*id=["']serialized-server-data["'][^>]*>([\s\S]*?)<\/script>/i
    );
    if (serverDataMatch) {
      try {
        const data = JSON.parse(serverDataMatch[1]);
        const walk = (node) => {
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) {
            for (const el of node) walk(el);
            return;
          }
          if (
            node.title &&
            Array.isArray(node.subtitleLinks) &&
            node.subtitleLinks[0]?.title &&
            (node.contentDescriptor?.kind === 'song' || node.trackNumber)
          ) {
            pushTrack(node.title, node.subtitleLinks[0].title);
          } else if (
            node.type === 'songs' &&
            node.attributes?.name &&
            node.attributes?.artistName
          ) {
            pushTrack(node.attributes.name, node.attributes.artistName);
          }
          for (const val of Object.values(node)) {
            if (val && typeof val === 'object') walk(val);
          }
        };
        walk(data);
      } catch {}
    }
  }

  if (!playlistName) {
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    playlistName = ogTitle
      ? decodeHtmlEntities(ogTitle[1]).replace(/\s+on Apple Music$/i, '')
      : 'Apple Music Import';
  }

  if (!rawTracks.length) {
    throw new Error('Apple Music blocked tracklist preview for this link. Try the "Paste List" tab instead!');
  }

  if (extractOnly) {
    return {
      name: playlistName,
      source: 'Apple Music',
      totalFound: rawTracks.length,
      rawTracks: rawTracks.slice(0, 80),
      needsMatching: true,
    };
  }

  const tracks = await matchRawTracksOnYTM(rawTracks, 80);
  if (!tracks.length) throw new Error('Could not match Apple Music tracks on YouTube Music.');

  return { name: playlistName, source: 'Apple Music', totalFound: rawTracks.length, tracks };
}

function parseCsvRow(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

async function importRawTextPlaylist(rawText, customName, { extractOnly = false } = {}) {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error('Paste at least one song.');

  const rawTracks = [];
  const firstCols = parseCsvRow(lines[0]).map((c) => c.toLowerCase());
  const trackCol = firstCols.findIndex((c) => c.includes('track name') || c === 'title' || c === 'song');
  const artistCol = firstCols.findIndex((c) => c.includes('artist'));

  if (trackCol !== -1 && lines.length > 1) {
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvRow(lines[i]);
      const title = cols[trackCol] || '';
      const artist = artistCol !== -1 ? cols[artistCol] || '' : '';
      if (title) rawTracks.push({ title, artist });
    }
  } else {
    for (const line of lines) {
      const cleaned = line.replace(/^\d+[\.\)\-]\s*/, '').trim();
      const parts = cleaned.split(/\s+[-–—]\s+/);
      if (parts.length >= 2) {
        rawTracks.push({ title: parts[0].trim(), artist: parts.slice(1).join(' ').trim() });
      } else {
        rawTracks.push({ title: cleaned, artist: '' });
      }
    }
  }

  if (!rawTracks.length) throw new Error('Could not parse any songs from the pasted list.');

  const name = (customName || '').trim() || 'Imported Mix';
  if (extractOnly) {
    return {
      name,
      source: 'Custom List',
      totalFound: rawTracks.length,
      rawTracks: rawTracks.slice(0, 80),
      needsMatching: true,
    };
  }

  const tracks = await matchRawTracksOnYTM(rawTracks, 80);
  if (!tracks.length) throw new Error('Could not match any songs from the pasted list.');

  return {
    name,
    source: 'Custom List',
    totalFound: rawTracks.length,
    tracks,
  };
}

// ---------------- 4-SOURCE PRECISION LYRICS ENGINE (WITH TIMEOUTS) ----------------
function cleanTrackTitle(title) {
  return (title || '')
    .replace(/\(from\s*["'“].*?["'”]\)/gi, '')
    .replace(/\[from\s*["'“].*?["'”]\]/gi, '')
    .replace(/\(official.*?\)/gi, '')
    .replace(/\[official.*?\]/gi, '')
    .replace(/\(lyric.*?\)/gi, '')
    .replace(/\[lyric.*?\]/gi, '')
    .replace(/\(audio.*?\)/gi, '')
    .replace(/\[audio.*?\]/gi, '')
    .replace(/\(full.*?\)/gi, '')
    .replace(/\(video.*?\)/gi, '')
    .replace(/\(feat\..*?\)/gi, '')
    .replace(/\(ft\..*?\)/gi, '')
    .replace(/\|\s*.*$/g, '')
    .replace(/\s+-\s+(official|lyric|full|audio).*$/i, '')
    .replace(/\s+feat\..*$/i, '')
    .replace(/\s+ft\..*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtistName(artist) {
  const first = (artist || '')
    .replace(/-\s*topic/gi, '')
    .replace(/vevo/gi, '')
    .replace(/official/gi, '')
    .split(/,|&|•|feat\.?|ft\.?| x /i)[0];
  return (first || '').trim();
}

function normalizeStr(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlap(a, b) {
  const setA = new Set(normalizeStr(a).split(' ').filter(Boolean));
  const setB = new Set(normalizeStr(b).split(' ').filter(Boolean));
  if (!setA.size || !setB.size) return 0;
  let hits = 0;
  for (const w of setA) if (setB.has(w)) hits++;
  return hits / Math.max(setA.size, setB.size);
}

async function fetchFromLrcLib(rawTitle, rawArtist, duration) {
  const title = cleanTrackTitle(rawTitle);
  const artist = cleanArtistName(rawArtist);
  if (!title) return null;

  if (artist && artist.toLowerCase() !== 'unknown artist') {
    try {
      const params = new URLSearchParams({ track_name: title, artist_name: artist });
      if (duration > 15) params.set('duration', String(Math.round(duration)));

      const res = await fetchWithTimeout(
        `https://lrclib.net/api/get?${params.toString()}`,
        {},
        3200
      );
      if (res.ok) {
        const item = await res.json();
        if (item?.syncedLyrics) {
          return {
            format: 'lrc',
            syncedRaw: item.syncedLyrics,
            plainRaw: item.plainLyrics || '',
            source: 'LRCLIB Exact',
          };
        }
      }
    } catch {}
  }

  const queries = [];
  if (artist && artist.toLowerCase() !== 'unknown artist') {
    queries.push(`${title} ${artist}`);
  }
  queries.push(title);

  const candidates = [];
  for (const q of queries) {
    try {
      const res = await fetchWithTimeout(
        `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
        {},
        3200
      );
      if (res.ok) {
        const arr = await res.json();
        if (Array.isArray(arr)) candidates.push(...arr);
      }
      if (candidates.some((c) => c.syncedLyrics)) break;
    } catch {}
  }

  if (!candidates.length) return null;

  let best = null;
  let bestScore = -Infinity;

  for (const c of candidates) {
    if (!c.syncedLyrics && !c.plainLyrics) continue;
    let score = c.syncedLyrics ? 60 : 10;

    const titleSim = tokenOverlap(title, c.trackName);
    const artistSim = artist ? tokenOverlap(artist, c.artistName) : 0.3;
    score += titleSim * 35 + artistSim * 22;

    if (duration > 15 && c.duration) {
      const diff = Math.abs(c.duration - duration);
      if (diff <= 2) score += 45;
      else if (diff <= 5) score += 32;
      else if (diff <= 10) score += 16;
      else if (diff <= 18) score += 4;
      else score -= 30;
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  if (!best) return null;
  if (best.syncedLyrics && bestScore >= 65) {
    return {
      format: 'lrc',
      syncedRaw: best.syncedLyrics,
      plainRaw: best.plainLyrics || '',
      source: 'LRCLIB Sync',
      score: bestScore,
    };
  }

  return best.plainLyrics
    ? { format: 'plain', plainRaw: best.plainLyrics, source: 'LRCLIB Plain', score: bestScore }
    : null;
}

async function fetchFromNetEase(rawTitle, rawArtist, duration) {
  const title = cleanTrackTitle(rawTitle);
  const artist = cleanArtistName(rawArtist);
  const query = `${title} ${artist}`.trim();
  if (!query) return null;

  try {
    const searchRes = await fetchWithTimeout(
      `https://music.163.com/api/search/get/web?s=${encodeURIComponent(query)}&type=1&limit=6`,
      {
        headers: {
          'User-Agent': YTM_HEADERS['User-Agent'],
          Referer: 'https://music.163.com/',
        },
      },
      2500
    );
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const songs = searchData?.result?.songs || [];
    if (!songs.length) return null;

    let chosen = null;
    let bestScore = -Infinity;
    for (const s of songs) {
      const sArtist = (s.artists || []).map((a) => a.name).join(' ');
      let score =
        tokenOverlap(title, s.name) * 40 + tokenOverlap(artist, sArtist) * 25;
      const durSec = (s.duration || 0) / 1000;
      if (duration > 15 && durSec > 15) {
        const diff = Math.abs(durSec - duration);
        if (diff <= 3) score += 40;
        else if (diff <= 8) score += 20;
        else if (diff > 20) score -= 25;
      }
      if (score > bestScore) {
        bestScore = score;
        chosen = s;
      }
    }

    if (!chosen || bestScore < 20) return null;

    const lyrRes = await fetchWithTimeout(
      `https://music.163.com/api/song/lyric?id=${chosen.id}&lv=1&yv=1&tv=1`,
      {
        headers: {
          'User-Agent': YTM_HEADERS['User-Agent'],
          Referer: 'https://music.163.com/',
        },
      },
      2200
    );
    if (!lyrRes.ok) return null;
    const lyrData = await lyrRes.json();

    if (lyrData?.yrc?.lyric && lyrData.yrc.lyric.includes('(')) {
      return { format: 'yrc', yrcRaw: lyrData.yrc.lyric, source: 'NetEase Word Sync' };
    }
    if (lyrData?.lrc?.lyric && /\[\d{1,2}:\d{2}/.test(lyrData.lrc.lyric)) {
      return { format: 'lrc', syncedRaw: lyrData.lrc.lyric, source: 'NetEase Sync' };
    }
  } catch {}
  return null;
}

async function fetchFromYTMusicNative(videoId) {
  if (!videoId) return null;
  try {
    const nextRes = await fetchWithTimeout(
      'https://music.youtube.com/youtubei/v1/next?prettyPrint=false',
      {
        method: 'POST',
        headers: YTM_HEADERS,
        body: JSON.stringify({ context: YTM_CONTEXT, videoId, isAudioOnly: true }),
      },
      3200
    );
    if (!nextRes.ok) return null;
    const nextData = await nextRes.json();
    const tabs = collectNodes(nextData, 'tabRenderer');
    const lyricsTab = tabs.find(
      (t) =>
        t.title?.toLowerCase() === 'lyrics' &&
        t.endpoint?.browseEndpoint?.browseId
    );
    const browseId = lyricsTab?.endpoint?.browseEndpoint?.browseId;
    if (!browseId) return null;

    const browseRes = await fetchWithTimeout(
      'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
      {
        method: 'POST',
        headers: YTM_HEADERS,
        body: JSON.stringify({ context: YTM_CONTEXT, browseId }),
      },
      3200
    );
    if (!browseRes.ok) return null;
    const browseData = await browseRes.json();

    const timedContainers = collectNodes(browseData, 'timedLyricsData');
    if (timedContainers.length && Array.isArray(timedContainers[0])) {
      const lines = timedContainers[0]
        .map((l) => ({
          time: Number(l.cueRange?.startTimeMilliseconds || 0) / 1000,
          endTime: Number(l.cueRange?.endTimeMilliseconds || 0) / 1000,
          text: (l.lyricLine || '').trim(),
        }))
        .filter((l) => l.text);

      if (lines.length > 3) {
        return { format: 'timed', timedLines: lines, source: 'YT Music Timed' };
      }
    }

    const shelves = collectNodes(browseData, 'musicDescriptionShelfRenderer');
    const desc = shelves[0]?.description?.runs?.map((r) => r.text).join('');
    if (desc && desc.trim().length > 20) {
      return { format: 'plain', plainRaw: desc.trim(), source: 'YT Music Lyrics' };
    }
  } catch {}
  return null;
}

// ---------------- ROUTES ----------------

async function handleImportPlaylistRequest(req, res, { extractOnly = false } = {}) {
  setEdgeCache(res, 0);
  const { url = '', rawText = '', customName = '' } = req.body || {};

  try {
    if (typeof rawText === 'string' && rawText.trim()) {
      const imported = await importRawTextPlaylist(rawText, customName, { extractOnly });
      return res.json(imported);
    }

    const trimmedUrl = typeof url === 'string' ? url.trim() : '';
    if (!trimmedUrl) {
      return res.status(400).json({ error: 'Please paste a playlist URL or song list.' });
    }

    const platform = classifyPlaylistUrl(trimmedUrl);
    let imported;
    if (platform === 'youtube') {
      imported = await importYouTubePlaylist(trimmedUrl);
      if (extractOnly) imported.needsMatching = false;
    } else if (platform === 'spotify') {
      imported = await importSpotifyPlaylist(trimmedUrl, { extractOnly });
    } else if (platform === 'apple') {
      imported = await importAppleMusicPlaylist(trimmedUrl, { extractOnly });
    } else {
      return res.status(400).json({
        error: 'Unsupported link. Paste a valid https:// YouTube Music, Spotify, or Apple Music playlist URL.',
      });
    }

    if (typeof customName === 'string' && customName.trim()) {
      imported.name = customName.trim();
    }
    res.json(imported);
  } catch (err) {
    console.error('Playlist import error:', err.message);
    res.status(400).json({ error: err.message || 'Failed to import playlist.' });
  }
}

app.post('/api/import-playlist/extract', heavyLimiter, (req, res) =>
  handleImportPlaylistRequest(req, res, { extractOnly: true })
);

app.post('/api/import-playlist/match', heavyLimiter, async (req, res) => {
  setEdgeCache(res, 0);
  const { rawTracks = [] } = req.body || {};
  if (!Array.isArray(rawTracks) || !rawTracks.length) {
    return res.json({ tracks: [] });
  }
  const sanitized = rawTracks
    .slice(0, 15)
    .map((t) => ({
      title: typeof t?.title === 'string' ? t.title.slice(0, 200) : '',
      artist: typeof t?.artist === 'string' ? t.artist.slice(0, 200) : '',
    }))
    .filter((t) => t.title.trim());

  if (!sanitized.length) return res.json({ tracks: [] });

  try {
    const tracks = await matchRawTracksOnYTM(sanitized, 15);
    res.json({ tracks });
  } catch (err) {
    console.error('Playlist match batch error:', err.message);
    res.status(500).json({ error: 'Failed to match track batch.' });
  }
});

app.post('/api/import-playlist', heavyLimiter, (req, res) =>
  handleImportPlaylistRequest(req, res, { extractOnly: false })
);

app.get('/api/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Query is required' });
  }

  try {
    const videoId = extractVideoId(query);
    if (videoId) {
      const video = await yts({ videoId });
      setEdgeCache(res, 3600, 86400);
      return res.json({
        results: [
          {
            id: video.videoId,
            title: video.title,
            artist: (video.author?.name || 'YouTube Music').replace(/ - Topic$/i, ''),
            duration: video.timestamp || '0:00',
            durationSeconds: video.seconds || 0,
            thumbnail: proxiedThumb('', video.videoId),
          },
        ],
      });
    }

    let results = [];
    try {
      results = await searchYouTubeMusic(query, 12);
    } catch (e) {
      console.warn('YT Music search failed, falling back:', e.message);
    }

    if (results.length === 0) {
      const searchRes = await yts(`${query} official audio`);
      results = searchRes.videos.slice(0, 12).map((v) => ({
        id: v.videoId,
        title: v.title,
        artist: (v.author?.name || 'Unknown Artist').replace(/ - Topic$/i, ''),
        duration: v.timestamp || '0:00',
        durationSeconds: v.seconds || 0,
        thumbnail: proxiedThumb('', v.videoId),
      }));
    }

    if (results.length) setEdgeCache(res, 900, 3600);
    else setEdgeCache(res, 0);
    res.json({ results });
  } catch (err) {
    console.error('Search error:', err.message);
    setEdgeCache(res, 0);
    res.status(500).json({ error: 'Failed to search music' });
  }
});

app.get('/api/suggest', async (req, res) => {
  const input = (typeof req.query.q === 'string' ? req.query.q : '').trim();
  if (!input || input.length < 2) {
    setEdgeCache(res, 3600);
    return res.json({ queries: [], tracks: [] });
  }

  const cacheKey = input.toLowerCase();
  const cached = suggestCache.get(cacheKey);
  if (cached) {
    setEdgeCache(res, 600, 1800);
    return res.json(cached);
  }

  let queries = [];
  let tracks = [];

  try {
    const ytmRes = await fetchWithTimeout(
      'https://music.youtube.com/youtubei/v1/music/get_search_suggestions?prettyPrint=false',
      {
        method: 'POST',
        headers: YTM_HEADERS,
        body: JSON.stringify({ context: YTM_CONTEXT, input }),
      },
      2500
    );

    if (ytmRes.ok) {
      const data = await ytmRes.json();
      const sugRenderers = collectNodes(data, 'searchSuggestionRenderer');
      const seenQ = new Set();
      for (const s of sugRenderers) {
        const text = (s.suggestion?.runs || []).map((r) => r.text).join('').trim();
        if (text && !seenQ.has(text.toLowerCase())) {
          seenQ.add(text.toLowerCase());
          queries.push(text);
        }
        if (queries.length >= 6) break;
      }

      const itemRenderers = collectNodes(data, 'musicResponsiveListItemRenderer');
      tracks = parseYTMListItems(itemRenderers, 3);
    }
  } catch {}

  if (queries.length === 0) {
    try {
      const fbRes = await fetchWithTimeout(
        `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(input)}`,
        { headers: { 'User-Agent': YTM_HEADERS['User-Agent'] } },
        2000
      );
      if (fbRes.ok) {
        const fbData = await fbRes.json();
        if (Array.isArray(fbData?.[1])) queries = fbData[1].slice(0, 6);
      }
    } catch {}
  }

  const payload = { queries, tracks };
  if (queries.length || tracks.length) {
    suggestCache.set(cacheKey, payload);
    setEdgeCache(res, 600, 1800);
  } else {
    setEdgeCache(res, 0);
  }
  res.json(payload);
});

const TASTE_QUERY_MAP = {
  'Bollywood Romantic': [
    'arijit singh atif aslam bollywood romantic songs',
    'vishal mishra jubin nautiyal hindi love hits',
    'pritam mithoon soulful bollywood romantic',
  ],
  'Punjabi Hits': [
    'karan aujla diljit dosanjh punjabi hits',
    'shubh ap dhillon cheema y punjabi songs',
    'parmish verma dhanda nyoliwala punjabi haryanvi hits',
  ],
  'Late Night Chill': [
    'late night drive aesthetic chill hindi songs',
    'midnight chill english r&b vibe songs',
    'soft indie hindi night drive songs',
  ],
  'DHH / Hip-Hop': [
    'seedhe maut krsna indian hip hop',
    'divine raftaar hanumankind desi hip hop',
    'mc stan talha anjum dhh hits',
  ],
  '90s / 2000s Bollywood': [
    '2000s bollywood hits kk sonu nigam',
    'shaan mohit chauhan emraan hashmi hits',
    '90s evergreen bollywood romantic hits',
  ],
  'English Pop': [
    'the weeknd billie eilish english pop hits',
    'arctic monkeys lana del rey aesthetic hits',
    'drake post malone global hits',
  ],
  'Bhojpuri Vibes': [
    'pawan singh hit bhojpuri songs',
    'khesari lal yadav trending bhojpuri songs',
    'neelkamal singh bhojpuri hits',
  ],
  'Anime OST': [
    'naruto shippuden opening ending ost',
    'jujutsu kaisen attack on titan ost',
    'demon slayer one piece anime openings',
  ],
  'Lo-Fi & Study': [
    'hindi lofi slowed reverb chill songs',
    'bollywood aesthetic lofi night mix',
    'chillhop lofi study beats',
  ],
  'Phonk / Gym': [
    'phonk gym workout high energy bass songs',
    'hardstyle gym motivation workout music',
    'aggressive workout rap hip hop hits',
  ],
};

app.post('/api/recommendations', async (req, res) => {
  setEdgeCache(res, 0);
  const {
    likedTracks = [],
    recentTracks = [],
    tasteTags = ['Bollywood Romantic', 'Punjabi Hits', 'Late Night Chill'],
    excludeIds = [],
    limit = 21,
  } = req.body || {};

  const targetCount = Math.min(30, Math.max(10, Number(limit) || 21));

  try {
    const radioSeeds = [];
    const seenSeedIds = new Set();

    const pickSeed = (pool) => {
      const candidates = shuffleArray(pool.filter((t) => t?.id && !seenSeedIds.has(t.id)));
      if (candidates[0]) {
        seenSeedIds.add(candidates[0].id);
        radioSeeds.push(candidates[0]);
      }
    };

    pickSeed(recentTracks.slice(0, 10));
    pickSeed(likedTracks.slice(0, 12));
    if (radioSeeds.length < 2) {
      pickSeed([...recentTracks, ...likedTracks]);
    }

    const artistCounts = new Map();
    for (const t of [...recentTracks, ...likedTracks]) {
      const a = cleanArtistName(t.artist);
      if (a && a.toLowerCase() !== 'unknown artist') {
        artistCounts.set(a, (artistCounts.get(a) || 0) + 1);
      }
    }
    const rankedArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 6);
    const chosenArtists = shuffleArray(rankedArtists).slice(0, 2);

    const activeTags = tasteTags.length
      ? tasteTags
      : ['Bollywood Romantic', 'Punjabi Hits'];
    const chosenTags = shuffleArray(activeTags).slice(0, 3);

    const tasks = [];

    for (const seed of radioSeeds) {
      tasks.push(
        fetchYTMusicRadio(seed.id)
          .then((tracks) => ({
            type: 'radio',
            seedTitle: seed.title,
            reason: `BECAUSE YOU PLAYED ${seed.title.toUpperCase()}`,
            tracks: shuffleArray(tracks),
          }))
          .catch(() => ({ type: 'radio', seedTitle: seed.title, reason: '', tracks: [] }))
      );
    }

    for (const artist of chosenArtists) {
      tasks.push(
        searchYouTubeMusic(`${artist} best hit songs`, 14)
          .then((tracks) => ({
            type: 'artist',
            reason: `MORE LIKE ${artist.toUpperCase()}`,
            tracks: shuffleArray(tracks),
          }))
          .catch(() => ({ type: 'artist', reason: '', tracks: [] }))
      );
    }

    for (const tag of chosenTags) {
      const pool = TASTE_QUERY_MAP[tag];
      const q = Array.isArray(pool)
        ? pool[Math.floor(Math.random() * pool.length)]
        : `${tag} best songs`;
      tasks.push(
        searchYouTubeMusic(q, 14)
          .then((tracks) => ({
            type: 'tag',
            reason: `TASTE // ${tag.toUpperCase()}`,
            tracks: shuffleArray(tracks),
          }))
          .catch(() => ({ type: 'tag', reason: '', tracks: [] }))
      );
    }

    const buckets = shuffleArray(await Promise.all(tasks));

    const radioBuckets = buckets.filter((b) => b.type === 'radio' && b.tracks.length > 0);
    const primaryRadio = radioBuckets[0] || null;
    const becauseYouPlayed = primaryRadio
      ? { seedTitle: primaryRadio.seedTitle, tracks: primaryRadio.tracks.slice(0, 8) }
      : null;

    const skipRecentIds = new Set(recentTracks.slice(0, 3).map((t) => t.id));
    const skipPrevShown = new Set(Array.isArray(excludeIds) ? excludeIds : []);
    const addedIds = new Set();
    const forYou = [];

    const maxLen = Math.max(...buckets.map((b) => b.tracks.length), 0);

    // Pass 1: Strictly fresh tracks
    for (let i = 0; i < maxLen && forYou.length < targetCount; i++) {
      for (const b of buckets) {
        const track = b.tracks[i];
        if (
          !track ||
          addedIds.has(track.id) ||
          skipRecentIds.has(track.id) ||
          skipPrevShown.has(track.id)
        ) {
          continue;
        }
        addedIds.add(track.id);
        forYou.push({ ...track, reason: b.reason });
        if (forYou.length >= targetCount) break;
      }
    }

    // Pass 2: Fallback fill if strict exclusion leaves fewer than targetCount
    if (forYou.length < targetCount) {
      for (let i = 0; i < maxLen && forYou.length < targetCount; i++) {
        for (const b of buckets) {
          const track = b.tracks[i];
          if (!track || addedIds.has(track.id) || skipRecentIds.has(track.id)) continue;
          addedIds.add(track.id);
          forYou.push({ ...track, reason: b.reason });
          if (forYou.length >= targetCount) break;
        }
      }
    }

    res.json({ forYou, becauseYouPlayed, topArtists: rankedArtists.slice(0, 2) });
  } catch (err) {
    console.error('Recommendations error:', err.message);
    res.json({ forYou: [], becauseYouPlayed: null, topArtists: [] });
  }
});

app.get('/api/radio', async (req, res) => {
  const { videoId, title = '', artist = '' } = req.query;
  if (!videoId || typeof videoId !== 'string') {
    return res.status(400).json({ error: 'videoId required' });
  }

  try {
    let tracks = await fetchYTMusicRadio(videoId);
    if (tracks.length === 0 && (artist || title)) {
      tracks = (await searchYouTubeMusic(`${artist} ${title}`, 12)).filter(
        (t) => t.id !== videoId
      );
    }
    if (tracks.length) setEdgeCache(res, 1800, 7200);
    else setEdgeCache(res, 0);
    res.json({ tracks });
  } catch (err) {
    console.error('Radio error:', err.message);
    setEdgeCache(res, 0);
    res.json({ tracks: [] });
  }
});

// ---------------- MULTI-POOL ENDLESS EXPLORE ENGINE ----------------
const DISCOVER_QUERY_POOLS = buildDiscoverQueryPools();

app.get('/api/discover', async (req, res) => {
  const mood = req.query.mood || 'trending';
  const limit = Math.min(30, Math.max(10, Number(req.query.limit) || 26));
  const excludeRaw = (req.query.exclude || '').trim();
  const excludeSet = new Set(excludeRaw ? excludeRaw.split(',').filter(Boolean) : []);

  const pool = DISCOVER_QUERY_POOLS[mood] || DISCOVER_QUERY_POOLS.trending;
  const shuffledPool = shuffleArray(pool);

  try {
    // First batch: fetch 3 diverse queries in parallel for instant rich variety
    const firstQueries = shuffledPool.slice(0, 3);
    const firstBuckets = await Promise.all(
      firstQueries.map((q) =>
        searchYouTubeMusic(q, 16)
          .then((list) => shuffleArray(list))
          .catch(() => [])
      )
    );

    const added = new Set();
    const collected = [];

    const mergeBuckets = (buckets) => {
      const maxLen = Math.max(...buckets.map((b) => b.length), 0);
      for (let i = 0; i < maxLen && collected.length < limit; i++) {
        for (const b of buckets) {
          const t = b[i];
          if (!t || added.has(t.id) || excludeSet.has(t.id)) continue;
          added.add(t.id);
          collected.push(t);
          if (collected.length >= limit) break;
        }
      }
    };

    mergeBuckets(firstBuckets);

    // If user clicked "Load More" and excluded many tracks, pull the rest of the pool
    if (collected.length < limit && shuffledPool.length > 3) {
      const restQueries = shuffledPool.slice(3);
      const restBuckets = await Promise.all(
        restQueries.map((q) =>
          searchYouTubeMusic(q, 16)
            .then((list) => shuffleArray(list))
            .catch(() => [])
        )
      );
      mergeBuckets(restBuckets);
    }

    // Endless deep discovery: if still short on Load More, expand via YT Music Radio from a random shown track
    if (collected.length < limit && excludeSet.size > 0) {
      const seedIds = shuffleArray([...excludeSet]).slice(0, 2);
      const radioBuckets = await Promise.all(
        seedIds.map((id) =>
          fetchYTMusicRadio(id)
            .then((list) => shuffleArray(list))
            .catch(() => [])
        )
      );
      mergeBuckets(radioBuckets);
    }

    if (collected.length) setEdgeCache(res, 600, 1800);
    else setEdgeCache(res, 0);
    res.json({ mood, tracks: collected });
  } catch (err) {
    console.error('Discover error:', err.message);
    setEdgeCache(res, 0);
    res.json({ mood, tracks: [] });
  }
});

app.get('/api/lyrics', async (req, res) => {
  const { title = '', artist = '', videoId = '' } = req.query;
  const duration = Number(req.query.duration || 0);
  const cacheKey = videoId || `${String(title).toLowerCase()}|${String(artist).toLowerCase()}`;

  const cached = lyricsCache.get(cacheKey);
  if (cached) {
    setEdgeCache(
      res,
      cached.format === 'none' ? 300 : 86400,
      cached.format === 'none' ? 0 : 604800
    );
    return res.json(cached);
  }

  try {
    const [lrcRes, neteaseRes, ytmRes] = await Promise.all([
      fetchFromLrcLib(title, artist, duration),
      fetchFromNetEase(title, artist, duration),
      fetchFromYTMusicNative(videoId),
    ]);

    const result =
      (neteaseRes?.format === 'yrc' && neteaseRes) ||
      (ytmRes?.format === 'timed' && ytmRes) ||
      (lrcRes?.format === 'lrc' && lrcRes) ||
      (neteaseRes?.format === 'lrc' && neteaseRes) ||
      (ytmRes?.format === 'plain' && ytmRes) ||
      (lrcRes?.format === 'plain' && lrcRes) || {
        format: 'none',
        source: 'None',
      };

    lyricsCache.set(
      cacheKey,
      result,
      result.format === 'none' ? 5 * 60 * 1000 : 24 * 60 * 60 * 1000
    );
    setEdgeCache(
      res,
      result.format === 'none' ? 300 : 86400,
      result.format === 'none' ? 0 : 604800
    );
    res.json(result);
  } catch (err) {
    console.error('Lyrics endpoint error:', err.message);
    setEdgeCache(res, 0);
    res.json({ format: 'none', source: 'None' });
  }
});

async function googleTranslateChunk(lines, mode) {
  const joined = lines.join('\n');
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&dt=rm&q=${encodeURIComponent(
    joined
  )}`;
  const res = await fetchWithTimeout(
    url,
    { headers: { 'User-Agent': YTM_HEADERS['User-Agent'] } },
    4000
  );
  if (!res.ok) throw new Error(`Translate HTTP ${res.status}`);
  const data = await res.json();
  const segments = Array.isArray(data?.[0]) ? data[0] : [];

  if (mode === 'romanize') {
    const rmTuple = segments.find(
      (seg) => Array.isArray(seg) && seg[0] === null && (seg[3] || seg[2])
    );
    const rawRom = (rmTuple?.[3] || rmTuple?.[2] || '').trim();
    if (!rawRom) return lines;
    return rawRom.split('\n').map((s) => s.trim());
  }

  const translated = segments
    .filter((seg) => Array.isArray(seg) && typeof seg[0] === 'string')
    .map((seg) => seg[0])
    .join('');

  return translated.split('\n').map((s) => s.trim());
}

app.post('/api/transform-lyrics', heavyLimiter, async (req, res) => {
  setEdgeCache(res, 0);
  const { lines = [], mode = 'romanize' } = req.body || {};
  if (!Array.isArray(lines) || !lines.length) return res.json({ lines: [] });
  if (mode !== 'romanize' && mode !== 'translate') {
    return res.status(400).json({ error: 'Invalid mode' });
  }

  const safeLines = lines.slice(0, 250).map((l) => (typeof l === 'string' ? l : ''));
  const cacheKey = hashTransformKey(mode, safeLines);
  const cached = lyricsTransformCache.get(cacheKey);
  if (cached) return res.json({ lines: cached });

  try {
    const output = [];
    const batchSize = 14;

    for (let i = 0; i < safeLines.length; i += batchSize) {
      const chunk = safeLines.slice(i, i + batchSize);
      try {
        const result = await googleTranslateChunk(chunk, mode);
        if (result.length === chunk.length) {
          output.push(...result.map((r, idx) => r || chunk[idx]));
        } else {
          const singles = await Promise.all(
            chunk.map((line) =>
              googleTranslateChunk([line], mode)
                .then((r) => r.join(' ').trim() || line)
                .catch(() => line)
            )
          );
          output.push(...singles);
        }
      } catch {
        output.push(...chunk);
      }
    }

    lyricsTransformCache.set(cacheKey, output);
    res.json({ lines: output });
  } catch (err) {
    console.error('Lyrics transform error:', err.message);
    res.json({ lines: safeLines });
  }
});

// Cached Multi-Fallback Cover Proxy (SSRF-safe allowlist + CDN caching)
app.get('/api/thumbnail', async (req, res) => {
  const imageUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const vid = typeof req.query.vid === 'string' ? req.query.vid : '';
  const cacheKey = `${vid}|${imageUrl}`;

  const cached = thumbCache.get(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
    return res.send(cached.buffer);
  }

  const candidates = [];
  if (imageUrl && isAllowedThumbnailUrl(imageUrl)) {
    const parsed = new URL(imageUrl);
    const h = parsed.hostname.toLowerCase();
    if (
      (h === 'googleusercontent.com' || h.endsWith('.googleusercontent.com')) &&
      /=w\d+-h\d+/.test(imageUrl)
    ) {
      candidates.push(imageUrl.replace(/=w\d+-h\d+.*$/, '=w544-h544-l90-rj'));
    }
    candidates.push(imageUrl);
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
    candidates.push(`https://i.ytimg.com/vi/${vid}/sddefault.jpg`);
    candidates.push(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
  }

  if (!candidates.length) {
    setEdgeCache(res, 0);
    return res.status(400).send('Invalid thumbnail parameters');
  }

  for (const target of candidates) {
    try {
      if (!isAllowedThumbnailUrl(target)) continue;
      const response = await fetchWithTimeout(
        target,
        { headers: { 'User-Agent': YTM_HEADERS['User-Agent'] } },
        3500
      );
      if (!response.ok) continue;
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) continue;

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength < 500 || arrayBuffer.byteLength > 5 * 1024 * 1024) continue;

      const buffer = Buffer.from(arrayBuffer);
      thumbCache.set(cacheKey, { buffer, contentType });

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
      return res.send(buffer);
    } catch {}
  }

  setEdgeCache(res, 60);
  res.status(404).send('Thumbnail unavailable');
});

app.get('/', (req, res) => res.json({ status: 'ok', app: 'Lumen API' }));

app.use((err, req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  console.error('Unhandled API error:', err?.message || err);
  res.status(500).json({ error: 'Internal Server Error' });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Lumen Endless Engine running at http://localhost:${PORT}`);
  });
}

module.exports = app;
