import { createHash } from 'node:crypto';
import { constants, createWriteStream } from 'node:fs';
import { copyFile, mkdtemp, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const repositoryId = '1488358417';
const releasePath = /^\/sjaaksola\/(multistream-viewers|multistream-helper)\/releases\/tag\/v?\d+\.\d+\.\d+$/;
const cdnHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com']);

/**
 * Look for a newer stable release. The portable asset is optional, so callers
 * can still link to the release page when a verified download is unavailable.
 */
export async function findUpdate(currentVersion, request = fetch) {
  // The numeric repository ID keeps this endpoint stable through a rename.
  const response = await request(`https://api.github.com/repositories/${repositoryId}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Multistream-Helper' },
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) return null;
  const release = await response.json();
  const stable = /^v?(\d+)\.(\d+)\.(\d+)$/;
  const current = /^(\d+)\.(\d+)\.(\d+)(?:-[\w.-]+)?$/.exec(currentVersion);
  const latest = stable.exec(release?.tag_name);
  if (!current || !latest || release.draft || release.prerelease) return null;
  const firstDifference = [1, 2, 3].map(index => Number(latest[index]) - Number(current[index])).find(Boolean);
  if (firstDifference < 0 || (!firstDifference && !currentVersion.includes('-'))) return null;
  const url = new URL(release.html_url);
  if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.hash
      || !releasePath.test(url.pathname)
      || url.pathname.split('/').at(-1) !== release.tag_name) return null;
  const version = latest.slice(1).join('.');
  const name = `Multistream-Helper-${version}-Windows-x64.exe`;
  const assetUrl = url.href.replace('/releases/tag/', '/releases/download/') + `/${name}`;
  const asset = Array.isArray(release.assets) && release.assets.find(item =>
    item?.name === name && item.state === 'uploaded' && item.browser_download_url === assetUrl
      && Number.isSafeInteger(item.size) && item.size > 0 && item.size <= 1024 ** 3
      && /^sha256:[a-f0-9]{64}$/.test(item.digest));
  return { version, url: url.href, portable: asset ? { name, url: assetUrl, size: asset.size, digest: asset.digest } : null };
}

/** Match the downloaded bytes to GitHub's release metadata before exposing the new executable. */
export async function downloadPortable(asset, folder, progress, request = fetch) {
  const signal = AbortSignal.timeout(300_000);
  let url = new URL(asset.url);
  let response = await request(url, { signal, redirect: 'manual' });
  for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status); redirects++) {
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location || redirects >= 3) throw new Error('Invalid release asset redirect.');
    url = new URL(location, url);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !cdnHosts.has(url.hostname)) {
      throw new Error('Unexpected release asset host.');
    }
    response = await request(url, { signal, redirect: 'manual' });
  }
  if (!response.ok || !response.body) throw new Error('Release asset download failed.');
  const scratch = await mkdtemp(join(folder, '.multistream-update-')).catch(async error => {
    await response.body.cancel();
    throw error;
  });
  const temporary = join(scratch, 'package.download');
  const output = join(folder, asset.name);
  const hash = createHash('sha256');
  let received = 0;
  try {
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        received += chunk.length;
        if (received > asset.size) throw new Error('Release asset exceeds its expected size.');
        hash.update(chunk);
        progress(received / asset.size);
        yield chunk;
      }
    }, createWriteStream(temporary, { flags: 'wx' }));
    if (received !== asset.size || `sha256:${hash.digest('hex')}` !== asset.digest) {
      throw new Error('Release asset failed its size or SHA-256 check.');
    }
    await copyFile(temporary, output, constants.COPYFILE_EXCL);
    return output;
  } finally {
    await rm(temporary, { force: true }).catch(() => {});
    await rmdir(scratch).catch(() => {});
  }
}
