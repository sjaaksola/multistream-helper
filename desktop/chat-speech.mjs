import { setTimeout as delay } from 'node:timers/promises';

export const chatAudiences = ['everyone', 'followers', 'fans', 'moderators'];

export function allowsChatSpeech(audience, roles) {
  return audience === 'everyone' || roles?.moderator === true
    || ((audience === 'fans' || audience === 'followers') && roles?.fan === true)
    || (audience === 'followers' && roles?.follower === true);
}

/** Keep one connection per enabled live channel and play eligible messages in arrival order. */
export function createChatSpeech({ connect, speak, changed, accepts = () => true, onMessage = () => {} }) {
  const sessions = new Map();
  const outgoing = [];
  let playing = false;
  let paused = false;
  let playback;
  let speakingPlatform;

  async function drain() {
    if (playing) return;
    playing = true;
    try {
      while (!paused && outgoing.length) {
        const { session, data, received } = outgoing.shift();
        // A message may expire or lose eligibility while it waits for playback.
        if (session.signal.aborted || Date.now() - received > 45_000 || !accepts(session.platform, data)) continue;
        playback = new AbortController();
        speakingPlatform = session.platform;
        const signal = AbortSignal.any([session.signal, playback.signal]);
        try { await speak(session.platform, data, signal, received); }
        catch { /* An audio failure must not stop later messages. */ }
        finally { playback = undefined; speakingPlatform = undefined; }
      }
    } finally { playing = false; }
  }

  function state(session, next) {
    if (session.signal.aborted || session.state === next) return;
    session.state = next;
    changed();
  }

  async function listen(session) {
    let backoff = 3_000;
    const seen = new Set();
    while (!session.signal.aborted) {
      state(session, 'connecting');
      try {
        await connect(session.platform, session.channel, session.signal, () => {
          backoff = 3_000;
          state(session, 'listening');
        }, data => {
          if (session.signal.aborted || typeof data?.comment !== 'string' || !data.comment.trim()) return;
          if (data.id != null) {
            const id = String(data.id);
            if (seen.has(id)) return;
            seen.add(id);
            if (seen.size > 256) seen.delete(seen.values().next().value);
          }
          const received = Date.now();
          // Display chat independently of the speech pause and audience filters.
          onMessage(session.platform, data, received);
          if (paused || !accepts(session.platform, data)) return;
          if (outgoing.length >= 8) outgoing.shift();
          outgoing.push({ session, data, received });
          void drain();
        });
      } catch { /* The status reports a retry without exposing upstream details. */ }
      if (session.signal.aborted) break;
      state(session, 'retrying');
      await delay(backoff, undefined, { signal: session.signal }).catch(() => {});
      backoff = Math.min(backoff * 2, 60_000);
    }
  }

  return {
    state: platform => sessions.get(platform)?.state,
    get paused() { return paused; },
    stopPlatform(platform) {
      for (let index = outgoing.length - 1; index >= 0; index--) {
        if (outgoing[index].session.platform === platform) outgoing.splice(index, 1);
      }
      if (speakingPlatform === platform) playback?.abort();
    },
    pause(value) {
      paused = value;
      if (value) {
        outgoing.length = 0;
        playback?.abort();
      }
      changed();
    },
    sync(platform, channel, live) {
      const current = sessions.get(platform);
      if (current && (current.channel !== channel || live === false)) {
        sessions.delete(platform);
        current.controller.abort();
      }
      if (!channel || live !== true || sessions.has(platform)) return;
      const controller = new AbortController();
      const session = { platform, channel, controller, signal: controller.signal };
      sessions.set(platform, session);
      void listen(session);
    },
    close() {
      for (const session of sessions.values()) session.controller.abort();
      sessions.clear();
      outgoing.length = 0;
    }
  };
}
