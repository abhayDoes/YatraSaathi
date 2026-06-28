/**
 * SettingsScreen — profile & preferences hub.
 *
 * Sections:
 *   1. Profile     — country, language (editable inline)
 *   2. Vehicle     — current plate, change option
 *   3. Emergency Contacts — view & edit all saved contacts
 *   4. Account     — logout (clears everything → Country screen)
 */
import { useEffect, useState } from 'react';
import {
  Alert, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { COLORS, RADIUS, SPACING } from '../theme';
import { useSession, Actions } from '../context/SessionContext';
import { getEmergencyContacts } from '../services/sosService';
import { ONBOARDING_DONE_KEY, COUNTRY_KEY, getCountryByCode, VEHICLE_ID_KEY } from '../data/countries';
import { LANG_KEY } from './CountryScreen';

const LANGUAGES = [
  { code: 'hi', label: 'हिंदी',    name: 'Hindi' },
  { code: 'en', label: 'English',  name: 'English' },
  { code: 'bn', label: 'বাংলা',    name: 'Bengali' },
  { code: 'ta', label: 'தமிழ்',    name: 'Tamil' },
  { code: 'te', label: 'తెలుగు',   name: 'Telugu' },
  { code: 'ml', label: 'മലയാളം',  name: 'Malayalam' },
  { code: 'gu', label: 'ગુજરાતી', name: 'Gujarati' },
  { code: 'mr', label: 'मराठी',    name: 'Marathi' },
  { code: 'kn', label: 'ಕನ್ನಡ',   name: 'Kannada' },
  { code: 'si', label: 'සිංහල',    name: 'Sinhala' },
  { code: 'ne', label: 'नेपाली',   name: 'Nepali' },
  { code: 'dz', label: 'རྫོང་ཁ',   name: 'Dzongkha' },
];

export default function SettingsScreen({ navigation }) {
  const { session, dispatch } = useSession();

  const [country,  setCountry]  = useState(null);
  const [contacts, setContacts] = useState([]);
  const [editLang, setEditLang] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(COUNTRY_KEY)
      .then(code => setCountry(code ? getCountryByCode(code) : null))
      .catch(() => {});
    getEmergencyContacts().then(setContacts).catch(() => {});
  }, []);

  // ── Language change ──────────────────────────────────────────────────────
  const handleLangSelect = async (code) => {
    await AsyncStorage.setItem(LANG_KEY, code);
    dispatch({ type: Actions.SET_LANGUAGE, payload: { lang: code } });
    setEditLang(false);
  };

  // ── Logout ───────────────────────────────────────────────────────────────
  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'This will clear your vehicle, contacts, and country. You will need to set up again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await AsyncStorage.multiRemove([
              ONBOARDING_DONE_KEY, COUNTRY_KEY, VEHICLE_ID_KEY,
              LANG_KEY,
              '@sos_contacts_v2', '@sos_contact_phone', '@sos_contact_name',
            ]);
            dispatch({ type: Actions.SET_VEHICLE_ID, payload: { vehicleId: null } });
            dispatch({ type: Actions.SET_LANGUAGE,   payload: { lang: 'hi' } });
            navigation.replace('Country');
          },
        },
      ],
    );
  };

  const currentLang = LANGUAGES.find(l => l.code === session.languagePref);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.title}>Settings</Text>
        </View>

        {/* ── 1. Profile ── */}
        <SectionHeader label="Profile" />
        <View style={styles.card}>

          {/* Country */}
          <Row
            icon={country?.flag ?? '🌍'}
            label="Country"
            value={country?.name ?? 'Not set'}
            sub={country ? `🆘 ${country.emergency}  ·  🚑 ${country.ambulance}` : undefined}
            onPress={() => navigation.navigate('Country')}
            actionLabel="Change"
          />
          <Divider />

          {/* Language */}
          <Row
            icon="🗣"
            label="Language"
            value={currentLang ? `${currentLang.label}  (${currentLang.name})` : session.languagePref}
            onPress={() => setEditLang(v => !v)}
            actionLabel={editLang ? 'Close' : 'Change'}
          />
          {editLang && (
            <View style={styles.langGrid}>
              {LANGUAGES.map(l => (
                <Pressable
                  key={l.code}
                  style={[styles.langChip, session.languagePref === l.code && styles.langChipActive]}
                  onPress={() => handleLangSelect(l.code)}
                >
                  <Text style={[styles.langLabel, session.languagePref === l.code && styles.langLabelActive]}>
                    {l.label}
                  </Text>
                  <Text style={[styles.langName, session.languagePref === l.code && styles.langNameActive]}>
                    {l.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* ── 2. Vehicle ── */}
        <SectionHeader label="Vehicle" />
        <View style={styles.card}>
          <Row
            icon="🚛"
            label="Registration Number"
            value={session.vehicleId ?? 'Not registered'}
            onPress={() => navigation.navigate('VehicleRegistration', { country })}
            actionLabel="Change"
          />
        </View>

        {/* ── 3. Emergency Contacts ── */}
        <SectionHeader label="Emergency Contacts" />
        <View style={styles.card}>
          {contacts.length === 0 ? (
            <Row
              icon="📞"
              label="No contacts saved"
              value="Tap to add"
              onPress={() => navigation.navigate('EmergencyContactsSetup', { country })}
              actionLabel="Add"
            />
          ) : (
            contacts.map((c, i) => (
              <View key={i}>
                <Row
                  icon={i === 0 ? '⭐' : '👤'}
                  label={i === 0 ? 'Primary Contact' : `Contact ${i + 1}`}
                  value={c.name ?? c.phone}
                  sub={c.name ? c.phone : undefined}
                />
                {i < contacts.length - 1 && <Divider />}
              </View>
            ))
          )}
          <Divider />
          <Row
            icon="✏️"
            label="Edit contacts"
            value="Update or add contacts"
            onPress={() => navigation.navigate('EmergencyContactsSetup', { country })}
            actionLabel="Edit"
          />
        </View>

        {/* ── 4. Account ── */}
        <SectionHeader label="Account" />
        <View style={styles.card}>
          <Pressable style={styles.logoutRow} onPress={handleLogout}>
            <Text style={styles.logoutIcon}>⏻</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.logoutLabel}>Logout & Reset</Text>
              <Text style={styles.logoutSub}>Clears all data. You'll be taken to setup.</Text>
            </View>
            <Text style={styles.logoutArrow}>›</Text>
          </Pressable>
        </View>

        {/* App info */}
        <Text style={styles.version}>Saarthi AI  ·  v1.0  ·  YatraSaathi</Text>

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Small sub-components ─────────────────────────────────────────────────────

function SectionHeader({ label }) {
  return <Text style={styles.sectionHeader}>{label.toUpperCase()}</Text>;
}

function Divider() {
  return <View style={styles.divider} />;
}

function Row({ icon, label, value, sub, onPress, actionLabel }) {
  return (
    <Pressable style={styles.row} onPress={onPress} disabled={!onPress}>
      <Text style={styles.rowIcon}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      {actionLabel && onPress && (
        <View style={styles.actionBadge}>
          <Text style={styles.actionBadgeText}>{actionLabel}</Text>
        </View>
      )}
    </Pressable>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, paddingBottom: SPACING.xxl },

  header:   { marginBottom: SPACING.xl },
  backBtn:  { marginBottom: SPACING.sm },
  backText: { fontSize: 14, color: COLORS.brand, fontWeight: '600' },
  title:    { fontSize: 28, fontWeight: '900', color: COLORS.textPrimary },

  sectionHeader: {
    fontSize: 11, fontWeight: '800', color: COLORS.textMuted,
    letterSpacing: 1.4, textTransform: 'uppercase',
    marginBottom: SPACING.sm, marginTop: SPACING.lg,
    paddingHorizontal: SPACING.xs,
  },

  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    borderWidth: 1, borderColor: COLORS.border,
    overflow: 'hidden',
  },

  divider: { height: 1, backgroundColor: COLORS.border, marginHorizontal: SPACING.md },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    padding: SPACING.md,
  },
  rowIcon:  { fontSize: 22, width: 30 },
  rowLabel: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600', marginBottom: 2 },
  rowValue: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  rowSub:   { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },

  actionBadge: {
    backgroundColor: COLORS.brandDim, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.brand,
    paddingVertical: 5, paddingHorizontal: 12,
  },
  actionBadgeText: { fontSize: 12, fontWeight: '700', color: COLORS.brand },

  // Language chips
  langGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm,
    paddingHorizontal: SPACING.md, paddingBottom: SPACING.md,
  },
  langChip: {
    alignItems: 'center',
    backgroundColor: COLORS.bg, borderRadius: RADIUS.lg,
    borderWidth: 1.5, borderColor: COLORS.border,
    paddingVertical: 8, paddingHorizontal: 14,
  },
  langChipActive:  { borderColor: COLORS.brand, backgroundColor: COLORS.brandDim },
  langLabel:       { fontSize: 16, fontWeight: '700', color: COLORS.textSecondary },
  langLabelActive: { color: COLORS.brand },
  langName:        { fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  langNameActive:  { color: COLORS.brand },

  // Logout row
  logoutRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.dangerDim,
  },
  logoutIcon:  { fontSize: 22, color: COLORS.danger },
  logoutLabel: { fontSize: 15, fontWeight: '800', color: COLORS.danger },
  logoutSub:   { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  logoutArrow: { fontSize: 22, color: COLORS.danger, fontWeight: '700' },

  version: {
    fontSize: 11, color: COLORS.textMuted, textAlign: 'center',
    marginTop: SPACING.xl,
  },
});
