import { chatFields, chatPlatforms, formatChatSpeech } from './chat-template.mjs';
import { platformIcon } from './platform-icons.mjs';

export function setupChat(desktop, initial, translate, openConnection, initialAccounts, dashboard, visibilityChanged) {
  const byId = id => document.getElementById(id);
  const template = byId('chat-template');
  const variables = byId('chat-template-variables');
  const clientId = byId('twitch-chat-client-id');
  const setup = byId('twitch-chat-setup');
  const setupSignIn = byId('twitch-setup-sign-in');
  const feedback = byId('chat-template-feedback');
  const stop = byId('stop-tts');
  const audiences = new Map();
  const audienceOptions = { everyone: 'chatAudienceEveryone', followers: 'chatAudienceFollowers',
    fans: 'chatAudienceFans', moderators: 'chatAudienceModerators' };
  const stateLabel = { signIn: 'chatSignIn', connectChannel: 'chatConnectChannel', waitingLive: 'chatWaitingLive',
    connecting: 'chatConnecting', listening: 'chatListening', retrying: 'chatRetrying' };
  let state = initial;
  let saved = initial.template;
  let pending = Promise.resolve();
  let signingIn = false;
  let accounts = initialAccounts;
  let loginMessage = '';
  const locked = new Set();
  const toggles = new Map();
  const services = new Map();
  const serviceNames = { ...chatPlatforms, youtube: 'YouTube', facebook: 'Facebook' };
  template.value = saved;
  clientId.value = initial.twitchClientId;

  for (const [platform, name] of Object.entries(chatPlatforms)) {
    const row = document.createElement('label');
    row.textContent = name;
    const select = document.createElement('select');
    select.id = `chat-audience-${platform}`;
    const hint = document.createElement('p');
    hint.className = 'tts-help';
    hint.id = `${select.id}-hint`;
    select.setAttribute('aria-describedby', hint.id);
    const options = Object.entries(audienceOptions).map(([value, key]) => {
      const option = new Option(value, value);
      select.add(option);
      return { option, key: value === 'fans' && platform !== 'tiktok' ? 'chatAudienceSubscribers' : key };
    });
    row.append(select);
    byId('chat-audiences').append(row, hint);
    audiences.set(platform, { select, hint, options });
    select.addEventListener('change', async () => {
      select.disabled = true;
      try { await desktop.setChatAudience(platform, select.value); }
      catch { feedback.textContent = translate('settingsFailed'); }
      finally { select.disabled = false; render(); }
    });
  }
  stop.addEventListener('click', async () => {
    stop.disabled = true;
    try { await desktop.pauseChat(!state.paused); }
    catch { byId('tts-control-status').textContent = translate('chatToggleFailed'); }
    finally { stop.disabled = false; }
  });

  for (const [platform, name] of Object.entries(serviceNames)) {
    const row = document.createElement('article');
    row.className = 'streaming-service';
    const heading = document.createElement('h3');
    heading.append(platformIcon(platform), name);
    const status = document.createElement('p');
    const details = document.createElement('p');
    details.className = 'service-access';
    const actions = document.createElement('div');
    actions.className = 'chat-account-actions';
    const channel = document.createElement('button');
    channel.type = 'button';
    channel.addEventListener('click', () => openConnection(platform));
    actions.append(channel);
    const visibility = document.createElement('label');
    visibility.className = 'settings-toggle';
    const visible = document.createElement('input');
    visible.type = 'checkbox';
    const visibilityText = document.createElement('span');
    visible.checked = dashboard[platform];
    visible.addEventListener('change', async () => {
      const next = visible.checked;
      visible.disabled = true;
      try {
        await desktop.setDashboardVisibility(platform, next);
        visibilityChanged(platform, next);
      } catch {
        visible.checked = dashboard[platform];
        status.textContent = translate('settingsFailed');
      } finally { visible.disabled = false; }
    });
    visibility.append(visible, visibilityText);
    row.append(heading, status, details, visibility, actions);
    byId('streaming-services').append(row);
    services.set(platform, { status, details, actions, channel, visible, visibilityText });
  }

  const twitch = services.get('twitch');
  const signIn = document.createElement('button');
  const signOut = document.createElement('button');
  const cancel = document.createElement('button');
  for (const button of [signIn, signOut, cancel]) button.type = 'button';
  const loginFeedback = document.createElement('p');
  loginFeedback.setAttribute('role', 'status');
  twitch.actions.append(signIn, signOut, cancel);
  twitch.actions.after(loginFeedback);

  function renderExample() {
    const example = formatChatSpeech(template.value.trim() || translate('chatDefaultTemplate'), 'twitch', {
      username: 'sammusic', nickname: 'Sam', comment: translate('chatExampleComment')
    });
    byId('chat-template-example').textContent = translate('chatExample', { example });
  }

  function save() {
    const next = template.value.trim();
    feedback.textContent = '';
    pending = pending.then(async () => {
      if (next === saved) return;
      try {
        await desktop.saveChatTemplate(next);
        saved = next;
      } catch {
        feedback.textContent = translate('settingsFailed');
      }
    });
  }

  template.addEventListener('input', renderExample);
  template.addEventListener('change', save);
  byId('settings').addEventListener('close', save);
  for (const field of chatFields) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `{${field}}`;
    button.addEventListener('click', () => {
      const { selectionStart, selectionEnd, value, maxLength } = template;
      if (value.length - (selectionEnd - selectionStart) + button.textContent.length > maxLength) return;
      template.setRangeText(button.textContent, selectionStart, selectionEnd, 'end');
      template.focus();
      renderExample();
      save();
    });
    variables.append(button);
  }

  function render() {
    stop.textContent = translate(state.paused ? 'chatResume' : 'chatStop');
    for (const [platform, { select, hint, options }] of audiences) {
      if (!select.disabled) select.value = state.audiences[platform];
      for (const { option, key } of options) option.textContent = translate(key);
      const needsFollowerAccess = state.audiences[platform] === 'followers';
      const hintKey = platform === 'kick' && needsFollowerAccess ? 'kickFollowerLimit'
        : platform === 'twitch' && needsFollowerAccess ? (state.canReadTwitchFollowers ? 'twitchFollowerAccess' : 'twitchFollowerSignIn')
          : platform === 'tiktok' && state.audiences[platform] === 'fans' ? 'tiktokFanAccess' : '';
      hint.textContent = hintKey ? translate(hintKey) : '';
      hint.hidden = !hintKey;
    }
    template.placeholder = translate('chatDefaultTemplate');
    variables.setAttribute('aria-label', translate('chatPlaceholders'));
    for (const button of variables.children) button.setAttribute('aria-label', translate('chatPlaceholder', { name: button.textContent }));
    byId('settings-tabs').setAttribute('aria-label', translate('settings'));
    for (const [platform, service] of services) {
      const account = accounts.find(item => item.platform === platform);
      const name = serviceNames[platform];
      service.status.textContent = account?.label ?? translate('disconnected');
      const access = { kick: 'publicChatAccess', tiktok: 'publicChatAccess', youtube: 'youtubeChatAccess', facebook: 'facebookChatAccess' };
      service.details.textContent = platform === 'twitch'
        ? (state.twitchLogin ? translate('twitchChatSignedIn', { user: state.twitchLogin }) : translate('twitchChatSignedOut'))
        : translate(access[platform]);
      service.channel.textContent = account ? translate('changeAccount') : translate('connectTo', { platform: name });
      service.visibilityText.textContent = translate('showOnDashboard');
      service.visible.setAttribute('aria-label', `${name} · ${service.visibilityText.textContent}`);
    }
    signIn.textContent = translate(state.twitchReady ? 'twitchChatSignIn' : 'twitchChatSetup');
    signOut.textContent = translate('twitchChatSignOut');
    cancel.textContent = translate('cancel');
    loginFeedback.textContent = loginMessage ? translate(loginMessage) : '';
    signIn.hidden = Boolean(state.twitchLogin) && !(state.audiences.twitch === 'followers' && !state.canReadTwitchFollowers);
    signOut.hidden = !state.twitchLogin;
    cancel.hidden = !signingIn;
    for (const [platform, { toggle, wrap, status }] of toggles) {
      const item = state.platforms[platform];
      const description = stateLabel[item.state] ? translate(stateLabel[item.state]) : '';
      toggle.disabled = !item.available || locked.has(platform);
      toggle.checked = item.enabled && item.available;
      status.textContent = item.enabled && item.available ? (state.paused ? translate('chatPaused') : description) : '';
      toggle.setAttribute('aria-label', `TTS · ${chatPlatforms[platform]}`);
      if (!item.available) wrap.title = description;
      else wrap.removeAttribute('title');
    }
    renderExample();
  }

  async function authorize(id = '') {
    if (signingIn) return;
    signingIn = true;
    loginMessage = 'browserSignIn';
    signIn.disabled = true;
    render();
    try { await desktop.signInTwitchChat(id); loginMessage = ''; }
    catch { loginMessage = 'twitchChatSignInFailed'; }
    finally {
      signingIn = false;
      signIn.disabled = false;
      render();
    }
  }
  signIn.addEventListener('click', () => {
    if (state.twitchReady) void authorize();
    else setup.showModal();
  });
  byId('twitch-setup-close').addEventListener('click', () => setup.close());
  setupSignIn.addEventListener('click', () => {
    const id = clientId.value.trim();
    if (!/^[a-z0-9]{20,64}$/i.test(id)) {
      clientId.setCustomValidity(translate('invalidTwitchId'));
      clientId.reportValidity();
      return;
    }
    setup.close();
    void authorize(id);
  });
  clientId.addEventListener('input', () => clientId.setCustomValidity(''));
  cancel.addEventListener('click', () => { void desktop.cancel().catch(() => {}); });
  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    try { await desktop.signOutTwitchChat(); loginMessage = ''; }
    catch { loginMessage = 'settingsFailed'; }
    finally { signOut.disabled = false; render(); }
  });
  desktop.onChatChanged(next => { state = next; render(); });

  for (const platform of Object.keys(chatPlatforms)) {
    const card = document.querySelector(`[data-platform="${platform}"]`);
    const wrap = document.createElement('div');
    wrap.className = 'account-chat';
    const label = document.createElement('label');
    label.className = 'show-toggle';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.id = `chat-toggle-${platform}`;
    const status = document.createElement('small');
    status.id = `chat-status-${platform}`;
    status.setAttribute('aria-live', 'polite');
    toggle.setAttribute('aria-describedby', status.id);
    label.append(toggle, 'TTS');
    card.querySelector('.show-toggle').after(wrap);
    wrap.append(label, status);
    toggles.set(platform, { toggle, wrap, status });
    toggle.addEventListener('change', async () => {
      const enabled = toggle.checked;
      locked.add(platform);
      toggle.disabled = true;
      let failed = false;
      try { await desktop.enableChat(platform, enabled); }
      catch { failed = true; }
      finally {
        locked.delete(platform);
        render();
        if (failed) status.textContent = translate('chatToggleFailed');
      }
    });
  }
  render();
  stop.disabled = false;
  return { render, setAccounts(next) { accounts = next; render(); } };
}

export function setupChatAudio(desktop) {
  const audio = new Audio();
  let current;
  let previewing = false;
  function finish() {
    if (!current) return;
    const { id, url } = current;
    current = undefined;
    audio.pause();
    audio.removeAttribute('src');
    URL.revokeObjectURL(url);
    void desktop.chatAudioEnded(id).catch(() => {});
  }
  desktop.onChatAudio((id, wav) => {
    if (previewing) { void desktop.chatAudioEnded(id).catch(() => {}); return; }
    finish();
    const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    current = { id, url };
    audio.src = url;
    void audio.play().catch(() => { if (current?.id === id) finish(); });
  });
  desktop.onChatAudioStop(id => { if (current?.id === id) finish(); });
  audio.addEventListener('ended', finish);
  audio.addEventListener('error', finish);
  return active => {
    previewing = active;
    if (active) finish();
  };
}
