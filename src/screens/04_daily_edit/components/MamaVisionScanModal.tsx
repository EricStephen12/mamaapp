import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Easing,
  TextInput,
  Keyboard,
  Platform,
} from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { MamaCharacter } from '../../../components/common/MamaCharacter';
import { BodyGoal, BODY_GOAL_CONFIG } from '../../../services/preferencesStore';
import {
  livingMamaService,
  VisionScanResult,
  VisionScanTarget,
} from '../../../services/livingMamaService';
import { useModalBottomInset } from '../../../hooks/useBottomNavInset';

// Safely load Expo Camera / ImagePicker / ImageManipulator so Expo Go & new builds get
// live native CameraView, while older pre-rebuild OTA binaries never crash!
const hasNativeCamera =
  Platform.OS === 'web' || Boolean(requireOptionalNativeModule('ExpoCamera'));
const hasNativeImagePicker =
  Platform.OS === 'web' || Boolean(requireOptionalNativeModule('ExponentImagePicker'));
const hasNativeManipulator =
  Platform.OS === 'web' || Boolean(requireOptionalNativeModule('ExpoImageManipulator'));

let ExpoCameraPkg: typeof import('expo-camera') | null = null;
let ExpoImagePickerPkg: typeof import('expo-image-picker') | null = null;
let ExpoManipulatorPkg: typeof import('expo-image-manipulator') | null = null;

if (hasNativeCamera) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ExpoCameraPkg = require('expo-camera');
  } catch {
    ExpoCameraPkg = null;
  }
}
if (hasNativeImagePicker) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ExpoImagePickerPkg = require('expo-image-picker');
  } catch {
    ExpoImagePickerPkg = null;
  }
}
if (hasNativeManipulator) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ExpoManipulatorPkg = require('expo-image-manipulator');
  } catch {
    ExpoManipulatorPkg = null;
  }
}

async function compressPhotoToBase64(
  uri: string,
  fallbackBase64?: string | null
): Promise<string | null> {
  if (ExpoManipulatorPkg?.ImageManipulator?.manipulate) {
    try {
      const ctx = ExpoManipulatorPkg.ImageManipulator.manipulate(uri);
      ctx.resize({ width: 640 });
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({
        format: ExpoManipulatorPkg.SaveFormat.JPEG,
        compress: 0.58,
        base64: true,
      });
      if (saved?.base64) {
        return saved.base64;
      }
    } catch {
      // Fall back to captured base64 below
    }
  }
  return fallbackBase64 || null;
}

interface MamaVisionScanModalProps {
  visible: boolean;
  bodyGoal: BodyGoal;
  onClose: () => void;
  onLoggedPlate: (result: VisionScanResult, steerNextMeal: boolean) => void;
  onApplyScannedIngredients: (ingredients: string[]) => void;
}

export const MamaVisionScanModal: React.FC<MamaVisionScanModalProps> = ({
  visible,
  bodyGoal,
  onClose,
  onLoggedPlate,
  onApplyScannedIngredients,
}) => {
  const bottomInset = useModalBottomInset(18);
  const goalCfg = BODY_GOAL_CONFIG[bodyGoal] || BODY_GOAL_CONFIG.balanced;

  const [scanTarget, setScanTarget] = useState<VisionScanTarget>('plate');
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);

  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<VisionScanResult | null>(null);
  const [manualText, setManualText] = useState<string>('');
  const [showManualEntry, setShowManualEntry] = useState<boolean>(false);

  const cameraRef = useRef<any>(null);
  const laserAnim = useRef(new Animated.Value(0)).current;

  // Request camera permission cleanly when modal opens
  useEffect(() => {
    if (!visible) return;
    let mounted = true;
    const checkPerms = async () => {
      if (!ExpoCameraPkg?.Camera) {
        if (mounted) setPermissionGranted(false);
        return;
      }
      try {
        const current = await ExpoCameraPkg.Camera.getCameraPermissionsAsync();
        if (current.granted) {
          if (mounted) setPermissionGranted(true);
          return;
        }
        const asked = await ExpoCameraPkg.Camera.requestCameraPermissionsAsync();
        if (mounted) setPermissionGranted(Boolean(asked.granted));
      } catch {
        if (mounted) setPermissionGranted(false);
      }
    };
    checkPerms();
    return () => {
      mounted = false;
    };
  }, [visible]);

  // Animated laser scan beam while Vision AI dissects the food photo
  useEffect(() => {
    if (!isAnalyzing) {
      laserAnim.stopAnimation();
      laserAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1250,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1250,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isAnalyzing, laserAnim]);

  const resetScanner = () => {
    setCapturedUri(null);
    setScanResult(null);
    setIsAnalyzing(false);
    setManualText('');
    setShowManualEntry(false);
    setTorchOn(false);
  };

  const handleCloseModal = () => {
    resetScanner();
    onClose();
  };

  const runVisionAnalysis = async (
    uri: string | null,
    rawBase64?: string | null,
    textHint?: string
  ) => {
    if (uri) setCapturedUri(uri);
    setIsAnalyzing(true);
    setScanResult(null);
    try {
      const compactBase64 = uri
        ? await compressPhotoToBase64(uri, rawBase64)
        : rawBase64 || null;
      const res = await livingMamaService.analyzeFoodPhoto({
        imageBase64: compactBase64,
        textHint,
        scanTarget,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setScanResult(res);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSnapShutter = async () => {
    if (isAnalyzing) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    if (cameraRef.current && cameraReady) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.35,
          base64: true,
        });
        if (photo?.uri) {
          await runVisionAnalysis(photo.uri, photo.base64);
          return;
        }
      } catch {
        // Fall through to system camera launcher if preview capture failed
      }
    }

    if (ExpoImagePickerPkg?.launchCameraAsync) {
      try {
        const perm = await ExpoImagePickerPkg.requestCameraPermissionsAsync();
        if (perm.granted) {
          const picked = await ExpoImagePickerPkg.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.35,
            base64: true,
          });
          if (!picked.canceled && picked.assets?.[0]) {
            const asset = picked.assets[0];
            await runVisionAnalysis(asset.uri, asset.base64);
            return;
          }
        }
      } catch {}
    }

    setShowManualEntry(true);
  };

  const handlePickFromGallery = async () => {
    if (isAnalyzing || !ExpoImagePickerPkg?.launchImageLibraryAsync) {
      setShowManualEntry(true);
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    try {
      const picked = await ExpoImagePickerPkg.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.35,
        base64: true,
      });
      if (!picked.canceled && picked.assets?.[0]) {
        const asset = picked.assets[0];
        await runVisionAnalysis(asset.uri, asset.base64);
      }
    } catch {
      setShowManualEntry(true);
    }
  };

  const handleManualAnalyze = async () => {
    const trimmed = manualText.trim();
    if (!trimmed || isAnalyzing) return;
    Keyboard.dismiss();
    await runVisionAnalysis(null, null, trimmed);
  };

  if (!visible) return null;

  const LiveCameraComponent =
    ExpoCameraPkg?.CameraView && permissionGranted ? ExpoCameraPkg.CameraView : null;

  const laserTranslateY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 268],
  });

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleCloseModal}
    >
      <View style={styles.root}>
        {/* 1. LIVE CAMERA PREVIEW OR FROZEN CAPTURED PHOTO */}
        {capturedUri ? (
          <Image
            source={{ uri: capturedUri }}
            style={styles.fullFill}
            resizeMode="cover"
          />
        ) : LiveCameraComponent ? (
          <LiveCameraComponent
            ref={cameraRef}
            style={styles.fullFill}
            facing="back"
            enableTorch={torchOn}
            onCameraReady={() => setCameraReady(true)}
          />
        ) : (
          <View style={styles.fallbackCameraBackdrop}>
            <MamaCharacter pose="thinking" size={88} isSpeaking={false} />
            <Text style={styles.fallbackTitle}>
              {permissionGranted === false && ExpoCameraPkg
                ? 'Camera access is turned off'
                : 'Point or pick a food photo'}
            </Text>
            <Text style={styles.fallbackSub}>
              {permissionGranted === false && ExpoCameraPkg
                ? 'Enable camera permission or pick a photo of your plate from your gallery.'
                : 'Pick a photo from your gallery or type what is on your plate below.'}
            </Text>
            {permissionGranted === false && ExpoCameraPkg?.Camera ? (
              <TouchableOpacity
                style={styles.permGrantBtn}
                onPress={async () => {
                  const res = await ExpoCameraPkg!.Camera.requestCameraPermissionsAsync();
                  setPermissionGranted(Boolean(res.granted));
                }}
              >
                <Text style={styles.permGrantBtnText}>Allow Camera</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {/* Top Bar: Back (when viewing result) or Close + Active Goal Pill + Torch */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            style={styles.circleBtn}
            onPress={() => {
              if (scanResult) {
                resetScanner();
              } else {
                handleCloseModal();
              }
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel={scanResult ? 'Back to camera' : 'Close scanner'}
          >
            <Ionicons
              name={scanResult ? 'arrow-back' : 'close'}
              size={21}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          <View style={styles.scanHeaderPill}>
            <Ionicons name="scan-outline" size={14} color="#D9E5C3" />
            <Text style={styles.scanHeaderText}>
              Mama Vision · {goalCfg.shortLabel}
            </Text>
          </View>

          {LiveCameraComponent && !capturedUri ? (
            <TouchableOpacity
              style={[styles.circleBtn, torchOn && styles.circleBtnActive]}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setTorchOn((t) => !t);
              }}
            >
              <Ionicons
                name={torchOn ? 'flash' : 'flash-outline'}
                size={19}
                color={torchOn ? '#141712' : '#FFFFFF'}
              />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {/* 2. CENTER VIEWFINDER RETICLE + ANIMATED LASER BEAM */}
        {!scanResult ? (
          <View style={styles.reticleStage} pointerEvents="none">
            <View style={styles.reticleBox}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />

              {isAnalyzing ? (
                <Animated.View
                  style={[
                    styles.laserLine,
                    { transform: [{ translateY: laserTranslateY }] },
                  ]}
                />
              ) : null}
            </View>

            <Text style={styles.reticleHint}>
              {isAnalyzing
                ? scanTarget === 'plate'
                  ? `Reading your plate for ${goalCfg.shortLabel}...`
                  : 'Spotting ingredients in your kitchen...'
                : scanTarget === 'plate'
                ? 'Frame your plate, takeout, or drink'
                : 'Frame your open fridge or counter ingredients'}
            </Text>
          </View>
        ) : null}

        {/* 3. BOTTOM CONTROLS OR VISION SCAN RESULT CARD */}
        {scanResult ? (
          <View style={[styles.resultSheet, { paddingBottom: bottomInset }]}>
            {/* Top Score Header */}
            <View style={styles.resultTopRow}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.resultEyebrow}>
                  {scanResult.scanTarget === 'ingredients'
                    ? 'INGREDIENTS DETECTED'
                    : `${goalCfg.shortLabel.toUpperCase()} CHECK`}
                </Text>
                <Text style={styles.resultDishTitle} numberOfLines={2}>
                  {scanResult.dishName}
                </Text>
              </View>

              {scanResult.scanTarget === 'plate' && scanResult.isFood ? (
                <View style={styles.scoreRingBox}>
                  <Text style={styles.scoreNumText}>{scanResult.goalFitScore}%</Text>
                  <Text style={styles.scoreSubText}>Goal Fit</Text>
                </View>
              ) : null}
            </View>

            {/* Visual Goal Fit Bar + Concrete Signal Chips */}
            {scanResult.scanTarget === 'plate' && scanResult.isFood ? (
              <>
                <View style={styles.meterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${scanResult.goalFitScore}%`,
                        backgroundColor:
                          scanResult.goalFitScore >= 70
                            ? colors.primary
                            : scanResult.goalFitScore >= 45
                            ? '#C8923B'
                            : '#B91C1C',
                      },
                    ]}
                  />
                </View>

                <View style={styles.signalsRow}>
                  <View style={styles.signalPill}>
                    <Ionicons name="barbell-outline" size={13} color={colors.primary} />
                    <Text style={styles.signalPillText}>
                      {scanResult.proteinEstimate}
                    </Text>
                  </View>
                  <View style={styles.signalPill}>
                    <Ionicons name="pulse-outline" size={13} color={colors.primary} />
                    <Text style={styles.signalPillText}>{scanResult.impactTag}</Text>
                  </View>
                </View>
              </>
            ) : null}

            {/* Detected Items Chips */}
            {scanResult.detectedItems.length > 0 ? (
              <View style={styles.detectedChipsWrap}>
                {scanResult.detectedItems.map((item) => (
                  <View key={item} style={styles.detectedChip}>
                    <Text style={styles.detectedChipText}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Mama's Live Verdict */}
            <View style={styles.mamaVerdictBox}>
              <MamaCharacter
                pose={scanResult.mood}
                size={46}
                isSpeaking={false}
                hideArms
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.mamaVerdictText}>{scanResult.mamaVerdict}</Text>
                {scanResult.isFood && scanResult.quickFixTip ? (
                  <Text style={styles.quickFixText}>
                    Tip: {scanResult.quickFixTip}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Result Actions */}
            <View style={styles.resultActionsCol}>
              {!scanResult.isFood ? (
                <TouchableOpacity
                  style={styles.primaryResultBtn}
                  onPress={resetScanner}
                >
                  <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryResultBtnText}>Scan Again</Text>
                </TouchableOpacity>
              ) : scanResult.scanTarget === 'ingredients' ? (
                <View style={styles.resultBtnsRow}>
                  <TouchableOpacity
                    style={styles.retakeSmallBtn}
                    onPress={resetScanner}
                  >
                    <Ionicons name="refresh" size={18} color={colors.text.primary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.primaryResultBtn}
                    onPress={() => {
                      const items =
                        scanResult.detectedItems.length > 0
                          ? scanResult.detectedItems
                          : [scanResult.dishName];
                      handleCloseModal();
                      onApplyScannedIngredients(items);
                    }}
                  >
                    <Ionicons name="play-circle" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryResultBtnText}>
                      Show Meals With These
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <View style={styles.resultBtnsRow}>
                    <TouchableOpacity
                      style={styles.retakeSmallBtn}
                      onPress={resetScanner}
                    >
                      <Ionicons name="refresh" size={18} color={colors.text.primary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.primaryResultBtn}
                      onPress={() => {
                        const res = scanResult;
                        handleCloseModal();
                        onLoggedPlate(res, false);
                      }}
                    >
                      <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryResultBtnText}>
                        Log Plate (+{scanResult.goalDelta}% Today)
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.balanceNextBtn}
                    onPress={() => {
                      const res = scanResult;
                      handleCloseModal();
                      onLoggedPlate(res, true);
                    }}
                  >
                    <Text style={styles.balanceNextBtnText}>
                      Log &amp; Show What to Eat Next Tonight →
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        ) : (
          /* SHUTTER & MODE DOCK */
          <View style={[styles.bottomShutterDock, { paddingBottom: bottomInset }]}>
            {showManualEntry || !LiveCameraComponent ? (
              <View style={styles.manualRow}>
                <TextInput
                  value={manualText}
                  onChangeText={setManualText}
                  placeholder={
                    scanTarget === 'plate'
                      ? 'Or type plate (e.g. shawarma & soda)...'
                      : 'Or type ingredients (e.g. eggs, plantain)...'
                  }
                  placeholderTextColor="rgba(248,245,239,0.5)"
                  returnKeyType="send"
                  onSubmitEditing={handleManualAnalyze}
                  style={styles.manualInput}
                />
                <TouchableOpacity
                  style={styles.manualGoBtn}
                  onPress={handleManualAnalyze}
                  disabled={!manualText.trim() || isAnalyzing}
                >
                  <Ionicons name="arrow-forward" size={18} color="#141712" />
                </TouchableOpacity>
              </View>
            ) : null}

            {/* 2-Way Scan Mode Switch: Plate vs Fridge/Ingredients */}
            <View style={styles.targetSwitchPill}>
              <TouchableOpacity
                style={[
                  styles.targetTab,
                  scanTarget === 'plate' && styles.targetTabActive,
                ]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setScanTarget('plate');
                }}
              >
                <Text
                  style={[
                    styles.targetTabText,
                    scanTarget === 'plate' && styles.targetTabTextActive,
                  ]}
                >
                  Scan Plate
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.targetTab,
                  scanTarget === 'ingredients' && styles.targetTabActive,
                ]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setScanTarget('ingredients');
                }}
              >
                <Text
                  style={[
                    styles.targetTabText,
                    scanTarget === 'ingredients' && styles.targetTabTextActive,
                  ]}
                >
                  Scan Fridge / Pot
                </Text>
              </TouchableOpacity>
            </View>

            {/* Gallery + Big Shutter Ring + Type Fallback */}
            <View style={styles.shutterRow}>
              <TouchableOpacity
                style={styles.sideDockCircle}
                onPress={handlePickFromGallery}
                disabled={isAnalyzing}
              >
                <Ionicons name="images-outline" size={22} color="#FFFFFF" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.shutterOuterRing, isAnalyzing && { opacity: 0.5 }]}
                onPress={handleSnapShutter}
                disabled={isAnalyzing}
                activeOpacity={0.85}
              >
                <View style={styles.shutterInnerCore} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sideDockCircle}
                onPress={() => setShowManualEntry((v) => !v)}
                disabled={isAnalyzing}
              >
                <Ionicons name="keypad-outline" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0E110D',
    justifyContent: 'space-between',
  },
  fullFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  fallbackCameraBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#151913',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  fallbackTitle: {
    fontFamily: typography.fontFamily.serif,
    fontSize: 22,
    fontWeight: '700',
    color: '#F8F5EF',
    textAlign: 'center',
  },
  fallbackSub: {
    fontSize: 13,
    color: 'rgba(248, 245, 239, 0.7)',
    textAlign: 'center',
    lineHeight: 19,
  },
  permGrantBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  permGrantBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topHeader: {
    marginTop: Platform.OS === 'ios' ? 54 : 42,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 20, 15, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnActive: {
    backgroundColor: '#F8F5EF',
  },
  scanHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 20, 15, 0.68)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  scanHeaderText: {
    color: '#F8F5EF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  reticleStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  reticleBox: {
    width: 276,
    height: 276,
    position: 'relative',
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderColor: '#FFFCF7',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 18,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 18,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 18,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 18,
  },
  laserLine: {
    width: '100%',
    height: 3,
    backgroundColor: '#C8E29B',
    shadowColor: '#C8E29B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 10,
  },
  reticleHint: {
    color: '#FFFCF7',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(14, 17, 13, 0.62)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    overflow: 'hidden',
  },
  bottomShutterDock: {
    paddingHorizontal: 20,
    gap: 16,
    alignItems: 'center',
    zIndex: 20,
  },
  manualRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(16, 20, 15, 0.84)',
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: 13.5,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  manualGoBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F8F5EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetSwitchPill: {
    flexDirection: 'row',
    backgroundColor: 'rgba(16, 20, 15, 0.76)',
    borderRadius: 22,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  targetTab: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
  },
  targetTabActive: {
    backgroundColor: '#F8F5EF',
  },
  targetTabText: {
    color: 'rgba(248, 245, 239, 0.8)',
    fontSize: 12.5,
    fontWeight: '700',
  },
  targetTabTextActive: {
    color: '#141712',
  },
  shutterRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideDockCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(16, 20, 15, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterOuterRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  shutterInnerCore: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFCF7',
  },
  resultSheet: {
    backgroundColor: '#F8F5EF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 13,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 22,
  },
  resultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  resultEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.6,
  },
  resultDishTitle: {
    fontFamily: typography.fontFamily.serif,
    fontSize: 22,
    fontWeight: '700',
    color: colors.text.primary,
    lineHeight: 27,
  },
  scoreRingBox: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumText: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.primary,
  },
  scoreSubText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: colors.text.secondary,
  },
  meterTrack: {
    width: '100%',
    height: 7,
    borderRadius: 3.5,
    backgroundColor: 'rgba(36, 40, 32, 0.1)',
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 3.5,
  },
  signalsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  signalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(88, 103, 58, 0.2)',
  },
  signalPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.primary,
  },
  detectedChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  detectedChip: {
    backgroundColor: 'rgba(88, 103, 58, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  detectedChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.primary,
  },
  mamaVerdictBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.08)',
  },
  mamaVerdictText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.text.primary,
    lineHeight: 19,
  },
  quickFixText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  resultActionsCol: {
    marginTop: 2,
  },
  resultBtnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  retakeSmallBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(36, 40, 32, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryResultBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryResultBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  balanceNextBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  balanceNextBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
});
