import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable, TextInput, Modal } from '../ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAMPAIGN_TYPE_CONFIG, type CampaignType } from '../../lib/campaignTypes';
import { useTheme } from '../../lib/theme';
import { useCampaignStore } from '../../stores/campaign';
import CalendarDatePicker, { formatCalendarDate } from '../CalendarDatePicker';
import { useDraftDismissal } from '../../lib/draftNavigation';

interface CreateCampaignModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateCampaignModal({ visible, onClose, onCreated }: CreateCampaignModalProps) {
  const { t, i18n } = useTranslation();
  const { colors, isDark } = useTheme();
  const language = i18n.resolvedLanguage || i18n.language || 'en';
  const insets = useSafeAreaInsets();
  const createCampaign = useCampaignStore((state) => state.createCampaign);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [stateCode, setStateCode] = useState('');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [dateField, setDateField] = useState<'start' | 'end' | null>(null);
  const [budget, setBudget] = useState('');
  const [type, setType] = useState<CampaignType>('awareness');
  const [saving, setSaving] = useState(false);
  const closeForm = useDraftDismissal(
    Boolean(name.trim() || description.trim() || stateCode.trim() || startDate || endDate ||
      budget.trim() || type !== 'awareness'),
    saving,
    onClose,
  );

  useEffect(() => {
    if (!visible) return;
    setName('');
    setDescription('');
    setStateCode('');
    setStartDate(null);
    setEndDate(null);
    setDateField(null);
    setBudget('');
    setType('awareness');
  }, [visible]);

  const handleCreate = async () => {
    const normalizedState = stateCode.trim().toUpperCase();
    const parsedBudget = budget.trim() ? Number(budget) : undefined;
    if (!name.trim() || !/^[A-Z]{2}$/.test(normalizedState) || !startDate || !endDate) {
      Alert.alert(
        t('common.checkDetails', { defaultValue: 'Check campaign details' }),
        t('campaignManager.campaignRequiredFields'),
      );
      return;
    }
    if (endDate < startDate) {
      Alert.alert(
        t('common.checkDetails', { defaultValue: 'Check campaign details' }),
        t('campaignManager.campaignDateOrder', { defaultValue: 'The end date must be on or after the start date.' }),
      );
      return;
    }
    if (budget.trim() && (!Number.isFinite(parsedBudget) || (parsedBudget as number) < 0)) {
      Alert.alert(
        t('common.checkDetails', { defaultValue: 'Check campaign details' }),
        t('campaignManager.campaignBudgetInvalid', { defaultValue: 'Enter a valid non-negative budget, or leave it blank.' }),
      );
      return;
    }

    setSaving(true);
    try {
      await createCampaign({
        name: name.trim(),
        description: description.trim(),
        type,
        stateCode: normalizedState,
        startDate: startDate.toISOString().slice(0, 10),
        endDate: endDate.toISOString().slice(0, 10),
        totalBudgetINR: parsedBudget,
      });
      onClose();
      onCreated();
    } catch (error) {
      Alert.alert(
        t('campaignManager.campaignNotSaved', { defaultValue: 'Campaign not saved' }),
        error instanceof Error ? error.message : t('common.tryAgain', { defaultValue: 'Please try again.' }),
      );
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (dateField) setDateField(null);
    else closeForm();
  };

  const dateLabel = {
    start: t('campaignManager.startDate'),
    end: t('campaignManager.endDate'),
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={[styles.page, { backgroundColor: colors.surface, paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {dateField ? dateLabel[dateField] : t('campaignManager.createCampaign')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(dateField ? 'common.back' : 'common.close')}
            accessibilityState={{ disabled: saving }}
            onPress={close}
            disabled={saving}
            style={styles.closeButton}
          >
            <Ionicons name={dateField ? 'arrow-back' : 'close'} size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
        <ScrollView
          style={[styles.form, dateField && styles.hidden]}
          contentContainerStyle={[styles.formContent, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={[styles.label, { color: colors.text }]}>{t('campaignManager.campaignName', { defaultValue: 'Campaign name' })}</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            value={name}
            onChangeText={setName}
            maxLength={120}
            placeholder={t('campaignManager.campaignNamePlaceholder', { defaultValue: 'Name this campaign' })}
            placeholderTextColor={colors.textSecondary}
          />

          <Text style={[styles.label, { color: colors.text }]}>{t('campaignManager.campaignType', { defaultValue: 'Campaign type' })}</Text>
          <View style={styles.typeGrid}>
            {(Object.keys(CAMPAIGN_TYPE_CONFIG) as CampaignType[]).map((campaignType) => {
              const selected = type === campaignType;
              return (
                <Pressable
                  key={campaignType}
                  onPress={() => setType(campaignType)}
                  style={[
                    styles.typeOption,
                    { borderColor: selected ? colors.primary : colors.border },
                    selected && { backgroundColor: `${colors.primary}12` },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Text style={{ color: selected ? colors.primary : colors.text, fontSize: 12, fontWeight: '700' }}>
                    {t(`campaignManager.campaignTypes.${campaignType}`, { defaultValue: CAMPAIGN_TYPE_CONFIG[campaignType].label })}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: colors.text }]}>{t('campaignManager.descriptionOptional', { defaultValue: 'Description (optional)' })}</Text>
          <TextInput
            style={[styles.input, styles.multiline, { color: colors.text, borderColor: colors.border }]}
            value={description}
            onChangeText={setDescription}
            maxLength={2000}
            multiline
            textAlignVertical="top"
            placeholder={t('campaignManager.descriptionPlaceholder', { defaultValue: 'What is this campaign about?' })}
            placeholderTextColor={colors.textSecondary}
          />

          <Text style={[styles.label, { color: colors.text }]}>{t('campaignManager.stateCode', { defaultValue: 'State code' })}</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            value={stateCode}
            onChangeText={(value) => setStateCode(value.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase())}
            maxLength={2}
            autoCapitalize="characters"
            placeholder={t('screenLabels.localBodies.ts')}
            placeholderTextColor={colors.textSecondary}
          />

          {(['start', 'end'] as const).map((field) => {
            const date = field === 'start' ? startDate : endDate;
            const dateText = date ? formatCalendarDate(date, language) : t('common.select');
            return (
              <View key={field}>
                <Text style={[styles.label, { color: colors.text }]}>{dateLabel[field]}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${dateLabel[field]}, ${dateText}`}
                  onPress={() => {
                    Keyboard.dismiss();
                    setDateField(field);
                  }}
                  style={[styles.input, styles.dateField, { borderColor: colors.border }]}
                >
                  <Text style={{ color: date ? colors.text : colors.textSecondary, flex: 1 }}>{dateText}</Text>
                  <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                </Pressable>
              </View>
            );
          })}

          <Text style={[styles.label, { color: colors.text }]}>{t('campaignManager.budgetOptional', { defaultValue: 'Budget in INR (optional)' })}</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            value={budget}
            onChangeText={setBudget}
            keyboardType="decimal-pad"
            placeholder={t('campaignManager.budgetNotSet', { defaultValue: 'Leave blank if not set' })}
            placeholderTextColor={colors.textSecondary}
          />

          <Text style={[styles.note, { color: colors.textSecondary }]}>
            {t('campaignManager.campaignDraftNote', { defaultValue: 'This creates a draft record. It does not publish ads or schedule outreach.' })}
          </Text>
          <Pressable
            style={[styles.createButton, { backgroundColor: colors.primary }, saving && styles.disabledButton]}
            accessibilityRole="button"
            accessibilityState={{ busy: saving, disabled: saving }}
            onPress={handleCreate}
            disabled={saving}
          >
            {saving ? <ActivityIndicator color={isDark ? colors.background : '#FFFFFF'} /> : (
              <Text style={[styles.createButtonText, { color: isDark ? colors.background : '#FFFFFF' }]}>
                {t('campaignManager.saveCampaignDraft')}
              </Text>
            )}
          </Pressable>
        </ScrollView>
        {dateField && (
          <ScrollView
            style={styles.form}
            contentContainerStyle={[styles.formContent, { paddingBottom: insets.bottom + 24 }]}
          >
            <CalendarDatePicker
              key={dateField}
              value={dateField === 'start' ? startDate : endDate}
              minimumDate={dateField === 'end' ? startDate ?? undefined : undefined}
              onSelect={(date) => {
                if (dateField === 'start') {
                  setStartDate(date);
                  if (endDate && endDate < date) setEndDate(null);
                } else {
                  setEndDate(date);
                }
                setDateField(null);
              }}
            />
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { flex: 1, fontSize: 18, fontWeight: '800' },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  form: { flex: 1 },
  formContent: { paddingHorizontal: 16, paddingTop: 12 },
  hidden: { display: 'none' },
  label: { fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  dateField: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multiline: { minHeight: 72 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeOption: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  note: { fontSize: 12, lineHeight: 17, marginTop: 14 },
  createButton: { minHeight: 46, marginTop: 16, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  createButtonText: { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  disabledButton: { opacity: 0.65 },
});
