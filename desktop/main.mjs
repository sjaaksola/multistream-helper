import { app, BrowserWindow, clipboard, dialog, ipcMain, safeStorage, shell } from 'electron';
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { overlayDefaults, startOverlay } from '../overlay-server.mjs';
import { connectAccount, createAccountReader } from './platforms.mjs';
import { appearanceFields, sanitizeAppearance } from '../appearance.mjs';
import { viewerPollInterval } from '../public-viewers.mjs';

app.setName('Multistream Viewers');
if (process.platform === 'win32') app.setAppUserModelId('local.multistream.viewers');

const platforms = ['twitch', 'kick', 'tiktok', 'youtube', 'facebook'];
const defaultDisplay = { layout: 'breakdown', hidden: [] };
const previousStockStyles = new Set([
  'e4dd41c82dba327ae2dd3ff65823da9b807d31ab69ff2a4102fd42639ee07091',
  '57af3b7894c0c1a21fb34c2c4c0bc915125990b5ee09ffd0e91f4ea6e9f666c6'
]);
let window;
let overlay;
let defaults;
let draft;
let settingsFile;
let settings;
let activeLogin;
let writeQueue = Promise.resolve();
const readers = new Map();

function saveSettings() {
  const contents = safeStorage.encryptString(JSON.stringify(settings));
  const tempFile = `${settingsFile}.tmp`;
  const save = writeQueue.catch(() => {}).then(async () => {
    await writeFile(tempFile, contents, { mode: 0o600 });
    await rename(tempFile, settingsFile);
  });
  writeQueue = save;
  return save;
}

function publicAccounts() {
  return Array.from(readers, ([platform, reader]) => ({
    platform, label: reader.account.label, status: reader.status, viewers: reader.viewers
  }));
}

function publishAccounts() {
  if (window && !window.isDestroyed()) window.webContents.send('accounts:changed', publicAccounts());
}

function addReader(platform, account) {
  const read = createAccountReader(platform, account, () => {
    if (settings.accounts[platform] === account) return saveSettings();
  });
  readers.set(platform, { account, read, status: 'checking', viewers: null, pending: null });
  void refresh(platform, readers.get(platform));
}

function refresh(platform, entry) {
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
    [/<title>[^]*?<\/title>/, '8f0f100dd7fa61119ce9e6387b761ab1fd3f6ee7ec1844658317526f4a2bc1e3', '<title>Live viewer counter</title>'],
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
  ipcMain.handle(channel, (event, ...args) => {
    if (event.sender !== window?.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('Unexpected request.');
    }
    return action(...args);
  });
}

function registerHandlers() {
  handle('desktop:init', () => ({
    accounts: publicAccounts(), design: settings.design, display: settings.display,
    defaults, appearanceFields, url: overlay.url, version: app.getVersion()
  }));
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

async function start() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows credential encryption is unavailable.');
  defaults = await overlayDefaults();
  settingsFile = join(app.getPath('userData'), 'settings.enc');
  settings = { accounts: {}, design: defaults, display: defaultDisplay, port: 8787 };
  try {
    settings = JSON.parse(safeStorage.decryptString(await readFile(settingsFile)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('The saved Windows settings could not be opened.');
  }
  settings.display ??= defaultDisplay;
  if (!settings.design.appearance) {
    settings.design = upgradeDesign(settings.design);
    await saveSettings();
  } else if (previousStockStyles.has(designHash(settings.design.css))) {
    // Replace the previous stock stylesheet while retaining the visual editor settings.
    settings.design.css = defaults.css;
    await saveSettings();
  }
  draft = settings.design;
  const options = {
    port: settings.port,
    getSnapshot: () => Object.fromEntries(Array.from(readers, ([platform, entry]) => [platform, entry.viewers])),
    getDesign: preview => preview ? draft : settings.design,
    getDisplay: () => settings.display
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
  registerHandlers();
  window = new BrowserWindow({
    width: 1240, height: 850, minWidth: 850, minHeight: 650, autoHideMenuBar: true,
    backgroundColor: '#11151c',
    icon: fileURLToPath(new URL('./app.ico', import.meta.url)),
    webPreferences: {
      contextIsolation: true, sandbox: true,
      preload: fileURLToPath(new URL('./preload.cjs', import.meta.url))
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  await window.loadFile(fileURLToPath(new URL('./index.html', import.meta.url)));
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
    dialog.showErrorBox('Multistream Viewers', error.message);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    activeLogin?.abort();
    overlay?.server.close();
  });
}
