# Changelog

This file tracks user-facing changes to Multistream Viewers. Add completed changes under **Unreleased**, then move them to the new version when it ships. Use the same version section in the GitHub Release notes.

Labels: **NEW** for new features, **CHANGED** for changes to existing behavior, **FIX** for bug fixes, **REMOVED** for removed features or UI, and **DOCS** for documentation.

## Unreleased

- **DOCS** Expanded the README with Windows setup, OBS and editor instructions, desktop screenshots, credits, and a roadmap.

## 1.2.3

- **NEW** Added a Windows x64 installer alongside the portable build. Both include the runtime needed to launch the app.
- **NEW** Added the **Platforms only** overlay layout for showing individual platforms and viewer counts.
- **CHANGED** Ordered the account cards as Twitch, Kick, TikTok, YouTube, and Facebook.
- **CHANGED** Added the `developer: djsanttu` credit next to the version number and included the version in the Windows download filenames.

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
