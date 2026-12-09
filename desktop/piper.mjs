import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const engine = {
  url: 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip',
  size: 22477236,
  sha256: 'f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea'
};
const voiceSource = 'https://huggingface.co/rhasspy/piper-voices/resolve/375a0fe641dea077c2a47b4e9a056d6da521eed3/';

const models = JSON.parse(await readFile(new URL('./piper-catalog.json', import.meta.url), 'utf8'));
const defaultVoices = { en: 'en_GB-cori-medium', fi: 'fi_FI-harri-medium' };
export const voices = Object.create(null);
for (const [id, { name, locale, quality, noise, model }] of Object.entries(models)) {
  const language = locale.split('-')[0];
  (voices[language] ??= []).push({ id, name, locale, quality, noise, size: model[0] });
}
for (const [language, id] of Object.entries(defaultVoices)) {
  const catalog = voices[language];
  catalog.unshift(...catalog.splice(catalog.findIndex(voice => voice.id === id), 1));
}
export function normalizeVoiceSettings(value) {
  const language = typeof value?.language === 'string' && Object.hasOwn(voices, value.language) ? value.language : 'en';
  const voice = voices[language].some(model => model.id === value?.voice) ? value.voice : voices[language][0].id;
  const speed = Number.isFinite(value?.speed) && value.speed >= 0.5 && value.speed <= 2 ? value.speed : 1;
  const noise = Number.isFinite(value?.noise) && value.noise >= 0 && value.noise <= 1 ? value.noise : null;
  const volume = Number.isFinite(value?.volume) && value.volume >= 0 && value.volume <= 1 ? value.volume : 1;
  return { language, voice, speed, noise, volume };
}

async function download(url, path, [size, sha256], onBytes, signal) {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]) });
  if (!response.ok || !response.body) throw new Error('Piper download failed.');
  const hash = createHash('sha256');
  let received = 0;
  await pipeline(response.body, async function* (chunks) {
    for await (const chunk of chunks) {
      received += chunk.length;
      if (received > size) throw new Error('Piper download exceeded its expected size.');
      hash.update(chunk);
      onBytes(chunk.length);
      yield chunk;
    }
  }, createWriteStream(path, { flags: 'wx' }));
  if (received !== size || hash.digest('hex') !== sha256) throw new Error('Piper download failed its checksum.');
}

async function exists(path, size) {
  try {
    const info = await stat(path);
    return info.isFile() && (size === undefined || size === info.size);
  }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function withScratch(root, action) {
  await mkdir(root, { recursive: true });
  const scratch = await mkdtemp(join(root, 'tmp-'));
  try { return await action(scratch); }
  finally { await rm(scratch, { recursive: true, force: true, maxRetries: 2 }).catch(() => {}); }
}

export async function voiceDownloaded(root, { voice }) {
  const file = join(root, voice, `${voice}.onnx`);
  return await exists(file, models[voice].model[0]) && await exists(`${file}.json`, models[voice].config[0]);
}

/**
 * Prepare Piper and the selected voice for playback. Reuse cached files and
 * download missing files on demand. Progress covers only the files being
 * downloaded, with sizes in bytes and speed in bytes per second.
 */
export async function prepareVoice(root, settings, report = () => {}, signal = new AbortController().signal) {
  signal.throwIfAborted();
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Piper requires Windows x64.');
  const runtime = join(root, 'piper-2023.11.14-2');
  const executable = join(runtime, 'piper.exe');
  const { voice } = settings;
  const files = models[voice];
  const modelPath = join(root, voice, `${voice}.onnx`);
  const needsRuntime = !await exists(executable);
  const missing = [];
  for (const [path, metadata, suffix] of [[modelPath, files.model, ''], [`${modelPath}.json`, files.config, '.json']]) {
    if (!await exists(path, metadata[0])) missing.push({ path, metadata, url: voiceSource + files.path + suffix });
  }
  const total = (needsRuntime ? engine.size : 0) + missing.reduce((sum, file) => sum + file.metadata[0], 0);
  let received = 0;
  let lastTime = Date.now();
  let lastReceived = 0;
  let bytesPerSecond = 0;
  const reportBytes = count => {
    received += count;
    const now = Date.now();
    const elapsed = now - lastTime;
    if (elapsed < 250 && received !== total) return;
    if (elapsed >= 250) bytesPerSecond = (received - lastReceived) * 1000 / elapsed;
    lastTime = now;
    lastReceived = received;
    report({ received, total, bytesPerSecond });
  };
  if (total) report({ received, total, bytesPerSecond });
  // Verify downloads in scratch space before moving them into the reusable cache.
  if (needsRuntime) {
    await withScratch(root, async scratch => {
      const archive = join(scratch, 'piper.zip');
      await download(engine.url, archive, [engine.size, engine.sha256], reportBytes, signal);
      await run(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', archive, '-C', scratch], {
        timeout: 60000, windowsHide: true, signal
      });
      await rename(join(scratch, 'piper'), runtime);
    });
  }
  if (missing.length) {
    await withScratch(root, async scratch => {
      const target = join(root, voice);
      await mkdir(target, { recursive: true });
      for (const { path, metadata, url } of missing) {
        const temporary = join(scratch, basename(path));
        await download(url, temporary, metadata, reportBytes, signal);
        await rename(temporary, path);
      }
    });
  }
  return { executable, modelPath };
}

export async function synthesizeSpeech(root, settings, input, report, signal) {
  if (typeof input !== 'string' || !input.trim() || input.length > 300) throw new Error('Enter up to 300 characters.');
  const { executable, modelPath } = await prepareVoice(root, settings, report, signal);
  return withScratch(root, async scratch => {
    signal?.throwIfAborted();
    const output = join(scratch, 'speech.wav');
    const args = ['--model', modelPath, '--output_file', output, '--length_scale', String(settings.speed)];
    if (settings.noise !== null) args.push('--noise_scale', String(settings.noise));
    await new Promise((resolve, reject) => {
      const worker = spawn(executable, args, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
      const cancel = () => worker.kill();
      signal?.addEventListener('abort', cancel, { once: true });
      const timeout = setTimeout(() => worker.kill(), 30000);
      let processError;
      worker.on('error', error => { processError = error; });
      worker.stdin.on('error', error => { processError ??= error; });
      worker.on('close', code => {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', cancel);
        if (signal?.aborted) reject(signal.reason);
        else if (processError) reject(processError);
        else if (code === 0) resolve();
        else reject(new Error('Piper could not generate audio.'));
      });
      worker.stdin.end(`${input.trim()}\n`, 'utf8');
    });
    const wav = await readFile(output);
    if (settings.volume === 1) return wav;
    // Piper writes 16-bit PCM. Find the data chunk without modifying the WAV headers.
    for (let offset = 12; offset + 8 <= wav.length;) {
      const length = wav.readUInt32LE(offset + 4);
      const start = offset + 8;
      if (start + length > wav.length) break;
      if (wav.toString('ascii', offset, offset + 4) === 'data') {
        for (let sample = start; sample + 1 < start + length; sample += 2) {
          wav.writeInt16LE(Math.round(wav.readInt16LE(sample) * settings.volume), sample);
        }
        return wav;
      }
      offset = start + length + (length % 2);
    }
    throw new Error('Piper returned an invalid WAV file.');
  });
}
