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
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { useModalBottomInset } from '../../hooks/useBottomNavInset';
import {
  buildSmartMarketList,
  formatMarketListShareText,
  MarketMealInput,
} from '../../utils/smartMarketList';

interface SmartMarketListModalProps {
  visible: boolean;
  meals: MarketMealInput[];
  homeStaples: string[];
  sourceLabel?: string;
  onClose: () => void;
}

export const SmartMarketListModal: React.FC<SmartMarketListModalProps> = ({
  visible,
  meals,
  homeStaples,
  onClose,
}) => {
  const bottomInset = useModalBottomInset(18);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);

  const items = useMemo(
    () => buildSmartMarketList(meals, homeStaples),
    [meals, homeStaples]
  );
  const toPickUp = useMemo(() => items.filter((i) => !i.isAtHomeStaple), [items]);
  const atHomeItems = useMemo(() => items.filter((i) => i.isAtHomeStaple), [items]);

  if (!visible) return null;

  const toggleItem = (key: string) => {
    Haptics.selectionAsync().catch(() => {});
    setCheckedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleShare = () => {
    Haptics.selectionAsync().catch(() => {});
    const text = formatMarketListShareText(items, checkedKeys, meals.length);
    Share.share({ message: text }).catch(() => {});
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

          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Market list</Text>
              <Text style={styles.subtitle}>
                From {meals.length} {meals.length === 1 ? 'dish' : 'dishes'}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel="Close">
              <Ionicons name="close" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>
                Save or plan a dish and your ingredients will appear here.
              </Text>
            </View>
          ) : (
            <>
              <ScrollView
                style={styles.scrollArea}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
              >
                {toPickUp.map((item) => {
                  const checked = checkedKeys.includes(item.key);
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={styles.row}
                      onPress={() => toggleItem(item.key)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.checkbox, checked && styles.checkboxActive]}>
                        {checked ? <Ionicons name="checkmark" size={12} color={colors.white} /> : null}
                      </View>
                      <Text style={[styles.itemName, checked && styles.itemChecked]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[styles.itemAmount, checked && styles.itemChecked]}>
                        {item.combinedAmount}
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                {atHomeItems.length > 0 ? (
                  <View style={styles.atHomeSection}>
                    <Text style={styles.atHomeHeading}>At home</Text>
                    <Text style={styles.atHomeList}>
                      {atHomeItems.map((i) => i.name).join(' · ')}
                    </Text>
                  </View>
                ) : null}
              </ScrollView>

              <TouchableOpacity style={styles.sharePrimaryBtn} onPress={handleShare} activeOpacity={0.86}>
                <Text style={styles.sharePrimaryText}>Share list</Text>
              </TouchableOpacity>
            </>
          )}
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
  backdropTap: { flex: 1 },
  sheet: {
    maxHeight: '80%',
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
    marginBottom: 12,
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
  emptyWrap: {
    paddingVertical: 32,
  },
  emptyText: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  scrollArea: { maxHeight: 400 },
  scrollContent: { paddingBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(102, 112, 74, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  itemName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '500',
    color: colors.text.primary,
  },
  itemAmount: {
    fontSize: 13,
    color: colors.text.secondary,
  },
  itemChecked: {
    textDecorationLine: 'line-through',
    opacity: 0.45,
  },
  atHomeSection: {
    paddingTop: 18,
    paddingBottom: 6,
    gap: 4,
  },
  atHomeHeading: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  atHomeList: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.text.muted,
  },
  sharePrimaryBtn: {
    marginTop: 10,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharePrimaryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '600',
  },
});
