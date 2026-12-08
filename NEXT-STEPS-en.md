# Multistream Helper 1.3.0

[Suomi](NEXT-STEPS-fi.md)

## GitHub and updates

- [ ] Rename the app to **Multistream Helper** and the GitHub repository to `multistream-helper` when releasing 1.3.0. Update the local `origin`, documentation links, package names, and update URLs. Verify that existing accounts, styles, and the OBS URL work after upgrading.
- [ ] Verify the original code license and attribution before making the repository public. Keep `.env`, credentials, and local settings out of source control and release packages.
- [ ] Publish the Windows installer and portable build on GitHub Releases. Record user-facing changes in English in the [changelog](CHANGELOG.md) using `NEW`, `CHANGED`, `FIX`, `REMOVED`, and `DOCS`. Use the version's entries in the GitHub release notes.
- [ ] Check for a newer stable GitHub Release when the app opens. Show the version found and ask whether to download it.
- [ ] For installed copies, download and verify the new installer, close the app, install the update, and relaunch. Prepare update metadata and verify the package's authenticity.
- [ ] For portable copies, download the matching portable build. The user replaces the `.exe` file manually.

## Interface and OBS

- [ ] Remove the old `Cako Zone Viewer Counter v1.0.0` header comment from the default HTML and CSS in Customize. Keep any attribution required by the license.
- [ ] Use the new app name as the browser page title and the app icon as its favicon.
- [ ] Show the main window scrollbar only when the content exceeds the window height.
- [ ] After a successful **Save to OBS**, show the active Browser Source URL, which defaults to `http://127.0.0.1:8787/`. Explain that the URL can stay in the field and the user can load the new styling by clicking **Refresh cache of current page** and **OK** in OBS.
- [ ] Before **Load defaults**, ask “Are you sure you want to restore the default styles?” with **Yes** and **No** buttons.

## Settings

- [ ] Add a settings page with stacked **General**, **Streaming accounts**, and **TTS (Text-to-Speech)** sections. Save changes immediately.
- [ ] Store portable TTS models, styles, public channel names, and other ordinary settings beside the `.exe`. Keep credentials and secrets encrypted under the Windows user profile.

### General

- [ ] Launch the app when Windows starts.
- [ ] App language. English by default, with Finnish available. Start with AI-assisted translations for djsanttu to review.
- [ ] App theme. Choose **Dark** or **Light**.
- [ ] Check for updates when the app opens.

### Streaming accounts

- [ ] Add platform sign-in for chat access and show the sign-in status. Start with Twitch, Kick, and TikTok according to how each platform provides access to chat.
- [ ] Put a **TTS** checkbox next to **Show in OBS** on each Accounts card. The checkbox controls whether that platform's chat is read aloud.
- [ ] When a platform requires sign-in and chat access is missing, disable its TTS checkbox and show the tooltip “Sign in to use TTS.” Enable it when the required access is granted. Keep it available for public chats that can be read without signing in.

### TTS (Text-to-Speech)

- [ ] Use Piper to read chat messages from selected platforms. Explain that voice models download as needed and speech is generated locally. Add a button to open PiperHub's language and voice catalog in a new browser tab.
- [ ] Set the TTS language independently of the app language. Offer English by default and Finnish as an option. Show voices for the selected language in a separate dropdown and download the selected model.
- [ ] Add sliders for voice speed (`length_scale`, lower is faster) and voice variation (`noise_scale`, starting at the model default).
- [ ] Add a single-line test text field with a round white Play button and black triangle. Read the text with the current voice and settings.
- [ ] Document how to capture the TTS audio in OBS Studio.

## Documentation

- [ ] Expand source documentation for the server, platform data, saving styles, releases, and updates.
- [ ] Update the README's Windows, OBS, editor, and update instructions. Capture new screenshots of the main window, editor, and OBS Browser Source settings once 1.3.0 is ready.
- [ ] Explore a native OBS Studio plugin when development time allows.
