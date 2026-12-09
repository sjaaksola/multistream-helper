import { randomUUID } from 'node:crypto';
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';

async function json(url, signal, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
  if (!response.ok) throw new Error(`Chat connection returned HTTP ${response.status}.`);
  return response.json();
}

// Stay connected until the source closes or its channel is turned off.
function listenSocket(url, signal, { open, receive }) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const socket = new WebSocket(url);
    let watchdog;
    function arm(timeout) {
      clearTimeout(watchdog);
      watchdog = setTimeout(close, timeout);
    }
    function close() {
      if (socket.readyState < WebSocket.CLOSING) socket.close();
    }
    function send(data) {
      if (socket.readyState === WebSocket.OPEN) socket.send(data);
    }
    arm(20_000);
    signal.addEventListener('abort', close, { once: true });
    socket.addEventListener('open', () => open?.(send));
    socket.addEventListener('message', ({ data }) => {
      arm(360_000);
      if (typeof data === 'string') receive(data, send, close);
    });
    socket.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      clearTimeout(watchdog);
      resolve();
    });
    socket.addEventListener('error', () => {
      close();
      reject(new Error('Chat WebSocket unavailable.'));
    });
  });
}

export function listenTwitchChat(channel, account, signal, online, message) {
  if (!/^[a-z\d_]{1,25}$/i.test(account.login) || !/^[a-z\d]+$/i.test(account.accessToken)) {
    throw new Error('Invalid Twitch chat credentials.');
  }
  return listenSocket('wss://irc-ws.chat.twitch.tv:443', signal, {
    open(send) {
      send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      send(`PASS oauth:${account.accessToken}`);
      send(`NICK ${account.login}`);
      send(`JOIN #${channel}`);
    },
    receive(data, send, close) {
      for (const line of data.split('\r\n')) {
        if (line.startsWith('PING ')) send(`PONG ${line.slice(5)}`);
        if (/^(?::\S+ )?RECONNECT\b/.test(line)) close();
        if (line.includes(' NOTICE * :Login authentication failed')) close();
        if (line.includes(` 366 ${account.login} #${channel} `)) online();
        const chat = /^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #(\w+) :(.+)$/.exec(line);
        if (chat?.[3] === channel) {
          const tags = Object.fromEntries((chat[1] ?? '').split(';').map(tag => tag.split('=', 2)));
          const badges = (tags.badges ?? '').split(',').map(badge => badge.split('/')[0]);
          message({ comment: chat[4], username: chat[2], nickname: tags['display-name'], id: tags.id,
            userId: tags['user-id'], channelId: tags['room-id'], roles: {
              moderator: tags.mod === '1' || badges.includes('moderator') || badges.includes('broadcaster'),
              fan: tags.subscriber === '1' || badges.includes('subscriber') || badges.includes('founder')
            } });
        }
      }
    }
  });
}

export async function listenKickChat(channel, signal, online, message) {
  const room = await json(`https://kick.com/api/v2/channels/${channel}`, signal);
  const id = room.chatroom?.id;
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('Kick did not return a chatroom.');
  const connection = await json('https://web.kick.com/api/v1/realtime/connection', signal, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client: { id: randomUUID(), type: 'web' }, capabilities: { accepted_providers: [{ provider: 'pusher' }] } })
  });
  const credentials = connection.data?.connections?.find(item => item.provider === 'pusher')?.credentials;
  if (!/^[a-z0-9]{5,40}$/i.test(credentials?.app_key ?? '') || !/^[a-z0-9]{2,12}$/i.test(credentials?.cluster ?? '')) {
    throw new Error('Kick public chat connection unavailable.');
  }
  const feed = `chatrooms.${id}.v2`;
  await listenSocket(`wss://ws-${credentials.cluster}.pusher.com/app/${credentials.app_key}?protocol=7&client=js&version=8.4.0`, signal, {
    receive(frame, send, close) {
      let payload;
      try { payload = JSON.parse(frame); } catch { return; }
      if (payload?.event === 'pusher:connection_established') {
        send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: feed } }));
      } else if (payload?.event === 'pusher:ping') send('{"event":"pusher:pong","data":{}}');
      else if (payload?.event === 'pusher:error' || payload?.event === 'pusher:subscription_error') close();
      else if (payload?.channel === feed && payload.event === 'pusher_internal:subscription_succeeded') online();
      else if (payload?.channel === feed && payload.event === 'App\\Events\\ChatMessageEvent') {
        let chat;
        try { chat = typeof payload.data === 'string' ? JSON.parse(payload.data) : payload.data; } catch { return; }
        const badges = Array.isArray(chat?.sender?.identity?.badges) ? chat.sender.identity.badges.map(badge => badge?.type) : [];
        message({ comment: chat?.content, username: chat?.sender?.slug ?? chat?.sender?.username,
          nickname: chat?.sender?.username, id: chat?.id, roles: {
            moderator: badges.includes('moderator') || badges.includes('broadcaster'),
            fan: badges.includes('subscriber') || badges.includes('founder'),
            follower: chat?.sender?.is_follower === true || badges.includes('follower')
          } });
      }
    }
  });
}

export async function listenTikTokChat(channel, signal, online, message) {
  signal.throwIfAborted();
  // Skip the initial chat backlog so starting TTS does not read old messages.
  const connection = new TikTokLiveConnection(channel, { processInitialData: false });
  let connected = false;
  const { promise, resolve } = Promise.withResolvers();
  const abort = () => resolve();
  connection.on(ControlEvent.ERROR, () => {});
  connection.once(ControlEvent.DISCONNECTED, resolve);
  connection.on(WebcastEvent.CHAT, chat => message({ comment: chat.content, username: chat.user?.uniqueId,
    nickname: chat.user?.nickname, id: chat.common?.msgId, roles: {
      moderator: chat.userIdentity?.isModeratorOfAnchor === true || chat.userIdentity?.isAnchor === true,
      fan: chat.userIdentity?.isSubscriberOfAnchor === true,
      follower: chat.userIdentity?.isFollowerOfAnchor === true || chat.userIdentity?.isMutualFollowingWithAnchor === true
    } }));
  signal.addEventListener('abort', abort, { once: true });
  try {
    await connection.connect();
    connected = true;
    if (!signal.aborted) online();
    await promise;
  } finally {
    signal.removeEventListener('abort', abort);
    if (connected) await connection.disconnect().catch(() => {});
  }
}
