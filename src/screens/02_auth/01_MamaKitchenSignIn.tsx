import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { MamaKitchenLogo } from '../../components/common/MamaKitchenLogo';
import { InputField } from '../../components/common/InputField';
import { PrimaryButton } from '../../components/common/PrimaryButton';
import { KitchenAtmosphere } from '../../components/signature/KitchenAtmosphere';
import { getCurrentTimeOfDay } from '../../services/api/rollService';
import { preferencesStore } from '../../services/preferencesStore';
import { mamaAlert } from '../../services/mamaAlert';

type Props = NativeStackScreenProps<RootStackParamList, 'MamaKitchenSignIn'>;

export const MamaKitchenSignIn: React.FC<Props> = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Password Recovery Modal state
  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');

  // Choreographed Entrance Animations
  const headerFade = useRef(new Animated.Value(0)).current;
  const headerY = useRef(new Animated.Value(15)).current;

  const introFade = useRef(new Animated.Value(0)).current;
  const introY = useRef(new Animated.Value(15)).current;

  const formFade = useRef(new Animated.Value(0)).current;
  const formY = useRef(new Animated.Value(15)).current;

  const footerFade = useRef(new Animated.Value(0)).current;

  // Error Shake Feedback
  const shakeOffset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Elegant Staggered Entrance
    Animated.stagger(100, [
      Animated.parallel([
        Animated.timing(headerFade, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(headerY, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(introFade, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(introY, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(formFade, { toValue: 1, duration: 450, useNativeDriver: true }),
        Animated.timing(formY, { toValue: 0, duration: 450, useNativeDriver: true }),
      ]),
      Animated.timing(footerFade, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [headerFade, headerY, introFade, introY, formFade, formY, footerFade]);

  const triggerErrorShake = () => {
    Animated.sequence([
      Animated.timing(shakeOffset, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeOffset, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeOffset, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeOffset, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeOffset, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please fill in both email and password.');
      triggerErrorShake();
      return;
    }
    setErrorMessage('');
    setLoading(true);

    try {
      const { authService } = await import('../../services/api/authService');
      const { preferencesStore } = await import('../../services/preferencesStore');
      await authService.signIn({ email: email.trim(), password });
      await preferencesStore.initFromDb();
      const pass = preferencesStore.getKitchenPass();
      if (pass.hasCompletedOnboarding) {
        navigation.replace('YourDailyEdit');
      } else {
        navigation.replace('MakeItYours');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to sign in. Please try again.');
      triggerErrorShake();
    } finally {
      setLoading(false);
    }
  };


  const handleForgotPassword = () => {
    setResetEmail(email.trim());
    setResetCode('');
    setNewPassword('');
    setResetError('');
    setResetStep('request');
    setResetModalVisible(true);
  };

  const handleSendResetCode = async () => {
    const targetEmail = resetEmail.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setResetError('Please enter a valid email address.');
      return;
    }
    setResetError('');
    setResetLoading(true);
    try {
      const { authService } = await import('../../services/api/authService');
      await authService.forgotPassword(targetEmail);
      setResetStep('verify');
    } catch (err: any) {
      setResetError(err?.message || 'Could not send reset code. Please check your connection.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    const targetEmail = resetEmail.trim();
    const cleanCode = resetCode.trim();
    if (cleanCode.length < 6) {
      setResetError('Enter the 6-digit code sent to your email.');
      return;
    }
    if (newPassword.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }
    setResetError('');
    setResetLoading(true);
    try {
      const { authService } = await import('../../services/api/authService');
      await authService.resetPassword(targetEmail, cleanCode, newPassword);
      setEmail(targetEmail);
      setPassword('');
      setResetModalVisible(false);
      mamaAlert.alert(
        'Password Updated',
        'Your password has been updated. Sign in with your new password.'
      );
    } catch (err: any) {
      setResetError(err?.message || 'Invalid or expired code. Please try again.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleCreateAccount = () => {
    navigation.navigate('MamaKitchenSignUp');
  };

  const handleSkip = () => {
    const pass = preferencesStore.getKitchenPass();
    if (pass.hasCompletedOnboarding) {
      navigation.replace('YourDailyEdit');
    } else {
      navigation.replace('MakeItYours');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <KitchenAtmosphere period={getCurrentTimeOfDay()} />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Skip Bar */}
          <View style={{ alignItems: 'flex-end', paddingHorizontal: 24, paddingTop: 8 }}>
            <TouchableOpacity
              onPress={handleSkip}
              activeOpacity={0.7}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 6,
                borderRadius: 16,
                backgroundColor: colors.snow200,
              }}
            >
              <Text style={{ fontSize: 13, color: colors.text.primary, fontWeight: '600' }}>
                Skip
              </Text>
            </TouchableOpacity>
          </View>

          {/* Brand Header */}
          <Animated.View
            style={[
              styles.brandContainer,
              {
                opacity: headerFade,
                transform: [{ translateY: headerY }],
              },
            ]}
          >
            <MamaKitchenLogo width={150} height={110} />
          </Animated.View>

          {/* Sign In Content */}
          <View style={styles.content}>
            {/* Introduction */}
            <Animated.View
              style={[
                styles.introContainer,
                {
                  opacity: introFade,
                  transform: [{ translateY: introY }],
                },
              ]}
            >
              <Text style={styles.heading}>Sign in</Text>
            </Animated.View>

            {/* Error Banner */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Form with Error Shake Physics */}
            <Animated.View
              style={[
                styles.form,
                {
                  opacity: formFade,
                  transform: [
                    { translateY: formY },
                    { translateX: shakeOffset },
                  ],
                },
              ]}
            >
              <InputField
                label="EMAIL"
                placeholder="you@example.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoComplete="email"
              />

              <InputField
                label="PASSWORD"
                placeholder="Enter your password"
                value={password}
                onChangeText={setPassword}
                isPassword
                autoComplete="password"
              />

              {/* Forgot Password */}
              <TouchableOpacity
                onPress={handleForgotPassword}
                style={styles.forgotPasswordWrapper}
                activeOpacity={0.7}
              >
                <Text style={styles.forgotPasswordText}>Forgot password?</Text>
              </TouchableOpacity>

              {/* Primary Action Button */}
              <View style={styles.actionContainer}>
                <PrimaryButton
                  title="Sign in"
                  onPress={handleSignIn}
                  loading={loading}
                  showArrow
                />
              </View>
            </Animated.View>
          </View>

          {/* Account Entry Footer */}
          <Animated.View
            style={[
              styles.footer,
              { opacity: footerFade },
            ]}
          >
            <View style={styles.divider} />
            <TouchableOpacity
              onPress={handleCreateAccount}
              activeOpacity={0.7}
              style={styles.createAccountRow}
            >
              <Text style={styles.newToMama}>New here? </Text>
              <Text style={styles.createAccountLink}>Create account</Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Real End-to-End Password Recovery Modal */}
      <Modal
        visible={resetModalVisible}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        onRequestClose={() => setResetModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.resetOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setResetModalVisible(false)}
          />
          <View style={styles.resetCard}>
            <View style={styles.resetHeader}>
              <Text style={styles.resetTitle}>
                {resetStep === 'request' ? 'Reset password' : 'Enter recovery code'}
              </Text>
              <TouchableOpacity
                onPress={() => setResetModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color={colors.text.secondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.resetSubtitle}>
              {resetStep === 'request'
                ? 'Enter your account email and we will send a 6-digit recovery code.'
                : `Check ${resetEmail.trim()} for your 6-digit code, then pick a new password.`}
            </Text>

            {resetError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorBannerText}>{resetError}</Text>
              </View>
            ) : null}

            {resetStep === 'request' ? (
              <View style={styles.resetForm}>
                <InputField
                  label="EMAIL"
                  placeholder="you@example.com"
                  value={resetEmail}
                  onChangeText={setResetEmail}
                  keyboardType="email-address"
                  autoComplete="email"
                />
                <PrimaryButton
                  title="Send 6-digit code"
                  onPress={handleSendResetCode}
                  loading={resetLoading}
                />
              </View>
            ) : (
              <View style={styles.resetForm}>
                <InputField
                  label="6-DIGIT CODE"
                  placeholder="123456"
                  value={resetCode}
                  onChangeText={(text) => setResetCode(text.replace(/[^0-9]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                />
                <InputField
                  label="NEW PASSWORD"
                  placeholder="8+ characters"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  isPassword
                  autoComplete="new-password"
                />
                <PrimaryButton
                  title="Update password"
                  onPress={handleConfirmResetPassword}
                  loading={resetLoading}
                />
                <TouchableOpacity
                  onPress={handleSendResetCode}
                  disabled={resetLoading}
                  style={styles.resendLinkBtn}
                >
                  <Text style={styles.resendLinkText}>Resend code</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  brandContainer: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 24,
    gap: 32,
  },
  introContainer: {
    gap: 12,
  },
  heading: {
    fontSize: typography.fontSize.heading,
    lineHeight: 46,
    fontFamily: typography.fontFamily.serif,
    color: colors.text.primary,
    fontWeight: '500',
  },
  supportingCopy: {
    fontSize: typography.fontSize.sub,
    lineHeight: 20,
    color: colors.text.secondary,
  },
  errorBox: {
    padding: 12,
    backgroundColor: '#FFEBEE',
    borderRadius: 10,
  },
  errorBannerText: {
    color: '#D32F2F',
    fontSize: 13,
  },
  form: {
    gap: 16,
  },
  forgotPasswordWrapper: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
  },
  forgotPasswordText: {
    fontSize: typography.fontSize.sub,
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  actionContainer: {
    marginTop: 8,
    gap: 12,
  },
  reassurance: {
    fontSize: typography.fontSize.reassurance,
    lineHeight: 17,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
    gap: 16,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    width: '100%',
  },
  createAccountRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  newToMama: {
    fontSize: typography.fontSize.sub,
    color: colors.text.secondary,
  },
  createAccountLink: {
    fontSize: typography.fontSize.sub,
    color: colors.primary,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  resetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(26, 30, 22, 0.56)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  resetCard: {
    backgroundColor: colors.background,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(218, 216, 204, 0.8)',
    gap: 14,
  },
  resetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resetTitle: {
    fontSize: 22,
    fontFamily: typography.fontFamily.serif,
    fontWeight: '600',
    color: colors.text.primary,
  },
  resetSubtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.text.secondary,
  },
  resetForm: {
    gap: 14,
  },
  resendLinkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  resendLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
    textDecorationLine: 'underline',
  },
});

export default MamaKitchenSignIn;
