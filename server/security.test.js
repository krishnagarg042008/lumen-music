const test = require('node:test');
const assert = require('node:assert/strict');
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

test('isAllowedThumbnailUrl permits exact and subdomain Google/YouTube HTTPS hosts only', () => {
  assert.equal(isAllowedThumbnailUrl('https://i.ytimg.com/vi/abc12345678/hqdefault.jpg'), true);
  assert.equal(isAllowedThumbnailUrl('https://lh3.googleusercontent.com/test=w544-h544'), true);
  assert.equal(isAllowedThumbnailUrl('https://yt3.ggpht.com/abc'), true);
  assert.equal(isAllowedThumbnailUrl('https://youtube.com/img.png'), true);

  assert.equal(isAllowedThumbnailUrl('https://evilgoogleusercontent.com/a.jpg'), false);
  assert.equal(isAllowedThumbnailUrl('https://evilytimg.com/a.jpg'), false);
  assert.equal(isAllowedThumbnailUrl('http://i.ytimg.com/vi/abc12345678/hqdefault.jpg'), false);
  assert.equal(isAllowedThumbnailUrl('https://user:pass@i.ytimg.com/a.jpg'), false);
  assert.equal(isAllowedThumbnailUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedThumbnailUrl('not-a-url'), false);
});

test('classifyPlaylistUrl validates hostname strictly and rejects spoofed query strings', () => {
  assert.equal(classifyPlaylistUrl('https://open.spotify.com/playlist/12345'), 'spotify');
  assert.equal(classifyPlaylistUrl('https://music.apple.com/in/playlist/abc/pl.u-1'), 'apple');
  assert.equal(classifyPlaylistUrl('https://music.youtube.com/playlist?list=PL123'), 'youtube');
  assert.equal(classifyPlaylistUrl('https://www.youtube.com/playlist?list=PL123'), 'youtube');
  assert.equal(classifyPlaylistUrl('https://youtu.be/abc12345678'), 'youtube');

  assert.equal(classifyPlaylistUrl('https://evil.com/?ref=music.apple.com'), null);
  assert.equal(classifyPlaylistUrl('https://evil.com/?ref=open.spotify.com'), null);
  assert.equal(classifyPlaylistUrl('http://169.254.169.254/?music.apple.com'), null);
  assert.equal(classifyPlaylistUrl('http://open.spotify.com/playlist/12345'), null);
  assert.equal(classifyPlaylistUrl('https://user@open.spotify.com/playlist/12345'), null);
});

test('buildProxiedThumbPath returns relative path by default and respects explicit publicUrl', () => {
  assert.equal(
    buildProxiedThumbPath('https://i.ytimg.com/a.jpg', 'abc12345678'),
    '/api/thumbnail?vid=abc12345678&url=https%3A%2F%2Fi.ytimg.com%2Fa.jpg'
  );
  assert.equal(
    buildProxiedThumbPath('', 'abc12345678', 'https://api.example.com/'),
    'https://api.example.com/api/thumbnail?vid=abc12345678'
  );
});

test('isAllowedOrigin enforces same-origin, localhost, Vercel hosts, and ALLOWED_ORIGINS', () => {
  const env = {
    VERCEL_URL: 'lumen-abc123.vercel.app',
    VERCEL_PROJECT_PRODUCTION_URL: 'lumen-music.vercel.app',
    ALLOWED_ORIGINS: 'https://custom.domain.com',
  };

  assert.equal(isAllowedOrigin(undefined, 'lumen-music.vercel.app', env), true);
  assert.equal(isAllowedOrigin('https://lumen-music.vercel.app', 'lumen-music.vercel.app', env), true);
  assert.equal(isAllowedOrigin('https://lumen-abc123.vercel.app', 'other.host', env), true);
  assert.equal(isAllowedOrigin('http://localhost:5173', 'localhost:3001', env), true);
  assert.equal(isAllowedOrigin('https://custom.domain.com', 'lumen-music.vercel.app', env), true);

  assert.equal(isAllowedOrigin('https://attacker.example.com', 'lumen-music.vercel.app', env), false);
  assert.equal(isAllowedOrigin('https://random-other.vercel.app', 'lumen-music.vercel.app', env), false);
  assert.equal(isAllowedOrigin('not-a-valid-origin', 'lumen-music.vercel.app', env), false);
});

test('hashTransformKey distinguishes songs sharing first 80 lines', () => {
  const shared = Array.from({ length: 80 }, (_, i) => `line ${i}`);
  const songA = [...shared, 'ending alpha'];
  const songB = [...shared, 'ending beta'];

  assert.notEqual(hashTransformKey('romanize', songA), hashTransformKey('romanize', songB));
  assert.notEqual(hashTransformKey('romanize', songA), hashTransformKey('translate', songA));
  assert.equal(hashTransformKey('romanize', songA), hashTransformKey('romanize', songA));
});

test('setEdgeCache sets proper Cache-Control headers', () => {
  const headers = {};
  const res = { setHeader: (k, v) => { headers[k] = v; } };

  setEdgeCache(res, 600, 1800);
  assert.equal(headers['Cache-Control'], 'public, s-maxage=600, stale-while-revalidate=1800');

  setEdgeCache(res, 300);
  assert.equal(headers['Cache-Control'], 'public, s-maxage=300');

  setEdgeCache(res, 0);
  assert.equal(headers['Cache-Control'], 'no-store');
});

test('createRateLimiter blocks requests exceeding max within window', () => {
  const limiter = createRateLimiter({ windowMs: 10000, max: 2 });
  const req = { headers: { 'x-forwarded-for': '203.0.113.10' }, socket: {} };
  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    out.setHeader = (k, v) => { out.headers[k] = v; };
    out.status = (code) => { out.statusCode = code; return out; };
    out.json = (payload) => { out.body = payload; return out; };
    return out;
  };

  let nextCalls = 0;
  limiter(req, makeRes(), () => { nextCalls += 1; });
  limiter(req, makeRes(), () => { nextCalls += 1; });
  const blockedRes = makeRes();
  limiter(req, blockedRes, () => { nextCalls += 1; });

  assert.equal(nextCalls, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.ok(blockedRes.headers['Retry-After']);
});

test('buildDiscoverQueryPools uses the provided year dynamically', () => {
  const pools2027 = buildDiscoverQueryPools(2027);
  assert.ok(pools2027.trending.some((q) => q.includes('2027')));
  assert.ok(pools2027.bollywood.some((q) => q.includes('2026 2027')));
  assert.ok(!pools2027.trending.some((q) => q.includes('2025')));
});
