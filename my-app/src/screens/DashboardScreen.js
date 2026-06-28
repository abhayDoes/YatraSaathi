import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Image, Linking, Pressable,
  ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useSession, Actions } from '../context/SessionContext';
import { startSession } from '../services/api';
import { getNearbyPois } from '../services/poiService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTranslations } from '../i18n/translations';

const heroTruck = require('../../assets/hero_truck.png');

// ─── Design Tokens ─────────────────────────────────────────────────────────
const C = {
  bg:       '#000000',
  card:     '#0F0F0F',
  card2:    '#181818',
  border:   '#1E1E1E',
  accent:   '#BEFF00',
  white:    '#FFFFFF',
  grey1:    '#9A9A9A',
  grey2:    '#666666',
  grey3:    '#2A2A3A',
  red:      '#EF4444',
  orange:   '#FF9500',
  redDim:   'rgba(239,68,68,0.10)',
  orangeDim:'rgba(255,149,0,0.10)',
};

export default function DashboardScreen({ navigation }) {
  const { session, dispatch, startDriveTimer } = useSession();
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const [loading,     setLoading]     = useState(false);
  const [totalKm,     setTotalKm]     = useState(0);
  const [totalHours,  setTotalHours]  = useState(0);
  const [poiLoading,  setPoiLoading]  = useState(false);
  const [poiList,     setPoiList]     = useState([]);
  const [poiError,    setPoiError]    = useState(null);
  const [poiVisible,  setPoiVisible]  = useState(false);

  const tr = getTranslations(session.languagePref ?? 'hi');

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    AsyncStorage.multiGet(['saarthi:total_km', 'saarthi:total_hours'])
      .then(([[, km], [, hrs]]) => {
        if (km)  setTotalKm(parseFloat(km));
        if (hrs) setTotalHours(parseFloat(hrs));
      })
      .catch(() => {});
  }, []);

  const handleFindNearby = async () => {
    setPoiError(null); setPoiVisible(true); setPoiLoading(true); setPoiList([]);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setPoiError('Location permission denied.'); setPoiLoading(false); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      try {
        const pois = await getNearbyPois(loc.coords.latitude, loc.coords.longitude, loc.coords.latitude, loc.coords.longitude, 8000);
        setPoiList(pois); setPoiError(null);
      } catch { setPoiError('Could not fetch nearby stops.'); }
    } catch { setPoiError('Could not get your location.'); }
    setPoiLoading(false);
  };

  const handleStartDrive = async () => {
    setLoading(true);
    try {
      const vid = session.vehicleId && session.vehicleId !== 'null'
        ? session.vehicleId : `DRV-${Date.now().toString(36).toUpperCase()}`;
      let sid = `local-${Date.now()}`;
      try { const res = await startSession(vid, session.languagePref); sid = res.session_id; }
      catch (e) { console.warn('Backend fail:', e.message); }
      dispatch({ type: Actions.START_SESSION, payload: { sessionId: sid, vehicleId: vid } });
      const nextCheckinAt = Date.now() + 45 * 60 * 1000;
      try { await startDriveTimer({ sessionId: sid, vehicleId: vid, nextCheckinAt, lang: session.languagePref }); }
      catch (e) { console.warn('Timer fail:', e.message); }
      navigation.navigate('Session');
    } catch (err) { console.error(err); alert('Failed to start session.'); }
    finally { setLoading(false); }
  };

  const formatPlate = (id) => {
    if (!id) return tr.notRegistered;
    return id.replace(/([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})/, '$1 $2 $3 $4');
  };

  const langLabel = () => {
    const map = { hi:'हिंदी', en:'English', bn:'বাংলা', si:'සිංහල', ne:'नेपाली',
                  dz:'རྫོང་ཁ', ta:'தமிழ்', te:'తెలుగు', ml:'മലയാളം', gu:'ગુજરાતી',
                  mr:'मराठी', kn:'ಕನ್ನಡ' };
    return map[session.languagePref] ?? session.languagePref;
  };

  return (
    <View style={s.root}>
      <SafeAreaView style={s.safe}>
        <Animated.ScrollView
          style={{ opacity: fadeAnim }}
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
        >

          {/* ── Header ── */}
          <View style={s.header}>
            <View style={s.headerLeft}>
              <Text style={s.headerLogo}>🛡</Text>
            </View>
            <Text style={s.headerTitle}>{tr.dashTitle}</Text>
            <Pressable style={s.headerBtn} onPress={() => navigation.navigate('Settings')}>
              <Text style={s.headerBtnIcon}>⚙</Text>
            </Pressable>
          </View>

          {/* ── Hero Vehicle Card ── */}
          <View style={s.heroCard}>
            <Image source={heroTruck} style={s.heroImg} resizeMode="cover" />
            <View style={s.heroBottom}>
              <Text style={s.heroPlate}>{formatPlate(session.vehicleId)}</Text>
              <Pressable style={s.heroChangeBtn} onPress={() => navigation.navigate('VehicleRegistration')}>
                <Text style={s.heroChangeTxt}>
                  {session.vehicleId ? tr.change : tr.register}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* ── Stats ── */}
          <View style={s.statsRow}>
            <View style={s.statBox}>
              <Text style={s.statNum}>{totalKm.toFixed(0)}<Text style={s.statUnit}> km</Text></Text>
              <Text style={s.statLabel}>{tr.distance}</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statBox}>
              <Text style={s.statNum}>{totalHours.toFixed(1)}<Text style={s.statUnit}> hrs</Text></Text>
              <Text style={s.statLabel}>{tr.driveTime}</Text>
            </View>
          </View>

          {/* ── Quick Grid (2×2) ── */}
          <View style={s.gridRow}>
            <Pressable style={s.gridCard} onPress={() => navigation.navigate('VehicleRegistration')}>
              <View style={s.gridIcon}><Text style={s.gridIconTxt}>🚛</Text></View>
              <Text style={s.gridTitle}>{tr.vehicle}</Text>
              <Text style={s.gridSub}>{session.vehicleId ? formatPlate(session.vehicleId) : tr.notSet}</Text>
            </Pressable>
            <Pressable style={s.gridCard} onPress={() => navigation.navigate('Settings')}>
              <View style={s.gridIcon}><Text style={s.gridIconTxt}>🗣</Text></View>
              <Text style={s.gridTitle}>{tr.language}</Text>
              <Text style={s.gridSub}>{langLabel()}</Text>
            </Pressable>
          </View>
          <View style={s.gridRow}>
            <Pressable style={s.gridCard} onPress={() => navigation.navigate('Settings')}>
              <View style={s.gridIcon}><Text style={s.gridIconTxt}>⭐</Text></View>
              <Text style={s.gridTitle}>{tr.safety}</Text>
              <Text style={s.gridSub}>{session.safetyPoints} pts</Text>
            </Pressable>
            <Pressable style={s.gridCard} onPress={() => navigation.navigate('EmergencyContactsSetup')}>
              <View style={s.gridIcon}><Text style={s.gridIconTxt}>📞</Text></View>
              <Text style={s.gridTitle}>{tr.emergencyContacts}</Text>
              <Text style={s.gridSub}>{tr.notSet !== undefined ? tr.notSet : 'Set contacts'}</Text>
            </Pressable>
          </View>

          {/* ── POI Results ── */}
          {poiVisible && (
            <View style={s.poiPanel}>
              <View style={s.poiHeader}>
                <Text style={s.poiHeaderTxt}>{tr.nearbyStops}</Text>
                <Pressable onPress={() => setPoiVisible(false)} hitSlop={12}>
                  <Text style={s.poiClose}>✕</Text>
                </Pressable>
              </View>
              {poiLoading && (
                <View style={s.poiCenter}>
                  <ActivityIndicator color={C.accent} />
                  <Text style={s.poiMsg}>  {tr.searching}</Text>
                </View>
              )}
              {poiError && !poiLoading && poiList.length === 0 && <Text style={s.poiErr}>{poiError}</Text>}
              {!poiLoading && !poiError && poiList.length === 0 && <Text style={s.poiEmpty}>No stops within 8 km.</Text>}
              {!poiLoading && poiList.map((poi, idx) => (
                <View key={poi.id ?? idx} style={s.poiRow}>
                  <Text style={s.poiIdx}>{idx + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.poiName} numberOfLines={1}>{poi.name}</Text>
                    <Text style={s.poiDist}>
                      {poi.distance_m >= 1000 ? `${(poi.distance_m / 1000).toFixed(1)} km` : `${Math.round(poi.distance_m)} m`}
                    </Text>
                  </View>
                  <Pressable
                    style={s.poiMapBtn}
                    onPress={() => Linking.openURL(poi.maps_url || `https://maps.google.com/maps?q=${poi.lat},${poi.lng}`).catch(() => {})}
                  >
                    <Text style={s.poiMapTxt}>↗</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {/* ── Action List ── */}

          {/* SOS Emergency */}
          <ActionRow
            icon="🆘"
            title={tr.sosEmergency}
            subtitle={tr.tapHelp}
            accentColor={C.red}
            accentDim={C.redDim}
            onPress={() => navigation.navigate('SOS', { isCrash: false, lat: null, lng: null })}
            showArrow={false}
          />

          {/* Find Rest Stops */}
          <ActionRow
            icon="🍛"
            title={tr.findRest}
            subtitle={tr.findRestSub}
            accentColor={C.accent}
            accentDim={'rgba(190,255,0,0.06)'}
            onPress={handleFindNearby}
          />

          {/* Report Accident */}
          <ActionRow
            icon="📋"
            title={tr.reportAccident}
            subtitle={tr.reportAccidentSub}
            accentColor={C.orange}
            accentDim={C.orangeDim}
            onPress={() => navigation.navigate('AccidentReport')}
          />

          {/* Witnessed Accident */}
          <ActionRow
            icon="🚨"
            title={tr.witnessedAccident}
            subtitle={tr.witnessedAccidentSub}
            accentColor={C.red}
            accentDim={C.redDim}
            onPress={() => navigation.navigate('Bystander')}
          />

          <View style={{ height: 100 }} />

        </Animated.ScrollView>

        {/* ── Start Drive Button (fixed bottom) ── */}
        <View style={s.bottomBar}>
          <Pressable
            style={[s.startBtn, loading && { opacity: 0.5 }]}
            onPress={handleStartDrive}
            disabled={loading}
          >
            <Text style={s.startBtnTxt}>{loading ? tr.starting : tr.startDrive}</Text>
          </Pressable>
        </View>

      </SafeAreaView>
    </View>
  );
}

// ─── Reference-style action row ───────────────────────────────────────────────
function ActionRow({ icon, title, subtitle, accentColor, accentDim, onPress, showArrow = true }) {
  return (
    <Pressable
      style={[s.actionRow, { borderColor: accentColor, backgroundColor: accentDim }]}
      onPress={onPress}
    >
      <View style={[s.actionIconWrap, { backgroundColor: `${accentColor}22` }]}>
        <Text style={s.actionIcon}>{icon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.actionTitle, { color: accentColor }]}>{title}</Text>
        <Text style={s.actionSub}>{subtitle}</Text>
      </View>
      {showArrow && <Text style={[s.actionArrow, { color: accentColor }]}>›</Text>}
    </Pressable>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: C.bg },
  safe:   { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  headerLeft: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: C.card, alignItems: 'center', justifyContent: 'center',
  },
  headerLogo:    { fontSize: 18 },
  headerTitle:   { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: C.white, letterSpacing: 0.5 },
  headerBtn:     { width: 36, height: 36, borderRadius: 18, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  headerBtnIcon: { fontSize: 16 },

  heroCard: {
    backgroundColor: C.card, borderRadius: 20, overflow: 'hidden',
    marginBottom: 12, borderWidth: 1, borderColor: C.border,
  },
  heroImg:       { width: '100%', height: 190 },
  heroBottom:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  heroPlate:     { fontSize: 17, fontWeight: '700', color: C.white, letterSpacing: 1.5 },
  heroChangeBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: C.grey3 },
  heroChangeTxt: { fontSize: 12, fontWeight: '600', color: C.grey1 },

  statsRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.card, borderRadius: 16,
    paddingVertical: 18, marginBottom: 12,
    borderWidth: 1, borderColor: C.border,
  },
  statBox:     { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 36, backgroundColor: C.grey3 },
  statNum:     { fontSize: 26, fontWeight: '300', color: C.white, fontVariant: ['tabular-nums'] },
  statUnit:    { fontSize: 13, fontWeight: '400', color: C.grey2 },
  statLabel:   { fontSize: 11, fontWeight: '500', color: C.grey2, marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 },

  gridRow:  { flexDirection: 'row', gap: 10, marginBottom: 10 },
  gridCard: { flex: 1, backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border },
  gridIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  gridIconTxt: { fontSize: 20 },
  gridTitle:   { fontSize: 14, fontWeight: '600', color: C.white, marginBottom: 2 },
  gridSub:     { fontSize: 12, color: C.grey2 },

  poiPanel:    { backgroundColor: C.card, borderRadius: 16, marginBottom: 12, overflow: 'hidden', borderWidth: 1, borderColor: C.border },
  poiHeader:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  poiHeaderTxt:{ fontSize: 14, fontWeight: '600', color: C.white },
  poiClose:    { fontSize: 14, color: C.grey2, padding: 4 },
  poiCenter:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 20 },
  poiMsg:      { fontSize: 13, color: C.grey1 },
  poiErr:      { fontSize: 13, color: C.red, textAlign: 'center', padding: 20 },
  poiEmpty:    { fontSize: 12, color: C.grey2, textAlign: 'center', padding: 20 },
  poiRow:      { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  poiIdx:      { fontSize: 12, fontWeight: '700', color: C.grey2, width: 20 },
  poiName:     { fontSize: 13, fontWeight: '600', color: C.white },
  poiDist:     { fontSize: 11, color: C.grey2, marginTop: 2 },
  poiMapBtn:   { width: 36, height: 36, borderRadius: 18, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  poiMapTxt:   { fontSize: 16, color: C.white },

  // ── Action rows ──
  actionRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderRadius: 16, borderWidth: 1.5,
    paddingVertical: 14, paddingHorizontal: 16,
    marginBottom: 10,
  },
  actionIconWrap: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  actionIcon:  { fontSize: 22 },
  actionTitle: { fontSize: 14, fontWeight: '800', letterSpacing: 0.2, marginBottom: 2 },
  actionSub:   { fontSize: 12, color: C.grey1, lineHeight: 16 },
  actionArrow: { fontSize: 24, fontWeight: '300', paddingLeft: 4 },

  // Bottom start button
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    paddingHorizontal: 16, paddingBottom: 28, paddingTop: 10,
    backgroundColor: C.bg,
  },
  startBtn: {
    backgroundColor: C.accent, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
  },
  startBtnTxt: { fontSize: 15, fontWeight: '800', color: C.bg, letterSpacing: 1.5 },
});
