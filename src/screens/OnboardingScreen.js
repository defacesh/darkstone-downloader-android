import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import FadeIn from '../components/FadeIn';
import PrimaryButton from '../components/PrimaryButton';
import { hasNativeDownloader } from '../services/downloader';

// Native yt-dlp bridge (native APK only).
let nativeDownloader = null;
try {
  nativeDownloader = require('../../modules/darkstone-downloader').default;
} catch {
  nativeDownloader = null;
}

const SLIDES = [
  // Language first so the rest of the onboarding is already localized.
  { icon: 'globe', titleKey: 'onboarding.slide3_title', descKey: 'onboarding.slide3_desc', language: true },
  { icon: 'download', titleKey: 'onboarding.slide1_title', descKey: 'onboarding.slide1_desc' },
  { icon: 'sliders', titleKey: 'onboarding.slide2_title', descKey: 'onboarding.slide2_desc' },
];

export default function OnboardingScreen({ onFinish }) {
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const [index, setIndex] = useState(0);
  const [engineVersion, setEngineVersion] = useState('');
  const [engineState, setEngineState] = useState('idle'); // idle | updating | done | error
  const aliveRef = useRef(true);

  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const updateEngine = async () => {
    if (!nativeDownloader || engineState === 'updating') return;
    setEngineState('updating');
    try {
      await nativeDownloader.updateEngine();
      const version = await nativeDownloader.getVersion().catch(() => '');
      if (!aliveRef.current) return;
      setEngineVersion(String(version || ''));
      setEngineState('done');
    } catch {
      if (aliveRef.current) setEngineState('error');
    }
  };

  // When the last slide is shown, check the engine and update it once if unknown.
  useEffect(() => {
    if (!isLast || !nativeDownloader) return;
    let active = true;
    (async () => {
      try {
        const version = await nativeDownloader.getVersion();
        if (!active) return;
        const text = String(version || '');
        setEngineVersion(text);
        if (!text || text.toLowerCase() === 'unknown') {
          await updateEngine();
        }
      } catch {
        // engine check is best-effort
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLast]);

  const next = () => {
    if (isLast) {
      onFinish({ language });
    } else {
      setIndex((i) => i + 1);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <Text style={styles.brand}>DARKSTONE</Text>
        </View>
        {index > 0 && !isLast ? (
          <Pressable onPress={() => onFinish({ language })} hitSlop={10}>
            <Text style={styles.skip}>{t(language, 'onboarding.skip')}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.hero}>
        <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="cover" />
        <FadeIn key={index} offset={14} duration={300} style={styles.slideBody}>
          <View style={styles.iconWrap}>
            <Feather name={slide.icon} size={22} color={theme.colors.accent2} />
          </View>
          <Text style={styles.title}>{t(language, slide.titleKey)}</Text>
          <Text style={styles.desc}>{t(language, slide.descKey)}</Text>
        </FadeIn>
      </View>

      <View style={styles.bottom}>
        {slide.language ? (
          <View style={styles.langRow}>
            <Pressable
              onPress={() => setLanguage('tr')}
              style={({ pressed }) => [
                styles.langBtn,
                language === 'tr' && styles.langBtnActive,
                pressed && styles.langBtnPressed,
              ]}
            >
              <Text style={[styles.langText, language === 'tr' && styles.langTextActive]}>Türkçe</Text>
              <Text style={styles.langCode}>TR</Text>
            </Pressable>
            <Pressable
              onPress={() => setLanguage('en')}
              style={({ pressed }) => [
                styles.langBtn,
                language === 'en' && styles.langBtnActive,
                pressed && styles.langBtnPressed,
              ]}
            >
              <Text style={[styles.langText, language === 'en' && styles.langTextActive]}>English</Text>
              <Text style={styles.langCode}>EN</Text>
            </Pressable>
          </View>
        ) : null}

        {isLast ? (
          <View style={styles.engineCard}>
            <View style={styles.engineIcon}>
              <Feather name="cpu" size={16} color={theme.colors.accent2} />
            </View>
            <View style={styles.engineBody}>
              <Text style={styles.engineTitle}>{t(language, 'onboarding.engine_title')}</Text>
              <Text style={styles.engineHint} numberOfLines={1}>
                {engineState === 'updating'
                  ? t(language, 'onboarding.engine_updating')
                  : engineState === 'error'
                  ? t(language, 'onboarding.engine_error')
                  : engineVersion
                  ? `yt-dlp ${engineVersion}`
                  : hasNativeDownloader()
                  ? t(language, 'onboarding.engine_checking')
                  : t(language, 'onboarding.engine_native_only')}
              </Text>
            </View>
            {engineState === 'updating' ? (
              <ActivityIndicator size="small" color={theme.colors.accent2} />
            ) : (
              <Pressable
                onPress={updateEngine}
                style={({ pressed }) => [styles.engineBtn, pressed && styles.langBtnPressed]}
              >
                <Feather name="refresh-cw" size={12} color={theme.colors.accent2} />
              </Pressable>
            )}
          </View>
        ) : null}

        <View style={styles.dots}>
          {SLIDES.map((item, i) => (
            <View key={item.titleKey} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>

        <View style={styles.navRow}>
          {index > 0 ? (
            <PrimaryButton
              title={t(language, 'onboarding.back')}
              onPress={() => setIndex((i) => Math.max(0, i - 1))}
              variant="ghost"
              icon="arrow-left"
              style={styles.backBtn}
            />
          ) : null}
          <PrimaryButton
            title={isLast ? t(language, 'onboarding.start') : t(language, 'onboarding.next')}
            onPress={next}
            icon={isLast ? 'check' : 'arrow-right'}
            style={styles.nextBtn}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    paddingHorizontal: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.accent,
    marginRight: 7,
  },
  brand: {
    color: theme.colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  skip: { color: theme.colors.textMuted, fontSize: 13, fontWeight: '700' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    marginBottom: 28,
    ...theme.shadow.glow,
  },
  slideBody: { alignItems: 'center', paddingHorizontal: 8 },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    color: theme.colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 10,
  },
  desc: {
    color: theme.colors.textMuted,
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  bottom: { gap: 14 },
  engineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  engineIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  engineBody: { flex: 1, minWidth: 0 },
  engineTitle: { color: theme.colors.text, fontSize: 12.5, fontWeight: '700' },
  engineHint: { color: theme.colors.textDim, fontSize: 10.5, marginTop: 2 },
  engineBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navRow: { flexDirection: 'row', gap: 10 },
  backBtn: { flex: 1 },
  nextBtn: { flex: 1.6 },
  langRow: { flexDirection: 'row', gap: 10 },
  langBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  langBtnActive: {
    backgroundColor: theme.colors.accentSoft,
    borderColor: theme.colors.accent,
  },
  langBtnPressed: { opacity: 0.85 },
  langText: { color: theme.colors.textMuted, fontSize: 14, fontWeight: '700' },
  langTextActive: { color: theme.colors.text },
  langCode: { color: theme.colors.textDim, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7 },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.border,
  },
  dotActive: {
    width: 20,
    backgroundColor: theme.colors.accent,
  },
});
