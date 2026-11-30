import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, ViewStyle, StyleProp } from 'react-native';

interface ShimmerBlockProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Warm editorial shimmer block (60fps native-driver pulse — replaces raw OS spinners).
 */
export const ShimmerBlock: React.FC<ShimmerBlockProps> = ({
  width,
  height,
  borderRadius = 12,
  style,
}) => {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.48, 0.95],
  });

  return (
    <Animated.View
      style={[
        styles.block,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
};

export const HomeCardSkeleton: React.FC<{ width: number; height: number }> = ({
  width,
  height,
}) => (
  <View style={[styles.homeCardWrap, { width }]}>
    <ShimmerBlock width={width} height={height} borderRadius={22} />
    <View style={styles.homeMetaWrap}>
      <ShimmerBlock width="68%" height={22} borderRadius={10} />
      <View style={styles.homePillsRow}>
        <ShimmerBlock width={68} height={24} borderRadius={12} />
        <ShimmerBlock width={76} height={24} borderRadius={12} />
        <ShimmerBlock width={82} height={24} borderRadius={12} />
      </View>
    </View>
  </View>
);

export const DiscoverCardSkeleton: React.FC = () => (
  <View style={styles.discoverWrap}>
    {[0, 1].map((idx) => (
      <View key={idx} style={styles.discoverCard}>
        <ShimmerBlock width="100%" height={360} borderRadius={22} />
        <View style={styles.discoverOverlay}>
          <ShimmerBlock width="70%" height={20} borderRadius={8} style={styles.darkTint} />
          <ShimmerBlock width="42%" height={14} borderRadius={7} style={styles.darkTint} />
        </View>
      </View>
    ))}
  </View>
);

export const CollectionGridSkeleton: React.FC = () => (
  <View style={styles.collectionWrap}>
    {[0, 1].map((row) => (
      <View key={row} style={styles.collectionRow}>
        <View style={styles.collectionTile}>
          <ShimmerBlock width="100%" height={164} borderRadius={18} />
          <ShimmerBlock width="78%" height={14} borderRadius={7} />
          <ShimmerBlock width="48%" height={11} borderRadius={6} />
        </View>
        <View style={styles.collectionTile}>
          <ShimmerBlock width="100%" height={164} borderRadius={18} />
          <ShimmerBlock width="72%" height={14} borderRadius={7} />
          <ShimmerBlock width="52%" height={11} borderRadius={6} />
        </View>
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  block: {
    backgroundColor: '#EAE3D5',
  },
  homeCardWrap: {
    alignItems: 'center',
    gap: 14,
  },
  homeMetaWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  homePillsRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  discoverWrap: {
    width: '100%',
    gap: 16,
    paddingTop: 4,
  },
  discoverCard: {
    position: 'relative',
    width: '100%',
    borderRadius: 22,
    overflow: 'hidden',
  },
  discoverOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 18,
    gap: 8,
  },
  darkTint: {
    backgroundColor: 'rgba(102, 112, 74, 0.16)',
  },
  collectionWrap: {
    width: '100%',
    gap: 14,
    paddingTop: 4,
  },
  collectionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  collectionTile: {
    flex: 1,
    gap: 8,
  },
});

