import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Share,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../theme/colors';
import { RolledMeal } from '../../../services/api/rollService';
import { BodyGoal } from '../../../services/preferencesStore';
import { MamaPose } from '../../../components/common/MamaCharacter';
import {
  EatingMode,
  getDateKeyForOffset,
  getSmartOrderGuide,
  livingMamaService,
} from '../../../services/livingMamaService';
import { useModalBottomInset } from '../../../hooks/useBottomNavInset';

interface RecipeHalfSheetProps {
  visible: boolean;
  meal: RolledMeal | null;
  bodyGoal: BodyGoal;
  eatingMode: EatingMode;
  isSaved: boolean;
  mamaLine: string;
  mamaPose: MamaPose;
  onClose: () => void;
  onToggleSave: () => void;
  onAskMama: () => void;
  onAskSwap?: () => void;
  onHideDish?: () => void;
  onOpenScanner?: () => void;
  onPlannedMeal?: (label: string) => void;
  onMarkEaten: (modeOverride?: EatingMode) => void;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const scaleAmount = (amount: string, portions: 1 | 2): string => {
  if (portions === 1 || !amount) return amount;
  if (/^1\/2\b/.test(amount.trim())) return amount.replace(/^1\/2/, '1');
  if (/^1\/4\b/.test(amount.trim())) return amount.replace(/^1\/4/, '1/2');
  return amount.replace(/(\d+(?:\.\d+)?)/, (m) => {
    const val = parseFloat(m);
    if (isNaN(val)) return m;
    const doubled = val * 2;
    return Number.isInteger(doubled) ? String(doubled) : doubled.toFixed(1);
  });
};

function extractStepMinutes(text: string): number | null {
  if (!text) return null;
  const match = text.match(/(\d+)(?:\s*(?:-|to)\s*\d+)?\s*(?:min|mins|minute|minutes)\b/i);
  if (!match) return null;
  const mins = parseInt(match[1], 10);
  if (!Number.isFinite(mins) || mins < 1 || mins > 180) return null;
  return mins;
}

function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const RecipeHalfSheet: React.FC<RecipeHalfSheetProps> = ({
  visible,
  meal,
  bodyGoal,
  eatingMode,
  isSaved,
  onClose,
  onToggleSave,
  onAskMama,
  onAskSwap,
  onHideDish,
  onOpenScanner,
  onPlannedMeal,
  onMarkEaten,
}) => {
  const bottomInset = useModalBottomInset(16);
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT * 0.75)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const mealKey = meal?.title || '';
  const [sheetState, setSheetState] = useState<{
    key: string;
    portions: 1 | 2;
    checkedIngredients: string[];
    doneSteps: number[];
    viewMode?: EatingMode;
    plannedTomorrow?: boolean;
  }>({
    key: mealKey,
    portions: 1,
    checkedIngredients: [],
    doneSteps: [],
  });

  const [stepTimer, setStepTimer] = useState<{
    mealKey: string;
    stepIdx: number;
    remainingSeconds: number;
    isRunning: boolean;
  } | null>(null);

  const activeTimer =
    visible && stepTimer && stepTimer.mealKey === mealKey ? stepTimer : null;
  const isTimerRunning = Boolean(activeTimer?.isRunning && activeTimer.remainingSeconds > 0);

  useEffect(() => {
    if (!isTimerRunning) return;
    const intervalId = setInterval(() => {
      setStepTimer((prev) => {
        if (!prev || !prev.isRunning) return prev;
        if (prev.remainingSeconds <= 1) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setSheetState((sPrev) => {
            const base =
              sPrev.key === prev.mealKey
                ? sPrev
                : {
                  key: prev.mealKey,
                  portions: 1 as const,
                  checkedIngredients: [],
                  doneSteps: [],
                };
            return base.doneSteps.includes(prev.stepIdx)
              ? base
              : { ...base, doneSteps: [...base.doneSteps, prev.stepIdx] };
          });
          return { ...prev, remainingSeconds: 0, isRunning: false };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => clearInterval(intervalId);
  }, [isTimerRunning]);

  const startStepTimer = (stepIdx: number, minutes: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setStepTimer({
      mealKey,
      stepIdx,
      remainingSeconds: minutes * 60,
      isRunning: true,
    });
  };

  useEffect(() => {
    if (visible) {
      translateY.setValue(SCREEN_HEIGHT * 0.72);
      backdropOpacity.setValue(0);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          damping: 22,
          stiffness: 190,
          mass: 0.85,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, translateY, backdropOpacity]);

  const animateClose = (afterClose?: () => void) => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT * 0.75,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setStepTimer(null);
      onClose();
      if (afterClose) afterClose();
    });
  };

  if (!visible || !meal) return null;

  const activeState =
    sheetState.key === mealKey
      ? sheetState
      : {
        key: mealKey,
        portions: 1 as const,
        checkedIngredients: [],
        doneSteps: [],
      };
  const { portions, checkedIngredients, doneSteps } = activeState;
  const viewMode: EatingMode = activeState.viewMode || eatingMode;
  const smartOrder = getSmartOrderGuide(meal, bodyGoal);
  const tomorrowKey = getDateKeyForOffset(1);
  const isPlannedTomorrow =
    Boolean(activeState.plannedTomorrow) ||
    livingMamaService
      .getPlannedMealsForDate(tomorrowKey)
      .some((p) => p.title.toLowerCase() === meal.title.toLowerCase());

  const ingredients = Array.isArray(meal.ingredients) ? meal.ingredients : [];
  const steps = Array.isArray(meal.steps) ? meal.steps : [];

  const handleShare = async () => {
    Haptics.selectionAsync().catch(() => { });
    const ingLines = ingredients
      .map((i) => `- ${i.name}: ${scaleAmount(i.amount, portions)}`)
      .join('\n');
    const stepLines = steps.map((s, idx) => `${idx + 1}. ${s}`).join('\n');
    try {
      await Share.share({
        message: `${meal.title} (${meal.cookTimeMinutes} min)\n\nIngredients:\n${ingLines}\n\nSteps:\n${stepLines}`,
      });
    } catch { }
  };

  const toggleIngredient = (name: string) => {
    Haptics.selectionAsync().catch(() => { });
    setSheetState((prev) => {
      const base =
        prev.key === mealKey
          ? prev
          : {
            key: mealKey,
            portions: 1 as const,
            checkedIngredients: [],
            doneSteps: [],
          };
      const nextChecked = base.checkedIngredients.includes(name)
        ? base.checkedIngredients.filter((i) => i !== name)
        : [...base.checkedIngredients, name];
      return { ...base, checkedIngredients: nextChecked };
    });
  };

  const toggleStep = (idx: number) => {
    Haptics.selectionAsync().catch(() => { });
    setSheetState((prev) => {
      const base =
        prev.key === mealKey
          ? prev
          : {
            key: mealKey,
            portions: 1 as const,
            checkedIngredients: [],
            doneSteps: [],
          };
      const nextDone = base.doneSteps.includes(idx)
        ? base.doneSteps.filter((i) => i !== idx)
        : [...base.doneSteps, idx];
      return { ...base, doneSteps: nextDone };
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={() => animateClose()}
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[styles.backdrop, { opacity: backdropOpacity }]}
          pointerEvents="auto"
        >
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => animateClose()}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetCard,
            {
              paddingBottom: bottomInset,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Grab Handle */}
          <TouchableOpacity
            style={styles.handleZone}
            onPress={() => animateClose()}
            activeOpacity={0.8}
          >
            <View style={styles.handleBar} />
          </TouchableOpacity>

          {/* Clean, Uncluttered Header with Back Button */}
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => animateClose()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Back to video"
            >
              <Ionicons name="arrow-back" size={19} color={colors.text.primary} />
            </TouchableOpacity>

            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.titleText} numberOfLines={2}>
                {meal.title}
              </Text>
              <Text style={styles.subtitleMeta}>
                {viewMode === 'outside'
                  ? 'Smart order notes'
                  : `${meal.cookTimeMinutes} min · ${ingredients.length} ingredients`}
              </Text>
            </View>
          </View>

          {/* Subtle underline mode switch */}
          <View style={styles.modeTabRow}>
            <TouchableOpacity
              style={[styles.modeTabBtn, viewMode === 'home' && styles.modeTabBtnActive]}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setSheetState((prev) => ({
                  ...(prev.key === mealKey
                    ? prev
                    : { key: mealKey, portions: 1 as const, checkedIngredients: [], doneSteps: [] }),
                  viewMode: 'home',
                }));
              }}
            >
              <Text style={[styles.modeTabText, viewMode === 'home' && styles.modeTabTextActive]}>
                Cook
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTabBtn, viewMode === 'outside' && styles.modeTabBtnActive]}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setSheetState((prev) => ({
                  ...(prev.key === mealKey
                    ? prev
                    : { key: mealKey, portions: 1 as const, checkedIngredients: [], doneSteps: [] }),
                  viewMode: 'outside',
                }));
              }}
            >
              <Text style={[styles.modeTabText, viewMode === 'outside' && styles.modeTabTextActive]}>
                Order out
              </Text>
            </TouchableOpacity>
          </View>

          {/* Clean Action Utility Row (Portions/Plan · Swap · Save · Share) */}
          <View style={styles.utilityBar}>
            {viewMode === 'home' ? (
              <TouchableOpacity
                style={styles.utilityChip}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => { });
                  setSheetState((prev) => {
                    const base =
                      prev.key === mealKey
                        ? prev
                        : {
                          key: mealKey,
                          portions: 1 as const,
                          checkedIngredients: [],
                          doneSteps: [],
                        };
                    return { ...base, portions: base.portions === 1 ? 2 : 1 };
                  });
                }}
              >
                <Ionicons name="people-outline" size={14} color={colors.primary} />
                <Text style={styles.utilityChipText}>
                  {portions === 1 ? '1x' : '2x'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[
                styles.utilityChip,
                isPlannedTomorrow && { backgroundColor: 'rgba(88, 103, 58, 0.14)', borderColor: colors.primary },
              ]}
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                livingMamaService.planMealForDate(meal, tomorrowKey, viewMode);
                setSheetState((prev) => ({
                  ...(prev.key === mealKey
                    ? prev
                    : { key: mealKey, portions: 1 as const, checkedIngredients: [], doneSteps: [] }),
                  plannedTomorrow: true,
                }));
                onPlannedMeal?.('Planned for Tomorrow · see Week');
              }}
            >
              <Ionicons
                name={isPlannedTomorrow ? 'checkmark-circle' : 'calendar-outline'}
                size={14}
                color={colors.primary}
              />
              <Text style={styles.utilityChipText}>
                {isPlannedTomorrow ? 'Tomorrow ✓' : '+ Tomorrow'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.utilityChip}
              onPress={() => animateClose(onAskSwap || onAskMama)}
            >
              <Ionicons
                name="swap-horizontal-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={styles.utilityChipText}>Swap</Text>
            </TouchableOpacity>

            <View style={{ flex: 1 }} />

            <TouchableOpacity
              style={styles.utilityIconBtn}
              onPress={onToggleSave}
              accessibilityLabel="Save meal"
            >
              <Ionicons
                name={isSaved ? 'heart' : 'heart-outline'}
                size={18}
                color={isSaved ? '#E11D48' : colors.text.primary}
              />
            </TouchableOpacity>

            {onHideDish ? (
              <TouchableOpacity
                style={styles.utilityIconBtn}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  animateClose(onHideDish);
                }}
                accessibilityLabel="Don't show this dish again"
              >
                <Ionicons
                  name="eye-off-outline"
                  size={17}
                  color={colors.text.secondary}
                />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.utilityIconBtn}
              onPress={handleShare}
              accessibilityLabel="Share recipe"
            >
              <Ionicons
                name="share-outline"
                size={18}
                color={colors.text.primary}
              />
            </TouchableOpacity>
          </View>

          {/* Scrollable Ingredients & Steps OR Smart Order Guide */}
          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {viewMode === 'outside' ? (
              <View style={styles.smartOrderWrap}>
                <Text style={styles.smartOrderHead}>{smartOrder.headline}</Text>
                <View style={styles.smartOrderRow}>
                  <Text style={styles.smartOrderTipText}>{smartOrder.orderAsk}</Text>
                </View>
                <View style={styles.smartOrderRow}>
                  <Text style={styles.smartOrderTipText}>{smartOrder.pairingTip}</Text>
                </View>
              </View>
            ) : null}

            {viewMode === 'home' && ingredients.length > 0 ? (
              <View style={styles.cardGroup}>
                <Text style={styles.sectionTitle}>Ingredients</Text>
                <View style={styles.ingredientsCard}>
                  {ingredients.map((ing, idx) => {
                    const checked = checkedIngredients.includes(ing.name);
                    const isLast = idx === ingredients.length - 1;
                    return (
                      <TouchableOpacity
                        key={`${ing.name}-${idx}`}
                        style={[
                          styles.ingRow,
                          !isLast && styles.ingRowDivider,
                        ]}
                        onPress={() => toggleIngredient(ing.name)}
                        activeOpacity={0.75}
                      >
                        <View
                          style={[
                            styles.checkCircle,
                            checked && styles.checkCircleActive,
                          ]}
                        >
                          {checked ? (
                            <Ionicons
                              name="checkmark"
                              size={12}
                              color="#FFFFFF"
                            />
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.ingRowName,
                            checked && styles.ingRowNameChecked,
                          ]}
                        >
                          {ing.name}
                        </Text>
                        <Text
                          style={[
                            styles.ingRowAmount,
                            checked && styles.ingRowAmountChecked,
                          ]}
                        >
                          {scaleAmount(ing.amount, portions)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {viewMode === 'home' && steps.length > 0 ? (
              <View style={styles.cardGroup}>
                <Text style={styles.sectionTitle}>How to Make It</Text>
                <View style={styles.stepsStack}>
                  {steps.map((stepText, idx) => {
                    const done = doneSteps.includes(idx);
                    const stepMinutes = eatingMode === 'outside' ? null : extractStepMinutes(stepText);
                    const isTimerHere = activeTimer?.stepIdx === idx;
                    return (
                      <TouchableOpacity
                        key={idx}
                        style={[styles.stepCard, done && styles.stepCardDone]}
                        onPress={() => toggleStep(idx)}
                        activeOpacity={0.82}
                      >
                        <View
                          style={[
                            styles.stepNumberCircle,
                            done && styles.stepNumberCircleDone,
                          ]}
                        >
                          {done ? (
                            <Ionicons
                              name="checkmark"
                              size={13}
                              color="#FFFFFF"
                            />
                          ) : (
                            <Text style={styles.stepNumberText}>{idx + 1}</Text>
                          )}
                        </View>
                        <View style={{ flex: 1, gap: 8 }}>
                          <Text
                            style={[styles.stepText, done && styles.stepTextDone]}
                          >
                            {stepText}
                          </Text>
                          {stepMinutes && !done ? (
                            <TouchableOpacity
                              style={[
                                styles.stepTimerChip,
                                isTimerHere && styles.stepTimerChipActive,
                              ]}
                              onPress={(e) => {
                                e.stopPropagation();
                                if (isTimerHere) {
                                  Haptics.selectionAsync().catch(() => {});
                                  setStepTimer((prev) =>
                                    prev ? { ...prev, isRunning: !prev.isRunning } : null
                                  );
                                } else {
                                  startStepTimer(idx, stepMinutes);
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Ionicons
                                name={isTimerHere && activeTimer.isRunning ? 'pause-circle-outline' : 'timer-outline'}
                                size={14}
                                color={isTimerHere ? '#FFFFFF' : colors.primary}
                              />
                              <Text
                                style={[
                                  styles.stepTimerChipText,
                                  isTimerHere && styles.stepTimerChipTextActive,
                                ]}
                              >
                                {isTimerHere
                                  ? formatCountdown(activeTimer.remainingSeconds)
                                  : `${stepMinutes} min timer`}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Floating Mini Countdown Bar when a step timer is active */}
          {activeTimer ? (
            <View style={styles.activeTimerBar}>
              <Ionicons
                name={activeTimer.remainingSeconds === 0 ? 'checkmark-circle' : 'timer-outline'}
                size={18}
                color="#D9E5C3"
              />
              <Text style={styles.activeTimerLabel} numberOfLines={1}>
                {activeTimer.remainingSeconds === 0
                  ? `Step ${activeTimer.stepIdx + 1} done`
                  : `Step ${activeTimer.stepIdx + 1}`}
              </Text>
              <Text style={styles.activeTimerDigits}>
                {formatCountdown(activeTimer.remainingSeconds)}
              </Text>
              {activeTimer.remainingSeconds > 0 ? (
                <TouchableOpacity
                  style={styles.activeTimerIconBtn}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setStepTimer((prev) =>
                      prev ? { ...prev, isRunning: !prev.isRunning } : null
                    );
                  }}
                  accessibilityLabel={activeTimer.isRunning ? 'Pause timer' : 'Resume timer'}
                >
                  <Ionicons
                    name={activeTimer.isRunning ? 'pause' : 'play'}
                    size={14}
                    color="#181B15"
                  />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.activeTimerCloseBtn}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setStepTimer(null);
                }}
                accessibilityLabel="Cancel timer"
              >
                <Ionicons name="close" size={16} color="rgba(255,252,247,0.8)" />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Clean Bottom Bar: Talk to Mama / Snap Plate + Log Plate */}
          <View style={styles.footerRow}>
            {viewMode === 'outside' && onOpenScanner ? (
              <TouchableOpacity
                style={styles.ateSecondaryBtn}
                onPress={() => animateClose(onOpenScanner)}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="scan-outline"
                  size={17}
                  color={colors.primary}
                />
                <Text style={styles.ateSecondaryText}>Snap Plate</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.ateSecondaryBtn}
                onPress={() => animateClose(onAskMama)}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={17}
                  color={colors.primary}
                />
                <Text style={styles.ateSecondaryText}>Ask Mama</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.startCookPrimaryBtn}
              onPress={() => onMarkEaten(viewMode)}
              activeOpacity={0.88}
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.startCookPrimaryText}>
                {viewMode === 'outside' ? 'Log Smart Order' : 'Ate This'}
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 13, 10, 0.42)',
  },
  sheetCard: {
    height: '72%',
    backgroundColor: '#F8F5EF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 24,
  },
  handleZone: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(36, 40, 32, 0.18)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleText: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary,
    letterSpacing: -0.3,
    lineHeight: 27,
  },
  subtitleMeta: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(36, 40, 32, 0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(36, 40, 32, 0.07)',
  },
  modeTabRow: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  modeTabBtn: {
    paddingBottom: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  modeTabBtnActive: {
    borderBottomColor: colors.text.primary,
  },
  modeTabText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  modeTabTextActive: {
    fontWeight: '700',
    color: colors.text.primary,
  },
  smartOrderWrap: {
    gap: 0,
  },
  smartOrderHead: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.primary,
    lineHeight: 20,
    marginBottom: 8,
  },
  smartOrderRow: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  smartOrderTipText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text.muted,
  },
  utilityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.09)',
  },
  utilityChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text.primary,
  },
  utilityIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 18,
    gap: 18,
  },
  cardGroup: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary,
    letterSpacing: -0.1,
  },
  ingredientsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
    overflow: 'hidden',
  },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 11,
  },
  ingRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(36, 40, 32, 0.06)',
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(88, 103, 58, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  ingRowName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text.primary,
  },
  ingRowNameChecked: {
    color: colors.text.secondary,
    textDecorationLine: 'line-through',
  },
  ingRowAmount: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  ingRowAmountChecked: {
    opacity: 0.55,
  },
  stepsStack: {
    gap: 9,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
  },
  stepCardDone: {
    opacity: 0.6,
  },
  stepNumberCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(88, 103, 58, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumberCircleDone: {
    backgroundColor: colors.primary,
  },
  stepNumberText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },
  stepText: {
    fontSize: 14.5,
    fontWeight: '500',
    color: colors.text.primary,
    lineHeight: 21,
  },
  stepTextDone: {
    textDecorationLine: 'line-through',
  },
  stepTimerChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(88, 103, 58, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(88, 103, 58, 0.22)',
  },
  stepTimerChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stepTimerChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  stepTimerChipTextActive: {
    color: '#FFFFFF',
  },
  activeTimerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#1E241A',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginBottom: 8,
  },
  activeTimerLabel: {
    flex: 1,
    color: '#F8F5EF',
    fontSize: 13,
    fontWeight: '700',
  },
  activeTimerDigits: {
    color: '#D9E5C3',
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  activeTimerIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#D9E5C3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTimerCloseBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(36, 40, 32, 0.08)',
  },
  ateSecondaryBtn: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(88, 103, 58, 0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ateSecondaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  startCookPrimaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startCookPrimaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
