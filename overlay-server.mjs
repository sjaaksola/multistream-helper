import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { appearanceCss } from './appearance.mjs';

const assets = new Map([
  ['/', ['contaner-html.html', 'text/html']],
  ['/contaner-html.html', ['contaner-html.html', 'text/html']],
  ['/container-css.css', ['container-css.css', 'text/css']],
  ['/container-js.js', ['container-js.js', 'text/javascript']],
  ['/favicon.ico', ['desktop/app.ico', 'image/x-icon']]
]);
const chatAssets = new Map([
  ['/chat', ['desktop/chat-overlay.html', 'text/html']],
  ['/chat/', ['desktop/chat-overlay.html', 'text/html']],
  ['/chat-overlay.css', ['desktop/chat-overlay.css', 'text/css']],
  ['/chat-overlay.mjs', ['desktop/chat-overlay.mjs', 'text/javascript']],
  ['/platform-icons.mjs', ['desktop/platform-icons.mjs', 'text/javascript']]
]);

export async function overlayDefaults() {
  const [html, css] = await Promise.all(['contaner-html.html', 'container-css.css']
    .map(file => readFile(new URL(file, import.meta.url), 'utf8')));
  return { html, css, appearance: {} };
}

/**
 * Start the local server for OBS Browser Sources. The desktop supplies design
 * and chat callbacks, while the standalone viewer server only supplies counts.
 * The returned URL contains the actual listening port, including when port is 0.
 */
export function startOverlay({ port, getSnapshot, getDesign, getDisplay, getChat }) {
  const host = '127.0.0.1';
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'");
    const activePort = server.address().port;
    // Validate Host as well as binding to loopback to defend against DNS rebinding.
    if (request.headers.host !== `${host}:${activePort}` && request.headers.host !== `localhost:${activePort}`) {
      response.writeHead(400).end();
      return;
    }
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' }).end();
      return;
    }
    try {
      const url = new URL(request.url, `http://${host}:${activePort}`);
      const { pathname } = url;
      if (getChat && pathname === '/api/chat') {
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(getChat()));
        return;
      }
      const chatAsset = getChat && chatAssets.get(pathname);
      if (chatAsset) {
        const [file, type] = chatAsset;
        const content = await readFile(new URL(file, import.meta.url));
        response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }).end(content);
        return;
      }
      if (pathname === '/api/viewers') {
        const snapshot = getSnapshot();
        if (getDesign && url.searchParams.has('preview') && Object.keys(snapshot).length === 0) {
          Object.assign(snapshot, { twitch: 48, kick: 25, tiktok: 72 });
        }
        if (getDisplay) {
          const { layout, hidden } = getDisplay();
          response.setHeader('X-Overlay-Layout', layout);
          for (const platform of hidden) delete snapshot[platform];
        }
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(snapshot));
        return;
      }
      const isPreview = pathname === '/preview' && Boolean(getDesign);
      const asset = assets.get(isPreview ? '/' : pathname);
      if (!asset) {
        response.writeHead(404).end();
        return;
      }
      const [file, type] = asset;
      if (pathname === '/favicon.ico') {
        const icon = await readFile(new URL(file, import.meta.url));
        response.writeHead(200, { 'Content-Type': type }).end(icon);
        return;
      }
      const isStylesheet = file === 'container-css.css';
      // The draft has its own stylesheet URL so Customize can preview unsaved changes.
      const design = getDesign?.(isPreview || (isStylesheet && url.searchParams.has('preview')));
      let content = !design || file === 'container-js.js'
        ? await readFile(new URL(file, import.meta.url), 'utf8')
        : design[isStylesheet ? 'css' : 'html'];
      if (isStylesheet && design) content += appearanceCss(design.appearance);
      if (isPreview) content = content.replace(/container-css\.css(?=["'])/g, 'container-css.css?preview=1');
      response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }).end(content);
    } catch {
      response.writeHead(500).end();
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      resolve({ server, url: `http://${host}:${server.address().port}/` });
    });
  });
}
