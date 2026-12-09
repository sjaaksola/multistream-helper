import { chatPlatforms } from './chat-template.mjs';

export const chatStyleFields = {
  showIcon: { default: true },
  showNickname: { default: true },
  showTimestamp: { default: false },
  timestampFormat: { default: '24h', options: { '12h': 'chatTime12h', '24h': 'chatTime24h' }, timestampOnly: true },
  showEmojis: { default: true },
  fontSize: { default: 22, min: 10, max: 72, unit: 'px' },
  gap: { default: 8, min: 0, max: 48, unit: 'px' },
  maxMessages: { default: 8, min: 1, max: 20, unit: '' },
  messageDuration: { default: 20, min: 1, max: 20, unit: ' s' },
  verticalPosition: { default: 'bottom', options: { top: 'chatPositionTop', bottom: 'chatPositionBottom' } },
  messageOrder: { default: 'oldest', options: { newest: 'chatNewestFirst', oldest: 'chatOldestFirst' } },
  nicknameColor: { default: '#a8ff60', color: true },
  commentColor: { default: '#ffffff', color: true },
  background: { default: false },
  backgroundColor: { default: '#12171f', color: true, backgroundOnly: true },
  backgroundOpacity: { default: 75, min: 0, max: 100, unit: '%', backgroundOnly: true },
  padding: { default: 12, min: 0, max: 64, unit: 'px', backgroundOnly: true }
};

/** Apply defaults to missing or invalid chat settings, including preferences saved by older versions. */
export function normalizeChatOverlay(value) {
  const platforms = Object.keys(chatPlatforms);
  const sources = Array.isArray(value?.sources) ? platforms.filter(platform => value.sources.includes(platform)) : platforms;
  const style = Object.fromEntries(Object.entries(chatStyleFields).map(([key, field]) => {
    const input = value?.style?.[key];
    if (field.options && typeof input === 'string' && Object.hasOwn(field.options, input)) return [key, input];
    if (field.color && typeof input === 'string' && /^#[\da-f]{6}$/i.test(input)) return [key, input];
    if (typeof field.default === 'boolean' && typeof input === 'boolean') return [key, input];
    if (typeof field.default === 'number' && Number.isInteger(input) && input >= field.min && input <= field.max) return [key, input];
    return [key, field.default];
  }));
  return { sources, style };
}
