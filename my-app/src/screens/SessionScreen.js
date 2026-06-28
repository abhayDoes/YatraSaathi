import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Image, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';

import { COLORS, STATE_THEME } from '../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSession, Actions } from '../context/SessionContext';
import { formatDuration } from '../utils/fatigueUtils';
import { getTranslations } from '../i18n/translations';
import DangerOverlay from '../components/DangerOverlay';
import BottomDrawer from '../components/BottomDrawer';
import PoiSuggestionPanel from '../components/PoiSuggestionPanel';
import { endSession, pushLocation, connectDangerWS, updateWSPosition } from '../services/api';
import { startCrashMonitor, stopCrashMonitor, updateLastSpeed } from '../services/crashDetector';
import { preloadAll } from '../services/offlineCache';
import { openNearestTowing, openNearestPunctureShop, openNearestShowroom } from '../services/sosService';

const heroTruck = require('../../assets/hero_truck.png');

const GEO_INTERVAL_MS = 5_000;

// ─── Design Tokens ──────────────────────────────────────────────────────────
const DS = {
  bg:       '#000000',
  surface:  '#0A0A12',
  surface2: '#111118',
  border:   '#1A1A2A',
  green:    '#00E676',
  greenDim: 'rgba(0,230,118,0.12)',
  white:    '#F0F2FF',
  grey1:    '#999999',
  grey2:    '#555566',
  grey3:    '#2A2A3A',
  grey4:    '#1A1A22',
};

// ─── Arc Gauge ──────────────────────────────────────────────────────────────
const ARC_SEGMENTS = 35;
const ARC_RADIUS   = 95;
const ARC_DOT      = 3;
const ARC_START    = 220;
const ARC_TOTAL    = 280;

function renderArcDots(score, color) {
  const fillRatio = score / 10;
  const dots = [];
  for (let i = 0; i < ARC_SEGMENTS; i++) {
    const t        = i / (ARC_SEGMENTS - 1);
    const angleDeg = ARC_START - t * ARC_TOTAL;
    const norm     = ((angleDeg % 360) + 360) % 360;
    const rad      = (norm * Math.PI) / 180;
    const x        = ARC_RADIUS * Math.cos(rad);
    const y        = -ARC_RADIUS * Math.sin(rad);
    const filled   = t <= fillRatio;
    const size     = filled ? ARC_DOT + 1.5 : ARC_DOT;
    dots.push(
      <View
        key={i}
        style={{
          position: 'absolute',
          width: size, height: size, borderRadius: size,
          backgroundColor: filled ? color : DS.grey3,
          left: ARC_RADIUS + x - size / 2,
          top:  ARC_RADIUS + y - size / 2,
          ...(filled ? {
            shadowColor: color,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.9,
            shadowRadius: 4,
            elevation: 3,
          } : {}),
        }}
      />
    );
  }
  return dots;
}

// ═════════════════════════════════════════════════════════════════════════════
export default function SessionScreen({ navigation }) {
  const { session, dispatch, stopDriveTimer } = useSession();

  const tr = getTranslations(session.languagePref ?? 'hi');

  // Translate fatigue state labels
  const stateLabelMap = {
    safe:     tr.allClear,
    warning:  tr.stayAlert,
    danger:   tr.pullOver,
    critical: tr.restMandatory,
  };

  const [nearbyDanger,    setNearbyDanger]    = useState(null);
  const [showDanger,      setShowDanger]      = useState(false);
  const [endConfirm,      setEndConfirm]      = useState(false);
  const [showPoiPanel,    setShowPoiPanel]    = useState(false);
  const [manualDismissed, setManualDismissed] = useState(false);
  const [livePos,         setLivePos]         = useState(null);
  const [drawerOpen,      setDrawerOpen]      = useState(false);

  const geoRef      = useRef(null);
  const locationRef = useRef(null);
  const wsRef       = useRef(null);
  const flashAnim   = useRef(new Animated.Value(0)).current;
  const breatheAnim = useRef(new Animated.Value(1)).current;
  const pressAnim   = useRef(new Animated.Value(1)).current;

  // ─── Power button breathing pulse ──────────────────────────────────────────
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(breatheAnim, { toValue: 1.08, duration: 1600, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
        Animated.timing(breatheAnim, { toValue: 1.00, duration: 1600, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  // ─── Auto-reset end-drive confirmation after 5 seconds ─────────────────────
  useEffect(() => {
    if (endConfirm) {
      const timer = setTimeout(() => setEndConfirm(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [endConfirm]);

  // ─── POI panel auto-open ────────────────────────────────────────────────────
  useEffect(() => {
    const score   = session.fatigueScore;
    const hasData = session.nearbyPois?.length > 0 || session.anchorPos;
    if (score >= 5 && score <= 7 && hasData && !manualDismissed) {
      setShowPoiPanel(true);
    } else if (score < 5 || score > 9) {
      setShowPoiPanel(false);
      setManualDismissed(false);
    }
  }, [session.fatigueScore, session.nearbyPois, session.anchorPos]);

  // ─── Crash monitor ──────────────────────────────────────────────────────────
  useEffect(() => {
    startCrashMonitor(({ g }) => {
      const lat = locationRef.current?.latitude  ?? null;
      const lng = locationRef.current?.longitude ?? null;
      navigation.navigate('SOS', { isCrash: true, crashG: g, lat, lng });
    });
    return () => stopCrashMonitor();
  }, []);

  // ─── Location + WebSocket ───────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    const vid = session.vehicleId || `PHONE-${Date.now()}`;

    try {
      const ws = connectDangerWS(vid, 0, 0);
      wsRef.current = ws;
      ws.onopen  = () => console.log('[Saarthi] WS connected ✅');
      ws.onerror = (e) => console.warn('[Saarthi] WS error:', e.message);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'danger') {
            setNearbyDanger({ distanceM: data.distance_m, score: data.fatigue_score });
            setShowDanger(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          }
        } catch (_) {}
      };
      ws.onclose = () => {
        if (active) {
          setTimeout(() => {
            if (active) {
              const lat = locationRef.current?.latitude  ?? 0;
              const lng = locationRef.current?.longitude ?? 0;
              wsRef.current = connectDangerWS(vid, lat, lng);
            }
          }, 3000);
        }
      };
    } catch (e) {
      console.warn('[Saarthi] WS init failed:', e.message);
    }

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const initial = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        locationRef.current = initial.coords;
        if (active) setLivePos({ lat: initial.coords.latitude, lng: initial.coords.longitude });
        if (wsRef.current) updateWSPosition(wsRef.current, initial.coords.latitude, initial.coords.longitude);
        updateLastSpeed(initial.coords.speed ?? 0);
        preloadAll(initial.coords.latitude, initial.coords.longitude, {}).catch(() => {});

        geoRef.current = setInterval(async () => {
          if (!active) return;
          try {
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            locationRef.current = loc.coords;
            if (active) setLivePos({ lat: loc.coords.latitude, lng: loc.coords.longitude });
            updateLastSpeed(loc.coords.speed ?? 0);
            await pushLocation(vid, loc.coords.latitude, loc.coords.longitude, session.fatigueScore).catch(() => {});
            if (wsRef.current) updateWSPosition(wsRef.current, loc.coords.latitude, loc.coords.longitude);
          } catch (_) {}
        }, GEO_INTERVAL_MS);
      } catch (e) {
        console.warn('[Saarthi] GPS setup failed:', e.message);
      }
    })();

    return () => {
      active = false;
      if (geoRef.current) clearInterval(geoRef.current);
      if (wsRef.current) { try { wsRef.current.close(); } catch (_) {} wsRef.current = null; }
    };
  }, [session.vehicleId]);

  // ─── Auto-navigate to Check-in when due ────────────────────────────────────
  useEffect(() => {
    if (session.checkinDue && !session.hardLocked) navigation.navigate('Checkin');
  }, [session.checkinDue]);

  // ─── Danger flash ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (session.fatigueState === 'danger' || session.fatigueState === 'critical') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(flashAnim, { toValue: 1, duration: 600, useNativeDriver: false }),
          Animated.timing(flashAnim, { toValue: 0, duration: 600, useNativeDriver: false }),
        ]),
      ).start();
    } else {
      flashAnim.setValue(0);
    }
  }, [session.fatigueState]);

  const nextCheckinCountdown = session.nextCheckinAt
    ? Math.max(0, Math.ceil((session.nextCheckinAt - Date.now()) / 1000))
    : 0;
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  // ─── End Drive ──────────────────────────────────────────────────────────────
  const handleEndDrive = useCallback(async () => {
    if (!endConfirm) { setEndConfirm(true); return; }
    try {
      const driveHours = session.driveSeconds / 3600;
      const estKm      = driveHours * 45;
      const [[, prevKm], [, prevHrs]] = await AsyncStorage.multiGet(['saarthi:total_km', 'saarthi:total_hours']);
      await AsyncStorage.multiSet([
        ['saarthi:total_km',    String((parseFloat(prevKm)  || 0) + estKm)],
        ['saarthi:total_hours', String((parseFloat(prevHrs) || 0) + driveHours)],
      ]);
    } catch (e) {
      console.warn('[Saarthi] Failed to save drive stats:', e.message);
    }
    await stopDriveTimer();
    if (geoRef.current) clearInterval(geoRef.current);
    if (wsRef.current) { try { wsRef.current.close(); } catch (_) {} }
    await endSession(session.sessionId).catch(() => {});
    dispatch({ type: Actions.END_SESSION });
    navigation.replace('Dashboard');
  }, [endConfirm, session.sessionId, session.driveSeconds]);

  const borderColor = flashAnim.interpolate({
    inputRange: [0, 1], outputRange: ['transparent', COLORS.danger],
  });
  const stateTheme  = STATE_THEME[session.fatigueState] ?? STATE_THEME.safe;
  const powerColor  = endConfirm ? '#FF453A' : DS.green;

  const openSOS = () => navigation.navigate('SOS', {
    isCrash: false,
    lat: locationRef.current?.latitude  ?? null,
    lng: locationRef.current?.longitude ?? null,
  });

  const handlePressIn  = () => Animated.spring(pressAnim, { toValue: 0.90, useNativeDriver: true, speed: 30 }).start();
  const handlePressOut = () => Animated.spring(pressAnim, { toValue: 1.00, useNativeDriver: true, speed: 20 }).start();

  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <SafeAreaView style={s.safe}>
      <Animated.View style={[s.container, { borderWidth: 2, borderColor }]}>

        {/* ── Top Bar ── */}
        <View style={s.topBar}>
          <View style={s.topBarSpacer} />
          <Pressable style={s.homeBtn} onPress={() => navigation.replace('Dashboard')}>
            <Text style={s.homeBtnText}>{tr.home}</Text>
          </Pressable>
          <View style={s.topBarSpacer} />
        </View>

        {/* ── Main Content ── */}
        <View style={s.mainContent}>
          <View style={s.vehicleWrap}>
            <Image source={heroTruck} style={s.vehicleImg} resizeMode="contain" />
          </View>
          <Animated.View style={[s.glowPlatform, {
            borderColor: stateTheme.color,
            shadowColor: stateTheme.color,
          }]} />

          <View style={s.gaugeSection}>
            <View style={s.arcWrap}>
              {renderArcDots(session.fatigueScore, stateTheme.color)}
            </View>
            <View style={s.timerWrap}>
              <Text style={s.timerValue}>{formatDuration(session.driveSeconds)}</Text>
            </View>
            <Text style={s.timerLabel}>{tr.driveDuration}</Text>
            <View style={s.stateRow}>
              <View style={[s.stateDot, { backgroundColor: stateTheme.color, shadowColor: stateTheme.color }]} />
              <Text style={[s.stateText, { color: stateTheme.color }]}>
                {stateLabelMap[session.fatigueState] ?? tr.allClear}
              </Text>
            </View>
          </View>

          {!session.hardLocked && session.nextCheckinAt && (
            <View style={s.checkinBar}>
              <Text style={s.checkinLabel}>{tr.nextCheckin}</Text>
              <Text style={s.checkinTime}>{fmt(nextCheckinCountdown)}</Text>
            </View>
          )}
        </View>

        {/* ── Power Button ── */}
        <View style={s.powerArea}>
          <Pressable
            onPress={handleEndDrive}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            style={s.powerPressable}
          >
            <Animated.View style={[s.powerGlow, {
              borderColor: powerColor,
              backgroundColor: endConfirm ? 'rgba(255,69,58,0.08)' : DS.greenDim,
              transform: [{ scale: breatheAnim }],
            }]}>
              <Animated.View style={[s.powerBtn, {
                backgroundColor: powerColor,
                transform: [{ scale: pressAnim }],
                shadowColor: powerColor,
              }]}>
                <Text style={s.powerIcon}>⏻</Text>
              </Animated.View>
            </Animated.View>
          </Pressable>

          {endConfirm ? (
            <View style={s.confirmArea}>
              <Text style={s.confirmText}>{tr.tapToEnd}</Text>
              <Pressable onPress={() => setEndConfirm(false)} hitSlop={12}>
                <Text style={s.cancelText}>{tr.cancel}</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={s.powerLabel}>{tr.endDrive}</Text>
          )}
        </View>

        {/* ── More Actions Trigger ── */}
        <Pressable style={s.moreBtn} onPress={() => setDrawerOpen(true)}>
          <Text style={s.moreBtnText}>{tr.moreActions}</Text>
        </Pressable>

        {/* ── DangerBubble Badge ── */}
        {session.dangerBubble && (
          <View style={s.dangerBadge}>
            <Text style={s.dangerBadgeText}>{tr.dangerBubble}</Text>
          </View>
        )}

        {/* ── Hard Lock Overlay ── */}
        {session.hardLocked && (
          <View style={s.hardLockOverlay}>
            <View style={s.hardLockCard}>
              <Text style={s.hardLockTitle}>{tr.restMandatoryTitle}</Text>
              <Text style={s.hardLockBody}>{tr.restMandatoryBody}</Text>
            </View>
          </View>
        )}

        {/* ── Bottom Drawer ── */}
        <BottomDrawer expanded={drawerOpen} onToggle={() => setDrawerOpen(!drawerOpen)}>

          {/* SOS Emergency — always red bordered */}
          <Pressable
            style={[s.drawerBtn, { borderColor: COLORS.danger, backgroundColor: COLORS.dangerDim }]}
            onPress={() => { setDrawerOpen(false); openSOS(); }}
          >
            <View style={s.sosBadge}>
              <Text style={s.sosBadgeText}>SOS</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.drawerTitle, { color: COLORS.danger }]}>{tr.sosEmergency}</Text>
              <Text style={s.drawerSub}>
                {session.fatigueScore >= 8 ? tr.highFatigue : tr.tapHelp}
              </Text>
            </View>
          </Pressable>

          {/* Accident Report */}
          <Pressable
            style={[s.drawerBtn, { borderColor: COLORS.warning, backgroundColor: 'rgba(255,176,32,0.08)' }]}
            onPress={() => { setDrawerOpen(false); navigation.navigate('AccidentReport'); }}
          >
            <Text style={s.drawerIcon}>📋</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.drawerTitle, { color: COLORS.warning }]}>{tr.reportAnAccident}</Text>
              <Text style={s.drawerSub}>{tr.reportSub}</Text>
            </View>
            <Text style={[s.drawerArrow, { color: COLORS.warning }]}>›</Text>
          </Pressable>

          {/* Bystander SOS */}
          <Pressable
            style={[s.drawerBtn, { borderColor: COLORS.danger, backgroundColor: COLORS.dangerDim }]}
            onPress={() => { setDrawerOpen(false); navigation.navigate('Bystander', { initialPlate: session.vehicleId ?? '' }); }}
          >
            <Text style={s.drawerIcon}>🚨</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.drawerTitle, { color: COLORS.danger }]}>{tr.witnessedAn}</Text>
              <Text style={s.drawerSub}>{tr.witnessSub}</Text>
            </View>
            <Text style={[s.drawerArrow, { color: COLORS.danger }]}>›</Text>
          </Pressable>

          {/* Find Rest Stops */}
          <Pressable
            style={[s.drawerBtn, { borderColor: DS.border, backgroundColor: DS.surface }]}
            onPress={() => { setDrawerOpen(false); setManualDismissed(false); setShowPoiPanel(true); }}
          >
            <Text style={s.drawerIcon}>🍛</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.drawerTitle}>{tr.findRest}</Text>
              <Text style={s.drawerSub}>{tr.findRestSub}</Text>
            </View>
            <Text style={s.drawerArrow}>›</Text>
          </Pressable>

          {/* Breakdown Help */}
          <Text style={s.sectionLabel}>{tr.breakdownHelp}</Text>
          <View style={s.breakdownRow}>
            <Pressable style={s.breakdownBtn} onPress={() => openNearestTowing(livePos?.lat, livePos?.lng)}>
              <Text style={s.breakdownIcon}>🚛</Text>
              <Text style={s.breakdownText}>{tr.towing}</Text>
            </Pressable>
            <Pressable style={s.breakdownBtn} onPress={() => openNearestPunctureShop(livePos?.lat, livePos?.lng)}>
              <Text style={s.breakdownIcon}>🔧</Text>
              <Text style={s.breakdownText}>{tr.puncture}</Text>
            </Pressable>
            <Pressable style={s.breakdownBtn} onPress={() => openNearestShowroom(livePos?.lat, livePos?.lng)}>
              <Text style={s.breakdownIcon}>🏪</Text>
              <Text style={s.breakdownText}>{tr.service}</Text>
            </Pressable>
          </View>

          {/* DEV buttons */}
          {__DEV__ && (
            <View style={s.devSection}>
              <Pressable style={s.devBtn} onPress={() => { setDrawerOpen(false); navigation.navigate('Checkin'); }}>
                <Text style={s.devBtnText}>{tr.testCheckin}</Text>
              </Pressable>
              <Pressable
                style={[s.devBtn, { borderColor: '#FF4444', marginTop: 8 }]}
                onPress={() => {
                  setDrawerOpen(false);
                  setNearbyDanger({ vehicleId: 'TEST-DRIVER', distanceM: 350, fatigueScore: 9 });
                  setShowDanger(true);
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                }}
              >
                <Text style={[s.devBtnText, { color: '#FF4444' }]}>🚨 Test DangerBubble</Text>
              </Pressable>
              <Pressable
                style={[s.devBtn, { borderColor: '#FF6B00', marginTop: 8 }]}
                onPress={() => {
                  setDrawerOpen(false);
                  navigation.navigate('SOS', { isCrash: true, crashG: 4.2, lat: null, lng: null });
                }}
              >
                <Text style={[s.devBtnText, { color: '#FF6B00' }]}>💥 Test Crash SOS</Text>
              </Pressable>
            </View>
          )}
        </BottomDrawer>

        {/* ── POI Panel (overlay) ── */}
        {showPoiPanel && (
          <View style={s.poiOverlay}>
            <Pressable style={s.poiBackdrop} onPress={() => { setShowPoiPanel(false); setManualDismissed(true); }} />
            <View style={s.poiSheet}>
              <PoiSuggestionPanel
                anchorLat={session.anchorPos?.lat ?? livePos?.lat ?? null}
                anchorLng={session.anchorPos?.lng ?? livePos?.lng ?? null}
                initialPois={session.nearbyPois?.length ? session.nearbyPois : []}
                onDismiss={() => { setShowPoiPanel(false); setManualDismissed(true); }}
              />
            </View>
          </View>
        )}

        {/* Floating single POI card */}
        {!showPoiPanel && session.fatigueScore < 8 && session.suggestedPoi && (
          <View style={s.poiFloat}>
            <Text style={s.poiFloatIcon}>☕️</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.poiFloatName}>{session.suggestedPoi.name}</Text>
              <Text style={s.poiFloatDist}>
                {session.suggestedPoi.distance_m >= 1000
                  ? `${(session.suggestedPoi.distance_m / 1000).toFixed(1)} km ahead`
                  : `${session.suggestedPoi.distance_m} m ahead`} — Take a break
              </Text>
            </View>
          </View>
        )}

      </Animated.View>

      <DangerOverlay
        visible={showDanger}
        distanceM={nearbyDanger?.distanceM ?? 0}
        onDismiss={() => setShowDanger(false)}
      />
    </SafeAreaView>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
const RING_SIZE  = 200;
const POWER_SIZE = 68;
const POWER_GLOW = 92;

const s = StyleSheet.create({
  safe:      { flex: 1, backgroundColor: DS.bg },
  container: { flex: 1 },

  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4,
  },
  topBarSpacer: { flex: 1 },
  homeBtn: {
    backgroundColor: DS.surface2, paddingHorizontal: 24, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1, borderColor: DS.border,
  },
  homeBtnText: {
    fontSize: 12, fontWeight: '700', color: DS.white,
    letterSpacing: 1.5, textTransform: 'uppercase',
  },

  mainContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },

  vehicleWrap: { width: '100%', alignItems: 'center', zIndex: 2, marginBottom: -30 },
  vehicleImg:  { width: 260, height: 140 },

  glowPlatform: {
    width: RING_SIZE, height: RING_SIZE * 0.35,
    borderRadius: RING_SIZE / 2, borderWidth: 1.5,
    backgroundColor: 'transparent',
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.6,
    shadowRadius: 25, elevation: 15, marginBottom: 16, zIndex: 1,
  },

  gaugeSection: { alignItems: 'center' },
  arcWrap: {
    width: ARC_RADIUS * 2, height: ARC_RADIUS * 2,
    position: 'relative', marginBottom: -ARC_RADIUS + 30,
  },
  timerWrap:  { alignItems: 'center', marginTop: -10 },
  timerValue: {
    fontSize: 48, fontWeight: '200', color: DS.white,
    letterSpacing: 2, fontVariant: ['tabular-nums'],
  },
  timerLabel: {
    fontSize: 11, fontWeight: '600', color: DS.grey2,
    letterSpacing: 2, textTransform: 'uppercase', marginTop: 4,
  },

  stateRow:  { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  stateDot:  {
    width: 8, height: 8, borderRadius: 4, marginRight: 8,
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8,
    shadowRadius: 6, elevation: 4,
  },
  stateText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },

  checkinBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16,
    backgroundColor: DS.surface, paddingVertical: 8, paddingHorizontal: 16,
    borderRadius: 20, borderWidth: 1, borderColor: DS.border,
  },
  checkinLabel: { fontSize: 11, color: DS.grey2, fontWeight: '500' },
  checkinTime:  { fontSize: 16, fontWeight: '700', color: DS.white, fontVariant: ['tabular-nums'] },

  powerArea:     { alignItems: 'center', paddingBottom: 8, paddingTop: 12 },
  powerPressable:{ alignItems: 'center', justifyContent: 'center' },
  powerGlow: {
    width: POWER_GLOW, height: POWER_GLOW, borderRadius: POWER_GLOW / 2,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
  },
  powerBtn: {
    width: POWER_SIZE, height: POWER_SIZE, borderRadius: POWER_SIZE / 2,
    alignItems: 'center', justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.7,
    shadowRadius: 20, elevation: 14,
  },
  powerIcon:   { fontSize: 26, color: '#000000', fontWeight: '900' },
  confirmArea: { alignItems: 'center', marginTop: 8 },
  confirmText: { fontSize: 12, color: '#FF453A', fontWeight: '600' },
  cancelText:  { fontSize: 12, color: DS.grey2, marginTop: 6 },
  powerLabel:  { fontSize: 11, color: DS.grey2, marginTop: 8, letterSpacing: 0.5 },

  moreBtn:     { alignItems: 'center', paddingBottom: 12, paddingTop: 2 },
  moreBtnText: { fontSize: 12, color: DS.grey2, fontWeight: '500', letterSpacing: 0.5 },

  dangerBadge: {
    position: 'absolute', top: 60, alignSelf: 'center',
    backgroundColor: COLORS.dangerDim, borderRadius: 20,
    paddingVertical: 6, paddingHorizontal: 14,
    borderWidth: 1, borderColor: COLORS.danger, zIndex: 50,
  },
  dangerBadgeText: { fontSize: 11, color: COLORS.danger, fontWeight: '600' },

  hardLockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.85)',
    alignItems: 'center', justifyContent: 'center',
    zIndex: 80, padding: 30,
  },
  hardLockCard: {
    backgroundColor: DS.surface, borderRadius: 20, padding: 28,
    borderWidth: 2, borderColor: COLORS.critical,
    alignItems: 'center', maxWidth: 340,
  },
  hardLockTitle: { fontSize: 20, fontWeight: '800', color: COLORS.critical, marginBottom: 12 },
  hardLockBody:  { fontSize: 14, color: '#8891B4', textAlign: 'center', lineHeight: 22 },

  // ── Drawer Items ──
  drawerBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderRadius: 14, padding: 14, borderWidth: 1.5, marginBottom: 10,
  },
  // SOS badge replaces plain emoji for a more polished look
  sosBadge: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: COLORS.danger,
    alignItems: 'center', justifyContent: 'center',
  },
  sosBadgeText: { fontSize: 11, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  drawerIcon:   { fontSize: 22 },
  drawerTitle: {
    fontSize: 14, fontWeight: '800', color: DS.white, letterSpacing: 0.2,
  },
  drawerSub:   { fontSize: 12, color: DS.grey2, marginTop: 3 },
  drawerArrow: { fontSize: 22, color: DS.grey2, fontWeight: '700' },

  sectionLabel: {
    fontSize: 10, fontWeight: '800', color: DS.grey2,
    letterSpacing: 1.5, textTransform: 'uppercase',
    textAlign: 'center', marginTop: 8, marginBottom: 10,
  },

  breakdownRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  breakdownBtn: {
    flex: 1, alignItems: 'center', gap: 6,
    backgroundColor: DS.surface, borderRadius: 14,
    borderWidth: 1, borderColor: DS.border, paddingVertical: 16,
  },
  breakdownIcon: { fontSize: 24 },
  breakdownText: { fontSize: 12, fontWeight: '700', color: DS.grey1 },

  devSection: {
    marginTop: 10, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: DS.border,
  },
  devBtn: {
    backgroundColor: DS.surface, borderRadius: 20,
    paddingVertical: 10, paddingHorizontal: 20,
    borderWidth: 1, borderColor: '#FFD700', alignItems: 'center',
  },
  devBtnText: { fontSize: 13, fontWeight: '600', color: '#FFD700' },

  poiOverlay:  { ...StyleSheet.absoluteFillObject, zIndex: 85 },
  poiBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  poiSheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    maxHeight: '70%', backgroundColor: DS.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16,
  },

  poiFloat: {
    position: 'absolute', bottom: 60, left: 20, right: 20,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: DS.surface, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.warning, zIndex: 40,
  },
  poiFloatIcon: { fontSize: 24 },
  poiFloatName: { fontSize: 13, fontWeight: '700', color: COLORS.warning },
  poiFloatDist: { fontSize: 11, color: DS.grey2, marginTop: 2 },
});
