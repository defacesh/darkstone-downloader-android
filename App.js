import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { theme } from './src/theme/theme';
import { t } from './src/i18n/translations';
import { useSettingsStore } from './src/store/useSettingsStore';
import { useDownloadStore } from './src/store/useDownloadStore';
import BottomDock from './src/components/BottomDock';
import HomeScreen from './src/screens/HomeScreen';
import QueueScreen from './src/screens/QueueScreen';
import LibraryScreen from './src/screens/LibraryScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AboutScreen from './src/screens/AboutScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import { readAppState, writeAppState, clearAppState } from './src/utils/storage';

const SCREENS = {
  home: HomeScreen,
  queue: QueueScreen,
  library: LibraryScreen,
  settings: SettingsScreen,
  about: AboutScreen,
};

const NAV_ITEMS = [
  { key: 'home', icon: 'download', labelKey: 'nav.home' },
  { key: 'queue', icon: 'list', labelKey: 'nav.queue' },
  { key: 'library', icon: 'folder', labelKey: 'nav.library' },
  { key: 'settings', icon: 'settings', labelKey: 'nav.settings' },
  { key: 'about', icon: 'info', labelKey: 'nav.about' },
];

export default function App() {
  const language = useSettingsStore((s) => s.language);
  const activeDownloads = useDownloadStore((s) =>
    s.queue.filter((it) => ['queued', 'downloading', 'fetching', 'merging'].includes(it.status)).length
  );
  const [activeKey, setActiveKey] = useState('home');
  const [mountedTabs, setMountedTabs] = useState({ home: true });
  const [boot, setBoot] = useState(null);

  useEffect(() => {
    setMountedTabs((prev) => (prev[activeKey] ? prev : { ...prev, [activeKey]: true }));
  }, [activeKey]);

  const items = useMemo(
    () =>
      NAV_ITEMS.map((item) => ({
        key: item.key,
        icon: item.icon,
        label: t(language, item.labelKey),
      })),
    [language]
  );

  // Load persisted state (onboarding flag + language) once on boot.
  useEffect(() => {
    let alive = true;
    readAppState().then((state) => {
      if (!alive) return;
      if (state?.settings) useSettingsStore.getState().hydrateSettings(state.settings);
      if (state?.language) useSettingsStore.getState().setLanguage(state.language);
      if (state?.downloadTreeUri) useSettingsStore.getState().setDownloadTreeUri(state.downloadTreeUri);
      if (state?.downloadFolderName) useSettingsStore.getState().setDownloadFolderName(state.downloadFolderName);
      if (Array.isArray(state?.library)) useDownloadStore.getState().setLibrary(state.library);
      if (Array.isArray(state?.queue)) useDownloadStore.getState().setQueue(state.queue);
      setBoot({ onboarded: Boolean(state?.onboarded) });
    });
    return () => {
      alive = false;
    };
  }, []);

  // Persist settings + library + queue (debounced) after boot.
  useEffect(() => {
    if (!boot) return undefined;
    let timer = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const settings = pickSettings(useSettingsStore.getState());
        const library = pickLibrary(useDownloadStore.getState().library);
        const queue = pickQueue(useDownloadStore.getState().queue);
        writeAppState({ settings, language: settings.language, library, queue }).catch(() => {});
      }, 800);
    };
    const unsubSettings = useSettingsStore.subscribe(schedule);
    const unsubDownloads = useDownloadStore.subscribe(schedule);
    return () => {
      if (timer) clearTimeout(timer);
      unsubSettings();
      unsubDownloads();
    };
  }, [boot]);

  const resetApp = async () => {
    await clearAppState();
    useSettingsStore.getState().resetSettings();
    useDownloadStore.getState().clearQueue();
    useDownloadStore.getState().clearLibrary();
    setActiveKey('home');
    setBoot({ onboarded: false });
  };

  const finishOnboarding = async ({ language: chosen }) => {
    const language = chosen || useSettingsStore.getState().language;
    useSettingsStore.getState().setLanguage(language);
    await writeAppState({ onboarded: true, language });
    setBoot({ onboarded: true });
  };


  if (!boot) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.root} />
      </SafeAreaProvider>
    );
  }

  if (!boot.onboarded) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <OnboardingScreen onFinish={finishOnboarding} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={styles.root}>
        <SafeAreaView edges={['top']} style={styles.body}>
          <View style={styles.screens}>
            {Object.entries(SCREENS).map(([key, Component]) =>
              mountedTabs[key] ? (
                <TabScreen key={key} active={key === activeKey}>
                  <Component onResetApp={resetApp} />
                </TabScreen>
              ) : null
            )}
          </View>
        </SafeAreaView>
        <BottomDock
          items={items}
          activeKey={activeKey}
          onChange={setActiveKey}
          badges={{ queue: activeDownloads }}
        />
      </View>
    </SafeAreaProvider>
  );
}

const SETTINGS_TO_PERSIST = [
  'language',
  'subtitles',
  'metadata',
  'proxy',
  'defaultMediaType',
  'defaultVideoQuality',
  'defaultAudioFormat',
  'embedThumbnail',
  'saveToGallery',
  'downloadTreeUri',
  'downloadFolderName',
];

const LIBRARY_FIELDS = [
  'id',
  'title',
  'url',
  'channel',
  'uploader',
  'duration',
  'thumbnail',
  'format',
  'fileUri',
  'fileName',
  'mimeType',
  'size',
  'completedAt',
  'mediaType',
  'mode',
  'quality',
];

function pickSettings(state) {
  const out = {};
  for (const key of SETTINGS_TO_PERSIST) out[key] = state[key];
  return out;
}

function pickLibrary(items) {
  return (Array.isArray(items) ? items : []).slice(0, 100).map((item) => {
    const out = {};
    for (const key of LIBRARY_FIELDS) {
      if (item[key] !== undefined) out[key] = item[key];
    }
    return out;
  });
}

const QUEUE_FIELDS = [
  'id',
  'title',
  'url',
  'channel',
  'uploader',
  'duration',
  'thumbnail',
  'format',
  'mediaType',
  'mode',
  'quality',
  'status',
  'progress',
  'speed',
  'eta',
  'error',
  'size',
  'fileName',
  'fileUri',
  'mimeType',
  'createdAt',
  'completedAt',
];

// Downloads cannot survive an app restart, so restored active items become failed.
const ACTIVE_QUEUE_STATUSES = ['downloading', 'fetching', 'merging'];

function pickQueue(items) {
  return (Array.isArray(items) ? items : []).slice(0, 50).map((item) => {
    const out = {};
    for (const key of QUEUE_FIELDS) {
      if (item[key] !== undefined) out[key] = item[key];
    }
    if (ACTIVE_QUEUE_STATUSES.includes(out.status)) {
      out.status = 'failed';
      out.error = 'Interrupted by app restart';
    }
    return out;
  });
}

/**
 * Keeps every tab mounted so in-progress work (pasted URL, fetched metadata,
 * selections) survives tab switches, while animating the active one in.
 */
function TabScreen({ active, children }) {
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    if (!active) {
      // Hide instantly so stacked screens never cover the active one.
      progress.setValue(0);
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [active, progress]);

  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: active ? 1 : 0,
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  body: { flex: 1 },
  screens: { flex: 1 },
});
