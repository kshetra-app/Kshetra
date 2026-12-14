import { DiscoveryGuideHint } from './DiscoveryGuideButton';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Pressable, TextInput, Modal } from './ControlTour';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useContributorVerificationStore } from '../stores/contributorVerification';
import { useAuthStore } from '../stores/auth';
import { submitKYC } from '../lib/contentAccountability';
import { useDraftDismissal } from '../lib/draftNavigation';
import {
  isValidIndianPhone,
  getKYCCompleteness,
} from '../lib/contentAccountabilityTypes';

export default function KYCVerificationSheet() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const visible = useContributorVerificationStore((s) => s.showKYCSheet);
  const kycLoading = useContributorVerificationStore((s) => s.kycLoading);
  const setShowKYCSheet = useContributorVerificationStore((s) => s.setShowKYCSheet);
  const kycRecord = useContributorVerificationStore((s) => s.kycRecord);
  const user = useAuthStore((s) => s.user);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [selfieMimeType, setSelfieMimeType] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [step, setStep] = useState<'info' | 'selfie' | 'terms'>('info');
  const submitted = kycRecord?.status === 'pending';

  const completeness = getKYCCompleteness({
    fullLegalName: fullName,
    phoneNumber: phone,
    selfieUri,
    termsAccepted,
  });

  const takeSelfie = useCallback(async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('kycSheet.cameraRequired'), t('kycSheet.cameraPermissionRequired'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      cameraType: ImagePicker.CameraType.front,
      quality: 0.8,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets.length > 0) {
      setSelfieUri(result.assets[0].uri);
      setSelfieMimeType(result.assets[0].mimeType ?? null);
    }
  }, [t]);

  const handleSubmit = async () => {
    if (completeness.percent < 100) {
      Alert.alert(t('kycSheet.incomplete'), t('kycSheet.completeAllFields'));
      return;
    }

    // Require verified email for KYC submission
    if (!user?.id) {
      Alert.alert(t('kycSheet.signInRequired'), t('kycSheet.signInToSubmit'));
      return;
    }
    if (!user.email_confirmed_at) {
      Alert.alert(
        t('kycSheet.emailVerificationRequired'),
        t('kycSheet.verifyEmailBeforeSubmit'),
      );
      return;
    }

    await submitKYC(user.id, {
      fullLegalName: fullName,
      phoneNumber: phone,
      selfieUri,
      selfieMimeType,
      termsAccepted,
    });
  };

  const onClose = useDraftDismissal(
    !submitted && Boolean(fullName.trim() || phone.trim() || selfieUri || termsAccepted),
    kycLoading,
    () => setShowKYCSheet(false),
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            hitSlop={10}
            disabled={kycLoading}
          >
            <Ionicons name="close" size={24} color={kycLoading ? '#374151' : '#9CA3AF'} />
          </Pressable>
          <Text style={styles.headerTitle}>{t('kycSheet.title')}</Text>
          <View style={{ width: 24 }} />
        </View>

        {submitted ? (
          <ScrollView contentContainerStyle={[styles.doneContainer, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            <Ionicons name="shield-checkmark" size={64} color="#10B981" />
            <Text accessibilityRole="header" style={styles.doneTitle}>{t('kycSheet.submitted')}</Text>
            <Text style={styles.doneSubtitle}>
              {t('kycSheet.pendingReviewMsg')}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={[styles.submitButton, styles.doneButton]}
              onPress={onClose}
              disabled={kycLoading}
            >
              <Text style={[styles.submitButtonText, styles.doneButtonText]}>{t('common.done')}</Text>
            </Pressable>
          </ScrollView>
        ) : (
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            <DiscoveryGuideHint sourceScreen="profile" topic={step === 'info' ? 'identity_details' : step} />
            {/* Why we need this */}
            <View style={styles.infoBox}>
              <Ionicons name="shield-checkmark" size={20} color="#4F8EF7" />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoTitle}>
                  {kycRecord?.status === 'rejected'
                    ? t('kycSheet.resubmitTitle')
                    : t('kycSheet.whyNeeded')}
                </Text>
                {kycRecord?.status === 'rejected' && kycRecord.rejectionReason ? (
                  <Text style={[styles.infoText, { color: '#FCA5A5', marginBottom: 4 }]}>
                    {kycRecord.rejectionReason}
                  </Text>
                ) : null}
                <Text style={styles.infoText}>
                  {kycRecord?.status === 'rejected'
                    ? t('kycSheet.resubmitNotice')
                    : t('kycSheet.reviewNotice')}
                </Text>
              </View>
            </View>

            {/* Progress bar */}
            <View style={styles.progressRow}>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${completeness.percent}%` }]} />
              </View>
              <Text style={styles.progressText}>{completeness.percent}%</Text>
            </View>

            {/* Step 1: Personal Info */}
            {(step === 'info' || step === 'selfie' || step === 'terms') && (
              <>
                <Text style={styles.sectionTitle}>{t('kycSheet.personalInfo')}</Text>

                <Text style={styles.fieldLabel}>{t('kycSheet.fullName')}</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder={t('kycSheet.fullNamePlaceholder')}
                  placeholderTextColor="#4B5563"
                  value={fullName}
                  onChangeText={setFullName}
                  maxLength={100}
                  autoCapitalize="words"
                  editable={step === 'info'}
                />

                <Text style={styles.fieldLabel}>{t('kycSheet.phone')}</Text>
                <View style={styles.phoneRow}>
                  <View style={styles.countryCode}>
                    <Text style={styles.countryCodeText}>+91</Text>
                  </View>
                  <TextInput
                    style={[styles.textInput, { flex: 1 }]}
                    placeholder={t('kycSheet.phonePlaceholder')}
                    placeholderTextColor="#4B5563"
                    value={phone}
                    onChangeText={setPhone}
                    maxLength={10}
                    keyboardType="phone-pad"
                    editable={step === 'info'}
                  />
                </View>
                {phone.length > 0 && !isValidIndianPhone(phone) && (
                  <Text style={styles.errorText}>{t('kycSheet.phoneError')}</Text>
                )}

                {step === 'info' && (
                  <Pressable
                    style={[
                      styles.nextButton,
                      (!fullName.trim() || !isValidIndianPhone(phone)) && styles.buttonDisabled,
                    ]}
                    onPress={() => setStep('selfie')}
                    disabled={!fullName.trim() || !isValidIndianPhone(phone)}
                  >
                    <Text style={styles.nextButtonText}>{t('kycSheet.nextSelfie')}</Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </Pressable>
                )}
              </>
            )}

            {/* Step 2: Selfie */}
            {(step === 'selfie' || step === 'terms') && (
              <>
                <Text style={styles.sectionTitle}>{t('kycSheet.selfieSection')}</Text>
                <Text style={styles.fieldHint}>
                  {t('kycSheet.selfieReviewNotice')}
                </Text>

                {selfieUri ? (
                  <View style={styles.selfiePreview}>
                    <Image source={{ uri: selfieUri }} style={styles.selfieImage} contentFit="cover" />
                    <Pressable
                      style={styles.retakeButton}
                      onPress={takeSelfie}
                    >
                      <Ionicons name="camera-reverse" size={16} color="#FFFFFF" />
                      <Text style={styles.retakeText}>{t('kycSheet.retake')}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable style={styles.selfieButton} onPress={takeSelfie}>
                    <Ionicons name="camera" size={32} color="#4F8EF7" />
                    <Text style={styles.selfieButtonText}>{t('kycSheet.takeSelfie')}</Text>
                    <Text style={styles.selfieButtonHint}>{t('kycSheet.selfieHint')}</Text>
                  </Pressable>
                )}

                {step === 'selfie' && (
                  <View style={styles.buttonRow}>
                    <Pressable style={styles.backButton} onPress={() => setStep('info')}>
                      <Ionicons name="arrow-back" size={16} color="#9CA3AF" />
                      <Text style={styles.backButtonText}>{t('kycSheet.backButton')}</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.nextButton, !selfieUri && styles.buttonDisabled]}
                      onPress={() => setStep('terms')}
                      disabled={!selfieUri}
                    >
                      <Text style={styles.nextButtonText}>{t('kycSheet.nextTerms')}</Text>
                      <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                    </Pressable>
                  </View>
                )}
              </>
            )}

            {/* Step 3: Terms & Submit */}
            {step === 'terms' && (
              <>
                <Text style={styles.sectionTitle}>{t('kycSheet.agreement')}</Text>

                <View style={styles.termsBox}>
                  <Text style={styles.termsText}>
                    {translateScreenLabel("screenLabels.KYCVerificationSheet.byProceedingIAcknowledgeAndAgreeThat")}
                  </Text>
                  <Text style={styles.termsBullet}>{translateScreenLabel("screenLabels.KYCVerificationSheet.value1MyIdentityNamePhonePhotoWillBe", { value1: '\u2022' })}</Text>
                  <Text style={styles.termsBullet}>{translateScreenLabel("screenLabels.KYCVerificationSheet.value1MyDeviceInformationIpAddressAndLocation", { value1: '\u2022' })}</Text>
                  <Text style={styles.termsBullet}>{translateScreenLabel("screenLabels.KYCVerificationSheet.value1ThisDataMayBeSharedWithLaw", { value1: '\u2022' })}</Text>
                  <Text style={styles.termsBullet}>{translateScreenLabel("screenLabels.KYCVerificationSheet.value1IAmSolelyResponsibleForAllContent", { value1: '\u2022' })}</Text>
                  <Text style={styles.termsBullet}>{translateScreenLabel("screenLabels.KYCVerificationSheet.value1FalseOrMisleadingVerificationDetailsMayResult", { value1: '\u2022' })}</Text>
                </View>

                <Pressable
                  style={styles.checkboxRow}
                  onPress={() => setTermsAccepted(!termsAccepted)}
                >
                  <Ionicons
                    name={termsAccepted ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={termsAccepted ? '#10B981' : '#6B7280'}
                  />
                  <Text style={styles.checkboxText}>
                    {translateScreenLabel("screenLabels.KYCVerificationSheet.iHaveReadAndAgreeToTheAbove")}
                  </Text>
                </Pressable>

                <View style={styles.captureNotice}>
                  <Ionicons name="finger-print" size={16} color="#F59E0B" />
                  <Text style={styles.captureNoticeText}>
                    {translateScreenLabel("screenLabels.KYCVerificationSheet.yourDeviceInfoNetworkDetailsAndLocationWill")}
                  </Text>
                </View>

                <View style={styles.buttonRow}>
                  <Pressable style={styles.backButton} onPress={() => setStep('selfie')}>
                    <Ionicons name="arrow-back" size={16} color="#9CA3AF" />
                    <Text style={styles.backButtonText}>{t('kycSheet.backButton')}</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.submitButton,
                      (!termsAccepted || kycLoading) && styles.buttonDisabled,
                    ]}
                    onPress={handleSubmit}
                    disabled={!termsAccepted || kycLoading}
                  >
                    {kycLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
                        <Text style={styles.submitButtonText}>{t('kycSheet.agreeAndVerify')}</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </>
            )}

            <View style={{ height: 60 }} />
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A1A',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#1F2937',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scroll: {
    flex: 1,
    paddingHorizontal: 16,
  },
  infoBox: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    padding: 14,
    backgroundColor: '#4F8EF710',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#4F8EF720',
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4F8EF7',
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: '#9CA3AF',
    lineHeight: 18,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  progressBar: {
    flex: 1,
    height: 6,
    backgroundColor: '#1F2937',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    backgroundColor: '#10B981',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#10B981',
    width: 36,
    textAlign: 'right',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 20,
    marginBottom: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9CA3AF',
    marginTop: 12,
    marginBottom: 4,
  },
  fieldHint: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 18,
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  countryCode: {
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  countryCodeText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  errorText: {
    fontSize: 11,
    color: '#EF4444',
    marginTop: 4,
  },
  selfieButton: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#4F8EF730',
    borderStyle: 'dashed',
    gap: 6,
  },
  selfieButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#4F8EF7',
  },
  selfieButtonHint: {
    fontSize: 11,
    color: '#6B7280',
  },
  selfiePreview: {
    alignItems: 'center',
    gap: 8,
  },
  selfieImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#10B981',
  },
  retakeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#374151',
  },
  retakeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  termsBox: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 6,
  },
  termsText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  termsBullet: {
    fontSize: 12,
    color: '#9CA3AF',
    lineHeight: 18,
    paddingLeft: 8,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 16,
  },
  checkboxText: {
    fontSize: 13,
    color: '#FFFFFF',
    flex: 1,
    lineHeight: 20,
    fontWeight: '600',
  },
  captureNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    padding: 10,
    backgroundColor: '#F59E0B10',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F59E0B20',
  },
  captureNoticeText: {
    fontSize: 11,
    color: '#F59E0B',
    flex: 1,
    lineHeight: 16,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#4F8EF7',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 20,
  },
  nextButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#374151',
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  submitButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#10B981',
    borderRadius: 14,
    paddingVertical: 14,
  },
  submitButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  doneContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  doneButton: {
    flex: 0,
    width: '100%',
    maxWidth: 280,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  doneButtonText: { textAlign: 'center', flexShrink: 1 },
  doneTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#10B981',
  },
  doneSubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 20,
  },
});
