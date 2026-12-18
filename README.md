# DarkStone Downloader (Mobile)

Android-focused mobile downloader built with **React Native + Expo (JavaScript)**.

## Scope

- Same core flow as desktop: paste link -> fetch info -> choose format/quality -> queue/download -> library
- Playlist selection support
- Only **Turkish / English**
- Single **dark theme**

## Tech

- Expo (React Native, JS)
- React Navigation
- Zustand
- expo-file-system / expo-sharing / expo-clipboard

## Run

Quick start with Expo Go (UI only; native yt-dlp unavailable there):

```bash
cd Mobile
npm install
npm run android
```

## Native Android build (recommended for downloads)

The app ships a local native module (`modules/darkstone-downloader`) that wraps
[`youtubedl-android`](https://github.com/yausername/youtubedl-android) (real `yt-dlp` + `ffmpeg`
on device). It is only available in a native build, not in Expo Go.

```bash
cd Mobile
npx expo prebuild -p android --clean
cd android
./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

Notes:
- `ANDROID_HOME` / Android SDK and JDK 17 are required.
- The release APK uses the debug keystore by default (fine for local installs).
- In Expo Go the app falls back to public extraction APIs (best-effort, often blocked by YouTube).

## Notes

- This mobile version is Android-focused.
- Without the native module, the app uses a JS-based metadata/stream resolver (YouTube oEmbed + Piped API fallback) and `expo-file-system` for downloads. Some sources/formats may not be available depending on platform/API availability.
- Files are saved under app document storage (`DarkStone/`).
- Native builds use yt-dlp through the local Expo module; progress is streamed to the UI queue.
