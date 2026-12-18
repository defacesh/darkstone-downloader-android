import * as MediaLibrary from 'expo-media-library';

/**
 * Saves a downloaded file to the device gallery.
 * Returns true when saved, false otherwise (permission denied / unsupported).
 */
export async function saveToGallery(uri) {
  if (!uri || typeof uri !== 'string') return false;
  try {
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status !== 'granted') return false;
    await MediaLibrary.saveToLibraryAsync(uri);
    return true;
  } catch {
    return false;
  }
}
