/**
 * AccidentReportScreen
 *
 * Lets a driver log an accident with details of the other vehicle involved.
 * Form sections:
 *   1. Location (auto-detected)
 *   2. Other vehicle — plate, type, color, make/model
 *   3. Incident — description, fault, injuries, severity
 *
 * On submit: POST /accident/report → shows a shareable summary.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Pressable, ScrollView,
  Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';

import { COLORS, RADIUS, SPACING } from '../theme';
import { useSession } from '../context/SessionContext';
import { submitAccidentReport, lookupVehicle } from '../services/api';

// ─── Option sets ─────────────────────────────────────────────────────────────
const VEHICLE_TYPES = [
  { value: 'car',   label: '🚗 Car' },
  { value: 'truck', label: '🚛 Truck' },
  { value: 'bus',   label: '🚌 Bus' },
  { value: 'auto',  label: '🛺 Auto' },
  { value: 'bike',  label: '🏍 Bike' },
  { value: 'other', label: '🚙 Other' },
];

const COLORS_LIST = [
  { value: 'white',  label: '⬜ White' },
  { value: 'black',  label: '⬛ Black' },
  { value: 'silver', label: '🩶 Silver' },
  { value: 'red',    label: '🟥 Red' },
  { value: 'blue',   label: '🟦 Blue' },
  { value: 'yellow', label: '🟨 Yellow' },
  { value: 'green',  label: '🟩 Green' },
  { value: 'grey',   label: '🩷 Grey' },
];

const FAULT_OPTIONS = [
  { value: 'them',    label: 'Their Fault' },
  { value: 'me',      label: 'My Fault' },
  { value: 'both',    label: 'Both' },
  { value: 'unclear', label: 'Unclear' },
];

const SEVERITY_OPTIONS = [
  { value: 'minor',    label: '🟡 Minor' },
  { value: 'moderate', label: '🟠 Moderate' },
  { value: 'severe',   label: '🔴 Severe' },
];

const PLATE_REGEX = /^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/;
function normalisePlate(raw) {
  return raw.toUpperCase().replace(/[\s\-]/g, '');
}

export default function AccidentReportScreen({ navigation, route }) {
  const { session } = useSession();
  const myVehicleId = session.vehicleId ?? route.params?.vehicleId ?? 'UNKNOWN';

  // ── Location ───────────────────────────────────────────────────────────────
  const [pos,     setPos]     = useState(null);
  const [locText, setLocText] = useState('Detecting location…');

  // ── Other vehicle fields ───────────────────────────────────────────────────
  const [plate,     setPlate]     = useState('');
  const [plateInfo, setPlateInfo] = useState(null);  // Parivahan lookup result
  const [looking,   setLooking]   = useState(false);
  const [vType,     setVType]     = useState('');
  const [vColor,    setVColor]    = useState('');
  const [makeModel, setMakeModel] = useState('');

  // ── Incident fields ────────────────────────────────────────────────────────
  const [description, setDescription] = useState('');
  const [fault,       setFault]       = useState('');
  const [injuries,    setInjuries]    = useState(false);
  const [severity,    setSeverity]    = useState('minor');

  // ── Submission state ───────────────────────────────────────────────────────
  const [submitting, setSubmitting] = useState(false);
  const [submitted,  setSubmitted]  = useState(false);
  const [reportId,   setReportId]   = useState('');
  const [error,      setError]      = useState('');

  const successAnim = useRef(new Animated.Value(0)).current;

  // ── GPS ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => {
        if (status !== 'granted') { setLocText('Location unavailable'); return; }
        return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      })
      .then(loc => {
        if (!loc) return;
        setPos({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        setLocText(`${loc.coords.latitude.toFixed(5)}, ${loc.coords.longitude.toFixed(5)}`);
      })
      .catch(() => setLocText('Location unavailable'));
  }, []);

  // ── Parivahan plate lookup ─────────────────────────────────────────────────
  const handleLookupPlate = async () => {
    const norm = normalisePlate(plate);
    if (!PLATE_REGEX.test(norm)) return;
    setLooking(true);
    setPlateInfo(null);
    try {
      const data = await lookupVehicle(norm);
      setPlateInfo(data);
      if (data.vehicle_type && !vType) {
        const mapped = data.vehicle_type.toLowerCase();
        const match = VEHICLE_TYPES.find(t => mapped.includes(t.value));
        if (match) setVType(match.value);
      }
    } catch {
      // silent — plate lookup is optional enhancement
    } finally {
      setLooking(false);
    }
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!plate.trim() && !description.trim()) {
      setError('Enter at least the other vehicle plate or a description.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const result = await submitAccidentReport({
        my_vehicle_id: myVehicleId,
        lat: pos?.lat ?? null,
        lng: pos?.lng ?? null,
        other_vehicle: {
          plate:      normalisePlate(plate) || null,
          type:       vType   || null,
          color:      vColor  || null,
          make_model: makeModel.trim() || null,
        },
        description: description.trim() || null,
        fault:       fault    || 'unclear',
        injuries,
        severity,
      });
      setReportId(result.id);
      setSubmitted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(successAnim, { toValue: 1, useNativeDriver: true, tension: 60, friction: 8 }).start();
    } catch {
      setError('Could not submit report. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Share summary ──────────────────────────────────────────────────────────
  const handleShare = () => {
    const lines = [
      '🚨 ACCIDENT REPORT — Saarthi AI',
      `Date/Time : ${new Date().toLocaleString()}`,
      `My Vehicle : ${myVehicleId}`,
      `Location  : ${locText}`,
      '─────────────────────────',
      'OTHER VEHICLE',
      plate    ? `Plate     : ${normalisePlate(plate)}` : null,
      vType    ? `Type      : ${VEHICLE_TYPES.find(t => t.value === vType)?.label ?? vType}` : null,
      vColor   ? `Color     : ${vColor}` : null,
      makeModel? `Make/Model: ${makeModel}` : null,
      '─────────────────────────',
      'INCIDENT',
      description ? `Details   : ${description}` : null,
      fault       ? `Fault     : ${FAULT_OPTIONS.find(f => f.value === fault)?.label ?? fault}` : null,
      `Injuries  : ${injuries ? 'Yes' : 'No'}`,
      `Severity  : ${severity}`,
      '─────────────────────────',
      `Report ID : ${reportId}`,
    ].filter(Boolean).join('\n');

    Share.share({ message: lines, title: 'Accident Report' }).catch(() => {});
  };

  // ── Chips helper ──────────────────────────────────────────────────────────
  const Chips = ({ options, value, onSelect }) => (
    <View style={styles.chips}>
      {options.map(o => (
        <Pressable
          key={o.value}
          style={[styles.chip, value === o.value && styles.chipActive]}
          onPress={() => onSelect(value === o.value ? '' : o.value)}
        >
          <Text style={[styles.chipText, value === o.value && styles.chipTextActive]}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  // ── Success screen ─────────────────────────────────────────────────────────
  if (submitted) {
    return (
      <SafeAreaView style={styles.safe}>
        <Animated.View style={[styles.successWrap, { opacity: successAnim, transform: [{ scale: successAnim }] }]}>
          <Text style={styles.successIcon}>✅</Text>
          <Text style={styles.successTitle}>Report Submitted</Text>
          <Text style={styles.successId}>ID: {reportId}</Text>
          <Text style={styles.successNote}>
            Your accident report has been logged with timestamp and location.
            Share it with police or your insurer.
          </Text>

          <Pressable style={styles.shareBtn} onPress={handleShare}>
            <Text style={styles.shareBtnText}>📤  Share Report</Text>
          </Pressable>

          <Pressable style={styles.doneBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.doneBtnText}>Done</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    );
  }

  // ── Form ───────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Back</Text>
          </Pressable>
          <Text style={styles.title}>Accident Report</Text>
          <Text style={styles.subtitle}>Record what happened and the other vehicle's details</Text>
        </View>

        {/* ── Section 1: Location ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📍 Location</Text>
          <View style={styles.locRow}>
            <Text style={styles.locIcon}>{pos ? '✅' : '⏳'}</Text>
            <Text style={styles.locText}>{locText}</Text>
          </View>
          <View style={styles.metaRow}>
            <View style={styles.metaBadge}>
              <Text style={styles.metaBadgeText}>🚛 {myVehicleId}</Text>
            </View>
            <View style={styles.metaBadge}>
              <Text style={styles.metaBadgeText}>🕐 {new Date().toLocaleTimeString()}</Text>
            </View>
          </View>
        </View>

        {/* ── Section 2: Other Vehicle ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🚗 Other Vehicle Details</Text>

          {/* Plate */}
          <Text style={styles.fieldLabel}>Registration Number</Text>
          <View style={styles.plateRow}>
            <TextInput
              style={styles.plateInput}
              placeholder="e.g. MH01AB1234"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={11}
              value={plate}
              onChangeText={t => { setPlate(t); setPlateInfo(null); }}
              onBlur={handleLookupPlate}
            />
            <Pressable
              style={[styles.lookupBtn, looking && { opacity: 0.6 }]}
              onPress={handleLookupPlate}
              disabled={looking}
            >
              {looking
                ? <ActivityIndicator color={COLORS.white} size="small" />
                : <Text style={styles.lookupBtnText}>Look Up</Text>}
            </Pressable>
          </View>

          {plateInfo && (
            <View style={styles.plateInfoCard}>
              <Text style={styles.plateInfoTitle}>
                {plateInfo.owner_name ?? 'Owner info found'}
                {plateInfo.is_mock ? '  ⚠ Demo data' : ''}
              </Text>
              <Text style={styles.plateInfoSub}>
                {[plateInfo.vehicle_type, plateInfo.state, plateInfo.fuel_type].filter(Boolean).join('  ·  ')}
              </Text>
            </View>
          )}

          {/* Vehicle Type */}
          <Text style={styles.fieldLabel}>Vehicle Type</Text>
          <Chips options={VEHICLE_TYPES} value={vType} onSelect={setVType} />

          {/* Color */}
          <Text style={styles.fieldLabel}>Color</Text>
          <Chips options={COLORS_LIST} value={vColor} onSelect={setVColor} />

          {/* Make / Model */}
          <Text style={styles.fieldLabel}>Make / Model (optional)</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Tata Ace, Maruti Swift"
            placeholderTextColor={COLORS.textMuted}
            value={makeModel}
            onChangeText={setMakeModel}
          />
        </View>

        {/* ── Section 3: Incident ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📋 Incident Details</Text>

          {/* Description */}
          <Text style={styles.fieldLabel}>What happened?</Text>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            placeholder="Briefly describe the accident…"
            placeholderTextColor={COLORS.textMuted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={description}
            onChangeText={setDescription}
          />

          {/* Fault */}
          <Text style={styles.fieldLabel}>Fault</Text>
          <Chips options={FAULT_OPTIONS} value={fault} onSelect={setFault} />

          {/* Severity */}
          <Text style={styles.fieldLabel}>Damage Severity</Text>
          <Chips options={SEVERITY_OPTIONS} value={severity} onSelect={setSeverity} />

          {/* Injuries */}
          <Pressable
            style={[styles.toggleRow, injuries && styles.toggleRowActive]}
            onPress={() => setInjuries(v => !v)}
          >
            <Text style={styles.toggleIcon}>{injuries ? '🔴' : '🟢'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Injuries Reported</Text>
              <Text style={styles.toggleSub}>{injuries ? 'Yes — people are injured' : 'No injuries'}</Text>
            </View>
            <View style={[styles.toggleSwitch, injuries && styles.toggleSwitchOn]}>
              <View style={[styles.toggleKnob, injuries && styles.toggleKnobOn]} />
            </View>
          </Pressable>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* Submit */}
        <Pressable
          style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting
            ? <ActivityIndicator color={COLORS.white} />
            : <Text style={styles.submitBtnText}>Submit Report</Text>}
        </Pressable>

        <Text style={styles.footNote}>
          Report is timestamped and can be shared with police or your insurer.
        </Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, paddingBottom: SPACING.xxl },

  // Header
  header:   { marginBottom: SPACING.xl },
  backBtn:  { marginBottom: SPACING.md },
  backBtnText: { fontSize: 14, color: COLORS.brand, fontWeight: '600' },
  title:    { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.xs },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20 },

  // Sections
  section: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 13, fontWeight: '800', color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },

  // Location
  locRow:   { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  locIcon:  { fontSize: 16 },
  locText:  { fontSize: 13, color: COLORS.textSecondary, flex: 1 },
  metaRow:  { flexDirection: 'row', gap: SPACING.sm, flexWrap: 'wrap' },
  metaBadge:{
    backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 4, paddingHorizontal: 10,
  },
  metaBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },

  // Fields
  fieldLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.textMuted,
    textTransform: 'uppercase', letterSpacing: 1, marginBottom: SPACING.sm, marginTop: SPACING.md,
  },

  // Plate input + lookup
  plateRow:    { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' },
  plateInput: {
    flex: 1, backgroundColor: COLORS.bg, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 12, paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary, fontSize: 18, fontWeight: '700', letterSpacing: 2,
  },
  lookupBtn: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.md,
    paddingVertical: 12, paddingHorizontal: SPACING.md,
  },
  lookupBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.white },

  plateInfoCard: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.brandDim, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.brand,
    padding: SPACING.sm,
  },
  plateInfoTitle: { fontSize: 13, fontWeight: '700', color: COLORS.brand },
  plateInfoSub:   { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },

  // Chips
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    backgroundColor: COLORS.bg, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 8, paddingHorizontal: 12,
  },
  chipActive:     { backgroundColor: COLORS.brandDim, borderColor: COLORS.brand },
  chipText:       { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brand, fontWeight: '700' },

  // Text inputs
  textInput: {
    backgroundColor: COLORS.bg, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 12, paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary, fontSize: 14,
  },
  textArea: { minHeight: 90, textAlignVertical: 'top' },

  // Injuries toggle
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    marginTop: SPACING.md,
    backgroundColor: COLORS.bg, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md,
  },
  toggleRowActive: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerDim },
  toggleIcon:  { fontSize: 22 },
  toggleLabel: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  toggleSub:   { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  toggleSwitch: {
    width: 44, height: 24, borderRadius: 12,
    backgroundColor: COLORS.border, justifyContent: 'center', padding: 2,
  },
  toggleSwitchOn: { backgroundColor: COLORS.danger },
  toggleKnob:    { width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.white },
  toggleKnobOn:  { alignSelf: 'flex-end' },

  errorText: { color: COLORS.danger, fontSize: 13, marginBottom: SPACING.md },

  // Submit
  submitBtn: {
    backgroundColor: COLORS.danger, borderRadius: RADIUS.full,
    paddingVertical: 16, alignItems: 'center',
    shadowColor: COLORS.danger, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4, shadowRadius: 14, elevation: 8,
    marginBottom: SPACING.md,
  },
  submitBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.white },
  footNote: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center', lineHeight: 17 },

  // Success screen
  successWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl,
  },
  successIcon:  { fontSize: 64, marginBottom: SPACING.lg },
  successTitle: { fontSize: 26, fontWeight: '800', color: COLORS.safe, marginBottom: SPACING.sm },
  successId:    { fontSize: 12, color: COLORS.textMuted, fontFamily: 'monospace', marginBottom: SPACING.xl },
  successNote:  { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: SPACING.xl },
  shareBtn: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.full,
    paddingVertical: 14, paddingHorizontal: 36, marginBottom: SPACING.sm,
  },
  shareBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
  doneBtn: {
    borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 14, paddingHorizontal: 36,
  },
  doneBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
});
