/**
 * SOS Service — full emergency pipeline.
 *
 * Covers:
 *   - Emergency contact storage & retrieval
 *   - Phone call to contact / 112
 *   - SMS SOS blast with GPS link
 *   - Open Google Maps to nearest hospital / police station
 */
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_CONTACTS = '@sos_contacts_v2';
// Legacy single-contact keys (for migration)
const KEY_PHONE_LEGACY = '@sos_contact_phone';
const KEY_NAME_LEGACY  = '@sos_contact_name';

// ── Contact storage (array, min 2 required) ───────────────────────────────────

/** Save an array of {name, phone} contacts. */
export async function saveEmergencyContacts(contacts) {
  await AsyncStorage.setItem(KEY_CONTACTS, JSON.stringify(contacts));
}

/** Return all stored contacts. Migrates from old single-contact storage. */
export async function getEmergencyContacts() {
  try {
    const raw = await AsyncStorage.getItem(KEY_CONTACTS);
    if (raw) return JSON.parse(raw);
    // Migrate from legacy single-contact storage
    const pairs = await AsyncStorage.multiGet([KEY_PHONE_LEGACY, KEY_NAME_LEGACY]);
    const phone = pairs[0][1];
    const name  = pairs[1][1];
    return phone ? [{ phone, name }] : [];
  } catch {
    return [];
  }
}

/** Returns first contact only (legacy compat for auto-call). */
export async function getEmergencyContact() {
  const list = await getEmergencyContacts();
  return list[0] ?? { phone: null, name: null };
}

/** Update or add a single contact at index (used from SOSScreen edit). */
export async function saveEmergencyContact(phone, name) {
  const list = await getEmergencyContacts();
  if (list.length === 0) list.push({ phone, name });
  else list[0] = { phone, name };
  await saveEmergencyContacts(list);
}

// ── Calls ──────────────────────────────────────────────────────────────────────

export async function callContact(phone) {
  const url = `tel:${phone.replace(/\s/g, '')}`;
  if (await Linking.canOpenURL(url)) {
    await Linking.openURL(url);
    return true;
  }
  return false;
}

export function callEmergencyServices() {
  Linking.openURL('tel:112').catch(() => {});
}

export function callAmbulance() {
  // 108 is India's dedicated ambulance number; falls back to 112
  Linking.openURL('tel:108').catch(() => Linking.openURL('tel:112').catch(() => {}));
}

// ── SMS ────────────────────────────────────────────────────────────────────────

export async function sendSOSSms(phone, vehicleId, lat, lng) {
  try {
    const SMS = await import('expo-sms');
    const available = await SMS.isAvailableAsync();
    if (!available) return false;

    const locationText =
      lat && lng
        ? `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`
        : 'location unavailable';

    const body =
      `🚨 SOS — ${vehicleId} needs help!\n` +
      `Driver fatigue or crash detected.\n` +
      `Location: ${locationText}\n` +
      `Please call 112 or check on them.`;

    const { result } = await SMS.sendSMSAsync([phone.replace(/\s/g, '')], body);
    return result !== 'cancelled';
  } catch {
    return false;
  }
}

// ── Map lookups ────────────────────────────────────────────────────────────────

export function openNearestHospital(lat, lng) {
  const query = 'hospital near me';
  const url =
    lat && lng
      ? `geo:${lat},${lng}?q=${encodeURIComponent(query)}`
      : `geo:0,0?q=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() => {
    // Fallback to Google Maps web
    const maps =
      lat && lng
        ? `https://www.google.com/maps/search/hospital/@${lat},${lng},14z`
        : `https://www.google.com/maps/search/hospital`;
    Linking.openURL(maps).catch(() => {});
  });
}

export function openNearestAmbulance(lat, lng) {
  const query = 'ambulance service near me';
  const url =
    lat && lng
      ? `geo:${lat},${lng}?q=${encodeURIComponent(query)}`
      : `geo:0,0?q=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() => {
    const maps =
      lat && lng
        ? `https://www.google.com/maps/search/ambulance+service/@${lat},${lng},14z`
        : `https://www.google.com/maps/search/ambulance+service`;
    Linking.openURL(maps).catch(() => {});
  });
}

export function openNearestTowing(lat, lng) {
  const query = 'vehicle towing service near me';
  const url =
    lat && lng
      ? `geo:${lat},${lng}?q=${encodeURIComponent(query)}`
      : `geo:0,0?q=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() => {
    const maps =
      lat && lng
        ? `https://www.google.com/maps/search/towing+service/@${lat},${lng},14z`
        : `https://www.google.com/maps/search/towing+service`;
    Linking.openURL(maps).catch(() => {});
  });
}

export function openNearestPunctureShop(lat, lng) {
  const query = 'tyre puncture shop near me';
  const url =
    lat && lng
      ? `geo:${lat},${lng}?q=${encodeURIComponent(query)}`
      : `geo:0,0?q=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() => {
    const maps =
      lat && lng
        ? `https://www.google.com/maps/search/tyre+puncture+shop/@${lat},${lng},14z`
        : `https://www.google.com/maps/search/tyre+puncture+shop`;
    Linking.openURL(maps).catch(() => {});
  });
}

export function openNearestShowroom(lat, lng) {
  const query = 'vehicle service centre near me';
  const url =
    lat && lng
      ? `geo:${lat},${lng}?q=${encodeURIComponent(query)}`
      : `geo:0,0?q=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() => {
    const maps =
      lat && lng
        ? `https://www.google.com/maps/search/vehicle+service+centre/@${lat},${lng},14z`
        : `https://www.google.com/maps/search/vehicle+service+centre`;
    Linking.openURL(maps).catch(() => {});
  });
}

export function openNearestPolice(lat, lng) {
  const query = 'police station near me';
  const url =
    lat && lng
      ? `geo:${lat},${lng}?q=${encodeURIComponent(query)}`
      : `geo:0,0?q=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() => {
    const maps =
      lat && lng
        ? `https://www.google.com/maps/search/police+station/@${lat},${lng},14z`
        : `https://www.google.com/maps/search/police+station`;
    Linking.openURL(maps).catch(() => {});
  });
}
