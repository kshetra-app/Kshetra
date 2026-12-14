import { DiscoveryGuideHint } from './DiscoveryGuideButton';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Pressable, TextInput, Modal } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import {
  REPORT_REASONS,
  type ReportReason,
  type ReportSubmission,
} from '../lib/moderationTypes';
import { gateContentAction, logContentAction } from '../lib/contentAccountability';
import { submitContentReport } from '../lib/supabaseDataService';
import { useAuthStore } from '../stores/auth';

interface ReportSheetProps {
  visible: boolean;
  onClose: () => void;
  targetType: 'post' | 'comment' | 'user';
  targetId: string;
  targetLabel?: string;
}

export default function ReportSheet({
  visible,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: ReportSheetProps) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) {
      setReason(null);
      setDescription('');
      setSubmitting(false);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (!reason) return;
    if (!gateContentAction('submit_report')) return;

    setSubmitting(true);

    try {
      const userId = useAuthStore.getState().user?.id;
      if (!userId) {
        Alert.alert(
          t('reportSheet.errorTitle', { defaultValue: 'Could not submit report' }),
          t('auth.loginRequired', { defaultValue: 'Please sign in to submit a report.' }),
        );
        return;
      }

      const success = await submitContentReport({
        targetType,
        targetId,
        reason,
        description: description.trim() || undefined,
      });
      if (!success) {
        throw new Error('Failed to submit report');
      }

      logContentAction('submit_report', { type: targetType, id: targetId, body: reason, screenName: 'report' });
      Alert.alert(
        t('reportSheet.submitted'),
        t('reportSheet.submittedMsg'),
        [{ text: t('common.ok'), onPress: onClose }],
      );
    } catch (err) {
      Alert.alert(
        t('reportSheet.errorTitle', { defaultValue: 'Could not submit report' }),
        t('reportSheet.errorMsg', { defaultValue: 'Could not submit report. Please try again.' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = reason !== null && !submitting;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={24} color="#9CA3AF" />
          </Pressable>
          <Text style={styles.headerTitle}>{t('moderation.reportContent')} {targetType}</Text>
          <Pressable
            style={[styles.submitButton, !canSubmit && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={!canSubmit}
          >
            <Text style={styles.submitText}>
              {submitting ? t('reportSheet.sending') : t('common.submit')}
            </Text>
          </Pressable>
        </View>

        {/* Context */}
        {targetLabel && (
          <View style={styles.contextBadge}>
            <Ionicons name="information-circle" size={14} color="#4F8EF7" />
            <Text style={styles.contextText} numberOfLines={1}>
              {t('reportSheet.reporting')}: {targetLabel}
            </Text>
          </View>
        )}

          <DiscoveryGuideHint sourceScreen="issue_detail" topic="report" />
        {/* Reason selection */}
        <Text style={styles.sectionLabel}>{t('reportSheet.whyReporting')}</Text>
        <View style={styles.reasonList}>
          {REPORT_REASONS.map((r) => {
            const active = reason === r.key;
            return (
              <Pressable
                key={r.key}
                style={[styles.reasonRow, active && styles.reasonRowActive]}
                onPress={() => setReason(r.key)}
              >
                <Ionicons
                  name={r.icon as any}
                  size={20}
                  color={active ? '#EF4444' : '#6B7280'}
                />
                <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                  {t(r.labelKey)}
                </Text>
                {active && (
                  <Ionicons name="checkmark-circle" size={20} color="#EF4444" style={styles.checkIcon} />
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Additional details */}
        <Text style={styles.sectionLabel}>{t('reportSheet.additionalDetails')}</Text>
        <TextInput
          style={styles.descInput}
          placeholder={t('reportSheet.placeholder')}
          placeholderTextColor="#4B5563"
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={500}
          textAlignVertical="top"
        />

        {/* Info */}
        <View style={styles.infoBox}>
          <Ionicons name="shield-checkmark" size={16} color="#4F8EF7" />
          <Text style={styles.infoText}>
            {translateScreenLabel("screenLabels.ReportSheet.reportsAreReviewedByOurModerationTeamWithin")}
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5EFE4',
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E8DED1',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#241814',
    textTransform: 'capitalize',
  },
  submitButton: {
    backgroundColor: '#EF4444',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  submitDisabled: {
    opacity: 0.4,
  },
  submitText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#241814',
  },
  contextBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    marginBottom: 4,
  },
  contextText: {
    fontSize: 13,
    color: '#4F8EF7',
    fontWeight: '600',
    flex: 1,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6D5549',
    marginTop: 16,
    marginBottom: 8,
  },
  reasonList: {
    gap: 2,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 12,
  },
  reasonRowActive: {
    backgroundColor: '#EF444410',
  },
  reasonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6D5549',
    flex: 1,
  },
  reasonTextActive: {
    color: '#241814',
  },
  checkIcon: {
    marginLeft: 'auto',
  },
  descInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#241814',
    minHeight: 80,
    borderWidth: 1,
    borderColor: '#E8DED1',
    lineHeight: 20,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 20,
    padding: 12,
    backgroundColor: '#4F8EF710',
    borderRadius: 12,
  },
  infoText: {
    fontSize: 12,
    color: '#988275',
    lineHeight: 18,
    flex: 1,
  },
});

