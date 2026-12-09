import { app, BrowserWindow, clipboard, dialog, ipcMain, safeStorage, shell } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { overlayDefaults, startOverlay } from '../overlay-server.mjs';
import { connectAccount, connectTwitchChat, createAccountReader, followsTwitchChannel, validateTwitchChat, validTwitchClientId } from './platforms.mjs';
import { appearanceFields, sanitizeAppearance } from '../appearance.mjs';
import { viewerPollInterval } from '../public-viewers.mjs';
import { translate } from './translations.mjs';
import { downloadPortable, findUpdate } from './updates.mjs';
import { normalizeVoiceSettings, prepareVoice, synthesizeSpeech, voiceDownloaded, voices } from './piper.mjs';
import { listenKickChat, listenTikTokChat, listenTwitchChat } from './chat-sources.mjs';
import { allowsChatSpeech, chatAudiences, createChatSpeech } from './chat-speech.mjs';
import { chatPlatforms, formatChatSpeech } from './chat-template.mjs';
import { createSettingsStorage } from './settings-storage.mjs';
import { normalizeChatOverlay } from './chat-overlay-settings.mjs';

const appName = 'Multistream Helper';
app.setName(appName);
// Keep the existing Windows profile and encrypted settings when upgrading.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const profile = join(app.getPath('appData'), 'Multistream Viewers');
  mkdirSync(profile, { recursive: true });
  app.setPath('userData', profile);
}
if (process.platform === 'win32') app.setAppUserModelId('local.multistream.viewers');

const platforms = ['twitch', 'kick', 'tiktok', 'youtube', 'facebook'];
const defaultDisplay = { layout: 'breakdown', hidden: [] };
const defaultGeneral = { language: 'en', theme: 'dark', checkUpdates: true };
const loginItem = process.platform === 'win32' && app.isPackaged
  ? { name: 'local.multistream.viewers', path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: [] }
  : null;
const previousStockStyles = new Set([
  'e4dd41c82dba327ae2dd3ff65823da9b807d31ab69ff2a4102fd42639ee07091',
  '57af3b7894c0c1a21fb34c2c4c0bc915125990b5ee09ffd0e91f4ea6e9f666c6'
]);
let window;
let overlay;
let defaults;
let draft;
let storage;
let settings;
let activeLogin;
let voiceCache;
let voiceOperation;
let voiceTest;
let twitchValidation;
let twitchValidatedAt = 0;
let chatPlayback;
let twitchAppId = '';
const readers = new Map();
const followerCache = new Map();
const chatMessages = [];
let messageId = 0;
const chat = createChatSpeech({ connect: connectChatSource, speak: speakChat, changed: publishChat, onMessage: collectChat,
  accepts: (platform, data) => settings.chat.enabled.includes(platform)
    && (allowsChatSpeech(settings.chat.audiences[platform], data.roles)
      || (platform === 'twitch' && settings.chat.audiences.twitch === 'followers' && Boolean(settings.twitchChat?.canReadFollowers))) });

function saveSettings() {
  return storage.save(settings);
}

function publicAccounts() {
  return Array.from(readers, ([platform, reader]) => ({
    platform, label: reader.account.label, status: reader.status, viewers: reader.viewers
  }));
}

function publishAccounts() {
  if (window && !window.isDestroyed()) window.webContents.send('accounts:changed', publicAccounts());
  syncChat();
}

function publicChat() {
  return {
    template: settings.chat.template,
    audiences: settings.chat.audiences,
    paused: chat.paused,
    canReadTwitchFollowers: settings.twitchChat?.canReadFollowers === true,
    twitchLogin: settings.twitchChat?.login ?? '',
    twitchClientId: settings.chat.twitchClientId,
    twitchReady: Boolean(twitchAppId || settings.chat.twitchClientId),
    platforms: Object.fromEntries(Object.keys(chatPlatforms).map(platform => {
      const reader = readers.get(platform);
      const enabled = settings.chat.enabled.includes(platform);
      const permitted = platform !== 'twitch' || Boolean(settings.twitchChat);
      return [platform, { enabled, available: Boolean(reader?.account.handle && permitted),
        state: !permitted ? 'signIn' : !reader?.account.handle ? 'connectChannel'
          : enabled ? chat.state(platform) ?? 'waitingLive' : 'off' }];
    }))
  };
}

function publishChat() {
  if (window && !window.isDestroyed()) window.webContents.send('chat:changed', publicChat());
}

function collectChat(platform, data, time) {
  const reader = readers.get(platform);
  if (!settings.chatOverlay.sources.includes(platform) || reader?.status !== 'live') return;
  const clean = (value, limit) => typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, limit).replace(/[\uD800-\uDBFF]$/, '') : '';
  // Keep display fields in memory. Upstream role metadata and identifiers stay out of OBS responses.
  chatMessages.push({ id: ++messageId, platform, channel: reader.account.handle, time,
    nickname: clean(data.nickname, 100) || clean(data.username, 100), comment: clean(data.comment, 500) });
  if (chatMessages.length > 80) chatMessages.shift();
}

function chatSnapshot() {
  const sources = settings.chatOverlay.sources.filter(platform => readers.get(platform)?.status === 'live'
    && (platform !== 'twitch' || settings.twitchChat));
  return { style: settings.chatOverlay.style, language: settings.general.language,
    messages: chatMessages.filter(message => sources.includes(message.platform)
      && readers.get(message.platform)?.account.handle === message.channel && Date.now() - message.time < 900_000)
      .map(({ channel, ...message }) => message) };
}

/** Share one chat connection per platform between the OBS overlay and speech. */
function syncChat() {
  for (const platform of Object.keys(chatPlatforms)) {
    const reader = readers.get(platform);
    const show = settings.chatOverlay.sources.includes(platform);
    const allowed = (settings.chat.enabled.includes(platform) || show) && (platform !== 'twitch' || settings.twitchChat);
    const live = reader?.status === 'live' ? true : reader?.status === 'offline' ? false : undefined;
    if (!show || live === false || !allowed || chatMessages.some(message => message.platform === platform && message.channel !== reader?.account.handle)) {
      for (let index = chatMessages.length - 1; index >= 0; index--) {
        if (chatMessages[index].platform === platform) chatMessages.splice(index, 1);
      }
    }
    chat.sync(platform, allowed ? reader?.account.handle : undefined, live);
  }
  publishChat();
}

async function validateChatLogin() {
  const account = settings.twitchChat;
  if (!account || Date.now() < twitchValidatedAt) return account;
  if (twitchValidation) return twitchValidation;
  twitchValidation = (async () => {
    try {
      const validated = await validateTwitchChat(account);
      if (settings.twitchChat !== account) return settings.twitchChat;
      if (validated !== account) {
        settings.twitchChat = validated;
        await saveSettings();
        publishChat();
      }
      twitchValidatedAt = Math.min(Date.now() + 55 * 60_000, validated.expiresAt - 60_000);
      return validated;
    } catch (error) {
      if ([400, 401, 403].includes(error.status) && settings.twitchChat === account) {
        delete settings.twitchChat;
        syncChat();
        await saveSettings();
      }
      throw error;
    }
  })();
  try { return await twitchValidation; }
  finally { twitchValidation = undefined; }
}

async function connectChatSource(platform, channel, signal, online, message) {
  if (platform === 'kick') return listenKickChat(channel, signal, online, message);
  if (platform === 'tiktok') return listenTikTokChat(channel, signal, online, message);
  const account = await validateChatLogin();
  if (account) return listenTwitchChat(channel, account, signal, online, message);
}

async function speakChat(platform, data, signal, received) {
  if (!window || window.isDestroyed() || voiceOperation || signal.aborted) return;
  const audience = settings.chat.audiences[platform];
  if (!allowsChatSpeech(audience, data.roles)) {
    if (platform !== 'twitch' || audience !== 'followers' || !settings.twitchChat?.canReadFollowers) return;
    const account = settings.twitchChat;
    const key = `${account.login}:${data.channelId}:${data.userId}`;
    let cached = followerCache.get(key);
    if (!cached || cached.expires < Date.now()) {
      const follows = await followsTwitchChannel(account, data.channelId, data.userId, signal);
      if (signal.aborted || settings.twitchChat !== account) return;
      if (followerCache.size >= 512) followerCache.delete(followerCache.keys().next().value);
      cached = { follows, expires: Date.now() + 120_000 };
      followerCache.set(key, cached);
    }
    if (!cached.follows || settings.chat.audiences.twitch !== 'followers') return;
  }
  if (signal.aborted || voiceOperation || Date.now() - received > 45_000) return;
  const template = settings.chat.template || translate(settings.general.language, 'chatDefaultTemplate');
  const text = formatChatSpeech(template, platform, data);
  if (!text || settings.tts.volume === 0) return;
  const audio = await runVoiceOperation(report => synthesizeSpeech(voiceCache, settings.tts, text, report, signal));
  if (signal.aborted || window.isDestroyed() || Date.now() - received > 45_000) return;
  // Match the renderer's playback completion to this clip so the speech queue stays sequential.
  const { promise, resolve } = Promise.withResolvers();
  const id = randomUUID();
  chatPlayback = { id, resolve };
  const stop = () => {
    if (!window.isDestroyed()) window.webContents.send('chat:stop-audio', id);
    resolve();
  };
  const timeout = setTimeout(stop, 45_000);
  signal.addEventListener('abort', stop, { once: true });
  try {
    window.webContents.send('chat:audio', id, audio);
    await promise;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
    chatPlayback = undefined;
  }
}

function addReader(platform, account) {
  const read = createAccountReader(platform, account, () => {
    if (settings.accounts[platform] === account) return saveSettings();
  });
  readers.set(platform, { account, read, status: 'checking', viewers: null, pending: null });
  void refresh(platform, readers.get(platform));
}

function refresh(platform, entry) {
  // Share an active poll with Update status and discard notifications from replaced accounts.
  if (entry.pending) return entry.pending;
  entry.nextRefresh = Date.now() + viewerPollInterval(platform);
  entry.pending = readStatus(entry).finally(() => {
    entry.pending = null;
    if (readers.get(platform) === entry) publishAccounts();
  });
  return entry.pending;
}

function refreshAccounts() {
  return Promise.all(Array.from(readers, ([platform, reader]) => refresh(platform, reader)));
}

async function readStatus(entry) {
  try {
    const result = await entry.read();
    entry.status = result.live === true ? 'live' : result.live === false ? 'offline' : 'unavailable';
    const viewers = typeof result.viewers === 'string' && /^\d+$/.test(result.viewers) ? Number(result.viewers) : result.viewers;
    entry.viewers = Number.isSafeInteger(viewers) && viewers >= 0 ? viewers : null;
  } catch (error) {
    entry.status = !entry.account.handle && (error.status === 401 || error.status === 403) ? 'reconnect' : 'unavailable';
    entry.viewers = null;
  }
}

function validateDesign(design) {
  if (!design || typeof design.html !== 'string' || typeof design.css !== 'string'
      || design.html.length > 200_000 || design.css.length > 200_000) {
    throw new Error('HTML and CSS must each be at most 200,000 characters.');
  }
  return { html: design.html, css: design.css, appearance: sanitizeAppearance(design.appearance) };
}

function designHash(value) {
  return createHash('sha256').update(value.replace(/\r\n/g, '\n').trimEnd()).digest('hex');
}

function upgradeDesign(design) {
  const oldHtml = 'f6380b097767ff85e12c798bad40573c7af97f1054e6779238adb69b2e1c07ea';
  const oldCss = '2c7d1b43c38ddaedadf86320ea2aa7f44fc206474c74d21d4f282c068677e0d3';
  let html = designHash(design.html) === oldHtml ? defaults.html : design.html;
  const css = designHash(design.css) === oldCss ? defaults.css : design.css;

  // Remove only the original boilerplate fragments from previously customized HTML.
  const legacyFragments = [
    [/<header class="counter-header">[^]*?<\/header>/g, '5acf99bcbf556fb3e2ccc4857f9a5dfd37be8f8f354d3f0c15c7807018bd5c22', ''],
    [/<footer class="counter-footer">[^]*?<\/footer>/g, '4dcdc15d3f0f8e3f76484792a5a067cc28315f5c6a3def53ca9aad9e926e158c', ''],
    [/<span class="counter-caption">[^]*?<\/span>/g, 'eb5d32c2522edf4f40a41258ffb733dc6600d2f41e27812ef8ee9d6eaf950208', ''],
    [/<title>[^]*?<\/title>/, '8f0f100dd7fa61119ce9e6387b761ab1fd3f6ee7ec1844658317526f4a2bc1e3', '<title>Multistream Helper</title>'],
    [/aria-label="[^"]+"/g, '3a93676d9c8d7ace2894a4085b09e9466b96b82d21a9d487ba774ce8d3ff1814', 'aria-label="Live viewer counter"']
  ];
  for (const [pattern, fingerprint, replacement] of legacyFragments) {
    html = html.replace(pattern, match => designHash(match) === fingerprint ? replacement : match);
  }
  if (css.includes('.viewer-widget.mini') && css.includes('.viewer-widget.bare')) {
    html = html.replace(/id="viewer-widget" class="viewer-widget"/, 'id="viewer-widget" class="viewer-widget mini bare"');
  }
  return { html, css, appearance: {} };
}

function handle(channel, action) {
  // The trusted main frame owns desktop commands. Preview frames only need the overlay server.
  ipcMain.handle(channel, (event, ...args) => {
    if (event.sender !== window?.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('Unexpected request.');
    }
    return action(...args);
  });
}

function startsAtLogin() {
  return Boolean(loginItem && app.getLoginItemSettings(loginItem).executableWillLaunchAtLogin);
}

async function checkForUpdates() {
  const update = await findUpdate(app.getVersion());
  if (!update || !settings.general.checkUpdates || window?.isDestroyed()) return;
  const t = (key, values) => translate(settings.general.language, key, values);
  const portablePath = process.env.PORTABLE_EXECUTABLE_FILE;
  const canDownload = portablePath && update.portable && process.arch === 'x64';
  const { response } = await dialog.showMessageBox(window, {
    type: 'info', title: appName,
    message: t('updateAvailable', { version: update.version }),
    detail: t(canDownload ? 'updatePortableDetails' : 'updateDetails'),
    buttons: [t(canDownload ? 'downloadUpdate' : 'viewDownload'), t('later')], defaultId: 0, cancelId: 1
  });
  if (response !== 0 || window.isDestroyed()) return;
  if (!canDownload) {
    await shell.openExternal(update.url);
    return;
  }
  let downloaded;
  let failure;
  window.setProgressBar(0);
  let lastPercent = 0;
  try {
    downloaded = await downloadPortable(update.portable, dirname(portablePath), fraction => {
      const percent = Math.floor(fraction * 100);
      if (percent !== lastPercent && !window.isDestroyed()) window.setProgressBar(percent / 100);
      lastPercent = percent;
    });
  } catch (error) {
    failure = error.code === 'EEXIST' ? 'updateAlreadyExists' : 'updateFailed';
  } finally {
    if (!window.isDestroyed()) window.setProgressBar(-1);
  }
  if (window.isDestroyed()) return;
  const result = await dialog.showMessageBox(window, {
    type: downloaded ? 'info' : 'warning', title: appName,
    message: t(downloaded ? 'updateDownloaded' : failure),
    detail: downloaded ? t('updateReplace', { file: update.portable.name }) : t('updateDetails'),
    buttons: [t(downloaded ? 'showUpdateFile' : 'viewDownload'), t('close')], defaultId: 0, cancelId: 1
  });
  if (result.response === 0) {
    if (downloaded) shell.showItemInFolder(downloaded);
    else await shell.openExternal(update.url);
  }
}

function registerHandlers() {
  handle('desktop:init', () => ({
    accounts: publicAccounts(), design: settings.design, display: settings.display,
    general: { ...settings.general, openAtLogin: startsAtLogin(), startupSupported: Boolean(loginItem) },
    tts: settings.tts, ttsDefaults: normalizeVoiceSettings(), voices, chat: publicChat(),
    dashboard: settings.dashboard, chatOverlay: settings.chatOverlay,
    defaults, appearanceFields, url: overlay.url, version: app.getVersion()
  }));
  handle('dashboard:visibility', async (platform, visible) => {
    if (!platforms.includes(platform) || typeof visible !== 'boolean') throw new Error('Invalid dashboard setting.');
    const previous = settings.dashboard[platform];
    settings.dashboard[platform] = visible;
    try { await saveSettings(); }
    catch (error) { settings.dashboard[platform] = previous; throw error; }
  });
  handle('chat-overlay:save', async input => {
    const previous = settings.chatOverlay;
    settings.chatOverlay = normalizeChatOverlay(input);
    try { await saveSettings(); }
    catch (error) { settings.chatOverlay = previous; throw error; }
    syncChat();
    return settings.chatOverlay;
  });
  handle('chat-overlay:copy-url', () => clipboard.writeText(new URL('chat', overlay.url).href));
  handle('tts:save', async input => {
    const previous = settings.tts;
    const next = normalizeVoiceSettings(input);
    settings.tts = next;
    try { await saveSettings(); }
    catch (error) { settings.tts = previous; throw error; }
  });
  handle('tts:status', () => voiceDownloaded(voiceCache, settings.tts));
  handle('tts:prepare', () => runVoiceOperation(async report => { await prepareVoice(voiceCache, settings.tts, report); }));
  handle('tts:test', async text => {
    if (voiceOperation) throw new Error('Piper is already working.');
    voiceTest = new AbortController();
    try { return await runVoiceOperation(report => synthesizeSpeech(voiceCache, settings.tts, text, report, voiceTest.signal)); }
    finally { voiceTest = undefined; }
  });
  handle('tts:browse', () => shell.openExternal('https://piperhub.org/voices/'));
  handle('chat:enabled', async (platform, enabled) => {
    if (!Object.hasOwn(chatPlatforms, platform) || typeof enabled !== 'boolean'
        || (enabled && !publicChat().platforms[platform].available)) throw new Error('Chat access unavailable.');
    const previous = settings.chat.enabled;
    const next = previous.filter(value => value !== platform);
    if (enabled) next.push(platform);
    settings.chat.enabled = next;
    try { await saveSettings(); }
    catch (error) { if (settings.chat.enabled === next) settings.chat.enabled = previous; throw error; }
    if (!enabled) chat.stopPlatform(platform);
    syncChat();
  });
  handle('chat:template', async template => {
    if (typeof template !== 'string' || template.length > 200) throw new Error('Invalid chat speech template.');
    const previous = settings.chat.template;
    settings.chat.template = template.trim();
    try { await saveSettings(); }
    catch (error) { settings.chat.template = previous; throw error; }
  });
  handle('chat:audience', async (platform, audience) => {
    if (!Object.hasOwn(chatPlatforms, platform) || !chatAudiences.includes(audience)) throw new Error('Invalid chat audience.');
    const previous = settings.chat.audiences[platform];
    settings.chat.audiences[platform] = audience;
    try { await saveSettings(); }
    catch (error) { settings.chat.audiences[platform] = previous; throw error; }
    publishChat();
  });
  handle('chat:pause', value => {
    if (typeof value !== 'boolean') throw new Error('Invalid TTS action.');
    if (value) {
      voiceTest?.abort();
      window.webContents.send('tts:stop-preview');
    }
    chat.pause(value);
  });
  handle('chat:audio-ended', id => {
    if (chatPlayback?.id === id) chatPlayback.resolve();
  });
  handle('chat:twitch-sign-in', async clientId => {
    if (activeLogin) throw new Error('Finish the current connection first.');
    const attempt = new AbortController();
    activeLogin = attempt;
    try {
      const account = await connectTwitchChat(clientId || twitchAppId || settings.chat.twitchClientId,
        url => shell.openExternal(url), attempt.signal, settings.chat.audiences.twitch === 'followers');
      attempt.signal.throwIfAborted();
      const previous = settings.twitchChat;
      const previousId = settings.chat.twitchClientId;
      settings.twitchChat = account;
      settings.chat.twitchClientId = clientId ? account.clientId : previousId;
      try { await saveSettings(); }
      catch (error) { settings.twitchChat = previous; settings.chat.twitchClientId = previousId; throw error; }
      twitchValidatedAt = 0;
      followerCache.clear();
      chat.sync('twitch', undefined, false);
      syncChat();
    } finally { activeLogin = undefined; }
  });
  handle('chat:twitch-sign-out', async () => {
    const previous = settings.twitchChat;
    delete settings.twitchChat;
    try { await saveSettings(); }
    catch (error) { settings.twitchChat = previous; throw error; }
    twitchValidatedAt = 0;
    followerCache.clear();
    syncChat();
  });
  handle('startup:save', open => {
    if (!loginItem || typeof open !== 'boolean') throw new Error('Invalid startup setting.');
    app.setLoginItemSettings({ ...loginItem, openAtLogin: open, enabled: open });
    if (startsAtLogin() !== open) throw new Error('Windows did not apply the startup setting.');
  });
  handle('general:save', async general => {
    if (!['en', 'fi'].includes(general?.language) || !['dark', 'light'].includes(general.theme)
        || typeof general.checkUpdates !== 'boolean') {
      throw new Error('Invalid General settings.');
    }
    const previous = settings.general;
    settings.general = { language: general.language, theme: general.theme, checkUpdates: general.checkUpdates };
    try {
      await saveSettings();
    } catch (error) {
      settings.general = previous;
      throw error;
    }
  });
  handle('desktop:copy-url', () => clipboard.writeText(overlay.url));
  handle('accounts:refresh', async () => {
    await refreshAccounts();
    return publicAccounts();
  });
  handle('display:save', async display => {
    if (!['total', 'breakdown', 'platforms'].includes(display?.layout) || !Array.isArray(display.hidden)) {
      throw new Error('Invalid overlay settings.');
    }
    const previous = settings.display;
    settings.display = {
      layout: display.layout,
      hidden: platforms.filter(platform => display.hidden.includes(platform))
    };
    try {
      await saveSettings();
    } catch (error) {
      settings.display = previous;
      throw error;
    }
  });
  handle('design:preview', design => { draft = validateDesign(design); });
  handle('design:save', async design => {
    const saved = validateDesign(design);
    const previous = settings.design;
    settings.design = saved;
    try {
      await saveSettings();
    } catch (error) {
      settings.design = previous;
      throw error;
    }
    draft = saved;
  });
  handle('account:connect', async (platform, inputs) => {
    if (!platforms.includes(platform) || !inputs || typeof inputs !== 'object') throw new Error('Invalid account.');
    if (activeLogin) throw new Error('Finish the current connection first.');
    const attempt = new AbortController();
    activeLogin = attempt;
    try {
      const account = await connectAccount(platform, inputs, url => shell.openExternal(url), attempt.signal);
      if (attempt.signal.aborted) throw new Error('Sign-in canceled.');
      const previous = settings.accounts[platform];
      settings.accounts[platform] = account;
      try {
        await saveSettings();
      } catch (error) {
        if (previous) settings.accounts[platform] = previous;
        else delete settings.accounts[platform];
        throw error;
      }
      addReader(platform, account);
      publishAccounts();
    } finally {
      activeLogin = undefined;
    }
  });
  handle('account:cancel', () => activeLogin?.abort());
  handle('account:disconnect', async platform => {
    const reader = readers.get(platform);
    if (!reader) return;
    delete settings.accounts[platform];
    readers.delete(platform);
    try {
      await saveSettings();
    } catch (error) {
      settings.accounts[platform] = reader.account;
      readers.set(platform, reader);
      throw error;
    }
    publishAccounts();
  });
}

async function runVoiceOperation(action) {
  if (voiceOperation) throw new Error('Piper is already working.');
  voiceOperation = action(progress => {
    if (window && !window.isDestroyed()) window.webContents.send('tts:progress', progress);
  });
  try { return await voiceOperation; }
  finally { voiceOperation = undefined; }
}

async function start() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows credential encryption is unavailable.');
  defaults = await overlayDefaults();
  const metadata = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const configuredTwitchId = metadata.multistreamOAuth?.twitchClientId;
  if (validTwitchClientId(configuredTwitchId)) twitchAppId = configuredTwitchId.trim();
  const profile = app.getPath('userData');
  const portable = process.env.PORTABLE_EXECUTABLE_FILE
    ? join(dirname(process.env.PORTABLE_EXECUTABLE_FILE), 'Multistream-Helper-Data') : undefined;
  voiceCache = join(portable ?? profile, 'tts');
  storage = createSettingsStorage({ profile, portable,
    encrypt: text => safeStorage.encryptString(text), decrypt: bytes => safeStorage.decryptString(bytes) });
  try {
    settings = { accounts: {}, design: defaults, display: defaultDisplay, port: 8787, ...await storage.load() };
  } catch (error) {
    throw new Error('The saved settings could not be opened.', { cause: error });
  }
  if (!Number.isInteger(settings.port) || settings.port < 0 || settings.port > 65535) settings.port = 8787;
  settings.display ??= defaultDisplay;
  settings.dashboard = Object.fromEntries(platforms.map(platform => [platform,
    typeof settings.dashboard?.[platform] === 'boolean' ? settings.dashboard[platform] : Object.hasOwn(chatPlatforms, platform)]));
  settings.chatOverlay = normalizeChatOverlay(settings.chatOverlay);
  settings.tts = normalizeVoiceSettings(settings.tts);
  settings.chat = {
    template: typeof settings.chat?.template === 'string' ? settings.chat.template.slice(0, 200) : '',
    twitchClientId: validTwitchClientId(settings.chat?.twitchClientId) ? settings.chat.twitchClientId
      : validTwitchClientId(settings.twitchChat?.clientId) && settings.twitchChat.clientId !== twitchAppId ? settings.twitchChat.clientId : '',
    enabled: Array.isArray(settings.chat?.enabled)
      ? Object.keys(chatPlatforms).filter(platform => settings.chat.enabled.includes(platform)) : [],
    audiences: Object.fromEntries(Object.keys(chatPlatforms).map(platform => {
      const audience = settings.chat?.audiences?.[platform];
      return [platform, chatAudiences.includes(audience) ? audience : 'everyone'];
    }))
  };
  settings.general = {
    language: settings.general?.language === 'fi' ? 'fi' : defaultGeneral.language,
    theme: settings.general?.theme === 'light' ? 'light' : defaultGeneral.theme,
    checkUpdates: typeof settings.general?.checkUpdates === 'boolean'
      ? settings.general.checkUpdates : defaultGeneral.checkUpdates
  };
  const originalDesign = settings.design;
  const design = originalDesign.appearance ? originalDesign : upgradeDesign(originalDesign);
  const html = design.html
    .replace(/^<!-- Cako Zone Viewer Counter v1\.0\.0 -->\r?\n/gm, '')
    .replace('<title>Live viewer counter</title>', '<title>Multistream Helper</title>');
  const css = previousStockStyles.has(designHash(design.css)) ? defaults.css : design.css
    .replace(/^\/\* Cako Zone Viewer Counter v1\.0\.0 \*\/\r?\n/, '');
  if (design !== originalDesign || html !== originalDesign.html || css !== originalDesign.css) {
    settings.design = { ...design, html, css };
    await saveSettings();
  }
  if (portable) await saveSettings();
  draft = settings.design;
  const options = {
    port: settings.port,
    getSnapshot: () => Object.fromEntries(Array.from(readers, ([platform, entry]) => [platform, entry.viewers])),
    getDesign: preview => preview ? draft : settings.design,
    getDisplay: () => settings.display,
    getChat: chatSnapshot
  };
  try {
    overlay = await startOverlay(options);
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    overlay = await startOverlay({ ...options, port: 0 });
  }
  const port = Number(new URL(overlay.url).port);
  if (settings.port !== port) {
    settings.port = port;
    await saveSettings();
  }
  for (const platform of platforms) {
    if (Object.hasOwn(settings.accounts, platform)) addReader(platform, settings.accounts[platform]);
  }
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [platform, entry] of readers) {
      if (now >= entry.nextRefresh) void refresh(platform, entry);
    }
  }, 1000);
  timer.unref();
  void validateChatLogin().catch(() => {});
  const validationTimer = setInterval(() => { void validateChatLogin().catch(() => {}); }, 60_000);
  validationTimer.unref();
  registerHandlers();
  window = new BrowserWindow({
    width: 1240, height: 850, minWidth: 850, minHeight: 650, autoHideMenuBar: true,
    backgroundColor: settings.general.theme === 'light' ? '#f3f5f8' : '#11151c',
    icon: fileURLToPath(new URL('./app.ico', import.meta.url)),
    webPreferences: {
      contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required',
      preload: fileURLToPath(new URL('./preload.cjs', import.meta.url))
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  const index = fileURLToPath(new URL('./index.html', import.meta.url));
  try {
    await window.loadFile(index);
  } catch (error) {
    if (error.code !== 'ERR_ABORTED' && error.errno !== -3) throw error;
    if (window.isDestroyed()) return;
    await window.loadFile(index);
  }
  if (settings.general.checkUpdates && app.isPackaged) {
    // A private repository, a network outage or a rate limit must not interrupt launch.
    void checkForUpdates().catch(() => {});
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(start).catch(error => {
    dialog.showErrorBox(appName, error.message);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    activeLogin?.abort();
    chat.close();
    overlay?.server.close();
  });
}
