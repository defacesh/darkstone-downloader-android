import React, { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import SectionCard from '../components/SectionCard';
import LegalPage from '../components/LegalPage';
import ChangelogPage from './ChangelogPage';
import { openIssueReport } from '../utils/reportIssue';

const APP_VERSION = '1.0.2';
const APP_DEVELOPER = 'deface.sh';
const APP_LICENSE = 'Apache-2.0';
const GITHUB_URL = 'https://github.com/defacesh/darkstone-downloader-android';
const TECH_STACK = ['Expo', 'React Native', 'yt-dlp', 'FFmpeg', 'Zustand'];

const ERROR_CODES = [
  { code: '403 / SABR', key: 'err_403' },
  { code: '410 / 5xx', key: 'err_5xx' },
  { code: 'BOT CHECK', key: 'err_bot' },
  { code: 'NO STREAM', key: 'err_stream' },
  { code: 'TIMEOUT', key: 'err_network' },
  { code: '404', key: 'err_notfound' },
  { code: 'ENOSPC', key: 'err_storage' },
  { code: 'EACCES', key: 'err_permission' },
  { code: 'INIT', key: 'err_engine' },
];

export default function AboutScreen() {
  const language = useSettingsStore((s) => s.language);
  const [legalOpen, setLegalOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);

  const openGithub = () => {
    Linking.openURL(GITHUB_URL).catch(() => {});
  };

  return (
    <Screen scroll contentContainerStyle={styles.screenContent}>
      <AppHeader title={t(language, 'about.title')} />

      <SectionCard style={styles.heroCard}>
        <View style={styles.heroGlow} />
        <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="cover" />
        <Text style={styles.brandName}>{t(language, 'app_name')}</Text>
        <View style={styles.versionBadge}>
          <View style={styles.versionDot} />
          <Text style={styles.versionBadgeText}>v{APP_VERSION}</Text>
        </View>
        <Text style={styles.heroDesc}>{t(language, 'about.desc')}</Text>

        <Pressable
          onPress={openGithub}
          style={({ pressed }) => [styles.githubButton, pressed && styles.githubButtonPressed]}
        >
          <Text style={styles.githubButtonText}>{t(language, 'about.view_github')}</Text>
          <Text style={styles.githubArrow}>→</Text>
        </Pressable>
      </SectionCard>

      <SectionCard style={styles.card}>
        <Text style={styles.longDesc}>{t(language, 'about.long_desc')}</Text>
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.developer_section')}</Text>
      <SectionCard style={styles.card}>
        <View style={styles.developerRow}>
          <View style={styles.developerAvatar}>
            <Text style={styles.developerAvatarText}>d</Text>
          </View>
          <View style={styles.developerBody}>
            <Text style={styles.developerName}>{APP_DEVELOPER}</Text>
            <Text style={styles.developerRole}>{t(language, 'about.developer_role')}</Text>
          </View>
          <Pressable
            onPress={openGithub}
            hitSlop={8}
            style={({ pressed }) => [styles.developerLink, pressed && styles.rowPressed]}
            accessibilityRole="button"
          >
            <Feather name="github" size={16} color={theme.colors.accent2} />
          </Pressable>
        </View>
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.thanks')}</Text>
      <SectionCard style={styles.card}>
        <Text style={styles.thanksDesc}>{t(language, 'about.thanks_desc')}</Text>
        <View style={styles.divider} />
        <CreditRow name="yt-dlp" desc={t(language, 'about.thanks_ytdlp')} />
        <View style={styles.divider} />
        <CreditRow name="FFmpeg" desc={t(language, 'about.thanks_ffmpeg')} />
        <View style={styles.divider} />
        <CreditRow name="Expo / React Native" desc={t(language, 'about.thanks_expo')} />
        <View style={styles.divider} />
        <CreditRow name="Zustand" desc={t(language, 'about.thanks_zustand')} />
        <View style={styles.divider} />
        <CreditRow name="Piped / Invidious" desc={t(language, 'about.thanks_piped')} />
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.highlights_title')}</Text>
      <SectionCard style={styles.card}>
        <FeatureRow icon="link" title={t(language, 'about.feature_link_title')} desc={t(language, 'about.feature_link_desc')} />
        <View style={styles.divider} />
        <FeatureRow icon="folder" title={t(language, 'about.feature_files_title')} desc={t(language, 'about.feature_files_desc')} />
        <View style={styles.divider} />
        <FeatureRow icon="sliders" title={t(language, 'about.feature_format_title')} desc={t(language, 'about.feature_format_desc')} />
        <View style={styles.divider} />
        <FeatureRow icon="wifi-off" title={t(language, 'about.feature_offline_title')} desc={t(language, 'about.feature_offline_desc')} />
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.scope_title')}</Text>
      <SectionCard style={styles.card}>
        <Text style={styles.paragraph}>{t(language, 'about.scope_body')}</Text>
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.title')}</Text>
      <SectionCard style={styles.card}>
        <InfoRow label={t(language, 'about.version')} value={APP_VERSION} accent />
        <View style={styles.divider} />
        <InfoRow label={t(language, 'about.developer')} value={APP_DEVELOPER} />
        <View style={styles.divider} />
        <InfoRow label={t(language, 'about.license')} value={APP_LICENSE} />
        <View style={styles.divider} />
        <InfoRow label={t(language, 'about.platform')} value={t(language, 'about.platform_value')} />
        <View style={styles.divider} />
        <InfoRow label={t(language, 'about.source')} value="GitHub" onPress={openGithub} />
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.stack')}</Text>
      <SectionCard style={styles.card}>
        <View style={styles.stackRow}>
          {TECH_STACK.map((tech) => (
            <View key={tech} style={styles.stackChip}>
              <Text style={styles.stackChipText}>{tech}</Text>
            </View>
          ))}
        </View>
      </SectionCard>

      <Text style={styles.sectionLabel}>{t(language, 'about.powered_by')}</Text>
      <SectionCard style={styles.card}>
        <InfoRow label="yt-dlp" value={t(language, 'about.role_ytdlp')} />
        <View style={styles.divider} />
        <InfoRow label="FFmpeg" value={t(language, 'about.role_ffmpeg')} />
        <View style={styles.divider} />
        <InfoRow label="Expo / React Native" value={t(language, 'about.role_ui')} />
        <Text style={styles.infraNote}>{t(language, 'about.infra_note')}</Text>
      </SectionCard>

      <Pressable
        onPress={() => setChangelogOpen(true)}
        style={({ pressed }) => [styles.legalButton, pressed && styles.legalButtonPressed]}
        accessibilityRole="button"
      >
        <View style={styles.legalButtonIcon}>
          <Feather name="clock" size={16} color={theme.colors.accent2} />
        </View>
        <View style={styles.legalButtonBody}>
          <Text style={styles.legalButtonTitle}>{t(language, 'about.changelog_button')}</Text>
          <Text style={styles.legalButtonHint} numberOfLines={1}>{t(language, 'about.changelog_hint')}</Text>
        </View>
        <Feather name="chevron-right" size={18} color={theme.colors.textDim} />
      </Pressable>

      <Pressable
        onPress={() => openIssueReport({ language })}
        style={({ pressed }) => [styles.legalButton, pressed && styles.legalButtonPressed]}
        accessibilityRole="button"
      >
        <View style={styles.legalButtonIcon}>
          <Feather name="github" size={16} color={theme.colors.accent2} />
        </View>
        <View style={styles.legalButtonBody}>
          <Text style={styles.legalButtonTitle}>{t(language, 'about.report_issue')}</Text>
          <Text style={styles.legalButtonHint} numberOfLines={1}>{t(language, 'about.report_hint')}</Text>
        </View>
        <Feather name="external-link" size={16} color={theme.colors.textDim} />
      </Pressable>

      <Pressable
        onPress={() => setLegalOpen(true)}
        style={({ pressed }) => [styles.legalButton, pressed && styles.legalButtonPressed]}
        accessibilityRole="button"
      >
        <View style={styles.legalButtonIcon}>
          <Feather name="shield" size={16} color={theme.colors.accent2} />
        </View>
        <View style={styles.legalButtonBody}>
          <Text style={styles.legalButtonTitle}>{t(language, 'about.legal')}</Text>
          <Text style={styles.legalButtonHint} numberOfLines={1}>{t(language, 'about.independence_title')}</Text>
        </View>
        <Feather name="chevron-right" size={18} color={theme.colors.textDim} />
      </Pressable>

      <Text style={styles.sectionLabel}>{t(language, 'about.errors_title')}</Text>
      <SectionCard style={styles.card}>
        {ERROR_CODES.map(({ code, key }, index) => (
          <View key={code}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <View style={styles.errorRow}>
              <View style={styles.errorCode}>
                <Text style={styles.errorCodeText}>{code}</Text>
              </View>
              <Text style={styles.errorDesc}>{t(language, `about.${key}`)}</Text>
            </View>
          </View>
        ))}
      </SectionCard>

      <LegalPage visible={legalOpen} onClose={() => setLegalOpen(false)} />
      <ChangelogPage visible={changelogOpen} onClose={() => setChangelogOpen(false)} />

      <View style={styles.footer}>
        <View style={styles.footerDot} />
        <Text style={styles.footerText}>{t(language, 'about.made_with')} · {APP_VERSION}</Text>
      </View>
    </Screen>
  );
}

function CreditRow({ name, desc }) {
  return (
    <View style={styles.creditRow}>
      <Text style={styles.creditName}>{name}</Text>
      <Text style={styles.creditDesc} numberOfLines={2}>{desc}</Text>
    </View>
  );
}

function FeatureRow({ icon, title, desc }) {
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureIcon}>
        <Feather name={icon} size={15} color={theme.colors.accent2} />
      </View>
      <View style={styles.featureBody}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDesc}>{desc}</Text>
      </View>
    </View>
  );
}

function InfoRow({ label, value, accent = false, onPress }) {
  const content = (
    <View style={styles.row}>
      <View style={styles.rowLeft}>
        <View style={[styles.rowDot, accent && styles.rowDotAccent]} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text style={[styles.value, onPress && styles.valueLink]}>{value}</Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.rowPressed}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingBottom: theme.spacing(8) },
  heroCard: {
    alignItems: 'center',
    paddingVertical: theme.spacing(8),
    paddingHorizontal: theme.spacing(5),
    marginBottom: theme.spacing(3),
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    top: -70,
    width: 220,
    height: 140,
    borderRadius: 999,
    backgroundColor: theme.colors.accentSoft,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    marginBottom: theme.spacing(4),
  },
  brandName: {
    color: theme.colors.text,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  versionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: theme.spacing(2),
    paddingHorizontal: theme.spacing(3),
    paddingVertical: theme.spacing(1),
    borderRadius: 999,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
  },
  versionDot: { width: 6, height: 6, borderRadius: 999, backgroundColor: theme.colors.accent2 },
  versionBadgeText: { color: theme.colors.accent2, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  heroDesc: {
    color: theme.colors.textMuted,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: theme.spacing(4),
  },
  githubButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.spacing(5),
    paddingHorizontal: theme.spacing(5),
    paddingVertical: theme.spacing(3),
    borderRadius: 999,
    backgroundColor: theme.colors.accent,
  },
  githubButtonPressed: { opacity: 0.85 },
  githubButtonText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  githubArrow: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  sectionLabel: {
    color: theme.colors.textDim,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: theme.spacing(2),
    marginTop: theme.spacing(2),
    paddingHorizontal: theme.spacing(1),
  },
  card: { marginBottom: theme.spacing(2), padding: theme.spacing(4) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(3),
    minHeight: 34,
  },
  rowPressed: { opacity: 0.7 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2), flexShrink: 1 },
  rowDot: { width: 6, height: 6, borderRadius: 999, backgroundColor: theme.colors.textDim },
  rowDotAccent: { backgroundColor: theme.colors.accent2 },
  label: { color: theme.colors.textMuted, fontSize: 13.5, fontWeight: '600' },
  value: { color: theme.colors.text, fontSize: 13.5, fontWeight: '700', flexShrink: 0 },
  valueLink: { color: theme.colors.accent2 },
  divider: { height: 1, backgroundColor: theme.colors.borderSoft, marginVertical: theme.spacing(2.5) },
  stackRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) },
  stackChip: {
    paddingHorizontal: theme.spacing(3),
    paddingVertical: theme.spacing(1.5),
    borderRadius: 999,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  stackChipText: { color: theme.colors.textMuted, fontSize: 12, fontWeight: '700' },
  infraNote: {
    color: theme.colors.textDim,
    fontSize: 12,
    lineHeight: 17,
    marginTop: theme.spacing(3),
  },
  longDesc: { color: theme.colors.textMuted, fontSize: 13.5, lineHeight: 21 },
  paragraph: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 20 },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing(3) },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  featureBody: { flex: 1, minWidth: 0 },
  featureTitle: { color: theme.colors.text, fontSize: 13.5, fontWeight: '700', marginBottom: 3 },
  featureDesc: { color: theme.colors.textMuted, fontSize: 12.5, lineHeight: 18 },
  legalSubtitle: {
    color: theme.colors.text,
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: theme.spacing(2),
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing(2),
    marginBottom: theme.spacing(1.5),
  },
  bullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.accent2,
    marginTop: 8,
  },
  legalMuted: { color: theme.colors.textDim, fontSize: 12, lineHeight: 18 },
  legalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(3),
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing(3.5),
    marginBottom: theme.spacing(2),
    ...theme.shadow.card,
  },
  legalButtonPressed: { opacity: 0.85 },
  legalButtonIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legalButtonBody: { flex: 1, minWidth: 0 },
  legalButtonTitle: { color: theme.colors.text, fontSize: 14, fontWeight: '700' },
  legalButtonHint: { color: theme.colors.textDim, fontSize: 12, marginTop: 2 },
  legalCard: {
    backgroundColor: theme.colors.bgSecondary,
    borderColor: theme.colors.borderSoft,
  },
  legalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(2),
    marginBottom: theme.spacing(2),
  },
  legalBar: {
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: theme.colors.accent,
  },
  legalTitle: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  legalText: {
    color: theme.colors.textMuted,
    fontSize: 12.5,
    lineHeight: 19,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing(3),
  },
  errorCode: {
    minWidth: 74,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  errorCodeText: {
    color: theme.colors.accent2,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  errorDesc: {
    flex: 1,
    color: theme.colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  developerRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(3) },
  developerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  developerAvatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  developerBody: { flex: 1, minWidth: 0 },
  developerName: { color: theme.colors.text, fontSize: 15, fontWeight: '800' },
  developerRole: { color: theme.colors.textMuted, fontSize: 12, marginTop: 2 },
  developerLink: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thanksDesc: { color: theme.colors.textMuted, fontSize: 12.5, lineHeight: 19 },
  creditRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing(3) },
  creditName: { color: theme.colors.text, fontSize: 12.5, fontWeight: '800', minWidth: 118 },
  creditDesc: { flex: 1, color: theme.colors.textMuted, fontSize: 12, lineHeight: 18 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: theme.spacing(4),
  },
  footerDot: { width: 6, height: 6, borderRadius: 999, backgroundColor: theme.colors.accent },
  footerText: { color: theme.colors.textDim, fontSize: 12, fontWeight: '600' },
});
