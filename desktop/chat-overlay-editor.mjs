import { chatStyleFields } from './chat-overlay-settings.mjs';
import { chatPlatforms } from './chat-template.mjs';

export function setupChatOverlay(desktop, initial, overlayUrl, translate) {
  const byId = id => document.getElementById(id);
  const status = byId('chat-overlay-feedback');
  const tabs = [...byId('workspace-tabs').querySelectorAll('[role=tab]')];
  const chatUrl = new URL('chat', overlayUrl).href;
  const preview = byId('chat-preview');
  const controls = [];
  let saved = initial;
  let draft = initial;
  let revision = 0;
  let pending = Promise.resolve();

  function showTab(tab) {
    for (const candidate of tabs) {
      const selected = candidate === tab;
      candidate.tabIndex = selected ? 0 : -1;
      candidate.setAttribute('aria-selected', String(selected));
      byId(candidate.getAttribute('aria-controls')).hidden = !selected;
    }
    if (tab === tabs[1] && !preview.hasAttribute('src')) preview.src = `${chatUrl}?preview=1`;
    tab.focus();
  }

  for (const tab of tabs) tab.addEventListener('click', () => showTab(tab));
  byId('workspace-tabs').addEventListener('keydown', event => {
    const destinations = { ArrowUp: tabs[0], ArrowDown: tabs[1], Home: tabs[0], End: tabs[1] };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    showTab(destinations[event.key]);
  });
  byId('chat-obs-url').value = chatUrl;
  byId('copy-chat-url').addEventListener('click', async () => {
    try { await desktop.copyChatUrl(); status.textContent = translate('urlCopied'); }
    catch { status.textContent = translate('urlCopyFailed'); }
  });

  function save(next) {
    draft = next;
    const current = ++revision;
    sync();
    status.textContent = '';
    pending = pending.then(async () => {
      if (current !== revision) return;
      try { saved = await desktop.saveChatOverlay(next); }
      catch {
        if (current === revision) {
          draft = saved;
          status.textContent = translate('settingsFailed');
          sync();
        }
      }
    });
  }

  for (const [platform, name] of Object.entries(chatPlatforms)) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = `chat-source-${platform}`;
    label.append(input, name);
    byId('chat-sources').append(label);
    input.addEventListener('change', () => {
      const sources = draft.sources.filter(source => source !== platform);
      if (input.checked) sources.push(platform);
      save({ ...draft, sources });
    });
    controls.push({ update: () => { input.checked = draft.sources.includes(platform); } });
  }

  for (const [key, field] of Object.entries(chatStyleFields)) {
    const label = document.createElement('label');
    const title = document.createElement('span');
    title.dataset.i18n = `chatStyle_${key}`;
    const input = document.createElement(field.options ? 'select' : 'input');
    const slider = typeof field.default === 'number';
    const toggle = typeof field.default === 'boolean';
    if (field.options) {
      for (const [value, key] of Object.entries(field.options)) {
        const option = new Option(value, value);
        option.dataset.i18n = key;
        input.add(option);
      }
    } else input.type = toggle ? 'checkbox' : slider ? 'range' : 'color';
    input.id = `chat-style-${key}`;
    label.className = toggle ? 'chat-style-toggle' : 'chat-style-value';
    label.htmlFor = input.id;
    label.append(...(toggle ? [input, title] : [title, input]));
    const output = document.createElement('output');
    if (slider) {
      input.min = field.min;
      input.max = field.max;
      output.htmlFor = input.id;
      label.append(output);
      input.addEventListener('input', () => { output.value = `${input.value}${field.unit}`; });
    }
    byId('chat-style').append(label);
    input.addEventListener('change', () => {
      const value = toggle ? input.checked : slider ? input.valueAsNumber : input.value;
      save({ ...draft, style: { ...draft.style, [key]: value } });
    });
    controls.push({ update() {
      if (toggle) input.checked = draft.style[key];
      else input.value = draft.style[key];
      if (slider) output.value = `${input.value}${field.unit}`;
      label.hidden = Boolean((field.backgroundOnly && !draft.style.background) || (field.timestampOnly && !draft.style.showTimestamp));
    } });
  }

  function sync() { for (const control of controls) control.update(); }
  sync();
  return () => {
    byId('workspace-tabs').setAttribute('aria-label', translate('overlayTabs'));
    byId('chat-obs-url').setAttribute('aria-label', translate('chatObsUrl'));
    preview.title = translate('liveChatsTab');
  };
}
