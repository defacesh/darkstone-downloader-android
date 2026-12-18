import { requireNativeModule } from 'expo-modules-core';

// Native yt-dlp bridge (Android). Throws in environments without the native module (e.g. Expo Go).
export default requireNativeModule('DarkStoneDownloader');
