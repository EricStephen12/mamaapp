import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  Linking,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { preferencesStore } from '../../services/preferencesStore';
import { subscriptionService, MamaOfferingsBundle } from '../../services/subscriptionService';
import { mamaAlert } from '../../services/mamaAlert';
import { MamaCharacter } from './MamaCharacter';
import { KitchenAtmosphere } from '../signature/KitchenAtmosphere';
import { MamaAlertHost } from './MamaAlertHost';
import { ShimmerBlock } from './ShimmerSkeleton';

const PAYWALL_HERO_IMAGE = require('../../../assets/paywall-hero.jpg');
const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || '').replace(/\/$/, '');

export interface MamaPaywallProps {
  onClose: () => void;
  onSubscribed?: () => void;
  /** 'onboarding' shows the soft-paywall welcome FOMO layout with a clear Free continue button */
  context?: 'default' | 'onboarding';
  /** Optional contextual explanation shown when triggered by a soft daily limit */
  reasonLabel?: string;
  countryName?: string;
  budgetLabel?: string;
}

type PlanType = 'monthly' | 'yearly';

/**
 * Full Mama Dish Pro Paywall view.
 * Can be rendered inline inside any existing modal or standalone.
 */
export const MamaPaywallContent: React.FC<MamaPaywallProps> = ({
  onClose,
  onSubscribed,
  context = 'default',
  reasonLabel,
  countryName,
  budgetLabel,
}) => {
  const isOnboarding = context === 'onboarding';
  const insets = useSafeAreaInsets();
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('monthly');
  const [loading, setLoading] = useState(false);
  const [offerings, setOfferings] = useState<MamaOfferingsBundle | null>(null);
  const [loadingOfferings, setLoadingOfferings] = useState<boolean>(() =>
    subscriptionService.isLive()
  );

  useEffect(() => {
    let mounted = true;
    subscriptionService
      .getAvailablePackages()
      .then((bundle) => {
        if (mounted) setOfferings(bundle);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingOfferings(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleOpenTerms = () => {
    Haptics.selectionAsync().catch(() => {});
    if (SITE_URL) {
      Linking.openURL(`${SITE_URL}/terms.html`).catch(() => {});
      return;
    }
    mamaAlert.alert(
      'Terms of Service',
      'Mama Dish Pro unlocks unlimited plate scans, unlimited Mama coaching, and your full 90-day food calendar. Subscriptions renew automatically through your Google Play or App Store account unless canceled at least 24 hours before the renewal date.'
    );
  };

  const handleOpenPrivacy = () => {
    Haptics.selectionAsync().catch(() => {});
    if (SITE_URL) {
      Linking.openURL(`${SITE_URL}/privacy.html`).catch(() => {});
      return;
    }
    mamaAlert.alert(
      'Privacy Policy',
      'Purchases are processed securely by Google Play or Apple — Mama Dish never sees or stores your card details. We never sell your personal data, and you can delete your account anytime in Settings > Account.'
    );
  };

  const monthlyPrice = offerings?.monthly?.product?.priceString
    ? `${offerings.monthly.product.priceString}/mo`
    : preferencesStore.getLocalizedPlusPrice();

  // Currencies formatted for Yearly ($9.99 eq.)
  const currencyCode = preferencesStore.getKitchenPass().currencyCode || 'USD';
  const getYearlyPriceString = (): { total: string; perMonth: string } => {
    switch (currencyCode) {
      case 'NGN':
        return { total: '₦14,900/yr', perMonth: '₦1,241/mo' };
      case 'GBP':
        return { total: '£9.99/yr', perMonth: '£0.83/mo' };
      case 'EUR':
        return { total: '€9.99/yr', perMonth: '€0.83/mo' };
      case 'GHS':
        return { total: 'GH₵150/yr', perMonth: 'GH₵12.5/mo' };
      case 'KES':
        return { total: 'KSh1,299/yr', perMonth: 'KSh108/mo' };
      case 'ZAR':
        return { total: 'R189/yr', perMonth: 'R15.7/mo' };
      case 'CAD':
        return { total: 'CA$13.99/yr', perMonth: 'CA$1.16/mo' };
      case 'AUD':
        return { total: 'A$14.99/yr', perMonth: 'A$1.25/mo' };
      default:
        return { total: '$9.99/yr', perMonth: '$0.83/mo' };
    }
  };

  const fallbackYearly = getYearlyPriceString();
  const yearly = offerings?.yearly?.product?.priceString
    ? {
        total: `${offerings.yearly.product.priceString}/yr`,
        perMonth: offerings.yearly.product.pricePerMonthString
          ? `${offerings.yearly.product.pricePerMonthString}/mo`
          : fallbackYearly.perMonth,
      }
    : fallbackYearly;

  const handlePurchase = async () => {
    if (loading) return;
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    try {
      const targetPkg =
        selectedPlan === 'yearly'
          ? offerings?.yearly
          : offerings?.monthly;
      const outcome = targetPkg
        ? await subscriptionService.purchasePackage(targetPkg)
        : await subscriptionService.purchasePlus(selectedPlan);
      if (outcome === 'purchased' || outcome === 'preview') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onSubscribed?.();
      } else if (outcome === 'error') {
        const detail = subscriptionService.getLastError();
        mamaAlert.alert(
          'Purchase Not Completed',
          detail || 'Something went wrong processing your order. You have not been charged.'
        );
      }
    } catch (err) {
      console.warn('[MamaPaywallContent] Purchase error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    if (loading) return;
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    try {
      const restored = await subscriptionService.restore();
      if (restored) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        mamaAlert.alert('Restored!', 'Your Mama Dish Pro access has been restored.');
        onSubscribed?.();
      } else {
        mamaAlert.alert(
          'Nothing to Restore',
          'No active Mama Dish Pro subscription was found on this account.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const activePackage =
    selectedPlan === 'yearly' ? offerings?.yearly : offerings?.monthly;
  const hasFreeTrial = Boolean(
    activePackage?.product?.introPrice &&
      activePackage.product.introPrice.price === 0
  );

  const topInset = Math.max(insets.top, 24);
  const bottomInset = Math.max(insets.bottom, 18);
  const heroHeight = topInset + 166;

  return (
    <View style={styles.container}>
      <KitchenAtmosphere period="dinner" />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomInset + (isOnboarding ? 136 : 102) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-Bleed Editorial Kitchen Hero Banner */}
        <View style={[styles.heroBanner, { height: heroHeight }]}>
          <Image
            source={PAYWALL_HERO_IMAGE}
            style={styles.heroBannerImage}
            resizeMode="cover"
          />
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <LinearGradient id="paywallHeroFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#1B1F16" stopOpacity="0.58" />
                <Stop offset="0.38" stopColor="#1B1F16" stopOpacity="0.16" />
                <Stop offset="0.72" stopColor="#F8F5EF" stopOpacity="0.78" />
                <Stop offset="1" stopColor="#F8F5EF" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill="url(#paywallHeroFade)" />
          </Svg>
        </View>

        <View style={styles.bodyPadding}>
          {/* Hero Branding straddling the Editorial Banner */}
          <View style={styles.heroSection}>
            <View style={styles.avatarStage}>
              <MamaCharacter pose="delighted" size={92} isSpeaking={false} />
              <View style={styles.proBadge}>
                <Text style={styles.proBadgeText}>PRO</Text>
              </View>
            </View>

            {isOnboarding ? (
              <View style={styles.welcomeEyebrow}>
                <Text style={styles.welcomeEyebrowText}>
                  {countryName ? `${countryName.toUpperCase()} KITCHEN READY` : 'YOUR KITCHEN IS READY'}
                </Text>
              </View>
            ) : null}

            <Text style={styles.heroTitle}>
              {isOnboarding ? 'Keep your plan on track.' : 'Mama Dish Pro'}
            </Text>
            <Text style={styles.heroSubtitle}>
              {reasonLabel
                ? reasonLabel
                : isOnboarding
                  ? budgetLabel
                    ? `Your ${budgetLabel} week is set. Go Pro for unlimited scans & full coaching.`
                    : 'Your video feed stays free forever. Go Pro for unlimited scans & Mama coaching.'
                  : 'Video feed stays free forever. Go Pro for unlimited scans, coaching & full history.'}
            </Text>
          </View>

          {/* Crisp Free vs Pro Comparison Card on Onboarding, or Perks Card on default */}
          {isOnboarding ? (
            <View style={styles.compareCard}>
              <View style={styles.compareHeaderRow}>
                <Text style={styles.compareColFeature}>WHAT YOU GET</Text>
                <Text style={styles.compareColFree}>FREE</Text>
                <Text style={styles.compareColPro}>PRO</Text>
              </View>

              <View style={styles.perkDivider} />

              <View style={styles.compareRow}>
                <Text style={styles.compareLabel}>Plate & Fridge Scans</Text>
                <Text style={styles.compareValFree}>2 / day</Text>
                <Text style={styles.compareValPro}>Unlimited</Text>
              </View>

              <View style={styles.perkDivider} />

              <View style={styles.compareRow}>
                <Text style={styles.compareLabel}>Mama Talk Coaching</Text>
                <Text style={styles.compareValFree}>5 / day</Text>
                <Text style={styles.compareValPro}>Unlimited</Text>
              </View>

              <View style={styles.perkDivider} />

              <View style={styles.compareRow}>
                <Text style={styles.compareLabel}>Food Calendar</Text>
                <Text style={styles.compareValFree}>This month</Text>
                <Text style={styles.compareValPro}>Full History</Text>
              </View>
            </View>
          ) : (
            <View style={styles.perksCard}>
              <View style={styles.perkRow}>
                <View style={styles.perkIconWrap}>
                  <Ionicons name="scan" size={20} color={colors.primary} />
                </View>
                <View style={styles.perkTextWrap}>
                  <Text style={styles.perkTitle}>Unlimited Plate & Fridge Scans</Text>
                  <Text style={styles.perkDesc}>Snap any meal or fridge with zero daily caps.</Text>
                </View>
              </View>

              <View style={styles.perkDivider} />

              <View style={styles.perkRow}>
                <View style={styles.perkIconWrap}>
                  <Ionicons name="chatbubbles" size={20} color={colors.primary} />
                </View>
                <View style={styles.perkTextWrap}>
                  <Text style={styles.perkTitle}>Unlimited Mama Coaching</Text>
                  <Text style={styles.perkDesc}>Ask for swaps, check goal fit, and steer meals anytime.</Text>
                </View>
              </View>

              <View style={styles.perkDivider} />

              <View style={styles.perkRow}>
                <View style={styles.perkIconWrap}>
                  <Ionicons name="calendar" size={20} color={colors.primary} />
                </View>
                <View style={styles.perkTextWrap}>
                  <Text style={styles.perkTitle}>Full 90-Day Food Calendar</Text>
                  <Text style={styles.perkDesc}>Look back over every month and protect your streak.</Text>
                </View>
              </View>
            </View>
          )}

          {/* Plan Selector */}
          <Text style={styles.sectionHeader}>CHOOSE YOUR PASS</Text>

          {/* Monthly Option */}
          <TouchableOpacity
            style={[
              styles.planOption,
              selectedPlan === 'monthly' && styles.planOptionActive,
            ]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setSelectedPlan('monthly');
            }}
            activeOpacity={0.88}
          >
            <View style={styles.planRadio}>
              <View
                style={[
                  styles.planRadioInner,
                  selectedPlan === 'monthly' && styles.planRadioInnerActive,
                ]}
              />
            </View>
            <View style={styles.planInfo}>
              <View style={styles.planTitleRow}>
                <Text style={styles.planTitle}>Monthly Pass</Text>
                <View style={styles.pillTag}>
                  <Text style={styles.pillTagText}>POPULAR</Text>
                </View>
              </View>
              <Text style={styles.planSub}>Flexible, cancel anytime</Text>
            </View>
            <View style={styles.planPriceCol}>
              {loadingOfferings ? (
                <ShimmerBlock width={62} height={16} borderRadius={6} />
              ) : (
                <Text style={styles.planPriceMain}>{monthlyPrice}</Text>
              )}
            </View>
          </TouchableOpacity>

          {/* Yearly Option */}
          <TouchableOpacity
            style={[
              styles.planOption,
              selectedPlan === 'yearly' && styles.planOptionActive,
            ]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setSelectedPlan('yearly');
            }}
            activeOpacity={0.88}
          >
            <View style={styles.planRadio}>
              <View
                style={[
                  styles.planRadioInner,
                  selectedPlan === 'yearly' && styles.planRadioInnerActive,
                ]}
              />
            </View>
            <View style={styles.planInfo}>
              <View style={styles.planTitleRow}>
                <Text style={styles.planTitle}>Yearly Pass</Text>
                <View style={[styles.pillTag, styles.pillTagHighlight]}>
                  <Text style={[styles.pillTagText, styles.pillTagTextHighlight]}>
                    SAVE 17%
                  </Text>
                </View>
              </View>
              <Text style={styles.planSub}>{yearly.perMonth} billed annually</Text>
            </View>
            <View style={styles.planPriceCol}>
              {loadingOfferings ? (
                <ShimmerBlock width={68} height={16} borderRadius={6} />
              ) : (
                <Text style={styles.planPriceMain}>{yearly.total}</Text>
              )}
            </View>
          </TouchableOpacity>

          {/* Store-Compliant Renewal & Legal Footer */}
          <Text style={styles.legalNote}>
            Auto-renews unless canceled at least 24 hours before renewal in Google Play or App Store subscriptions.
          </Text>
          <View style={styles.legalLinksRow}>
            <TouchableOpacity
              onPress={handleOpenTerms}
              hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
            >
              <Text style={styles.legalLinkText}>Terms of Service</Text>
            </TouchableOpacity>
            <Text style={styles.legalDot}>·</Text>
            <TouchableOpacity
              onPress={handleOpenPrivacy}
              hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
            >
              <Text style={styles.legalLinkText}>Privacy Policy</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Floating Glass Top Bar pinned above the Editorial Hero */}
      <View
        style={[styles.topBar, { paddingTop: topInset + 8 }]}
        pointerEvents="box-none"
      >
        {isOnboarding ? (
          <TouchableOpacity
            style={styles.glassPillBtn}
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Continue with Free"
          >
            <Text style={styles.glassPillText}>Not now</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.glassCloseBtn}
            onPress={onClose}
            hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
            accessibilityRole="button"
            accessibilityLabel="Close paywall"
          >
            <Ionicons name="close" size={21} color="#FFFFFF" />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.glassPillBtn}
          onPress={handleRestore}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel="Restore purchases"
        >
          <Text style={styles.glassPillText}>Restore</Text>
        </TouchableOpacity>
      </View>

      {/* Floating Bottom CTA Button (+ clear soft-paywall Free option on onboarding) */}
      <View style={[styles.bottomBar, { paddingBottom: bottomInset + 12 }]}>
        <TouchableOpacity
          style={[styles.ctaButton, (loading || loadingOfferings) && styles.ctaButtonDisabled]}
          onPress={handlePurchase}
          activeOpacity={0.88}
          disabled={loading || loadingOfferings}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaButtonText}>
              {hasFreeTrial
                ? 'Start Free Trial'
                : selectedPlan === 'monthly'
                  ? `Unlock Mama Pro (${monthlyPrice})`
                  : `Unlock Yearly (${yearly.total})`}
            </Text>
          )}
        </TouchableOpacity>

        {isOnboarding ? (
          <TouchableOpacity
            style={styles.continueFreeBtn}
            onPress={onClose}
            activeOpacity={0.7}
            disabled={loading}
          >
            <Text style={styles.continueFreeText}>Continue with free plan</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

export const MamaPaywallModal: React.FC<MamaPaywallProps & { visible: boolean }> = ({
  visible,
  onClose,
  onSubscribed,
  context,
  reasonLabel,
  countryName,
  budgetLabel,
}) => {
  if (!visible) return null;
  return (
    <Modal
      visible={visible}
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <MamaPaywallContent
        onClose={onClose}
        onSubscribed={onSubscribed}
        context={context}
        reasonLabel={reasonLabel}
        countryName={countryName}
        budgetLabel={budgetLabel}
      />
      <MamaAlertHost inline />
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 10,
    zIndex: 20,
  },
  glassCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(20, 24, 18, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassPillBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(20, 24, 18, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  glassPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 0,
  },
  heroBanner: {
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#242A1E',
  },
  heroBannerImage: {
    width: '100%',
    height: '100%',
  },
  bodyPadding: {
    paddingHorizontal: 22,
  },
  heroSection: {
    alignItems: 'center',
    marginTop: -56,
    marginBottom: 18,
  },
  avatarStage: {
    position: 'relative',
    width: 106,
    height: 106,
    borderRadius: 53,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    shadowColor: '#242820',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
  proBadge: {
    position: 'absolute',
    bottom: 2,
    right: -2,
    backgroundColor: colors.primary,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  proBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.9,
  },
  heroTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: typography.fontFamily.serif,
    fontWeight: '600',
    color: colors.text.primary,
    letterSpacing: -0.4,
    marginBottom: 6,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.text.secondary,
    textAlign: 'center',
    maxWidth: 296,
  },
  perksCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(218, 216, 204, 0.7)',
    marginBottom: 22,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 13,
    paddingVertical: 10,
  },
  perkIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(102, 112, 74, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkTextWrap: {
    flex: 1,
    gap: 2,
  },
  perkTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary,
  },
  perkDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.text.secondary,
  },
  perkDivider: {
    height: 1,
    backgroundColor: 'rgba(218, 216, 204, 0.45)',
    marginHorizontal: 4,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: colors.text.secondary,
    marginBottom: 10,
    marginLeft: 4,
  },
  planOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(218, 216, 204, 0.8)',
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  planOptionActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(102, 112, 74, 0.08)',
  },
  planRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'transparent',
  },
  planRadioInnerActive: {
    backgroundColor: colors.primary,
  },
  planInfo: {
    flex: 1,
    gap: 2,
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  planTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.text.primary,
  },
  planSub: {
    fontSize: 11,
    color: colors.text.secondary,
  },
  pillTag: {
    backgroundColor: 'rgba(36, 40, 32, 0.08)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pillTagHighlight: {
    backgroundColor: colors.primary,
  },
  pillTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: colors.text.primary,
    letterSpacing: 0.5,
  },
  pillTagTextHighlight: {
    color: '#FFFFFF',
  },
  planPriceCol: {
    alignItems: 'flex-end',
  },
  planPriceMain: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.text.primary,
  },
  legalNote: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.text.secondary,
    textAlign: 'center',
    marginTop: 10,
    marginHorizontal: 12,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 4,
  },
  legalLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  legalDot: {
    fontSize: 12,
    color: colors.text.muted,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: 'rgba(218, 216, 204, 0.6)',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  ctaButton: {
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  ctaButtonDisabled: {
    opacity: 0.6,
  },
  ctaButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  skipPillBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(36, 40, 32, 0.08)',
  },
  skipPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.secondary,
  },
  welcomeEyebrow: {
    backgroundColor: 'rgba(102, 112, 74, 0.12)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 10,
  },
  welcomeEyebrowText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.0,
    color: colors.primary,
  },
  compareCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.08)',
    marginBottom: 20,
  },
  compareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 9,
  },
  compareColFeature: {
    flex: 1.35,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.text.secondary,
  },
  compareColFree: {
    flex: 0.8,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.text.muted,
    textAlign: 'center',
  },
  compareColPro: {
    flex: 0.9,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    color: colors.primary,
    textAlign: 'center',
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },
  compareLabel: {
    flex: 1.35,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary,
  },
  compareValFree: {
    flex: 0.8,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.muted,
    textAlign: 'center',
  },
  compareValPro: {
    flex: 0.9,
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.primary,
    textAlign: 'center',
  },
  continueFreeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 11,
    paddingBottom: 2,
  },
  continueFreeText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.text.secondary,
  },
});
