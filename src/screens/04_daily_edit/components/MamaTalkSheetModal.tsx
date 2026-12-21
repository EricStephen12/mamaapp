import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../theme/colors';
import { MamaCharacter, MamaPose } from '../../../components/common/MamaCharacter';
import { RolledMeal } from '../../../services/api/rollService';
import {
  livingMamaService,
  EatingMode,
  MamaCommandAction,
} from '../../../services/livingMamaService';
import { useModalBottomInset } from '../../../hooks/useBottomNavInset';

interface MamaTalkSheetModalProps {
  visible: boolean;
  activeMeal: RolledMeal | null;
  eatingMode: EatingMode;
  onClose: () => void;
  onExecuteActions: (actions: MamaCommandAction[], spokenReply: string, mood: MamaPose) => void;
}

export const MamaTalkSheetModal: React.FC<MamaTalkSheetModalProps> = ({
  visible,
  activeMeal,
  eatingMode,
  onClose,
  onExecuteActions,
}) => {
  const bottomInset = useModalBottomInset(14);
  const slideAnim = useRef(new Animated.Value(260)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const sessionKey = `${visible}-${activeMeal?.title || 'none'}`;
  const [dialogState, setDialogState] = useState<{
    key: string;
    mamaText: string;
    pose: MamaPose;
    lastUserText: string | null;
    chips: string[];
  }>({
    key: sessionKey,
    mamaText: '',
    pose: 'welcoming',
    lastUserText: null,
    chips: [],
  });
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(240);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 22,
          stiffness: 200,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, slideAnim, fadeAnim]);

  const defaultOpening = activeMeal
    ? `We're looking at ${activeMeal.title}. Want a swap, only got a few ingredients, or want something different?`
    : "What are you in the mood for, or what's in your kitchen right now?";

  const defaultChips = activeMeal
    ? ['Swap an ingredient', 'Only got eggs & bread', 'Something quicker', 'Hide this dish']
    : ['Only got eggs & bread', 'Buying food outside', 'High protein'];

  const current =
    dialogState.key === sessionKey
      ? dialogState
      : {
        key: sessionKey,
        mamaText: defaultOpening,
        pose: 'welcoming' as MamaPose,
        lastUserText: null,
        chips: defaultChips,
      };

  const handleClose = () => {
    Keyboard.dismiss();
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 260,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setInput('');
      onClose();
    });
  };

  const handleSend = async (overrideMsg?: string) => {
    const msg = (overrideMsg ?? input).trim();
    if (!msg || isSending) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    setInput('');
    setIsSending(true);
    setDialogState({
      key: sessionKey,
      mamaText: 'Thinking...',
      pose: 'thinking',
      lastUserText: msg,
      chips: [],
    });

    try {
      const res = await livingMamaService.sendTurn(msg, {
        screen: 'feed',
        eatingMode,
        activeMeal: activeMeal
          ? {
            title: activeMeal.title,
            cookTimeMinutes: activeMeal.cookTimeMinutes,
            ingredients: (activeMeal.ingredients || []).map((i) => i.name),
            stepsCount: (activeMeal.steps || []).length,
          }
          : null,
      });

      const nextChips =
        res.quickReplies && res.quickReplies.length > 0
          ? res.quickReplies
          : ['Something else', 'Open recipe'];

      setDialogState({
        key: sessionKey,
        mamaText: res.spokenReply,
        pose: res.mood,
        lastUserText: msg,
        chips: nextChips,
      });

      // If Mama's hands need to move the screen (swipe, steer feed, drop dish, open recipe),
      // let the user read her short reply for a beat, then glide down and execute smoothly!
      if (res.actions.length > 0) {
        Keyboard.dismiss();
        setTimeout(() => {
          onClose();
          onExecuteActions(res.actions, res.spokenReply, res.mood);
        }, 1200);
      }
    } finally {
      setIsSending(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={handleClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: bottomInset,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Top Row: Live Mama Avatar + Her Reply Right Beside Her */}
          <View style={styles.mamaHeaderRow}>
            <View style={styles.mamaBadgeCircle}>
              <MamaCharacter
                pose={current.pose}
                size={54}
                isSpeaking={!isSending}
                hideArms
              />
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              {current.lastUserText ? (
                <Text style={styles.userEchoText} numberOfLines={1}>
                  You: {current.lastUserText}
                </Text>
              ) : null}
              <Text style={styles.mamaReplyText}>{current.mamaText}</Text>
            </View>

            <TouchableOpacity
              style={styles.closeCircle}
              onPress={handleClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          {/* Natural Tappable Follow-Ups */}
          {current.chips.length > 0 && !isSending ? (
            <View style={styles.chipsWrap}>
              {current.chips.map((chip) => (
                <TouchableOpacity
                  key={chip}
                  style={styles.chipBtn}
                  onPress={() => handleSend(chip)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.chipBtnText}>{chip}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {/* Clean Keyboard-Safe Input Row */}
          <View style={styles.inputRow}>
            <TextInput
              value={input}
              onChangeText={setInput}
              editable={!isSending}
              placeholder="Ask Mama anything or tell her what you have..."
              placeholderTextColor={colors.text.secondary}
              returnKeyType="send"
              onSubmitEditing={() => handleSend()}
              style={styles.textInput}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!input.trim() || isSending) && styles.sendBtnDisabled,
              ]}
              onPress={() => handleSend()}
              disabled={!input.trim() || isSending}
            >
              <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 13, 10, 0.48)',
  },
  sheet: {
    backgroundColor: '#F8F5EF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 18,
    gap: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 24,
  },
  mamaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  mamaBadgeCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#58673A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  userEchoText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  mamaReplyText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.primary,
    lineHeight: 21,
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(36, 40, 32, 0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chipBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(88, 103, 58, 0.22)',
  },
  chipBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.primary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    fontSize: 14,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.12)',
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
});
