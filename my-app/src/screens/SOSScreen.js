/**
 * SOSScreen — full emergency pipeline UI.
 *
 * Triggered by:
 *   a) Crash detected (isCrash=true param)
 *   b) Driver navigates manually when score >= 8
 *
 * Flow:
 *   10-second countdown → auto-calls emergency contact if not cancelled.
 *   Driver can also manually choose: emergency contact | 112 | hospital | police.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { COLORS, RADIUS, SPACING } from '../theme';
import { useSession } from '../context/SessionContext';
import {
  callContact, callEmergencyServices, callAmbulance, sendSOSSms,
  openNearestHospital, openNearestPolice,
  getEmergencyContacts, saveEmergencyContact,
} from '../services/sosService';
import { logSosEvent, registerEmergencyContact } from '../services/api';

const AUTO_CALL_SEC = 10;

export default function SOSScreen({ navigation, route }) {
  const isCrash   = route.params?.isCrash  ?? false;
  const crashG    = route.params?.crashG   ?? null;
  const lat       = route.params?.lat      ?? null;
  const lng       = route.params?.lng      ?? null;

  const { session } = useSession();
  const vehicleId   = session.vehicleId ?? 'UNKNOWN';

  const [contacts,   setContacts]   = useState([]);  // all saved contacts
  const [countdown,  setCountdown]  = useState(AUTO_CALL_SEC);
  const [cancelled,  setCancelled]  = useState(false);
  const [sosSent,    setSosSent]    = useState(false);
  const [statusMsg,  setStatusMsg]  = useState('');

  // Derived: primary contact (first in list)
  const primaryContact = contacts[0] ?? { phone: null, name: null };

  const countdownRef = useRef(null);
  const pulseAnim    = useRef(new Animated.Value(1)).current;

  // Load all stored emergency contacts
  useEffect(() => {
    getEmergencyContacts().then(list => setContacts(list));
  }, []);

  // Pulse animation for the SOS button
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 700, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 700, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
      ]),
    ).start();
  }, []);

  // Auto-call countdown
  useEffect(() => {
    if (cancelled || sosSent) return;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});

    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(countdownRef.current);
          triggerSOS('auto');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdownRef.current);
  }, [primaryContact.phone, cancelled]);

  const triggerSOS = useCallback(async (trigger = 'manual') => {
    if (sosSent) return;
    setSosSent(true);
    clearInterval(countdownRef.current);

    logSosEvent({
      vehicle_id: vehicleId, trigger, crash_g: crashG,
      fatigue_score: session.fatigueScore, lat, lng,
    }).catch(() => {});

    // Call primary contact; SMS all contacts
    if (primaryContact.phone) {
      await callContact(primaryContact.phone);
      await Promise.allSettled(
        contacts.map(c => sendSOSSms(c.phone, vehicleId, lat, lng))
      );
      setStatusMsg(`Called ${primaryContact.name ?? primaryContact.phone}. SMS sent to ${contacts.length} contact(s).`);
    } else {
      callEmergencyServices();
      setStatusMsg('Calling 112 — no contacts saved.');
    }
  }, [contacts, primaryContact, sosSent, lat, lng, vehicleId, crashG, session.fatigueScore]);

  const handleCancel = () => {
    clearInterval(countdownRef.current);
    setCancelled(true);
    setStatusMsg("OK — auto-call cancelled. You can still call manually below.");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const handleSaveContact = async () => {
    if (!phoneInput.trim()) return;
    const phone = phoneInput.trim();
    const name  = nameInput.trim();
    await saveEmergencyContact(phone, name);
    setContact({ phone, name });
    setEditingPhone(false);
    setStatusMsg('Emergency contact saved.');
    // Sync to server so bystanders can reach this contact via the plate lookup
    registerEmergencyContact(vehicleId, phone, name);
  };

  const reason = isCrash
    ? `Crash detected (${crashG ? `${crashG}g impact` : 'impact'})`
    : `Fatigue score ${session.fatigueScore}/10`;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.sosIcon}>🚨</Text>
          <Text style={styles.title}>{isCrash ? 'Crash Detected' : 'Emergency Alert'}</Text>
          <Text style={styles.reason}>{reason}</Text>
        </View>

        {/* Countdown or status */}
        {!cancelled && !sosSent && (
          <View style={styles.countdownBox}>
            <Text style={styles.countdownLabel}>Auto-calling in</Text>
            <Text style={styles.countdownNum}>{countdown}s</Text>
            <Pressable style={styles.cancelBtn} onPress={handleCancel}>
              <Text style={styles.cancelBtnText}>✓  I'm OK — Cancel</Text>
            </Pressable>
          </View>
        )}

        {statusMsg ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>{statusMsg}</Text>
          </View>
        ) : null}

        {/* Manual SOS actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Emergency Actions</Text>

          {/* Emergency contacts — one button per saved contact */}
          {contacts.length === 0 ? (
            <Pressable style={[styles.actionBtn, styles.actionPrimary]} onPress={() => triggerSOS('manual_contact')}>
              <Text style={styles.actionIcon}>📞</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>Call Emergency Contact</Text>
                <Text style={styles.actionSub}>No contact saved yet</Text>
              </View>
            </Pressable>
          ) : (
            contacts.map((c, i) => (
              <Animated.View key={i} style={i === 0 ? { transform: [{ scale: pulseAnim }] } : undefined}>
                <Pressable
                  style={[styles.actionBtn, styles.actionPrimary]}
                  onPress={async () => {
                    await callContact(c.phone);
                    await sendSOSSms(c.phone, vehicleId, lat, lng);
                    setStatusMsg(`Called ${c.name ?? c.phone}. SMS sent.`);
                    setSosSent(true);
                    clearInterval(countdownRef.current);
                  }}
                >
                  <Text style={styles.actionIcon}>📞</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.actionTitle}>
                      {i === 0 ? 'Call ' : 'Also call '}{c.name ?? c.phone}
                    </Text>
                    <Text style={styles.actionSub}>{c.phone}</Text>
                  </View>
                  {i === 0 && <View style={styles.primaryBadge}><Text style={styles.primaryBadgeText}>Primary</Text></View>}
                </Pressable>
              </Animated.View>
            ))
          )}

          {/* 112 */}
          <Pressable style={[styles.actionBtn, styles.actionDanger]} onPress={callEmergencyServices}>
            <Text style={styles.actionIcon}>🆘</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Call 112</Text>
              <Text style={styles.actionSub}>India emergency services</Text>
            </View>
          </Pressable>

          {/* 108 Ambulance */}
          <Pressable style={[styles.actionBtn, styles.actionDanger]} onPress={callAmbulance}>
            <Text style={styles.actionIcon}>🚑</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Call 108 — Ambulance</Text>
              <Text style={styles.actionSub}>Dedicated ambulance helpline</Text>
            </View>
          </Pressable>

          {/* Hospital */}
          <Pressable style={styles.actionBtn} onPress={() => openNearestHospital(lat, lng)}>
            <Text style={styles.actionIcon}>🏥</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Nearest Hospital</Text>
              <Text style={styles.actionSub}>Opens in Google Maps</Text>
            </View>
          </Pressable>

          {/* Police */}
          <Pressable style={styles.actionBtn} onPress={() => openNearestPolice(lat, lng)}>
            <Text style={styles.actionIcon}>🚔</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Nearest Police Station</Text>
              <Text style={styles.actionSub}>Opens in Google Maps</Text>
            </View>
          </Pressable>
        </View>

        {/* Emergency contacts summary */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Saved Emergency Contacts</Text>
          {contacts.length === 0 ? (
            <Text style={styles.contactName}>No contacts saved yet.</Text>
          ) : (
            contacts.map((c, i) => (
              <View key={i} style={styles.editContactRow}>
                <Text style={styles.contactName}>{i + 1}. {c.name ?? '—'}  ·  {c.phone}</Text>
              </View>
            ))
          )}
          <Pressable style={styles.editContactRow} onPress={() => navigation.navigate('EmergencyContactsSetup')}>
            <Text style={styles.contactName}>Tap to update contacts</Text>
            <Text style={styles.editLink}>Edit</Text>
          </Pressable>
        </View>

        {/* Go back */}
        <Pressable style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Back to Drive</Text>
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, alignItems: 'center' },

  header: { alignItems: 'center', marginBottom: SPACING.xl },
  sosIcon: { fontSize: 56, marginBottom: SPACING.sm },
  title:   { fontSize: 26, fontWeight: '800', color: COLORS.danger, letterSpacing: -0.5 },
  reason:  { fontSize: 13, color: COLORS.textSecondary, marginTop: SPACING.xs, textAlign: 'center' },

  countdownBox: {
    alignItems: 'center', backgroundColor: COLORS.dangerDim,
    borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.danger,
    padding: SPACING.xl, width: '100%', marginBottom: SPACING.lg,
  },
  countdownLabel: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600', letterSpacing: 1 },
  countdownNum:   { fontSize: 64, fontWeight: '900', color: COLORS.danger, fontVariant: ['tabular-nums'] },
  cancelBtn: {
    backgroundColor: COLORS.safe, borderRadius: RADIUS.full,
    paddingVertical: 14, paddingHorizontal: 32, marginTop: SPACING.md,
  },
  cancelBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.black },

  statusBox: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1,
    borderColor: COLORS.border, padding: SPACING.md, width: '100%', marginBottom: SPACING.md,
  },
  statusText: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },

  section: { width: '100%', marginBottom: SPACING.xl },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: COLORS.textMuted,
    letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: SPACING.sm,
  },

  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.sm,
  },
  actionPrimary: { borderColor: COLORS.brand, backgroundColor: COLORS.brandDim },
  primaryBadge: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.full,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  primaryBadgeText: { fontSize: 9, fontWeight: '800', color: COLORS.white, letterSpacing: 0.5 },
  actionDanger:  { borderColor: COLORS.danger, backgroundColor: COLORS.dangerDim },
  actionIcon:  { fontSize: 26 },
  actionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  actionSub:   { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  editContactRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1,
    borderColor: COLORS.border, padding: SPACING.md,
  },
  contactName: { fontSize: 14, color: COLORS.textSecondary, flex: 1 },
  editLink:    { fontSize: 13, color: COLORS.brand, fontWeight: '700' },

  editBox: { gap: SPACING.sm },
  input: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, paddingVertical: 12, paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary, fontSize: 15,
  },
  saveBtn: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.full,
    paddingVertical: 12, alignItems: 'center',
  },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  linkText: { textAlign: 'center', color: COLORS.textMuted, fontSize: 13 },

  backBtn: {
    borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 14, paddingHorizontal: 36, marginTop: SPACING.sm,
  },
  backBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
});
