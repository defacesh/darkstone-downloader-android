// Tiny logger so every step of the mobile download flow is visible in the Metro terminal.
const PREFIX = '[DarkStone]';

export function log(tag, ...args) {
  console.log(`${PREFIX}[${tag}]`, ...args);
}

export function logWarn(tag, ...args) {
  console.warn(`${PREFIX}[${tag}]`, ...args);
}

export function logError(tag, error, ...args) {
  const message = error?.message || String(error);
  console.error(`${PREFIX}[${tag}] ${message}`, ...args);
  if (error?.stack) console.error(error.stack);
}

export function shortUrl(url, max = 80) {
  const value = String(url || '');
  return value.length > max ? `${value.slice(0, max)}...` : value;
}
