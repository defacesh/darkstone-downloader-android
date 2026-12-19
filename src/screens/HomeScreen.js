import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  Pressable,
  ScrollView,
  FlatList,
  StyleSheet,
  ToastAndroid,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';
import { useDownloadStore } from '../store/useDownloadStore';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import SectionCard from '../components/SectionCard';
import PrimaryButton from '../components/PrimaryButton';
import FadeIn from '../components/FadeIn';
import Skeleton from '../components/Skeleton';
import usePressScale from '../hooks/usePressScale';
import { qualityLabel } from '../utils/qualityLabels';
import { isYouTubeMusicUrl } from '../services/youtube';
import { openIssueReport } from '../utils/reportIssue';
import { formatDuration, formatBytes } from '../utils/format';
import { fetchMediaInfo, fetchQuickInfo, startDownload, pickPlaylistItems, copyToSelectedFolder, saveToGalleryFile } from '../services/downloader';


const VIDEO_QUALITIES = ['max', '2160p', '1440p', '1080p', '720p', '480p', '360p'];
const AUDIO_QUALITIES = ['best'];
const VIDEO_FORMATS = ['mp4', 'mkv', 'webm', 'mov'];
const AUDIO_FORMATS = ['mp3', 'm4a', 'aac', 'opus', 'flac', 'wav', 'ogg'];

function localizeError(language, raw) {
  const message = String(raw || '');
  if (/No downloadable stream URL/i.test(message)) return t(language, 'home.no_stream');
  if (/Failed to fetch media info|Only YouTube|Could not detect/i.test(message)) return t(language, 'home.fetch_error');
  return message || t(language, 'common.error');
}

function normalizeProgress(value) {
  if (value == null) return 0;
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 0;
    return value > 1 ? Math.min(100, Math.max(0, value)) : Math.min(100, Math.max(0, value * 100));
  }
  if (typeof value === 'object') {
    if (typeof value.progress === 'number') return normalizeProgress(value.progress);
    if (typeof value.percent === 'number') return normalizeProgress(value.percent);
  }
  return 0;
}

function getPlaylistEntries(info) {
  const raw = info?.entries || info?.items || info?.playlist || [];
  const list = Array.isArray(raw) ? raw : [];
  try {
    if (typeof pickPlaylistItems === 'function') {
      const picked = pickPlaylistItems(list);
      if (Array.isArray(picked)) return picked;
    }
  } catch (_e) {
    // fall back to raw list
  }
  return list;
}

export default function HomeScreen() {
  const language = useSettingsStore((s) => s.language);
  const subtitles = useSettingsStore((s) => s.subtitles);
  const metadata = useSettingsStore((s) => s.metadata);
  const proxy = useSettingsStore((s) => s.proxy);
  const embedThumbnail = useSettingsStore((s) => s.embedThumbnail);
  const saveToGallery = useSettingsStore((s) => s.saveToGallery);
  const downloadTreeUri = useSettingsStore((s) => s.downloadTreeUri);
  const defaultMediaType = useSettingsStore((s) => s.defaultMediaType);
  const defaultVideoQuality = useSettingsStore((s) => s.defaultVideoQuality);
  const defaultAudioFormat = useSettingsStore((s) => s.defaultAudioFormat);

  const addToQueue = useDownloadStore((s) => s.addToQueue);
  const updateItem = useDownloadStore((s) => s.updateItem);
  const markCompleted = useDownloadStore((s) => s.markCompleted);

  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(null);
  const [mode, setMode] = useState(defaultMediaType === 'audio' ? 'audio' : 'video'); // video | audio
  const [quality, setQuality] = useState(defaultMediaType === 'audio' ? 'best' : defaultVideoQuality || '720p');
  const [format, setFormat] = useState(defaultMediaType === 'audio' ? defaultAudioFormat || 'mp3' : 'mp4');
  const [selected, setSelected] = useState({});
  const [pendingCount, setPendingCount] = useState(0);
  const [probedHeights, setProbedHeights] = useState([]);
  const [probeState, setProbeState] = useState({ done: 0, total: 0 });

  const playlistEntries = useMemo(() => getPlaylistEntries(info), [info]);
  const isPlaylist = playlistEntries.length > 0;

  const selectedEntries = useMemo(
    () => playlistEntries.filter((entry, index) => selected[entry?.id || entry?.url || String(index)]),
    [playlistEntries, selected]
  );

  const onPaste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (typeof text === 'string' && text.trim()) {
        const trimmed = text.trim();
        setUrl(trimmed);
        setError('');
        // Start resolving right away so the preview is ready by the time the user reads it.
        if (/^https?:\/\//i.test(trimmed)) onFetch(trimmed);
      }
    } catch (_e) {
      setError(t(language, 'common.error'));
    }
  };

  const onFetch = async (overrideUrl) => {
    // Pressable passes a press event; only strings are treated as an explicit URL.
    const trimmed = (typeof overrideUrl === 'string' ? overrideUrl : url).trim();
    if (!trimmed) return;
    const startedAt = Date.now();
    // YouTube Music links are audio-first.
    if ((isYouTubeMusicUrl(trimmed) || trimmed.includes('music.youtube.com')) && mode !== 'audio') {
      onModeChange('audio');
    }
    setLoading(true);
    setError('');
    setInfo(null);
    setSelected({});
    try {
      // Run the fast oEmbed preview and the full yt-dlp resolution in parallel.
      let fullDone = false;
      fetchQuickInfo(trimmed)
        .then((quick) => {
          if (quick && !fullDone) setInfo(quick);
        })
        .catch(() => {});

      const result = await fetchMediaInfo(trimmed);
      fullDone = true;
      console.log('[DarkStone][info] full fetch completed in', Date.now() - startedAt, 'ms');
      setInfo(result || null);
      const entries = getPlaylistEntries(result);
      if (entries.length > 0) {
        const next = {};
        entries.forEach((entry, index) => {
          const key = entry?.id || entry?.url || entry?.webpage_url || String(index);
          next[key] = true;
        });
        setSelected(next);
      }
    } catch (e) {
      setError(localizeError(language, e?.message));
    } finally {
      setLoading(false);
    }
  };

  const onModeChange = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'audio') {
      setQuality('best');
      setFormat((prev) => (AUDIO_FORMATS.includes(prev) ? prev : 'mp3'));
    } else {
      setQuality((prev) => (VIDEO_QUALITIES.includes(prev) ? prev : '720p'));
      setFormat((prev) => (VIDEO_FORMATS.includes(prev) ? prev : 'mp4'));
    }
  };

  const buildJob = (source, sourceUrl, mediaInfo) => ({
    url: sourceUrl || source?.webpage_url || source?.url || url.trim(),
    title: source?.title || source?.name || url.trim(),
    thumbnail: source?.thumbnail || source?.thumb || source?.thumbnails?.[0]?.url || '',
    duration: source?.duration || 0,
    channel: source?.channel || source?.uploader || source?.artist || '',
    mode,
    mediaType: mode,
    quality,
    format,
    subtitles,
    metadata,
    embedThumbnail,
    proxy,
    doneText: t(language, 'notifications.download_complete'),
    failedText: t(language, 'notifications.download_failed'),
    mediaInfo: mediaInfo || info || null,
  });

  const runDownload = (job) => {
    // mediaInfo (streams/formats) can be huge; keep it out of the queue item.
    const { mediaInfo: _mediaInfo, ...queueItem } = job;
    const id = addToQueue({
      ...queueItem,
      status: 'queued',
      progress: 0,
    });

    updateItem(id, { status: 'downloading' });
    setPendingCount((count) => count + 1);

    try {
      const maybePromise = startDownload(
        { ...job, id },
        {
          onProgress: (p) => {
            const progress = normalizeProgress(p);
            const patch = { progress, status: 'downloading' };
            if (p && typeof p === 'object') {
              if (p.speed) patch.speed = p.speed;
              if (p.eta) patch.eta = p.eta;
              if (p.status) patch.status = p.status;
            }
            updateItem(id, patch);
          },
          onComplete: (result) => {
            setPendingCount((count) => Math.max(0, count - 1));
            const fileUri = result?.fileUri || result?.uri || result?.path || '';
            markCompleted(id, {
              fileUri,
              fileName: result?.fileName || result?.filename || '',
              mimeType: result?.mimeType || '',
              size: result?.size || 0,
            });
            if (saveToGallery && fileUri) {
              saveToGalleryFile(
                fileUri,
                result?.fileName || result?.filename || '',
                result?.mimeType || ''
              ).catch((err) => {
                console.warn('[DarkStone][download] gallery save failed:', err?.message || err);
              });
            }
            if (downloadTreeUri && fileUri) {
              copyToSelectedFolder(
                fileUri,
                downloadTreeUri,
                result?.fileName || result?.filename || '',
                result?.mimeType || ''
              )
                .then(() => {
                  ToastAndroid.show(t(language, 'library.saved_to_folder'), ToastAndroid.SHORT);
                })
                .catch((err) => {
                  console.warn('[DarkStone][download] copy to selected folder failed:', err?.message || err);
                  ToastAndroid.show(t(language, 'library.save_folder_failed'), ToastAndroid.LONG);
                });
            }
          },
          onError: (err) => {
            setPendingCount((count) => Math.max(0, count - 1));
            const message = localizeError(language, err?.message || String(err || ''));
            updateItem(id, { status: 'failed', error: message });
          },
        }
      );

      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.catch((err) => {
          setPendingCount((count) => Math.max(0, count - 1));
          const message = localizeError(language, err?.message || String(err || ''));
          updateItem(id, { status: 'failed', error: message });
        });
      }
    } catch (err) {
      const message = localizeError(language, err?.message || String(err || ''));
      updateItem(id, { status: 'failed', error: message });
    }
  };

  const onDownload = () => {
    if (!info) return;
    if (isPlaylist) return;
    runDownload(buildJob(info, info?.webpage_url || info?.url || url.trim(), info));
    ToastAndroid.show(t(language, 'preview.added_to_queue'), ToastAndroid.SHORT);
  };

  const toggleEntry = (key) => {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAll = () => {
    const allSelected = playlistEntries.length > 0 && selectedEntries.length === playlistEntries.length;
    const next = {};
    playlistEntries.forEach((entry, index) => {
      const key = entry?.id || entry?.url || entry?.webpage_url || String(index);
      next[key] = !allSelected;
    });
    setSelected(next);
  };

  const onDownloadSelected = () => {
    let queued = 0;
    playlistEntries.forEach((entry, index) => {
      const key = entry?.id || entry?.url || entry?.webpage_url || String(index);
      if (!selected[key]) return;
      const entryUrl = entry?.url || entry?.webpage_url || entry?.link || '';
      runDownload(buildJob(entry, entryUrl));
      queued += 1;
    });
    if (queued > 0) {
      ToastAndroid.show(t(language, 'preview.added_many', { count: queued }), ToastAndroid.SHORT);
    }
  };

  // Playlist entries come from a flat extraction (no format data), so sample a
  // few entries in the background and cap the quality list at the common max.
  useEffect(() => {
    if (!isPlaylist || playlistEntries.length === 0) {
      setProbedHeights([]);
      setProbeState({ done: 0, total: 0 });
      return undefined;
    }
    let cancelled = false;
    const sample = playlistEntries.slice(0, Math.min(3, playlistEntries.length));
    setProbeState({ done: 0, total: sample.length });
    (async () => {
      const found = [];
      for (let i = 0; i < sample.length; i += 1) {
        if (cancelled) return;
        const entryUrl = sample[i]?.url || sample[i]?.webpage_url;
        if (entryUrl) {
          try {
            const entryInfo = await fetchMediaInfo(entryUrl);
            const heights = Array.isArray(entryInfo?.availableHeights) ? entryInfo.availableHeights : [];
            if (heights.length > 0) found.push(Math.max(...heights));
          } catch (_e) {
            // ignore probe failures
          }
        }
        if (!cancelled) {
          setProbedHeights([...found]);
          setProbeState({ done: i + 1, total: sample.length });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaylist, info?.id, playlistEntries.length]);

  const maxAvailableHeight = useMemo(() => {
    if (isPlaylist) {
      return probedHeights.length > 0 ? Math.min(...probedHeights) : null;
    }
    const heights = Array.isArray(info?.availableHeights) ? info.availableHeights : [];
    return heights.length > 0 ? Math.max(...heights) : null;
  }, [info, isPlaylist, probedHeights]);

  const qualityOptions = useMemo(() => {
    if (mode !== 'video') return AUDIO_QUALITIES;
    if (!maxAvailableHeight) return VIDEO_QUALITIES;
    const filtered = VIDEO_QUALITIES.filter(
      (q) => q === 'max' || parseInt(q, 10) <= maxAvailableHeight
    );
    return filtered.length > 0 ? filtered : ['max'];
  }, [mode, maxAvailableHeight]);

  useEffect(() => {
    if (!qualityOptions.includes(quality)) {
      setQuality(qualityOptions[0]);
    }
  }, [qualityOptions, quality]);
  const formatOptions = mode === 'video' ? VIDEO_FORMATS : AUDIO_FORMATS;

  const estimatedSize = useMemo(() => {
    const sizes = info?.availableSizes;
    if (!sizes) return null;
    if (mode === 'audio') return sizes.audio || null;
    const byHeight = sizes.byHeight || {};
    const heights = Object.keys(byHeight).map(Number).filter((h) => h > 0).sort((a, b) => b - a);
    if (heights.length === 0) return null;
    const wanted = parseInt(quality, 10);
    const match = Number.isFinite(wanted) ? heights.find((h) => h <= wanted) || heights[heights.length - 1] : heights[0];
    return byHeight[match] || null;
  }, [info, mode, quality]);

  const previewTitle = info?.title || info?.name || '';
  const previewChannel = info?.channel || info?.uploader || info?.artist || '';
  const previewDuration = info?.duration;
  const previewThumb = info?.thumbnail || info?.thumb || info?.thumbnails?.[0]?.url || '';

  return (
    <Screen style={styles.screen}>
      <AppHeader title={t(language, 'nav.home')} />

      <UrlBar url={url} setUrl={setUrl} onPaste={onPaste} onFetch={onFetch} loading={loading} language={language} />

      {error ? (
        <ErrorBanner error={error} language={language} onReport={() => openIssueReport({ error, language })} />
      ) : null}

      {!info && !loading ? <IdleHero language={language} /> : null}

      {loading && !info ? <LoadingCard /> : null}

      {info && !isPlaylist ? (
        <FadeIn offset={10} duration={260}>
          <SectionCard style={styles.card}>
            <MediaPreview
              language={language}
              thumbnail={previewThumb}
              title={previewTitle || url.trim()}
              channel={previewChannel}
              duration={previewDuration}
              resolving={Boolean(info?.quick)}
            />

            <MediaControls
              language={language}
              mode={mode}
              onModeChange={onModeChange}
              qualityOptions={qualityOptions}
              quality={quality}
              setQuality={setQuality}
              formatOptions={formatOptions}
              format={format}
              setFormat={setFormat}
            />

            {estimatedSize ? (
              <View style={styles.sizeRow}>
                <Feather name="hard-drive" size={12} color={theme.colors.textDim} />
                <Text style={styles.sizeText}>
                  {t(language, 'preview.estimated_size')}: ~{formatBytes(estimatedSize)}
                </Text>
              </View>
            ) : null}

            <PrimaryButton
              title={pendingCount > 0 ? t(language, 'preview.downloading') : t(language, 'preview.download')}
              onPress={onDownload}
              icon="download"
              style={styles.downloadBtn}
            />
          </SectionCard>
        </FadeIn>
      ) : null}

      {info && isPlaylist ? (
        <PlaylistPanel
          language={language}
          thumbnail={previewThumb}
          title={previewTitle || t(language, 'playlist.title')}
          entries={playlistEntries}
          selected={selected}
          selectedCount={selectedEntries.length}
          onToggle={toggleEntry}
          onToggleAll={toggleAll}
          probeState={probeState}
          mode={mode}
          onModeChange={onModeChange}
          qualityOptions={qualityOptions}
          quality={quality}
          setQuality={setQuality}
          formatOptions={formatOptions}
          format={format}
          setFormat={setFormat}
          onDownloadSelected={onDownloadSelected}
          downloadDisabled={selectedEntries.length === 0}
          downloading={pendingCount > 0}
        />
      ) : null}
    </Screen>
  );
}

function UrlBar({ url, setUrl, onPaste, onFetch, loading, language }) {
  const canFetch = !loading && url.trim().length > 0;
  return (
    <SectionCard style={styles.urlCard}>
      <View style={styles.inputRow}>
        <Feather name="link-2" size={15} color={theme.colors.accent2} />
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder={t(language, 'home.placeholder')}
          placeholderTextColor={theme.colors.textDim}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          selectionColor={theme.colors.accent}
        />
        {url.length > 0 ? (
          <Pressable onPress={() => setUrl('')} hitSlop={8}>
            <Feather name="x" size={14} color={theme.colors.textDim} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={onPaste}
          hitSlop={8}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Feather name="clipboard" size={14} color={theme.colors.accent2} />
        </Pressable>
        <Pressable
          onPress={onFetch}
          disabled={!canFetch}
          style={({ pressed }) => [
            styles.fetchBtn,
            !canFetch && styles.fetchBtnDisabled,
            pressed && styles.pressed,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Feather name="search" size={16} color="#FFFFFF" />
          )}
        </Pressable>
      </View>
    </SectionCard>
  );
}

function ErrorBanner({ error, language, onReport }) {
  return (
    <View style={styles.errorBanner}>
      <Feather name="alert-circle" size={14} color={theme.colors.danger} />
      <Text style={styles.errorText} numberOfLines={2}>{error}</Text>
      <Pressable
        onPress={onReport}
        hitSlop={8}
        style={({ pressed }) => [styles.reportBtn, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t(language, 'home.report')}
      >
        <Feather name="github" size={12} color={theme.colors.danger} />
      </Pressable>
    </View>
  );
}

function IdleHero({ language }) {
  return (
    <FadeIn offset={12}>
      <View style={styles.empty}>
        <Image source={require('../../assets/logo.png')} style={styles.emptyLogo} />
        <Text style={styles.emptyText}>{t(language, 'home.empty')}</Text>
        <View style={styles.sourceRow}>
          <View style={styles.sourcePill}>
            <Feather name="youtube" size={11} color={theme.colors.textDim} />
            <Text style={styles.sourceText}>YouTube</Text>
          </View>
          <View style={styles.sourcePill}>
            <Feather name="music" size={11} color={theme.colors.textDim} />
            <Text style={styles.sourceText}>YouTube Music</Text>
          </View>
        </View>
      </View>
    </FadeIn>
  );
}

function LoadingCard() {
  return (
    <SectionCard style={styles.card}>
      <View style={styles.previewRow}>
        <Skeleton width={96} height={64} style={{ borderRadius: theme.radius.sm }} />
        <View style={styles.previewBody}>
          <Skeleton width="85%" height={12} />
          <Skeleton width="55%" height={9} style={{ marginTop: 8 }} />
          <Skeleton width="40%" height={9} style={{ marginTop: 8 }} />
        </View>
      </View>
      <Skeleton width="100%" height={40} style={{ marginTop: 16, borderRadius: theme.radius.md }} />
      <Skeleton width="100%" height={48} style={{ marginTop: 16, borderRadius: theme.radius.md }} />
    </SectionCard>
  );
}

function MediaPreview({ language, thumbnail, title, channel, duration, resolving }) {
  return (
    <View style={styles.previewRow}>
      <View style={styles.thumbWrap}>
        {thumbnail ? (
          <Image source={{ uri: thumbnail }} style={styles.thumb} resizeMode="cover" resizeMethod="resize" />
        ) : (
          <View style={[styles.thumb, styles.thumbFallback]}>
            <Feather name="film" size={20} color={theme.colors.accent} />
          </View>
        )}
        {duration ? (
          <View style={styles.durationBadge}>
            <Text style={styles.durationText}>{formatDuration(duration)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.previewBody}>
        <Text style={styles.mediaTitle} numberOfLines={2}>{title}</Text>
        {channel ? (
          <View style={styles.channelRow}>
            <Feather name="user" size={11} color={theme.colors.textDim} />
            <Text style={styles.channelText} numberOfLines={1}>{channel}</Text>
          </View>
        ) : null}
        {resolving ? (
          <View style={styles.skeletonRow}>
            <Skeleton width={90} height={9} />
            <Skeleton width={48} height={9} />
          </View>
        ) : duration ? (
          <Text style={styles.metaLine} numberOfLines={1}>
            {t(language, 'preview.duration')}: {formatDuration(duration)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function MediaControls({
  language,
  mode,
  onModeChange,
  qualityOptions,
  quality,
  setQuality,
  formatOptions,
  format,
  setFormat,
}) {
  return (
    <>
      <View style={styles.segmented}>
        <SegmentButton
          label={t(language, 'preview.video')}
          icon="film"
          active={mode === 'video'}
          onPress={() => onModeChange('video')}
        />
        <SegmentButton
          label={t(language, 'preview.audio')}
          icon="music"
          active={mode === 'audio'}
          onPress={() => onModeChange('audio')}
        />
      </View>

      <Text style={styles.fieldLabel}>{t(language, 'preview.quality')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {qualityOptions.map((q) => (
          <Chip key={q} label={qualityLabel(language, q)} active={quality === q} onPress={() => setQuality(q)} />
        ))}
      </ScrollView>

      <Text style={styles.fieldLabel}>{t(language, 'preview.format')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {formatOptions.map((f) => (
          <Chip key={f} label={String(f).toUpperCase()} active={format === f} onPress={() => setFormat(f)} />
        ))}
      </ScrollView>
    </>
  );
}

function PlaylistPanel({
  language,
  thumbnail,
  title,
  entries,
  selected,
  selectedCount,
  onToggle,
  onToggleAll,
  probeState,
  mode,
  onModeChange,
  qualityOptions,
  quality,
  setQuality,
  formatOptions,
  format,
  setFormat,
  onDownloadSelected,
  downloadDisabled,
  downloading,
}) {
  const allSelected = entries.length > 0 && selectedCount === entries.length;
  return (
    <FadeIn offset={10} duration={260} style={styles.flex}>
      <SectionCard style={[styles.card, styles.playlistCard]}>
        <View style={styles.playlistHero}>
          {thumbnail ? (
            <Image source={{ uri: thumbnail }} style={styles.playlistThumb} resizeMode="cover" resizeMethod="resize" />
          ) : (
            <View style={[styles.playlistThumb, styles.thumbFallback]}>
              <Feather name="list" size={20} color={theme.colors.accent} />
            </View>
          )}
          <View style={styles.playlistHeroBody}>
            <Text style={styles.mediaTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.channelText} numberOfLines={1}>
              {selectedCount}/{entries.length} {t(language, 'playlist.selected')}
            </Text>
          </View>
          <Pressable
            onPress={onToggleAll}
            style={({ pressed }) => [styles.selectAllIcon, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Feather
              name={allSelected ? 'check-circle' : 'circle'}
              size={18}
              color={theme.colors.accent2}
            />
          </Pressable>
        </View>

        <MediaControls
          language={language}
          mode={mode}
          onModeChange={onModeChange}
          qualityOptions={qualityOptions}
          quality={quality}
          setQuality={setQuality}
          formatOptions={formatOptions}
          format={format}
          setFormat={setFormat}
        />

        {probeState.total > 0 && probeState.done < probeState.total ? (
          <View style={styles.probeHint}>
            <ActivityIndicator size="small" color={theme.colors.textDim} />
            <Text style={styles.probeHintText}>
              {t(language, 'preview.checking_qualities', probeState)}
            </Text>
          </View>
        ) : null}

        <FlatList
          data={entries}
          keyExtractor={(entry, index) => entry?.id || entry?.url || String(index)}
          style={styles.entriesList}
          contentContainerStyle={styles.entriesContent}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          renderItem={({ item: entry, index }) => {
            const key = entry?.id || entry?.url || entry?.webpage_url || String(index);
            const isSelected = !!selected[key];
            const itemTitle = entry?.title || entry?.name || entry?.url || `#${index + 1}`;
            const duration = entry?.duration;
            const entryThumb = entry?.thumbnail || entry?.thumb || entry?.thumbnails?.[0]?.url || '';
            return (
              <Pressable
                onPress={() => onToggle(key)}
                style={({ pressed }) => [
                  styles.entryRow,
                  isSelected && styles.entryRowActive,
                  pressed && styles.entryRowPressed,
                ]}
              >
                <View style={[styles.checkbox, isSelected && styles.checkboxActive]}>
                  {isSelected ? <Feather name="check" size={10} color="#FFFFFF" /> : null}
                </View>
                {entryThumb ? (
                  <Image source={{ uri: entryThumb }} style={styles.entryThumb} resizeMode="cover" resizeMethod="resize" />
                ) : (
                  <View style={[styles.entryThumb, styles.entryThumbFallback]}>
                    <Text style={styles.entryIndex}>{index + 1}</Text>
                  </View>
                )}
                <View style={styles.entryBody}>
                  <Text style={styles.entryTitle} numberOfLines={1}>{itemTitle}</Text>
                  {duration ? <Text style={styles.entryMeta}>{formatDuration(duration)}</Text> : null}
                </View>
              </Pressable>
            );
          }}
        />

        <PrimaryButton
          title={downloading ? t(language, 'preview.downloading') : t(language, 'playlist.download_selected')}
          onPress={onDownloadSelected}
          disabled={downloadDisabled}
          icon="download"
          style={styles.downloadBtn}
        />
      </SectionCard>
    </FadeIn>
  );
}

function SegmentButton({ label, active, onPress, icon }) {
  const press = usePressScale(0.96);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
    >
      <Animated.View style={[styles.segmentInner, { transform: [{ scale: press.scale }] }]}>
        <Feather name={icon} size={14} color={active ? '#FFFFFF' : theme.colors.textMuted} />
        <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function Chip({ label, active, onPress }) {
  const press = usePressScale(0.92);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Animated.View style={{ transform: [{ scale: press.scale }] }}>
        <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { paddingBottom: theme.spacing(3) },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  urlCard: { padding: theme.spacing(3), marginBottom: theme.spacing(3) },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(2),
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingLeft: theme.spacing(3),
    paddingRight: theme.spacing(1.5),
    minHeight: 48,
  },
  input: { flex: 1, color: theme.colors.text, fontSize: 13, paddingVertical: theme.spacing(2.5) },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fetchBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fetchBtnDisabled: { opacity: 0.45 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(2),
    backgroundColor: 'rgba(248, 113, 113, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.3)',
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing(3),
    paddingVertical: theme.spacing(2.5),
    marginBottom: theme.spacing(3),
  },
  errorText: { flex: 1, color: theme.colors.danger, fontSize: 12, lineHeight: 17 },
  reportBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', paddingTop: theme.spacing(10), paddingHorizontal: theme.spacing(6) },
  emptyLogo: {
    width: 84,
    height: 84,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    marginBottom: theme.spacing(4),
    ...theme.shadow.glow,
  },
  emptyText: {
    color: theme.colors.textMuted,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 260,
  },
  sourceRow: { flexDirection: 'row', gap: theme.spacing(2), marginTop: theme.spacing(4) },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: theme.spacing(2.5),
    paddingVertical: theme.spacing(1),
    borderRadius: 999,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
  },
  sourceText: { color: theme.colors.textDim, fontSize: 10.5, fontWeight: '700' },
  card: { padding: theme.spacing(3.5), marginBottom: theme.spacing(2) },
  playlistCard: { flex: 1 },
  previewRow: { flexDirection: 'row', gap: theme.spacing(3) },
  thumbWrap: { width: 96, height: 64 },
  thumb: { width: 96, height: 64, borderRadius: theme.radius.sm, backgroundColor: theme.colors.bgSecondary },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  durationBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  durationText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '700' },
  previewBody: { flex: 1, minWidth: 0, justifyContent: 'center' },
  mediaTitle: {
    color: theme.colors.text,
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 19,
  },
  channelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  channelText: { color: theme.colors.textMuted, fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  metaLine: { color: theme.colors.textDim, fontSize: 11, marginTop: 5 },
  skeletonRow: { flexDirection: 'row', gap: theme.spacing(2), marginTop: theme.spacing(2) },
  segmented: {
    flexDirection: 'row',
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    padding: 3,
    gap: 3,
    marginTop: theme.spacing(3.5),
    marginBottom: theme.spacing(1),
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: theme.spacing(2),
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: { backgroundColor: theme.colors.accent },
  segmentInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  segmentLabel: { color: theme.colors.textMuted, fontSize: 12.5, fontWeight: '700' },
  segmentLabelActive: { color: '#FFFFFF' },
  fieldLabel: {
    color: theme.colors.textDim,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: theme.spacing(2.5),
    marginBottom: theme.spacing(1.5),
  },
  chipRow: { gap: theme.spacing(2), paddingRight: theme.spacing(2) },
  chip: {
    paddingHorizontal: theme.spacing(3),
    paddingVertical: theme.spacing(1.5),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bgSecondary,
  },
  chipActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  chipText: { color: theme.colors.textMuted, fontSize: 11.5, fontWeight: '700' },
  chipTextActive: { color: theme.colors.accent2 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: theme.spacing(3) },
  sizeText: { color: theme.colors.textDim, fontSize: 11, fontWeight: '600' },
  downloadBtn: { marginTop: theme.spacing(2.5) },
  playlistHero: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2.5) },
  playlistThumb: { width: 52, height: 52, borderRadius: theme.radius.sm },
  playlistHeroBody: { flex: 1, minWidth: 0 },
  selectAllIcon: { padding: 6 },
  probeHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: theme.spacing(1) },
  probeHintText: { color: theme.colors.textDim, fontSize: 10.5, fontWeight: '600' },
  entriesList: { flex: 1, marginTop: theme.spacing(2) },
  entriesContent: { gap: theme.spacing(1.5), paddingRight: 2 },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(2),
    padding: theme.spacing(1.5),
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
  },
  entryRowActive: { borderColor: theme.colors.accentLine, backgroundColor: theme.colors.accentSoft },
  entryRowPressed: { opacity: 0.8 },
  checkbox: {
    width: 17,
    height: 17,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent },
  entryThumb: { width: 40, height: 30, borderRadius: 6 },
  entryThumbFallback: {
    backgroundColor: theme.colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryIndex: { color: theme.colors.textMuted, fontSize: 10, fontWeight: '800' },
  entryBody: { flex: 1, minWidth: 0 },
  entryTitle: { color: theme.colors.text, fontSize: 11.5, fontWeight: '600' },
  entryMeta: { color: theme.colors.textDim, fontSize: 9.5, fontWeight: '600', marginTop: 1 },
});
