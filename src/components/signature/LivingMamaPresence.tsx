import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  StyleProp,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { MamaCharacter, MamaPose } from '../common/MamaCharacter';

export type MamaPresenceState = 'idle' | 'listening' | 'talking';

interface LivingMamaPresenceProps {
  state: MamaPresenceState;
  pose?: MamaPose;
  caption?: string | null;
  actionEcho?: string | null;
  onUndoAction?: (() => void) | null;
  onPress: () => void;
  size?: number;
  /** 'left' renders speech caption extending to the left (for right-rail glass dock); 'right' extends to the right */
  captionSide?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
}

/**
 * Single consistent Living Mama presence anchor:
 * - Idle: slow breathing + natural blink in frosted glass medallion
 * - Listening: warm olive-gold halo pulse + subtle forward lean toward user
 * - Talking: concentric voice-wave ripples + short silent-friendly floating caption
 * - Action Echo: brief confirmation chip when Mama's hands act on the app
 */
export const LivingMamaPresence: React.FC<LivingMamaPresenceProps> = ({
  state,
  pose = 'welcoming',
  caption,
  actionEcho,
  onUndoAction,
  onPress,
  size = 52,
  captionSide = 'left',
  style,
}) => {
  const wave1 = useRef(new Animated.Value(0)).current;
  const wave2 = useRef(new Animated.Value(0)).current;
  const leanAnim = useRef(new Animated.Value(0)).current;
  const captionAnim = useRef(new Animated.Value(0)).current;

  // Concentric pulse rings for Listening & Talking states
  useEffect(() => {
    wave1.stopAnimation();
    wave2.stopAnimation();

    if (state === 'idle') {
      wave1.setValue(0);
      wave2.setValue(0);
      Animated.spring(leanAnim, {
        toValue: 0,
        friction: 7,
        tension: 110,
        useNativeDriver: true,
      }).start();
      return;
    }

    Animated.spring(leanAnim, {
      toValue: state === 'listening' ? 1 : 0.45,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();

    const duration = state === 'talking' ? 1150 : 1550;
    const loop1 = Animated.loop(
      Animated.sequence([
        Animated.timing(wave1, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(wave1, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    const loop2 = Animated.loop(
      Animated.sequence([
        Animated.delay(Math.round(duration * 0.45)),
        Animated.timing(wave2, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(wave2, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    loop1.start();
    loop2.start();
    return () => {
      loop1.stop();
      loop2.stop();
    };
  }, [state, wave1, wave2, leanAnim]);

  const showBubble = Boolean((caption && caption.trim().length > 0) || actionEcho);

  useEffect(() => {
    Animated.timing(captionAnim, {
      toValue: showBubble ? 1 : 0,
      duration: showBubble ? 210 : 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showBubble, caption, actionEcho, captionAnim]);

  const handleTap = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  };

  const leanScale = leanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.09],
  });
  const leanRotate = leanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', captionSide === 'left' ? '-5deg' : '5deg'],
  });

  const ringColor =
    state === 'listening'
      ? 'rgba(248, 245, 239, 0.72)'
      : state === 'talking'
      ? 'rgba(182, 198, 148, 0.78)'
      : 'rgba(255, 255, 255, 0.22)';

  return (
    <View
      style={[
        styles.wrapper,
        captionSide === 'left' ? styles.rowReverse : styles.rowForward,
        style,
      ]}
      pointerEvents="box-none"
    >
      {/* Avatar Anchor + Live Wave Rings */}
      <TouchableOpacity
        onPress={handleTap}
        activeOpacity={0.86}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel="Talk to Mama"
      >
        <View style={[styles.avatarStage, { width: size + 16, height: size + 16 }]}>
          {state !== 'idle' ? (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.waveRing,
                  {
                    width: size + 6,
                    height: size + 6,
                    borderRadius: (size + 6) / 2,
                    borderColor: ringColor,
                    opacity: wave1.interpolate({
                      inputRange: [0, 0.2, 1],
                      outputRange: [0, 0.85, 0],
                    }),
                    transform: [
                      {
                        scale: wave1.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 1.48],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.waveRing,
                  {
                    width: size + 6,
                    height: size + 6,
                    borderRadius: (size + 6) / 2,
                    borderColor: ringColor,
                    opacity: wave2.interpolate({
                      inputRange: [0, 0.2, 1],
                      outputRange: [0, 0.65, 0],
                    }),
                    transform: [
                      {
                        scale: wave2.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 1.65],
                        }),
                      },
                    ],
                  },
                ]}
              />
            </>
          ) : null}

          <Animated.View
            style={[
              styles.medallion,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderColor:
                  state === 'listening'
                    ? 'rgba(248, 245, 239, 0.88)'
                    : state === 'talking'
                    ? 'rgba(182, 198, 148, 0.9)'
                    : 'rgba(255, 255, 255, 0.26)',
                transform: [{ scale: leanScale }, { rotate: leanRotate }],
              },
            ]}
          >
            <MamaCharacter
              pose={state === 'listening' ? 'thinking' : pose}
              size={Math.round(size * 0.94)}
              isSpeaking={state === 'talking'}
              hideArms
            />
          </Animated.View>
        </View>
      </TouchableOpacity>

      {/* Floating Silent-Mode Caption & Command-Bus Action Echo */}
      {showBubble ? (
        <Animated.View
          style={[
            styles.bubbleStack,
            captionSide === 'left' ? { alignItems: 'flex-end' } : { alignItems: 'flex-start' },
            {
              opacity: captionAnim,
              transform: [
                {
                  translateX: captionAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [captionSide === 'left' ? 10 : -10, 0],
                  }),
                },
              ],
            },
          ]}
          pointerEvents="box-none"
        >
          {actionEcho ? (
            <View style={styles.echoPill}>
              <Text style={styles.echoText} numberOfLines={1}>
                {actionEcho}
              </Text>
              {onUndoAction ? (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    onUndoAction();
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.undoText}>Undo</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {caption && caption.trim().length > 0 ? (
            <TouchableOpacity
              style={styles.captionBubble}
              onPress={handleTap}
              activeOpacity={0.9}
            >
              <Text style={styles.captionText} numberOfLines={3}>
                {caption}
              </Text>
            </TouchableOpacity>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: 8,
  },
  rowReverse: {
    flexDirection: 'row-reverse',
  },
  rowForward: {
    flexDirection: 'row',
  },
  avatarStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveRing: {
    position: 'absolute',
    borderWidth: 2,
  },
  medallion: {
    backgroundColor: 'rgba(28, 33, 25, 0.82)',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 10,
    elevation: 8,
  },
  bubbleStack: {
    maxWidth: 238,
    gap: 5,
  },
  captionBubble: {
    backgroundColor: 'rgba(18, 23, 17, 0.84)',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  captionText: {
    color: '#F8F5EF',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.1,
  },
  echoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(24, 28, 22, 0.88)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  echoText: {
    color: '#F8F5EF',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  undoText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
});
