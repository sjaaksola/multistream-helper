/* Cako Zone Viewer Counter v1.0.0 */
const platforms = {
  twitch: { name: 'Twitch', path: 'M4 2 2 6v15h5v3l3-3h4L22 13V2H4zm16 10-4 4h-4l-3 3v-3H6V4h14v8zM11 6h2v6h-2zm5 0h2v6h-2z', color: '#b999ff', viewBox: '0 1 24 24' },
  kick: { name: 'Kick', path: 'M3 2h6v7h3V6h3V2h6v7h-3v3h-3v3h3v3h3v4h-6v-4h-3v-3H9v7H3z', color: '#a8ff60' },
  tiktok: { name: 'TikTok', path: 'M14 2h3c.4 2.7 2 4.3 5 4.5v3a9 9 0 0 1-5-1.7V16a6 6 0 1 1-6-6h1v3h-1a3 3 0 1 0 3 3z', color: '#69eaff' },
  youtube: { name: 'YouTube', path: 'M23 7s-.2-1.7-.9-2.4C21.2 3.7 20.2 3.7 20 3.7 16.8 3.5 12 3.5 12 3.5s-4.8 0-8 .2c-.2 0-1.2 0-2.1.9C1.2 5.3 1 7 1 7S.8 9 .8 11v2c0 2 .2 4 .2 4s.2 1.7.9 2.4c.9.9 2.1.9 2.6 1 1.9.2 7.5.2 7.5.2s4.8 0 8-.3c.2 0 1.2 0 2.1-.9.7-.7.9-2.4.9-2.4s.2-2 .2-4v-2c0-2-.2-4-.2-4zM9.5 16V8l7 4-7 4z', color: '#ff6868' },
  facebook: { name: 'Facebook', path: 'M14 24V13h4l.6-4H14V6.5c0-1.2.4-2 2.2-2H19V.2C18.5.1 16.8 0 15 0c-4 0-6.5 2.4-6.5 6.8V9H5v4h3.5v11H14z', color: '#73a7ff' }
};

function startCounter(widget, totalElement) {
  const list = document.getElementById('platform-list');
  const partial = document.getElementById('viewer-partial');
  const totalRow = totalElement.closest('.counter-main') ?? totalElement;
  const totalDisplay = totalRow.style.display;
  const formatter = new Intl.NumberFormat('en');
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const endpoint = location.pathname === '/preview' ? '/api/viewers?preview=1' : '/api/viewers';
  let frame;
  let shown = null;
  let target;

  function showTotal(total) {
    if (total === target) return;
    target = total;
    cancelAnimationFrame(frame);
    if (total === null || shown === null || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown = total;
      totalElement.textContent = total === null ? '—' : formatter.format(total);
      return;
    }
    const from = shown;
    const start = performance.now();
    function tick(now) {
      const progress = Math.min((now - start) / 650, 1);
      shown = Math.round(from + (total - from) * (1 - (1 - progress) ** 3));
      totalElement.textContent = formatter.format(shown);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  function platformChip(key, count) {
    const { name, path, color, viewBox = '0 0 24 24' } = platforms[key];
    const chip = document.createElement('div');
    chip.className = 'platform-chip';
    chip.title = name;
    chip.style.setProperty('--platform-color', color);
    chip.setAttribute('aria-label', count === null ? `${name}: no data` : `${name}: ${formatter.format(count)} viewers`);
    const icon = document.createElementNS(svgNamespace, 'svg');
    icon.setAttribute('viewBox', viewBox);
    icon.setAttribute('class', 'platform-logo');
    icon.setAttribute('aria-hidden', 'true');
    const outline = document.createElementNS(svgNamespace, 'path');
    outline.setAttribute('d', path);
    icon.append(outline);
    const number = document.createElement('span');
    number.className = 'platform-count';
    number.textContent = count === null ? '—' : formatter.format(count);
    chip.append(icon, number);
    return chip;
  }

  function render(snapshot, layout) {
    const entries = Object.keys(platforms)
      .filter(key => Object.hasOwn(snapshot, key))
      .map(key => {
        const value = snapshot[key];
        return [key, Number.isSafeInteger(value) && value >= 0 ? value : null];
      });
    const counts = entries.map(([, count]) => count).filter(count => count !== null);
    const sum = counts.reduce((total, count) => total + count, 0);
    const total = counts.length && Number.isSafeInteger(sum) ? sum : null;
    const platformsOnly = layout === 'platforms';
    widget.dataset.layout = layout ?? 'breakdown';
    totalRow.style.display = platformsOnly ? 'none' : totalDisplay;
    if (partial) partial.hidden = platformsOnly || total === null || counts.length === entries.length;
    if (list) {
      list.style.display = layout === 'total' || !entries.length ? 'none' : '';
      list.hidden = list.style.display === 'none';
      list.replaceChildren(...entries.map(([key, count]) => platformChip(key, count)));
    }
    showTotal(total);
  }

  async function poll() {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error('Viewer API unavailable');
      render(await response.json(), response.headers.get('X-Overlay-Layout'));
    } catch {
      render({});
    }
    setTimeout(poll, 5000);
  }

  // Shrink wide layouts to fit an OBS source without enlarging the chosen font sizes.
  function fit() {
    if (!widget.offsetWidth || !widget.offsetHeight) return;
    widget.style.zoom = String(Math.min(1, innerWidth / widget.offsetWidth, innerHeight / widget.offsetHeight));
  }
  new ResizeObserver(fit).observe(widget);
  addEventListener('resize', fit);
  fit();
  void poll();
}

const widget = document.getElementById('viewer-widget');
const total = document.getElementById('viewer-total');
if (widget && total) startCounter(widget, total);
