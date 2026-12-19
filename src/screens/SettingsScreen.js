import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Animated, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import { useDownloadStore } from '../store/useDownloadStore';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import SectionCard from '../components/SectionCard';
import ConfirmDialog from '../components/ConfirmDialog';
import usePressScale from '../hooks/usePressScale';
import { qualityLabel } from '../utils/qualityLabels';
import { writeAppState } from '../utils/storage';
import * as FileSystem from 'expo-file-system/legacy';

// Native yt-dlp bridge (native APK only).
let nativeDownloader = null;
try {
  nativeDownloader = require('../../modules/darkstone-downloader').default;
} catch {
  nativeDownloader = null;
}

const VIDEO_QUALITIES = ['max', '2160p', '1440p', '1080p', '720p', '480p', '360p'];
const AUDIO_FORMATS = ['mp3', 'm4a', 'aac', 'opus', 'flac', 'wav', 'ogg'];
const PROXY_PATTERN = /^(https?|socks4a?|socks5h?):\/\/(?:[^@\s/]+@)?[^\s/:]+(:\d{1,5})?\/?$/;

export default function SettingsScreen({ onResetApp }) {
  const language = useSettingsStore((s) => s.language);
  const subtitles = useSettingsStore((s) => s.subtitles);
  const metadata = useSettingsStore((s) => s.metadata);
  const proxy = useSettingsStore((s) => s.proxy);
  const defaultMediaType = useSettingsStore((s) => s.defaultMediaType);
  const defaultVideoQuality = useSettingsStore((s) => s.defaultVideoQuality);
  const defaultAudioFormat = useSettingsStore((s) => s.defaultAudioFormat);
  const embedThumbnail = useSettingsStore((s) => s.embedThumbnail);
  const saveToGallery = useSettingsStore((s) => s.saveToGallery);
  const downloadTreeUri = useSettingsStore((s) => s.downloadTreeUri);
  const downloadFolderName = useSettingsStore((s) => s.downloadFolderName);

  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const setSubtitles = useSettingsStore((s) => s.setSubtitles);
  const setMetadata = useSettingsStore((s) => s.setMetadata);
  const setProxy = useSettingsStore((s) => s.setProxy);
  const setDefaultMediaType = useSettingsStore((s) => s.setDefaultMediaType);
  const setDefaultVideoQuality = useSettingsStore((s) => s.setDefaultVideoQuality);
  const setDefaultAudioFormat = useSettingsStore((s) => s.setDefaultAudioFormat);
  const setEmbedThumbnail = useSettingsStore((s) => s.setEmbedThumbnail);
  const setSaveToGallery = useSettingsStore((s) => s.setSaveToGallery);
  const setDownloadTreeUri = useSettingsStore((s) => s.setDownloadTreeUri);
  const setDownloadFolderName = useSettingsStore((s) => s.setDownloadFolderName);

  const clearQueue = useDownloadStore((s) => s.clearQueue);
  const clearLibrary = useDownloadStore((s) => s.clearLibrary);

  const proxyValue = proxy.trim();
  const proxyInvalid = useMemo(
    () => proxyValue.length > 0 && !PROXY_PATTERN.test(proxyValue),
    [proxyValue]
  );

  const [engineVersion, setEngineVersion] = useState('');
  const [dialog, setDialog] = useState(null);
  const [folderDenied, setFolderDenied] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!nativeDownloader) return undefined;
    nativeDownloader
      .getVersion()
      .then((version) => {
        if (alive) setEngineVersion(String(version || ''));
      })
      .catch(() => {
        if (alive) setEngineVersion('');
      });
    return () => {
      alive = false;
    };
  }, []);

  const onUpdateEngine = async () => {
    if (!nativeDownloader) {
      Alert.alert(t(language, 'settings.engine'), t(language, 'settings.engine_native_only'));
      return;
    }
    setUpdating(true);
    try {
      await nativeDownloader.updateEngine();
      const version = await nativeDownloader.getVersion().catch(() => '');
      setEngineVersion(String(version || ''));
      Alert.alert(t(language, 'settings.engine'), t(language, 'settings.engine_updated'));
    } catch (err) {
      Alert.alert(t(language, 'settings.engine'), `${t(language, 'settings.engine_failed')}\n${err?.message || ''}`);
    } finally {
      setUpdating(false);
    }
  };

  const openConfirm = (config) => setDialog(config);

  const closeDialog = () => setDialog(null);

  const onPickFolder = async () => {
    try {
      const result = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!result.granted) {
        setFolderDenied(true);
        return;
      }
      const uri = result.directoryUri;
      const rawName = decodeURIComponent(String(uri).split('/').pop() || '');
      const name = rawName.replace(/^primary:/, '') || 'Folder';
      setDownloadTreeUri(uri);
      setDownloadFolderName(name);
      await writeAppState({ downloadTreeUri: uri, downloadFolderName: name });
    } catch (err) {
      Alert.alert(t(language, 'settings.download_dir'), String(err?.message || err));
    }
  };

  const onResetFolder = async () => {
    setDownloadTreeUri('');
    setDownloadFolderName('');
    await writeAppState({ downloadTreeUri: '', downloadFolderName: '' });
  };

  const confirmReset = () =>
    openConfirm({
      icon: 'alert-triangle',
      title: t(language, 'settings.reset_app'),
      message: t(language, 'settings.reset_app_confirm'),
      confirmLabel: t(language, 'settings.reset_app'),
      danger: true,
      action: () => onResetApp?.(),
    });

  const confirmClear = (kind) => {
    if (kind === 'queue') {
      openConfirm({
        icon: 'trash-2',
        title: t(language, 'settings.clear_queue'),
        message: t(language, 'settings.clear_queue_confirm'),
        confirmLabel: t(language, 'settings.clear_queue'),
        danger: true,
        action: clearQueue,
      });
    } else {
      openConfirm({
        icon: 'trash',
        title: t(language, 'settings.clear_library'),
        message: t(language, 'settings.clear_library_confirm'),
        confirmLabel: t(language, 'settings.clear_library'),
        danger: true,
        action: clearLibrary,
      });
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.screenContent}>
      <AppHeader title={t(language, 'settings.title')} />

      <SectionLabel icon="globe" label={t(language, 'settings.category_app')} />
      <SectionCard style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderText}>
            <Text style={styles.cardTitle}>{t(language, 'settings.language')}</Text>
            <Text style={styles.cardHint}>Türkçe / English</Text>
          </View>
          <View style={styles.valuePill}>
            <Text style={styles.valuePillText}>{language.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.segmentWrap}>
          <LangButton label="Türkçe" short="TR" active={language === 'tr'} onPress={() => setLanguage('tr')} />
          <LangButton label="English" short="EN" active={language === 'en'} onPress={() => setLanguage('en')} />
        </View>
      </SectionCard>

      <SectionLabel icon="download" label={t(language, 'settings.defaults')} />
      <SectionCard style={styles.card}>
        <Text style={styles.cardTitle}>{t(language, 'settings.default_type')}</Text>
        <View style={styles.chipRow}>
          <Chip label={t(language, 'settings.video')} active={defaultMediaType === 'video'} onPress={() => setDefaultMediaType('video')} />
          <Chip label={t(language, 'settings.audio')} active={defaultMediaType === 'audio'} onPress={() => setDefaultMediaType('audio')} />
        </View>

        <View style={styles.divider} />

        <Text style={styles.cardTitle}>{t(language, 'settings.video_quality')}</Text>
        <View style={styles.chipRow}>
          {VIDEO_QUALITIES.map((quality) => (
            <Chip
              key={quality}
              label={qualityLabel(language, quality)}
              active={defaultVideoQuality === quality}
              onPress={() => setDefaultVideoQuality(quality)}
            />
          ))}
        </View>

        <View style={styles.divider} />

        <Text style={styles.cardTitle}>{t(language, 'settings.audio_format')}</Text>
        <View style={styles.chipRow}>
          {AUDIO_FORMATS.map((format) => (
            <Chip
              key={format}
              label={format.toUpperCase()}
              active={defaultAudioFormat === format}
              onPress={() => setDefaultAudioFormat(format)}
            />
          ))}
        </View>
      </SectionCard>

      <SectionLabel icon="image" label={t(language, 'settings.category_media')} />
      <SectionCard style={styles.card}>
        <SettingToggleRow icon="message-square" label={t(language, 'settings.subtitles')} value={!!subtitles} onValueChange={setSubtitles} />
        <View style={styles.divider} />
        <SettingToggleRow icon="tag" label={t(language, 'settings.metadata')} value={!!metadata} onValueChange={setMetadata} />
        <View style={styles.divider} />
        <SettingToggleRow icon="image" label={t(language, 'settings.embed_thumbnail')} value={!!embedThumbnail} onValueChange={setEmbedThumbnail} />
        <View style={styles.divider} />
        <SettingToggleRow icon="download" label={t(language, 'settings.save_to_gallery')} value={!!saveToGallery} onValueChange={setSaveToGallery} />
      </SectionCard>

      <SectionLabel icon="server" label={t(language, 'settings.category_network')} />
      <SectionCard style={styles.card}>
        <Text style={styles.cardTitle}>{t(language, 'settings.proxy')}</Text>
        <TextInput
          value={proxy}
          onChangeText={setProxy}
          placeholder={t(language, 'settings.proxy_placeholder')}
          placeholderTextColor={theme.colors.textDim}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, proxyInvalid && styles.inputInvalid]}
        />
        {proxyInvalid ? (
          <View style={styles.proxyErrorRow}>
            <Feather name="alert-circle" size={13} color={theme.colors.danger} />
            <Text style={styles.proxyErrorText}>{t(language, 'settings.proxy_invalid')}</Text>
          </View>
        ) : proxyValue.length > 0 ? (
          <View style={styles.proxyStatusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.proxyStatusText} numberOfLines={1}>{proxyValue}</Text>
          </View>
        ) : null}
      </SectionCard>

      <SectionLabel icon="cpu" label={t(language, 'settings.engine')} />
      <SectionCard style={styles.card}>
        <View style={styles.engineRow}>
          <View style={styles.rowIcon}>
            <Feather name="cpu" size={14} color={theme.colors.accent2} />
          </View>
          <View style={styles.engineTextWrap}>
            <Text style={styles.cardTitle}>{t(language, 'settings.engine_version')}</Text>
            <Text style={styles.cardHint} numberOfLines={1}>
              {engineVersion || (nativeDownloader ? '...' : t(language, 'settings.engine_native_only'))}
            </Text>
          </View>
          <Pressable
            onPress={onUpdateEngine}
            disabled={updating}
            style={({ pressed }) => [
              styles.engineButton,
              pressed && styles.engineButtonPressed,
              updating && styles.engineButtonDisabled,
            ]}
          >
            <View style={styles.engineButtonInner}>
              <Feather name="refresh-cw" size={12} color={theme.colors.accent2} />
              <Text style={styles.engineButtonText}>
                {updating ? '...' : t(language, 'settings.engine_update')}
              </Text>
            </View>
          </Pressable>
        </View>
      </SectionCard>

      <SectionLabel icon="folder" label={t(language, 'settings.category_storage')} />
      <SectionCard style={styles.card}>
        <View style={styles.locationRow}>
          <View style={styles.locationIcon}>
            <Feather name="folder" size={17} color={theme.colors.accent2} />
          </View>
          <View style={styles.locationTextWrap}>
            <Text style={styles.cardTitle}>{t(language, 'settings.download_dir')}</Text>
            <Text style={styles.cardHint}>
              {downloadTreeUri
                ? downloadFolderName || downloadTreeUri
                : t(language, 'settings.download_dir_desc')}
            </Text>
          </View>
        </View>

        <View style={styles.folderActions}>
          <Pressable
            onPress={onPickFolder}
            style={({ pressed }) => [styles.folderBtn, styles.folderBtnPrimary, pressed && styles.actionRowPressed]}
          >
            <Feather name="folder-plus" size={14} color={theme.colors.accent2} />
            <Text style={styles.folderBtnText}>{t(language, 'settings.choose_folder')}</Text>
          </Pressable>
          {downloadTreeUri ? (
            <Pressable
              onPress={onResetFolder}
              style={({ pressed }) => [styles.folderBtn, pressed && styles.actionRowPressed]}
            >
              <Feather name="rotate-ccw" size={14} color={theme.colors.textMuted} />
              <Text style={[styles.folderBtnText, { color: theme.colors.textMuted }]}>
                {t(language, 'settings.reset_folder')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SectionCard>

      <SectionLabel icon="database" label={t(language, 'settings.data')} />
      <SectionCard style={styles.card}>
        <ActionRow
          icon="trash-2"
          label={t(language, 'settings.clear_queue')}
          onPress={() => confirmClear('queue')}
        />
        <View style={styles.divider} />
        <ActionRow
          icon="trash"
          label={t(language, 'settings.clear_library')}
          onPress={() => confirmClear('library')}
        />
        <View style={styles.divider} />
        <ActionRow
          icon="alert-triangle"
          label={t(language, 'settings.reset_app')}
          onPress={confirmReset}
          danger
        />
      </SectionCard>

      <View style={styles.footerNote}>
        <View style={styles.footerAccent} />
        <Text style={styles.footerText}>{t(language, 'settings.about_note')}</Text>
      </View>

      <ConfirmDialog
        visible={folderDenied}
        icon="shield-off"
        title={t(language, 'settings.folder_permission_denied_title')}
        message={t(language, 'settings.folder_permission_denied_desc')}
        confirmLabel={t(language, 'settings.folder_retry')}
        cancelLabel={t(language, 'common.cancel')}
        confirmOnly
        onCancel={() => setFolderDenied(false)}
        onConfirm={() => {
          setFolderDenied(false);
          onPickFolder();
        }}
      />

      <ConfirmDialog
        visible={Boolean(dialog)}
        icon={dialog?.icon}
        title={dialog?.title || ''}
        message={dialog?.message}
        confirmLabel={dialog?.confirmLabel || t(language, 'common.ok')}
        cancelLabel={t(language, 'common.cancel')}
        danger={Boolean(dialog?.danger)}
        onCancel={closeDialog}
        onConfirm={() => {
          const action = dialog?.action;
          closeDialog();
          action?.();
        }}
      />
    </Screen>
  );
}

function SectionLabel({ icon, label }) {
  return (
    <View style={styles.sectionLabelRow}>
      <Feather name={icon} size={11} color={theme.colors.accent2} />
      <Text style={styles.sectionLabelText}>{label}</Text>
    </View>
  );
}

function LangButton({ label, short, active, onPress }) {
  const press = usePressScale(0.96);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[styles.langBtn, active && styles.langBtnActive]}
    >
      <Animated.View style={{ transform: [{ scale: press.scale }] }}>
        <View style={styles.langBtnTop}>
          <Text style={[styles.langShort, active && styles.langShortActive]}>{short}</Text>
          {active ? <View style={styles.activeDot} /> : null}
        </View>
        <Text style={[styles.langBtnText, active && styles.langBtnTextActive]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function Chip({ label, active, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.chipPressed]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function SettingToggleRow({ label, value, onValueChange, icon }) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.switchText}>
        {icon ? (
          <View style={styles.rowIcon}>
            <Feather name={icon} size={14} color={theme.colors.accent2} />
          </View>
        ) : null}
        <Text style={styles.cardTitle}>{label}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.colors.border, true: theme.colors.accent }}
        thumbColor={value ? '#FFFFFF' : theme.colors.textMuted}
        ios_backgroundColor={theme.colors.border}
      />
    </View>
  );
}

function ActionRow({ label, onPress, danger = false, icon }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.actionRow, pressed && styles.actionRowPressed]}>
      <View style={styles.actionLeft}>
        {icon ? (
          <Feather
            name={icon}
            size={14}
            color={danger ? theme.colors.danger : theme.colors.accent2}
          />
        ) : null}
        <Text style={[styles.actionLabel, danger && styles.actionLabelDanger]}>{label}</Text>
      </View>
      <Text style={[styles.actionChevron, danger && styles.actionLabelDanger]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingBottom: theme.spacing(8) },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: theme.spacing(2),
    marginTop: theme.spacing(2),
    paddingHorizontal: theme.spacing(1),
  },
  sectionLabelText: {
    color: theme.colors.textDim,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  card: { marginBottom: theme.spacing(2), padding: theme.spacing(4) },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.spacing(3) },
  cardHeaderText: { flex: 1 },
  cardTitle: { color: theme.colors.text, fontSize: 15, fontWeight: '700' },
  cardHint: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: theme.spacing(1) },
  valuePill: {
    minWidth: 44,
    paddingHorizontal: theme.spacing(3),
    paddingVertical: theme.spacing(1.5),
    borderRadius: 999,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valuePillText: { color: theme.colors.accent2, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  segmentWrap: { flexDirection: 'row', gap: theme.spacing(3), marginTop: theme.spacing(4) },
  langBtn: {
    flex: 1,
    minHeight: 72,
    paddingVertical: theme.spacing(3),
    paddingHorizontal: theme.spacing(4),
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bgSecondary,
    justifyContent: 'space-between',
  },
  langBtnActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  langBtnPressed: { opacity: 0.92 },
  langBtnTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing(2) },
  langShort: { color: theme.colors.textDim, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  langShortActive: { color: theme.colors.accent2 },
  activeDot: { width: 8, height: 8, borderRadius: 999, backgroundColor: theme.colors.accent2 },
  langBtnText: { color: theme.colors.textMuted, fontSize: 15, fontWeight: '600' },
  langBtnTextActive: { color: theme.colors.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2), marginTop: theme.spacing(3) },
  chip: {
    paddingHorizontal: theme.spacing(3.5),
    paddingVertical: theme.spacing(2),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bgSecondary,
  },
  chipActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  chipPressed: { opacity: 0.85 },
  chipText: { color: theme.colors.textMuted, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: theme.colors.accent2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing(4), minHeight: 52 },
  switchText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2.5), paddingRight: theme.spacing(2) },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: theme.spacing(4) },
  input: {
    marginTop: theme.spacing(4),
    backgroundColor: theme.colors.bgSecondary,
    color: theme.colors.text,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing(4),
    paddingVertical: theme.spacing(3.5),
    fontSize: 14,
    minHeight: 48,
  },
  inputInvalid: { borderColor: theme.colors.danger },
  proxyStatusRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2), marginTop: theme.spacing(3) },
  statusDot: { width: 7, height: 7, borderRadius: 999, backgroundColor: theme.colors.success },
  proxyStatusText: { flex: 1, color: theme.colors.textMuted, fontSize: 12, fontWeight: '500' },
  proxyErrorRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2), marginTop: theme.spacing(3) },
  proxyErrorText: { flex: 1, color: theme.colors.danger, fontSize: 12, fontWeight: '500' },
  engineRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(3) },
  engineTextWrap: { flex: 1, minWidth: 0 },
  engineButton: {
    paddingHorizontal: theme.spacing(4),
    paddingVertical: theme.spacing(2.5),
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
  },
  engineButtonPressed: { opacity: 0.85 },
  engineButtonDisabled: { opacity: 0.5 },
  engineButtonText: { color: theme.colors.accent2, fontSize: 12.5, fontWeight: '700' },
  engineButtonInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46, paddingVertical: theme.spacing(1) },
  actionLeft: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2.5) },
  actionRowPressed: { opacity: 0.7 },
  actionLabel: { color: theme.colors.text, fontSize: 14.5, fontWeight: '600' },
  actionLabelDanger: { color: theme.colors.danger },
  actionChevron: { color: theme.colors.textDim, fontSize: 22, fontWeight: '300' },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing(3) },
  locationIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  locationTextWrap: { flex: 1 },
  folderActions: { flexDirection: 'row', gap: 8, marginTop: theme.spacing(3) },
  folderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: theme.spacing(2.5),
    paddingHorizontal: theme.spacing(2),
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  folderBtnPrimary: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accentLine },
  folderBtnText: { color: theme.colors.accent2, fontSize: 12, fontWeight: '700' },
  footerNote: {
    marginTop: theme.spacing(4),
    marginHorizontal: theme.spacing(1),
    paddingVertical: theme.spacing(3),
    paddingHorizontal: theme.spacing(4),
    backgroundColor: theme.colors.bgSecondary,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing(3),
  },
  footerAccent: { width: 3, alignSelf: 'stretch', borderRadius: 999, backgroundColor: theme.colors.accent, minHeight: 18 },
  footerText: { flex: 1, color: theme.colors.textMuted, fontSize: 12, lineHeight: 18 },
});
