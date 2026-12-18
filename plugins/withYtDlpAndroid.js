const fs = require('fs');
const path = require('path');
const { withGradleProperties, withDangerousMod } = require('expo/config-plugins');

// 1x1 transparent PNG
const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

/**
 * Persists the Android tweaks required by the native yt-dlp bridge
 * and removes the default Expo splash logo.
 */
module.exports = function withYtDlpAndroid(config) {
  config = withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;

    const setProperty = (key, value) => {
      const existing = props.find((entry) => entry.type === 'property' && entry.key === key);
      if (existing) {
        existing.value = value;
      } else {
        props.push({ type: 'property', key, value });
      }
    };

    setProperty('expo.useLegacyPackaging', 'true');
    setProperty('reactNativeArchitectures', 'arm64-v8a,x86_64');
    // R8 breaks Jackson used by youtubedl-android in release builds.
    setProperty('android.enableMinifyInReleaseBuilds', 'false');

    return cfg;
  });

  // Replace the generated splash logo with a transparent pixel and use the app background color.
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const resDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      try {
        for (const dir of fs.readdirSync(resDir)) {
          if (!dir.startsWith('drawable')) continue;
          const file = path.join(resDir, dir, 'splashscreen_logo.png');
          if (fs.existsSync(file)) {
            fs.writeFileSync(file, TRANSPARENT_PNG);
          }
        }
        const colorsFile = path.join(resDir, 'values', 'colors.xml');
        if (fs.existsSync(colorsFile)) {
          const xml = fs
            .readFileSync(colorsFile, 'utf8')
            .replace(
              /<color name="splashscreen_background">[^<]*<\/color>/,
              '<color name="splashscreen_background">#0A0B10</color>'
            );
          fs.writeFileSync(colorsFile, xml);
        }
      } catch (err) {
        console.warn('[withYtDlpAndroid] splash cleanup failed:', err?.message || err);
      }
      return cfg;
    },
  ]);

  return config;
};
