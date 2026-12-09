import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { publicChannel } from '../public-viewers.mjs';

const publicPlatforms = ['twitch', 'kick', 'tiktok'];
const platforms = [...publicPlatforms, 'youtube', 'facebook'];

async function readOptional(path, decode) {
  try { return decode(await readFile(path)); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}

async function writeAtomic(path, data) {
  // Replace the previous file only after the new contents have been written.
  await mkdir(dirname(path), { recursive: true });
  const pending = `${path}.tmp`;
  await writeFile(pending, data, { mode: 0o600 });
  await rename(pending, path);
}

function portableAccounts(accounts, strict) {
  const result = {};
  for (const platform of publicPlatforms) {
    const handle = accounts?.[platform]?.handle;
    if (handle === undefined) continue;
    try { result[platform] = publicChannel(platform, handle); }
    catch (error) { if (strict) throw error; }
  }
  return result;
}

// Copy only public channel handles and ordinary preferences into portable JSON.
function portableState(settings) {
  return {
    accounts: portableAccounts(settings.accounts, true),
    design: settings.design, display: settings.display, port: settings.port,
    general: settings.general, tts: settings.tts, dashboard: settings.dashboard, chatOverlay: settings.chatOverlay,
    chat: settings.chat && { template: settings.chat.template, enabled: settings.chat.enabled,
      twitchClientId: settings.chat.twitchClientId, audiences: settings.chat.audiences }
  };
}

function credentials(settings) {
  const accounts = {};
  for (const platform of platforms) {
    const account = settings.accounts?.[platform];
    if (account && (!publicPlatforms.includes(platform) || !account.handle)) accounts[platform] = account;
  }
  return { accounts, twitchChat: settings.twitchChat };
}

/**
 * Open the settings store for the installed or portable app. In portable mode,
 * preferences travel with the executable and credentials stay encrypted in
 * the Windows profile. The caller supplies the encryption functions.
 */
export function createSettingsStorage({ profile, portable, encrypt, decrypt }) {
  const legacy = join(profile, 'settings.enc');
  const local = portable && join(portable, 'settings.json');
  const privateFile = join(profile, 'portable-credentials.enc');
  const decode = bytes => JSON.parse(decrypt(bytes));
  let lastPublic;
  let lastPrivate;
  let queue = Promise.resolve();

  return {
    async load() {
      if (!local) return readOptional(legacy, decode);
      const state = await readOptional(local, bytes => JSON.parse(bytes.toString('utf8')));
      const priv = await readOptional(privateFile, decode);
      // Import legacy data only for a settings file that has not been created yet.
      const old = !state || !priv ? await readOptional(legacy, decode) : undefined;
      if (state !== undefined && (!state || typeof state !== 'object' || Array.isArray(state))) {
        throw new Error('Invalid portable settings.');
      }
      const settings = { ...(state ?? old) };
      const secret = priv ?? credentials(old ?? {});
      if (priv) lastPrivate = JSON.stringify(priv);
      if (state) lastPublic = JSON.stringify(state, null, 2);
      return {
        ...settings,
        accounts: { ...secret.accounts, ...portableAccounts(settings.accounts, Boolean(state)) },
        twitchChat: secret.twitchChat
      };
    },
    save(settings) {
      const ordinary = local ? JSON.stringify(portableState(settings), null, 2) : undefined;
      const confidential = JSON.stringify(local ? credentials(settings) : settings);
      // Serialize saves so rapid edits cannot race on the temporary file.
      const next = queue.catch(() => {}).then(async () => {
        if (confidential !== lastPrivate) {
          await writeAtomic(local ? privateFile : legacy, encrypt(confidential));
          lastPrivate = confidential;
        }
        if (local && ordinary !== lastPublic) {
          await writeAtomic(local, `${ordinary}\n`);
          lastPublic = ordinary;
        }
      });
      queue = next;
      return next;
    }
  };
}
