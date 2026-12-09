# Multistream Helper

Multistream Helper is a Windows desktop app that shows multistream viewer counts and live chat in separate OBS Studio Browser Sources. It includes live previews, overlay editors, and local text-to-speech for Twitch, Kick, and TikTok chat. Version 1.2.3 was released as Multistream Viewers.

![Multistream Helper dashboard with platform cards, visual controls, and a viewer count using demo data](docs/screenshots/windows-app.png)

## Get started on Windows

Choose either Windows x64 build. Both include the runtime needed to launch the desktop app.

| Build | How to start |
| --- | --- |
| Installer | Run `Multistream-Helper-<version>-Setup-Windows-x64.exe` and follow the setup wizard. If the Microsoft Visual C++ x64 runtime is missing, Setup offers to download and install it for Piper TTS. Open **Multistream Helper** from the Start menu afterward. |
| Portable | Place `Multistream-Helper-<version>-Windows-x64.exe` in a folder you can write to, then run it directly. |

### Portable release requirements

- **Windows 11 x64** and a writable folder for `Multistream-Helper-Data` beside the executable. The release includes Electron and Node.js. Running the `.exe` requires no separate Node.js, pnpm, or Python installation.
- **OBS Studio** installed if you want to add the overlays or capture the app's audio in a stream.
- **Microsoft Visual C++ Redistributable (x64)** installed for Piper text-to-speech. If the required runtime DLLs are missing, install the current x64 package. [Microsoft download and installation information](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170)
- **Internet access** for live platform data, browser sign-in, and the initial Piper engine and voice download. The TTS download uses `tar.exe`, which ships with Windows 11. Piper generates speech locally after setup. [Windows tar documentation](https://learn.microsoft.com/en-us/windows/tar/)

Download the Windows builds from [GitHub Releases](https://github.com/sjaaksola/multistream-helper/releases). To update version 1.2.3, close the app and run the newer installer or portable executable.

See the [changelog](CHANGELOG.md) for what changed in each version.

## Connect your platforms

Click **Connect to…** on the platform card and enter the requested details. Twitch, Kick, and TikTok need only a public channel name.

| Platform | What to enter |
| --- | --- |
| Twitch | Your public Twitch username. [IVR](https://api.ivr.fi/v2/twitch/user?login=twitch) provides the viewer data. |
| Kick | The channel slug from its public Kick URL. The app reads Kick's website livestream data. |
| TikTok LIVE | Your public TikTok username, with or without the leading `@`. Viewer data comes from the unofficial [TikTok LIVE Connector](https://ttlc.docs.isaackogan.com/guides/room-data/). |
| YouTube | Enable YouTube Data API v3 and enter the client ID and secret of a [Google OAuth Desktop app client](https://developers.google.com/identity/protocols/oauth2/native-app). Pick your channel in the browser. Add your account as a test user if the Google project is in Testing. |
| Facebook | A [Facebook Page ID and Page access token](https://developers.facebook.com/docs/graph-api/reference/page/live_videos/) with access to that Page's live videos. |

The app checks Twitch about every 10 seconds and the other connected platforms about every 20 seconds. Click **Update status** to start a check immediately. Green indicates a live channel, including a stream with zero viewers. **Disconnect** removes the saved account from the app. You can revoke platform authorization separately in the platform's account settings.

A dash indicates an unavailable count. When some selected counts are available, the overlay shows their sum and marks it **Partial**. The platform page and overlay can show different values briefly because their data sources update independently.

## Add the overlay to OBS Studio

1. In the app, click **Copy URL** and keep the app running.
2. In OBS Studio, go to **Sources → + → Browser** and create a source.
3. Leave **Local file** unchecked and paste the copied address into **URL**. The default is `http://127.0.0.1:8787/`. Use the address shown in the app if it chose another port.
4. Start with **Width** set to **600** and **Height** set to **100**, then click **OK**. You can reposition the source in your scene.

After saving a design, reopen the source's properties and click **Refresh cache of current page**. The same URL can stay in the field. If SE.Live adds a suffix starting with `#`, the overlay still uses the address before it. [OBS Browser Source documentation](https://obsproject.com/kb/browser-source)

## Customize the overlay

- **Show in OBS** controls which platforms appear and count toward the total. The app keeps checking connected channels even when you hide them.
- **Layout** offers **Total + platform counts**, **Total only**, and **Platforms only**. The overlay picks up display changes and viewer counts on its next poll, about every five seconds.
- **Visual** controls horizontal alignment, text and icon sizes, font weight, colors, background opacity, and shadow. **HTML** and **CSS** let you edit the overlay source directly. With zero connected accounts, the preview shows labeled sample counts.
- **Save to OBS** saves the design and makes it available at the same Browser Source address. The preview shows unsaved edits immediately. Use OBS's source refresh to load saved HTML, CSS, or visual changes into an already open source.

![HTML editor next to a live preview of the viewer counter with demo data](docs/screenshots/overlay-editor.png)

## Run and build from source

Use Node.js 22 or newer and install the project dependencies. Node.js is needed for development and for the standalone server. The packaged desktop builds include Electron's runtime. [Electron development prerequisites](https://github.com/electron/electron/blob/main/docs/tutorial/tutorial-1-prerequisites.md)

```powershell
pnpm install
pnpm run desktop
pnpm run build:win
pnpm run build:installer
```

The two build commands emit the versioned portable executable and installer in `dist`. The current packaging commands build local artifacts. If pnpm skipped Electron's install script and the development binary is missing, run `node node_modules/electron/install.js` after installing dependencies. The equivalent `npm install` and `npm run …` commands are also supported.

### Standalone server

Use this mode to serve the default overlay from the command line.

```powershell
Copy-Item .env.example .env
# Fill in the platforms you want in .env.
pnpm start
```

Keep the process running and restart it after changing `.env`. Leave platform identifiers empty to omit those platforms. The server uses `VIEWER_PORT`, which defaults to `8787`.

| Platform | Environment variables |
| --- | --- |
| Twitch | `TWITCH_CHANNEL`. To use the [official Twitch API](https://dev.twitch.tv/docs/api/get-started/), also set `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET`. |
| Kick | `KICK_CHANNEL`. To use the [official Kick API](https://docs.kick.com/), also set `KICK_CLIENT_ID` and `KICK_CLIENT_SECRET`. |
| TikTok LIVE | `TIKTOK_USERNAME`. |
| YouTube | `YOUTUBE_API_KEY` and the current broadcast's `YOUTUBE_VIDEO_ID`. Update the ID when the broadcast changes. |
| Facebook | `FACEBOOK_PAGE_ACCESS_TOKEN` and the current `FACEBOOK_LIVE_VIDEO_ID`. Update the ID when the broadcast changes. |

### How the pieces fit together

| Files | Responsibility |
| --- | --- |
| [desktop/main.mjs](desktop/main.mjs), [desktop/preload.cjs](desktop/preload.cjs), [desktop/renderer.js](desktop/renderer.js) | The Electron main process owns encrypted settings, account polling, and the local server. The preload bridge exposes specific actions to the desktop UI, which manages the editor and its draft preview. |
| [desktop/platforms.mjs](desktop/platforms.mjs), [public-viewers.mjs](public-viewers.mjs), [tiktok-viewers.mjs](tiktok-viewers.mjs) | Platform connections and readers turn upstream replies into a live status and a concurrent viewer count. An upstream error remains distinct from a confirmed offline state. |
| [overlay-server.mjs](overlay-server.mjs), [appearance.mjs](appearance.mjs), [desktop/chat-overlay.mjs](desktop/chat-overlay.mjs) | The loopback server serves the viewer overlay at `/` and the chat overlay at `/chat`. The browser sources fetch `/api/viewers` and `/api/chat` respectively. |
| [desktop/chat-sources.mjs](desktop/chat-sources.mjs), [desktop/chat-speech.mjs](desktop/chat-speech.mjs), [desktop/piper.mjs](desktop/piper.mjs) | Platform chat feeds supply the live overlay and the speech queue. Piper synthesizes eligible messages locally. |
| [desktop/settings-storage.mjs](desktop/settings-storage.mjs), [desktop/updates.mjs](desktop/updates.mjs) | Portable settings and encrypted credentials are written separately. Update downloads are checked against the public GitHub release metadata. |
| [contaner-html.html](contaner-html.html), [container-css.css](container-css.css), [container-js.js](container-js.js) | The browser overlay fetches a snapshot of selected counts, renders the requested layout, and scales down to fit the OBS source. |
| [viewer-server.mjs](viewer-server.mjs) | The standalone entry point loads `.env` and supplies cached viewer snapshots to the shared HTTP server. |

The viewer response contains a number or `null` for each selected, connected platform. The desktop preview can use sample data. The live overlay receives data only from the connected platforms. Installed copies store settings and credentials encrypted under the Windows profile. Portable copies keep ordinary settings next to the executable and encrypt credentials under the Windows profile. Keep your standalone `.env` and platform credentials private.

## General settings

Open **Settings → General** to choose English or Finnish and a Dark or Light app theme. Changes take effect immediately and are saved for the next launch. The OBS overlay keeps its saved design.

In Windows builds, **Launch when I sign in to Windows** registers the current executable in Windows Startup Apps. If you move or replace a portable build and want it to start at sign-in, enable the setting from the new executable. **Check for updates at launch** looks for a newer public stable release on GitHub. Portable builds can download the matching Windows x64 executable beside the current app after checking its size and SHA-256 against the GitHub release metadata. Close the current app and open the new executable from the same folder to reuse your settings. Installed builds open the release page.

## Test a TTS voice on Windows

Open **Settings → TTS (Text-to-Speech)**. Choose a language and a single-speaker voice. The pinned Piper catalog contains 122 models across 36 languages. English (Cori) is the default. Enter a line of text and click Play. A smaller **Voice speed** value makes speech faster. **Noise** controls how much the generated voice varies. **TTS volume** ranges from silent to full volume. **Reset to default** asks for confirmation before restoring the original TTS settings. Downloaded voices stay on disk.

Changing a language or voice starts the download for that selection. Pressing Play downloads the selected voice if needed. The progress bar shows the amount downloaded, total size, and transfer rate. The engine is about 23 MB. After downloading, Piper generates speech locally. Portable builds keep the engine and models in `Multistream-Helper-Data/tts` beside the executable. Installed builds use the app's Windows profile. Voice preferences are saved in the encrypted app settings.

The app downloads the [Piper runtime](https://github.com/rhasspy/piper/releases/tag/2023.11.14-2) and pinned [Piper voice files and model cards](https://huggingface.co/rhasspy/piper-voices/tree/375a0fe641dea077c2a47b4e9a056d6da521eed3). Additional models and samples can be explored on [PiperHub](https://piperhub.org/voices/).

![TTS settings showing voice, speed, volume, and the editable chat speech template](docs/screenshots/tts-settings.png)

## Show live chat in OBS

Open **Live chats** in the left tab bar and choose Twitch, Kick, or TikTok as chat sources. Twitch uses the same browser authorization as chat TTS. The feed displays new messages from connected live channels with the selected chat sources. Display and speech settings are independent.

Use the controls to change platform icons, nicknames, timestamps, Unicode emojis, typography, spacing, and message backgrounds. Enable **Show timestamp** to choose a 12-hour (AM/PM) or 24-hour clock. Changes are saved automatically. Click **Copy chat URL** and add it as a separate OBS Browser Source. The default is `http://127.0.0.1:8787/chat`. Keep Multistream Helper running. Use **Settings → Streaming accounts → Show on main screen** to choose which account cards are visible.

Choose how many recent messages to show, whether the chat sits at the top or bottom, and whether the newest or oldest message comes first. The display time runs from when each message arrives and can be set from 1 to 20 seconds.

![Live chats editor with style controls and simulated chat messages](docs/screenshots/live-chat.png)

## Read live chat aloud

Enable **TTS** on the connected Twitch, Kick, or TikTok account card. It works independently of **Show in OBS**. The app reads new messages when the channel is live. Kick and TikTok use public feeds. For Twitch, select **Sign in to Twitch** under **Settings → Streaming accounts** and approve read-only chat access in your browser.

Multistream Helper's registered Public Twitch Client ID is configured in `package.json`. If you distribute a separate app, register it with the redirect URI `http://localhost:8788/oauth/twitch` and set `multistreamOAuth.twitchClientId` to its own public identifier. User authorization tokens remain encrypted under the Windows profile. [Twitch registration and public Client IDs](https://dev.twitch.tv/docs/authentication/register-app/)

For planned chat integrations, public YouTube live chats can be read with a YouTube Data API key or Google OAuth. Meta's live-video comments endpoint requires an authorized token. For Facebook Page integrations, verify Page permissions with the Page access token. [YouTube live chat API](https://developers.google.com/youtube/data/reference/rest/v3/liveChatMessages/streamList) · [Meta Live Video Comments](https://developers.facebook.com/docs/graph-api/reference/live-video/comments/) · [Meta Page permissions](https://developers.facebook.com/docs/graph-api/reference/page/)

In **Settings → TTS**, customize the chat speech template with `{username}`, `{nickname}`, `{platform}`, and `{comment}`. The example changes as you type. An empty field uses the app language's default template.

Under **Who can use TTS?**, choose Everyone, Followers, Subscribers (SuperFans on TikTok), or Moderators separately for Twitch, Kick, and TikTok. Followers includes subscribers and moderators. Subscribers includes moderators, and the channel owner qualifies as a moderator. Twitch follower verification requires the extra follower-read permission and an account that owns or moderates the channel. The public Kick feed can omit follower status, so follower mode only reads confirmed roles. **Stop TTS and clear queue** on the main screen stops the current speech and pauses chat reading. **Resume TTS** reads new eligible messages.

Portable builds save styles, public channel names, and preferences in `Multistream-Helper-Data/settings.json` beside the `.exe`. Keep the `.exe` and that folder together when moving them. Use a folder you can write to. Sign-in tokens and other private credentials stay in `portable-credentials.enc` under the app's Windows profile. On first launch, the portable build imports an older version's saved data automatically. Installed copies continue to use their Windows profile.

To capture the audio in OBS, add **Application Audio Capture (BETA)** and select **Multistream Helper**. Both the voice test and live chat use the app's audio output. If Desktop Audio already captures the app, use one of the two sources to avoid duplicate audio. [OBS application audio capture](https://obsproject.com/kb/application-audio-capture-guide)

## Roadmap

- [ ] Add automatic updates for the Windows Setup edition with package authenticity verification and relaunch.
- [ ] Verify OBS application audio capture with a public Windows build.
- [ ] Add a screenshot of the OBS Browser Source properties.
- [ ] Explore optional ElevenLabs API support for more natural-sounding chat TTS voices. A paid plan may be required. [ElevenLabs API plans](https://elevenlabs.io/pricing/api)
- [ ] Evaluate YouTube and Facebook chat support.
- [ ] Explore a native OBS Studio plugin version when development time allows.

See the release checklist and remaining verification tasks in [English](NEXT-STEPS-en.md) or [Finnish](NEXT-STEPS-fi.md). Shipped features are listed in the [changelog](CHANGELOG.md).

## Credits

Thanks to Cako Zone for inspiring Multistream Helper and giving permission to publish the adapted viewer counter code under the MIT license and include it in the free Windows installer and portable builds. [Original viewer counter](https://cakozone.com.br/contador/) · [Cako Zone on YouTube](https://www.youtube.com/@cakozone)

## License

Multistream Helper is licensed under the [MIT License](LICENSE). Third-party dependencies retain their own licenses.
