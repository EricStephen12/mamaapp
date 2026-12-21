import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  TextInput,
  ScrollView,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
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
} from '../../services/preferencesStore';
import { pantryService } from '../../services/api/pantryService';
import { getCurrentTimeOfDay, rollService } from '../../services/api/rollService';
import { KitchenAtmosphere } from '../../components/signature/KitchenAtmosphere';
import { MamaCharacter, MamaPose } from '../../components/common/MamaCharacter';
import { SteamWisps } from '../../components/signature/SteamWisps';
import { playRevealThudHaptics } from '../../utils/mamaHaptics';
import {
  livingMamaService,
  OnboardingChecklistDraft,
} from '../../services/livingMamaService';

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

const BODY_GOAL_OPTIONS: {
  id: BodyGoal;
  title: string;
  icon:
    | 'barbell-outline'
    | 'body-outline'
    | 'leaf-outline'
    | 'water-outline'
    | 'restaurant-outline'
    | 'fitness-outline';
}[] = [
  { id: 'muscle_gym', title: 'Gym Muscle', icon: 'barbell-outline' },
  { id: 'curves_glutes', title: 'Curves & Hips', icon: 'body-outline' },
  { id: 'reduce_weight', title: 'Slim & Debloat', icon: 'leaf-outline' },
  { id: 'clear_skin', title: 'Clear Skin', icon: 'water-outline' },
  { id: 'add_weight', title: 'Clean Bulk', icon: 'restaurant-outline' },
  { id: 'balanced', title: 'Daily Energy', icon: 'fitness-outline' },
];

const INITIAL_CHIPS = [
  'Gym muscle & recovery',
  'Curves & hips',
  'Slim & flat stomach',
  'Smooth, clear skin',
  'Clean weight gain',
];

const COMMON_STAPLES = [
  'Eggs',
  'Rice',
  'Chicken',
  'Plantains',
  'Bread',
  'Pasta',
  'Fish',
  'Oats',
  'Beans',
];

export const MakeItYours: React.FC<Props> = ({ navigation }) => {
  const existingPass = preferencesStore.getKitchenPass();
  const [setupMode, setSetupMode] = useState<'conversation' | 'tap'>('conversation');

  // Shared region & final data
  const [selectedCountryId, setSelectedCountryId] = useState<string>(() =>
    detectDefaultCountryId(existingPass.country)
  );
  const [showCountryPicker, setShowCountryPicker] = useState<boolean>(false);

  // Face-to-Face Conversation state
  const [mamaLine, setMamaLine] = useState<string>(
    "Hi, I'm Mama. What are we working on — muscle, curves, slimming down, or clear skin?"
  );
  const [mamaPose, setMamaPose] = useState<MamaPose>('welcoming');
  const [lastUserReply, setLastUserReply] = useState<string | null>(null);
  const [quickChips, setQuickChips] = useState<string[]>(INITIAL_CHIPS);
  const [inputText, setInputText] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isHandingOff, setIsHandingOff] = useState<boolean>(false);
  const [turnCount, setTurnCount] = useState<number>(0);
  const [collected, setCollected] = useState<OnboardingChecklistDraft>({
    bodyGoal: null,
    staples: [],
    dietaryRestrictions: [],
  });
  const [chatHistory, setChatHistory] = useState<
    { role: 'user' | 'mama'; text: string }[]
  >([
    {
      role: 'mama',
      text: "Hi, I'm Mama. What are we working on — muscle, curves, slimming down, or clear skin?",
    },
  ]);

  // Quiet Tap-Setup Fallback state (2 ultra-fast tap steps: Goal + Usual Foods)
  const [tapStep, setTapStep] = useState<1 | 2>(1);
  const [selectedGoalId, setSelectedGoalId] = useState<BodyGoal>(
    existingPass.bodyGoal || 'muscle_gym'
  );
  const [selectedDiets, setSelectedDiets] = useState<string[]>(
    existingPass.dietaryRestrictions?.length ? existingPass.dietaryRestrictions : ['none']
  );
  const [kitchenItems, setKitchenItems] = useState<string[]>(() => {
    const cached = pantryService.getCachedPantry().map((i) => i.name);
    return cached.length > 0 ? cached : ['Eggs', 'Rice', 'Chicken', 'Tomatoes'];
  });

  const lineFade = useRef(new Animated.Value(1)).current;
  const handoffScale = useRef(new Animated.Value(1)).current;
  const handoffY = useRef(new Animated.Value(0)).current;
  const hasNavigatedRef = useRef<boolean>(false);

  const selectedCountry =
    SUPPORTED_COUNTRIES.find((c) => c.id === selectedCountryId) || SUPPORTED_COUNTRIES[0];

  const finalizeAndLaunchStream = useCallback(
    (finalDraft: {
      goal: BodyGoal;
      staples: string[];
      diets: string[];
      countryId: string;
    }) => {
      if (hasNavigatedRef.current) return;
      Keyboard.dismiss();
      setIsHandingOff(true);
      playRevealThudHaptics();

      const validCountry = SUPPORTED_COUNTRIES.some((c) => c.id === finalDraft.countryId)
        ? finalDraft.countryId
        : selectedCountryId;
      const goalCfg = BODY_GOAL_CONFIG[finalDraft.goal] || BODY_GOAL_CONFIG.balanced;
      const cleanStaples =
        finalDraft.staples.length > 0
          ? finalDraft.staples
          : ['Eggs', 'Rice', 'Chicken'];
      const cleanDiets = finalDraft.diets.filter((d) => d !== 'none');

      rollService.resetForRegionChange();
      pantryService
        .syncItems(cleanStaples.map((name) => ({ name, category: 'pantryStaples' })))
        .catch(() => {});

      preferencesStore.updateCountryAndCurrency(validCountry, undefined, undefined, true);
      const updatedPass = preferencesStore.updateKitchenPass({
        bodyGoal: finalDraft.goal,
        bodyGoalLabel: goalCfg.label,
        dietaryRestrictions: cleanDiets,
        hasCompletedOnboarding: true,
      });
      preferencesStore.completeOnboarding();

      // Pre-warm live stream while Mama glides up toward the corner
      rollService
        .generateLiveDailyDeck(getCurrentTimeOfDay(), updatedPass, cleanStaples)
        .catch(() => {});

      Animated.sequence([
        Animated.delay(950),
        Animated.parallel([
          Animated.timing(handoffScale, {
            toValue: 0.45,
            duration: 340,
            useNativeDriver: true,
          }),
          Animated.timing(handoffY, {
            toValue: -180,
            duration: 340,
            useNativeDriver: true,
          }),
          Animated.timing(lineFade, {
            toValue: 0,
            duration: 240,
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => {
        if (hasNavigatedRef.current) return;
        hasNavigatedRef.current = true;
        // Land directly inside the full-screen food stream (no Welcome Paywall blocking!)
        navigation.replace('YourDailyEdit');
      });
    },
    [selectedCountryId, handoffScale, handoffY, lineFade, navigation]
  );

  const animateMamaLineChange = (nextText: string, nextPose: MamaPose) => {
    Animated.timing(lineFade, {
      toValue: 0,
      duration: 130,
      useNativeDriver: true,
    }).start(() => {
      setMamaLine(nextText);
      setMamaPose(nextPose);
      Animated.timing(lineFade, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
    });
  };

  const handleUserReply = async (overrideReply?: string) => {
    const msg = (overrideReply ?? inputText).trim();
    if (!msg || isThinking || isHandingOff) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setInputText('');
    Keyboard.dismiss();
    setLastUserReply(msg);
    setIsThinking(true);
    setMamaPose('thinking');

    const res = await livingMamaService.runOnboardingTurn({
      userMessage: msg,
      turnCount,
      collected,
      detectedCountryName: selectedCountry.name,
      conversationLog: chatHistory,
    });

    const nextCountryId =
      res.extracted.countryCode &&
      SUPPORTED_COUNTRIES.some((c) => c.id === res.extracted.countryCode)
        ? res.extracted.countryCode
        : selectedCountryId;

    if (nextCountryId !== selectedCountryId) {
      setSelectedCountryId(nextCountryId);
    }

    const updatedDraft: OnboardingChecklistDraft = {
      bodyGoal: res.extracted.bodyGoal || collected.bodyGoal,
      staples:
        res.extracted.staples && res.extracted.staples.length > 0
          ? res.extracted.staples
          : collected.staples,
      dietaryRestrictions:
        res.extracted.dietaryRestrictions && res.extracted.dietaryRestrictions.length > 0
          ? res.extracted.dietaryRestrictions
          : collected.dietaryRestrictions,
    };

    setCollected(updatedDraft);
    setTurnCount((c) => c + 1);
    setChatHistory((prev) => [
      ...prev,
      { role: 'user', text: msg },
      { role: 'mama', text: res.spokenReply },
    ]);
    setQuickChips(res.quickChips);
    setIsThinking(false);
    animateMamaLineChange(res.spokenReply, res.mood);

    if (res.isComplete) {
      finalizeAndLaunchStream({
        goal: updatedDraft.bodyGoal || 'balanced',
        staples: updatedDraft.staples || ['Eggs', 'Rice', 'Chicken'],
        diets: updatedDraft.dietaryRestrictions || ['none'],
        countryId: nextCountryId,
      });
    }
  };

  // Quiet progress dots (fills naturally as checklist fills)
  const completedDots =
    (collected.bodyGoal ? 1 : 0) +
    ((collected.staples?.length || 0) > 0 ? 1 : 0) +
    (isHandingOff || (collected.dietaryRestrictions?.length || 0) > 0 ? 1 : 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="dark" />
      <KitchenAtmosphere period={getCurrentTimeOfDay()} />

      {/* Minimal Top Bar: Progress Dots + Region Pill + Quiet "Tap setup" Switch */}
      <View style={styles.topBar}>
        <View style={styles.topLeftGroup}>
          <View style={styles.dotsRow}>
            {[0, 1, 2].map((idx) => {
              const filled =
                setupMode === 'conversation'
                  ? idx < Math.max(1, completedDots + (turnCount > 0 ? 1 : 0))
                  : idx < tapStep;
              return (
                <View
                  key={idx}
                  style={[styles.progressDot, filled && styles.progressDotFilled]}
                />
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.regionChip}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setShowCountryPicker((prev) => !prev);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="globe-outline" size={13} color={colors.primary} />
            <Text style={styles.regionChipText}>{selectedCountry.name}</Text>
            <Ionicons name="chevron-down" size={12} color={colors.text.secondary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setSetupMode((m) => (m === 'conversation' ? 'tap' : 'conversation'));
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.quietSwitchLink}>
            {setupMode === 'conversation' ? 'Tap setup' : 'Talk to Mama'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Optional 1-Tap Country Switcher Strip */}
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

      {setupMode === 'conversation' ? (
        /* ================= DEFAULT: FACE-TO-FACE LIVING MAMA CONVERSATION ================= */
        <KeyboardAvoidingView
          style={styles.conversationRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.centerStage}>
            <Animated.View
              style={{
                alignItems: 'center',
                transform: [{ translateY: handoffY }, { scale: handoffScale }],
              }}
            >
              <SteamWisps triggerKey={`onb-${turnCount}`} tint={colors.primary} />
              <MamaCharacter
                pose={mamaPose}
                size={128}
                isSpeaking={!isThinking}
                reactionKey={turnCount}
              />
            </Animated.View>

            {lastUserReply ? (
              <Text style={styles.fadedUserEcho} numberOfLines={2}>
                &ldquo;{lastUserReply}&rdquo;
              </Text>
            ) : null}

            <Animated.View style={[styles.mamaSpeechWrap, { opacity: lineFade }]}>
              <Text style={styles.mamaEditorialLine}>
                {isThinking ? 'One sec...' : mamaLine}
              </Text>
            </Animated.View>
          </View>

          {/* Bottom Response Zone: Effortless Quick Chips + Clean Single-Line Input */}
          {!isHandingOff ? (
            <View style={styles.bottomZone}>
              {quickChips.length > 0 && !isThinking ? (
                <View style={styles.chipsContainer}>
                  {quickChips.map((chip) => (
                    <TouchableOpacity
                      key={chip}
                      style={styles.replyChip}
                      onPress={() => handleUserReply(chip)}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.replyChipText}>{chip}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <View style={styles.inputBar}>
                <TextInput
                  value={inputText}
                  onChangeText={setInputText}
                  editable={!isThinking}
                  placeholder="Or tell Mama in your own words..."
                  placeholderTextColor={colors.text.muted}
                  returnKeyType="send"
                  onSubmitEditing={() => handleUserReply()}
                  style={styles.textInput}
                />
                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    (!inputText.trim() || isThinking) && styles.sendBtnDisabled,
                  ]}
                  onPress={() => handleUserReply()}
                  disabled={!inputText.trim() || isThinking}
                >
                  <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      ) : (
        /* ================= QUIET FALLBACK: FAST 2-STEP TAP SETUP ================= */
        <View style={styles.tapFallbackRoot}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.tapScrollContent}
          >
            {tapStep === 1 ? (
              <View style={{ gap: 18 }}>
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <MamaCharacter pose="welcoming" size={84} isSpeaking={false} />
                  <Text style={styles.tapHeading}>What are you eating for?</Text>
                  <Text style={styles.tapSubheading}>
                    Pick your main body or glow target.
                  </Text>
                </View>

                <View style={styles.goalGrid}>
                  {BODY_GOAL_OPTIONS.map((opt) => {
                    const active = selectedGoalId === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.goalCard, active && styles.goalCardActive]}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setSelectedGoalId(opt.id);
                        }}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name={opt.icon}
                          size={20}
                          color={active ? '#FFFFFF' : colors.primary}
                        />
                        <Text
                          style={[
                            styles.goalCardTitle,
                            active && styles.goalCardTitleActive,
                          ]}
                        >
                          {opt.title}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={{ gap: 18 }}>
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <MamaCharacter pose="cooking" size={84} isSpeaking={false} />
                  <Text style={styles.tapHeading}>Foods you usually eat</Text>
                  <Text style={styles.tapSubheading}>
                    Tap a few staples you eat at home or outside.
                  </Text>
                </View>

                <View style={styles.staplesWrap}>
                  {Array.from(
                    new Set([
                      ...(selectedCountry.popularStaples || []),
                      ...COMMON_STAPLES,
                    ])
                  ).map((item) => {
                    const selected = kitchenItems.includes(item);
                    return (
                      <TouchableOpacity
                        key={item}
                        style={[styles.staplePill, selected && styles.staplePillActive]}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setKitchenItems((prev) =>
                            prev.includes(item)
                              ? prev.filter((i) => i !== item)
                              : [...prev, item]
                          );
                        }}
                      >
                        <Text
                          style={[
                            styles.staplePillText,
                            selected && styles.staplePillTextActive,
                          ]}
                        >
                          {item}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={styles.dietLabel}>Any dietary rule?</Text>
                  <View style={styles.staplesWrap}>
                    {['none', 'halal', 'dairy_free', 'vegetarian', 'vegan'].map((d) => {
                      const active = selectedDiets.includes(d);
                      const label =
                        d === 'none'
                          ? 'Eat Everything'
                          : d === 'dairy_free'
                          ? 'No Dairy'
                          : d.charAt(0).toUpperCase() + d.slice(1);
                      return (
                        <TouchableOpacity
                          key={d}
                          style={[styles.staplePill, active && styles.staplePillActive]}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            setSelectedDiets([d]);
                          }}
                        >
                          <Text
                            style={[
                              styles.staplePillText,
                              active && styles.staplePillTextActive,
                            ]}
                          >
                            {label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.tapFooter}>
            {tapStep === 2 ? (
              <TouchableOpacity
                style={styles.tapBackBtn}
                onPress={() => setTapStep(1)}
              >
                <Ionicons name="arrow-back" size={18} color={colors.primary} />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.tapContinueBtn}
              onPress={() => {
                if (tapStep === 1) {
                  Haptics.selectionAsync().catch(() => {});
                  setTapStep(2);
                } else {
                  setMamaLine("All set — watch what I lined up for you first.");
                  setMamaPose('delighted');
                  setSetupMode('conversation');
                  finalizeAndLaunchStream({
                    goal: selectedGoalId,
                    staples: kitchenItems,
                    diets: selectedDiets,
                    countryId: selectedCountryId,
                  });
                }
              }}
              activeOpacity={0.88}
            >
              <Text style={styles.tapContinueText}>
                {tapStep === 1 ? 'Next' : 'Open My Stream'}
              </Text>
              <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  topLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(88, 103, 58, 0.2)',
  },
  progressDotFilled: {
    width: 18,
    backgroundColor: colors.primary,
  },
  regionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(88, 103, 58, 0.09)',
  },
  regionChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.primary,
  },
  quietSwitchLink: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  countryStripWrap: {
    paddingVertical: 6,
  },
  countryStripContent: {
    paddingHorizontal: 20,
    gap: 7,
  },
  countryOption: {
    paddingHorizontal: 12,
    paddingVertical: 6,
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
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.primary,
  },
  countryOptionTextActive: {
    color: '#FFFFFF',
  },
  conversationRoot: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 16,
  },
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 6,
  },
  fadedUserEcho: {
    fontSize: 14,
    fontStyle: 'italic',
    color: colors.text.secondary,
    opacity: 0.72,
    textAlign: 'center',
  },
  mamaSpeechWrap: {
    maxWidth: 340,
  },
  mamaEditorialLine: {
    fontFamily: typography.fontFamily.serif,
    fontSize: 24,
    fontWeight: '700',
    color: colors.text.primary,
    textAlign: 'center',
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  bottomZone: {
    gap: 12,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  replyChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(88, 103, 58, 0.24)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  replyChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    fontSize: 14,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.12)',
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
  tapFallbackRoot: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  tapScrollContent: {
    paddingTop: 12,
    paddingBottom: 20,
  },
  tapHeading: {
    fontFamily: typography.fontFamily.serif,
    fontSize: 25,
    fontWeight: '700',
    color: colors.text.primary,
    textAlign: 'center',
  },
  tapSubheading: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  goalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  goalCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  goalCardActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  goalCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary,
    flexShrink: 1,
  },
  goalCardTitleActive: {
    color: '#FFFFFF',
  },
  staplesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  staplePill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.1)',
  },
  staplePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  staplePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary,
  },
  staplePillTextActive: {
    color: '#FFFFFF',
  },
  dietLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text.secondary,
    marginTop: 6,
  },
  tapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
  },
  tapBackBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapContinueBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tapContinueText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

export default MakeItYours;
