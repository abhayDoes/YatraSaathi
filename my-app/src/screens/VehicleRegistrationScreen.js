/**
 * VehicleRegistrationScreen — Step 3 of 3 onboarding.
 *
 * Adapts plate validation and hint to the country selected on Step 1.
 * India uses strict regex; all other countries require at least 3 alphanumeric chars.
 * On confirm: registers saved contacts with backend (now we have the plate),
 * marks onboarding complete, and navigates to Dashboard.
 */
import { useRef, useState } from 'react';
import {
  Animated, KeyboardAvoidingView, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { COLORS, RADIUS, SPACING } from '../theme';
import { useSession, Actions } from '../context/SessionContext';
import { COUNTRIES, ONBOARDING_DONE_KEY, VEHICLE_ID_KEY } from '../data/countries';
import { getEmergencyContacts } from '../services/sosService';
import { registerEmergencyContact } from '../services/api';
import { StepIndicator } from './CountryScreen';

// ─── India-specific validation ────────────────────────────────────────────────
const IN_REGEX = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/;
const BH_REGEX = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/;
const IN_CHIPS = ['MH', 'DL', 'KA', 'TN', 'UP', 'GJ', 'RJ', 'WB', 'TS'];

function normalise(raw) {
  return raw.replace(/\s+/g, '').toUpperCase();
}

function isValidIndia(v) {
  return IN_REGEX.test(v) || BH_REGEX.test(v);
}

function formatIndia(v) {
  const m = v.match(/^([A-Z]{2})([0-9]{1,2})([A-Z]{1,3})([0-9]{0,4})$/);
  if (m) return [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ');
  const bh = v.match(/^([0-9]{2}BH)([0-9]{0,4})([A-Z]{0,2})$/);
  if (bh) return [bh[1], bh[2], bh[3]].filter(Boolean).join(' ');
  return v;
}

const STEP_LABELS = ['Country & Language', 'Emergency Contacts', 'Vehicle Number'];

export default function VehicleRegistrationScreen({ navigation, route }) {
  const country = route.params?.country ?? COUNTRIES[0]; // default India
  const isIndia = country.code === 'IN';

  const { dispatch } = useSession();
  const [raw,     setRaw]     = useState('');
  const [display, setDisplay] = useState('');
  const [error,   setError]   = useState('');
  const [saving,  setSaving]  = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8,  duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6,  duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0,  duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const isValid = isIndia ? isValidIndia(raw) : raw.replace(/\s/g, '').length >= 3;

  const handleChange = (text) => {
    const cleaned = text.replace(/[^A-Za-z0-9 \-]/g, '').toUpperCase();
    const norm    = normalise(cleaned);
    setRaw(norm);
    setDisplay(isIndia ? formatIndia(norm) : cleaned.toUpperCase());
    if (error) setError('');
  };

  const handleConfirm = async () => {
    const vehicleId = normalise(raw);
    if (!vehicleId) {
      setError('Please enter your vehicle number.');
      shake(); return;
    }
    if (!isValid) {
      setError(isIndia
        ? 'Invalid format. Example: MH 12 AB 1234'
        : 'Enter at least 3 characters.');
      shake(); return;
    }
    setSaving(true);
    try {
      await AsyncStorage.setItem(VEHICLE_ID_KEY, vehicleId);
      dispatch({ type: Actions.SET_VEHICLE_ID, payload: { vehicleId } });

      // Register all saved emergency contacts with the backend now that we have the plate
      const contacts = await getEmergencyContacts();
      await Promise.allSettled(
        contacts.map(c => registerEmergencyContact(vehicleId, c.phone, c.name))
      );

      await AsyncStorage.setItem(ONBOARDING_DONE_KEY, 'true');
      navigation.replace('Dashboard');
    } catch {
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          {/* Step indicator — all 3 steps active on final step */}
          <StepIndicator current={2} labels={STEP_LABELS} />

          {/* Country badge */}
          <View style={styles.countryBadge}>
            <Text style={styles.countryFlag}>{country.flag}</Text>
            <Text style={styles.countryName}>{country.name}</Text>
            <Pressable onPress={() => navigation.goBack()} style={styles.changeBadge}>
              <Text style={styles.changeText}>Change</Text>
            </Pressable>
          </View>

          {/* Plate card — styled like a real licence plate */}
          <View style={styles.plateCard}>
            <View style={styles.plateStrip}>
              <Text style={styles.plateStripText}>{country.flag}  {country.name.toUpperCase()}</Text>
            </View>
            <Animated.View style={[styles.plateInputWrap, error && styles.plateInputError, { transform: [{ translateX: shakeAnim }] }]}>
              <TextInput
                style={styles.plateInput}
                value={display}
                onChangeText={handleChange}
                placeholder={country.plateHint}
                placeholderTextColor="rgba(10,10,20,0.35)"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={18}
                returnKeyType="done"
                onSubmitEditing={handleConfirm}
              />
            </Animated.View>
            {isValid && (
              <View style={styles.validBadge}>
                <Text style={styles.validText}>✓ Valid</Text>
              </View>
            )}
          </View>

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          {/* India state chips */}
          {isIndia && (
            <>
              <Text style={styles.chipsLabel}>Quick fill — tap your state:</Text>
              <View style={styles.chipsRow}>
                {IN_CHIPS.map(code => (
                  <Pressable
                    key={code}
                    style={[styles.chip, raw.startsWith(code) && styles.chipActive]}
                    onPress={() => { setRaw(code); setDisplay(formatIndia(code)); setError(''); }}
                  >
                    <Text style={[styles.chipText, raw.startsWith(code) && styles.chipTextActive]}>{code}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <Text style={styles.formatHint}>
            Format example: <Text style={styles.formatExample}>{country.plateHint}</Text>
          </Text>

          <Pressable
            style={[styles.confirmBtn, (!isValid || saving) && styles.confirmBtnDisabled]}
            onPress={handleConfirm}
            disabled={!isValid || saving}
          >
            <Text style={styles.confirmBtnText}>{saving ? 'Saving…' : 'Continue →'}</Text>
          </Pressable>

          <Text style={styles.privacy}>
            🔒  Stored locally. Used only to identify your vehicle on the safety network.
          </Text>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flexGrow: 1, padding: SPACING.lg, paddingBottom: SPACING.xxl, alignItems: 'center' },

  // Country badge
  countryBadge: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.brand,
    paddingVertical: 8, paddingHorizontal: SPACING.md,
    marginBottom: SPACING.xl,
  },
  countryFlag: { fontSize: 20 },
  countryName: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.brand },
  changeBadge: {
    backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.full,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: COLORS.border,
  },
  changeText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },

  // Plate card
  plateCard: {
    alignSelf: 'stretch',
    backgroundColor: '#F5F0D8', // classic plate yellow-white
    borderRadius: RADIUS.xl,
    borderWidth: 3, borderColor: '#C8B84A',
    overflow: 'hidden',
    marginBottom: SPACING.sm,
    shadowColor: '#C8B84A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 12, elevation: 8,
  },
  plateStrip: {
    backgroundColor: '#1a1a6e',
    paddingVertical: 6, paddingHorizontal: SPACING.md,
    alignItems: 'center',
  },
  plateStripText: { fontSize: 11, fontWeight: '800', color: '#ffffff', letterSpacing: 2 },
  plateInputWrap: { padding: SPACING.md },
  plateInputError: { backgroundColor: 'rgba(239,68,68,0.08)' },
  plateInput: {
    fontSize: 32, fontWeight: '900', color: '#0a0a14',
    letterSpacing: 4, textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  validBadge: {
    alignSelf: 'center',
    backgroundColor: '#22C55E',
    borderRadius: RADIUS.full,
    paddingHorizontal: 14, paddingVertical: 4,
    marginBottom: SPACING.md,
  },
  validText: { fontSize: 12, fontWeight: '800', color: '#fff' },

  errorText: { fontSize: 13, color: COLORS.danger, marginBottom: SPACING.sm },

  // Chips (India only)
  chipsLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.textMuted,
    letterSpacing: 0.8, alignSelf: 'flex-start', marginBottom: SPACING.sm,
  },
  chipsRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm,
    alignSelf: 'stretch', marginBottom: SPACING.lg,
  },
  chip: {
    paddingVertical: 8, paddingHorizontal: 16,
    borderRadius: RADIUS.full, backgroundColor: COLORS.surface,
    borderWidth: 1, borderColor: COLORS.border,
  },
  chipActive:     { backgroundColor: COLORS.brandDim, borderColor: COLORS.brand },
  chipText:       { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brand },

  formatHint:    { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', marginBottom: SPACING.xl },
  formatExample: { color: COLORS.textSecondary, fontWeight: '600' },

  confirmBtn: {
    alignSelf: 'stretch', backgroundColor: COLORS.brand, borderRadius: RADIUS.full,
    paddingVertical: 18, alignItems: 'center',
    shadowColor: COLORS.brand, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45, shadowRadius: 20, elevation: 10, marginBottom: SPACING.lg,
  },
  confirmBtnDisabled: { backgroundColor: COLORS.surfaceElevated, shadowOpacity: 0 },
  confirmBtnText: { fontSize: 17, fontWeight: '800', color: COLORS.white },

  privacy: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center', lineHeight: 17 },
});
