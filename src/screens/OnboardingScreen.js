import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import FadeIn from '../components/FadeIn';
import PrimaryButton from '../components/PrimaryButton';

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

  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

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
  bottom: { gap: 16 },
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
