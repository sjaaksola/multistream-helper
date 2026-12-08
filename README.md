# Multistream Viewers

Multistream Viewers is a Windows desktop app that shows concurrent viewers from multiple streaming platforms in one transparent OBS Studio Browser Source. The app runs a local server and includes a visual editor with a live preview.

![Multistream Viewers main window with platform cards, visual controls, and a sample overlay](docs/screenshots/windows-app.png)

## Get started on Windows

Choose either Windows x64 build. Both include the runtime needed to launch the desktop app.

| Build | How to start |
| --- | --- |
| Installer | Run `Multistream-Viewers-<version>-Setup-Windows-x64.exe` and follow the setup wizard. Open **Multistream Viewers** from the Start menu afterward. |
| Portable | Run `Multistream-Viewers-<version>-Windows-x64.exe` directly. |

For version 1.2.3, update manually by closing the app and running the newer installer or portable executable. GitHub Releases and in-app update notifications are planned in the [next-release notes](NEXT_RELEASE.txt).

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

1. In Multistream Viewers, click **Copy URL** and keep the app running.
2. In OBS Studio, go to **Sources → + → Browser** and create a source.
3. Leave **Local file** unchecked and paste the copied address into **URL**. The default is `http://127.0.0.1:8787/`. Use the address shown in the app if it chose another port.
4. Start with **Width** set to **600** and **Height** set to **100**, then click **OK**. You can reposition the source in your scene.

![OBS Browser Source properties showing the local overlay URL and a 600 by 100 viewport](docs/screenshots/obs-browser-source.png)

After saving a design, reopen the source's properties and click **Refresh cache of current page**. The same URL can stay in the field. If SE.Live adds a suffix starting with `#`, the overlay still uses the address before it. [OBS Browser Source documentation](https://obsproject.com/kb/browser-source)

## Customize the overlay

- **Show in OBS** controls which platforms appear and count toward the total. The app keeps checking connected channels even when you hide them.
- **Layout** offers **Total + platform counts**, **Total only**, and **Platforms only**. The overlay picks up display changes and viewer counts on its next poll, about every five seconds.
- **Visual** controls horizontal alignment, text and icon sizes, font weight, colors, background opacity, and shadow. **HTML** and **CSS** let you edit the overlay source directly. With zero connected accounts, the preview shows labeled sample counts.
- **Save to OBS** saves the design and makes it available at the same Browser Source address. The preview shows unsaved edits immediately. Use OBS's source refresh to load saved HTML, CSS, or visual changes into an already open source.

![HTML editor next to a live preview of the sample viewer counter](docs/screenshots/overlay-editor.png)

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
| [overlay-server.mjs](overlay-server.mjs), [appearance.mjs](appearance.mjs) | The HTTP server binds to `127.0.0.1` and serves the saved overlay, its draft preview, and `GET /api/viewers`. Visual changes are validated and converted to CSS for the matching design. |
| [contaner-html.html](contaner-html.html), [container-css.css](container-css.css), [container-js.js](container-js.js) | The browser overlay fetches a snapshot of selected counts, renders the requested layout, and scales down to fit the OBS source. |
| [viewer-server.mjs](viewer-server.mjs) | The standalone entry point loads `.env` and supplies cached viewer snapshots to the shared HTTP server. |

The viewer response contains a number or `null` for each selected, connected platform. The desktop preview can use sample data. The live overlay receives data only from the connected platforms. The app stores its connection details and design encrypted for the current Windows user. Keep your standalone `.env` and platform credentials private.

## Roadmap

- [ ] Publish the project and Windows builds on GitHub and add in-app update notifications.
- [ ] Explore a native OBS Studio plugin version when development time allows.

See the [v1.3.0 planning notes](NEXT_RELEASE.txt) for the next release's scope.

## Credits

The idea for this project came from YouTube creator [Cako Zone (@cakozone)](https://www.youtube.com/@cakozone) and their [multistream viewer counter](https://cakozone.com.br/contador/).
