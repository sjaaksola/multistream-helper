export const appearanceFields = {
  alignment: { label: 'Horizontal alignment', default: 'center', options: { left: 'Left', center: 'Center', right: 'Right' } },
  totalSize: { label: 'Total font size', default: 56, min: 16, max: 120, unit: 'px' },
  platformSize: { label: 'Platform font size', default: 24, min: 10, max: 72, unit: 'px' },
  weight: { label: 'Font weight', default: 750, min: 300, max: 900, step: 50 },
  iconSize: { label: 'Icon size', default: 32, min: 12, max: 80, unit: 'px' },
  textColor: { label: 'Text color', default: '#f6f8fc' },
  accentColor: { label: 'Eye icon color', default: '#a8ff60' },
  blur: { label: 'Shadow blur', default: 5, min: 0, max: 24, unit: 'px' },
  shadowOpacity: { label: 'Shadow opacity', default: 60, min: 0, max: 100, unit: '%' },
  backgroundColor: { label: 'Background color', default: '#12171f' },
  backgroundOpacity: { label: 'Background opacity', default: 0, min: 0, max: 100, unit: '%' }
};

export function sanitizeAppearance(input = {}) {
  const result = {};
  for (const [key, field] of Object.entries(appearanceFields)) {
    const value = input?.[key];
    if (field.options) {
      if (typeof value === 'string' && Object.hasOwn(field.options, value)) result[key] = value;
    } else if (typeof field.default === 'string') {
      if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) result[key] = value;
    } else if (Number.isFinite(value)) {
      result[key] = Math.round(Math.max(field.min, Math.min(field.max, value)));
    }
  }
  return result;
}

export function appearanceCss(appearance) {
  // Generate CSS from validated controls so the editor and OBS use the same values.
  const values = sanitizeAppearance(appearance);
  const props = {};
  function set(selector, property, value) {
    props[selector] ??= [];
    props[selector].push(`${property}: ${value};`);
  }
  const total = '#viewer-widget #viewer-total';
  const count = '#viewer-widget .platform-count';
  const text = `${total}, ${count}`;
  const icon = '#viewer-widget .eye, #viewer-widget .platform-logo';
  if ('alignment' in values) {
    const alignment = { left: 'start', center: 'center', right: 'end' }[values.alignment];
    const container = 'body:has(#viewer-widget)';
    set(container, 'justify-items', alignment);
    set(container, 'justify-content', alignment);
  }
  if ('totalSize' in values) set(total, 'font-size', `${values.totalSize}px`);
  if ('platformSize' in values) set(count, 'font-size', `${values.platformSize}px`);
  if ('weight' in values) set(text, 'font-weight', values.weight);
  if ('iconSize' in values) {
    set(icon, 'width', `${values.iconSize}px`);
    set(icon, 'height', `${values.iconSize}px`);
  }
  if ('textColor' in values) set(text, 'color', values.textColor);
  if ('accentColor' in values) set('#viewer-widget .eye', 'color', values.accentColor);
  if ('blur' in values || 'shadowOpacity' in values) {
    const blur = values.blur ?? appearanceFields.blur.default;
    const opacity = values.shadowOpacity ?? appearanceFields.shadowOpacity.default;
    set(text, 'text-shadow', `0 1px ${blur}px rgb(0 0 0 / ${opacity}%)`);
  }
  if ('backgroundColor' in values || 'backgroundOpacity' in values) {
    const color = values.backgroundColor ?? appearanceFields.backgroundColor.default;
    const opacity = values.backgroundOpacity ?? appearanceFields.backgroundOpacity.default;
    const rgb = color.slice(1).match(/../g).map(channel => parseInt(channel, 16)).join(' ');
    set('#viewer-widget', 'background-color', `rgb(${rgb} / ${opacity}%)`);
  }
  return Object.entries(props).map(([selector, rules]) => `\n${selector} { ${rules.join(' ')} }`).join('');
}
