/**
 * Offline Cache — preloads nearest 20 km POI + hospital data into AsyncStorage
 * at session start so the SOS / rest-stop features work without network.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_POIS      = '@offline_pois_v2';
const KEY_HOSPITALS = '@offline_hospitals_v2';
const TTL_MS        = 30 * 60 * 1000; // 30-minute cache lifetime

// ── Internal helpers ───────────────────────────────────────────────────────────

async function _write(key, data) {
  await AsyncStorage.setItem(key, JSON.stringify({ data, at: Date.now() }));
}

async function _read(key) {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const { data, at } = JSON.parse(raw);
    return Date.now() - at < TTL_MS ? data : null;
  } catch {
    return null;
  }
}

// ── POI cache (dhabas / hotels / rest stops) ───────────────────────────────────

export async function preloadPois(lat, lng, fetchFn) {
  try {
    const pois = await fetchFn(lat, lng, 20_000); // 20 km radius
    if (pois?.length) await _write(KEY_POIS, pois);
  } catch (e) {
    console.warn('[OfflineCache] POI preload failed:', e.message);
  }
}

export async function getCachedPois() {
  return (await _read(KEY_POIS)) ?? [];
}

// ── Hospital / police cache ────────────────────────────────────────────────────

export async function cacheEmergencyPlaces(lat, lng, places) {
  await _write(KEY_HOSPITALS, { lat, lng, places });
}

export async function getCachedEmergencyPlaces() {
  const result = await _read(KEY_HOSPITALS);
  return result?.places ?? [];
}

// ── Full preload (call once on session start) ──────────────────────────────────

export async function preloadAll(lat, lng, { fetchPois, fetchEmergencyPlaces }) {
  await Promise.allSettled([
    fetchPois      ? preloadPois(lat, lng, fetchPois)              : Promise.resolve(),
    fetchEmergencyPlaces
      ? fetchEmergencyPlaces(lat, lng).then(p => cacheEmergencyPlaces(lat, lng, p))
      : Promise.resolve(),
  ]);
}
