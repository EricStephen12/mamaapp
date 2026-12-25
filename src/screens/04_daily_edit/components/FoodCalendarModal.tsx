import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import {
  getDateKeyForOffset,
  livingMamaService,
  LoggedPlateItem,
  PlannedMealItem,
} from '../../../services/livingMamaService';
import { useModalBottomInset } from '../../../hooks/useBottomNavInset';

interface ActivePlanCandidate {
  id?: string;
  title: string;
  cookTimeMinutes?: number;
  ingredients?: { name: string; amount: string }[];
}

interface FoodCalendarModalProps {
  visible: boolean;
  goalLabel: string;
  streakCount: number;
  isPro?: boolean;
  activeMeal?: ActivePlanCandidate | null;
  onClose: () => void;
  onRequirePro?: (reason: string) => void;
  onOpenMarketList?: () => void;
  onCompletedPlan?: (plate: LoggedPlateItem) => void;
  onRelogPlate: (plate: LoggedPlateItem) => void;
  onRemovePlate: (plateId: string) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getTodayKey(): string {
  return getDateKeyForOffset(0);
}

function formatReadableDate(dateKey: string): string {
  if (dateKey === getTodayKey()) return 'Today';
  if (dateKey === getDateKeyForOffset(1)) return 'Tomorrow';
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export const FoodCalendarModal: React.FC<FoodCalendarModalProps> = ({
  visible,
  goalLabel,
  streakCount,
  isPro = false,
  activeMeal,
  onClose,
  onRequirePro,
  onOpenMarketList,
  onCompletedPlan,
  onRelogPlate,
  onRemovePlate,
}) => {
  const bottomInset = useModalBottomInset(18);
  const today = new Date();
  const [monthCursor, setMonthCursor] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(getTodayKey());
  const [refreshTick, setRefreshTick] = useState(0);

  const todayKey = getTodayKey();
  const tomorrowKey = getDateKeyForOffset(1);

  const monthSummary = useMemo(
    () => livingMamaService.getCalendarMonthSummary(monthCursor.year, monthCursor.month),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthCursor.year, monthCursor.month, visible, refreshTick]
  );

  const scorecard = useMemo(
    () => livingMamaService.getWeeklyScorecard(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, refreshTick, streakCount]
  );

  const upcomingPlans = useMemo(
    () => livingMamaService.getUpcomingPlannedMeals(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, refreshTick]
  );

  const plannedDateSet = useMemo(
    () => new Set(upcomingPlans.map((p) => p.dateKey)),
    [upcomingPlans]
  );

  const selectedPlates = useMemo(
    () => livingMamaService.getPlatesForDate(selectedDateKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedDateKey, visible, refreshTick]
  );

  const selectedPlans = useMemo(
    () => livingMamaService.getPlannedMealsForDate(selectedDateKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedDateKey, visible, refreshTick]
  );

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(monthCursor.year, monthCursor.month, 1).getDay();
    const daysInMonth = new Date(monthCursor.year, monthCursor.month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [monthCursor.year, monthCursor.month]);

  const onGoalDaysCount = useMemo(
    () => Object.values(monthSummary).filter((d) => d.percent >= 60).length,
    [monthSummary]
  );

  const shiftMonth = (delta: number) => {
    Haptics.selectionAsync().catch(() => {});
    const isCurrentMonth =
      monthCursor.year === today.getFullYear() &&
      monthCursor.month === today.getMonth();
    if (delta < 0 && !isPro && isCurrentMonth && onRequirePro) {
      onClose();
      onRequirePro('Unlock your full 90-day calendar history with Mama Dish Pro.');
      return;
    }
    setMonthCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  if (!visible) return null;

  const selectedPercent = monthSummary[selectedDateKey]?.percent || 0;

  const handleShareScore = () => {
    Haptics.selectionAsync().catch(() => {});
    Share.share({
      message: `${goalLabel}: ${scorecard.score}/100 this week · ${streakCount}d streak on Mama Dish.`,
    }).catch(() => {});
  };

  const handleQuickPlan = (targetDateKey: string) => {
    if (!activeMeal?.title) return;
    Haptics.selectionAsync().catch(() => {});
    livingMamaService.planMealForDate(activeMeal, targetDateKey, 'home');
    setSelectedDateKey(targetDateKey);
    setRefreshTick((t) => t + 1);
  };

  const handleTogglePlanMode = (plan: PlannedMealItem) => {
    Haptics.selectionAsync().catch(() => {});
    livingMamaService.togglePlannedMealMode(plan.id);
    setRefreshTick((t) => t + 1);
  };

  const handleCompletePlan = (plan: PlannedMealItem) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const logged = livingMamaService.completePlannedMeal(plan.id, goalLabel);
    setRefreshTick((t) => t + 1);
    if (logged && onCompletedPlan) onCompletedPlan(logged);
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={onClose} />

        <View style={[styles.sheet, { paddingBottom: bottomInset }]}>
          <View style={styles.handleBar} />

          {/* Clean editorial header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{goalLabel}</Text>
              <Text style={styles.subtitle}>
                {MONTH_NAMES[monthCursor.month]} {monthCursor.year}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityLabel="Close calendar"
            >
              <Ionicons name="close" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          {/* Quiet hairline summary strip (replaces stacked boxes) */}
          <View style={styles.summaryStrip}>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryNum}>{streakCount}d</Text>
              <Text style={styles.summaryLabel}>
                {scorecard.shieldUsedDate ? 'Shielded' : 'Streak'}
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <TouchableOpacity style={styles.summaryCell} onPress={handleShareScore} activeOpacity={0.7}>
              <Text style={styles.summaryNum}>{scorecard.score}</Text>
              <Text style={styles.summaryLabel}>Week score</Text>
            </TouchableOpacity>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCell}>
              <Text style={styles.summaryNum}>{onGoalDaysCount}</Text>
              <Text style={styles.summaryLabel}>Days on goal</Text>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 12 }}
          >
            {/* Month Controls */}
            <View style={styles.monthBar}>
              <TouchableOpacity style={styles.monthArrow} onPress={() => shiftMonth(-1)}>
                <Ionicons
                  name={
                    !isPro &&
                    monthCursor.year === today.getFullYear() &&
                    monthCursor.month === today.getMonth()
                      ? 'lock-closed-outline'
                      : 'chevron-back'
                  }
                  size={16}
                  color={colors.text.primary}
                />
              </TouchableOpacity>
              <Text style={styles.monthTitle}>{MONTH_NAMES[monthCursor.month]}</Text>
              <TouchableOpacity style={styles.monthArrow} onPress={() => shiftMonth(1)}>
                <Ionicons name="chevron-forward" size={17} color={colors.text.primary} />
              </TouchableOpacity>
            </View>

            {/* Weekday Labels */}
            <View style={styles.weekHeaderRow}>
              {WEEKDAY_LABELS.map((letter, idx) => (
                <Text key={`${letter}-${idx}`} style={styles.weekDayText}>
                  {letter}
                </Text>
              ))}
            </View>

            {/* Calendar Grid */}
            <View style={styles.gridWrap}>
              {calendarCells.map((day, idx) => {
                if (!day) return <View key={`empty-${idx}`} style={styles.dayCell} />;
                const key = toDateKey(monthCursor.year, monthCursor.month, day);
                const entry = monthSummary[key];
                const isSelected = key === selectedDateKey;
                const isToday = key === todayKey;
                const isOnPlan = Boolean(entry && entry.percent >= 60);
                const hasAny = Boolean(entry && entry.count > 0);
                const isPlanned = plannedDateSet.has(key);

                return (
                  <TouchableOpacity
                    key={key}
                    style={styles.dayCell}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSelectedDateKey(key);
                    }}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isOnPlan && styles.dayCircleOnPlan,
                        hasAny && !isOnPlan && styles.dayCirclePartial,
                        isPlanned && !isOnPlan && !hasAny && styles.dayCirclePlanned,
                        isToday && !isOnPlan && styles.dayCircleToday,
                        isSelected && styles.dayCircleSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumText,
                          isOnPlan && styles.dayNumTextOnPlan,
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Selected day header + subtle action links */}
            <View style={styles.sectionHeadRow}>
              <Text style={styles.sectionHeading}>{formatReadableDate(selectedDateKey)}</Text>
              <View style={styles.sectionActions}>
                {selectedPercent > 0 ? (
                  <Text style={styles.sectionMeta}>{selectedPercent}%</Text>
                ) : null}
                {onOpenMarketList ? (
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      onClose();
                      onOpenMarketList();
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.textLink}>Market list</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Selected Day Items — clean hairline rows, no nested boxes */}
            <View style={styles.rowsWrap}>
              {selectedPlans.map((plan) => (
                <View key={plan.id} style={styles.listRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {plan.title}
                    </Text>
                    <Text style={styles.rowSub}>
                      Planned · {plan.mode === 'outside' ? 'Order out' : `${plan.cookTimeMinutes} min`}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleTogglePlanMode(plan)}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  >
                    <Text style={styles.textLinkMuted}>
                      {plan.mode === 'outside' ? 'Cook instead' : 'Order out'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.checkBtn}
                    onPress={() => handleCompletePlan(plan)}
                    accessibilityLabel="Mark eaten"
                  >
                    <Ionicons name="checkmark" size={14} color={colors.white} />
                  </TouchableOpacity>
                </View>
              ))}

              {selectedPlates.map((plate) => (
                <View key={plate.id} style={styles.listRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {plate.dishName}
                    </Text>
                    <Text style={styles.rowSub}>
                      +{plate.goalDelta}% · {plate.source === 'outside' ? 'Ordered out' : 'Cooked'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      onRelogPlate(plate);
                      setRefreshTick((t) => t + 1);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  >
                    <Text style={styles.textLink}>Again</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      onRemovePlate(plate.id);
                      setRefreshTick((t) => t + 1);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    accessibilityLabel={`Remove ${plate.dishName}`}
                  >
                    <Ionicons name="close" size={16} color={colors.text.secondary} />
                  </TouchableOpacity>
                </View>
              ))}

              {selectedPlans.length === 0 && selectedPlates.length === 0 ? (
                <View style={styles.emptyRow}>
                  <Text style={styles.emptyText}>Nothing logged yet.</Text>
                  {activeMeal && selectedDateKey >= todayKey ? (
                    <TouchableOpacity onPress={() => handleQuickPlan(selectedDateKey)}>
                      <Text style={styles.textLink}>
                        Plan {selectedDateKey === tomorrowKey ? 'tomorrow' : 'this day'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 15, 11, 0.5)',
    justifyContent: 'flex-end',
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    maxHeight: '84%',
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 10,
  },
  handleBar: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(36, 40, 32, 0.16)',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontFamily: typography.fontFamily.serif,
    fontSize: 24,
    fontWeight: '600',
    color: colors.text.primary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: colors.text.secondary,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(36, 40, 32, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: 14,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: colors.border,
  },
  summaryNum: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.text.primary,
  },
  summaryLabel: {
    fontSize: 11.5,
    color: colors.text.secondary,
    marginTop: 2,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.primary,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekDayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 14,
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleOnPlan: {
    backgroundColor: colors.primary,
  },
  dayCirclePartial: {
    backgroundColor: colors.linen100,
  },
  dayCirclePlanned: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
  dayCircleToday: {
    borderWidth: 1,
    borderColor: colors.text.primary,
  },
  dayCircleSelected: {
    borderWidth: 1.5,
    borderColor: colors.text.primary,
  },
  dayNumText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.text.primary,
  },
  dayNumTextOnPlan: {
    color: colors.white,
    fontWeight: '600',
  },
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.primary,
  },
  sectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionMeta: {
    fontSize: 13,
    color: colors.text.secondary,
  },
  rowsWrap: {
    gap: 2,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text.primary,
  },
  rowSub: {
    fontSize: 12,
    color: colors.text.secondary,
  },
  textLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.primary,
  },
  textLinkMuted: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  checkBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  emptyText: {
    fontSize: 13,
    color: colors.text.secondary,
  },
});
