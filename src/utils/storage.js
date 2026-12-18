import * as FileSystem from 'expo-file-system/legacy';

const STATE_FILE = () => `${FileSystem.documentDirectory}darkstone-state.json`;

/**
 * Tiny persistent app state (onboarding flag, language, ...).
 * Stored as JSON in the app document directory.
 */
export async function readAppState() {
  try {
    const uri = STATE_FILE();
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return {};
    const raw = await FileSystem.readAsStringAsync(uri);
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function writeAppState(patch) {
  try {
    const current = await readAppState();
    const next = { ...current, ...patch };
    await FileSystem.writeAsStringAsync(STATE_FILE(), JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export async function clearAppState() {
  try {
    await FileSystem.deleteAsync(STATE_FILE(), { idempotent: true });
    return true;
  } catch {
    return false;
  }
}
