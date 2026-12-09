import { startOverlay } from './overlay-server.mjs';
import { createPublicReader, viewerPollInterval } from './public-viewers.mjs';

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const env = process.env;
const port = Number(env.VIEWER_PORT || 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid VIEWER_PORT');

async function fetchJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8_000) });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function parseCount(value) {
  const count = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

function createAppClient(tokenUrl, id, secret, headers = {}) {
  let token;
  let expiresAt = 0;
  return async url => {
    if (Date.now() >= expiresAt) {
      const result = await fetchJson(tokenUrl, {
        method: 'POST',
        body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' })
      });
      const expiresIn = Number(result.expires_in);
      if (typeof result.access_token !== 'string' || !result.access_token || !(expiresIn > 0) || !Number.isFinite(expiresIn)) {
        throw new Error('Invalid app token response');
      }
      token = result.access_token;
      expiresAt = Date.now() + Math.max(0, expiresIn - 60) * 1000;
    }
    try {
      return await fetchJson(url, { headers: { ...headers, Authorization: `Bearer ${token}` } });
    } catch (error) {
      if (error.status === 401) expiresAt = 0;
      throw error;
    }
  };
}

const providers = new Map();
function register(name, read, required = []) {
  const missing = required.filter(key => !env[key]);
  if (missing.length) {
    console.warn(`${name}: configure ${missing.join(', ')} in .env`);
    read = async () => null;
  }
  providers.set(name, { read, count: null, nextPoll: 0, pending: false });
}

if (env.TWITCH_CHANNEL && env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET) {
  const url = new URL('https://api.twitch.tv/helix/streams');
  url.searchParams.set('user_login', env.TWITCH_CHANNEL);
  const get = createAppClient('https://id.twitch.tv/oauth2/token',
    env.TWITCH_CLIENT_ID, env.TWITCH_CLIENT_SECRET, { 'Client-Id': env.TWITCH_CLIENT_ID });
  register('twitch', async () => {
    const result = await get(url);
    if (!Array.isArray(result.data)) throw new Error('Invalid streams response');
    return result.data.length === 0 ? 0 : result.data[0]?.viewer_count;
  }, ['TWITCH_CLIENT_ID', 'TWITCH_CLIENT_SECRET']);
} else if (env.TWITCH_CHANNEL) {
  const read = createPublicReader('twitch', env.TWITCH_CHANNEL);
  register('twitch', async () => (await read()).viewers);
}

if (env.KICK_CHANNEL && env.KICK_CLIENT_ID && env.KICK_CLIENT_SECRET) {
  const url = new URL('https://api.kick.com/public/v1/channels');
  url.searchParams.set('slug', env.KICK_CHANNEL);
  const get = createAppClient('https://id.kick.com/oauth/token', env.KICK_CLIENT_ID, env.KICK_CLIENT_SECRET);
  register('kick', async () => {
    const stream = (await get(url)).data?.[0]?.stream;
    if (stream?.is_live === false) return 0;
    return stream?.is_live === true ? stream.viewer_count : null;
  }, ['KICK_CLIENT_ID', 'KICK_CLIENT_SECRET']);
} else if (env.KICK_CHANNEL) {
  const read = createPublicReader('kick', env.KICK_CHANNEL);
  register('kick', async () => (await read()).viewers);
}

if (env.YOUTUBE_VIDEO_ID) {
  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'liveStreamingDetails');
  url.searchParams.set('id', env.YOUTUBE_VIDEO_ID);
  register('youtube', async () => {
    const result = await fetchJson(url, { headers: { 'X-Goog-Api-Key': env.YOUTUBE_API_KEY } });
    const video = result.items?.[0];
    if (!video) return null;
    const live = video.liveStreamingDetails;
    if (!live?.actualStartTime || live.actualEndTime) return 0;
    return live.concurrentViewers;
  }, ['YOUTUBE_API_KEY']);
}

if (env.FACEBOOK_LIVE_VIDEO_ID) {
  const url = new URL(`https://graph.facebook.com/v27.0/${encodeURIComponent(env.FACEBOOK_LIVE_VIDEO_ID)}`);
  url.searchParams.set('fields', 'status,live_views');
  register('facebook', async () => {
    const video = await fetchJson(url, { headers: { Authorization: `Bearer ${env.FACEBOOK_PAGE_ACCESS_TOKEN}` } });
    if (video.status === 'LIVE' || video.status === 'LIVE_NOW') return video.live_views;
    return typeof video.status === 'string' ? 0 : null;
  }, ['FACEBOOK_PAGE_ACCESS_TOKEN']);
}

if (env.TIKTOK_USERNAME) {
  const readTikTok = createPublicReader('tiktok', env.TIKTOK_USERNAME);
  register('tiktok', async () => (await readTikTok()).viewers);
}

async function refresh(name, provider) {
  provider.pending = true;
  try {
    provider.count = parseCount(await provider.read());
  } catch (error) {
    provider.count = null;
    // Keep upstream response bodies, URLs and credentials out of the logs.
    console.warn(`${name}: viewer count unavailable${error.status ? ` (HTTP ${error.status})` : ''}`);
  } finally {
    provider.nextPoll = Date.now() + viewerPollInterval(name);
    provider.pending = false;
  }
}

const { url } = await startOverlay({
  port,
  getSnapshot() {
    // Return cached counts immediately. An OBS request starts any polls that are due.
    const snapshot = {};
    for (const [name, provider] of providers) {
      if (!provider.pending && Date.now() >= provider.nextPoll) void refresh(name, provider);
      snapshot[name] = provider.count;
    }
    return snapshot;
  }
});
console.log(`OBS Browser Source: ${url}`);
console.log(`Configured platforms: ${Array.from(providers.keys()).join(', ') || 'none'}`);
