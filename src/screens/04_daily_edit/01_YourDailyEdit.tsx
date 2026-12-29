import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  FlatList,
  Image,
  Dimensions,
  Platform,
  Linking,
  RefreshControl,
  Share,
  LayoutChangeEvent,
  GestureResponderEvent,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { useTabNavigation } from '../../context/TabNavigationContext';
import { TactileToast } from '../../components/common/TactileToast';
import { MamaCharacter, MamaPose } from '../../components/common/MamaCharacter';
import {
  preferencesStore,
  UserKitchenPass,
  BodyGoal,
  BODY_GOAL_CONFIG,
  FREE_GOAL_ID,
  isProOnlyGoal,
  convertMealCost,
} from '../../services/preferencesStore';
import { KitchenPassModal, KitchenPassInitialTab } from '../../components/common/KitchenPassModal';
import { MamaPaywallModal } from '../../components/common/MamaPaywallModal';
import { MamaFamilyCelebrationModal } from '../../components/common/MamaFamilyCelebrationModal';
import { MealPeriod } from '../../services/mamaDialogueService';
import { decisionsService } from '../../services/api/decisionsService';
import { pantryService } from '../../services/api/pantryService';
import { savedMealsService } from '../../services/api/savedMealsService';
import {
  rollService,
  RolledMeal,
  getCurrentTimeOfDay,
  getTimeOfDayHeading,
  getInitialMealDeck,
  getOutsideSmartMealDeck,
  isMealGoalAppropriate,
} from '../../services/api/rollService';
import { VideoService, MealVideoData } from '../../services/videoService';
import { MealVideoPlayer } from '../../components/MealVideoPlayer';
import { MealImageService } from '../../services/mealImageService';
import { useShake } from '../../hooks/useShake';
import { useUserDataBank } from '../../context/UserDataBankContext';
import {
  livingMamaService,
  getDishGoalBenefit,
  getDishSpecificSignal,
  EatingMode,
  MamaCommandAction,
  VisionScanResult,
  LoggedPlateItem,
} from '../../services/livingMamaService';
import {
  LivingMamaPresence,
  MamaPresenceState,
} from '../../components/signature/LivingMamaPresence';
import { RecipeHalfSheet } from './components/RecipeHalfSheet';
import { MamaVisionScanModal } from './components/MamaVisionScanModal';
import { MamaTalkSheetModal } from './components/MamaTalkSheetModal';
import { RollRevealModal } from './components/RollRevealModal';
import { FoodCalendarModal } from './components/FoodCalendarModal';
import { FeedTourOverlay, FeedTourStepId } from './components/FeedTourOverlay';
import { SmartMarketListModal } from '../../components/common/SmartMarketListModal';

const TOUR_STEPS: FeedTourStepId[] = ['swipe', 'goal', 'scan', 'pick', 'recipe'];

type Props = NativeStackScreenProps<RootStackParamList, 'YourDailyEdit'>;

const INITIAL_WINDOW = Dimensions.get('window');

const GOAL_CHIP_ORDER: BodyGoal[] = [
  'balanced',
  'muscle_gym',
  'curves_glutes',
  'reduce_weight',
  'clear_skin',
  'add_weight',
];

const MEAL_PERIOD_OPTIONS: {
  id: MealPeriod;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
    { id: 'morning', label: 'Breakfast', icon: 'sunny-outline' },
    { id: 'lunch', label: 'Lunch', icon: 'partly-sunny-outline' },
    { id: 'dinner', label: 'Dinner', icon: 'flame-outline' },
    { id: 'late_night', label: 'Late Night', icon: 'moon-outline' },
  ];

function getGoalIconName(goal: BodyGoal): keyof typeof Ionicons.glyphMap {
  switch (goal) {
    case 'muscle_gym':
      return 'barbell-outline';
    case 'curves_glutes':
      return 'body-outline';
    case 'reduce_weight':
      return 'leaf-outline';
    case 'clear_skin':
      return 'water-outline';
    case 'add_weight':
      return 'flame-outline';
    case 'balanced':
    default:
      return 'fitness-outline';
  }
}

export const YourDailyEdit: React.FC<Props> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { user, isLoggedIn } = useUserDataBank();
  const {
    isInsideTabs,
    activeTab,
    setActiveTab,
    injectedDailyMeal,
    setInjectedDailyMeal,
  } = useTabNavigation();

  const [viewport, setViewport] = useState({
    width: INITIAL_WINDOW.width,
    height: INITIAL_WINDOW.height,
  });

  const [kitchenPass, setKitchenPass] = useState<UserKitchenPass>(
    preferencesStore.getKitchenPass()
  );
  const [mealPeriod, setMealPeriod] = useState<MealPeriod>(() => getCurrentTimeOfDay());
  const periodTitle = useMemo(() => getTimeOfDayHeading(mealPeriod), [mealPeriod]);

  const [pantryItems, setPantryItems] = useState<string[]>(() =>
    pantryService.getCachedPantry().map((i) => i.name)
  );

  const [eatingMode, setEatingMode] = useState<EatingMode>('home');

  const [candidateMeals, setCandidateMeals] = useState<RolledMeal[]>(() => {
    const period = getCurrentTimeOfDay();
    const pass = preferencesStore.getKitchenPass();
    const base = getInitialMealDeck(period, pass, 10);
    return livingMamaService.rankMealsForUser(
      base,
      savedMealsService.getCachedMeals().map((m) => m.title.toLowerCase())
    );
  });

  const [deckVideos, setDeckVideos] = useState<Record<string, MealVideoData>>(() => {
    const initial: Record<string, MealVideoData> = {};
    const pass = preferencesStore.getKitchenPass();
    const seed = getInitialMealDeck(getCurrentTimeOfDay(), pass, 10);
    seed.forEach((m) => {
      const hit = VideoService.getCachedVideo(m.title, { goal: pass.bodyGoal, mode: 'home' });
      if (hit?.videoUrl) {
        initial[m.title] = hit;
      }
    });
    return initial;
  });
  const [noVideoTitles, setNoVideoTitles] = useState<Record<string, true>>({});
  const inFlightVideosRef = useRef<Set<string>>(new Set());
  const refreshedVideoTitlesRef = useRef<Set<string>>(new Set());

  const streamMeals = useMemo(() => {
    const usedVideoIds = new Set<string>();
    const deduped: RolledMeal[] = [];
    for (const meal of candidateMeals) {
      if (noVideoTitles[meal.title]) continue;
      const vid = deckVideos[meal.title];
      if (vid?.id) {
        if (usedVideoIds.has(vid.id)) continue;
        usedVideoIds.add(vid.id);
      }
      deduped.push(meal);
    }
    return deduped.length > 0 ? deduped : candidateMeals;
  }, [candidateMeals, noVideoTitles, deckVideos]);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, streamMeals.length - 1)));
  const activeMeal = streamMeals[safeIndex] || streamMeals[0] || null;

  const [isStreamMuted, setIsStreamMuted] = useState<boolean>(() =>
    livingMamaService.getPreferredMuted()
  );
  const [isVideoPaused, setIsVideoPaused] = useState<boolean>(false);
  const [isSpeedBoosted, setIsSpeedBoosted] = useState<boolean>(false);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState<boolean>(false);
  const [heartBurstVisible, setHeartBurstVisible] = useState<boolean>(false);
  const [soundIndicatorVisible, setSoundIndicatorVisible] = useState<boolean>(false);
  const [switchingLabel, setSwitchingLabel] = useState<string | null>(null);
  const [isScreenFocused, setIsScreenFocused] = useState<boolean>(true);

  const [savedTitles, setSavedTitles] = useState<string[]>(() =>
    savedMealsService.getCachedMeals().map((m) => m.title.toLowerCase())
  );
  const [savedMealIds, setSavedMealIds] = useState<string[]>(() =>
    savedMealsService.getCachedMeals().map((m) => m.mealId || m.id)
  );
  const [hasSwipedOnce, setHasSwipedOnce] = useState<boolean>(false);
  const [hasUnmutedOnce, setHasUnmutedOnce] = useState<boolean>(false);
  const [tourStepIdx, setTourStepIdx] = useState<number>(() =>
    livingMamaService.hasCompletedFeedTour() ? -1 : 0
  );
  const isTourActive = tourStepIdx >= 0 && tourStepIdx < TOUR_STEPS.length;
  const activeTourStep = isTourActive ? TOUR_STEPS[tourStepIdx] : null;

  const advanceTourIfStep = useCallback((expected: FeedTourStepId) => {
    setTourStepIdx((prev) => {
      if (prev < 0 || TOUR_STEPS[prev] !== expected) return prev;
      const next = prev + 1;
      if (next >= TOUR_STEPS.length) {
        livingMamaService.setFeedTourCompleted(true);
        return -1;
      }
      return next;
    });
  }, []);

  const handleTourNext = useCallback(() => {
    setTourStepIdx((prev) => {
      if (prev < 0) return -1;
      const next = prev + 1;
      if (next >= TOUR_STEPS.length) {
        livingMamaService.setFeedTourCompleted(true);
        return -1;
      }
      return next;
    });
  }, []);

  const handleTourSkip = useCallback(() => {
    livingMamaService.setFeedTourCompleted(true);
    setTourStepIdx(-1);
  }, []);

  // Living Mama state
  const [goalProgress, setGoalProgress] = useState(() =>
    livingMamaService.getTodayGoalProgress()
  );
  const [todayPlates, setTodayPlates] = useState(() =>
    livingMamaService.getTodayPlates()
  );
  const [weeklyStrip, setWeeklyStrip] = useState(() =>
    livingMamaService.getWeeklyStrip()
  );
  const [planStreak, setPlanStreak] = useState(() =>
    livingMamaService.getPlanStreak()
  );
  const [mamaState, setMamaState] = useState<MamaPresenceState>('idle');
  const [mamaPose, setMamaPose] = useState<MamaPose>('welcoming');
  const [mamaCaption, setMamaCaption] = useState<string | null>(null);
  const [actionEcho, setActionEcho] = useState<string | null>(null);
  const [droppedUndoMeal, setDroppedUndoMeal] = useState<{
    meal: RolledMeal;
    index: number;
  } | null>(null);

  // Popovers & Modals
  const [periodMenuOpen, setPeriodMenuOpen] = useState<boolean>(false);
  const [goalPickerOpen, setGoalPickerOpen] = useState<boolean>(false);
  const [calendarVisible, setCalendarVisible] = useState<boolean>(false);
  const [marketListVisible, setMarketListVisible] = useState<boolean>(false);
  const [scannerVisible, setScannerVisible] = useState<boolean>(false);
  const [talkSheetVisible, setTalkSheetVisible] = useState<boolean>(false);
  const [talkInitialPrompt, setTalkInitialPrompt] = useState<string | null>(null);

  // Decisive "Pick For Me" 3D Dice Reveal Modal
  const [pickRevealVisible, setPickRevealVisible] = useState<boolean>(false);
  const [pickedMeal, setPickedMeal] = useState<RolledMeal | null>(null);
  const [isPickingMeal, setIsPickingMeal] = useState<boolean>(false);

  // Slide-up Recipe Sheet
  const [recipeSheetOpen, setRecipeSheetOpen] = useState<boolean>(false);
  const [celebrationMeal, setCelebrationMeal] = useState<{
    title: string;
    estCost: number;
    goalDelta: number;
    goalPercentAfter: number;
  } | null>(null);

  // Settings & Paywall modals
  const [passModalVisible, setPassModalVisible] = useState<boolean>(false);
  const [passModalInitialTab, setPassModalInitialTab] =
    useState<KitchenPassInitialTab>('account');
  const [paywallVisible, setPaywallVisible] = useState<boolean>(false);
  const [paywallReason, setPaywallReason] = useState<string | undefined>(undefined);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const openPaywall = useCallback((reason?: string) => {
    setPaywallReason(reason);
    setPaywallVisible(true);
  }, []);

  const flatListRef = useRef<FlatList<RolledMeal>>(null);
  const slideDwellStartRef = useRef<number>(0);
  const captionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const echoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapTimeRef = useRef<number>(0);
  const heartScaleAnim = useRef(new Animated.Value(0)).current;
  const heartOpacityAnim = useRef(new Animated.Value(0)).current;
  const saveHeartScale = useRef(new Animated.Value(1)).current;
  const cardSettleAnim = useRef(new Animated.Value(1)).current;
  const dropAnim = useRef(new Animated.Value(0)).current;
  const shimmerPulse = useRef(new Animated.Value(0.35)).current;
  const switchReqIdRef = useRef<number>(0);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerPulse, {
          toValue: 0.72,
          duration: 850,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerPulse, {
          toValue: 0.35,
          duration: 850,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shimmerPulse]);

  const showMamaSpeech = useCallback(
    (text: string, pose: MamaPose = 'welcoming', holdMs: number = 4600) => {
      if (captionTimerRef.current) clearTimeout(captionTimerRef.current);
      setMamaPose(pose);
      setMamaCaption(text);
      setMamaState('talking');
      captionTimerRef.current = setTimeout(() => {
        setMamaState((prev) => (prev === 'listening' ? 'listening' : 'idle'));
        setMamaCaption(null);
      }, holdMs);
    },
    []
  );

  const flashActionEcho = useCallback(
    (label: string, withUndoMeal?: { meal: RolledMeal; index: number } | null) => {
      if (echoTimerRef.current) clearTimeout(echoTimerRef.current);
      setActionEcho(label);
      setDroppedUndoMeal(withUndoMeal || null);
      echoTimerRef.current = setTimeout(() => {
        setActionEcho(null);
        setDroppedUndoMeal(null);
      }, withUndoMeal ? 5000 : 2400);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (captionTimerRef.current) clearTimeout(captionTimerRef.current);
      if (echoTimerRef.current) clearTimeout(echoTimerRef.current);
      if (soundTimerRef.current) clearTimeout(soundTimerRef.current);
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const unsubPrefs = preferencesStore.subscribe((updated) => {
      setKitchenPass(updated);
    });
    const unsubSaved = savedMealsService.subscribe((meals) => {
      setSavedTitles(meals.map((m) => m.title.toLowerCase()));
      setSavedMealIds(meals.map((m) => m.mealId || m.id));
    });
    const unsubBrain = livingMamaService.subscribe((state) => {
      setEatingMode(state.eatingMode);
      setGoalProgress(livingMamaService.getTodayGoalProgress());
      setTodayPlates(livingMamaService.getTodayPlates());
      setWeeklyStrip(livingMamaService.getWeeklyStrip());
      setPlanStreak(livingMamaService.getPlanStreak());
      if (!state.hasCompletedFeedTour) {
        setTourStepIdx((prev) => (prev === -1 ? 0 : prev));
      }
    });
    return () => {
      unsubPrefs();
      unsubSaved();
      unsubBrain();
    };
  }, []);

  /**
   * Append extra AI meals quietly AFTER the lead meal so slide 0 NEVER randomly mutates
   * or rips away what the user is currently watching!
   */
  const topUpStreamInBackground = useCallback(
    async (
      reqId: number,
      targetPeriod: MealPeriod,
      targetPass: UserKitchenPass,
      targetPantry: string[]
    ) => {
      const liveMeals = await rollService.generateLiveDailyDeck(
        targetPeriod,
        targetPass,
        targetPantry
      );
      if (switchReqIdRef.current !== reqId || liveMeals.length === 0) return;

      setCandidateMeals((prev) => {
        const seen = new Set(prev.map((m) => m.title.toLowerCase()));
        const extras = liveMeals.filter(
          (m) =>
            !seen.has(m.title.toLowerCase()) &&
            isMealGoalAppropriate(m, targetPass.bodyGoal)
        );
        return extras.length > 0 ? [...prev, ...extras].slice(0, 22) : prev;
      });
    },
    []
  );

  /**
   * Human-First Stream Switch:
   * Shows a calm centered transition veil while finding the first video-backed dish for the new
   * category, then lands directly into playing video at slide 0 (never an empty grey box that swaps twice!).
   */
  const runHumanCategorySwitch = useCallback(
    async (params: {
      label: string;
      seedMeals: RolledMeal[];
      period: MealPeriod;
      pass: UserKitchenPass;
      pantry: string[];
      mode: EatingMode;
    }) => {
      const reqId = ++switchReqIdRef.current;
      const { label, seedMeals, period, pass, pantry, mode } = params;
      setSwitchingLabel(label);

      // Probe top 3 candidate dishes in parallel so we land directly on a verified playing video
      const rankedSeed = livingMamaService.rankMealsForUser(seedMeals, savedTitles);
      const probeSlice = rankedSeed.slice(0, 3);
      const videoOpts = { goal: pass.bodyGoal, mode };
      const probeResults = await Promise.all(
        probeSlice.map(async (meal) => {
          const cached = VideoService.getCachedVideo(meal.title, videoOpts);
          if (cached?.videoUrl) return { meal, video: cached };
          const fetched = await VideoService.resolveCookingVideo(
            meal.title,
            meal.ingredients?.map((i) => i.name),
            videoOpts
          );
          return { meal, video: fetched };
        })
      );

      if (switchReqIdRef.current !== reqId) return;

      const resolvedMap: Record<string, MealVideoData> = {};
      const missingMap: Record<string, true> = {};
      const readyFirst: RolledMeal[] = [];
      const rest: RolledMeal[] = [];

      probeResults.forEach(({ meal, video }) => {
        if (video?.videoUrl) {
          resolvedMap[meal.title] = video;
          readyFirst.push(meal);
        } else {
          missingMap[meal.title] = true;
        }
      });

      const probedSet = new Set(probeSlice.map((m) => m.title));
      rankedSeed.forEach((m) => {
        if (!probedSet.has(m.title)) rest.push(m);
      });

      if (Object.keys(resolvedMap).length > 0) {
        setDeckVideos((prev) => ({ ...prev, ...resolvedMap }));
      }
      if (Object.keys(missingMap).length > 0) {
        setNoVideoTitles((prev) => ({ ...prev, ...missingMap }));
      }

      const ordered =
        readyFirst.length > 0 ? [...readyFirst, ...rest] : rankedSeed;
      setCandidateMeals(ordered);
      setActiveIndex(0);
      setIsVideoPaused(false);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
      setSwitchingLabel(null);

      if (mode === 'home') {
        topUpStreamInBackground(reqId, period, pass, pantry);
      }
    },
    [topUpStreamInBackground, savedTitles]
  );

  // Tactile spring card-settle every time user lands on a new dish
  useEffect(() => {
    cardSettleAnim.setValue(0.915);
    Animated.spring(cardSettleAnim, {
      toValue: 1,
      friction: 6,
      tension: 110,
      useNativeDriver: true,
    }).start();
  }, [safeIndex, cardSettleAnim]);

  // Record every meal & real video ID the user actually settles on so future launches & refreshes never repeat clips
  const activeVideoId = activeMeal?.title ? deckVideos[activeMeal.title]?.id : undefined;
  useEffect(() => {
    if (activeMeal?.title) {
      livingMamaService.recordSeenDish(activeMeal.title);
    }
    if (activeVideoId) {
      VideoService.markVideoSeen(activeVideoId);
    }
  }, [activeMeal?.title, activeVideoId]);
  useEffect(() => {
    slideDwellStartRef.current = Date.now();
    const reqId = ++switchReqIdRef.current;
    const pass = preferencesStore.getKitchenPass();
    const cachedPantry = pantryService.getCachedPantry().map((i) => i.name);
    const mode = livingMamaService.getState().eatingMode;

    if (mode === 'home') {
      Promise.resolve().then(() => {
        topUpStreamInBackground(reqId, getCurrentTimeOfDay(), pass, cachedPantry);
      });
    }

    pantryService
      .fetchAll()
      .then((items) => setPantryItems(items.map((i) => i.name)))
      .catch(() => { });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-tune stream when Country or Diet changes in Settings
  const prevCountrySigRef = useRef(
    `${kitchenPass.country}|${(kitchenPass.dietaryRestrictions || []).join(',')}`
  );
  useEffect(() => {
    const nextSig = `${kitchenPass.country}|${(kitchenPass.dietaryRestrictions || []).join(',')}`;
    if (nextSig !== prevCountrySigRef.current) {
      prevCountrySigRef.current = nextSig;
      const seeded =
        eatingMode === 'outside'
          ? getOutsideSmartMealDeck(mealPeriod, kitchenPass)
          : getInitialMealDeck(mealPeriod, kitchenPass, 8);
      Promise.resolve().then(() => {
        runHumanCategorySwitch({
          label: `Updating ${kitchenPass.countryName}...`,
          seedMeals: seeded,
          period: mealPeriod,
          pass: kitchenPass,
          pantry: pantryItems,
          mode: eatingMode,
        });
      });
    }
  }, [kitchenPass, mealPeriod, pantryItems, eatingMode, runHumanCategorySwitch]);

  // Sequential pre-resolution of real videos for active + next dish (prevents RapidAPI 1s burst 429s)
  useEffect(() => {
    let cancelled = false;
    const windowMeals = streamMeals
      .slice(safeIndex, safeIndex + 2)
      .filter((m): m is RolledMeal => Boolean(m && m.title));

    const videoOpts = { goal: kitchenPass.bodyGoal, mode: eatingMode };
    (async () => {
      for (const meal of windowMeals) {
        if (cancelled) break;
        const cached = VideoService.getCachedVideo(meal.title, videoOpts);
        if (cached?.videoUrl && !deckVideos[meal.title]) {
          setDeckVideos((prev) =>
            prev[meal.title] ? prev : { ...prev, [meal.title]: cached }
          );
          continue;
        }
        if (
          deckVideos[meal.title] ||
          noVideoTitles[meal.title] ||
          inFlightVideosRef.current.has(meal.title)
        ) {
          continue;
        }
        inFlightVideosRef.current.add(meal.title);
        try {
          const video = await VideoService.resolveCookingVideo(
            meal.title,
            meal.ingredients?.map((i) => i.name),
            videoOpts
          );
          if (video?.videoUrl) {
            setDeckVideos((prev) => {
              const takenIds = new Set(
                Object.entries(prev)
                  .filter(([title]) => title !== meal.title)
                  .map(([, v]) => v.id)
                  .filter(Boolean)
              );
              let picked: MealVideoData = video;
              if (picked.id && takenIds.has(picked.id)) {
                const freshAlt = (video.alternates || []).find(
                  (alt) => alt?.videoUrl && (!alt.id || !takenIds.has(alt.id))
                );
                if (freshAlt) {
                  picked = freshAlt;
                }
              }
              return { ...prev, [meal.title]: picked };
            });
          } else {
            setNoVideoTitles((prev) => ({ ...prev, [meal.title]: true }));
          }
        } catch {
          // Transient error — let user revisit later without hiding dish
        } finally {
          inFlightVideosRef.current.delete(meal.title);
        }
      }
    })();

    if (eatingMode === 'home' && streamMeals.length > 0 && safeIndex >= streamMeals.length - 3) {
      rollService
        .rollNextMeal(mealPeriod, activeMeal?.title)
        .then((moreMeal) => {
          if (moreMeal && isMealGoalAppropriate(moreMeal, kitchenPass.bodyGoal)) {
            setCandidateMeals((prev) =>
              prev.some((m) => m.title.toLowerCase() === moreMeal.title.toLowerCase())
                ? prev
                : [...prev, moreMeal]
            );
          }
        })
        .catch(() => { });
    }

    return () => {
      cancelled = true;
    };
  }, [safeIndex, streamMeals, deckVideos, noVideoTitles, mealPeriod, activeMeal, eatingMode, kitchenPass.bodyGoal]);

  // Handle meals injected from Saved collection
  useEffect(() => {
    const injected = injectedDailyMeal || route.params?.injectedMeal;
    if (injected && injected.title) {
      const formatted: RolledMeal = {
        id: injected.id || `injected-${Date.now()}`,
        title: injected.title,
        subtitle: injected.subtitle || '',
        timeOfDay: mealPeriod,
        cookTimeMinutes: parseInt(injected.cookTime || '15', 10) || 15,
        estCost: typeof injected.costNumeric === 'number' ? injected.costNumeric : 2.0,
        imageUrl: MealImageService.isValidImageUrl(
          injected.imageUrl || injected.image || injected.resolvedImage
        )
          ? injected.imageUrl || injected.image || injected.resolvedImage
          : undefined,
        mamaTip: injected.mamaTip,
        ingredients: Array.isArray(injected.ingredients) ? injected.ingredients : [],
        steps: Array.isArray(injected.steps) ? injected.steps : [],
      };
      Promise.resolve().then(() => {
        setNoVideoTitles((prev) => {
          if (!prev[formatted.title]) return prev;
          const copy = { ...prev };
          delete copy[formatted.title];
          return copy;
        });
        setCandidateMeals((prev) => [
          formatted,
          ...prev.filter((m) => m.title !== formatted.title),
        ]);
        setActiveIndex(0);
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        if (injectedDailyMeal) setInjectedDailyMeal(null);
      });
    }
  }, [injectedDailyMeal, route.params?.injectedMeal, mealPeriod, setInjectedDailyMeal]);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => setIsScreenFocused(false);
    }, [])
  );

  // Switch Meal Period cleanly via human transition veil
  const handleSelectMealPeriod = useCallback(
    (nextPeriod: MealPeriod) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
      setPeriodMenuOpen(false);
      if (nextPeriod === mealPeriod) return;

      const currentShown = streamMeals.slice(0, 2).map((m) => m.title);
      setMealPeriod(nextPeriod);
      const nextHeading = getTimeOfDayHeading(nextPeriod);

      const freshSeed =
        eatingMode === 'outside'
          ? getOutsideSmartMealDeck(nextPeriod, kitchenPass)
          : getInitialMealDeck(nextPeriod, kitchenPass, 8, currentShown);

      runHumanCategorySwitch({
        label: `Loading ${nextHeading}...`,
        seedMeals: freshSeed,
        period: nextPeriod,
        pass: kitchenPass,
        pantry: pantryItems,
        mode: eatingMode,
      });
    },
    [mealPeriod, streamMeals, eatingMode, kitchenPass, pantryItems, runHumanCategorySwitch]
  );

  // Switch Body/Glow Goal cleanly via human transition veil
  const handleSelectGoal = useCallback(
    (nextGoal: BodyGoal) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
      setGoalPickerOpen(false);
      const cfg = BODY_GOAL_CONFIG[nextGoal];
      if (kitchenPass.planTier !== 'plus' && isProOnlyGoal(nextGoal)) {
        openPaywall(
          `${cfg.shortLabel} meal plans are part of Mama Dish Pro. Daily Energy stays free forever.`
        );
        return;
      }
      if (nextGoal === kitchenPass.bodyGoal) return;

      const updatedPass = preferencesStore.setBodyGoal(nextGoal);
      const currentShown = activeMeal ? [activeMeal.title] : [];

      // Clear per-goal video lookup caches so each category loads its own goal-intent clips cleanly
      setDeckVideos({});
      setNoVideoTitles({});
      inFlightVideosRef.current.clear();
      refreshedVideoTitlesRef.current.clear();

      const freshSeed =
        eatingMode === 'outside'
          ? getOutsideSmartMealDeck(mealPeriod, updatedPass)
          : getInitialMealDeck(mealPeriod, updatedPass, 8, currentShown);

      runHumanCategorySwitch({
        label: `Tuning for ${cfg.shortLabel}...`,
        seedMeals: freshSeed,
        period: mealPeriod,
        pass: updatedPass,
        pantry: pantryItems,
        mode: eatingMode,
      });
    },
    [
      kitchenPass.bodyGoal,
      kitchenPass.planTier,
      activeMeal,
      eatingMode,
      mealPeriod,
      pantryItems,
      openPaywall,
      runHumanCategorySwitch,
    ]
  );

  // Switch At Home <-> Buying Out cleanly via human transition veil
  const handleSelectEatingMode = useCallback(
    (nextMode: EatingMode) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
      setGoalPickerOpen(false);
      if (nextMode === eatingMode) return;

      livingMamaService.setEatingMode(nextMode);
      setEatingMode(nextMode);

      const currentShown = activeMeal ? [activeMeal.title] : [];
      const freshSeed =
        nextMode === 'outside'
          ? getOutsideSmartMealDeck(mealPeriod, kitchenPass)
          : getInitialMealDeck(mealPeriod, kitchenPass, 8, currentShown);

      runHumanCategorySwitch({
        label:
          nextMode === 'outside'
            ? 'Loading smart outside orders...'
            : 'Loading home meals...',
        seedMeals: freshSeed,
        period: mealPeriod,
        pass: kitchenPass,
        pantry: pantryItems,
        mode: nextMode,
      });
    },
    [eatingMode, activeMeal, mealPeriod, kitchenPass, pantryItems, runHumanCategorySwitch]
  );

  // Decisive Human "Pick For Me" (3D Dice Tumble -> Single Winner Reveal Card!)
  const executePickForMe = useCallback(async () => {
    if (isPickingMeal) return;
    advanceTourIfStep('pick');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    setPickedMeal(null);
    setIsPickingMeal(true);
    setPickRevealVisible(true);

    try {
      let chosen: RolledMeal | null = null;
      if (eatingMode === 'outside') {
        const outsidePool = getOutsideSmartMealDeck(mealPeriod, kitchenPass).filter(
          (m) => m.title !== activeMeal?.title
        );
        chosen =
          outsidePool[Math.floor(Math.random() * outsidePool.length)] ||
          outsidePool[0] ||
          activeMeal;
      } else {
        chosen = await rollService.rollNextMeal(mealPeriod, activeMeal?.title);
        if (chosen && !isMealGoalAppropriate(chosen, kitchenPass.bodyGoal)) {
          const safePool = getInitialMealDeck(mealPeriod, kitchenPass, 10, [
            activeMeal?.title || '',
          ]);
          chosen =
            safePool[Math.floor(Math.random() * safePool.length)] || safePool[0] || chosen;
        }
      }

      if (chosen) {
        const video = await VideoService.resolveCookingVideo(
          chosen.title,
          chosen.ingredients?.map((i) => i.name),
          { goal: kitchenPass.bodyGoal, mode: eatingMode }
        );
        if (video?.videoUrl) {
          setDeckVideos((prev) => ({ ...prev, [chosen!.title]: video }));
        }
        setPickedMeal(chosen);
        setCandidateMeals((prev) => [
          chosen!,
          ...prev.filter((m) => m.title.toLowerCase() !== chosen!.title.toLowerCase()),
        ]);
        setActiveIndex(0);
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
    } finally {
      setIsPickingMeal(false);
    }
  }, [isPickingMeal, eatingMode, mealPeriod, kitchenPass, activeMeal, advanceTourIfStep]);

  useShake(executePickForMe, {
    threshold: 1.55,
    minReversals: 3,
    shakeWindowMs: 650,
    timeout: 900,
    enabled:
      kitchenPass.shakeToRollEnabled !== false &&
      isScreenFocused &&
      (!isInsideTabs || activeTab === 'edit') &&
      !talkSheetVisible &&
      !scannerVisible &&
      !pickRevealVisible &&
      !recipeSheetOpen &&
      !passModalVisible,
  });

  const handleMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (viewport.height <= 0) return;
    const nextIdx = Math.max(
      0,
      Math.min(
        streamMeals.length - 1,
        Math.round(e.nativeEvent.contentOffset.y / viewport.height)
      )
    );
    if (nextIdx !== safeIndex) {
      const prevMeal = streamMeals[safeIndex];
      const started = slideDwellStartRef.current || Date.now();
      const dwellMs = Date.now() - started;
      if (prevMeal) {
        livingMamaService.recordSwipeBehavior(prevMeal.title, dwellMs);
      }
      slideDwellStartRef.current = Date.now();
      Haptics.selectionAsync().catch(() => { });
      setHasSwipedOnce(true);
      advanceTourIfStep('swipe');
      setIsVideoPaused(false);
      setActiveIndex(nextIdx);
    }
  };

  const scrollToSlide = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(streamMeals.length - 1, targetIdx));
      if (clamped === safeIndex) return;
      slideDwellStartRef.current = Date.now();
      setIsVideoPaused(false);
      setActiveIndex(clamped);
      flatListRef.current?.scrollToOffset({
        offset: clamped * viewport.height,
        animated: true,
      });
    },
    [streamMeals.length, safeIndex, viewport.height]
  );

  const executeDropActiveDish = useCallback(() => {
    if (!activeMeal) return;
    const dropped = activeMeal;
    const droppedIdx = safeIndex;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });

    Animated.timing(dropAnim, {
      toValue: 1,
      duration: 210,
      useNativeDriver: true,
    }).start(() => {
      preferencesStore.addNeverShowDish(dropped.title);
      setCandidateMeals((prev) => {
        const filtered = prev.filter((m) => m.title !== dropped.title);
        return filtered.length > 0
          ? filtered
          : getInitialMealDeck(mealPeriod, kitchenPass, 6);
      });
      setActiveIndex((prevIdx) => Math.max(0, Math.min(prevIdx, streamMeals.length - 2)));
      dropAnim.setValue(0);
      flashActionEcho(`Hidden · ${dropped.title}`, { meal: dropped, index: droppedIdx });
    });
  }, [activeMeal, safeIndex, dropAnim, mealPeriod, kitchenPass, streamMeals.length, flashActionEcho]);

  const handleUndoDrop = useCallback(() => {
    if (!droppedUndoMeal) return;
    const { meal, index } = droppedUndoMeal;
    preferencesStore.removeNeverShowDish(meal.title);
    setCandidateMeals((prev) => {
      const copy = [...prev.filter((m) => m.title !== meal.title)];
      copy.splice(Math.min(index, copy.length), 0, meal);
      return copy;
    });
    setActiveIndex(index);
    setDroppedUndoMeal(null);
    setActionEcho(null);
  }, [droppedUndoMeal]);

  const getActiveSaveKey = useCallback(
    (meal: RolledMeal | null): string => {
      if (!meal) return '';
      const vid = deckVideos[meal.title]?.id;
      return vid ? `${meal.id}::vid:${vid}` : meal.id;
    },
    [deckVideos]
  );

  const handleToggleSaveActive = useCallback(() => {
    if (!activeMeal) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    saveHeartScale.setValue(0.75);
    Animated.spring(saveHeartScale, {
      toValue: 1,
      friction: 4,
      tension: 210,
      useNativeDriver: true,
    }).start();
    const saveKey = getActiveSaveKey(activeMeal);
    const activeVidId = deckVideos[activeMeal.title]?.id;
    const currentlySaved = activeVidId
      ? savedMealIds.includes(saveKey)
      : savedTitles.includes(activeMeal.title.toLowerCase());
    if (currentlySaved) {
      const match = savedMealsService
        .getCachedMeals()
        .find((m) =>
          activeVidId
            ? m.mealId === saveKey
            : m.title.toLowerCase() === activeMeal.title.toLowerCase()
        );
      if (match) {
        savedMealsService.removeMeal(match.id).catch(() => { });
      }
      setSavedMealIds((prev) => prev.filter((id) => id !== saveKey));
      setSavedTitles((prev) =>
        prev.filter((t) => t !== activeMeal.title.toLowerCase())
      );
      flashActionEcho('Removed');
    } else {
      const rawCover = deckVideos[activeMeal.title]?.coverUrl || activeMeal.imageUrl;
      const validCover = MealImageService.isValidImageUrl(rawCover) ? rawCover : '';
      savedMealsService
        .saveMeal({
          mealId: saveKey,
          title: activeMeal.title,
          type: eatingMode === 'outside' ? 'eating_out' : 'home',
          cookTime: `${activeMeal.cookTimeMinutes} min`,
          cost: convertMealCost(
            activeMeal.estCost,
            kitchenPass.currencyCode,
            kitchenPass.currencySymbol
          ),
          costNumeric: activeMeal.estCost,
          imageUrl: validCover,
          recipeSteps: activeMeal.steps,
          ingredients: activeMeal.ingredients,
        })
        .catch(() => { });
      setSavedMealIds((prev) => (prev.includes(saveKey) ? prev : [...prev, saveKey]));
      setSavedTitles((prev) => [...prev, activeMeal.title.toLowerCase()]);
      flashActionEcho('Saved');
    }
  }, [
    activeMeal,
    savedTitles,
    savedMealIds,
    getActiveSaveKey,
    deckVideos,
    kitchenPass.currencyCode,
    kitchenPass.currencySymbol,
    eatingMode,
    flashActionEcho,
    saveHeartScale,
  ]);

  const steerStreamByFocus = useCallback(
    async (focusQuery: string, nextMode?: EatingMode) => {
      if (nextMode === 'outside') {
        handleSelectEatingMode('outside');
        return;
      }
      if (nextMode === 'home') {
        livingMamaService.setEatingMode('home');
        setEatingMode('home');
      }

      const reqId = ++switchReqIdRef.current;
      setSwitchingLabel(`Finding ${focusQuery}...`);

      const focusWords = focusQuery
        .split(/[,&/]|\band\b/i)
        .map((s) =>
          s
            .replace(/\b(only|have|got|with|some|just|buying|outside|eat|want)\b/gi, '')
            .trim()
        )
        .filter((w) => w.length >= 3);

      const effectiveIngredients = focusWords.length > 0 ? focusWords : pantryItems;

      try {
        const tailored = await rollService.generateLiveDailyDeck(
          mealPeriod,
          kitchenPass,
          effectiveIngredients
        );
        if (switchReqIdRef.current !== reqId) return;
        if (tailored && tailored.length > 0) {
          await runHumanCategorySwitch({
            label: `Finding ${focusQuery}...`,
            seedMeals: tailored,
            period: mealPeriod,
            pass: kitchenPass,
            pantry: effectiveIngredients,
            mode: 'home',
          });
          return;
        }
      } catch { }
      if (switchReqIdRef.current === reqId) {
        setSwitchingLabel(null);
      }
    },
    [handleSelectEatingMode, pantryItems, mealPeriod, kitchenPass, runHumanCategorySwitch]
  );

  const executeMamaActions = useCallback(
    (actions: MamaCommandAction[], spokenReply?: string, mood?: MamaPose) => {
      if (spokenReply) {
        showMamaSpeech(spokenReply, mood || 'welcoming', 4200);
      }
      for (const action of actions) {
        switch (action.type) {
          case 'SWIPE_NEXT':
            Haptics.selectionAsync().catch(() => { });
            scrollToSlide(safeIndex + 1);
            break;
          case 'SWIPE_PREV':
            Haptics.selectionAsync().catch(() => { });
            scrollToSlide(safeIndex - 1);
            break;
          case 'DROP_DISH':
            executeDropActiveDish();
            break;
          case 'OPEN_RECIPE':
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
            setRecipeSheetOpen(true);
            break;
          case 'CLOSE_RECIPE':
            setRecipeSheetOpen(false);
            break;
          case 'START_COOKING':
          case 'NEXT_STEP':
            setRecipeSheetOpen(true);
            break;
          case 'SAVE_DISH':
            handleToggleSaveActive();
            break;
          case 'SET_GOAL':
            handleSelectGoal(action.goal);
            break;
          case 'SWITCH_MODE':
            handleSelectEatingMode(action.mode);
            break;
          case 'STEER_FEED':
            steerStreamByFocus(action.focusQuery, action.mode);
            break;
        }
      }
    },
    [
      safeIndex,
      scrollToSlide,
      executeDropActiveDish,
      handleToggleSaveActive,
      handleSelectGoal,
      handleSelectEatingMode,
      steerStreamByFocus,
      showMamaSpeech,
    ]
  );

  const handleLoggedScannedPlate = useCallback(
    (scan: VisionScanResult, steerNextMeal: boolean) => {
      livingMamaService.recordScanUsed();
      livingMamaService.logPlateCheck({
        dishName: scan.dishName,
        verdictTag: scan.impactTag,
        goalDelta: scan.goalDelta,
        source: eatingMode,
      });
      flashActionEcho(`+${scan.goalDelta}% · ${scan.impactTag}`);
      showMamaSpeech(scan.mamaVerdict, scan.mood, 5000);
      if (steerNextMeal && scan.nextMealFocus) {
        steerStreamByFocus(scan.nextMealFocus);
      }
    },
    [eatingMode, flashActionEcho, showMamaSpeech, steerStreamByFocus]
  );

  const handleApplyScannedIngredients = useCallback(
    (ingredients: string[]) => {
      if (ingredients.length === 0) return;
      livingMamaService.recordScanUsed();
      pantryService
        .syncItems(ingredients.map((name) => ({ name, category: 'pantryStaples' })))
        .catch(() => { });
      setPantryItems(ingredients);
      steerStreamByFocus(ingredients.join(', '), 'home');
    },
    [steerStreamByFocus]
  );

  const handleMarkActiveMealEaten = (modeOverride?: EatingMode) => {
    if (!activeMeal) return;
    const effectiveMode = modeOverride || eatingMode;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
    const benefit = getDishGoalBenefit(activeMeal, kitchenPass.bodyGoal, effectiveMode);
    const delta = 34;
    livingMamaService.logPlateCheck({
      dishName: activeMeal.title,
      verdictTag: benefit.badge,
      goalDelta: delta,
      source: effectiveMode,
    });
    const updatedProgress = livingMamaService.getTodayGoalProgress();
    preferencesStore.recordMealDecision(activeMeal.title, 'cooked', activeMeal.estCost);
    decisionsService.log(activeMeal.id, activeMeal.title, 'cooked', activeMeal.estCost);
    setRecipeSheetOpen(false);
    setCelebrationMeal({
      title: activeMeal.title,
      estCost: activeMeal.estCost,
      goalDelta: delta,
      goalPercentAfter: updatedProgress.percent,
    });
  };

  const handlePullRefresh = useCallback(async () => {
    if (isRefreshingFeed) return;
    setIsRefreshingFeed(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (activeVideoId) {
      VideoService.markVideoSeen(activeVideoId);
    }
    // Clear active deck video bindings so getCachedVideo/resolveCookingVideo rotates to the next unseen clip!
    setDeckVideos({});
    setNoVideoTitles({});
    inFlightVideosRef.current.clear();
    const currentTitles = streamMeals.slice(0, 4).map((m) => m.title);
    const freshSeed =
      eatingMode === 'outside'
        ? livingMamaService.rotateMealsForFreshLaunch(
            getOutsideSmartMealDeck(mealPeriod, kitchenPass)
          )
        : livingMamaService.rotateMealsForFreshLaunch(
            getInitialMealDeck(mealPeriod, kitchenPass, 10, currentTitles)
          );
    try {
      await runHumanCategorySwitch({
        label: 'Refreshing your feed...',
        seedMeals: freshSeed,
        period: mealPeriod,
        pass: kitchenPass,
        pantry: pantryItems,
        mode: eatingMode,
      });
    } finally {
      setIsRefreshingFeed(false);
    }
  }, [
    isRefreshingFeed,
    activeVideoId,
    streamMeals,
    eatingMode,
    mealPeriod,
    kitchenPass,
    pantryItems,
    runHumanCategorySwitch,
  ]);

  const toggleStreamAudio = () => {
    Haptics.selectionAsync().catch(() => { });
    setIsStreamMuted((m) => {
      const next = !m;
      if (!next && !hasUnmutedOnce) {
        setHasUnmutedOnce(true);
      }
      livingMamaService.setPreferredMuted(next);
      return next;
    });
    setSoundIndicatorVisible(true);
    if (soundTimerRef.current) clearTimeout(soundTimerRef.current);
    soundTimerRef.current = setTimeout(() => {
      setSoundIndicatorVisible(false);
    }, 950);
  };

  const triggerHeartBurst = useCallback(() => {
    setHeartBurstVisible(true);
    heartScaleAnim.setValue(0.35);
    heartOpacityAnim.setValue(1);
    Animated.sequence([
      Animated.spring(heartScaleAnim, {
        toValue: 1.15,
        friction: 5,
        tension: 160,
        useNativeDriver: true,
      }),
      Animated.timing(heartOpacityAnim, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true,
      }),
    ]).start(() => setHeartBurstVisible(false));
  }, [heartScaleAnim, heartOpacityAnim]);

  const toggleVideoPause = useCallback(() => {
    Haptics.selectionAsync().catch(() => { });
    setIsVideoPaused((p) => !p);
  }, []);

  const handleVideoSurfaceTap = useCallback(
    (e: GestureResponderEvent) => {
      if (goalPickerOpen || periodMenuOpen) {
        setGoalPickerOpen(false);
        setPeriodMenuOpen(false);
        return;
      }
      const now = e.nativeEvent.timestamp;
      if (lastTapTimeRef.current > 0 && now - lastTapTimeRef.current < 260) {
        // Double-tap -> Save / Heart with animated burst (like Reels/TikTok reflex)
        if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
        lastTapTimeRef.current = 0;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        triggerHeartBurst();
        const activeVidId = activeMeal ? deckVideos[activeMeal.title]?.id : undefined;
        const alreadySaved = activeMeal
          ? activeVidId
            ? savedMealIds.includes(getActiveSaveKey(activeMeal))
            : savedTitles.includes(activeMeal.title.toLowerCase())
          : false;
        if (activeMeal && !alreadySaved) {
          handleToggleSaveActive();
        }
        return;
      }
      lastTapTimeRef.current = now;
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = setTimeout(() => {
        toggleVideoPause();
      }, 250);
    },
    [
      goalPickerOpen,
      periodMenuOpen,
      activeMeal,
      deckVideos,
      savedMealIds,
      getActiveSaveKey,
      savedTitles,
      handleToggleSaveActive,
      triggerHeartBurst,
      toggleVideoPause,
    ]
  );

  const effectiveGoal: BodyGoal =
    kitchenPass.planTier === 'plus' || !isProOnlyGoal(kitchenPass.bodyGoal)
      ? kitchenPass.bodyGoal
      : FREE_GOAL_ID;
  const activeGoalCfg =
    BODY_GOAL_CONFIG[effectiveGoal] || BODY_GOAL_CONFIG.balanced;
  const goalIcon = getGoalIconName(effectiveGoal);
  const isAudioDucked = mamaState === 'listening' || mamaState === 'talking' || talkSheetVisible;
  const activeVidId = activeMeal ? deckVideos[activeMeal.title]?.id : undefined;
  const isActiveSaved = activeMeal
    ? activeVidId
      ? savedMealIds.includes(getActiveSaveKey(activeMeal))
      : savedTitles.includes(activeMeal.title.toLowerCase())
    : false;

  const handleShareActiveDish = useCallback(async (meal: RolledMeal, creator?: string) => {
    Haptics.selectionAsync().catch(() => {});
    const handle = creator ? ` (via @${creator})` : '';
    try {
      await Share.share({
        message: `${meal.title} — ${meal.cookTimeMinutes} min${handle}\nFound on Mama Dish.`,
      });
    } catch {}
  }, []);

  const onRootLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (
      height > 100 &&
      (Math.abs(height - viewport.height) > 2 || Math.abs(width - viewport.width) > 2)
    ) {
      setViewport({ width, height });
    }
  };

  const openCreatorOnTikTok = (video: MealVideoData) => {
    const handle = video.author?.unique_id?.replace(/^@/, '').trim();
    if (!handle) return;
    const isNumeric = video.id && /^\d{10,}$/.test(video.id);
    const url = isNumeric
      ? `https://www.tiktok.com/@${encodeURIComponent(handle)}/video/${video.id}`
      : `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    Linking.openURL(url).catch(() => { });
  };

  const handleVideoPlaybackFailed = useCallback(
    (meal: RolledMeal, failedUrl: string) => {
      if (refreshedVideoTitlesRef.current.has(meal.title)) return;
      refreshedVideoTitlesRef.current.add(meal.title);
      const videoOpts = { goal: kitchenPass.bodyGoal, mode: eatingMode };
      VideoService.invalidateCachedVideo(meal.title, videoOpts);
      VideoService.resolveCookingVideo(
        meal.title,
        meal.ingredients?.map((i) => i.name),
        { ...videoOpts, forceFresh: true }
      )
        .then((fresh) => {
          if (fresh?.videoUrl && fresh.videoUrl !== failedUrl) {
            setDeckVideos((prev) => ({ ...prev, [meal.title]: fresh }));
          }
        })
        .catch(() => {});
    },
    [kitchenPass.bodyGoal, eatingMode]
  );

  const renderFullBleedSlide = ({
    item,
    index,
  }: {
    item: RolledMeal;
    index: number;
  }) => {
    const isCurrent = index === safeIndex;
    const resolvedVideo =
      deckVideos[item.title] ||
      VideoService.getCachedVideo(item.title, {
        goal: kitchenPass.bodyGoal,
        mode: eatingMode,
      });
    const dishSignal = getDishSpecificSignal(item, kitchenPass.bodyGoal, eatingMode);
    const rawCover = resolvedVideo?.coverUrl || item.imageUrl;
    const validCoverUrl = MealImageService.isValidImageUrl(rawCover)
      ? rawCover.trim()
      : undefined;

    const slideTransform = isCurrent
      ? {
        opacity: dropAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0],
        }),
        transform: [
          {
            translateY: dropAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -60],
            }),
          },
          {
            scale: dropAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0.88],
            }),
          },
        ],
      }
      : undefined;

    const tiltDeg = index % 2 === 0 ? '-2.1deg' : '1.9deg';
    const backTiltDeg = index % 2 === 0 ? '2.1deg' : '-1.9deg';
    const frameTop = Math.max(insets.top + 60, 68);
    const frameBottom = Math.max(insets.bottom + 18, 24);

    return (
      <Animated.View
        style={[
          styles.slidePage,
          { width: viewport.width, height: viewport.height },
          slideTransform,
        ]}
      >
        {/* Heavily blurred ambient glow behind tilted card (cinema-room color wash) */}
        {validCoverUrl ? (
          <Image
            source={{ uri: validCoverUrl }}
            style={styles.ambientGlowImage}
            blurRadius={42}
            resizeMode="cover"
          />
        ) : null}
        <View style={styles.ambientGlowScrim} pointerEvents="none" />

        {/* Subtle counter-tilted back card gives a stacked, editorial print feel */}
        <View
          pointerEvents="none"
          style={[
            styles.tiltedBackCard,
            {
              top: frameTop + 6,
              bottom: frameBottom - 2,
              transform: [{ rotate: backTiltDeg }, { scale: 0.965 }],
            },
          ]}
        />

        {/* Signature slightly tilted rounded video card with subtle spring settle */}
        <Animated.View
          style={[
            styles.tiltedVideoFrame,
            {
              top: frameTop,
              bottom: frameBottom,
              transform: [
                { rotate: tiltDeg },
                ...(isCurrent ? [{ scale: cardSettleAnim }] : []),
              ],
            },
          ]}
        >
          {validCoverUrl ? (
            <Image
              source={{ uri: validCoverUrl }}
              style={styles.fullBleedMedia}
              resizeMode="cover"
            />
          ) : (
            <Animated.View
              style={[styles.darkVelvetLoader, { opacity: shimmerPulse }]}
            />
          )}

          {isCurrent && resolvedVideo?.videoUrl ? (
            <MealVideoPlayer
              key={resolvedVideo.videoUrl}
              videoId={resolvedVideo.id}
              videoUrl={resolvedVideo.videoUrl}
              posterUrl={validCoverUrl}
              isActive={
                isCurrent &&
                !isVideoPaused &&
                isScreenFocused &&
                (!isInsideTabs || activeTab === 'edit') &&
                !scannerVisible &&
                !pickRevealVisible &&
                !passModalVisible
              }
              ducked={isAudioDucked}
              minimalChrome
              externalMuted={isStreamMuted}
              playbackSpeed={isCurrent && isSpeedBoosted ? 2 : 1}
              showScrubber={isCurrent}
              scrubberBottom={10}
              onPlaybackFailed={(failedUrl) => handleVideoPlaybackFailed(item, failedUrl)}
              creator={resolvedVideo.author}
            />
          ) : null}

          {/* Subtle Feathered Top & Bottom Gradients inside card */}
          <View style={styles.topGradientWrap} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor="#080A07" stopOpacity="0.4" />
                  <Stop offset="100%" stopColor="#080A07" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#topFade)" />
            </Svg>
          </View>

          <View style={styles.bottomGradientWrap} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor="#080A07" stopOpacity="0" />
                  <Stop offset="55%" stopColor="#080A07" stopOpacity="0.24" />
                  <Stop offset="100%" stopColor="#080A07" stopOpacity="0.72" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#bottomFade)" />
            </Svg>
          </View>
        </Animated.View>

        {/* Center tap zone: single-tap pause/play, double-tap save, hold for 2x */}
        <TouchableOpacity
          style={styles.videoTapZone}
          activeOpacity={1}
          delayLongPress={260}
          onPress={handleVideoSurfaceTap}
          onLongPress={() => {
            if (!isCurrent || isVideoPaused) return;
            Haptics.selectionAsync().catch(() => { });
            setIsSpeedBoosted(true);
          }}
          onPressOut={() => {
            if (isSpeedBoosted) {
              setIsSpeedBoosted(false);
            }
          }}
        />

        {/* Animated Heart Burst on double-tap */}
        {isCurrent && heartBurstVisible ? (
          <Animated.View
            style={[
              styles.centerHeartBurst,
              {
                opacity: heartOpacityAnim,
                transform: [{ scale: heartScaleAnim }],
              },
            ]}
            pointerEvents="none"
          >
            <Ionicons name="heart" size={76} color="#F87171" />
          </Animated.View>
        ) : null}

        {/* Crisp centered Play button when user paused the video */}
        {isCurrent && isVideoPaused && resolvedVideo?.videoUrl ? (
          <View style={styles.centerPlayBadge} pointerEvents="none">
            <Ionicons name="play" size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
        ) : null}

        {/* ONE SLEEK, SCULPTED FOOD CAPSULE (stays straight for crisp readability) */}
        <View
          style={[
            styles.bottomStoryWrap,
            { bottom: Math.max(insets.bottom + 36, 44) },
          ]}
          pointerEvents="box-none"
        >
          <TouchableOpacity
            style={styles.dishGlassCapsule}
            activeOpacity={0.88}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
              advanceTourIfStep('recipe');
              setRecipeSheetOpen(true);
            }}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.dishCapsuleTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.dishCapsuleMeta} numberOfLines={1}>
                {dishSignal.metricPill}
                {'  ·  '}
                {eatingMode === 'outside'
                  ? 'Order out'
                  : `${item.cookTimeMinutes} min`}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.capsuleShareBtn}
              onPress={(e) => {
                e.stopPropagation();
                handleShareActiveDish(item, resolvedVideo?.author?.unique_id);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Share dish"
            >
              <Ionicons name="share-outline" size={16} color="rgba(255,252,247,0.9)" />
            </TouchableOpacity>

            <View style={styles.dishCapsuleChevron}>
              <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
            </View>
          </TouchableOpacity>

          {resolvedVideo?.author?.unique_id ? (
            <TouchableOpacity
              onPress={() => openCreatorOnTikTok(resolvedVideo)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.creatorChip}
            >
              <Ionicons name="musical-notes-outline" size={11} color="#D9E5C3" />
              <Text style={styles.creatorHandleText}>
                @{resolvedVideo.author.unique_id}
              </Text>
              <Ionicons name="open-outline" size={10.5} color="rgba(248,245,239,0.68)" />
            </TouchableOpacity>
          ) : null}
        </View>
      </Animated.View>
    );
  };

  return (
    <View style={styles.rootBlack} onLayout={onRootLayout}>
      <StatusBar style="light" />

      {/* 1. 100% EDGE-TO-EDGE FULL-SCREEN STREAM */}
      <FlatList
        ref={flatListRef}
        data={streamMeals}
        extraData={{
          safeIndex,
          deckVideos,
          isStreamMuted,
          isVideoPaused,
          isSpeedBoosted,
          isAudioDucked,
          eatingMode,
          hasSwipedOnce,
          hasUnmutedOnce,
          viewportHeight: viewport.height,
        }}
        keyExtractor={(item, idx) => `${item.id || item.title}-${idx}`}
        renderItem={renderFullBleedSlide}
        pagingEnabled
        snapToInterval={viewport.height}
        snapToAlignment="start"
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, index) => ({
          length: viewport.height,
          offset: viewport.height * index,
          index,
        })}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshingFeed}
            onRefresh={handlePullRefresh}
            progressViewOffset={Math.max(insets.top + 56, 64)}
            tintColor="#FFFCF7"
            colors={[colors.primary]}
          />
        }
        onMomentumScrollEnd={handleMomentumScrollEnd}
      />

      {/* Calm Human Category-Switch Veil (waits until lead video is ready so it never flashes grey or jumps twice) */}
      {switchingLabel ? (
        <View style={styles.switchVeilOverlay} pointerEvents="auto">
          <MamaCharacter pose="cooking" size={76} isSpeaking={false} />
          <Text style={styles.switchVeilText}>{switchingLabel}</Text>
        </View>
      ) : null}

      {soundIndicatorVisible ? (
        <View style={styles.centerSoundFeedback} pointerEvents="none">
          <Ionicons
            name={isStreamMuted ? 'volume-mute' : 'volume-high'}
            size={24}
            color="#FFFFFF"
          />
          <Text style={styles.centerSoundText}>
            {isStreamMuted ? 'Muted' : 'Sound on'}
          </Text>
        </View>
      ) : null}

      {isSpeedBoosted ? (
        <View
          style={[styles.speedBoostPill, { top: Math.max(insets.top + 56, 64) }]}
          pointerEvents="none"
        >
          <Ionicons name="play-forward" size={12} color="#181B15" />
          <Text style={styles.speedBoostText}>2x</Text>
        </View>
      ) : null}

      {/* 2. TOP SMOKED-GLASS BAR */}
      <View
        style={[styles.topGlassBar, { top: Math.max(insets.top + 8, 16) }]}
        pointerEvents="box-none"
      >
        <View style={styles.topLeftCluster}>
          <TouchableOpacity
            style={[styles.glassPill, periodMenuOpen && styles.glassPillActive]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              setGoalPickerOpen(false);
              setPeriodMenuOpen((prev) => !prev);
            }}
            activeOpacity={0.82}
          >
            <Text style={styles.glassPillTitle}>{periodTitle}</Text>
            <Ionicons
              name={periodMenuOpen ? 'chevron-up' : 'chevron-down'}
              size={12}
              color="rgba(255,255,255,0.85)"
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.goalMeterPill, goalPickerOpen && styles.glassPillActive]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              advanceTourIfStep('goal');
              setPeriodMenuOpen(false);
              setGoalPickerOpen((prev) => !prev);
            }}
            activeOpacity={0.84}
          >
            {goalProgress.percent > 0 ? (
              <View
                style={[
                  styles.goalMeterFillBg,
                  { width: `${Math.min(100, goalProgress.percent)}%` },
                ]}
              />
            ) : null}
            <Ionicons name={goalIcon} size={13} color="#D9E5C3" />
            <Text style={styles.glassPillSubText} numberOfLines={1}>
              {activeGoalCfg.shortLabel}
              {goalProgress.percent > 0 ? ` · ${goalProgress.percent}%` : ''}
            </Text>
            <Ionicons
              name={goalPickerOpen ? 'chevron-up' : 'chevron-down'}
              size={12}
              color="rgba(255,255,255,0.75)"
            />
          </TouchableOpacity>
        </View>

        <View style={styles.topRightCluster}>
          <TouchableOpacity
            style={styles.glassIconCircle}
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              if (isInsideTabs) {
                setActiveTab('collection');
              } else {
                navigation.navigate('YourCollection');
              }
            }}
            accessibilityLabel="Saved meals"
          >
            <Ionicons name="bookmark-outline" size={17} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.glassIconCircle}
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              setPassModalInitialTab('account');
              setPassModalVisible(true);
            }}
            accessibilityLabel="Profile and settings"
          >
            {(isLoggedIn && user) || user ? (
              <Text style={styles.profileInitial}>
                {(user?.name?.trim() || user?.email || 'M').charAt(0).toUpperCase()}
              </Text>
            ) : (
              <Ionicons name="person-outline" size={17} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Meal Period Dropdown Menu */}
      {periodMenuOpen ? (
        <View
          style={[styles.periodDropdown, { top: Math.max(insets.top + 52, 60) }]}
        >
          {MEAL_PERIOD_OPTIONS.map((opt) => {
            const selected = opt.id === mealPeriod;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[
                  styles.periodOptionRow,
                  selected && styles.periodOptionRowActive,
                ]}
                onPress={() => handleSelectMealPeriod(opt.id)}
              >
                <Ionicons
                  name={opt.icon}
                  size={15}
                  color={selected ? '#181B15' : '#F8F5EF'}
                />
                <Text
                  style={[
                    styles.periodOptionText,
                    selected && styles.periodOptionTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
                {selected ? (
                  <Ionicons name="checkmark" size={15} color="#181B15" />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {/* Goal Switcher & Weekly Plan Progress */}
      {goalPickerOpen ? (
        <View
          style={[
            styles.goalPopover,
            {
              top: Math.max(insets.top + 52, 60),
              maxHeight: Math.round(viewport.height * 0.6),
            },
          ]}
        >
          <View style={styles.goalChipsWrap}>
            {GOAL_CHIP_ORDER.map((gId) => {
              const cfg = BODY_GOAL_CONFIG[gId];
              const locked = kitchenPass.planTier !== 'plus' && isProOnlyGoal(gId);
              const selected = !locked && effectiveGoal === gId;
              return (
                <TouchableOpacity
                  key={gId}
                  style={[
                    styles.goalSelectChip,
                    selected && styles.goalSelectChipActive,
                    locked && { opacity: 0.78 },
                  ]}
                  onPress={() => handleSelectGoal(gId)}
                >
                  <Text
                    style={[
                      styles.goalSelectChipText,
                      selected && styles.goalSelectChipTextActive,
                    ]}
                  >
                    {cfg.shortLabel}
                  </Text>
                  {locked ? (
                    <Ionicons
                      name="lock-closed"
                      size={10.5}
                      color="rgba(248, 245, 239, 0.72)"
                    />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 7-Day Weekly Strip + Open Full Food Calendar */}
          <View style={styles.weeklyStripSection}>
            <View style={styles.weeklyHeaderRow}>
              <Text style={styles.todayPlatesHeading}>
                {planStreak >= 1 ? `${planStreak}-day streak` : 'This week'}
              </Text>
              <TouchableOpacity
                style={styles.openCalendarBtn}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setGoalPickerOpen(false);
                  setCalendarVisible(true);
                }}
              >
                <Ionicons name="calendar-outline" size={13} color="#D9E5C3" />
                <Text style={styles.openCalendarText}>Calendar</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.weekDotsRow}>
              {weeklyStrip.map((day) => (
                <View key={day.dateKey} style={styles.weekDotItem}>
                  <View
                    style={[
                      styles.weekDotCircle,
                      day.percent >= 60 && styles.weekDotFilled,
                      day.count > 0 && day.percent < 60 && styles.weekDotPartial,
                      day.isToday && styles.weekDotToday,
                    ]}
                  />
                  <Text style={styles.weekDotLetter}>{day.dayLetter}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Today's Logged Plates (Compact cap — full list lives in Calendar) */}
          {todayPlates.length > 0 ? (
            <View style={styles.todayPlatesBlock}>
              <View style={styles.weeklyHeaderRow}>
                <Text style={styles.todayPlatesHeading}>
                  Today · {goalProgress.percent}%
                </Text>
                {todayPlates.length > 2 ? (
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setGoalPickerOpen(false);
                      setCalendarVisible(true);
                    }}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text style={styles.seeAllPlatesLink}>
                      +{todayPlates.length - 2} more
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {todayPlates.slice(0, 2).map((plate) => (
                <View key={plate.id} style={styles.todayPlateRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.todayPlateTitle} numberOfLines={1}>
                      {plate.dishName}
                    </Text>
                    <Text style={styles.todayPlateMeta} numberOfLines={1}>
                      +{plate.goalDelta}% · {plate.verdictTag}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.hadAgainBtn}
                    onPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                      livingMamaService.logPlateCheck({
                        dishName: plate.dishName,
                        verdictTag: plate.verdictTag,
                        goalDelta: plate.goalDelta,
                        source: plate.source,
                      });
                      flashActionEcho(`+${plate.goalDelta}% · Logged again`);
                    }}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityLabel={`Log ${plate.dishName} again`}
                  >
                    <Text style={styles.hadAgainBtnText}>Had again</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.todayPlateRemoveBtn}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      livingMamaService.removeLoggedPlate(plate.id);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={`Remove ${plate.dishName}`}
                  >
                    <Ionicons name="close" size={14} color="rgba(248,245,239,0.7)" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* 3. RIGHT-SIDE ACTION RAIL (Mama · Scan · Pick · Save · Recipe · Sound) */}
      <View
        style={[
          styles.rightGlassRail,
          { bottom: Math.max(insets.bottom + 22, 30) },
        ]}
        pointerEvents="box-none"
      >
        <LivingMamaPresence
          state={talkSheetVisible ? 'listening' : mamaState}
          pose={mamaPose}
          caption={!talkSheetVisible ? mamaCaption : null}
          actionEcho={actionEcho}
          onUndoAction={droppedUndoMeal ? handleUndoDrop : null}
          size={52}
          captionSide="left"
          onPress={() => {
            setGoalPickerOpen(false);
            setPeriodMenuOpen(false);
            setTalkSheetVisible(true);
          }}
        />

        {/* Real AI Camera Scanner */}
        <TouchableOpacity
          style={styles.railActionBtn}
          activeOpacity={0.84}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
            advanceTourIfStep('scan');
            setGoalPickerOpen(false);
            setPeriodMenuOpen(false);
            if (!livingMamaService.canUseScan()) {
              openPaywall(
                "You've used today's 2 free scans. Go Pro for unlimited plate & fridge scans."
              );
              return;
            }
            setScannerVisible(true);
          }}
        >
          <View style={[styles.railGlassCircle, styles.railScanAccent]}>
            <Ionicons name="scan-outline" size={21} color="#FFFCF7" />
          </View>
          <Text style={styles.railLabel}>Scan</Text>
        </TouchableOpacity>

        {/* Decisive Pick For Me (Opens 3D Dice -> Winner Reveal Card) */}
        <TouchableOpacity
          style={styles.railActionBtn}
          activeOpacity={0.84}
          onPress={executePickForMe}
        >
          <View style={styles.railGlassCircle}>
            <Ionicons name="dice-outline" size={21} color="#FFFFFF" />
          </View>
          <Text style={styles.railLabel}>Pick</Text>
        </TouchableOpacity>

        {/* Save */}
        <TouchableOpacity
          style={styles.railActionBtn}
          activeOpacity={0.84}
          onPress={handleToggleSaveActive}
        >
          <View style={styles.railGlassCircle}>
            <Animated.View style={{ transform: [{ scale: saveHeartScale }] }}>
              <Ionicons
                name={isActiveSaved ? 'heart' : 'heart-outline'}
                size={22}
                color={isActiveSaved ? '#F87171' : '#FFFFFF'}
              />
            </Animated.View>
          </View>
          <Text style={styles.railLabel}>{isActiveSaved ? 'Saved' : 'Save'}</Text>
        </TouchableOpacity>

        {/* Sound Mute / Unmute */}
        <TouchableOpacity
          style={styles.railActionBtn}
          activeOpacity={0.84}
          onPress={toggleStreamAudio}
        >
          <View style={[styles.railGlassCircle, styles.railGlassCircleSmall]}>
            <Ionicons
              name={isStreamMuted ? 'volume-mute' : 'volume-high'}
              size={16}
              color="#FFFFFF"
            />
          </View>
        </TouchableOpacity>
      </View>

      {/* 4. KEYBOARD-SAFE LIVE MAMA CONVERSATION SHEET */}
      <MamaTalkSheetModal
        visible={talkSheetVisible}
        activeMeal={activeMeal}
        eatingMode={eatingMode}
        initialPrompt={talkInitialPrompt}
        onConsumedInitialPrompt={() => setTalkInitialPrompt(null)}
        onClose={() => {
          setTalkInitialPrompt(null);
          setTalkSheetVisible(false);
        }}
        onLimitReached={openPaywall}
        onExecuteActions={executeMamaActions}
      />

      {/* 5. REAL CAMERA VISION FOOD & FRIDGE SCANNER */}
      <MamaVisionScanModal
        visible={scannerVisible}
        bodyGoal={kitchenPass.bodyGoal}
        onClose={() => setScannerVisible(false)}
        onLoggedPlate={handleLoggedScannedPlate}
        onApplyScannedIngredients={handleApplyScannedIngredients}
      />

      {/* 6. DECISIVE "PICK FOR ME" 3D DICE REVEAL MODAL */}
      <RollRevealModal
        visible={pickRevealVisible}
        meal={pickedMeal}
        deckMeals={streamMeals}
        isRolling={isPickingMeal}
        kitchenPass={kitchenPass}
        onClose={() => setPickRevealVisible(false)}
        onCookNow={() => {
          setPickRevealVisible(false);
          setRecipeSheetOpen(true);
        }}
        onSpinAgain={executePickForMe}
      />

      {/* 7. SPRING-ANIMATED RECIPE SHEET */}
      <RecipeHalfSheet
        visible={recipeSheetOpen}
        meal={activeMeal}
        bodyGoal={kitchenPass.bodyGoal}
        eatingMode={eatingMode}
        isSaved={isActiveSaved}
        mamaLine={mamaCaption || activeMeal?.mamaTip || ''}
        mamaPose={mamaPose}
        onClose={() => setRecipeSheetOpen(false)}
        onToggleSave={handleToggleSaveActive}
        onAskMama={() => {
          setTalkInitialPrompt(null);
          setTalkSheetVisible(true);
        }}
        onAskSwap={() => {
          setTalkInitialPrompt('Swap an ingredient');
          setTalkSheetVisible(true);
        }}
        onHideDish={executeDropActiveDish}
        onOpenScanner={() => {
          if (!livingMamaService.canUseScan()) {
            openPaywall(
              "You've used today's 2 free scans. Go Pro for unlimited plate & fridge scans."
            );
            return;
          }
          setScannerVisible(true);
        }}
        onPlannedMeal={(msg) => flashActionEcho(msg)}
        onMarkEaten={handleMarkActiveMealEaten}
      />

      <MamaFamilyCelebrationModal
        visible={Boolean(celebrationMeal)}
        dishTitle={celebrationMeal?.title || ''}
        homeCostFormatted={convertMealCost(
          celebrationMeal?.estCost || 2.0,
          kitchenPass.currencyCode,
          kitchenPass.currencySymbol
        )}
        savedVsTakeoutFormatted={
          preferencesStore.getTotalSavedFormatted() ||
          convertMealCost(
            (celebrationMeal?.estCost || 2.0) * 1.6,
            kitchenPass.currencyCode,
            kitchenPass.currencySymbol
          )
        }
        mealsCookedCount={Math.max(1, kitchenPass.totalMealsCooked || 1)}
        goalLabel={activeGoalCfg.shortLabel}
        goalDelta={celebrationMeal?.goalDelta ?? 34}
        goalPercentAfter={celebrationMeal?.goalPercentAfter}
        onClaimReward={() => setCelebrationMeal(null)}
      />

      <FoodCalendarModal
        visible={calendarVisible}
        goalLabel={activeGoalCfg.shortLabel}
        streakCount={planStreak}
        isPro={preferencesStore.isMamaPlus()}
        activeMeal={activeMeal}
        onClose={() => setCalendarVisible(false)}
        onRequirePro={openPaywall}
        onOpenMarketList={() => setMarketListVisible(true)}
        onCompletedPlan={(plate) => {
          flashActionEcho(`+${plate.goalDelta}% · ${plate.dishName}`);
        }}
        onRelogPlate={(plate: LoggedPlateItem) => {
          livingMamaService.logPlateCheck({
            dishName: plate.dishName,
            verdictTag: plate.verdictTag,
            goalDelta: plate.goalDelta,
            source: plate.source,
          });
          flashActionEcho(`+${plate.goalDelta}% · Logged again`);
        }}
        onRemovePlate={(plateId: string) => {
          livingMamaService.removeLoggedPlate(plateId);
        }}
      />

      <SmartMarketListModal
        visible={marketListVisible}
        meals={[
          ...savedMealsService
            .getCachedMeals()
            .filter((m) => Array.isArray(m.ingredients) && m.ingredients.length > 0)
            .map((m) => ({
              title: m.title,
              ingredients: m.ingredients as { name: string; amount: string }[],
            })),
          ...livingMamaService
            .getUpcomingPlannedMeals()
            .filter((p) => p.mode === 'home' && p.ingredients.length > 0)
            .map((p) => ({ title: p.title, ingredients: p.ingredients })),
        ]}
        homeStaples={pantryItems}
        sourceLabel="Saved & Planned Meals"
        onClose={() => setMarketListVisible(false)}
      />

      <KitchenPassModal
        visible={passModalVisible}
        onClose={() => setPassModalVisible(false)}
        initialTab={passModalInitialTab}
      />

      <MamaPaywallModal
        visible={paywallVisible}
        reasonLabel={paywallReason}
        onClose={() => {
          setPaywallVisible(false);
          setPaywallReason(undefined);
        }}
        onSubscribed={() => {
          setPaywallReason(undefined);
          setToastMessage('Mama Dish Pro unlocked.');
        }}
      />

      <TactileToast
        visible={Boolean(toastMessage)}
        message={toastMessage || ''}
        onDismiss={() => setToastMessage(null)}
      />

      {activeTourStep ? (
        <FeedTourOverlay
          visible={
            isTourActive &&
            !switchingLabel &&
            !scannerVisible &&
            !pickRevealVisible &&
            !recipeSheetOpen &&
            !calendarVisible &&
            !talkSheetVisible &&
            !passModalVisible &&
            !paywallVisible
          }
          step={activeTourStep}
          topInset={insets.top}
          bottomInset={insets.bottom}
          onNext={handleTourNext}
          onSkip={handleTourSkip}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  rootBlack: {
    flex: 1,
    backgroundColor: '#111310',
  },
  slidePage: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#121510',
  },
  ambientGlowImage: {
    position: 'absolute',
    top: -40,
    left: -40,
    right: -40,
    bottom: -40,
    opacity: 0.72,
  },
  ambientGlowScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(14, 17, 12, 0.28)',
  },
  tiltedBackCard: {
    position: 'absolute',
    left: 20,
    right: 20,
    borderRadius: 28,
    backgroundColor: '#1B2017',
    borderWidth: 1,
    borderColor: 'rgba(217, 229, 195, 0.14)',
  },
  tiltedVideoFrame: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#191D16',
    borderWidth: 1,
    borderColor: 'rgba(255, 252, 247, 0.18)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 14,
  },
  fullBleedMedia: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  darkVelvetLoader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#1D221A',
  },
  topGradientWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
  },
  bottomGradientWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 220,
  },
  videoTapZone: {
    position: 'absolute',
    top: 96,
    left: 0,
    right: 84,
    bottom: 145,
  },
  switchVeilOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 18, 14, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    zIndex: 44,
  },
  switchVeilText: {
    color: '#F8F5EF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  centerHeartBurst: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    zIndex: 28,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
  },
  todayPlatesBlock: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    paddingTop: 10,
    gap: 7,
  },
  weeklyStripSection: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    paddingTop: 10,
    gap: 8,
  },
  weeklyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  openCalendarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 11,
    backgroundColor: 'rgba(217, 229, 195, 0.14)',
  },
  openCalendarText: {
    color: '#D9E5C3',
    fontSize: 11,
    fontWeight: '700',
  },
  weekDotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  weekDotItem: {
    alignItems: 'center',
    gap: 4,
  },
  weekDotCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  weekDotFilled: {
    backgroundColor: colors.primary,
    borderColor: '#D9E5C3',
  },
  weekDotPartial: {
    backgroundColor: 'rgba(88, 103, 58, 0.4)',
    borderColor: 'rgba(217, 229, 195, 0.65)',
  },
  weekDotToday: {
    borderColor: '#FFFCF7',
    borderWidth: 1.5,
  },
  weekDotLetter: {
    fontSize: 10,
    fontWeight: '700',
    color: 'rgba(248, 245, 239, 0.65)',
  },
  todayPlatesHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: '#D9E5C3',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  seeAllPlatesLink: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(217, 229, 195, 0.9)',
  },
  todayPlateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
  },
  todayPlateTitle: {
    color: '#FFFCF7',
    fontSize: 12.5,
    fontWeight: '700',
  },
  todayPlateMeta: {
    color: 'rgba(248, 245, 239, 0.65)',
    fontSize: 11,
    fontWeight: '500',
  },
  hadAgainBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 11,
    backgroundColor: 'rgba(217, 229, 195, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(217, 229, 195, 0.3)',
  },
  hadAgainBtnText: {
    color: '#D9E5C3',
    fontSize: 10.5,
    fontWeight: '700',
  },
  todayPlateRemoveBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerPlayBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '44%',
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(16, 19, 15, 0.56)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25,
  },
  centerSoundFeedback: {
    position: 'absolute',
    alignSelf: 'center',
    top: '44%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 24,
    backgroundColor: 'rgba(16, 19, 15, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    zIndex: 40,
  },
  centerSoundText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  topGestureHintPill: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(18, 21, 17, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(217, 229, 195, 0.25)',
    zIndex: 28,
  },
  topGestureHintText: {
    color: '#D9E5C3',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  speedBoostPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(248, 245, 239, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    zIndex: 42,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  speedBoostText: {
    color: '#181B15',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  topGlassBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 30,
  },
  topLeftCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 1,
  },
  topRightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  glassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 18,
    backgroundColor: 'rgba(18, 21, 17, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  glassPillActive: {
    borderColor: 'rgba(255, 252, 247, 0.45)',
    backgroundColor: 'rgba(28, 33, 25, 0.85)',
  },
  goalMeterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(18, 21, 17, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    maxWidth: 184,
    overflow: 'hidden',
    position: 'relative',
  },
  goalMeterFillBg: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(88, 103, 58, 0.72)',
  },
  glassPillTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  glassPillSubText: {
    color: '#F8F5EF',
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  glassIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(18, 21, 17, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInitial: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  periodDropdown: {
    position: 'absolute',
    left: 14,
    width: 178,
    backgroundColor: 'rgba(18, 21, 17, 0.95)',
    borderRadius: 20,
    padding: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    gap: 3,
    zIndex: 46,
  },
  periodOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  periodOptionRowActive: {
    backgroundColor: '#F8F5EF',
  },
  periodOptionText: {
    flex: 1,
    color: '#F8F5EF',
    fontSize: 13,
    fontWeight: '700',
  },
  periodOptionTextActive: {
    color: '#181B15',
  },
  goalPopover: {
    position: 'absolute',
    left: 14,
    right: 14,
    backgroundColor: 'rgba(18, 21, 17, 0.95)',
    borderRadius: 22,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    gap: 11,
    overflow: 'hidden',
    zIndex: 45,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeOptionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeOptionBtnActive: {
    backgroundColor: '#F8F5EF',
  },
  modeOptionText: {
    color: 'rgba(248, 245, 239, 0.85)',
    fontSize: 12,
    fontWeight: '700',
  },
  modeOptionTextActive: {
    color: '#181B15',
  },
  goalChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  goalSelectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  goalSelectChipActive: {
    backgroundColor: colors.primary,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  goalSelectChipText: {
    color: 'rgba(248, 245, 239, 0.84)',
    fontSize: 12,
    fontWeight: '600',
  },
  goalSelectChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  rightGlassRail: {
    position: 'absolute',
    right: 12,
    alignItems: 'flex-end',
    gap: 12,
    zIndex: 35,
  },
  railActionBtn: {
    alignItems: 'center',
    gap: 2,
    width: 60,
  },
  railGlassCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(18, 21, 17, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  railScanAccent: {
    backgroundColor: 'rgba(88, 103, 58, 0.88)',
    borderColor: 'rgba(255, 252, 247, 0.34)',
  },
  railGlassCircleSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  railLabel: {
    color: '#FFFCF7',
    fontSize: 10.5,
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bottomStoryWrap: {
    position: 'absolute',
    left: 14,
    right: 84,
    gap: 6,
    zIndex: 20,
  },
  dishGlassCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(18, 21, 17, 0.78)',
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  dishCapsuleTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  dishCapsuleMeta: {
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(248, 245, 239, 0.78)',
  },
  dishCapsuleChevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleShareBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  firstSwipeHintRow: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  firstSwipeHintText: {
    color: 'rgba(217, 229, 195, 0.78)',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  creatorChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(18, 21, 17, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  creatorRowBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
  },
  creatorHandleText: {
    color: 'rgba(248, 245, 239, 0.72)',
    fontSize: 11.5,
    fontWeight: '600',
  },
});

export default YourDailyEdit;
