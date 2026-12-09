import { finnishAlignment, finnishAppearance, translate } from './translations.mjs';
import { setupTts } from './tts-settings.mjs';
import { setupChat, setupChatAudio } from './chat-settings.mjs';
import { platformIcon } from './platform-icons.mjs';
import { setupChatOverlay } from './chat-overlay-editor.mjs';

const desktop = window.viewerDesktop;
const byId = id => document.getElementById(id);
const platforms = {
  twitch: { name: 'Twitch', fields: [['handle', 'channel']] },
  kick: { name: 'Kick', fields: [['handle', 'channel']] },
  tiktok: { name: 'TikTok', fields: [['handle', 'username']] },
  youtube: { name: 'YouTube', fields: [['clientId', 'clientId'], ['clientSecret', 'clientSecret', 'password']] },
  facebook: { name: 'Facebook', fields: [['pageId', 'pageId'], ['pageToken', 'pageToken', 'password']] }
};
const editor = byId('code');
const dialog = byId('connection');
const form = byId('connection-form');
const buttons = new Map();
const visualControls = new Map();
let activePlatform;
let connecting = false;
let refreshing = false;
let accounts = [];
let general = { language: 'en', theme: 'dark' };
let lastCheck;
let checkFailed = false;
let defaults;
let design;
let saved;
let display;
let language = 'visual';
let overlayUrl;
let previewTimer;
let revision = 0;
let localizeTts;
let localizeChat;
let updateChatServices;
let dashboard;
let localizeChatOverlay;

function t(key, values) {
  return translate(general.language, key, values);
}

function feedback(key) {
  const status = byId('feedback');
  status.dataset.i18n = key;
  status.textContent = t(key);
}

function renderAccounts(next = accounts) {
  accounts = next;
  updateChatServices?.(accounts);
  byId('update-status').disabled = refreshing || !accounts.length;
  byId('sample-preview').hidden = accounts.length > 0;
  byId('accounts-hidden').hidden = Object.values(dashboard).some(Boolean);
  for (const [platform, card] of buttons) {
    card.element.hidden = !dashboard[platform];
    const account = accounts.find(item => item.platform === platform);
    const status = account?.status || 'disconnected';
    const count = status === 'live' && account.viewers !== null
      ? ` · ${t(account.viewers === 1 ? 'viewer' : 'viewers', { count: account.viewers.toLocaleString(general.language) })}` : '';
    card.dot.className = `dot ${status}`;
    card.label.textContent = t(status) + count;
    card.handle.textContent = account?.label ?? '—';
    card.handle.title = account?.label ?? '';
    card.connect.textContent = t(account ? (status === 'reconnect' ? 'reconnect' : 'changeAccount') : 'connectTo', { platform: platforms[platform].name });
    card.remove.hidden = !account;
  }
}

function renderCheckStatus() {
  const button = byId('update-status');
  button.textContent = t(refreshing ? 'checking' : 'updateStatus');
  button.disabled = refreshing || !accounts.length;
  byId('status-feedback').textContent = checkFailed ? t('checkFailed')
    : lastCheck ? t('checkedAt', { time: lastCheck.toLocaleTimeString(general.language) }) : '';
}

async function updateStatus() {
  refreshing = true;
  checkFailed = false;
  lastCheck = undefined;
  renderCheckStatus();
  try {
    renderAccounts(await desktop.refreshAccounts());
    lastCheck = new Date();
  } catch {
    checkFailed = true;
  } finally {
    refreshing = false;
    renderCheckStatus();
  }
}

function openConnection(platform) {
  activePlatform = platform;
  const { name, fields } = platforms[platform];
  byId('connection-title').textContent = t('connectTo', { platform: name });
  byId('connection-help').textContent = t(`${platform}Help`);
  byId('connection-status').textContent = '';
  byId('fields').replaceChildren(...fields.map(([key, title, type = 'text']) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.textContent = t(title);
    input.name = key;
    input.type = type;
    input.required = true;
    input.autocomplete = 'off';
    input.maxLength = 4096;
    label.append(input);
    return label;
  }));
  dialog.showModal();
}

function buildAccounts() {
  const container = byId('accounts');
  for (const [platform, details] of Object.entries(platforms)) {
    const card = document.createElement('article');
    card.className = 'account';
    card.dataset.platform = platform;
    const title = document.createElement('div');
    title.className = 'account-title';
    const dot = document.createElement('span');
    dot.setAttribute('aria-hidden', 'true');
    title.append(dot, platformIcon(platform), details.name);
    const handle = document.createElement('div');
    handle.className = 'account-label';
    const label = document.createElement('div');
    label.className = 'account-label';
    const connect = document.createElement('button');
    connect.type = 'button';
    connect.addEventListener('click', () => openConnection(platform));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.addEventListener('click', async () => {
      try {
        await desktop.disconnect(platform);
      } catch {
        feedback('disconnectFailed');
      }
    });
    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'show-toggle';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = !display.hidden.includes(platform);
    toggle.addEventListener('change', updateDisplay);
    const toggleText = document.createElement('span');
    toggleText.dataset.i18n = 'showInObs';
    toggleLabel.append(toggle, toggleText);
    card.append(title, handle, label, connect, remove, toggleLabel);
    container.append(card);
    buttons.set(platform, { element: card, dot, label, handle, connect, remove, toggle });
  }
}

async function updateDisplay() {
  const layout = byId('layout');
  const toggles = [...buttons.values()].map(card => card.toggle);
  const controls = [layout, ...toggles];
  const next = {
    layout: layout.value,
    hidden: [...buttons].filter(([, card]) => !card.toggle.checked).map(([platform]) => platform)
  };
  controls.forEach(control => { control.disabled = true; });
  try {
    await desktop.saveDisplay(next);
    display = next;
    feedback('displaySaved');
    await preview();
  } catch {
    layout.value = display.layout;
    for (const [platform, card] of buttons) card.toggle.checked = !display.hidden.includes(platform);
    feedback('displayFailed');
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
}

function useTab(tab) {
  language = tab;
  const visual = tab === 'visual';
  byId('appearance').hidden = !visual;
  editor.hidden = visual;
  if (!visual) {
    editor.value = design[tab];
    editor.setAttribute('aria-label', t('source', { type: tab.toUpperCase() }));
  }
  for (const name of ['visual', 'html', 'css']) byId(`tab-${name}`).setAttribute('aria-pressed', String(name === tab));
}

function buildAppearance(fields) {
  const container = byId('appearance');
  for (const [key, field] of Object.entries(fields)) {
    const label = document.createElement('label');
    const control = document.createElement(field.options ? 'select' : 'input');
    const slider = typeof field.default === 'number';
    const title = document.createElement('span');
    title.textContent = field.label;
    control.id = `appearance-${key}`;
    if (field.options) {
      for (const [value, text] of Object.entries(field.options)) control.add(new Option(text, value));
    } else {
      control.type = slider ? 'range' : 'color';
    }
    if (slider) {
      control.min = field.min;
      control.max = field.max;
      control.step = field.step ?? 1;
    }
    const output = slider ? document.createElement('output') : null;
    label.append(title);
    if (output) label.append(output);
    label.append(control);
    container.append(label);
    const showValue = () => {
      if (output) output.value = `${control.value}${field.unit ?? ''}`;
    };
    control.addEventListener('input', () => {
      const value = slider ? control.valueAsNumber : control.value;
      design.appearance = { ...design.appearance, [key]: value };
      showValue();
      changeDesign(100);
    });
    visualControls.set(key, {
      localize() {
        title.textContent = general.language === 'fi' ? finnishAppearance[key] ?? field.label : field.label;
        if (field.options && key === 'alignment') {
          for (const option of control.options) {
            option.textContent = general.language === 'fi' ? finnishAlignment[option.value] : field.options[option.value];
          }
        }
      },
      sync() {
        control.value = design.appearance[key] ?? field.default;
        showValue();
      }
    });
  }
  syncAppearance();
}

function syncAppearance() {
  for (const control of visualControls.values()) control.sync();
}

function updateSaveButton() {
  const sameAppearance = [...visualControls.keys()].every(key => design.appearance[key] === saved.appearance[key]);
  byId('save').disabled = design.html === saved.html && design.css === saved.css && sameAppearance;
}

async function preview() {
  const current = ++revision;
  try {
    await desktop.setPreview(design);
    // A late response must not reload the preview for an older edit.
    if (revision === current) byId('preview').src = `${overlayUrl}preview?revision=${current}`;
  } catch {
    feedback('previewFailed');
  }
}

function changeDesign(wait = 350) {
  updateSaveButton();
  if (!previewTimer) {
    previewTimer = setTimeout(() => {
      previewTimer = undefined;
      void preview();
    }, wait);
  }
}

function applyGeneral() {
  document.documentElement.lang = general.language;
  document.documentElement.dataset.theme = general.theme;
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  byId('preview').title = t('overlayPreview');
  byId('customize-tabs').setAttribute('aria-label', t('customize'));
  editor.setAttribute('aria-label', t('source', { type: language === 'css' ? 'CSS' : 'HTML' }));
  for (const [platform, card] of buttons) {
    const values = { platform: platforms[platform].name };
    card.remove.textContent = t('disconnect');
    card.remove.setAttribute('aria-label', t('disconnectPlatform', values));
    card.toggle.setAttribute('aria-label', t('showPlatformInObs', values));
  }
  for (const control of visualControls.values()) control.localize();
  renderAccounts();
  renderCheckStatus();
  localizeTts?.();
  localizeChat?.();
  localizeChatOverlay?.();
}

function setupGeneral() {
  const settingsDialog = byId('settings');
  const languageSelect = byId('app-language');
  const themeSelect = byId('app-theme');
  const startup = byId('open-at-login');
  const updates = byId('check-updates');
  const status = byId('settings-feedback');
  const controls = [languageSelect, themeSelect, updates];
  const syncValues = () => {
    languageSelect.value = general.language;
    themeSelect.value = general.theme;
    updates.checked = general.checkUpdates;
  };
  syncValues();
  startup.checked = general.openAtLogin;
  startup.disabled = !general.startupSupported;
  byId('startup-unavailable').hidden = general.startupSupported;
  startup.addEventListener('change', async () => {
    startup.disabled = true;
    try {
      await desktop.saveStartup(startup.checked);
      general.openAtLogin = startup.checked;
      status.textContent = t('settingsSaved');
    } catch {
      startup.checked = general.openAtLogin;
      status.textContent = t('settingsFailed');
    } finally {
      startup.disabled = false;
    }
  });
  const open = byId('open-settings');
  const tablist = byId('settings-tabs');
  const tabs = [...tablist.querySelectorAll('[role=tab]')];
  function showTab(tab) {
    for (const candidate of tabs) {
      const selected = candidate === tab;
      candidate.tabIndex = selected ? 0 : -1;
      candidate.setAttribute('aria-selected', String(selected));
      byId(candidate.getAttribute('aria-controls')).hidden = !selected;
    }
    tab.focus();
  }
  for (const tab of tabs) tab.addEventListener('click', () => showTab(tab));
  tablist.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    const positions = { ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 };
    if (index < 0 || !Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    showTab(tabs[positions[event.key]]);
  });
  open.disabled = false;
  open.addEventListener('click', () => {
    status.textContent = '';
    settingsDialog.showModal();
    tablist.querySelector('[aria-selected=true]').focus();
  });
  byId('close-settings').addEventListener('click', () => settingsDialog.close());
  for (const control of controls) {
    control.addEventListener('change', async () => {
      const next = { language: languageSelect.value, theme: themeSelect.value, checkUpdates: updates.checked };
      const hadFocus = document.activeElement === control;
      controls.forEach(select => { select.disabled = true; });
      try {
        await desktop.saveGeneral(next);
        general = { ...general, ...next };
        applyGeneral();
        status.textContent = t('settingsSaved');
      } catch {
        syncValues();
        status.textContent = t('settingsFailed');
      } finally {
        controls.forEach(select => { select.disabled = false; });
        if (hadFocus && settingsDialog.open && document.activeElement === document.body) control.focus();
      }
    });
  }
}

async function setup() {
  const state = await desktop.initialize();
  general = state.general;
  accounts = state.accounts;
  dashboard = state.dashboard;
  byId('app-version').textContent = `v.${state.version}`;
  overlayUrl = state.url;
  byId('obs-url').value = overlayUrl;
  byId('obs-reminder-url').textContent = overlayUrl;
  defaults = state.defaults;
  display = state.display;
  const layout = byId('layout');
  layout.value = display.layout;
  layout.addEventListener('change', updateDisplay);
  saved = state.design;
  design = { ...saved };
  buildAccounts();
  buildAppearance(state.appearanceFields);
  const previewing = setupChatAudio(desktop);
  localizeTts = setupTts(desktop, byId('settings'), state.voices, state.tts, state.ttsDefaults, t, previewing);
  const chatSettings = setupChat(desktop, state.chat, t, openConnection, accounts, dashboard, (platform, visible) => {
    dashboard[platform] = visible;
    renderAccounts();
  });
  localizeChat = chatSettings.render;
  updateChatServices = chatSettings.setAccounts;
  localizeChatOverlay = setupChatOverlay(desktop, state.chatOverlay, overlayUrl, t);
  useTab('visual');
  applyGeneral();
  setupGeneral();
  desktop.onAccounts(renderAccounts);
  await preview();
  byId('copy-url').addEventListener('click', async () => {
    try {
      await desktop.copyUrl();
      feedback('urlCopied');
    } catch {
      feedback('urlCopyFailed');
    }
  });
  byId('update-status').addEventListener('click', updateStatus);
  for (const tab of ['visual', 'html', 'css']) byId(`tab-${tab}`).addEventListener('click', () => useTab(tab));
  editor.addEventListener('input', () => {
    design[language] = editor.value;
    changeDesign();
  });
  editor.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  });
  const resetConfirmation = byId('reset-confirmation');
  const obsReminder = byId('obs-reminder');
  byId('reset').addEventListener('click', () => resetConfirmation.showModal());
  byId('reset-no').addEventListener('click', () => resetConfirmation.close());
  byId('reset-yes').addEventListener('click', () => {
    resetConfirmation.close();
    design = { ...defaults };
    syncAppearance();
    useTab(language);
    changeDesign();
  });
  byId('obs-reminder-ok').addEventListener('click', () => obsReminder.close());
  byId('save').addEventListener('click', async () => {
    const submitted = { ...design };
    try {
      await desktop.saveDesign(submitted);
      saved = submitted;
      feedback('designSaved');
      obsReminder.showModal();
    } catch {
      feedback('designFailed');
    } finally {
      updateSaveButton();
    }
  });
}

function closeConnection() {
  if (connecting) void desktop.cancel();
  else dialog.close();
}

byId('close-connection').addEventListener('click', closeConnection);
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeConnection();
});
dialog.addEventListener('close', () => byId('fields').replaceChildren());
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (connecting) return;
  connecting = true;
  const submit = byId('submit-connection');
  const status = byId('connection-status');
  submit.disabled = true;
  status.textContent = t(activePlatform === 'youtube' ? 'browserSignIn' : 'connecting');
  try {
    await desktop.connect(activePlatform, Object.fromEntries(new FormData(form)));
    dialog.close();
  } catch (error) {
    const detail = error.message.replace(/^.*?Error: /, '');
    status.textContent = general.language === 'fi' ? `${t('connectionFailed')} ${detail}` : detail;
  } finally {
    connecting = false;
    submit.disabled = false;
  }
});

setup().catch(error => {
  console.error('Desktop setup failed', error);
  feedback('controlsFailed');
});
