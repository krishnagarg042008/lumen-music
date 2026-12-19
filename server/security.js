const crypto = require('crypto');

const ALLOWED_THUMB_DOMAINS = [
  'googleusercontent.com',
  'ytimg.com',
  'youtube.com',
  'ggpht.com',
];

const YOUTUBE_HOSTNAMES = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

function isAllowedThumbnailUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_THUMB_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

function classifyPlaylistUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (YOUTUBE_HOSTNAMES.has(host)) return 'youtube';
    if (host === 'open.spotify.com') return 'spotify';
    if (host === 'music.apple.com') return 'apple';
    return null;
  } catch {
    return null;
  }
}

function buildProxiedThumbPath(rawUrl, videoId, publicUrl = '') {
  const params = new URLSearchParams();
  if (videoId) params.set('vid', videoId);
  if (rawUrl) params.set('url', rawUrl);
  const base = (publicUrl || '').trim().replace(/\/$/, '');
  return `${base}/api/thumbnail?${params.toString()}`;
}

function isAllowedOrigin(origin, requestHost = '', env = process.env) {
  if (!origin) return true;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const originHost = parsed.host.toLowerCase();
  const originHostname = parsed.hostname.toLowerCase();

  if (requestHost && originHost === String(requestHost).toLowerCase()) {
    return true;
  }
  if (originHostname === 'localhost' || originHostname === '127.0.0.1') {
    return true;
  }

  const envHosts = [
    env.VERCEL_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter(Boolean)
    .map((h) => h.trim().toLowerCase());
  if (envHosts.includes(originHostname)) return true;

  const envOrigins = [
    env.PUBLIC_URL,
    env.RENDER_EXTERNAL_URL,
    ...(env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : []),
  ]
    .map((entry) => (entry || '').trim().replace(/\/$/, '').toLowerCase())
    .filter(Boolean);

  if (envOrigins.includes(origin.replace(/\/$/, '').toLowerCase())) {
    return true;
  }

  return false;
}

function hashTransformKey(mode, lines) {
  return crypto
    .createHash('sha256')
    .update(`${mode}\n${JSON.stringify(lines)}`)
    .digest('hex');
}

function setEdgeCache(res, sMaxAge, staleWhileRevalidate = 0) {
  if (sMaxAge <= 0) {
    res.setHeader('Cache-Control', 'no-store');
    return;
  }
  const parts = ['public', `s-maxage=${Math.floor(sMaxAge)}`];
  if (staleWhileRevalidate > 0) {
    parts.push(`stale-while-revalidate=${Math.floor(staleWhileRevalidate)}`);
  }
  res.setHeader('Cache-Control', parts.join(', '));
}

function createRateLimiter({ windowMs = 60 * 1000, max = 120, maxEntries = 2000 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
      req.socket?.remoteAddress ||
      'unknown';

    let entry = hits.get(ip);
    if (!entry || now > entry.resetAt) {
      if (hits.size >= maxEntries) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
      entry = { count: 0, resetAt: now + windowMs };
    }

    entry.count += 1;
    hits.set(ip, entry);

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
      });
    }

    next();
  };
}

function buildDiscoverQueryPools(year = new Date().getFullYear()) {
  const prevYear = year - 1;
  return {
    trending: [
      `top hindi viral trending songs ${year}`,
      `trending punjabi hit songs ${year}`,
      'instagram reels viral hindi punjabi songs',
      `top global english pop hits ${year}`,
      `new bollywood blockbuster hit songs ${year}`,
      `indian indie pop viral songs ${year}`,
    ],
    latenight: [
      'late night drive aesthetic chill hindi songs',
      'midnight romantic bollywood calm songs',
      'late night english r&b chill vibes',
      'arijit singh atif aslam soulful night hits',
      'chill punjabi night drive aesthetic songs',
      'anuv jain prateek kuhad indie night songs',
    ],
    bollywood: [
      'best bollywood romantic hits arijit singh',
      '2000s bollywood evergreen hits kk pritam',
      'shreya ghoshal sonu nigam bollywood hits',
      `new bollywood hit songs ${prevYear} ${year}`,
      'emraan hashmi mohit chauhan bollywood classics',
      'bollywood heartbreak soulful sad hits',
    ],
    punjabi: [
      'karan aujla diljit dosanjh top punjabi hits',
      'shubh ap dhillon cheema y punjabi songs',
      'sidhu moose wala parmish verma punjabi hits',
      `new punjabi trending songs ${year}`,
      'dhanda nyoliwala haryanvi punjabi bangers',
      'punjabi romantic chill hit songs',
    ],
    lofi: [
      'hindi lofi slowed reverb chill songs',
      'bollywood aesthetic lofi night mix',
      'punjabi lofi chill slowed reverb',
      '90s bollywood lofi chill remix',
      'study chillhop instrumental lofi beats',
      'rainy night hindi lofi songs',
    ],
    hype: [
      'phonk gym workout high energy bass songs',
      'indian hip hop dhh seedhe maut krsna divine',
      'high energy punjabi gym workout songs',
      'hype english rap travis scott metro boomin',
      'bollywood party dance club bangers',
      'hard workout motivation rap bass songs',
    ],
  };
}

module.exports = {
  isAllowedThumbnailUrl,
  classifyPlaylistUrl,
  buildProxiedThumbPath,
  isAllowedOrigin,
  hashTransformKey,
  setEdgeCache,
  createRateLimiter,
  buildDiscoverQueryPools,
};
