import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../theme/colors';

export type FeedTourStepId = 'swipe' | 'goal' | 'scan' | 'pick' | 'recipe';

interface FeedTourOverlayProps {
  visible: boolean;
  step: FeedTourStepId;
  topInset: number;
  bottomInset: number;
  onNext: () => void;
  onSkip: () => void;
}

const STEP_COPY: Record<
  FeedTourStepId,
  {
    index: number;
    title: string;
    body: string;
    actionHint: string;
  }
> = {
  swipe: {
    index: 1,
    title: 'Swipe up for more',
    body: 'Scroll real food videos tuned to your goal — hold the video anytime for 2x speed.',
    actionHint: 'Swipe up now',
  },
  goal: {
    index: 2,
    title: 'Goals & Calendar',
    body: 'Switch your goal (Clear Skin, Muscle, Slim) or open your Food Calendar & streak.',
    actionHint: 'Tap the goal pill',
  },
  scan: {
    index: 3,
    title: 'Scan your plate or fridge',
    body: 'Snap any meal to see if it fits your goal, or scan ingredients for instant recipes.',
    actionHint: 'Tap Scan',
  },
  pick: {
    index: 4,
    title: "Can't decide? Pick",
    body: 'Roll the 3D dice (or shake your phone) and Mama picks one meal for you.',
    actionHint: 'Tap Pick',
  },
  recipe: {
    index: 5,
    title: 'Open the recipe',
    body: 'See ingredients, built-in step timers, Swap item with Mama, and log “Ate This”.',
    actionHint: 'Tap the dish card',
  },
};

/**
 * Clean vector pointing hand (crisp on every Android & iOS screen without relying on OS emoji font quirks)
 */
const PointingHand: React.FC<{ direction: 'up' | 'right' | 'down' }> = ({
  direction,
}) => {
  const rotation =
    direction === 'right' ? '90deg' : direction === 'down' ? '180deg' : '0deg';
  return (
    <View style={[styles.handBadge, { transform: [{ rotate: rotation }] }]}>
      <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.5C10.9 2.5 10 3.4 10 4.5V11.2L8.7 10.6C7.6 10.1 6.3 10.6 5.8 11.7C5.4 12.6 5.7 13.7 6.4 14.3L10.4 18.7C11.4 19.8 12.8 20.5 14.3 20.5H15.8C18.3 20.5 20.3 18.5 20.3 16V11.4C20.3 10.3 19.4 9.4 18.3 9.4C17.9 9.4 17.5 9.5 17.2 9.7C16.9 8.8 16.1 8.2 15.1 8.2C14.7 8.2 14.3 8.3 14 8.5V4.5C14 3.4 13.1 2.5 12 2.5Z"
          fill="#FFFCF7"
          stroke="#1B2017"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Interactive "Do-It-Yourself" Tour Guide:
 * Leaves the real feed interactive underneath (`pointerEvents="box-none"`) so users
 * actually swipe, tap Goal, tap Scan, tap Pick, and open a Recipe to advance each step.
 */
export const FeedTourOverlay: React.FC<FeedTourOverlayProps> = ({
  visible,
  step,
  topInset,
  bottomInset,
  onNext,
  onSkip,
}) => {
  const handMotion = useRef(new Animated.Value(0)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    cardOpacity.setValue(0);
    Animated.timing(cardOpacity, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();

    handMotion.setValue(0);
    const loop = Animated.loop(
      step === 'swipe'
        ? Animated.sequence([
            Animated.timing(handMotion, {
              toValue: -74,
              duration: 900,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(handMotion, {
              toValue: 0,
              duration: 260,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ])
        : Animated.sequence([
            Animated.timing(handMotion, {
              toValue: -10,
              duration: 460,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(handMotion, {
              toValue: 0,
              duration: 460,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, step, handMotion, cardOpacity]);

  if (!visible) return null;

  const copy = STEP_COPY[step];
  const isRightRailStep = step === 'scan' || step === 'pick';
  const handDirection =
    step === 'swipe' || step === 'goal'
      ? 'up'
      : isRightRailStep
      ? 'right'
      : 'down';

  // Position the animated hand directly pointing at each real control
  const handWrapperStyle = (() => {
    if (step === 'swipe') {
      return [
        styles.handFloatCenter,
        {
          top: '48%' as const,
          transform: [{ translateY: handMotion }],
        },
      ];
    }
    if (step === 'goal') {
      return [
        styles.handGoalPointer,
        {
          top: Math.max(topInset + 52, 60),
          transform: [{ translateY: handMotion }],
        },
      ];
    }
    if (step === 'scan') {
      return [
        styles.handRightPointer,
        {
          bottom: Math.max(bottomInset + 276, 284),
          transform: [{ translateX: handMotion }],
        },
      ];
    }
    if (step === 'pick') {
      return [
        styles.handRightPointer,
        {
          bottom: Math.max(bottomInset + 206, 214),
          transform: [{ translateX: handMotion }],
        },
      ];
    }
    // recipe
    return [
      styles.handCapsulePointer,
      {
        bottom: Math.max(bottomInset + 126, 134),
        transform: [{ translateY: handMotion }],
      },
    ];
  })();

  // Place instruction bubble away from the control being pointed at
  const coachCardPosition =
    step === 'goal'
      ? { bottom: Math.max(bottomInset + 120, 128) }
      : { top: Math.max(topInset + 64, 72) };

  return (
    <View style={styles.overlayRoot} pointerEvents="box-none">
      {/* Animated Hand pointing at or sliding across the real UI */}
      <Animated.View style={handWrapperStyle} pointerEvents="none">
        {step === 'swipe' ? <View style={styles.swipeTrail} /> : null}
        <PointingHand direction={handDirection} />
      </Animated.View>

      {/* Compact Instruction Card with real Skip & Next controls */}
      <Animated.View
        style={[
          styles.coachCard,
          coachCardPosition,
          { opacity: cardOpacity },
        ]}
      >
        <View style={styles.coachTopRow}>
          <View style={styles.stepDotsRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <View
                key={n}
                style={[styles.stepDot, n <= copy.index && styles.stepDotActive]}
              />
            ))}
          </View>
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onSkip();
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.skipLabel}>Skip</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.coachTitle}>{copy.title}</Text>
        <Text style={styles.coachBody}>{copy.body}</Text>

        <View style={styles.coachFooter}>
          <View style={styles.actionPill}>
            <Ionicons name="hand-left-outline" size={12} color="#D9E5C3" />
            <Text style={styles.actionPillText}>{copy.actionHint}</Text>
          </View>

          <TouchableOpacity
            style={styles.nextBtn}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onNext();
            }}
            activeOpacity={0.84}
          >
            <Text style={styles.nextBtnText}>
              {step === 'recipe' ? 'Done' : 'Next'}
            </Text>
            <Ionicons
              name={step === 'recipe' ? 'checkmark' : 'chevron-forward'}
              size={14}
              color="#121510"
            />
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
  },
  handBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(88, 103, 58, 0.94)',
    borderWidth: 2,
    borderColor: '#FFFCF7',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.42,
    shadowRadius: 10,
    elevation: 14,
  },
  swipeTrail: {
    position: 'absolute',
    top: 24,
    alignSelf: 'center',
    width: 6,
    height: 54,
    borderRadius: 3,
    backgroundColor: 'rgba(217, 229, 195, 0.52)',
  },
  handFloatCenter: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
  },
  handGoalPointer: {
    position: 'absolute',
    left: 146,
  },
  handRightPointer: {
    position: 'absolute',
    right: 80,
  },
  handCapsulePointer: {
    position: 'absolute',
    left: 96,
  },
  coachCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: 'rgba(20, 24, 18, 0.94)',
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(217, 229, 195, 0.3)',
    gap: 7,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 18,
  },
  coachTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stepDot: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  stepDotActive: {
    backgroundColor: '#D9E5C3',
  },
  skipLabel: {
    color: 'rgba(248, 245, 239, 0.68)',
    fontSize: 12.5,
    fontWeight: '700',
  },
  coachTitle: {
    color: '#FFFCF7',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  coachBody: {
    color: 'rgba(248, 245, 239, 0.8)',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  coachFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(88, 103, 58, 0.42)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(217, 229, 195, 0.25)',
  },
  actionPillText: {
    color: '#D9E5C3',
    fontSize: 11.5,
    fontWeight: '700',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8F5EF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
  },
  nextBtnText: {
    color: colors.text.primary,
    fontSize: 12.5,
    fontWeight: '800',
  },
});
