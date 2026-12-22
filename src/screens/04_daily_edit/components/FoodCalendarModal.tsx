import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../theme/colors';
import {
  livingMamaService,
  LoggedPlateItem,
} from '../../../services/livingMamaService';
import { useModalBottomInset } from '../../../hooks/useBottomNavInset';

interface FoodCalendarModalProps {
  visible: boolean;
  goalLabel: string;
  streakCount: number;
  isPro?: boolean;
  onClose: () => void;
  onRequirePro?: (reason: string) => void;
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
  const now = new Date();
  return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatReadableDate(dateKey: string): string {
  if (dateKey === getTodayKey()) return 'Today';
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, {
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
  onClose,
  onRequirePro,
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

  const monthSummary = useMemo(
    () => livingMamaService.getCalendarMonthSummary(monthCursor.year, monthCursor.month),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthCursor.year, monthCursor.month, visible, refreshTick]
  );

  const selectedPlates = useMemo(
    () => livingMamaService.getPlatesForDate(selectedDateKey),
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
      onRequirePro('Unlock your full 90-day Food Calendar history with Mama Dish Pro.');
      return;
    }
    setMonthCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  if (!visible) return null;

  const todayKey = getTodayKey();
  const selectedPercent = monthSummary[selectedDateKey]?.percent || 0;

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

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Your Food Calendar</Text>
              <Text style={styles.subtitle}>Tracking {goalLabel}</Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityLabel="Close calendar"
            >
              <Ionicons name="close" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          {/* Streak & Monthly Consistency Strip */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Ionicons name="flame" size={18} color="#C2591A" />
              <View>
                <Text style={styles.statValue}>
                  {streakCount} {streakCount === 1 ? 'day' : 'days'}
                </Text>
                <Text style={styles.statLabel}>Streak</Text>
              </View>
            </View>

            <View style={styles.statCard}>
              <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
              <View>
                <Text style={styles.statValue}>{onGoalDaysCount} days</Text>
                <Text style={styles.statLabel}>On plan this month</Text>
              </View>
            </View>
          </View>

          {/* Month Switcher */}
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
            <Text style={styles.monthTitle}>
              {MONTH_NAMES[monthCursor.month]} {monthCursor.year}
            </Text>
            <TouchableOpacity style={styles.monthArrow} onPress={() => shiftMonth(1)}>
              <Ionicons name="chevron-forward" size={18} color={colors.text.primary} />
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

          {/* Days Grid */}
          <View style={styles.gridWrap}>
            {calendarCells.map((day, idx) => {
              if (!day) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }
              const key = toDateKey(monthCursor.year, monthCursor.month, day);
              const entry = monthSummary[key];
              const isSelected = key === selectedDateKey;
              const isToday = key === todayKey;
              const isOnPlan = Boolean(entry && entry.percent >= 60);
              const hasAny = Boolean(entry && entry.count > 0);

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
                      isToday && !isOnPlan && styles.dayCircleToday,
                      isSelected && styles.dayCircleSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumText,
                        isOnPlan && styles.dayNumTextOnPlan,
                        isSelected && styles.dayNumTextSelected,
                      ]}
                    >
                      {day}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.legendText}>On plan (60%+)</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  {
                    backgroundColor: 'rgba(88, 103, 58, 0.2)',
                    borderWidth: 1,
                    borderColor: colors.primary,
                  },
                ]}
              />
              <Text style={styles.legendText}>Logged meal</Text>
            </View>
          </View>

          {/* Selected Day Log */}
          <View style={styles.dayLogHeader}>
            <Text style={styles.dayLogTitle}>{formatReadableDate(selectedDateKey)}</Text>
            <Text style={styles.dayLogPct}>
              {selectedPercent > 0 ? `${selectedPercent}% toward goal` : 'Nothing logged'}
            </Text>
          </View>

          <ScrollView
            style={styles.logScroll}
            contentContainerStyle={styles.logScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {selectedPlates.length === 0 ? (
              <View style={styles.emptyDayCard}>
                <Text style={styles.emptyDayText}>
                  No plates logged for this day yet. Tap “Ate This” on any recipe or scan a meal to start your streak.
                </Text>
              </View>
            ) : (
              selectedPlates.map((plate) => (
                <View key={plate.id} style={styles.plateRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.plateName} numberOfLines={1}>
                      {plate.dishName}
                    </Text>
                    <Text style={styles.plateMeta} numberOfLines={1}>
                      +{plate.goalDelta}% · {plate.verdictTag} ·{' '}
                      {plate.source === 'outside' ? 'Bought out' : 'At home'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.relogBtn}
                    onPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                      onRelogPlate(plate);
                      setRefreshTick((t) => t + 1);
                    }}
                  >
                    <Text style={styles.relogBtnText}>Had again</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      onRemovePlate(plate.id);
                      setRefreshTick((t) => t + 1);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={`Remove ${plate.dishName}`}
                  >
                    <Ionicons name="close" size={14} color={colors.text.secondary} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 15, 11, 0.56)',
    justifyContent: 'flex-end',
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    maxHeight: '84%',
    backgroundColor: '#F8F5EF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  handleBar: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(36, 40, 32, 0.18)',
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text.primary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    color: colors.text.secondary,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(36, 40, 32, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
  },
  statValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  monthArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekDayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.secondary,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1.15,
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
    backgroundColor: 'rgba(88, 103, 58, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(88, 103, 58, 0.5)',
  },
  dayCircleToday: {
    borderWidth: 1.5,
    borderColor: '#1E241A',
  },
  dayCircleSelected: {
    borderWidth: 2,
    borderColor: '#C2591A',
  },
  dayNumText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary,
  },
  dayNumTextOnPlan: {
    color: '#FFFFFF',
  },
  dayNumTextSelected: {
    fontWeight: '800',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 8,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  dayLogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  dayLogTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary,
  },
  dayLogPct: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  logScroll: {
    maxHeight: 165,
  },
  logScrollContent: {
    gap: 8,
    paddingBottom: 6,
  },
  emptyDayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
  },
  emptyDayText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.text.secondary,
  },
  plateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.07)',
  },
  plateName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.text.primary,
  },
  plateMeta: {
    fontSize: 11.5,
    color: colors.text.secondary,
  },
  relogBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(88, 103, 58, 0.12)',
  },
  relogBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  removeBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(36, 40, 32, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
