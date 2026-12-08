const artwork = {
  twitch: { path: 'M4 2 2 6v15h5v3l3-3h4L22 13V2H4zm16 10-4 4h-4l-3 3v-3H6V4h14v8zM11 6h2v6h-2zm5 0h2v6h-2z', viewBox: '0 1 24 24' },
  kick: { path: 'M3 2h6v7h3V6h3V2h6v7h-3v3h-3v3h3v3h3v4h-6v-4h-3v-3H9v7H3z' },
  tiktok: { path: 'M14 2h3c.4 2.7 2 4.3 5 4.5v3a9 9 0 0 1-5-1.7V16a6 6 0 1 1-6-6h1v3h-1a3 3 0 1 0 3 3z' },
  youtube: { path: 'M23 7s-.2-1.7-.9-2.4C21.2 3.7 20.2 3.7 20 3.7 16.8 3.5 12 3.5 12 3.5s-4.8 0-8 .2c-.2 0-1.2 0-2.1.9C1.2 5.3 1 7 1 7S.8 9 .8 11v2c0 2 .2 4 .2 4s.2 1.7.9 2.4c.9.9 2.1.9 2.6 1 1.9.2 7.5.2 7.5.2s4.8 0 8-.3c.2 0 1.2 0 2.1-.9.7-.7.9-2.4.9-2.4s.2-2 .2-4v-2c0-2-.2-4-.2-4zM9.5 16V8l7 4-7 4z' },
  facebook: { path: 'M14 24V13h4l.6-4H14V6.5c0-1.2.4-2 2.2-2H19V.2C18.5.1 16.8 0 15 0c-4 0-6.5 2.4-6.5 6.8V9H5v4h3.5v11H14z' }
};
export function platformIcon(platform) {
  const { path, viewBox = '0 0 24 24' } = artwork[platform];
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  icon.classList.add('service-icon', 'service-' + platform);
  icon.setAttribute('viewBox', viewBox);
  icon.setAttribute('aria-hidden', 'true');
  const outline = document.createElementNS(namespace, 'path');
  outline.setAttribute('d', path);
  outline.setAttribute('fill', 'currentColor');
  icon.append(outline);
  return icon;
}