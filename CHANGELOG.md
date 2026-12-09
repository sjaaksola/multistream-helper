# Changelog

This file tracks user-facing changes to Multistream Helper. Add completed changes under **Unreleased**, then move them to the new version when it ships. Use the same version section in the GitHub Release notes.

Labels: **NEW** for new features, **CHANGED** for changes to existing behavior, **FIX** for bug fixes, **REMOVED** for removed features or UI, and **DOCS** for documentation.

## Unreleased

## 1.3.0

- **DOCS** Added the MIT license to the source and Windows packages, documented the original viewer counter credit, and expanded the English source comments.
- **NEW** Added an optional Windows Setup step that installs the Microsoft Visual C++ x64 runtime for Piper when the runtime is missing.
- **FIX** Preserved placeholders in the default chat speech template when localizing the settings.
- **DOCS** Updated Windows release requirements, OBS and TTS instructions, and screenshots.
- **NEW** Added settings for chat message count, display time, vertical position, and message order.
- **FIX** Expanded the Live chats preview to fill the available space with a transparent canvas.
- **NEW** Added a 12-hour (AM/PM) or 24-hour timestamp setting for the chat preview and OBS overlay.
- **NEW** Added a Live chats workspace with per-platform sources, appearance controls, and a separate OBS Browser Source URL.
- **NEW** Added a main-screen visibility setting per platform. Twitch, Kick, and TikTok are shown by default.
- **NEW** Added per-platform TTS audience settings and a main-window control to stop speech, clear the queue, and resume with new messages.
- **FIX** Cleaned names for chat speech by removing emoji and emote codes and converting decorative letters to plain text. Fall back to the username or message when a name is unreadable.
- **NEW** Added portable update downloads with taskbar progress and size and SHA-256 checks against GitHub release metadata.
- **CHANGED** Configured Multistream Helper's public Twitch Client ID so streamers can authorize chat in their browser without entering app credentials.
- **CHANGED** Added service icons and connection shortcuts to Streaming accounts. Twitch builds with a registered app ID can open browser authorization directly.
- **CHANGED** Portable builds keep styles, public channels, and ordinary preferences beside the executable. Account credentials stay encrypted in the Windows profile.
- **NEW** Added opt-in chat speech for Twitch, Kick, and TikTok. Added a customizable speech template with username, nickname, platform, and comment placeholders.
- **CHANGED** Split settings into General, Streaming accounts, and TTS tabs. Moved the developer credit before the version in the main title.
- **NEW** Expanded the Piper catalog to 122 single-speaker models across 36 languages. Added TTS volume, a confirmed reset to defaults, and a download progress bar with transferred size and speed.
- **NEW** Added local Piper voice tests with English and Finnish models, voice speed and variation controls, and a link to the PiperHub catalogue.
- **NEW** Added General settings to launch the packaged Windows app at sign-in and check GitHub for a newer stable release at launch.
- **NEW** Added General settings for English and Finnish and a Dark or Light app theme. Selections take effect without restarting and are saved automatically.
- **CHANGED** Renamed the desktop app to Multistream Helper while keeping the existing Windows profile and OBS address.
- **CHANGED** Updated the default overlay page title and added the app icon as its favicon.
- **FIX** Let the Customize workspace fill the available window height and scroll the main window when the viewport is too short.
- **NEW** Added a confirmation before restoring default styles and an OBS refresh reminder after saving changes.
- **REMOVED** Removed the old boilerplate header comments from the Customize editor.

## 1.2.3

- **NEW** Added a Windows x64 installer alongside the portable build. Both include the runtime needed to launch the app.
- **NEW** Added the **Platforms only** overlay layout for showing individual platforms and viewer counts.
- **CHANGED** Ordered the account cards as Twitch, Kick, TikTok, YouTube, and Facebook.
- **CHANGED** Added the `developer: djsanttu` credit next to the version number and included the version in the Windows download filenames.
- **DOCS** Expanded the README with Windows setup, OBS and editor instructions, desktop screenshots, credits, and a roadmap.

## 1.2.2

- **FIX** Replaced the cached DecAPI Twitch count with IVR and shortened the Twitch polling interval to about 10 seconds.
- **FIX** Switched Kick viewer counts to the livestream endpoint.

## 1.2.1

- **FIX** Aligned the eye and platform icons with their viewer counts in the default overlay.
- **NEW** Added left, center, and right alignment in the visual editor.
- **NEW** Added a Windows app icon and displayed the version number beside the app title.

## 1.2.0

- **NEW** Added **Update status** to check connected channels immediately.
- **NEW** Added a **Visual** editor for font and icon sizes, font weight, colors, background opacity, and text shadow.
- **REMOVED** Removed the unused header, footer, and caption from the default overlay. Moved the sample-count label outside the overlay preview.

## 1.1.0

- **CHANGED** Simplified Twitch and Kick setup to use public channel names. TikTok also connects by public channel name.
- **NEW** Added a **Show in OBS** toggle for each platform and two overlay layouts for the combined total and per-platform counts.

## 1.0.0

- **NEW** Introduced the portable Windows desktop app with a local OBS Browser Source, account status cards, and an HTML/CSS editor with live preview.
- **NEW** Added desktop connections for Twitch, Kick, TikTok LIVE, YouTube, and Facebook.
