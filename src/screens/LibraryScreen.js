import React, { useMemo, useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet, Alert, TextInput, ToastAndroid } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import { useDownloadStore } from '../store/useDownloadStore';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import SectionCard from '../components/SectionCard';
import EmptyState from '../components/EmptyState';
import FadeIn from '../components/FadeIn';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDuration, formatBytes } from '../utils/format';

const AUDIO_EXTS = new Set(['mp3', 'm4a', 'aac', 'opus', 'ogg', 'flac', 'wav']);
const VIDEO_EXTS = new Set(['mp4', 'mkv', 'webm', 'mov']);

const MIME_BY_EXT = {
  mp4: 'video/mp4',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  opus: 'audio/ogg',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  wav: 'audio/wav',
};

const FILTERS = [
  { key: 'all', labelKey: 'library.filter_all', icon: 'layers' },
  { key: 'video', labelKey: 'library.filter_video', icon: 'film' },
  { key: 'audio', labelKey: 'library.filter_audio', icon: 'music' },
];

function getFileUri(item) {
  return item?.fileUri || item?.uri || item?.path || item?.filePath || '';
}

function extensionOf(item) {
  const name = String(item?.fileName || item?.fileUri || item?.uri || '');
  const fromName = name.split('.').pop()?.toLowerCase();
  if (fromName) return fromName;
  return String(item?.format || '').toLowerCase();
}

function guessMime(item) {
  if (item?.mimeType) return item.mimeType;
  return MIME_BY_EXT[extensionOf(item)] || 'application/octet-stream';
}

function getMediaKind(item) {
  const explicit = String(item?.mediaType || item?.mode || '').toLowerCase();
  if (explicit === 'audio' || explicit === 'video') return explicit;
  const mime = String(item?.mimeType || '').toLowerCase();
  if (mime.startsWith('audio')) return 'audio';
  if (mime.startsWith('video')) return 'video';
  const ext = extensionOf(item);
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (VIDEO_EXTS.has(ext)) return 'video';
  return 'video';
}

function formatDate(value) {
  if (!value) return '';
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString();
  } catch (_e) {
    return '';
  }
}

export default function LibraryScreen() {
  const language = useSettingsStore((s) => s.language);
  const library = useDownloadStore((s) => s.library);
  const removeFromLibrary = useDownloadStore((s) => s.removeFromLibrary);

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const withKind = useMemo(
    () => library.map((item) => ({ item, kind: getMediaKind(item) })),
    [library]
  );

  const counts = useMemo(() => {
    const video = withKind.filter((entry) => entry.kind === 'video').length;
    const audio = withKind.filter((entry) => entry.kind === 'audio').length;
    return { all: withKind.length, video, audio };
  }, [withKind]);

  const totalSize = useMemo(
    () => library.reduce((sum, item) => sum + (Number(item?.size) || 0), 0),
    [library]
  );

  const filtered = useMemo(() => {
    const base = filter === 'all' ? withKind : withKind.filter((entry) => entry.kind === filter);
    const needle = query.trim().toLowerCase();
    if (!needle) return base;
    return base.filter(({ item }) =>
      [item?.title, item?.channel, item?.uploader, item?.fileName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    );
  }, [withKind, filter, query]);

  const showError = (err) => {
    const message = err?.message || String(err || t(language, 'common.error'));
    Alert.alert(t(language, 'common.error'), message);
  };

  const onOpen = async (item) => {
    const uri = getFileUri(item);
    console.log('[DarkStone][library] open requested:', uri);
    if (!uri) {
      showError(t(language, 'common.error'));
      return;
    }
    try {
      const fileInfo = await FileSystem.getInfoAsync(uri);
      console.log('[DarkStone][library] file exists:', fileInfo.exists, 'size:', fileInfo.size);
      if (!fileInfo.exists) {
        Alert.alert(t(language, 'library.title'), t(language, 'library.file_missing'));
        return;
      }

      const contentUri = await FileSystem.getContentUriAsync(uri);
      console.log('[DarkStone][library] content uri:', contentUri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: guessMime(item),
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      });
    } catch (err) {
      console.warn('[DarkStone][library] open failed:', err?.message || err);
      try {
        const available = await Sharing.isAvailableAsync();
        if (available) {
          await Sharing.shareAsync(uri, { mimeType: guessMime(item), dialogTitle: item?.title || '' });
          return;
        }
      } catch (shareErr) {
        console.warn('[DarkStone][library] share fallback failed:', shareErr?.message || shareErr);
      }
      Alert.alert(t(language, 'library.open_failed'), String(err?.message || err || ''));
    }
  };

  const onShare = async (item) => {
    const uri = getFileUri(item);
    if (!uri) {
      showError(t(language, 'common.error'));
      return;
    }
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        showError(t(language, 'common.error'));
        return;
      }
      await Sharing.shareAsync(uri, {
        dialogTitle: item?.title || t(language, 'library.share'),
        mimeType: guessMime(item),
      });
    } catch (err) {
      showError(err);
    }
  };

  const onDelete = (item) => {
    if (!item?.id) return;
    setPendingDelete(item);
  };

  const deleteRecord = () => {
    const item = pendingDelete;
    setPendingDelete(null);
    if (!item?.id) return;
    removeFromLibrary(item.id);
    ToastAndroid.show(t(language, 'library.removed'), ToastAndroid.SHORT);
  };

  const deleteFileAndRecord = async () => {
    const item = pendingDelete;
    setPendingDelete(null);
    if (!item?.id) return;
    const uri = getFileUri(item);
    try {
      if (uri) {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      }
      removeFromLibrary(item.id);
      ToastAndroid.show(t(language, 'library.removed'), ToastAndroid.SHORT);
    } catch (err) {
      Alert.alert(t(language, 'common.error'), String(err?.message || err));
    }
  };

  return (
    <Screen scroll>
      <AppHeader title={t(language, 'library.title')} subtitle={String(library.length)} />

      {library.length > 0 ? (
        <>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Feather name="film" size={13} color={theme.colors.accent2} />
              <Text style={styles.summaryValue}>{counts.video}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>{t(language, 'library.filter_video')}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Feather name="music" size={13} color={theme.colors.success} />
              <Text style={styles.summaryValue}>{counts.audio}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>{t(language, 'library.filter_audio')}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Feather name="hard-drive" size={13} color={theme.colors.textMuted} />
              <Text style={styles.summaryValue} numberOfLines={1}>{totalSize ? formatBytes(totalSize) : '-'}</Text>
            </View>
          </View>

          <View style={styles.searchRow}>
            <Feather name="search" size={14} color={theme.colors.textDim} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t(language, 'library.search_placeholder')}
              placeholderTextColor={theme.colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
              selectionColor={theme.colors.accent}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Feather name="x" size={14} color={theme.colors.textDim} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filters}>
            {FILTERS.map((entry) => {
              const active = filter === entry.key;
              const count = counts[entry.key] ?? 0;
              return (
                <Pressable
                  key={entry.key}
                  onPress={() => setFilter(entry.key)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    active && styles.filterChipActive,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Feather
                    name={entry.icon}
                    size={12}
                    color={active ? theme.colors.accent2 : theme.colors.textDim}
                  />
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {t(language, entry.labelKey)}
                  </Text>
                  <View style={[styles.filterCount, active && styles.filterCountActive]}>
                    <Text style={[styles.filterCountText, active && styles.filterCountTextActive]}>
                      {count}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {library.length === 0 ? (
        <EmptyState
          icon="folder"
          title={t(language, 'library.title')}
          subtitle={t(language, 'library.empty')}
          style={styles.empty}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={filter === 'audio' ? 'music' : 'film'}
          title={t(language, 'library.empty_filter_title')}
          subtitle={t(language, 'library.empty_filter_desc')}
          style={styles.empty}
        />
      ) : null}

      {filtered.map(({ item, kind }, index) => {
        const thumb = item?.thumbnail || item?.thumb || '';
        const duration = item?.duration;
        const size = item?.size;
        const durationLabel = duration ? formatDuration(duration) : '';
        const sizeLabel = size ? formatBytes(size) : '';
        const formatLabel = String(item?.format || extensionOf(item) || '').toUpperCase();
        const dateLabel = formatDate(item?.completedAt);
        const isAudio = kind === 'audio';

        return (
          <FadeIn key={item.id} offset={12} duration={300} delay={Math.min(index, 6) * 45}>
            <SectionCard style={styles.card}>
              <View style={styles.top}>
                <View style={styles.thumbWrap}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumb} resizeMethod="resize" />
                  ) : (
                    <View style={[styles.thumb, styles.thumbFallback]}>
                      <Feather
                        name={isAudio ? 'music' : 'film'}
                        size={22}
                        color={isAudio ? theme.colors.success : theme.colors.accent}
                      />
                    </View>
                  )}
                  <View style={[styles.kindBadge, isAudio ? styles.kindBadgeAudio : styles.kindBadgeVideo]}>
                    <Feather
                      name={isAudio ? 'music' : 'film'}
                      size={9}
                      color={isAudio ? theme.colors.success : theme.colors.accent2}
                    />
                    {formatLabel ? (
                      <Text style={[styles.kindBadgeText, isAudio ? styles.kindBadgeTextAudio : styles.kindBadgeTextVideo]}>
                        {formatLabel}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.info}>
                  <Text style={styles.itemTitle} numberOfLines={2}>
                    {item?.title || item?.fileName || item?.url || '-'}
                  </Text>
                  {item?.channel ? (
                    <Text style={styles.channel} numberOfLines={1}>{item.channel}</Text>
                  ) : null}

                  <View style={styles.metaRow}>
                    {durationLabel ? <MetaChip icon="clock" text={durationLabel} /> : null}
                    {sizeLabel ? <MetaChip icon="hard-drive" text={sizeLabel} /> : null}
                  </View>

                  {dateLabel ? (
                    <Text style={styles.date} numberOfLines={1}>{dateLabel}</Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.actions}>
                <ActionButton icon="play" label={t(language, 'library.open')} onPress={() => onOpen(item)} accent />
                <ActionButton icon="share-2" label={t(language, 'library.share')} onPress={() => onShare(item)} />
                <ActionButton icon="trash-2" label={t(language, 'library.delete')} onPress={() => onDelete(item)} danger />
              </View>
            </SectionCard>
          </FadeIn>
        );
      })}

      <ConfirmDialog
        visible={Boolean(pendingDelete)}
        icon="trash-2"
        title={t(language, 'library.delete_confirm_title')}
        message={`${pendingDelete?.title || pendingDelete?.fileName || ''}${pendingDelete ? '\n' : ''}${t(language, 'library.delete_confirm_desc')}`}
        confirmLabel={t(language, 'library.delete_record')}
        cancelLabel={t(language, 'common.cancel')}
        danger
        extraLabel={t(language, 'library.delete_file')}
        extraInline
        onExtra={deleteFileAndRecord}
        onCancel={() => setPendingDelete(null)}
        onConfirm={deleteRecord}
      />

      <View style={styles.bottomSpacer} />
    </Screen>
  );
}

function MetaChip({ icon, text }) {
  return (
    <View style={styles.metaChip}>
      <Feather name={icon} size={9} color={theme.colors.textDim} />
      <Text style={styles.metaChipText}>{text}</Text>
    </View>
  );
}

function ActionButton({ icon, label, onPress, accent = false, danger = false }) {
  const color = danger ? theme.colors.danger : accent ? theme.colors.accent2 : theme.colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
    >
      <Feather name={icon} size={14} color={color} />
      <Text style={[styles.actionText, { color }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { marginTop: theme.spacing(4) },
  pressed: { opacity: 0.7 },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  summaryItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
    borderRadius: theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  summaryValue: { color: theme.colors.text, fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  summaryLabel: { flex: 1, color: theme.colors.textDim, fontSize: 10.5, fontWeight: '700' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    marginBottom: 12,
    minHeight: 42,
  },
  searchInput: { flex: 1, color: theme.colors.text, fontSize: 13, paddingVertical: 10 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filterChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
  },
  filterChipActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accentLine },
  filterText: { color: theme.colors.textDim, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: theme.colors.accent2 },
  filterCount: {
    minWidth: 18,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
  },
  filterCountActive: { backgroundColor: theme.colors.accent },
  filterCountText: { color: theme.colors.textDim, fontSize: 10, fontWeight: '800' },
  filterCountTextActive: { color: '#FFFFFF' },
  card: { marginBottom: 12, padding: 14 },
  top: { flexDirection: 'row', gap: 12 },
  thumbWrap: { width: 84 },
  thumb: { width: 84, height: 62, borderRadius: theme.radius.sm, backgroundColor: theme.colors.bgSecondary },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  kindBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 6,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
  kindBadgeVideo: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accentLine },
  kindBadgeAudio: { backgroundColor: 'rgba(52, 211, 153, 0.12)', borderColor: 'rgba(52, 211, 153, 0.3)' },
  kindBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  kindBadgeTextVideo: { color: theme.colors.accent2 },
  kindBadgeTextAudio: { color: theme.colors.success },
  info: { flex: 1, minWidth: 0 },
  itemTitle: { color: theme.colors.text, fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
  channel: { color: theme.colors.textMuted, fontSize: 12, marginTop: 3 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: theme.colors.bgSecondary,
  },
  metaChipText: { color: theme.colors.textDim, fontSize: 10.5, fontWeight: '600' },
  date: { color: theme.colors.textDim, fontSize: 11, marginTop: 7 },
  divider: { height: 1, backgroundColor: theme.colors.borderSoft, marginVertical: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
  },
  actionText: { fontSize: 12, fontWeight: '700' },
  bottomSpacer: { height: theme.spacing(4) },
});
