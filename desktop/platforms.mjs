import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createPublicReader, publicChannel } from '../public-viewers.mjs';

const oauth = {
  twitch: { authorize: 'https://id.twitch.tv/oauth2/authorize', token: 'https://id.twitch.tv/oauth2/token', scope: '', host: 'localhost', port: 8788 },
  kick: { authorize: 'https://id.kick.com/oauth/authorize', token: 'https://id.kick.com/oauth/token', scope: 'user:read channel:read', host: 'localhost', port: 8788 },
  youtube: { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/youtube.readonly', host: '127.0.0.1', port: 0 }
};

function apiUrl(base, params = {}) {
  const result = new URL(base);
  for (const [key, value] of Object.entries(params)) result.searchParams.set(key, value);
  return result;
}

async function json(url, options = {}, signal) {
  const timeout = AbortSignal.timeout(10_000);
  const response = await fetch(url, { ...options, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok) {
    const error = new Error(`The platform returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function authorized(url, token, headers = {}, signal) {
  return json(url, { headers: { Authorization: `Bearer ${token}`, ...headers } }, signal);
}

function tokenRequest(provider, account, params, signal) {
  const body = new URLSearchParams({ client_id: account.clientId, ...params });
  if (account.clientSecret) body.set('client_secret', account.clientSecret);
  return json(oauth[provider].token, { method: 'POST', body }, signal);
}

function setTokens(account, result) {
  if (typeof result.access_token !== 'string' || !result.access_token) throw new Error('The platform did not return an access token.');
  account.accessToken = result.access_token;
  account.refreshToken = result.refresh_token || account.refreshToken;
  account.expiresAt = Date.now() + Number(result.expires_in || 3600) * 1000;
}

/**
 * Open sign-in in the user's browser and wait for the local OAuth callback.
 * Return the authorization code, verifier, and redirect URL for the token exchange.
 */
async function receiveCode(provider, account, openBrowser, signal, scope = oauth[provider].scope) {
  const settings = oauth[provider];
  // Bind the browser callback and token exchange to this authorization attempt.
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const path = `/oauth/${provider}`;
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(180_000)]);
  const { promise: result, resolve, reject } = Promise.withResolvers();
  const cancel = () => reject(new Error(signal.aborted ? 'Sign-in canceled.' : 'Sign-in timed out.'));
  result.catch(() => {});
  const server = createServer((request, response) => {
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (request.method !== 'GET' || !request.url.startsWith(`${path}?`)) {
      response.writeHead(400).end('Invalid sign-in callback.');
      return;
    }
    const url = new URL(request.url, 'http://localhost');
    if (url.searchParams.get('state') !== state) {
      response.writeHead(400).end('Invalid sign-in callback.');
      return;
    }
    const code = url.searchParams.get('code');
    if (!code || url.searchParams.has('error')) {
      response.writeHead(400).end('Sign-in was declined. Return to Multistream Helper.');
      reject(new Error('Sign-in was declined.'));
      return;
    }
    response.end('Sign-in response received. You can close this tab and return to Multistream Helper.');
    resolve(code);
  });
  try {
    await new Promise((resolveListen, rejectListen) => {
      server.once('error', rejectListen);
      server.listen(settings.port, settings.host, resolveListen);
    });
    timeout.addEventListener('abort', cancel, { once: true });
    if (timeout.aborted) cancel();
    const redirect = `http://${settings.host}:${server.address().port}${path}`;
    const args = provider === 'youtube' ? { access_type: 'offline', prompt: 'consent select_account' }
      : provider === 'twitch' && scope.includes('moderator:read:followers') ? { force_verify: 'true' } : {};
    if (!timeout.aborted) {
      await openBrowser(apiUrl(settings.authorize, {
        response_type: 'code', client_id: account.clientId, redirect_uri: redirect, state,
        code_challenge: challenge, code_challenge_method: 'S256', scope, ...args
      }).href);
    }
    return { code: await result, verifier, redirect };
  } finally {
    timeout.removeEventListener('abort', cancel);
    server.close();
  }
}

async function checkTwitch(account, signal) {
  const result = await json('https://id.twitch.tv/oauth2/validate',
    { headers: { Authorization: `OAuth ${account.accessToken}` } }, signal);
  if (result.client_id !== account.clientId || !result.user_id || !result.login) throw new Error('Twitch did not identify a user account.');
  return result;
}

export async function connectTwitchChat(clientId, openBrowser, signal, readFollowers = false) {
  if (!validTwitchClientId(clientId)) throw new Error('Invalid Twitch Client ID.');
  const account = { clientId: clientId.trim() };
  const scope = readFollowers ? 'chat:read moderator:read:followers' : 'chat:read';
  const { code, verifier, redirect } = await receiveCode('twitch', account, openBrowser, signal, scope);
  setTokens(account, await tokenRequest('twitch', account, {
    grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect
  }, signal));
  const user = await checkTwitch(account, signal);
  if (!user.scopes?.includes('chat:read')) throw new Error('Twitch chat read access was not granted.');
  return { ...account, login: user.login, canReadFollowers: user.scopes?.includes('moderator:read:followers') };
}

export function validTwitchClientId(value) {
  return typeof value === 'string' && /^[a-z0-9]{20,64}$/i.test(value.trim());
}

export async function validateTwitchChat(account, signal) {
  let credentials = account;
  if (account.expiresAt <= Date.now() + 60_000 && account.refreshToken) {
    credentials = { ...account };
    setTokens(credentials, await tokenRequest('twitch', credentials, {
      grant_type: 'refresh_token', refresh_token: credentials.refreshToken
    }, signal));
  }
  const user = await checkTwitch(credentials, signal);
  if (user.login !== credentials.login || !user.scopes?.includes('chat:read')) {
    throw Object.assign(new Error('Twitch chat authorization has changed.'), { status: 401 });
  }
  const canReadFollowers = user.scopes?.includes('moderator:read:followers');
  return canReadFollowers === credentials.canReadFollowers ? credentials : { ...credentials, canReadFollowers };
}

export async function followsTwitchChannel(account, channelId, userId, signal) {
  if (!account?.canReadFollowers || !/^\d+$/.test(channelId ?? '') || !/^\d+$/.test(userId ?? '')) return false;
  const url = apiUrl('https://api.twitch.tv/helix/channels/followers', { broadcaster_id: channelId, user_id: userId });
  const result = await authorized(url, account.accessToken, { 'Client-Id': account.clientId },
    AbortSignal.any([signal, AbortSignal.timeout(2500)]));
  return result.data?.some(item => item.user_id === userId) === true;
}

const youtubeApi = 'https://www.googleapis.com/youtube/v3';
const facebookApi = 'https://graph.facebook.com/v27.0';

export async function connectAccount(provider, inputs, openBrowser, signal) {
  const input = key => typeof inputs[key] === 'string' ? inputs[key].trim() : '';
  if (['twitch', 'kick', 'tiktok'].includes(provider)) {
    return publicChannel(provider, input('handle'));
  }
  if (provider === 'facebook') {
    const pageId = input('pageId');
    const accessToken = input('pageToken');
    if (!/^\d+$/.test(pageId) || !accessToken) throw new Error('Enter a Facebook Page ID and Page access token.');
    const result = await authorized(apiUrl(`${facebookApi}/${pageId}`, { fields: 'id,name' }), accessToken, {}, signal);
    if (result.id !== pageId || !result.name) throw new Error('Facebook did not identify this Page.');
    return { label: result.name, pageId, accessToken };
  }
  if (provider !== 'youtube') throw new Error('Unknown platform.');
  const account = { clientId: input('clientId'), clientSecret: input('clientSecret') };
  if (!account.clientId || !account.clientSecret) throw new Error('Enter the developer app credentials.');

  const { code, verifier, redirect } = await receiveCode(provider, account, openBrowser, signal);
  setTokens(account, await tokenRequest(provider, account, {
    grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect
  }, signal));
  const channels = await authorized(apiUrl(`${youtubeApi}/channels`, { part: 'snippet', mine: true }), account.accessToken, {}, signal);
  const channel = channels.items?.[0];
  if (!channel?.id || !channel.snippet?.title) throw new Error('YouTube did not identify a channel.');
  return { ...account, label: channel.snippet.title, userId: channel.id };
}

function count(value) {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function summedCounts(values) {
  const numbers = values.map(count);
  return numbers.includes(null) ? null : count(numbers.reduce((total, value) => total + value, 0));
}

export function createAccountReader(provider, account, onTokenChange) {
  if (account.handle) return createPublicReader(provider, account.handle);
  let twitchValidatedAt = 0;
  async function get(url, headers) {
    if (oauth[provider] && Date.now() >= account.expiresAt - 60_000) {
      if (!account.refreshToken) throw new Error('Reconnect the account to continue.');
      setTokens(account, await tokenRequest(provider, account, { grant_type: 'refresh_token', refresh_token: account.refreshToken }));
      await onTokenChange(account);
    }
    return authorized(url, account.accessToken, headers);
  }
  return async () => {
    try {
      if (provider === 'twitch') {
        if (Date.now() - twitchValidatedAt >= 3_600_000 && Date.now() < account.expiresAt - 60_000) {
          await checkTwitch(account);
          twitchValidatedAt = Date.now();
        }
        const streams = await get(apiUrl('https://api.twitch.tv/helix/streams', { user_id: account.userId }), { 'Client-Id': account.clientId });
        if (!Array.isArray(streams.data)) throw new Error('Invalid Twitch response.');
        return { live: Boolean(streams.data.length), viewers: streams.data.length ? count(streams.data[0].viewer_count) : 0 };
      }
      if (provider === 'kick') {
        const channel = (await get(apiUrl('https://api.kick.com/public/v1/channels', { broadcaster_user_id: account.userId }))).data?.[0];
        const live = channel?.stream?.is_live;
        if (typeof live !== 'boolean') throw new Error('Kick did not return a channel status.');
        return { live, viewers: live ? count(channel.stream.viewer_count) : 0 };
      }
      if (provider === 'facebook') {
        const videos = await get(apiUrl(`${facebookApi}/${account.pageId}/live_videos`, { broadcast_status: '["LIVE"]', fields: 'status,live_views' }));
        if (!Array.isArray(videos.data)) throw new Error('Invalid Facebook response.');
        const live = videos.data.filter(video => video.status === 'LIVE' || video.status === 'LIVE_NOW');
        return { live: Boolean(live.length), viewers: summedCounts(live.map(video => video.live_views)) };
      }
      const { items } = await get(apiUrl(`${youtubeApi}/liveBroadcasts`, { part: 'id,snippet', broadcastStatus: 'active', broadcastType: 'all', maxResults: 50 }));
      if (!Array.isArray(items)) throw new Error('Invalid YouTube response.');
      const active = items.filter(item => item.snippet?.channelId === account.userId);
      if (!active.length) return { live: false, viewers: 0 };
      const { items: videos } = await get(apiUrl(`${youtubeApi}/videos`, { part: 'liveStreamingDetails', id: active.map(item => item.id).join(',') }));
      return {
        live: true,
        viewers: summedCounts(active.map(item => videos?.find(video => video.id === item.id)?.liveStreamingDetails?.concurrentViewers))
      };
    } catch (error) {
      if (error.status === 401 && oauth[provider]) account.expiresAt = 0;
      throw error;
    }
  };
}
