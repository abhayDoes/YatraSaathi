/**
 * BystanderScreen — proxy SOS for third parties.
 *
 * A witness (pedestrian, other driver, bystander) can:
 *  1. Enter the vehicle registration plate they observed
 *  2. Look up the vehicle via Parivahan proxy
 *  3. Trigger a proxy SOS alert on that vehicle's behalf
 *
 * This covers the "Bystander input → vehicle number → Parivahan lookup → proxy SOS"
 * flow from the architecture diagram.
 */
import React, { useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';

import { COLORS, RADIUS, SPACING } from '../theme';
import { lookupVehicle, triggerBystanderSOS } from '../services/api';
import {
  callContact, sendSOSSms,
  callEmergencyServices, callAmbulance,
  openNearestHospital, openNearestPolice,
  openNearestAmbulance, openNearestTowing,
} from '../services/sosService';

const PLATE_REGEX = /^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/;

function normalisePlate(raw) {
  return raw.toUpperCase().replace(/[\s\-]/g, '');
}

export default function BystanderScreen({ navigation, route }) {
  const initialPlate = normalisePlate(route.params?.initialPlate ?? '');

  const [plate,         setPlate]         = useState(initialPlate);
  const [loading,       setLoading]       = useState(false);
  const [vehicle,       setVehicle]       = useState(null);   // Parivahan result
  const [sosState,      setSosState]      = useState('idle'); // idle | sending | sent | failed
  const [victimContact, setVictimContact] = useState(null);   // emergency contact returned by backend
  const [error,         setError]         = useState('');
  const [pos,           setPos]           = useState(null);

  // If launched with a pre-filled plate (from the driver's own SessionScreen),
  // auto-trigger the lookup so the passerby skips the typing step.
  React.useEffect(() => {
    if (initialPlate && PLATE_REGEX.test(initialPlate)) {
      handleLookup();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Grab bystander's GPS position once
  React.useEffect(() => {
    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => {
        if (status === 'granted') return Location.getCurrentPositionAsync({});
      })
      .then(loc => {
        if (loc) setPos({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      })
      .catch(() => {});
  }, []);

  const handleLookup = async () => {
    const normalised = normalisePlate(plate);
    if (!PLATE_REGEX.test(normalised)) {
      setError('Enter a valid Indian plate (e.g. MH01AB1234)');
      return;
    }
    setError('');
    setLoading(true);
    setVehicle(null);
    setSosState('idle');
    try {
      const data = await lookupVehicle(normalised);
      setVehicle(data);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Lookup failed — check network');
    } finally {
      setLoading(false);
    }
  };

  const handleBystanderSOS = async () => {
    if (!vehicle) return;
    setSosState('sending');
    try {
      const result = await triggerBystanderSOS({
        plate:      vehicle.plate,
        owner_name: vehicle.owner_name,
        lat:        pos?.lat ?? 0,
        lng:        pos?.lng ?? 0,
      });
      if (result.contact) setVictimContact(result.contact);
      setSosState('sent');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      setSosState('failed');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Bystander Alert</Text>
          <Text style={styles.subtitle}>
            Witnessed a dangerous or crashed vehicle?{'\n'}
            Enter its plate number to report it.
          </Text>
        </View>

        {/* Plate input */}
        <View style={styles.card}>
          <Text style={styles.label}>Vehicle Registration Number</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. MH01AB1234"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={11}
            value={plate}
            onChangeText={t => { setPlate(t); setError(''); setVehicle(null); setSosState('idle'); setVictimContact(null); }}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <Pressable
            style={[styles.lookupBtn, loading && { opacity: 0.6 }]}
            onPress={handleLookup}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={COLORS.white} />
              : <Text style={styles.lookupBtnText}>Look Up Vehicle</Text>}
          </Pressable>
        </View>

        {/* Parivahan result */}
        {vehicle && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Vehicle Details</Text>

            <Row label="Plate"        value={vehicle.plate} />
            <Row label="Owner"        value={vehicle.owner_name ?? '—'} />
            <Row label="Type"         value={vehicle.vehicle_type ?? '—'} />
            <Row label="State"        value={vehicle.state ?? '—'} />
            <Row label="Fuel"         value={vehicle.fuel_type ?? '—'} />

            {vehicle.is_mock && (
              <Text style={styles.mockNote}>
                ⚠ Demo data — real data requires Parivahan VAHAN API access
              </Text>
            )}
          </View>
        )}

        {/* Bystander SOS trigger */}
        {vehicle && sosState !== 'sent' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Report This Vehicle</Text>
            <Text style={styles.reportNote}>
              This will log a bystander SOS alert for {vehicle.plate} and
              notify the system. In case of an active emergency, call 112 directly.
            </Text>

            <Pressable
              style={[styles.sosBtn, sosState === 'sending' && { opacity: 0.6 }]}
              onPress={handleBystanderSOS}
              disabled={sosState === 'sending'}
            >
              {sosState === 'sending'
                ? <ActivityIndicator color={COLORS.white} />
                : <Text style={styles.sosBtnText}>🚨 Send Bystander Alert</Text>}
            </Pressable>
            {sosState === 'failed' && (
              <Text style={styles.errorText}>Alert failed — check connection.</Text>
            )}
          </View>
        )}

        {sosState === 'sent' && (
          <View style={[styles.card, styles.sentCard]}>
            <Text style={styles.sentTitle}>✓ Alert Sent</Text>
            <Text style={styles.sentBody}>
              Bystander SOS logged for {vehicle?.plate}.{'\n'}
              If this is an immediate emergency, also call 112.
            </Text>

            {victimContact ? (
              <View style={styles.contactBox}>
                <Text style={styles.contactLabel}>VICTIM'S EMERGENCY CONTACT</Text>
                <Text style={styles.contactName}>
                  {victimContact.name ? `${victimContact.name}` : 'Saved contact'}
                </Text>
                <Text style={styles.contactPhone}>{victimContact.phone}</Text>

                <Pressable
                  style={[styles.contactBtn, styles.contactBtnCall]}
                  onPress={() => callContact(victimContact.phone)}
                >
                  <Text style={styles.contactBtnText}>📞 Call Their Contact</Text>
                </Pressable>

                <Pressable
                  style={styles.contactBtn}
                  onPress={() => sendSOSSms(
                    victimContact.phone,
                    vehicle?.plate ?? 'UNKNOWN',
                    pos?.lat,
                    pos?.lng,
                  )}
                >
                  <Text style={styles.contactBtnText}>💬 Send SMS Alert</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={styles.noContactNote}>
                The vehicle owner hasn't registered an emergency contact on YatraSaathi yet.
              </Text>
            )}
          </View>
        )}

        {/* Quick actions always available */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>

          <Pressable style={[styles.actionBtn, styles.actionDanger]} onPress={callEmergencyServices}>
            <Text style={styles.actionIcon}>🆘</Text>
            <Text style={styles.actionText}>Call 112 — Emergency Services</Text>
          </Pressable>

          <Pressable style={[styles.actionBtn, styles.actionDanger]} onPress={callAmbulance}>
            <Text style={styles.actionIcon}>🚑</Text>
            <Text style={styles.actionText}>Call 108 — Ambulance</Text>
          </Pressable>

          <Pressable style={styles.actionBtn} onPress={() => openNearestHospital(pos?.lat, pos?.lng)}>
            <Text style={styles.actionIcon}>🏥</Text>
            <Text style={styles.actionText}>Find Nearest Hospital</Text>
          </Pressable>

          <Pressable style={styles.actionBtn} onPress={() => openNearestAmbulance(pos?.lat, pos?.lng)}>
            <Text style={styles.actionIcon}>🚨</Text>
            <Text style={styles.actionText}>Find Nearest Ambulance Service</Text>
          </Pressable>

          <Pressable style={styles.actionBtn} onPress={() => openNearestPolice(pos?.lat, pos?.lng)}>
            <Text style={styles.actionIcon}>🚔</Text>
            <Text style={styles.actionText}>Find Nearest Police Station</Text>
          </Pressable>

          <Pressable style={styles.actionBtn} onPress={() => openNearestTowing(pos?.lat, pos?.lng)}>
            <Text style={styles.actionIcon}>🚛</Text>
            <Text style={styles.actionText}>Find Towing Service</Text>
          </Pressable>
        </View>

        <Pressable style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Back</Text>
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, paddingBottom: SPACING.xxl },

  header: { marginBottom: SPACING.xl },
  title:    { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.sm },
  subtitle: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 22 },

  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.lg, marginBottom: SPACING.md,
  },
  label: {
    fontSize: 11, fontWeight: '700', color: COLORS.textMuted,
    textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: SPACING.sm,
  },
  input: {
    backgroundColor: COLORS.bg, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, paddingVertical: 12, paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary, fontSize: 18, fontWeight: '700',
    letterSpacing: 2, marginBottom: SPACING.sm,
  },
  errorText: { color: COLORS.danger, fontSize: 12, marginBottom: SPACING.sm },

  lookupBtn: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.full,
    paddingVertical: 14, alignItems: 'center',
  },
  lookupBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.white },

  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: COLORS.textMuted,
    textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: SPACING.md,
  },

  row: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingVertical: SPACING.sm,
  },
  rowLabel: { fontSize: 13, color: COLORS.textMuted },
  rowValue: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600', flexShrink: 1, textAlign: 'right' },

  mockNote: { fontSize: 11, color: COLORS.warning, marginTop: SPACING.sm, fontStyle: 'italic' },

  reportNote: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20, marginBottom: SPACING.md },
  sosBtn: {
    backgroundColor: COLORS.danger, borderRadius: RADIUS.full,
    paddingVertical: 14, alignItems: 'center',
  },
  sosBtnText: { fontSize: 15, fontWeight: '800', color: COLORS.white },

  sentCard: { borderColor: COLORS.safe, backgroundColor: COLORS.safeDim },
  sentTitle: { fontSize: 18, fontWeight: '800', color: COLORS.safe, marginBottom: SPACING.xs },
  sentBody:  { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20, marginBottom: SPACING.sm },

  contactBox: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md,
  },
  contactLabel: {
    fontSize: 10, fontWeight: '800', color: COLORS.textMuted,
    letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: SPACING.xs,
  },
  contactName:  { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  contactPhone: { fontSize: 13, color: COLORS.textSecondary, marginBottom: SPACING.md },
  contactBtn: {
    backgroundColor: COLORS.bg, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 12, alignItems: 'center', marginBottom: SPACING.sm,
  },
  contactBtnCall: { borderColor: COLORS.brand, backgroundColor: COLORS.brandDim },
  contactBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  noContactNote: {
    fontSize: 12, color: COLORS.textMuted, fontStyle: 'italic',
    marginTop: SPACING.sm, lineHeight: 18,
  },

  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.bg, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.sm,
  },
  actionDanger: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerDim },
  actionIcon: { fontSize: 22 },
  actionText: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },

  backBtn: {
    borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 14, alignItems: 'center', marginTop: SPACING.sm,
  },
  backBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
});
