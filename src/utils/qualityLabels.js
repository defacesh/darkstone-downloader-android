const QUALITY_LABELS = {
  tr: { max: 'Maks', best: 'En iyi' },
  en: { max: 'Max', best: 'Best' },
};

/**
 * Localized display label for a quality value.
 * The underlying value ('max', 'best', '1080p', ...) stays unchanged.
 */
export function qualityLabel(language, value) {
  return QUALITY_LABELS[language]?.[value] || String(value);
}
