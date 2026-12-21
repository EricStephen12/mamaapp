import React, { useEffect, useRef, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { preferencesStore } from '../../services/preferencesStore';
import { SteamWisps } from '../signature/SteamWisps';
import { MamaCharacter } from './MamaCharacter';
import { useModalBottomInset } from '../../hooks/useBottomNavInset';

export interface MamaFamilyCelebrationProps {
  visible: boolean;
  dishTitle: string;
  homeCostFormatted?: string;
  savedVsTakeoutFormatted?: string;
  mealsCookedCount: number;
  xpAwarded?: number;
  xpSkipReason?: 'daily_cap' | 'cooldown' | 'duplicate_dish';
  /** Goal-first mode props (used by the new Feed flow) */
  goalLabel?: string;
  goalDelta?: number;
  goalPercentAfter?: number;
  onClaimReward: () => void;
}

function getGoalCelebrationCopy(percent: number, streak: number, goalLabel?: string) {
  if (percent >= 100) {
    return {
      badge: streak >= 2 ? `${streak}-DAY STREAK · TARGET HIT` : 'DAILY TARGET HIT',
      headline: 'Goal locked in today',
      mamaLine: goalLabel
        ? `“You showed up for your ${goalLabel.toLowerCase()} today.”`
        : '“Full tank today — proud of you.”',
    };
  }
  if (percent >= 60) {
    return {
      badge: streak >= 2 ? `${streak}-DAY STREAK` : 'ON A ROLL',
      headline: 'Nice — almost there',
      mamaLine: goalLabel
        ? `“${percent}% toward ${goalLabel.toLowerCase()} today.”`
        : '“Good plate. Keep that rhythm.”',
    };
  }
  return {
    badge: streak >= 2 ? `${streak}-DAY STREAK` : 'PLATE LOGGED',
    headline: 'Logged for today',
    mamaLine: goalLabel
      ? `“Solid step for your ${goalLabel.toLowerCase()}.”`
      : '“One good meal at a time.”',
  };
}

/**
 * Unified Celebration Sheet:
 * Shows real daily Goal Progress animation (bar fills from previous % -> new %)
 * and active streak, with a clean human share card.
 */
export const MamaFamilyCelebrationModal: React.FC<MamaFamilyCelebrationProps> = ({
  visible,
  dishTitle,
  mealsCookedCount,
  goalLabel,
  goalDelta = 34,
  goalPercentAfter,
  onClaimReward,
}) => {
  const activeStreak = preferencesStore.getActiveCookStreak();
  const modalBottomInset = useModalBottomInset(22);

  const clampedAfter =
    typeof goalPercentAfter === 'number'
      ? Math.max(0, Math.min(100, Math.round(goalPercentAfter)))
      : Math.max(0, Math.min(100, Math.round(goalDelta)));
  const clampedBefore = Math.max(0, clampedAfter - Math.round(goalDelta));

  const copy = getGoalCelebrationCopy(clampedAfter, activeStreak, goalLabel);

  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.88)).current;
  const bowlBounce = useRef(new Animated.Value(0)).current;
  const bowlScale = useRef(new Animated.Value(0.75)).current;
  const barAnim = useRef(new Animated.Value(clampedBefore)).current;

  const runJoyDance = useCallback(() => {
    bowlScale.setValue(0.75);
    bowlBounce.setValue(0);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    Animated.parallel([
      Animated.spring(bowlScale, {
        toValue: 1,
        friction: 5,
        tension: 100,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(bowlBounce, {
          toValue: -12,
          duration: 240,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(bowlBounce, {
          toValue: 0,
          friction: 4,
          tension: 120,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [bowlBounce, bowlScale]);

  useEffect(() => {
    if (!visible) {
      backdropOpacity.setValue(0);
      cardScale.setValue(0.88);
      return;
    }
    barAnim.setValue(clampedBefore);
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        friction: 6,
        tension: 95,
        useNativeDriver: true,
      }),
      Animated.timing(barAnim, {
        toValue: clampedAfter,
        duration: 650,
        delay: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
    runJoyDance();
  }, [visible, clampedBefore, clampedAfter, barAnim, backdropOpacity, cardScale, runJoyDance]);

  const handleShareWin = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const streakPart = activeStreak >= 2 ? ` · ${activeStreak}-day streak` : '';
    const goalPart = goalLabel ? `${clampedAfter}% toward ${goalLabel} today` : `${Math.max(1, mealsCookedCount)} plates logged`;
    const msg = `Just logged ${dishTitle} on Mama (${goalPart}${streakPart}).`;
    try {
      await Share.share({ message: msg });
    } catch {}
  };

  if (!visible) return null;

  const barWidth = barAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClaimReward}
    >
      <Animated.View
        style={[styles.backdrop, { paddingBottom: modalBottomInset, opacity: backdropOpacity }]}
      >
        <Animated.View style={[styles.card, { transform: [{ scale: cardScale }] }]}>
          <View style={styles.stage}>
            <SteamWisps triggerKey={dishTitle} style={styles.stageSteam} />

            <View style={styles.badgePill}>
              <Text style={styles.badgePillText}>{copy.badge}</Text>
            </View>

            <Animated.View
              style={{
                transform: [{ translateY: bowlBounce }, { scale: bowlScale }],
              }}
            >
              <MamaCharacter
                pose="delighted"
                size={112}
                isSpeaking={true}
                onPress={runJoyDance}
              />
            </Animated.View>

            <Text style={styles.mamaLineText}>{copy.mamaLine}</Text>
          </View>

          <Text style={styles.title}>{copy.headline}</Text>
          <Text style={styles.dishName} numberOfLines={2}>
            {dishTitle}
          </Text>

          {/* Animated Daily Goal Progress Card */}
          <View style={styles.progressCard}>
            <View style={styles.progressHeaderRow}>
              <Text style={styles.progressLabel}>
                {goalLabel ? `Today · ${goalLabel}` : 'Today’s Progress'}
              </Text>
              <Text style={styles.progressPercentText}>
                {clampedAfter}%{' '}
                <Text style={styles.progressDeltaText}>(+{Math.round(goalDelta)}%)</Text>
              </Text>
            </View>

            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, { width: barWidth }]} />
            </View>

            <Text style={styles.progressSubText}>
              {activeStreak >= 2
                ? `${activeStreak} days in a row staying consistent`
                : `${Math.max(1, mealsCookedCount)} ${Math.max(1, mealsCookedCount) === 1 ? 'plate' : 'plates'} logged`}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.claimBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
              onClaimReward();
            }}
            activeOpacity={0.88}
          >
            <Text style={styles.claimBtnText}>Done</Text>
            <Ionicons name="checkmark" size={18} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shareWinBtn}
            onPress={handleShareWin}
            activeOpacity={0.75}
          >
            <Ionicons name="share-outline" size={15} color={colors.primary} />
            <Text style={styles.shareWinText}>Share progress</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 24, 16, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  card: {
    width: '100%',
    maxWidth: 368,
    backgroundColor: colors.background,
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(102, 112, 74, 0.22)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    elevation: 12,
  },
  stage: {
    width: '100%',
    borderRadius: 22,
    backgroundColor: '#F8F5EF',
    borderWidth: 1,
    borderColor: 'rgba(102, 112, 74, 0.14)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 14,
  },
  stageSteam: {
    position: 'absolute',
    top: 20,
    alignSelf: 'center',
    zIndex: 1,
  },
  badgePill: {
    backgroundColor: 'rgba(102, 112, 74, 0.12)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: colors.primary,
  },
  mamaLineText: {
    fontSize: 13,
    fontWeight: '600',
    fontStyle: 'italic',
    color: colors.text.secondary,
    textAlign: 'center',
  },
  title: {
    fontSize: 21,
    fontWeight: '900',
    color: colors.text.primary,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  dishName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.secondary,
    textAlign: 'center',
    marginTop: 3,
    marginBottom: 16,
  },
  progressCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(102, 112, 74, 0.14)',
    borderRadius: 18,
    padding: 14,
    gap: 10,
    marginBottom: 16,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary,
  },
  progressPercentText: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.primary,
  },
  progressDeltaText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.secondary,
  },
  progressTrack: {
    width: '100%',
    height: 9,
    borderRadius: 5,
    backgroundColor: 'rgba(102, 112, 74, 0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  progressSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  claimBtn: {
    width: '100%',
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  claimBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  shareWinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 12,
    paddingBottom: 2,
  },
  shareWinText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.primary,
  },
});
