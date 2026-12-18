import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import { useDownloadStore } from '../store/useDownloadStore';
import { startDownload } from '../services/downloader';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import SectionCard from '../components/SectionCard';
import EmptyState from '../components/EmptyState';
import FadeIn from '../components/FadeIn';
import AnimatedProgressBar from '../components/AnimatedProgressBar';
import { formatBytes } from '../utils/format';

const FILTERS = [
  { key: 'all', labelKey: 'queue.filter_all' },
  { key: 'active', labelKey: 'queue.filter_active' },
  { key: 'done', labelKey: 'queue.filter_done' },
];

function isActiveStatus(status) {
  return ['queued', 'downloading', 'fetching', 'merging'].includes(status);
}

function isFinishedStatus(status) {
  return ['completed', 'failed', 'cancelled'].includes(status);
}

function normalizePercent(value) {
  const raw = value && typeof value === 'object' ? (value.percent ?? value.progress) : value;
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, num));
}

function statusLabel(language, status) {
  const key = `status.${status || 'queued'}`;
  const value = t(language, key);
  return value === key ? (status || 'queued') : value;
}

function statusColor(status) {
  switch (status) {
    case 'completed':
      return theme.colors.success;
    case 'failed':
      return theme.colors.danger;
    case 'cancelled':
      return theme.colors.textDim;
    case 'downloading':
    case 'merging':
    case 'fetching':
      return theme.colors.accent;
    default:
      return theme.colors.warning;
  }
}

function statusTrackColor(status) {
  switch (status) {
    case 'completed':
      return 'rgba(52, 211, 153, 0.16)';
    case 'failed':
      return 'rgba(248, 113, 113, 0.16)';
    case 'cancelled':
      return 'rgba(123, 130, 145, 0.16)';
    case 'downloading':
    case 'merging':
    case 'fetching':
      return theme.colors.accentSoft;
    default:
      return 'rgba(251, 191, 36, 0.16)';
  }
}

function statusIcon(status) {
  switch (status) {
    case 'completed':
      return 'check-circle';
    case 'failed':
      return 'alert-circle';
    case 'cancelled':
      return 'slash';
    case 'merging':
      return 'layers';
    case 'fetching':
      return 'search';
    case 'downloading':
      return 'download-cloud';
    default:
      return 'clock';
  }
}

export default function QueueScreen() {
  const language = useSettingsStore((s) => s.language);
  const queue = useDownloadStore((s) => s.queue);
  const updateItem = useDownloadStore((s) => s.updateItem);
  const markCompleted = useDownloadStore((s) => s.markCompleted);
  const removeFromQueue = useDownloadStore((s) => s.removeFromQueue);
  const clearCompleted = useDownloadStore((s) => s.clearCompleted);

  const [filter, setFilter] = useState('all');

  const stats = useMemo(() => {
    const active = queue.filter((it) => isActiveStatus(it.status)).length;
    const done = queue.filter((it) => it.status === 'completed').length;
    const failed = queue.filter((it) => it.status === 'failed').length;
    return { active, done, failed };
  }, [queue]);

  const hasClearable = queue.some((it) => isFinishedStatus(it.status));

  const filteredQueue = useMemo(() => {
    if (filter === 'active') return queue.filter((it) => isActiveStatus(it.status));
    if (filter === 'done') return queue.filter((it) => isFinishedStatus(it.status));
    return queue;
  }, [queue, filter]);

  const onCancel = (item) => {
    if (!item?.id) return;
    if (isFinishedStatus(item.status)) return;
    try {
      if (typeof item.cancel === 'function') item.cancel();
    } catch (_e) {
      // ignore cancel handler errors
    }
    updateItem(item.id, { status: 'cancelled', error: null });
  };

  const onRemove = (id) => {
    if (!id) return;
    removeFromQueue(id);
  };

  const onRetry = (item) => {
    if (!item?.id || !item?.url) return;
    updateItem(item.id, { status: 'downloading', progress: 0, error: null });
    try {
      const maybePromise = startDownload(
        { ...item, id: item.id },
        {
          onProgress: (p) => {
            const patch = { progress: normalizePercent(p), status: 'downloading' };
            if (p && typeof p === 'object') {
              if (p.speed) patch.speed = p.speed;
              if (p.eta) patch.eta = p.eta;
            }
            updateItem(item.id, patch);
          },
          onComplete: (result) => {
            markCompleted(item.id, {
              fileUri: result?.uri || result?.fileUri || '',
              fileName: result?.filename || result?.fileName || '',
              mimeType: result?.mimeType || '',
              size: result?.size || 0,
            });
          },
          onError: (err) => {
            updateItem(item.id, { status: 'failed', error: err?.message || String(err) });
          },
        }
      );
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch((err) => {
          updateItem(item.id, { status: 'failed', error: err?.message || String(err) });
        });
      }
    } catch (err) {
      updateItem(item.id, { status: 'failed', error: err?.message || String(err) });
    }
  };

  return (
    <Screen scroll>
      <AppHeader
        title={t(language, 'queue.title')}
        subtitle={`${queue.length}${stats.active > 0 ? ` • ${stats.active} ${t(language, 'queue.filter_active').toLowerCase()}` : ''}`}
        right={
          <Pressable
            onPress={clearCompleted}
            disabled={!hasClearable}
            style={({ pressed }) => [
              styles.clearBtn,
              !hasClearable && styles.clearBtnDisabled,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Feather name="trash-2" size={14} color={hasClearable ? theme.colors.accent2 : theme.colors.textDim} />
            <Text style={[styles.clearBtnText, !hasClearable && styles.clearBtnTextDisabled]}>
              {t(language, 'queue.clear_done')}
            </Text>
          </Pressable>
        }
      />

      {queue.length > 0 ? (
        <>
          <View style={styles.statsRow}>
            <StatPill icon="activity" value={stats.active} label={t(language, 'queue.filter_active')} color={theme.colors.accent} />
            <StatPill icon="check-circle" value={stats.done} label={t(language, 'queue.done_label')} color={theme.colors.success} />
            <StatPill icon="alert-circle" value={stats.failed} label={t(language, 'queue.failed_label')} color={theme.colors.danger} />
          </View>

          <View style={styles.filters}>
            {FILTERS.map((entry) => {
              const active = filter === entry.key;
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
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {t(language, entry.labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {queue.length === 0 ? (
        <EmptyState
          icon="inbox"
          title={t(language, 'queue.title')}
          subtitle={t(language, 'queue.empty')}
          style={styles.empty}
        />
      ) : filteredQueue.length === 0 ? (
        <EmptyState
          icon="check-circle"
          title={t(language, 'queue.empty_filter_title')}
          subtitle={t(language, 'queue.empty_filter_desc')}
          style={styles.empty}
        />
      ) : null}

      {filteredQueue.map((item, index) => {
        const progress = Math.min(100, Math.max(0, Number(item.progress) || 0));
        const isActive = isActiveStatus(item.status);
        const isStarting = isActive && progress < 1;
        const displayStatus = isStarting && item.status === 'downloading' ? 'preparing' : item.status;
        const color = statusColor(item.status);
        const track = statusTrackColor(item.status);
        const sizeLabel = item.size ? formatBytes(item.size) : '';
        const thumb = item.thumbnail || item.thumb || '';
        const etaValue = Number(item.eta);
        const etaLabel = Number.isFinite(etaValue) && etaValue >= 0 ? `${Math.round(etaValue)}s` : '';
        const metaParts = [
          item.speed ? { icon: 'activity', text: String(item.speed) } : null,
          etaLabel ? { icon: 'clock', text: etaLabel } : null,
          sizeLabel ? { icon: 'hard-drive', text: sizeLabel } : null,
        ].filter(Boolean);

        return (
          <FadeIn key={item.id} offset={12} duration={300} delay={Math.min(index, 6) * 45}>
            <SectionCard style={styles.card}>
              <View style={styles.cardTop}>
                <View style={[styles.statusTile, { backgroundColor: track, borderColor: color }]}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                  ) : (
                    <Feather name={statusIcon(item.status)} size={18} color={color} />
                  )}
                </View>

                <View style={styles.titleBlock}>
                  <Text style={styles.itemTitle} numberOfLines={2}>
                    {item.title || item.url || '-'}
                  </Text>
                  {item.channel ? (
                    <Text style={styles.channel} numberOfLines={1}>{item.channel}</Text>
                  ) : null}
                </View>

                <View style={[styles.badge, { backgroundColor: track, borderColor: color }]}>
                  <View style={[styles.badgeDot, { backgroundColor: color }]} />
                  <Text style={[styles.badgeText, { color }]} numberOfLines={1}>
                    {statusLabel(language, displayStatus)}
                  </Text>
                </View>
              </View>

              {item.error ? (
                <View style={styles.errorBox}>
                  <Feather name="alert-triangle" size={12} color={theme.colors.danger} />
                  <Text style={styles.errorText} numberOfLines={3}>{String(item.error)}</Text>
                </View>
              ) : null}

              <View style={styles.progressBlock}>
                <View style={styles.progressHeader}>
                  <View style={styles.progressLeft}>
                    {isStarting ? (
                      <ActivityIndicator size="small" color={color} />
                    ) : (
                      <Text style={[styles.progressLabel, { color }]}>{Math.round(progress)}%</Text>
                    )}
                  </View>
                  <View style={styles.metaRow}>
                    {metaParts.length > 0 ? (
                      metaParts.map((meta) => (
                        <View key={meta.icon} style={styles.metaChip}>
                          <Feather name={meta.icon} size={9} color={theme.colors.textDim} />
                          <Text style={styles.metaText} numberOfLines={1}>{meta.text}</Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.metaText}>
                        {isStarting ? t(language, 'status.preparing') : isActive ? '...' : ''}
                      </Text>
                    )}
                  </View>
                </View>
                <AnimatedProgressBar
                  progress={progress}
                  color={color}
                  trackColor={track}
                  height={8}
                  indeterminate={isStarting}
                />
              </View>

              <View style={styles.actions}>
                {isActive ? (
                  <Pressable
                    onPress={() => onCancel(item)}
                    style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={t(language, 'queue.cancel')}
                  >
                    <Feather name="x" size={15} color={theme.colors.warning} />
                    <Text style={[styles.iconActionText, { color: theme.colors.warning }]}>
                      {t(language, 'queue.cancel')}
                    </Text>
                  </Pressable>
                ) : null}
                {item.status === 'failed' || item.status === 'cancelled' ? (
                  <Pressable
                    onPress={() => onRetry(item)}
                    style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={t(language, 'queue.retry')}
                  >
                    <Feather name="rotate-cw" size={14} color={theme.colors.accent2} />
                    <Text style={[styles.iconActionText, { color: theme.colors.accent2 }]}>
                      {t(language, 'queue.retry')}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => onRemove(item.id)}
                  style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={t(language, 'queue.remove')}
                >
                  <Feather name="trash-2" size={14} color={theme.colors.textMuted} />
                  <Text style={styles.iconActionText}>{t(language, 'queue.remove')}</Text>
                </Pressable>
              </View>
            </SectionCard>
          </FadeIn>
        );
      })}

      <View style={styles.bottomSpacer} />
    </Screen>
  );
}

function StatPill({ icon, value, label, color }) {
  return (
    <View style={styles.statPill}>
      <Feather name={icon} size={13} color={color} />
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
  },
  clearBtnDisabled: {
    backgroundColor: theme.colors.bgSecondary,
    borderColor: theme.colors.border,
  },
  clearBtnText: { color: theme.colors.accent2, fontSize: 12, fontWeight: '700' },
  clearBtnTextDisabled: { color: theme.colors.textDim },
  pressed: { opacity: 0.75 },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  statPill: {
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
  statValue: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { flex: 1, color: theme.colors.textDim, fontSize: 11, fontWeight: '700' },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
  },
  filterChipActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accentLine },
  filterText: { color: theme.colors.textDim, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: theme.colors.accent2 },
  empty: { marginTop: theme.spacing(4) },
  card: { marginBottom: 12, padding: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  statusTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumb: { width: '100%', height: '100%' },
  titleBlock: { flex: 1, minWidth: 0, paddingTop: 1 },
  itemTitle: { color: theme.colors.text, fontSize: 14, fontWeight: '700', lineHeight: 19 },
  channel: { color: theme.colors.textMuted, fontSize: 12, marginTop: 3 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 130,
  },
  badgeDot: { width: 5, height: 5, borderRadius: 3, marginRight: 5 },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 12,
    backgroundColor: 'rgba(248, 113, 113, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.2)',
    borderRadius: theme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorText: { flex: 1, color: theme.colors.danger, fontSize: 12, lineHeight: 16 },
  progressBlock: { marginTop: 14 },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 10,
  },
  progressLeft: { minWidth: 34, alignItems: 'flex-start' },
  progressLabel: { fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metaRow: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: theme.colors.bgSecondary,
  },
  metaText: { color: theme.colors.textDim, fontSize: 11, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  iconAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
  },
  iconActionText: { color: theme.colors.textMuted, fontSize: 12, fontWeight: '700' },
  bottomSpacer: { height: theme.spacing(4) },
});
