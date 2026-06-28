/**
 * EmergencyContactsSetupScreen — Step 3 of 3 onboarding.
 *
 * Collects up to 3 emergency contacts:
 *   Contact 1 — Required
 *   Contact 2 — Required
 *   Contact 3 — Optional
 *
 * Saves to AsyncStorage and registers all contacts with the backend
 * so bystanders can reach them via the plate lookup.
 */
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, RADIUS, SPACING } from '../theme';
import { saveEmergencyContacts } from '../services/sosService';
import { StepIndicator } from './CountryScreen';

const STEP_LABELS = ['Country & Language', 'Emergency Contacts', 'Vehicle Number'];

const EMPTY = { name: '', phone: '' };

const CONTACT_META = [
  { label: 'Emergency Contact 1', required: true,  icon: '👨‍👩‍👧', hint: 'Spouse, parent, or close family' },
  { label: 'Emergency Contact 2', required: true,  icon: '👫',    hint: 'Friend, colleague, or second family member' },
  { label: 'Emergency Contact 3', required: false, icon: '🤝',    hint: 'Optional — fleet manager, employer, etc.' },
];

export default function EmergencyContactsSetupScreen({ navigation, route }) {
  const country = route.params?.country;
  const lang    = route.params?.lang ?? 'hi';

  const [contacts, setContacts] = useState([{ ...EMPTY }, { ...EMPTY }, { ...EMPTY }]);
  const [saving,   setSaving]   = useState(false);
  const [errors,   setErrors]   = useState(['', '', '']);

  // Shake animations per card
  const shakes = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  const shake = (i) => {
    Animated.sequence([
      Animated.timing(shakes[i], { toValue: 8,  duration: 60, useNativeDriver: true }),
      Animated.timing(shakes[i], { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakes[i], { toValue: 5,  duration: 60, useNativeDriver: true }),
      Animated.timing(shakes[i], { toValue: 0,  duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const update = (i, field, value) => {
    const next = contacts.map((c, idx) => idx === i ? { ...c, [field]: value } : c);
    setContacts(next);
    if (errors[i]) setErrors(errors.map((e, idx) => idx === i ? '' : e));
  };

  const canContinue = () =>
    contacts[0].name.trim() && contacts[0].phone.trim() &&
    contacts[1].name.trim() && contacts[1].phone.trim();

  const handleSave = async () => {
    // Validate required contacts
    const newErrors = ['', '', ''];
    let hasError = false;
    [0, 1].forEach(i => {
      if (!contacts[i].name.trim() || !contacts[i].phone.trim()) {
        newErrors[i] = 'Name and phone number are required.';
        shake(i);
        hasError = true;
      }
    });
    if (hasError) { setErrors(newErrors); return; }

    setSaving(true);
    try {
      const filled = contacts.filter(c => c.name.trim() && c.phone.trim());
      await saveEmergencyContacts(filled);
      // Vehicle registration happens on the next screen — contacts will be
      // registered with the backend there once we have the plate number.
      navigation.navigate('VehicleRegistration', { country, lang });
    } catch {
      setErrors(['Could not save. Please try again.', '', '']);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* Step indicator */}
          <StepIndicator current={1} labels={STEP_LABELS} />

          {/* Header */}
          <Text style={styles.heading}>Emergency Contacts</Text>
          <Text style={styles.subtext}>
            These contacts will be called automatically if a crash or high fatigue is detected.
            A bystander can also reach them by entering your plate number.
          </Text>

          {/* Country + plate summary */}
          {country && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryText}>{country.flag} {country.name}</Text>
              <View style={styles.summaryDot} />
              <Text style={styles.summaryText}>🆘 {country.emergency}</Text>
            </View>
          )}

          {/* Contact cards */}
          {CONTACT_META.map((meta, i) => (
            <Animated.View
              key={i}
              style={[
                styles.contactCard,
                !meta.required && styles.contactCardOptional,
                errors[i] && styles.contactCardError,
                { transform: [{ translateX: shakes[i] }] },
              ]}
            >
              {/* Card header */}
              <View style={styles.cardHeader}>
                <Text style={styles.cardIcon}>{meta.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardLabel}>{meta.label}</Text>
                  <Text style={styles.cardHint}>{meta.hint}</Text>
                </View>
                <View style={[styles.badge, meta.required ? styles.badgeRequired : styles.badgeOptional]}>
                  <Text style={styles.badgeText}>{meta.required ? 'Required' : 'Optional'}</Text>
                </View>
              </View>

              {/* Name input */}
              <View style={styles.fieldRow}>
                <Text style={styles.fieldIcon}>👤</Text>
                <TextInput
                  style={styles.fieldInput}
                  placeholder="Full name"
                  placeholderTextColor={COLORS.textMuted}
                  value={contacts[i].name}
                  onChangeText={v => update(i, 'name', v)}
                  returnKeyType="next"
                />
              </View>

              {/* Phone input */}
              <View style={[styles.fieldRow, { marginBottom: 0 }]}>
                <Text style={styles.fieldIcon}>📞</Text>
                <TextInput
                  style={styles.fieldInput}
                  placeholder="Phone number"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="phone-pad"
                  value={contacts[i].phone}
                  onChangeText={v => update(i, 'phone', v)}
                  returnKeyType="done"
                />
              </View>

              {errors[i] ? <Text style={styles.errorText}>{errors[i]}</Text> : null}
            </Animated.View>
          ))}

          {/* Save button */}
          <Pressable
            style={[styles.saveBtn, (!canContinue() || saving) && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={!canContinue() || saving}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving…' : 'Next — Vehicle Number →'}
            </Text>
          </Pressable>

          <Text style={styles.privacy}>
            🔒  Contacts are stored securely and only used in genuine emergencies.
          </Text>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flexGrow: 1, padding: SPACING.lg, paddingBottom: SPACING.xxl },

  heading: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.sm },
  subtext: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20, marginBottom: SPACING.lg },

  summaryRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 8, paddingHorizontal: SPACING.md,
    marginBottom: SPACING.xl,
    alignSelf: 'flex-start',
  },
  summaryText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  summaryDot:  { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.border },

  // Contact card
  contactCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    borderWidth: 1.5, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.md,
  },
  contactCardOptional: { borderColor: COLORS.border, borderStyle: 'dashed' },
  contactCardError:    { borderColor: COLORS.danger },

  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
  cardIcon:   { fontSize: 26 },
  cardLabel:  { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  cardHint:   { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },

  badge: { borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  badgeRequired: { backgroundColor: 'rgba(239,68,68,0.15)' },
  badgeOptional: { backgroundColor: COLORS.surfaceElevated },
  badgeText:     { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },

  fieldRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.bg, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: SPACING.md, paddingVertical: 12,
    marginBottom: SPACING.sm,
  },
  fieldIcon:  { fontSize: 18, width: 24 },
  fieldInput: { flex: 1, fontSize: 15, color: COLORS.textPrimary },

  errorText: { fontSize: 12, color: COLORS.danger, marginTop: SPACING.sm },

  saveBtn: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.full,
    paddingVertical: 18, alignItems: 'center',
    shadowColor: COLORS.brand, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
    marginTop: SPACING.md, marginBottom: SPACING.lg,
  },
  saveBtnDisabled: { backgroundColor: COLORS.surfaceElevated, shadowOpacity: 0 },
  saveBtnText:     { fontSize: 17, fontWeight: '800', color: COLORS.white },

  privacy: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center', lineHeight: 17 },
});
