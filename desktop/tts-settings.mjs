/** Connect the settings controls to the local Piper worker through the preload bridge. */
export function setupTts(desktop, dialog, catalog, initial, defaults, translate, previewing) {
  const byId = id => document.getElementById(id);
  const language = byId('tts-language');
  const model = byId('tts-model');
  const speed = byId('tts-speed');
  const noise = byId('tts-noise');
  const volume = byId('tts-volume');
  const reset = byId('tts-reset');
  const confirmation = byId('tts-reset-confirmation');
  const text = byId('tts-text');
  const play = byId('tts-play');
  const status = byId('tts-status');
  const transfer = byId('tts-transfer');
  const progressBar = byId('tts-progress');
  const transferDetails = byId('tts-transfer-details');
  const audio = new Audio();
  const inputs = [language, model, speed, noise, volume, reset];
  let settings = initial;
  let ready = false;
  let busy = false;
  let message = '';
  let audioUrl;
  let previewGeneration = 0;
  let downloadProgress;

  function selectedVoice() {
    return catalog[settings.language].find(voice => voice.id === settings.voice);
  }

  function renderStatus(key = message) {
    message = key;
    const megabytes = Math.ceil(selectedVoice().size / 1e6);
    status.textContent = translate(key || (ready ? 'ttsReady' : 'ttsNotDownloaded'), { size: megabytes });
    play.disabled = busy || !text.value.trim();
  }

  function renderSliders() {
    for (const [slider, output] of [[speed, 'tts-speed-value'], [noise, 'tts-noise-value']]) {
      byId(output).value = slider.valueAsNumber.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 3 });
    }
    byId('tts-volume-value').value = (volume.valueAsNumber / 100).toLocaleString(document.documentElement.lang, { style: 'percent' });
  }

  function renderDownload() {
    transfer.hidden = !downloadProgress;
    progressBar.setAttribute('aria-label', translate('ttsProgress'));
    if (!downloadProgress) return;
    const locale = document.documentElement.lang;
    const format = bytes => (bytes / 1e6).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' MB';
    const { received, total, bytesPerSecond } = downloadProgress;
    progressBar.max = total;
    progressBar.value = received;
    transferDetails.textContent = translate('ttsTransfer', {
      received: format(received), total: format(total), speed: format(bytesPerSecond)
    });
  }

  function localize() {
    const locale = document.documentElement.lang;
    const languages = new Intl.DisplayNames(locale, { type: 'language' });
    const choices = Object.keys(catalog).map(code => [code, languages.of(code)]);
    choices.sort((a, b) => a[1].localeCompare(b[1], locale));
    language.replaceChildren(...choices.map(([code, name]) => new Option(name, code)));
    language.value = settings.language;
    model.replaceChildren(...catalog[settings.language].map(voice =>
      new Option(`${voice.name} (${voice.locale}) · ${translate(voice.quality)}`, voice.id)));
    model.value = settings.voice;
    play.setAttribute('aria-label', translate('ttsPlay'));
    play.title = translate('ttsPlay');
    text.placeholder = translate('ttsPlaceholder');
    renderSliders();
    renderStatus();
    renderDownload();
  }

  function syncInputs() {
    language.value = settings.language;
    speed.value = settings.speed;
    noise.value = settings.noise ?? selectedVoice().noise;
    volume.value = Math.round(settings.volume * 100);
    localize();
  }

  function stopAudio() {
    audio.pause();
    audio.removeAttribute('src');
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = undefined;
    previewing(false);
  }

  async function perform(action, errorKey) {
    if (busy) return;
    const focused = document.activeElement;
    busy = true;
    inputs.forEach(input => { input.disabled = true; });
    renderStatus('');
    try { await action(); }
    catch { renderStatus(errorKey); }
    finally {
      busy = false;
      downloadProgress = undefined;
      renderDownload();
      inputs.forEach(input => { input.disabled = false; });
      if (dialog.open && [...inputs, play].includes(focused) && document.activeElement === document.body) focused.focus();
      renderStatus();
    }
  }

  function saveSettings(next, download = false) {
    void perform(async () => {
      try { await desktop.saveVoice(next); }
      catch {
        syncInputs();
        throw new Error('Voice settings could not be saved.');
      }
      settings = next;
      if (download) {
        stopAudio();
        ready = false;
        syncInputs();
        renderStatus('ttsDownloading');
        await desktop.prepareVoice();
        ready = true;
      } else {
        syncInputs();
      }
      renderStatus('');
    }, download ? 'ttsDownloadFailed' : 'settingsFailed');
  }

  language.addEventListener('change', () => saveSettings({
    ...settings, language: language.value, voice: catalog[language.value][0].id, noise: null
  }, true));
  model.addEventListener('change', () => saveSettings({ ...settings, voice: model.value, noise: null }, true));
  speed.addEventListener('input', renderSliders);
  noise.addEventListener('input', renderSliders);
  volume.addEventListener('input', renderSliders);
  speed.addEventListener('change', () => saveSettings({ ...settings, speed: speed.valueAsNumber }));
  noise.addEventListener('change', () => saveSettings({ ...settings, noise: noise.valueAsNumber }));
  volume.addEventListener('change', () => saveSettings({ ...settings, volume: volume.valueAsNumber / 100 }));
  reset.addEventListener('click', () => confirmation.showModal());
  byId('tts-reset-no').addEventListener('click', () => confirmation.close());
  byId('tts-reset-yes').addEventListener('click', () => {
    confirmation.close();
    saveSettings({ ...defaults }, settings.voice !== defaults.voice);
  });
  desktop.onVoiceProgress(progress => {
    if (!busy) return;
    const firstUpdate = !downloadProgress;
    downloadProgress = progress;
    renderDownload();
    if (firstUpdate && dialog.open) transfer.scrollIntoView({ block: 'nearest' });
  });
  text.addEventListener('input', () => renderStatus());
  text.addEventListener('keydown', event => { if (event.key === 'Enter') play.click(); });
  play.addEventListener('click', () => {
    const sample = text.value.trim();
    if (!sample) return;
    void perform(async () => {
      const generation = ++previewGeneration;
      stopAudio();
      previewing(true);
      renderStatus(ready ? 'ttsGenerating' : 'ttsDownloading');
      try {
        const wav = await desktop.testVoice(sample);
        ready = true;
        if (dialog.open && generation === previewGeneration) {
          audioUrl = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
          audio.src = audioUrl;
          await audio.play();
        } else stopAudio();
      } catch (error) {
        stopAudio();
        if (generation === previewGeneration) throw error;
      }
      renderStatus('');
    }, 'ttsTestFailed');
  });
  audio.addEventListener('ended', stopAudio);
  desktop.onStopVoicePreview(() => { previewGeneration++; stopAudio(); });
  dialog.addEventListener('close', stopAudio);
  byId('browse-voices').addEventListener('click', () => {
    void desktop.browseVoices().catch(() => renderStatus('ttsBrowseFailed'));
  });
  syncInputs();
  void desktop.voiceDownloaded().then(downloaded => {
    if (!busy && settings === initial) {
      ready = downloaded;
      renderStatus();
    }
  }).catch(() => {});
  return localize;
}
