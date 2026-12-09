import { createTikTokReader } from './tiktok-viewers.mjs';

const patterns = {
  twitch: /^[a-z\d_]{1,25}$/,
  kick: /^[a-z\d_-]{1,60}$/,
  tiktok: /^[a-z\d_.]{2,24}$/
};

export function publicChannel(platform, value) {
  const handle = typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
  if (!Object.hasOwn(patterns, platform) || !patterns[platform].test(handle)) {
    throw new Error('Enter a valid public channel name.');
  }
  return { handle, label: `@${handle}` };
}

async function request(url) {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!response.ok) {
    const error = new Error(`The public viewer source returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return response;
}

export function viewerPollInterval(platform) {
  return platform === 'twitch' ? 10_000 : 20_000;
}

/**
 * Create a polling function for a public channel, without an OAuth account.
 * The poll reports live status separately from the viewer count so callers can
 * distinguish a confirmed offline stream from an unavailable response.
 */
export function createPublicReader(platform, handle) {
  const channel = publicChannel(platform, handle).handle;
  if (platform === 'tiktok') return createTikTokReader(channel);
  if (platform === 'kick') {
    return async () => {
      const { data: stream } = await (await request(`https://kick.com/api/v2/channels/${channel}/livestream`)).json();
      if (stream === null) return { live: false, viewers: 0 };
      if (!stream?.id) throw new Error('Kick did not return a stream status.');
      return { live: true, viewers: stream.viewers };
    };
  }
  return async () => {
    const result = await (await request(`https://api.ivr.fi/v2/twitch/user?login=${channel}`)).json();
    const account = Array.isArray(result) && result.find(user => user.login?.toLowerCase() === channel);
    if (!account || !Object.hasOwn(account, 'stream')) throw new Error('Twitch did not return this channel.');
    if (account.stream === null) return { live: false, viewers: 0 };
    if (!account.stream?.id) throw new Error('Twitch did not return a stream status.');
    return { live: true, viewers: account.stream.viewersCount };
  };
}
