import { Linking, Platform } from 'react-native';

const ISSUES_URL = 'https://github.com/defacesh/darkstone-downloader-android/issues/new';
const APP_VERSION = '1.0.1';

/**
 * Opens a prefilled GitHub issue (title/body with environment + optional error).
 */
export function openIssueReport({ error, language } = {}) {
  const errorText = error ? String(error).slice(0, 1200) : '';
  const title = encodeURIComponent(
    errorText ? `[Mobile] ${errorText.split('\n')[0].slice(0, 70)}` : '[Mobile] Issue report'
  );

  const body = encodeURIComponent(
    [
      '### Description',
      '',
      '',
      '### Steps to reproduce',
      '1. ',
      '2. ',
      '3. ',
      '',
      '### Environment',
      `- App: DarkStone Downloader v${APP_VERSION}`,
      `- Platform: ${Platform.OS} ${Platform.Version}`,
      `- Language: ${language || '-'}`,
      errorText ? '' : null,
      errorText ? '### Last error' : null,
      errorText ? '```' : null,
      errorText || null,
      errorText ? '```' : null,
    ]
      .filter((line) => line !== null)
      .join('\n')
  );

  const url = `${ISSUES_URL}?title=${title}&body=${body}`;
  return Linking.openURL(url).catch(() => {});
}
