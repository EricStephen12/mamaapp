import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
  preferencesStore,
  SUPPORTED_COUNTRIES,
  BodyGoal,
  BODY_GOAL_CONFIG,
  FREE_GOAL_ID,
  isProOnlyGoal,
} from '../../services/preferencesStore';
import { pantryService } from '../../services/api/pantryService';
import { getCurrentTimeOfDay, rollService } from '../../services/api/rollService';
import { livingMamaService } from '../../services/livingMamaService';
import { KitchenAtmosphere } from '../../components/signature/KitchenAtmosphere';
import { MamaCharacter } from '../../components/common/MamaCharacter';
import { MamaPaywallModal } from '../../components/common/MamaPaywallModal';
import { playRevealThudHaptics } from '../../utils/mamaHaptics';

type Props = NativeStackScreenProps<RootStackParamList, 'MakeItYours'>;

function detectDefaultCountryId(fallback?: string): string {
  if (fallback && SUPPORTED_COUNTRIES.some((c) => c.id === fallback)) {
    return fallback;
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (/Lagos/i.test(tz)) return 'NG';
    if (/Accra/i.test(tz)) return 'GH';
    if (/Nairobi/i.test(tz)) return 'KE';
    if (/Johannesburg/i.test(tz)) return 'ZA';
    if (/Douala/i.test(tz)) return 'CM';
    if (/Dakar/i.test(tz)) return 'SN';
    if (/Abidjan/i.test(tz)) return 'CI';
    if (/Dar_es_Salaam/i.test(tz)) return 'TZ';
    if (/Kampala/i.test(tz)) return 'UG';
    if (/Kigali/i.test(tz)) return 'RW';
    if (/Addis_Ababa/i.test(tz)) return 'ET';
    if (/Cairo/i.test(tz)) return 'EG';
    if (/Casablanca/i.test(tz)) return 'MA';
    if (/Dublin/i.test(tz)) return 'IE';
    if (/Paris/i.test(tz)) return 'FR';
    if (/Berlin/i.test(tz)) return 'DE';
    if (/Amsterdam/i.test(tz)) return 'NL';
    if (/Madrid/i.test(tz)) return 'ES';
    if (/Rome/i.test(tz)) return 'IT';
    if (/Lisbon/i.test(tz)) return 'PT';
    if (/Dubai/i.test(tz)) return 'AE';
    if (/Riyadh/i.test(tz)) return 'SA';
    if (/Kolkata|Calcutta/i.test(tz)) return 'IN';
    if (/Jamaica/i.test(tz)) return 'JM';
    if (/Sao_Paulo|Recife|Bahia/i.test(tz)) return 'BR';
    if (/London/i.test(tz)) return 'GB';
    if (/Sydney|Melbourne|Brisbane|Perth/i.test(tz)) return 'AU';
    if (/Toronto|Vancouver|Montreal/i.test(tz)) return 'CA';
    if (/Europe\//i.test(tz)) return 'FR';
    if (/America\//i.test(tz)) return 'US';
  } catch {}
  return 'NG';
}

const GOAL_ROWS: {
  id: BodyGoal;
  title: string;
  note: string;
}[] = [
  { id: 'balanced', title: 'Daily energy', note: 'Steady meals with zero crash' },
  { id: 'muscle_gym', title: 'Build muscle', note: 'High protein recovery meals' },
  { id: 'curves_glutes', title: 'Curves & hips', note: 'Protein paired with slow carbs' },
  { id: 'reduce_weight', title: 'Slim & debloat', note: 'Light, filling, high-satiety plates' },
  { id: 'clear_skin', title: 'Clear skin', note: 'Omega-rich fish, greens, low grease' },
  { id: 'add_weight', title: 'Clean bulk', note: 'Dense real-food calories' },
];

const LOVE_ITEMS = [
  'Eggs',
  'Chicken',
  'Fish',
  'Rice',
  'Plantain',
  'Oats',
  'Beans',
  'Greens',
  'Sweet Potato',
  'Avocado',
];

const SKIP_ITEMS = [
  { id: 'dairy-free', label: 'Dairy' },
  { id: 'halal', label: 'Non-halal' },
  { id: 'no-pork', label: 'Pork' },
  { id: 'vegetarian', label: 'Meat' },
  { id: 'gluten-free', label: 'Gluten' },
  { id: 'low-spice', label: 'Heavy pepper' },
];

export const MakeItYours: React.FC<Props> = ({ navigation }) => {
  const existingPass = preferencesStore.getKitchenPass();
  const [step, setStep] = useState<1 | 2>(1);
  const [isPro, setIsPro] = useState<boolean>(preferencesStore.isMamaPlus());
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<BodyGoal>(
    preferencesStore.isMamaPlus() && existingPass.bodyGoal ? existingPass.bodyGoal : FREE_GOAL_ID
  );
  const [selectedCountryId, setSelectedCountryId] = useState<string>(() =>
    detectDefaultCountryId(existingPass.country)
  );
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedStaples, setSelectedStaples] = useState<string[]>([
    'Eggs',
    'Chicken',
    'Fish',
  ]);
  const [selectedDiets, setSelectedDiets] = useState<string[]>(
    existingPass.dietaryRestrictions?.filter((d) => d !== 'none') || []
  );

  const stepFade = useRef(new Animated.Value(1)).current;
  const stepY = useRef(new Animated.Value(0)).current;
  const hasLaunchedRef = useRef(false);
  const selectedCountry =
    SUPPORTED_COUNTRIES.find((c) => c.id === selectedCountryId) || SUPPORTED_COUNTRIES[0];

  const transitionToStep = (nextStep: 1 | 2) => {
    Animated.timing(stepFade, {
      toValue: 0,
      duration: 120,
      useNativeDriver: true,
    }).start(() => {
      setStep(nextStep);
      stepY.setValue(12);
      Animated.parallel([
        Animated.timing(stepFade, {
          toValue: 1,
          duration: 210,
          useNativeDriver: true,
        }),
        Animated.spring(stepY, {
          toValue: 0,
          damping: 20,
          stiffness: 180,
          useNativeDriver: true,
        }),
      ]).start();
    });
  };

  const finishOnboarding = useCallback(
    (overrideGoal?: BodyGoal) => {
      if (hasLaunchedRef.current) return;
      hasLaunchedRef.current = true;
      playRevealThudHaptics();

      const requestedGoal = overrideGoal || selectedGoal;
      const finalGoal: BodyGoal =
        isPro || !isProOnlyGoal(requestedGoal) ? requestedGoal : FREE_GOAL_ID;
      const goalCfg = BODY_GOAL_CONFIG[finalGoal] || BODY_GOAL_CONFIG.balanced;
      const staples = selectedStaples.length > 0 ? selectedStaples : ['Eggs', 'Chicken', 'Fish'];

      livingMamaService.setEatingMode('home');
      rollService.resetForRegionChange();
      pantryService
        .syncItems(staples.map((name) => ({ name, category: 'pantryStaples' })))
        .catch(() => {});

      preferencesStore.updateCountryAndCurrency(selectedCountryId, undefined, undefined, true);
      preferencesStore.updateKitchenPass({
        bodyGoal: finalGoal,
        bodyGoalLabel: goalCfg.label,
        dietaryRestrictions: selectedDiets,
        hasCompletedOnboarding: true,
      });
      preferencesStore.completeOnboarding();

      navigation.replace('YourDailyEdit');
    },
    [selectedGoal, isPro, selectedCountryId, selectedStaples, selectedDiets, navigation]
  );

  const handlePickGoal = (goalId: BodyGoal) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!isPro && isProOnlyGoal(goalId)) {
      const label = GOAL_ROWS.find((r) => r.id === goalId)?.title || 'Goal';
      setPaywallReason(
        `${label} meal plans are part of Mama Dish Pro. Daily energy stays free forever.`
      );
      return;
    }
    setSelectedGoal(goalId);
    transitionToStep(2);
  };

  const toggleStaple = (item: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedStaples((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleDiet = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedDiets((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const filteredCountries = SUPPORTED_COUNTRIES.filter((c) =>
    c.name.toLowerCase().includes(countrySearch.trim().toLowerCase())
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="dark" />
      <KitchenAtmosphere period={getCurrentTimeOfDay()} />

      {/* Calm Warm Editorial Header */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          {step === 2 ? (
            <TouchableOpacity
              style={styles.iconCircle}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                transitionToStep(1);
              }}
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          ) : (
            <Text style={styles.brandMark}>mama</Text>
          )}

          <TouchableOpacity
            style={styles.countryPill}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setShowCountryPicker((p) => !p);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="location-outline" size={12.5} color={colors.primary} />
            <Text style={styles.countryPillText}>{selectedCountry.name}</Text>
            <Ionicons name="chevron-down" size={12} color={colors.text.secondary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => finishOnboarding()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Hairline Progress Indicator */}
      <View style={styles.progressTrackWrap}>
        <View style={[styles.progressTrackFill, { width: step === 1 ? '50%' : '100%' }]} />
      </View>

      {/* Searchable Country Drawer */}
      {showCountryPicker ? (
        <View style={styles.countryDrawer}>
          <TextInput
            style={styles.countrySearchInput}
            value={countrySearch}
            onChangeText={setCountrySearch}
            placeholder="Find your country..."
            placeholderTextColor={colors.text.muted}
            autoCorrect={false}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.countryStripContent}
          >
            {filteredCountries.map((c) => {
              const active = c.id === selectedCountryId;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.countryOption, active && styles.countryOptionActive]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedCountryId(c.id);
                    setShowCountryPicker(false);
                    setCountrySearch('');
                  }}
                >
                  <Text
                    style={[
                      styles.countryOptionText,
                      active && styles.countryOptionTextActive,
                    ]}
                  >
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={{
            gap: 24,
            opacity: stepFade,
            transform: [{ translateY: stepY }],
          }}
        >
          {/* Editorial Greeting with Live Mama Anchor */}
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.headline}>
                {step === 1 ? 'What are we eating for?' : 'Any foods to keep or skip?'}
              </Text>
              <Text style={styles.subhead}>
                {step === 1
                  ? 'Pick one — cook or order out for your goal in 10s.'
                  : 'Optional. Keeps every pick spot-on.'}
              </Text>
            </View>
            <View style={styles.mamaAnchor}>
              <MamaCharacter
                pose={step === 1 ? 'welcoming' : 'delighted'}
                size={60}
                isSpeaking={false}
                hideArms
              />
            </View>
          </View>

          {step === 1 ? (
            /* Tactile Printed-Menu Paper Card (warm, calm, unmistakably Mama) */
            <View style={styles.menuCard}>
              {GOAL_ROWS.map((row, idx) => {
                const locked = !isPro && isProOnlyGoal(row.id);
                const selected = !locked && row.id === selectedGoal;
                const isLast = idx === GOAL_ROWS.length - 1;
                return (
                  <TouchableOpacity
                    key={row.id}
                    style={[
                      styles.menuRow,
                      !isLast && styles.menuRowDivider,
                      selected && styles.menuRowSelected,
                      locked && { opacity: 0.78 },
                    ]}
                    onPress={() => handlePickGoal(row.id)}
                    activeOpacity={0.78}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.rowTitle, selected && styles.rowTitleSelected]}>
                        {row.title}
                      </Text>
                      <Text style={styles.rowNote}>{row.note}</Text>
                    </View>
                    <View
                      style={[
                        styles.rowArrowCircle,
                        selected && styles.rowArrowCircleSelected,
                      ]}
                    >
                      <Ionicons
                        name={locked ? 'lock-closed' : selected ? 'checkmark' : 'arrow-forward'}
                        size={locked ? 13 : 15}
                        color={selected ? '#FFFFFF' : colors.primary}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.stepTwoCard}>
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionHeading}>Keep around</Text>
                <View style={styles.inlineWrap}>
                  {LOVE_ITEMS.map((item) => {
                    const active = selectedStaples.includes(item);
                    return (
                      <TouchableOpacity
                        key={item}
                        style={[styles.chip, active && styles.chipOn]}
                        onPress={() => toggleStaple(item)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextOn]}>
                          {item}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.sectionDivider} />

              <View style={styles.sectionBlock}>
                <Text style={styles.sectionHeading}>Skip completely</Text>
                <View style={styles.inlineWrap}>
                  {SKIP_ITEMS.map((d) => {
                    const active = selectedDiets.includes(d.id);
                    return (
                      <TouchableOpacity
                        key={d.id}
                        style={[styles.chip, active && styles.chipSkip]}
                        onPress={() => toggleDiet(d.id)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextOn]}>
                          {d.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          )}
        </Animated.View>
      </ScrollView>

      {step === 2 ? (
        <View style={styles.footerWrap}>
          <TouchableOpacity
            style={styles.startBtn}
            onPress={() => finishOnboarding()}
            activeOpacity={0.88}
          >
            <Text style={styles.startBtnText}>Watch my feed</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : null}

      <MamaPaywallModal
        visible={Boolean(paywallReason)}
        reasonLabel={paywallReason || undefined}
        onClose={() => setPaywallReason(null)}
        onSubscribed={() => {
          setIsPro(true);
          setPaywallReason(null);
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8F5EF',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    fontSize: 23,
    fontFamily: typography.fontFamily.serif,
    fontWeight: '700',
    color: colors.text.primary,
    letterSpacing: -0.6,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.09)',
  },
  countryPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text.primary,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.secondary,
  },
  progressTrackWrap: {
    height: 2.5,
    marginHorizontal: 20,
    borderRadius: 2,
    backgroundColor: 'rgba(36, 40, 32, 0.08)',
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressTrackFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  countryDrawer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 8,
  },
  countrySearchInput: {
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.1)',
    color: colors.text.primary,
    fontSize: 13.5,
  },
  countryStripContent: {
    gap: 7,
  },
  countryOption: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.09)',
  },
  countryOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  countryOptionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.text.primary,
  },
  countryOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  mamaAnchor: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#58673A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#242820',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 6,
  },
  headline: {
    fontSize: 31,
    fontFamily: typography.fontFamily.serif,
    fontWeight: '700',
    color: colors.text.primary,
    letterSpacing: -0.6,
    lineHeight: 36,
  },
  subhead: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text.secondary,
    lineHeight: 20,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
    paddingHorizontal: 18,
    paddingVertical: 4,
    shadowColor: '#242820',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  menuRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(36, 40, 32, 0.09)',
  },
  menuRowSelected: {
    backgroundColor: 'rgba(88, 103, 58, 0.06)',
    marginHorizontal: -12,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  rowTitle: {
    fontSize: 18,
    fontFamily: typography.fontFamily.serif,
    fontWeight: '600',
    color: colors.text.primary,
    letterSpacing: -0.2,
  },
  rowTitleSelected: {
    color: colors.primary,
  },
  rowNote: {
    fontSize: 12.5,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  rowArrowCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(88, 103, 58, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowArrowCircleSelected: {
    backgroundColor: colors.primary,
  },
  stepTwoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
    padding: 18,
    gap: 18,
    shadowColor: '#242820',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  sectionBlock: {
    gap: 11,
  },
  sectionDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(36, 40, 32, 0.09)',
  },
  sectionHeading: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.2,
  },
  inlineWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: 'rgba(36, 40, 32, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.08)',
  },
  chipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipSkip: {
    backgroundColor: '#2B3126',
    borderColor: '#2B3126',
  },
  chipText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.text.primary,
  },
  chipTextOn: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  footerWrap: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  startBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  startBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
});

export default MakeItYours;
