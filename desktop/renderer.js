const desktop = window.viewerDesktop;
const byId = id => document.getElementById(id);
const platforms = {
  twitch: { name: 'Twitch', fields: [['handle', 'Channel name']], help: 'Enter the public Twitch username. Viewer data is provided by IVR.' },
  kick: { name: 'Kick', fields: [['handle', 'Channel name']], help: 'Enter the public channel name, as it appears in the Kick channel URL.' },
  tiktok: { name: 'TikTok', fields: [['handle', 'Public username']], help: 'Enter the public account whose LIVE broadcasts you want to monitor.' },
  youtube: { name: 'YouTube', fields: [['clientId', 'Desktop app Client ID'], ['clientSecret', 'Desktop app client secret', 'password']], help: 'Enable YouTube Data API v3 and create a Desktop app OAuth client in Google Cloud. The next step opens Google in your browser.' },
  facebook: { name: 'Facebook', fields: [['pageId', 'Page ID'], ['pageToken', 'Page access token', 'password']], help: 'Enter a Facebook Page ID and a Page access token with permission to read that Page’s live videos.' }
};
const labels = { live: 'LIVE', offline: 'Offline', checking: 'Checking', unavailable: 'Unavailable', reconnect: 'Reconnect', disconnected: 'Disconnected' };
const editor = byId('code');
const dialog = byId('connection');
const form = byId('connection-form');
const buttons = new Map();
const visualControls = new Map();
let activePlatform;
let connecting = false;
let refreshing = false;
let hasAccounts = false;
let defaults;
let design;
let saved;
let display;
let language = 'visual';
let overlayUrl;
let previewTimer;
let revision = 0;

function feedback(message) {
  byId('feedback').textContent = message;
}

function renderAccounts(accounts) {
  hasAccounts = accounts.length > 0;
  byId('update-status').disabled = refreshing || !hasAccounts;
  byId('sample-preview').hidden = hasAccounts;
  for (const [platform, card] of buttons) {
    const account = accounts.find(item => item.platform === platform);
    const status = account?.status || 'disconnected';
    const count = status === 'live' && account.viewers !== null ? ` · ${account.viewers.toLocaleString()} viewers` : '';
    card.dot.className = `dot ${status}`;
    card.label.textContent = labels[status] + count;
    card.handle.textContent = account?.label ?? '—';
    card.handle.title = account?.label ?? '';
    card.connect.textContent = account ? (status === 'reconnect' ? 'Reconnect' : 'Change account') : `Connect to ${platforms[platform].name}`;
    card.remove.hidden = !account;
  }
}

async function updateStatus() {
  refreshing = true;
  const button = byId('update-status');
  const status = byId('status-feedback');
  button.disabled = true;
  button.textContent = 'Checking…';
  status.textContent = '';
  try {
    renderAccounts(await desktop.refreshAccounts());
    status.textContent = `Checked at ${new Date().toLocaleTimeString()}`;
  } catch {
    status.textContent = 'Could not check the accounts.';
  } finally {
    refreshing = false;
    button.textContent = 'Update status';
    button.disabled = !hasAccounts;
  }
}

function openConnection(platform) {
  activePlatform = platform;
  const { name, fields, help } = platforms[platform];
  byId('connection-title').textContent = `Connect to ${name}`;
  byId('connection-help').textContent = help;
  byId('connection-status').textContent = '';
  byId('fields').replaceChildren(...fields.map(([key, title, type = 'text']) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.textContent = title;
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
    const title = document.createElement('div');
    title.className = 'account-title';
    const dot = document.createElement('span');
    dot.setAttribute('aria-hidden', 'true');
    title.append(dot, details.name);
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
    remove.textContent = 'Disconnect';
    remove.setAttribute('aria-label', `Disconnect ${details.name}`);
    remove.addEventListener('click', async () => {
      try {
        await desktop.disconnect(platform);
      } catch {
        feedback('Could not disconnect the account.');
      }
    });
    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'show-toggle';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = !display.hidden.includes(platform);
    toggle.setAttribute('aria-label', `Show ${details.name} in OBS`);
    toggle.addEventListener('change', updateDisplay);
    toggleLabel.append(toggle, 'Show in OBS');
    card.append(title, handle, label, connect, remove, toggleLabel);
    container.append(card);
    buttons.set(platform, { dot, label, handle, connect, remove, toggle });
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
    feedback('Display settings saved.');
    await preview();
  } catch {
    layout.value = display.layout;
    for (const [platform, card] of buttons) card.toggle.checked = !display.hidden.includes(platform);
    feedback('Could not save the display settings.');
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
    editor.setAttribute('aria-label', `${tab.toUpperCase()} source`);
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
    if (revision === current) byId('preview').src = `${overlayUrl}preview?revision=${current}`;
  } catch {
    feedback('Could not update the preview.');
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

async function setup() {
  const state = await desktop.initialize();
  byId('app-version').textContent = `v${state.version}`;
  overlayUrl = state.url;
  byId('obs-url').value = overlayUrl;
  defaults = state.defaults;
  display = state.display;
  const layout = byId('layout');
  layout.value = display.layout;
  layout.addEventListener('change', updateDisplay);
  saved = state.design;
  design = { ...saved };
  buildAccounts();
  buildAppearance(state.appearanceFields);
  renderAccounts(state.accounts);
  desktop.onAccounts(renderAccounts);
  useTab('visual');
  await preview();
  byId('copy-url').addEventListener('click', async () => {
    await desktop.copyUrl();
    feedback('OBS URL copied.');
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
  byId('reset').addEventListener('click', () => {
    design = { ...defaults };
    syncAppearance();
    useTab(language);
    changeDesign();
  });
  byId('save').addEventListener('click', async () => {
    const submitted = { ...design };
    try {
      await desktop.saveDesign(submitted);
      saved = submitted;
      feedback('Saved. Refresh the Browser Source in OBS to load the design.');
    } catch {
      feedback('Could not save the design.');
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
  status.textContent = platforms[activePlatform].fields[0][0] === 'clientId'
    ? 'Complete sign-in in your browser, then return here.'
    : 'Connecting…';
  try {
    await desktop.connect(activePlatform, Object.fromEntries(new FormData(form)));
    dialog.close();
  } catch (error) {
    status.textContent = error.message.replace(/^.*?Error: /, '');
  } finally {
    connecting = false;
    submit.disabled = false;
  }
});

setup().catch(() => feedback('The desktop controls could not be loaded.'));
