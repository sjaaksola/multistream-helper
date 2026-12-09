import { platformIcon } from './platform-icons.mjs';

const preview = new URLSearchParams(location.search).has('preview');
document.body.classList.toggle('desktop-preview', preview);
const list = document.getElementById('chat-list');
const empty = document.getElementById('chat-empty');
const emoji = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u20E3]/u;
const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
let previous;
let expiryTimer;

function displayText(text, showEmojis) {
  const content = text.replace(/\[emote:\d+:([^\]]+)\]/gi, (_, name) => showEmojis ? name : '');
  if (showEmojis) return content;
  return Array.from(segments.segment(content), ({ segment }) => emoji.test(segment) ? '' : segment).join('').trim();
}

function render(snapshot) {
  clearTimeout(expiryTimer);
  const { messages, style, language } = snapshot;
  const newestFirst = style.messageOrder === 'newest';
  const scrollTop = list.scrollTop;
  const scrollFromBottom = list.scrollHeight - list.scrollTop;
  const followsNewest = newestFirst ? scrollTop < 24 : scrollFromBottom - list.clientHeight < 24;
  const orderChanged = list.dataset.order !== style.messageOrder;
  list.dataset.order = style.messageOrder;
  document.body.dataset.position = style.verticalPosition;
  document.documentElement.lang = language;
  const values = {
    gap: `${style.gap}px`, 'font-size': `${style.fontSize}px`, nickname: style.nicknameColor, comment: style.commentColor,
    padding: `${style.background ? style.padding : 0}px`,
    background: style.background ? `${style.backgroundColor}${Math.round(style.backgroundOpacity * 2.55).toString(16).padStart(2, '0')}` : 'transparent'
  };
  for (const [key, value] of Object.entries(values)) list.style.setProperty(`--${key}`, value);
  const twelveHour = style.timestampFormat === '12h';
  const clock = new Intl.DateTimeFormat(twelveHour ? 'en-US' : language, {
    hour: twelveHour ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: twelveHour ? 'h12' : 'h23'
  });
  const now = Date.now();
  const duration = style.messageDuration * 1000;
  const visible = messages.filter(message => message.time + duration > now)
    .map(message => ({ ...message, comment: displayText(message.comment, style.showEmojis) }))
    .filter(message => message.comment).slice(-style.maxMessages);
  if (newestFirst) visible.reverse();
  // Build rows with text nodes so chat content is displayed literally.
  const rows = visible.map(message => {
    const row = document.createElement('div');
    row.className = 'message';
    if (style.showIcon) row.append(platformIcon(message.platform), ' ');
    if (style.showTimestamp) {
      const time = document.createElement('time');
      time.dateTime = new Date(message.time).toISOString();
      time.textContent = clock.format(message.time);
      row.append(time, ' ');
    }
    const nickname = style.showNickname && displayText(message.nickname, style.showEmojis);
    if (nickname) {
      const name = document.createElement('span');
      name.className = 'nickname';
      name.textContent = `${nickname}:`;
      row.append(name, ' ');
    }
    row.append(message.comment);
    return row;
  });
  list.replaceChildren(...rows);
  if (!preview || orderChanged || followsNewest) list.scrollTop = newestFirst ? 0 : list.scrollHeight;
  else list.scrollTop = newestFirst ? scrollTop : list.scrollHeight - scrollFromBottom;
  empty.hidden = !preview || rows.length > 0;
  empty.textContent = language === 'fi' ? 'Odotetaan viestejä livekanavilta…' : 'Waiting for messages from live channels…';
  if (visible.length) {
    // A row can expire between polls even when the server response stays the same.
    const expires = Math.min(...visible.map(message => message.time + duration));
    expiryTimer = setTimeout(() => render(snapshot), Math.max(1, expires - Date.now()));
  }
}

async function refresh() {
  try {
    const response = await fetch('/api/chat', { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error('Chat feed unavailable.');
    const snapshot = await response.text();
    if (snapshot !== previous) {
      render(JSON.parse(snapshot));
      previous = snapshot;
    }
  } catch {
    clearTimeout(expiryTimer);
    previous = undefined;
    list.replaceChildren();
  } finally {
    setTimeout(refresh, 1000);
  }
}

void refresh();
