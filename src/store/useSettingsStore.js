import { create } from 'zustand';

export const SETTINGS_DEFAULTS = {
  language: 'tr',
  subtitles: false,
  metadata: true,
  proxy: '',
  defaultMediaType: 'video',
  defaultVideoQuality: '720p',
  defaultAudioFormat: 'mp3',
  embedThumbnail: false,
  saveToGallery: true,
  downloadTreeUri: '',
  downloadFolderName: '',
};

export const useSettingsStore = create((set) => ({
  language: 'tr',
  subtitles: false,
  metadata: true,
  proxy: '',
  defaultMediaType: 'video',
  defaultVideoQuality: '720p',
  defaultAudioFormat: 'mp3',
  embedThumbnail: false,
  saveToGallery: true,
  downloadTreeUri: '',
  downloadFolderName: '',
  setDownloadTreeUri: (downloadTreeUri) => set({ downloadTreeUri }),
  setDownloadFolderName: (downloadFolderName) => set({ downloadFolderName }),
  setLanguage: (language) => set({ language }),
  setSubtitles: (subtitles) => set({ subtitles }),
  setMetadata: (metadata) => set({ metadata }),
  setProxy: (proxy) => set({ proxy }),
  setDefaultMediaType: (defaultMediaType) => set({ defaultMediaType }),
  setDefaultVideoQuality: (defaultVideoQuality) => set({ defaultVideoQuality }),
  setDefaultAudioFormat: (defaultAudioFormat) => set({ defaultAudioFormat }),
  setEmbedThumbnail: (embedThumbnail) => set({ embedThumbnail }),
  setSaveToGallery: (saveToGallery) => set({ saveToGallery }),
  resetSettings: () => set(SETTINGS_DEFAULTS),
  hydrateSettings: (saved) =>
    set(() => {
      const next = {};
      if (!saved || typeof saved !== 'object') return next;
      for (const key of Object.keys(SETTINGS_DEFAULTS)) {
        if (saved[key] !== undefined) next[key] = saved[key];
      }
      return next;
    }),
}));
