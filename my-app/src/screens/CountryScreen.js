/**
 * CountryScreen — Step 1 of 3 onboarding.
 * User picks country + language together.
 * UI text updates live as the user switches language.
 */
import { useState, useRef, useMemo } from 'react';
import {
  FlatList, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { COLORS, RADIUS, SPACING } from '../theme';
import { COUNTRIES, COUNTRY_KEY } from '../data/countries';
import { useSession, Actions } from '../context/SessionContext';
import { getTranslations } from '../i18n/translations';

export const LANG_KEY = 'saarthi:lang';

// ─── All Supported Languages ───────────────────────────────────────────────
export const LANGUAGES = [
  { code: 'hi', label: 'हिंदी',    name: 'Hindi' },
  { code: 'en', label: 'English',  name: 'English' },
  { code: 'bn', label: 'বাংলা',    name: 'Bengali' },
  { code: 'si', label: 'සිංහල',    name: 'Sinhala' },
  { code: 'ne', label: 'नेपाली',   name: 'Nepali' },
  { code: 'dz', label: 'རྫོང་ཁ',   name: 'Dzongkha' },
  { code: 'ta', label: 'தமிழ்',    name: 'Tamil' },
  { code: 'te', label: 'తెలుగు',   name: 'Telugu' },
  { code: 'ml', label: 'മലയാളം',  name: 'Malayalam' },
  { code: 'gu', label: 'ગુજરાતી', name: 'Gujarati' },
  { code: 'mr', label: 'मराठी',    name: 'Marathi' },
  { code: 'kn', label: 'ಕನ್ನಡ',   name: 'Kannada' },
];

// Auto-suggest a language based on selected country
function suggestLang(countryCode) {
  const map = {
    IN: 'hi', BD: 'bn', LK: 'si', NP: 'ne', BT: 'dz',
  };
  return map[countryCode] ?? 'en';
}

export default function CountryScreen({ navigation }) {
  const { dispatch } = useSession();

  const [query,    setQuery]    = useState('');
  const [selected, setSelected] = useState(null);
  const [lang,     setLang]     = useState('hi');

  // Live translations — update instantly when user picks a language
  const tr = useMemo(() => getTranslations(lang), [lang]);
  const stepLabels = useMemo(() => [tr.step1, tr.step2, tr.step3], [tr]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(c =>
      c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [query]);

  const handleSelectCountry = (item) => {
    setSelected(item);
    setLang(suggestLang(item.code));
  };

  const handleContinue = async () => {
    if (!selected) return;
    await AsyncStorage.multiSet([
      [COUNTRY_KEY, selected.code],
      [LANG_KEY,    lang],
    ]);
    dispatch({ type: Actions.SET_LANGUAGE, payload: { lang } });
    navigation.navigate('EmergencyContactsSetup', { country: selected, lang });
  };

  const renderCountry = ({ item }) => {
    const isSelected = selected?.code === item.code;
    return (
      <Pressable
        style={[styles.countryCard, isSelected && styles.countryCardSelected]}
        onPress={() => handleSelectCountry(item)}
      >
        <Text style={styles.flag} allowFontScaling={false}>
          {item.flag}
        </Text>
        <Text style={[styles.countryName, isSelected && styles.countryNameSelected]} numberOfLines={1}>
          {item.name}
        </Text>
        {isSelected && <View style={styles.checkDot} />}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>

      {/* Header with step indicator */}
      <View style={styles.header}>
        <StepIndicator current={0} labels={stepLabels} />
        <Text style={styles.headerTitle}>{tr.countryTitle}</Text>
        <Text style={styles.headerSub}>{tr.countrySub}</Text>
      </View>

      {/* Country search */}
      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder={tr.searchPlaceholder}
          placeholderTextColor={COLORS.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Text style={styles.clearBtn}>✕</Text>
          </Pressable>
        )}
      </View>

      {/* Country grid */}
      <FlatList
        data={filtered}
        keyExtractor={item => item.code}
        renderItem={renderCountry}
        numColumns={2}
        columnWrapperStyle={styles.columnWrapper}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />

      {/* Language selector — shown after country is picked */}
      {selected && (
        <View style={styles.langSection}>
          <Text style={styles.langSectionTitle}>
            {tr.selectLanguage} · {selected.flag} {selected.name}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.langScroll}>
            {LANGUAGES.map(l => (
              <Pressable
                key={l.code}
                style={[styles.langChip, lang === l.code && styles.langChipActive]}
                onPress={() => setLang(l.code)}
              >
                <Text style={[styles.langLabel, lang === l.code && styles.langLabelActive]}>
                  {l.label}
                </Text>
                <Text style={[styles.langName, lang === l.code && styles.langNameActive]}>
                  {l.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Footer */}
      <View style={styles.footer}>
        {selected ? (
          <View style={styles.selectedPreview}>
            <Text style={styles.selectedFlag} allowFontScaling={false}>{selected.flag}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.selectedName}>{selected.name}</Text>
              <Text style={styles.selectedMeta}>
                🆘 {selected.emergency}  ·  🚑 {selected.ambulance}  ·  {LANGUAGES.find(l => l.code === lang)?.label ?? lang}
              </Text>
            </View>
          </View>
        ) : (
          <Text style={styles.selectHint}>{tr.selectHint}</Text>
        )}

        <Pressable
          style={[styles.continueBtn, !selected && styles.continueBtnDisabled]}
          onPress={handleContinue}
          disabled={!selected}
        >
          <Text style={[styles.continueBtnText, !selected && styles.continueBtnTextDisabled]}>
            {tr.nextBtn}
          </Text>
        </Pressable>
      </View>

    </SafeAreaView>
  );
}

// ─── Shared step indicator component ─────────────────────────────────────────
export function StepIndicator({ current, labels }) {
  return (
    <View style={si.row}>
      {labels.map((label, i) => (
        <View key={i} style={si.item}>
          <View style={[si.dot, i <= current && si.dotActive]}>
            <Text style={[si.num, i <= current && si.numActive]}>{i + 1}</Text>
          </View>
          <Text style={[si.label, i <= current && si.labelActive]} numberOfLines={1}>
            {label}
          </Text>
          {i < labels.length - 1 && <View style={[si.line, i < current && si.lineActive]} />}
        </View>
      ))}
    </View>
  );
}

const si = StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.md },
  item:  { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  dot: {
    width: 26, height: 26, borderRadius: 13, flexShrink: 0,
    backgroundColor: COLORS.surface, borderWidth: 2, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center',
  },
  dotActive:  { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  num:        { fontSize: 11, fontWeight: '800', color: COLORS.textMuted },
  numActive:  { color: COLORS.white },
  label:      { fontSize: 9, color: COLORS.textMuted, fontWeight: '600', marginLeft: 3, flexShrink: 1 },
  labelActive:{ color: COLORS.brand },
  line:       { width: 16, height: 2, backgroundColor: COLORS.border, marginHorizontal: 3, flexShrink: 0 },
  lineActive: { backgroundColor: COLORS.brand },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },

  header: {
    backgroundColor: COLORS.surfaceElevated,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: SPACING.md,
  },
  headerTitle: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 2 },
  headerSub:   { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18 },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    margin: SPACING.md,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.full,
    borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: SPACING.md, paddingVertical: 10,
  },
  searchIcon:  { fontSize: 15 },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.textPrimary },
  clearBtn:    { fontSize: 13, color: COLORS.textMuted },

  listContent:   { paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm },
  columnWrapper: { justifyContent: 'space-between', marginBottom: SPACING.sm },

  // ── Country card ──────────────────────────────────────────────────────────
  countryCard: {
    width: '48.5%',
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5, borderColor: COLORS.border,
    paddingVertical: 12, paddingHorizontal: SPACING.sm,
  },
  countryCardSelected: { borderColor: COLORS.brand, backgroundColor: COLORS.brandDim },
  // Explicit color ensures letter-code fallback is visible on dark background (Android)
  flag: {
    fontSize: 24, flexShrink: 0, minWidth: 32, textAlign: 'center',
    color: COLORS.textPrimary,
  },
  countryName:         { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  countryNameSelected: { color: COLORS.brand, fontWeight: '700' },
  checkDot:            { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.brand },

  // Language
  langSection: {
    borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingTop: SPACING.sm, paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.surfaceElevated,
  },
  langSectionTitle: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 0.5, marginBottom: SPACING.sm },
  langScroll:       { flexGrow: 0 },
  langChip: {
    alignItems: 'center', marginRight: SPACING.sm,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1.5, borderColor: COLORS.border,
    paddingVertical: 8, paddingHorizontal: 14,
    marginBottom: SPACING.sm,
  },
  langChipActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandDim },
  langLabel:      { fontSize: 16, fontWeight: '700', color: COLORS.textSecondary },
  langLabelActive:{ color: COLORS.brand },
  langName:       { fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  langNameActive: { color: COLORS.brand },

  // Footer
  footer: {
    borderTopWidth: 1, borderTopColor: COLORS.border,
    padding: SPACING.md, gap: SPACING.sm,
    backgroundColor: COLORS.surfaceElevated,
  },
  selectedPreview: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.brand, padding: SPACING.sm,
  },
  selectedFlag:  { fontSize: 26, minWidth: 32, textAlign: 'center', color: COLORS.textPrimary },
  selectedName:  { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  selectedMeta:  { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  selectHint:    { fontSize: 13, color: COLORS.textMuted, textAlign: 'center' },

  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brand,
    borderRadius: RADIUS.full,
    paddingVertical: 15,
    borderWidth: 1.5,
    borderColor: COLORS.brand,
  },
  continueBtnDisabled: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
  },
  continueBtnText: {
    fontSize: 15, fontWeight: '800', color: COLORS.white, letterSpacing: 0.3,
  },
  continueBtnTextDisabled: {
    color: COLORS.textMuted,
  },
});
