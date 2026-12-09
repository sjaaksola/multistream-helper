export const chatPlatforms = { twitch: 'Twitch', kick: 'Kick', tiktok: 'TikTok' };
export const chatFields = ['username', 'nickname', 'platform', 'comment'];
const nameSegments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const emoji = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u20E3]/u;

function clean(value) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, ' ').replace(/\s+/g, ' ').trim() : '';
}

function spokenName(value) {
  const name = clean(value)
    .replace(/\[emote:\d+:[^\]]+\]|:[a-z0-9_+-]+:|&#(?:\d+|x[0-9a-f]+);/gi, ' ');
  // Remove whole emoji sequences before folding decorative Unicode letters.
  const plain = Array.from(nameSegments.segment(name), ({ segment }) => emoji.test(segment) ? ' ' : segment)
    .join('')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N}'’\s-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s'’\p{M}-]+|[\s'’-]+$/gu, '');
  return /\p{L}/u.test(plain) ? [...plain].slice(0, 60).join('') : '';
}

/**
 * Turn a chat message into speech text using the user's template. When a
 * name placeholder has no readable name, use the message text on its own.
 * Return an empty string when there is no message to speak.
 */
export function formatChatSpeech(template, platform, { username, nickname, comment }) {
  const text = clean(comment);
  if (!text) return '';
  const user = spokenName(username);
  const displayName = spokenName(nickname) || user;
  if (!displayName && /\{(?:username|nickname)\}/.test(template)) return text.slice(0, 300).replace(/[\uD800-\uDBFF]$/, '');
  const values = { username: user || displayName, nickname: displayName, platform: chatPlatforms[platform], comment: text };
  const expanded = template.replace(/\{(username|nickname|platform|comment)\}/g, (_, field) => values[field]);
  return clean(expanded).slice(0, 300).replace(/[\uD800-\uDBFF]$/, '');
}
