import * as FileSystem from 'expo-file-system/legacy';
import {
  normalizeMediaUrl,
  isYouTubeUrl,
  extractVideoId,
  extractPlaylistId,
  hasPlaylist,
  buildWatchUrl,
  buildPlaylistUrl,
  getOEmbedUrl,
} from './youtube';
import { log, logWarn, logError, shortUrl } from '../utils/logger';

// Native yt-dlp bridge (Android build only). In Expo Go this throws and stays null.
let nativeDownloader = null;
try {
  nativeDownloader = require('../../modules/darkstone-downloader').default;
  log('native', 'yt-dlp native bridge available');
} catch (e) {
  nativeDownloader = null;
  log('native', 'yt-dlp native bridge not available (Expo Go / web)');
}

export function hasNativeDownloader() {
  return Boolean(nativeDownloader);
}

/**
 * Saves a downloaded file to the device gallery via MediaStore.
 * Falls back to the Expo media library when the native bridge is unavailable.
 */
export async function saveToGalleryFile(uri, fileName, mimeType) {
  if (!uri) return false;
  if (nativeDownloader) {
    const saved = await nativeDownloader.saveToGallery(
      String(uri).replace(/^file:\/\//, ''),
      fileName || '',
      mimeType || ''
    );
    log('native', 'saved to gallery:', saved);
    return Boolean(saved);
  }
  const { saveToGallery } = require('../utils/mediaLibrary');
  return saveToGallery(uri);
}

/**
 * Copies a downloaded file into a user-picked folder (SAF tree URI).
 */
export async function copyToSelectedFolder(sourcePath, treeUri, fileName, mimeType) {
  if (!nativeDownloader) throw new Error('Native module not available');
  if (!treeUri) throw new Error('No folder selected');
  const cleanPath = String(sourcePath || '').replace(/^file:\/\//, '');
  return nativeDownloader.copyToFolder(cleanPath, treeUri, fileName || '', mimeType || '');
}

// Short-lived cache so re-fetching the same link is instant.
const infoCache = new Map();
const INFO_CACHE_TTL_MS = 10 * 60 * 1000;

function readCache(url) {
  const hit = infoCache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > INFO_CACHE_TTL_MS) {
    infoCache.delete(url);
    return null;
  }
  return hit.info;
}

function writeCache(url, info) {
  infoCache.set(url, { info, at: Date.now() });
}

/**
 * Fast metadata preview via YouTube oEmbed (no yt-dlp). Returns null when unavailable.
 */
export async function fetchQuickInfo(inputUrl) {
  const url = normalizeMediaUrl(inputUrl) || String(inputUrl || '').trim();
  if (!url || !isYouTubeUrl(url) || hasPlaylist(url)) return null;
  try {
    log('quick', 'oEmbed preview for', shortUrl(url));
    const meta = await fetchOEmbedMeta(url);
    if (!meta?.title && !meta?.thumbnail) return null;
    return {
      type: 'video',
      id: extractVideoId(url),
      url,
      title: meta.title || '',
      uploader: meta.uploader || '',
      duration: null,
      thumbnail: meta.thumbnail || '',
      streams: { video: [], audio: [] },
      quick: true,
    };
  } catch (err) {
    logWarn('quick', 'oEmbed preview failed:', err?.message || err);
    return null;
  }
}

function buildSizeEstimates(formats) {
  const list = Array.isArray(formats) ? formats : [];
  const sizeOf = (f) => Number(f?.filesize || f?.filesize_approx) || 0;

  let bestAudio = 0;
  for (const f of list) {
    const isAudioOnly = f?.vcodec === 'none' && f?.acodec !== 'none';
    if (isAudioOnly) bestAudio = Math.max(bestAudio, sizeOf(f));
  }

  const byHeight = {};
  for (const f of list) {
    const height = Number(f?.height) || 0;
    const size = sizeOf(f);
    if (!height || !size) continue;
    const muxed = f?.vcodec !== 'none' && f?.acodec !== 'none';
    const total = muxed ? size : size + bestAudio;
    if (!byHeight[height] || total < byHeight[height]) byHeight[height] = total;
  }

  return { byHeight, audio: bestAudio };
}

function collectHeights(formats) {
  const list = Array.isArray(formats) ? formats : [];
  return [
    ...new Set(
      list
        .map((f) => Number(f?.height))
        .filter((h) => Number.isFinite(h) && h > 0)
    ),
  ].sort((a, b) => b - a);
}

function mapNativeInfo(data, fallbackUrl) {
  const entries = Array.isArray(data?.entries) ? data.entries : null;
  if (data?._type === 'playlist' || entries) {
    const mapped = (entries || []).map((entry, index) => ({
      id: String(entry?.id || entry?.url || index),
      url: entry?.url || (entry?.id ? `https://www.youtube.com/watch?v=${entry.id}` : ''),
      title: entry?.title || `Video ${index + 1}`,
      uploader: entry?.uploader || entry?.channel || '',
      duration: Number(entry?.duration) || 0,
      thumbnail: entry?.thumbnail || entry?.thumbnails?.[0]?.url || '',
    }));
    return {
      type: 'playlist',
      id: String(data?.id || ''),
      url: data?.webpage_url || fallbackUrl,
      title: data?.title || 'Playlist',
      uploader: data?.uploader || data?.channel || '',
      duration: null,
      thumbnail: data?.thumbnail || mapped[0]?.thumbnail || '',
      streams: { video: [], audio: [] },
      availableHeights: [],
      entries: mapped,
    };
  }

  return {
    type: 'video',
    id: String(data?.id || ''),
    url: data?.webpage_url || fallbackUrl,
    title: data?.title || '',
    uploader: data?.uploader || data?.channel || '',
    duration: Number(data?.duration) || null,
    thumbnail: data?.thumbnail || data?.thumbnails?.[0]?.url || '',
    streams: { video: [], audio: [] },
    availableHeights: collectHeights(data?.formats),
    availableSizes: buildSizeEstimates(data?.formats),
    native: true,
  };
}

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.reallyaweso.me',
  'https://pipedapi.adminforge.de',
  'https://api.piped.private.coffee',
];
const DEFAULT_TIMEOUT_MS = 15000;

function withTimeout(ms = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

async function fetchJson(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const started = Date.now();
  log('http', 'GET', shortUrl(url));
  const { signal, clear } = withTimeout(timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      logWarn('http', `HTTP ${res.status} in ${Date.now() - started}ms`, shortUrl(url), text.slice(0, 120));
      throw new Error(`Request failed (${res.status}) for ${url}${text ? `: ${text.slice(0, 120)}` : ''}`);
    }
    const json = await res.json();
    log('http', `OK ${res.status} in ${Date.now() - started}ms`, shortUrl(url));
    return json;
  } catch (err) {
    const message = String(err?.message || '');
    if (/cancel|abort/i.test(message)) {
      logWarn('http', `request aborted/timeout after ${Date.now() - started}ms`, shortUrl(url));
    } else if (!message.includes('Request failed')) {
      logError('http', err, shortUrl(url));
    }
    throw err;
  } finally {
    clear();
  }
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function pickThumbnail(...values) {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function normalizeVideoStream(s) {
  if (!s || typeof s !== 'object') return null;
  const url = typeof s.url === 'string' ? s.url : '';
  if (!url) return null;
  return {
    url,
    quality: s.quality || '',
    mimeType: s.mimeType || '',
    format: s.format || '',
    bitrate: toNumber(s.bitrate),
    codec: s.codec || '',
    contentLength: toNumber(s.contentLength),
    width: toNumber(s.width),
    height: toNumber(s.height),
    fps: toNumber(s.fps),
    videoOnly: Boolean(s.videoOnly),
  };
}

function normalizeAudioStream(s) {
  if (!s || typeof s !== 'object') return null;
  const url = typeof s.url === 'string' ? s.url : '';
  if (!url) return null;
  return {
    url,
    quality: s.quality || '',
    mimeType: s.mimeType || '',
    format: s.format || '',
    bitrate: toNumber(s.bitrate),
    codec: s.codec || '',
    contentLength: toNumber(s.contentLength),
    audioOnly: true,
  };
}

export function pickPlaylistItems(entries) {
  const list = Array.isArray(entries) ? entries : [];
  return list
    .map((e) => normalizePlaylistEntry(e))
    .filter(Boolean);
}

function normalizeStreamsFromPiped(data) {
  const video = Array.isArray(data?.videoStreams)
    ? data.videoStreams.map(normalizeVideoStream).filter(Boolean)
    : [];
  const audio = Array.isArray(data?.audioStreams)
    ? data.audioStreams.map(normalizeAudioStream).filter(Boolean)
    : [];
  return { video, audio };
}

async function fetchOEmbedMeta(url) {
  const endpoint = getOEmbedUrl(url);
  const data = await fetchJson(endpoint);
  return {
    title: typeof data?.title === 'string' ? data.title : '',
    uploader: typeof data?.author_name === 'string' ? data.author_name : '',
    thumbnail: pickThumbnail(data?.thumbnail_url),
  };
}

const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://yewtu.be',
  'https://invidious.f5.si',
  'https://iv.ggtyler.dev',
];

function normalizeStreamsFromInvidious(data) {
  const video = [];
  const audio = [];
  const adaptive = Array.isArray(data?.adaptiveFormats) ? data.adaptiveFormats : [];
  for (const s of adaptive) {
    if (!s?.url) continue;
    const type = String(s.type || s.mimeType || '');
    const isVideo = type.startsWith('video/') || (s.qualityLabel && !type.startsWith('audio/'));
    const isAudio = type.startsWith('audio/');
    if (isVideo) {
      video.push({
        url: s.url,
        quality: s.qualityLabel || s.quality || '',
        mimeType: type,
        format: s.container || '',
        bitrate: toNumber(s.bitrate),
        codec: s.encoding || '',
        contentLength: toNumber(s.contentLength || s.clen),
        width: toNumber(s.width),
        height: toNumber(s.height),
        fps: toNumber(s.fps),
        videoOnly: true,
      });
    } else if (isAudio) {
      audio.push({
        url: s.url,
        quality: s.audioQuality || s.quality || '',
        mimeType: type,
        format: s.container || '',
        bitrate: toNumber(s.bitrate),
        codec: s.encoding || '',
        contentLength: toNumber(s.contentLength || s.clen),
        audioOnly: true,
      });
    }
  }
  const legacy = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
  for (const s of legacy) {
    if (!s?.url) continue;
    video.push({
      url: s.url,
      quality: s.qualityLabel || s.quality || '',
      mimeType: String(s.type || s.mimeType || ''),
      format: s.container || '',
      bitrate: toNumber(s.bitrate),
      codec: s.encoding || '',
      contentLength: toNumber(s.contentLength || s.clen),
      width: toNumber(s.size?.split('x')?.[0]),
      height: toNumber(s.size?.split('x')?.[1]),
      fps: toNumber(s.fps),
      videoOnly: false,
    });
  }
  return { video, audio };
}

async function fetchInvidiousStreams(videoId) {
  let lastErr = null;
  for (const base of INVIDIOUS_INSTANCES) {
    try {
      log('invidious', `trying ${base} for ${videoId}`);
      const endpoint = `${base}/api/v1/videos/${encodeURIComponent(videoId)}?fields=title,author,lengthSeconds,videoThumbnails,formatStreams,adaptiveFormats`;
      const data = await fetchJson(endpoint);
      const streams = normalizeStreamsFromInvidious(data);
      log('invidious', `streams from ${base}: video=${streams.video?.length || 0} audio=${streams.audio?.length || 0}`);
      if ((streams.video?.length || 0) + (streams.audio?.length || 0) === 0) {
        throw new Error('No streams returned');
      }
      const thumb = Array.isArray(data?.videoThumbnails) ? (data.videoThumbnails.find(t=>t.quality==='maxresdefault')?.url || data.videoThumbnails[0]?.url || '') : '';
      return {
        title: typeof data?.title === 'string' ? data.title : '',
        uploader: typeof data?.author === 'string' ? data.author : '',
        duration: toNumber(data?.lengthSeconds),
        thumbnail: thumb,
        streams,
      };
    } catch (e) {
      logWarn('invidious', `failed on ${base}: ${e?.message || e}`);
      lastErr = e;
    }
  }
  throw lastErr || new Error('Invidious streams unavailable');
}

async function fetchPipedStreams(videoId) {
  if (!videoId) throw new Error('Missing video ID');
  let lastErr = null;
  for (const base of PIPED_INSTANCES) {
    try {
      log('piped', `trying ${base} for ${videoId}`);
      const endpoint = `${base}/streams/${encodeURIComponent(videoId)}`;
      const data = await fetchJson(endpoint);
      const streams = normalizeStreamsFromPiped(data);
      log('piped', `streams from ${base}: video=${streams.video?.length || 0} audio=${streams.audio?.length || 0}`);
      if ((streams.video?.length || 0) + (streams.audio?.length || 0) === 0) {
        throw new Error('No streams returned');
      }
      return {
        title: typeof data?.title === 'string' ? data.title : '',
        uploader: typeof data?.uploader === 'string' ? data.uploader : '',
        duration: toNumber(data?.duration),
        thumbnail: pickThumbnail(data?.thumbnailUrl, data?.thumbnail),
        streams,
      };
    } catch (e) {
      logWarn('piped', `failed on ${base}: ${e?.message || e}`);
      lastErr = e;
    }
  }
  // Fallback: Invidious
  log('piped', 'all Piped instances failed, falling back to Invidious');
  try {
    return await fetchInvidiousStreams(videoId);
  } catch (e) {
    logError('invidious', e);
    lastErr = e;
  }
  throw lastErr || new Error('Streams unavailable');
}

function normalizePlaylistEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  // Piped playlist items usually have: url (/watch?v=...), title, uploaderName, duration, thumbnail
  const rawUrl = typeof entry.url === 'string' ? entry.url : '';
  const videoId = extractVideoId(rawUrl.startsWith('http') ? rawUrl : `https://www.youtube.com${rawUrl}`);
  const url = videoId ? buildWatchUrl(videoId) : (rawUrl.startsWith('http') ? rawUrl : '');
  if (!videoId && !url) return null;
  return {
    id: videoId || '',
    url,
    title: typeof entry.title === 'string' ? entry.title : '',
    uploader: typeof entry.uploaderName === 'string' ? entry.uploaderName : (typeof entry.uploader === 'string' ? entry.uploader : ''),
    duration: toNumber(entry.duration),
    thumbnail: pickThumbnail(entry.thumbnail),
  };
}

async function fetchPipedPlaylist(playlistId) {
  if (!playlistId) throw new Error('Missing playlist ID');
  let lastErr = null;
  for (const base of PIPED_INSTANCES) {
    try {
      const endpoint = `${base}/playlists/${encodeURIComponent(playlistId)}`;
      const data = await fetchJson(endpoint);
      const related = Array.isArray(data?.relatedStreams) ? data.relatedStreams : [];
      const entries = related.map(normalizePlaylistEntry).filter(Boolean);
      return {
        id: playlistId,
        url: buildPlaylistUrl(playlistId),
        title: typeof data?.name === 'string' ? data.name : '',
        uploader: typeof data?.uploader === 'string' ? data.uploader : '',
        duration: null,
        thumbnail: pickThumbnail(data?.thumbnailUrl, data?.thumbnail, entries[0]?.thumbnail),
        entries,
      };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Piped playlist unavailable');
}

function buildBaseResult(url, videoId, playlistId) {
  return {
    type: 'video',
    id: videoId || playlistId || '',
    url,
    title: '',
    uploader: '',
    duration: null,
    thumbnail: '',
    streams: { video: [], audio: [] },
  };
}

/**
 * Fetch normalized media info for a YouTube/YouTube Music URL.
 * Falls back gracefully when Piped is unavailable.
 */
export async function fetchMediaInfo(inputUrl) {
  const normalizedUrl = normalizeMediaUrl(inputUrl);
  const url = normalizedUrl || (typeof inputUrl === 'string' ? inputUrl.trim() : '');
  log('info', 'input:', shortUrl(inputUrl), '-> normalized:', shortUrl(url));

  const cached = readCache(url);
  if (cached) {
    log('info', 'cache hit for', shortUrl(url));
    return cached;
  }

  if (nativeDownloader) {
    try {
      log('native', 'fetchInfo via yt-dlp');
      const nativeStarted = Date.now();
      const raw = await nativeDownloader.fetchInfo(url);
      log('native', `yt-dlp fetchInfo took ${Date.now() - nativeStarted}ms`);
      const data = JSON.parse(raw);
      const mapped = mapNativeInfo(data, url);
      log('native', `yt-dlp info: type=${mapped.type} title="${mapped.title}" entries=${mapped.entries?.length || 0}`);
      writeCache(url, mapped);
      return mapped;
    } catch (err) {
      logWarn('native', 'yt-dlp fetchInfo failed, falling back to web extraction:', err?.message || err);
    }
  }

  if (!url) {
    throw new Error('A media URL is required.');
  }
  if (!isYouTubeUrl(url)) {
    throw new Error('Only YouTube and YouTube Music links are supported.');
  }

  const videoId = extractVideoId(url);
  const playlistId = extractPlaylistId(url);
  log('info', 'detected videoId:', videoId || '-', 'playlistId:', playlistId || '-');

  if (!videoId && !playlistId) {
    throw new Error('Could not detect a YouTube video or playlist ID in the URL.');
  }

  // Playlist-first when a list param is present (per requirements).
  if (hasPlaylist(url) && playlistId) {
    try {
      log('playlist', 'fetching playlist', playlistId);
      const playlist = await fetchPipedPlaylist(playlistId);
      log('playlist', 'entries:', playlist?.entries?.length || 0);
      if (playlist && Array.isArray(playlist.entries) && playlist.entries.length > 0) {
        return {
          type: 'playlist',
          id: playlist.id,
          url: playlist.url,
          title: playlist.title || 'Playlist',
          uploader: playlist.uploader || '',
          duration: playlist.duration,
          thumbnail: playlist.thumbnail || '',
          streams: { video: [], audio: [] },
          entries: playlist.entries,
        };
      }
      // If playlist came back empty, fall through to single-video handling.
    } catch (err) {
      logWarn('playlist', 'playlist fetch failed:', err?.message || err);
      // Fall back to single video if playlist fetch fails.
      // If there is no videoId, rethrow a clearer error below.
      if (!videoId) {
        throw new Error(`Failed to fetch playlist info: ${err?.message || String(err)}`);
      }
    }
  }

  // Single video path (with oEmbed fallback).
  const result = buildBaseResult(videoId ? buildWatchUrl(videoId) : url, videoId, playlistId);

  // Try Piped for richer info (streams/duration). Do not fail hard.
  let pipedError = null;
  if (videoId) {
    try {
      log('info', 'resolving streams for', videoId);
      const piped = await fetchPipedStreams(videoId);
      log('info', `resolved: title="${piped.title || ''}" duration=${piped.duration ?? '-'} videoStreams=${piped.streams?.video?.length || 0} audioStreams=${piped.streams?.audio?.length || 0}`);
      result.title = piped.title || result.title;
      result.uploader = piped.uploader || result.uploader;
      result.duration = piped.duration ?? result.duration;
      result.thumbnail = pickThumbnail(piped.thumbnail, result.thumbnail);
      result.streams = piped.streams || result.streams;
    } catch (err) {
      logWarn('info', 'stream resolution failed:', err?.message || err);
      pipedError = err;
    }
  }

  // oEmbed fallback/supplement for basic metadata.
  try {
    const oembedTarget = videoId ? buildWatchUrl(videoId) : url;
    log('oembed', 'fetching metadata for', shortUrl(oembedTarget));
    const oembed = await fetchOEmbedMeta(oembedTarget);
    result.title = result.title || oembed.title || '';
    result.uploader = result.uploader || oembed.uploader || '';
    result.thumbnail = pickThumbnail(result.thumbnail, oembed.thumbnail);
  } catch (err) {
    logWarn('oembed', 'failed:', err?.message || err);
    // If both Piped and oEmbed failed, surface an error.
    if (!result.title && !result.thumbnail && !result.uploader) {
      const pipedMsg = pipedError?.message ? ` Piped: ${pipedError.message}` : '';
      throw new Error(`Failed to fetch media info. ${err?.message || String(err)}${pipedMsg}`.trim());
    }
  }

  // Final sanity defaults.
  if (!result.title) result.title = videoId ? `YouTube video (${videoId})` : 'YouTube media';
  if (!result.id) result.id = videoId || playlistId || '';
  result.availableHeights = collectHeights(result.streams?.video || []);
  {
    const byHeight = {};
    for (const stream of result.streams?.video || []) {
      const height = Number(stream?.height) || 0;
      const size = Number(stream?.contentLength) || 0;
      if (height && size) byHeight[height] = Math.max(byHeight[height] || 0, size);
    }
    const audioSize = Math.max(0, ...(result.streams?.audio || []).map((stream) => Number(stream?.contentLength) || 0));
    result.availableSizes = { byHeight, audio: audioSize };
  }

  log('info', 'final:', { id: result.id, title: result.title, uploader: result.uploader, duration: result.duration, video: result.streams?.video?.length || 0, audio: result.streams?.audio?.length || 0 });
  writeCache(url, result);
  return result;
}

function parseQualityNumber(quality) {
  if (quality == null) return null;
  if (typeof quality === 'number' && Number.isFinite(quality)) return quality;
  const str = String(quality);
  const match = str.match(/(\d{3,4})/);
  if (match) return Number(match[1]);
  return null;
}

function isAudioFormatMatch(stream, format) {
  if (!format) return true;
  const fmt = String(format).toLowerCase();
  const mime = String(stream?.mimeType || '').toLowerCase();
  const container = String(stream?.format || '').toLowerCase();
  if (fmt === 'mp3') {
    // Piped typically serves m4a/webm audio; mp3 may not be native. Accept any audio as fallback.
    return mime.includes('audio') || container.includes('mpeg') || container.includes('mp3') || container.includes('m4a') || container.includes('webm');
  }
  if (fmt === 'm4a') return mime.includes('mp4') || mime.includes('m4a') || container.includes('m4a') || container.includes('mp4');
  if (fmt === 'webm') return mime.includes('webm') || container.includes('webm');
  return mime.includes(fmt) || container.includes(fmt);
}

function isVideoFormatMatch(stream, format) {
  if (!format) return true;
  const fmt = String(format).toLowerCase();
  const mime = String(stream?.mimeType || '').toLowerCase();
  const container = String(stream?.format || '').toLowerCase();
  if (fmt === 'mp4') return mime.includes('mp4') || container.includes('mp4');
  if (fmt === 'webm') return mime.includes('webm') || container.includes('webm');
  return mime.includes(fmt) || container.includes(fmt);
}

function pickBestAudio(streams, preferredFormat) {
  const list = Array.isArray(streams) ? streams.filter((s) => s?.url) : [];
  if (list.length === 0) return null;

  const scored = list.map((s) => {
    const bitrate = toNumber(s.bitrate) || 0;
    const formatBonus = isAudioFormatMatch(s, preferredFormat) ? 1000000 : 0;
    // Prefer m4a/mp4 for mp3/m4a requests for broad compatibility.
    const pref = String(preferredFormat || '').toLowerCase();
    let compat = 0;
    const mime = String(s.mimeType || '').toLowerCase();
    if ((pref === 'mp3' || pref === 'm4a') && (mime.includes('mp4') || mime.includes('m4a'))) compat = 50000;
    if (pref === 'webm' && mime.includes('webm')) compat = 50000;
    return { s, score: formatBonus + compat + bitrate };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.s || null;
}

function pickBestVideo(streams, preferredQuality, preferredFormat) {
  const list = Array.isArray(streams) ? streams.filter((s) => s?.url) : [];
  if (list.length === 0) return null;

  const targetHeight = parseQualityNumber(preferredQuality);
  const prefFmt = String(preferredFormat || '').toLowerCase();

  const scored = list.map((s) => {
    const height = toNumber(s.height) || parseQualityNumber(s.quality) || 0;
    const bitrate = toNumber(s.bitrate) || 0;
    const fps = toNumber(s.fps) || 0;

    // Format match bonus
    let formatBonus = 0;
    if (!prefFmt) formatBonus = 0;
    else if (isVideoFormatMatch(s, prefFmt)) formatBonus = 10000000;

    // Prefer muxed streams (video+audio) for single-file download unless none exist.
    const muxedBonus = s.videoOnly ? 0 : 5000000;

    // Quality closeness: exact/closest to target, prefer <= target then slightly above.
    let qualityScore = 0;
    if (targetHeight) {
      const diff = Math.abs(height - targetHeight);
      const underPenalty = height > targetHeight ? 2000 : 0; // slight penalty for over target
      qualityScore = Math.max(0, 4000000 - diff * 1000 - underPenalty);
      // Exact match bump
      if (height === targetHeight) qualityScore += 500000;
    } else {
      // No target: prefer highest resolution.
      qualityScore = height * 1000;
    }

    return { s, score: formatBonus + muxedBonus + qualityScore + bitrate / 1000 + fps };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.s || null;
}

/**
 * Pick a suitable stream URL from Piped media info for the requested job.
 * job: { mediaType, format, quality }
 * mediaInfo: normalized fetchMediaInfo result
 */
export function resolveStream(job, mediaInfo) {
  const mediaType = String(job?.mediaType || 'video').toLowerCase();
  const format = String(job?.format || (mediaType === 'audio' ? 'mp3' : 'mp4')).toLowerCase();
  const quality = job?.quality || 'best';

  const streams = mediaInfo?.streams || {};
  const videoStreams = Array.isArray(streams.video) ? streams.video : [];
  const audioStreams = Array.isArray(streams.audio) ? streams.audio : [];
  log('resolve', `mediaType=${mediaType} format=${format} quality=${quality} candidates: video=${videoStreams.length} audio=${audioStreams.length}`);
  if (videoStreams.length === 0 && audioStreams.length === 0) {
    logWarn('resolve', 'no streams available in mediaInfo');
  }

  if (mediaType === 'audio') {
    const picked = pickBestAudio(audioStreams, format);
    if (!picked) {
      logWarn('resolve', 'no audio stream matched');
      return null;
    }
    const resolved = {
      url: picked.url,
      mimeType: picked.mimeType || '',
      ext: guessExtension(picked, format, 'audio'),
      kind: 'audio',
      quality: picked.quality || quality,
      bitrate: picked.bitrate || null,
    };
    log('resolve', `picked audio: quality=${resolved.quality} ext=${resolved.ext} mime=${resolved.mimeType}`);
    return resolved;
  }

  // video
  // Prefer muxed video streams matching format/quality.
  let picked = pickBestVideo(videoStreams.filter((s) => !s.videoOnly), quality, format);
  // Fall back to any video stream (including video-only) if no muxed found.
  if (!picked) picked = pickBestVideo(videoStreams, quality, format);
  // Last resort: some instances may only expose audio; return null in that case.
  if (!picked) {
    logWarn('resolve', 'no video stream matched');
    return null;
  }

  log('resolve', `picked video: quality=${picked.quality} height=${picked.height} mime=${picked.mimeType}`);
  return {
    url: picked.url,
    mimeType: picked.mimeType || '',
    ext: guessExtension(picked, format, 'video'),
    kind: 'video',
    quality: picked.quality || quality,
    bitrate: picked.bitrate || null,
    isVideoOnly: Boolean(picked.videoOnly),
  };
}

function guessExtension(stream, requestedFormat, kind) {
  const mime = String(stream?.mimeType || '').toLowerCase();
  const container = String(stream?.format || '').toLowerCase();
  const req = String(requestedFormat || '').toLowerCase();

  // Prefer explicit request when it matches common containers.
  if (req === 'mp3') {
    // Most YouTube audio is m4a/webm; keep honest extension unless it's actually mpeg.
    if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
    if (mime.includes('mp4') || mime.includes('m4a') || container.includes('m4a')) return 'm4a';
    if (mime.includes('webm') || container.includes('webm')) return 'webm';
    return 'm4a';
  }
  if (req === 'm4a') return 'm4a';
  if (req === 'mp4') return 'mp4';
  if (req === 'webm') return 'webm';

  if (mime.includes('mp4') || container.includes('mp4')) return 'mp4';
  if (mime.includes('webm') || container.includes('webm')) return 'webm';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('m4a')) return 'm4a';

  return kind === 'audio' ? 'm4a' : 'mp4';
}

function sanitizeFilename(name) {
  const base = String(name || 'download')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return base || 'download';
}

async function ensureDirExists(dirUri) {
  try {
    const info = await FileSystem.getInfoAsync(dirUri);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
    } else if (info.isDirectory === false) {
      // Unusual case: a file exists where we want a directory.
      throw new Error('Download path exists but is not a directory.');
    }
  } catch (err) {
    // Retry create for race conditions.
    try {
      await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
    } catch {
      // If it already exists, ignore; otherwise rethrow original.
      const info = await FileSystem.getInfoAsync(dirUri).catch(() => null);
      if (!info?.exists) throw err;
    }
  }
}

function formatBytes(bytes) {
  const n = toNumber(bytes);
  if (!n || n <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = n;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  const digits = value >= 100 || i === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[i]}`;
}

function buildFileName(job, resolved) {
  const title = sanitizeFilename(job?.title || 'DarkStone download');
  const mediaType = String(job?.mediaType || job?.mode || 'video').toLowerCase();
  const ext = resolved?.ext || (mediaType === 'audio' ? 'm4a' : 'mp4');
  const qualityPart = job?.quality ? `_${sanitizeFilename(String(job.quality))}` : '';
  const idPart = job?.id ? `_${String(job.id).slice(-6)}` : '';
  return `${title}${qualityPart}${idPart}.${ext}`.replace(/\s+/g, '_');
}

/**
 * Start downloading a media job to the app document directory.
 * job: { id, url, title, format, mediaType, quality, streamUrl? }
 * callbacks: { onProgress(percent, speedText), onComplete(result), onError(error) }
 */
export function startDownload(job, callbacks = {}) {
  const { onProgress, onComplete, onError } = callbacks;
  const safeProgress = typeof onProgress === 'function' ? onProgress : () => {};
  const safeComplete = typeof onComplete === 'function' ? onComplete : () => {};
  const safeError = typeof onError === 'function' ? onError : () => {};

  let resumable = null;
  let cancelled = false;
  let lastTimestamp = Date.now();
  let lastBytes = 0;
  let lastLoggedPercent = 0;

  const fail = (err) => {
    const error = err instanceof Error ? err : new Error(String(err || 'Download failed'));
    logError('download', error);
    safeError(error);
    return error;
  };

  const cancel = async () => {
    cancelled = true;
    try {
      if (resumable?.pauseAsync) {
        await resumable.pauseAsync();
      }
    } catch {
      // ignore
    }
  };

  const promise = (async () => {
    try {
      log('download', `start id=${job?.id || '-'} title="${job?.title || ''}" url=${shortUrl(job?.url)}`);

      if (nativeDownloader && job?.url) {
        const nativeId = String(job.id || `job-${Date.now()}`);
        const baseDir = FileSystem.documentDirectory;
        if (!baseDir) throw new Error('File system is not available on this device.');
        const downloadDir = `${baseDir}DarkStone/`;
        // yt-dlp expects a plain filesystem path, not a file:// URI.
        const nativeDir = downloadDir.replace(/^file:\/\//, '');

        log('native', `downloading with yt-dlp to ${nativeDir}`);
        const notificationTitle = job.title || 'Download';
        try {
          nativeDownloader.requestNotificationPermission?.();
          nativeDownloader.showProgressNotification?.(nativeId, notificationTitle, 0);
        } catch (err) {
          logWarn('native', 'could not start notification:', err?.message || err);
        }

        let lastNotifiedPercent = -1;
        let lastEmitAt = 0;
        let lastEmitPercent = -1;
        const subscription = nativeDownloader.addListener('downloadProgress', (event) => {
          if (event?.id !== nativeId) return;
          const percent = Number(event.progress) || 0;
          if (percent >= 100 || percent - lastLoggedPercent >= 10) {
            lastLoggedPercent = percent;
            log('native', `progress ${percent.toFixed(1)}% eta=${event.eta ?? '-'}s ${event.line || ''}`.trim());
          }
          if (percent >= 100 || percent - lastNotifiedPercent >= 5) {
            lastNotifiedPercent = percent;
            try {
              nativeDownloader.showProgressNotification?.(nativeId, notificationTitle, percent);
            } catch {
              // notifications are best-effort
            }
          }

          // Throttle UI/store updates: yt-dlp can emit many lines per second.
          const now = Date.now();
          const isFinal = percent >= 100;
          if (!isFinal && now - lastEmitAt < 250 && Math.abs(percent - lastEmitPercent) < 1) {
            return;
          }
          lastEmitAt = now;
          lastEmitPercent = percent;

          safeProgress({
            progress: percent,
            percent,
            eta: event.eta,
            line: event.line,
          });
        });

        const nativeOptions = {
          format: job.format || 'mp4',
          mediaType: job.mediaType || job.mode || 'video',
          quality: job.quality || '',
          subtitles: Boolean(job.subtitles),
          metadata: Boolean(job.metadata),
          thumbnail: Boolean(job.embedThumbnail),
          proxy: job.proxy || '',
        };
        try {
          try {
            await nativeDownloader.download(nativeId, job.url, nativeDir, nativeOptions);
          } catch (err) {
            const msg = String(err?.message || '');
            const engineBlocked = /403|Forbidden|SABR|older than 90 days/i.test(msg);
            if (!engineBlocked) throw err;
            log('native', 'yt-dlp blocked (403/SABR) or outdated, updating engine then retrying once...');
            await nativeDownloader.updateEngine();
            log('native', 'engine updated, retrying download');
            await nativeDownloader.download(nativeId, job.url, nativeDir, nativeOptions);
          }
          try {
            nativeDownloader.finishNotification?.(
              nativeId,
              notificationTitle,
              job.doneText || 'Download complete',
              true
            );
          } catch {
            // notifications are best-effort
          }
        } catch (err) {
          try {
            nativeDownloader.finishNotification?.(
              nativeId,
              notificationTitle,
              job.failedText || 'Download failed',
              false
            );
          } catch {
            // notifications are best-effort
          }
          throw err;
        } finally {
          subscription?.remove?.();
        }

        let filename = '';
        let uri = '';
        let size = 0;
        try {
          const files = await FileSystem.readDirectoryAsync(downloadDir);
          const candidates = [];
          for (const file of files) {
            if (/\.(part|ytdl|temp|jpg|jpeg|png|webp|vtt|srt|ass)$/i.test(file)) continue;
            const fileUri = `${downloadDir}${file}`;
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
              candidates.push({ file, uri: fileUri, size: fileInfo.size || 0, mtime: fileInfo.modificationTime || 0 });
            }
          }
          candidates.sort((a, b) => b.mtime - a.mtime);
          if (candidates[0]) {
            filename = candidates[0].file;
            uri = candidates[0].uri;
            size = candidates[0].size;
          }
        } catch (err) {
          logWarn('native', 'could not inspect download dir:', err?.message || err);
        }

        const payload = { uri, filename, size };
        log('native', `completed: ${filename || '(unknown file)'} at ${uri || '(unknown uri)'}`);
        safeProgress({ progress: 100, percent: 100 });
        safeComplete(payload);
        return payload;
      }

      log('download', `options: mediaType=${job?.mediaType || job?.mode || 'video'} quality=${job?.quality} format=${job?.format} hasStreamUrl=${Boolean(job?.streamUrl)} hasMediaInfo=${Boolean(job?.mediaInfo)}`);
      let streamUrl = job?.streamUrl;
      let resolved = job?.resolvedStream || null;
      const mediaType = String(job?.mediaType || job?.mode || 'video').toLowerCase();
      const normalizedJob = { ...job, mediaType };

      if (!streamUrl || typeof streamUrl !== 'string') {
        log('download', 'no direct stream URL, resolving from media info...');
        let mediaInfo = job?.mediaInfo || null;
        if (!mediaInfo && job?.url) {
          try { mediaInfo = await fetchMediaInfo(job.url); } catch (err) { logWarn('download', 'fetchMediaInfo failed:', err?.message || err); mediaInfo = null; }
        }
        if (mediaInfo) {
          resolved = resolveStream(normalizedJob, mediaInfo);
          streamUrl = resolved?.url || '';
          log('download', `resolved stream: ${streamUrl ? 'found' : 'NOT FOUND'} ext=${resolved?.ext || '-'}`);
        } else {
          logWarn('download', 'no media info available');
        }
      }

      // Direct URL fallback for non-YouTube links (or when a direct media URL was provided)
      if ((!streamUrl || typeof streamUrl !== 'string') && job?.url && !isYouTubeUrl(job.url)) {
        log('download', 'falling back to original URL (non-YouTube)');
        streamUrl = job.url;
      }

      if (!streamUrl || typeof streamUrl !== 'string') {
        throw new Error('No downloadable stream URL found for this media. (YouTube stream extraction failed; try another link or try again later.)');
      }
      log('download', 'stream URL ready:', shortUrl(streamUrl, 90));

      const baseDir = FileSystem.documentDirectory;
      if (!baseDir) {
        throw new Error('File system is not available on this device.');
      }

      const downloadDir = `${baseDir}DarkStone/`;
      log('download', 'target directory:', downloadDir);
      await ensureDirExists(downloadDir);

      const resolvedLike = { ext: guessExtension({ mimeType: job?.mimeType || '', format: job?.format || '' }, job?.format, job?.mediaType) };
      const filename = buildFileName(job, resolvedLike);
      const destination = `${downloadDir}${filename}`;
      log('download', 'destination:', destination);

      // Remove existing partial/duplicate file if present.
      try {
        const existing = await FileSystem.getInfoAsync(destination);
        if (existing.exists) {
          await FileSystem.deleteAsync(destination, { idempotent: true });
        }
      } catch {
        // Non-fatal; continue.
      }

      resumable = FileSystem.createDownloadResumable(
        streamUrl,
        destination,
        {
          headers: {
            // Some CDNs are picky; a UA helps.
            'User-Agent': 'DarkStone-Mobile/1.0',
          },
        },
        (progress) => {
          try {
            const total = toNumber(progress.totalBytesExpectedToWrite) || 0;
            const written = toNumber(progress.totalBytesWritten) || 0;

            let percent = 0;
            if (total > 0) {
              percent = Math.max(0, Math.min(100, (written / total) * 100));
            }

            const now = Date.now();
            const deltaMs = now - lastTimestamp;
            const deltaBytes = written - lastBytes;
            let speedText = '';
            if (deltaMs > 250 && deltaBytes >= 0) {
              const bytesPerSec = (deltaBytes / deltaMs) * 1000;
              speedText = bytesPerSec > 0 ? `${formatBytes(bytesPerSec)}/s` : '';
              lastTimestamp = now;
              lastBytes = written;
            }

            if (percent >= 100 || percent - (lastLoggedPercent || 0) >= 10) {
              lastLoggedPercent = percent;
              log('download', `progress ${percent.toFixed(1)}% ${formatBytes(written)}/${formatBytes(total)} ${speedText || ''}`.trim());
            }
            safeProgress({ progress: percent, percent, speed: speedText, written, total });
          } catch {
            // Never let progress callback crash the download.
          }
        }
      );

      safeProgress(0, '');

      const result = await resumable.downloadAsync();
      if (cancelled) {
        throw new Error('Download cancelled.');
      }

      const uri = result?.uri || destination;
      if (!uri) {
        throw new Error('Download finished but no file URI was returned.');
      }

      // Verify file exists.
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) {
        throw new Error('Download finished but the file was not found on disk.');
      }

      const payload = { uri, filename, size: toNumber(info.size) };
      log('download', `completed: ${filename} (${formatBytes(info.size)}) at ${uri}`);
      safeProgress(100, '');
      safeComplete(payload);
      return payload;
    } catch (err) {
      fail(err);
      throw err;
    }
  })();

  // Return the promise for `await startDownload(...)` convenience, but also expose cancel().
  promise.cancel = cancel;
  return promise;
}
