# Multistream Helper release checklist and next steps

[Suomi](NEXT-STEPS-fi.md)

## GitHub and updates

- [x] Rename the app and packages to **Multistream Helper** and keep the existing Windows profile.
- [x] Rename the GitHub repository to `multistream-helper` and update `origin` and the release link. The update API uses the repository ID.
- [ ] Verify accounts, styles, and the OBS URL after upgrading the installed and portable builds.
- [x] Obtain Cako Zone's permission to publish the adapted viewer counter under MIT and include it in the free Windows packages. Keep credit and links to the original counter and YouTube channel in the README.
- [x] Review Git history and packaged files for credentials, local settings, and `.env`. Verify that the Windows packages include the license.
- [x] Make the repository public under MIT and publish the Windows installer and portable build with the English [changelog](CHANGELOG.md) entries in the [1.3.0 release notes](https://github.com/sjaaksola/multistream-helper/releases/tag/v1.3.0).
- [x] Check for a newer stable public GitHub Release when the app opens. Show the version found and offer to open its download page.
- [ ] For installed copies, download and verify the new installer, close the app, install the update, and relaunch. Prepare update metadata and verify the package's authenticity.
- [x] For portable copies, download the matching Windows x64 build and verify its size and SHA-256 against GitHub release metadata. The user opens the new `.exe` manually.
- [x] Verify that the app's update code downloads the public 1.3.0 portable build and checks its size and SHA-256.

## Interface and OBS

- [x] Remove the old `Cako Zone Viewer Counter v1.0.0` header comment from the default HTML and CSS in Customize. Keep the creator credit in the README.
- [x] Use the new app name as the browser page title and the app icon as its favicon.
- [x] Show the main window scrollbar only when the content exceeds the window height.
- [x] After a successful **Save to OBS**, show the active Browser Source URL, which defaults to `http://127.0.0.1:8787/`. Explain that the URL can stay in the field and the user can load the new styling by clicking **Refresh cache of current page** and **OK** in OBS.
- [x] Ask for confirmation before **Load defaults**, with **Yes** and **No** buttons.

## Settings

- [x] Add **General** settings with automatic saving.
- [x] Put **General**, **Streaming accounts**, and **TTS** in separate settings tabs.
- [x] Store the portable Piper engine and voice models beside the `.exe`.
- [x] Store portable styles, public channel names, and ordinary settings beside the `.exe`. Keep credentials and secrets encrypted under the Windows user profile.

### General

- [x] Launch the packaged app when signing in to Windows. For portable builds, use the outer executable as the startup path.
- [x] App language. English by default, with Finnish available. Initial AI-assisted translations are ready for djsanttu to review.
- [x] App theme. Choose **Dark** or **Light**.
- [x] Add an option to check for updates when the app opens.

### Streaming accounts

- [x] Add Twitch browser authorization and sign-in status. Use public chat connections for Kick and TikTok.
- [x] Add service icons and connection shortcuts. Support build-time configuration of a public Twitch Client ID for one-button browser authorization.
- [x] Register and configure Multistream Helper's public Twitch Client ID.
- [x] Verify browser sign-in, viewer updates, and chat speech with a live broadcast in a development build.
- [ ] Evaluate YouTube chat with an API key or Google OAuth and Facebook Page comments with Meta authorization before enabling their TTS switches.
- [x] Add a **TTS** checkbox on each supported Accounts card, independent of **Show in OBS**. Disable it until the channel and required sign-in are available, with a tooltip explaining why.
- [ ] Recheck Twitch and TikTok live chat in the public Windows builds and confirm OBS application audio capture.

### TTS (Text-to-Speech)

- [x] Use Piper to synthesize test speech locally and link to PiperHub's language and voice catalog.
- [x] Queue new chat messages from selected platforms using the Piper voice settings. Add an editable template with username, nickname, platform, and comment placeholders.
- [x] Set the TTS language independently of the app language. Offer the pinned Piper catalog's single-speaker models, with English as the default. Show the selected language's voices in a separate dropdown and download the selected model with progress, size, and speed.
- [x] Add TTS volume and confirm before resetting the voice settings to defaults.
- [x] Add sliders for voice speed (`length_scale`, lower is faster) and voice variation (`noise_scale`, starting at the model default).
- [x] Add a single-line test text field with a round white Play button and black triangle. Read the text with the current voice and settings.
- [x] Document how to capture the TTS audio in OBS Studio.
- [ ] Explore an optional ElevenLabs API integration for more natural-sounding chat TTS voices alongside Piper. Check free-tier limits and whether the intended use requires a paid plan. [ElevenLabs API plans](https://elevenlabs.io/pricing/api)

## Documentation

- [x] Document the server, platform data, saving styles, and updates in the README and expand English source comments.
- [x] Update the README's Windows, OBS, editor, and update instructions. Add screenshots of the main window, editor, live chat, and TTS settings.
- [ ] Add a screenshot of the OBS Browser Source properties.
- [ ] Explore a native OBS Studio plugin when development time allows.
