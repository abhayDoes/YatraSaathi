/**
 * WelcomeScreen — first screen the user sees on every app open.
 *
 * Shows animated branding, then after the splash duration routes to:
 *   - CountryScreen  (new user — onboarding not done)
 *   - Dashboard      (returning user)
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { COLORS, RADIUS, SPACING } from '../theme';
import { ONBOARDING_DONE_KEY } from '../data/countries';

const SPLASH_DURATION_MS = 2600;

// Feature highlights that cycle during the splash
const FEATURES = [
  { icon: '🎙', text: 'AI voice fatigue detection' },
  { icon: '📡', text: 'Real-time DangerBubble alerts' },
  { icon: '🚨', text: 'Crash detection & SOS' },
  { icon: '🌍', text: 'Works in 25+ countries' },
];

export default function WelcomeScreen({ navigation }) {
  // ── Animations ──────────────────────────────────────────────────────────────
  const logoScale   = useRef(new Animated.Value(0.4)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const titleY      = useRef(new Animated.Value(30)).current;
  const titleOp     = useRef(new Animated.Value(0)).current;
  const taglineOp   = useRef(new Animated.Value(0)).current;
  const featuresOp  = useRef(new Animated.Value(0)).current;


  useEffect(() => {
    // Entrance sequence
    Animated.sequence([
      // Logo pops in
      Animated.parallel([
        Animated.spring(logoScale,   { toValue: 1, useNativeDriver: true, tension: 80, friction: 7 }),
        Animated.timing(logoOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
      // Title slides up
      Animated.parallel([
        Animated.timing(titleY,  { toValue: 0, duration: 380, useNativeDriver: true, easing: Easing.out(Easing.quad) }),
        Animated.timing(titleOp, { toValue: 1, duration: 380, useNativeDriver: true }),
      ]),
      // Tagline fades in
      Animated.timing(taglineOp, { toValue: 1, duration: 320, useNativeDriver: true }),
      // Feature list fades in
      Animated.timing(featuresOp, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();



    // Route after splash duration
    const timer = setTimeout(async () => {
      const done = await AsyncStorage.getItem(ONBOARDING_DONE_KEY).catch(() => null);
      navigation.replace(done === 'true' ? 'Dashboard' : 'Country');
    }, SPLASH_DURATION_MS);

    return () => clearTimeout(timer);
  }, []);



  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>

        {/* Top spacer */}
        <View style={{ flex: 1 }} />

        {/* Logo */}
        <Animated.View style={[
          styles.logoWrap,
          {
            opacity:   logoOpacity,
            transform: [{ scale: logoScale }],
          },
        ]}>
          <Text style={styles.logoEmoji}>🛡</Text>
        </Animated.View>

        {/* App name */}
        <Animated.Text style={[styles.appName, { opacity: titleOp, transform: [{ translateY: titleY }] }]}>
          Saarthi AI
        </Animated.Text>

        {/* Tagline */}
        <Animated.Text style={[styles.tagline, { opacity: taglineOp }]}>
          आपका सह-चालक, हमेशा जागता हुआ।
        </Animated.Text>
        <Animated.Text style={[styles.taglineEn, { opacity: taglineOp }]}>
          Your co-driver, always awake.
        </Animated.Text>

        {/* Divider */}
        <Animated.View style={[styles.divider, { opacity: featuresOp }]} />

        {/* Feature highlights */}
        <Animated.View style={[styles.featureList, { opacity: featuresOp }]}>
          {FEATURES.map((f, i) => (
            <View key={i} style={styles.featureRow}>
              <Text style={styles.featureIcon}>{f.icon}</Text>
              <Text style={styles.featureText}>{f.text}</Text>
            </View>
          ))}
        </Animated.View>

        {/* Bottom spacer */}
        <View style={{ flex: 1.5 }} />

        {/* Loading dots */}
        <Animated.View style={[styles.dotsRow, { opacity: featuresOp }]}>
          {[0, 1, 2].map(i => <LoadingDot key={i} delay={i * 200} />)}
        </Animated.View>

        <Text style={styles.version}>v1.0  ·  YatraSaathi</Text>

      </View>
    </SafeAreaView>
  );
}

function LoadingDot({ delay }) {
  const opacity = useRef(new Animated.Value(0.2)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(opacity, { toValue: 1,   duration: 400, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.2, duration: 400, useNativeDriver: true }),
      ]),
    ).start();
  }, []);

  return <Animated.View style={[styles.dot, { opacity }]} />;
}

const styles = StyleSheet.create({
  safe:      { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, alignItems: 'center', paddingHorizontal: SPACING.lg },

  // Logo
  logoWrap: {
    width: 120, height: 120, borderRadius: RADIUS.xl,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1.5, borderColor: COLORS.brand,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: SPACING.lg,
    shadowColor: COLORS.brand,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 24, shadowOpacity: 0.65, elevation: 12,
  },
  logoEmoji: { fontSize: 56 },

  // Text
  appName: {
    fontSize: 38, fontWeight: '900', color: COLORS.textPrimary,
    letterSpacing: -1, marginBottom: SPACING.sm,
  },
  tagline: {
    fontSize: 16, color: COLORS.brand, fontWeight: '600',
    textAlign: 'center', marginBottom: 4,
  },
  taglineEn: {
    fontSize: 13, color: COLORS.textMuted,
    textAlign: 'center', marginBottom: SPACING.xl,
  },

  // Divider
  divider: {
    width: 48, height: 2, borderRadius: 1,
    backgroundColor: COLORS.brand, marginBottom: SPACING.xl,
  },

  // Features
  featureList: { width: '100%', gap: SPACING.sm },
  featureRow:  {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 12, paddingHorizontal: SPACING.md,
  },
  featureIcon: { fontSize: 20, width: 28 },
  featureText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },

  // Loading dots
  dotsRow: { flexDirection: 'row', gap: 8, marginBottom: SPACING.md },
  dot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: COLORS.brand,
  },

  version: { fontSize: 11, color: COLORS.textMuted, marginBottom: SPACING.lg },
});
