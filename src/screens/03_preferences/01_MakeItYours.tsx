import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import {
  preferencesStore,
  SUPPORTED_COUNTRIES,
  BodyGoal,
  BODY_GOAL_CONFIG,
} from '../../services/preferencesStore';
import { pantryService } from '../../services/api/pantryService';
import { getCurrentTimeOfDay, rollService } from '../../services/api/rollService';
import { KitchenAtmosphere } from '../../components/signature/KitchenAtmosphere';
import { livingMamaService, EatingMode } from '../../services/livingMamaService';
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
    if (/London/i.test(tz)) return 'GB';
    if (/Sydney|Melbourne|Brisbane|Perth/i.test(tz)) return 'AU';
    if (/Toronto|Vancouver|Montreal/i.test(tz)) return 'CA';
    if (/Europe\//i.test(tz)) return 'EU';
    if (/America\//i.test(tz)) return 'US';
  } catch {}
  return 'NG';
}

const GOAL_CARDS: {
  id: BodyGoal;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'muscle_gym', title: 'Gym Muscle', subtitle: 'High protein recovery', icon: 'barbell-outline' },
  { id: 'curves_glutes', title: 'Curves & Hips', subtitle: 'Protein + clean carbs', icon: 'body-outline' },
  { id: 'reduce_weight', title: 'Slim & Debloat', subtitle: 'Light, lean & filling', icon: 'leaf-outline' },
  { id: 'clear_skin', title: 'Clear Skin', subtitle: 'Low-oil glow whole foods', icon: 'water-outline' },
  { id: 'add_weight', title: 'Clean Bulk', subtitle: 'Dense real-food calories', icon: 'flame-outline' },
  { id: 'balanced', title: 'Daily Energy', subtitle: 'Steady all-day fuel', icon: 'fitness-outline' },
];

const EATING_MODES: {
  id: EatingMode | 'both';
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: 'home',
    title: 'Mostly Cooking',
    subtitle: 'Simple home meals & quick recipes',
    icon: 'restaurant-outline',
  },
  {
    id: 'outside',
    title: 'Mostly Buying Out',
    subtitle: 'Smart street & restaurant picks',
    icon: 'bag-handle-outline',
  },
  {
    id: 'both',
    title: 'A Mix of Both',
    subtitle: 'Switch Home / Buying Out anytime',
    icon: 'swap-horizontal-outline',
  },
];

const QUICK_STAPLES = [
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

const QUICK_DIET_SKIPS = [
  { id: 'dairy-free', label: 'No Dairy' },
  { id: 'halal', label: 'Halal' },
  { id: 'no-pork', label: 'No Pork' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'gluten-free', label: 'Gluten-Free' },
  { id: 'low-spice', label: 'Less Pepper' },
];

export const MakeItYours: React.FC<Props> = ({ navigation }) => {
  const existingPass = preferencesStore.getKitchenPass();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedGoal, setSelectedGoal] = useState<BodyGoal>(
    existingPass.bodyGoal || 'muscle_gym'
  );
  const [selectedMode, setSelectedMode] = useState<EatingMode | 'both'>('home');
  const [selectedCountryId, setSelectedCountryId] = useState<string>(() =>
    detectDefaultCountryId(existingPass.country)
  );
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [selectedStaples, setSelectedStaples] = useState<string[]>([
    'Eggs',
    'Chicken',
    'Fish',
  ]);
  const [selectedDiets, setSelectedDiets] = useState<string[]>(
    existingPass.dietaryRestrictions?.filter((d) => d !== 'none') || []
  );

  const hasLaunchedRef = useRef(false);
  const selectedCountry =
    SUPPORTED_COUNTRIES.find((c) => c.id === selectedCountryId) || SUPPORTED_COUNTRIES[0];

  const finishOnboarding = useCallback(
    (overrides?: { goal?: BodyGoal; mode?: EatingMode | 'both' }) => {
      if (hasLaunchedRef.current) return;
      hasLaunchedRef.current = true;
      playRevealThudHaptics();

      const finalGoal = overrides?.goal || selectedGoal;
      const finalModeChoice = overrides?.mode || selectedMode;
      const effectiveMode: EatingMode = finalModeChoice === 'outside' ? 'outside' : 'home';
      const goalCfg = BODY_GOAL_CONFIG[finalGoal] || BODY_GOAL_CONFIG.balanced;
      const staples = selectedStaples.length > 0 ? selectedStaples : ['Eggs', 'Chicken', 'Fish'];

      livingMamaService.setEatingMode(effectiveMode);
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
    [selectedGoal, selectedMode, selectedCountryId, selectedStaples, selectedDiets, navigation]
  );

  const handlePickGoal = (goalId: BodyGoal) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSelectedGoal(goalId);
    setStep(2);
  };

  const handlePickMode = (mode: EatingMode | 'both') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSelectedMode(mode);
    setStep(3);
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="dark" />
      <KitchenAtmosphere period={getCurrentTimeOfDay()} />

      {/* Minimal TikTok-style Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          {step > 1 ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setStep((s) => (s === 3 ? 2 : 1));
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 34 }} />
          )}

          <TouchableOpacity
            style={styles.countryPill}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setShowCountryPicker((p) => !p);
            }}
          >
            <Ionicons name="globe-outline" size={13} color={colors.primary} />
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

      {/* Progress Bar */}
      <View style={styles.progressTrackWrap}>
        <View style={[styles.progressTrackFill, { width: `${(step / 3) * 100}%` }]} />
      </View>

      {showCountryPicker ? (
        <View style={styles.countryStripWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.countryStripContent}
          >
            {SUPPORTED_COUNTRIES.filter((c) => c.id !== 'custom').map((c) => {
              const active = c.id === selectedCountryId;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.countryOption, active && styles.countryOptionActive]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedCountryId(c.id);
                    setShowCountryPicker(false);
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
        {step === 1 ? (
          <View style={styles.stepWrap}>
            <Text style={styles.stepEyebrow}>STEP 1 OF 3</Text>
            <Text style={styles.headline}>Pick your food goal</Text>
            <Text style={styles.subhead}>
              Your feed tunes immediately to what you tap.
            </Text>

            <View style={styles.goalGrid}>
              {GOAL_CARDS.map((card) => {
                const selected = card.id === selectedGoal;
                return (
                  <TouchableOpacity
                    key={card.id}
                    style={[styles.goalCard, selected && styles.goalCardSelected]}
                    onPress={() => handlePickGoal(card.id)}
                    activeOpacity={0.82}
                  >
                    <View
                      style={[
                        styles.goalIconWrap,
                        selected && styles.goalIconWrapSelected,
                      ]}
                    >
                      <Ionicons
                        name={card.icon}
                        size={20}
                        color={selected ? '#FFFFFF' : colors.primary}
                      />
                    </View>
                    <Text
                      style={[
                        styles.goalCardTitle,
                        selected && styles.goalCardTitleSelected,
                      ]}
                    >
                      {card.title}
                    </Text>
                    <Text
                      style={[
                        styles.goalCardSub,
                        selected && styles.goalCardSubSelected,
                      ]}
                    >
                      {card.subtitle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : step === 2 ? (
          <View style={styles.stepWrap}>
            <Text style={styles.stepEyebrow}>STEP 2 OF 3</Text>
            <Text style={styles.headline}>How do you usually eat?</Text>
            <Text style={styles.subhead}>
              We’ll show real meals that match your day. You can switch anytime.
            </Text>

            <View style={styles.modeList}>
              {EATING_MODES.map((opt) => {
                const selected = opt.id === selectedMode;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.modeCard, selected && styles.modeCardSelected]}
                    onPress={() => handlePickMode(opt.id)}
                    activeOpacity={0.84}
                  >
                    <View
                      style={[
                        styles.modeIconCircle,
                        selected && styles.modeIconCircleSelected,
                      ]}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={22}
                        color={selected ? '#FFFFFF' : colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.modeTitle}>{opt.title}</Text>
                      <Text style={styles.modeSub}>{opt.subtitle}</Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={colors.text.secondary}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.stepWrap}>
            <Text style={styles.stepEyebrow}>STEP 3 OF 3 · OPTIONAL</Text>
            <Text style={styles.headline}>Foods you love or skip</Text>
            <Text style={styles.subhead}>
              Quick tap so we never show foods you don’t eat.
            </Text>

            <Text style={styles.groupLabel}>Foods you usually eat</Text>
            <View style={styles.chipsWrap}>
              {QUICK_STAPLES.map((item) => {
                const active = selectedStaples.includes(item);
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => toggleStaple(item)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.groupLabel, { marginTop: 14 }]}>Anything to skip?</Text>
            <View style={styles.chipsWrap}>
              {QUICK_DIET_SKIPS.map((d) => {
                const active = selectedDiets.includes(d.id);
                return (
                  <TouchableOpacity
                    key={d.id}
                    style={[styles.chip, active && styles.chipSkipActive]}
                    onPress={() => toggleDiet(d.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {d.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom CTA on Step 3 (Steps 1 & 2 auto-advance on 1 tap!) */}
      {step === 3 ? (
        <View style={styles.footerWrap}>
          <TouchableOpacity
            style={styles.startBtn}
            onPress={() => finishOnboarding()}
            activeOpacity={0.88}
          >
            <Text style={styles.startBtnText}>Start Watching</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : null}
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
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(36, 40, 32, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
    height: 3,
    marginHorizontal: 18,
    borderRadius: 2,
    backgroundColor: 'rgba(36, 40, 32, 0.1)',
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressTrackFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  countryStripWrap: {
    paddingVertical: 6,
  },
  countryStripContent: {
    paddingHorizontal: 18,
    gap: 8,
  },
  countryOption: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.1)',
  },
  countryOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  countryOptionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text.primary,
  },
  countryOptionTextActive: {
    color: '#FFFFFF',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
  },
  stepWrap: {
    gap: 8,
  },
  stepEyebrow: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.8,
  },
  headline: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.text.primary,
    letterSpacing: -0.6,
  },
  subhead: {
    fontSize: 14.5,
    fontWeight: '500',
    color: colors.text.secondary,
    marginBottom: 14,
    lineHeight: 20,
  },
  goalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 11,
  },
  goalCard: {
    width: '48.2%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 15,
    gap: 7,
    borderWidth: 1.5,
    borderColor: 'rgba(36, 40, 32, 0.08)',
  },
  goalCardSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  goalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(88, 103, 58, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalIconWrapSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  goalCardTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.text.primary,
  },
  goalCardTitleSelected: {
    color: '#FFFFFF',
  },
  goalCardSub: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  goalCardSubSelected: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  modeList: {
    gap: 11,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(36, 40, 32, 0.08)',
  },
  modeCardSelected: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(88, 103, 58, 0.06)',
  },
  modeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(88, 103, 58, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeIconCircleSelected: {
    backgroundColor: colors.primary,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text.primary,
  },
  modeSub: {
    fontSize: 12.5,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  groupLabel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.12)',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipSkipActive: {
    backgroundColor: '#2B3126',
    borderColor: '#2B3126',
  },
  chipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.text.primary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  footerWrap: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
  },
  startBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

export default MakeItYours;
