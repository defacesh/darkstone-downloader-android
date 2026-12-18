const YT_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

const YOUTUBE_MUSIC_HOSTS = new Set(['music.youtube.com']);

function safeParseUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    // Add protocol if missing (e.g. youtube.com/watch?v=...)
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    return new URL(hasScheme ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

export function normalizeMediaUrl(input) {
  const parsed = safeParseUrl(input);
  if (!parsed) return '';
  // Normalize youtu.be to canonical watch URL when possible
  const videoId = extractVideoIdFromParsed(parsed);
  const playlistId = extractPlaylistIdFromParsed(parsed);

  if (videoId) {
    const canonical = new URL('https://www.youtube.com/watch');
    canonical.searchParams.set('v', videoId);
    if (playlistId) canonical.searchParams.set('list', playlistId);
    return canonical.toString();
  }

  if (playlistId) {
    const canonical = new URL('https://www.youtube.com/playlist');
    canonical.searchParams.set('list', playlistId);
    return canonical.toString();
  }

  return parsed.toString();
}

export function isYouTubeUrl(input) {
  const parsed = safeParseUrl(input);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  return YT_HOSTS.has(host);
}

export function isYouTubeMusicUrl(input) {
  const parsed = safeParseUrl(input);
  if (!parsed) return false;
  return YOUTUBE_MUSIC_HOSTS.has(parsed.hostname.toLowerCase());
}

function extractVideoIdFromParsed(parsed) {
  if (!parsed) return '';
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname || '';

  // youtu.be/<id>
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const id = path.split('/').filter(Boolean)[0] || '';
    return cleanVideoId(id);
  }

  if (!YT_HOSTS.has(host)) return '';

  // /watch?v=<id>
  const v = parsed.searchParams.get('v');
  if (v) return cleanVideoId(v);

  // /shorts/<id>, /embed/<id>, /v/<id>, /live/<id>
  const parts = path.split('/').filter(Boolean);
  if (parts.length >= 2) {
    const [first, second] = parts;
    if (['shorts', 'embed', 'v', 'live'].includes(first)) {
      return cleanVideoId(second);
    }
  }

  return '';
}

function extractPlaylistIdFromParsed(parsed) {
  if (!parsed) return '';
  const list = parsed.searchParams.get('list');
  return typeof list === 'string' ? list.trim() : '';
}

function cleanVideoId(id) {
  if (!id || typeof id !== 'string') return '';
  // YouTube video IDs are typically 11 chars, but be lenient.
  const trimmed = id.trim();
  const match = trimmed.match(/[a-zA-Z0-9_-]{6,}/);
  return match ? match[0] : '';
}

export function extractVideoId(input) {
  const parsed = safeParseUrl(input);
  return extractVideoIdFromParsed(parsed);
}

export function extractPlaylistId(input) {
  const parsed = safeParseUrl(input);
  return extractPlaylistIdFromParsed(parsed);
}

export function hasPlaylist(input) {
  return Boolean(extractPlaylistId(input));
}

export function buildWatchUrl(videoId) {
  if (!videoId) return '';
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function buildPlaylistUrl(playlistId) {
  if (!playlistId) return '';
  return `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
}

export function getOEmbedUrl(inputUrl) {
  const normalized = normalizeMediaUrl(inputUrl) || inputUrl;
  return `https://www.youtube.com/oembed?url=${encodeURIComponent(normalized)}&format=json`;
}
