import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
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
import { BODY_GOAL_CONFIG, preferencesStore } from '../../../services/preferencesStore';
import { useModalBottomInset } from '../../../hooks/useBottomNavInset';

interface MamaTalkSheetModalProps {
  visible: boolean;
  activeMeal: RolledMeal | null;
  eatingMode: EatingMode;
  initialPrompt?: string | null;
  onConsumedInitialPrompt?: () => void;
  onClose: () => void;
  onLimitReached?: (reason: string) => void;
  onExecuteActions: (actions: MamaCommandAction[], spokenReply: string, mood: MamaPose) => void;
}

export const MamaTalkSheetModal: React.FC<MamaTalkSheetModalProps> = ({
  visible,
  activeMeal,
  eatingMode,
  initialPrompt,
  onConsumedInitialPrompt,
  onClose,
  onLimitReached,
  onExecuteActions,
}) => {
  const bottomInset = useModalBottomInset(14);
  const slideAnim = useRef(new Animated.Value(260)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const sessionKey = `${visible}-${activeMeal?.title || 'none'}`;
  const scrollRef = useRef<any>(null);
  const [dialogState, setDialogState] = useState<{
    key: string;
    mamaText: string;
    pose: MamaPose;
    turns: { role: 'user' | 'mama'; text: string }[];
    chips: string[];
  }>({
    key: sessionKey,
    mamaText: '',
    pose: 'welcoming',
    turns: [],
    chips: [],
  });
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const autoSentPromptRef = useRef<string | null>(null);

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

  const pass = preferencesStore.getKitchenPass();
  const goalShort = (BODY_GOAL_CONFIG[pass.bodyGoal] || BODY_GOAL_CONFIG.balanced).shortLabel;
  const progress = livingMamaService.getTodayGoalProgress();

  const defaultOpening = activeMeal
    ? `Looking at ${activeMeal.title} — want a swap, or ordering out today?`
    : `You're at ${progress.percent}% for ${goalShort} today. What are we eating?`;

  const defaultChips = activeMeal
    ? ['Order out tip', 'Swap an item', 'Something faster', 'My streak']
    : ['Something quick', 'Order out tip', 'My streak'];

  const current =
    dialogState.key === sessionKey
      ? dialogState
      : {
        key: sessionKey,
        mamaText: defaultOpening,
        pose: 'welcoming' as MamaPose,
        turns: [{ role: 'mama' as const, text: defaultOpening }],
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

    if (!livingMamaService.canUseChat()) {
      handleClose();
      onLimitReached?.(
        "You've used today's 5 free Mama chats. Go Pro for unlimited coaching anytime."
      );
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    livingMamaService.recordChatUsed();
    setInput('');
    setIsSending(true);
    const baseTurns = current.turns.slice(-6);
    setDialogState({
      key: sessionKey,
      mamaText: 'Thinking...',
      pose: 'thinking',
      turns: [...baseTurns, { role: 'user', text: msg }],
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
          : ['Open recipe', 'Swap an ingredient', 'Next dish'];

      setDialogState({
        key: sessionKey,
        mamaText: res.spokenReply,
        pose: res.mood,
        turns: [
          ...baseTurns,
          { role: 'user' as const, text: msg },
          { role: 'mama' as const, text: res.spokenReply },
        ].slice(-8),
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

  // Auto-fire contextual prompt when opened from e.g. "Swap item" inside the Recipe sheet
  useEffect(() => {
    if (!visible) {
      autoSentPromptRef.current = null;
      return;
    }
    const prompt = initialPrompt?.trim();
    if (!prompt || autoSentPromptRef.current === prompt) return;
    autoSentPromptRef.current = prompt;
    const t = setTimeout(() => {
      onConsumedInitialPrompt?.();
      handleSend(prompt);
    }, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialPrompt]);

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
          {/* Top Row: Live Mama Avatar + Header */}
          <View style={styles.mamaHeaderRow}>
            <View style={styles.mamaBadgeCircle}>
              <MamaCharacter
                pose={current.pose}
                size={50}
                isSpeaking={!isSending}
                hideArms
              />
            </View>

            <View style={{ flex: 1, gap: 1 }}>
              <Text style={styles.mamaNameHeading}>Mama</Text>
              <Text style={styles.mamaContextSub} numberOfLines={1}>
                {activeMeal ? `Watching ${activeMeal.title}` : 'Your food coach'}
                {Number.isFinite(livingMamaService.getRemainingFreeChats()) &&
                livingMamaService.getRemainingFreeChats() <= 2
                  ? ` · ${livingMamaService.getRemainingFreeChats()} free left today`
                  : ''}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeCircle}
              onPress={handleClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={18} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          {/* Warm Scrollable Conversation Thread */}
          <ScrollView
            ref={scrollRef}
            style={styles.threadScroll}
            contentContainerStyle={styles.threadContent}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {current.turns.map((turn, idx) => (
              <View
                key={`${turn.role}-${idx}`}
                style={[
                  styles.bubble,
                  turn.role === 'user' ? styles.userBubble : styles.mamaBubble,
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    turn.role === 'user' ? styles.userBubbleText : styles.mamaBubbleText,
                  ]}
                >
                  {turn.text}
                </Text>
              </View>
            ))}
            {isSending ? (
              <View style={[styles.bubble, styles.mamaBubble]}>
                <Text style={styles.thinkingText}>Thinking...</Text>
              </View>
            ) : null}
          </ScrollView>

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
  mamaNameHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text.primary,
  },
  mamaContextSub: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text.secondary,
  },
  threadScroll: {
    maxHeight: 200,
  },
  threadContent: {
    gap: 8,
    paddingVertical: 2,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  mamaBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.08)',
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  mamaBubbleText: {
    color: colors.text.primary,
  },
  userBubbleText: {
    color: '#FFFFFF',
  },
  thinkingText: {
    fontSize: 13.5,
    fontStyle: 'italic',
    color: colors.text.secondary,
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
