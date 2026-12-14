import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { launchImageLibraryAsync, type ImagePickerAsset } from 'expo-image-picker';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Keyboard,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable, TextInput } from '../ControlTour';
import { IS_LIVE_ENVIRONMENT } from '../../lib/environment';
import { campaignMediaShare } from '../../lib/campaignMediaShare';
import { useTheme } from '../../lib/theme';
import { useCampaignStore } from '../../stores/campaign';
import { ChoiceMenu } from '../CompactToolbar';
import FacebookStagingPublishing from './FacebookStagingPublishing';

export type OutreachChannel = 'chat' | 'status' | 'facebook' | 'voice';

const MAX_MESSAGE_LENGTH = 4000;

const CHANNELS = [
  { value: 'chat', labelKey: 'campaignManager.outreach.chat', icon: 'logo-whatsapp' },
  { value: 'status', labelKey: 'campaignManager.outreach.status', icon: 'logo-whatsapp' },
  { value: 'facebook', labelKey: 'campaignManager.serviceMeta', icon: 'logo-facebook' },
  { value: 'voice', labelKey: 'campaignManager.serviceVoice', icon: 'call-outline' },
] as const;

const VOICE_STATUS = {
  queued: 'common.pending',
  calling: 'screenLabels.SimplifiedOutreach.calling',
  completed: 'common.completed',
  cancelled: 'campaignManager.statuses.cancelled',
  failed: 'common.failed',
  outside_trai_window: 'campaignManager.outreach.outsideCallingHours',
} as const;

type OutreachError = 'mediaError' | 'fileSharingUnavailable' | 'shareError';

function VoiceHistory({ campaignId }: { campaignId: string | null }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const broadcasts = useCampaignStore((s) => s.obdBroadcasts);
  const available = useCampaignStore((s) => s.obdBroadcastsAvailable);
  const loading = useCampaignStore((s) => s.obdBroadcastsLoading);
  const number = (value: number) => value.toLocaleString(i18n.resolvedLanguage || 'en-IN');
  const history = IS_LIVE_ENVIRONMENT && available && campaignId
    ? broadcasts.filter((broadcast) => broadcast.campaignId === campaignId)
    : [];

  return (
    <>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t('campaignManager.serviceVoice')}
      </Text>
      <Text style={{ color: colors.textSecondary }}>{t('campaignManager.outreach.voiceUnavailable')}</Text>
      {campaignId && loading ? (
        <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.primary} />
      ) : campaignId && IS_LIVE_ENVIRONMENT && !available ? (
        <Text style={{ color: colors.textSecondary }}>{t('campaignManager.broadcastHistoryUnavailable')}</Text>
      ) : campaignId && IS_LIVE_ENVIRONMENT && history.length === 0 ? (
        <Text style={{ color: colors.textSecondary }}>{t('campaignManager.noBroadcastHistory')}</Text>
      ) : null}
      {history.map((broadcast) => (
        <View key={broadcast.id} style={[styles.panel, { borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.text }]}>{broadcast.title}</Text>
          <Text style={{ color: colors.textSecondary }}>{t(VOICE_STATUS[broadcast.status])}</Text>
          <Text style={{ color: colors.textSecondary }}>
            {t('screenLabels.SimplifiedOutreach.targetValue1VotersCostValue2', {
              value1: number(broadcast.totalRecipients),
              value2: number(broadcast.totalCostINR),
            })}
          </Text>
          <Text style={{ color: colors.textSecondary }}>
            {t('screenLabels.CampaignOutreachPanel.answered')} {number(broadcast.answeredCount)}
            {' · '}{t('screenLabels.SimplifiedOutreach.busy')} {number(broadcast.busyCount)}
            {' · '}{t('screenLabels.SimplifiedOutreach.unreachable')} {number(broadcast.unreachableCount)}
          </Text>
        </View>
      ))}
    </>
  );
}

export default function SimplifiedOutreach({
  channel,
  onChannelChange,
  active = true,
}: {
  channel: OutreachChannel;
  onChannelChange: (channel: OutreachChannel) => void;
  active?: boolean;
}) {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const campaignId = useCampaignStore((s) => s.selectedCampaignId);
  const scrollRef = useRef<ScrollView>(null);
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState('');
  const [creative, setCreative] = useState<ImagePickerAsset | null>(null);
  const [reviewedChannel, setReviewedChannel] = useState<OutreachChannel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<OutreachError | null>(null);

  const isWhatsApp = channel === 'chat' || channel === 'status';
  const reviewing = isWhatsApp && reviewedChannel === channel;
  const text = message.trim();
  const normalizedPhone = phone.replace(/[\s()-]/g, '');
  const canUseNumber = channel === 'chat' && !creative;
  const directChat = canUseNumber && normalizedPhone.length > 0;
  const invalidNumber = directChat && !/^\+[1-9]\d{7,14}$/.test(normalizedPhone);
  const canReview = Boolean(text || creative) && !invalidNumber;

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [channel, reviewing]);

  useEffect(() => {
    if (!active || !reviewing) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) {
        setReviewedChannel(null);
        setError(null);
      }
      return true;
    });
    return () => back.remove();
  }, [active, busy, reviewing]);

  const selectCreative = async () => {
    setError(null);
    setBusy(true);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images', 'videos'] });
      if (!result.canceled && result.assets[0]) setCreative(result.assets[0]);
    } catch {
      setError('mediaError');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!canReview || busy) return;
    setError(null);
    setBusy(true);
    try {
      if (creative) {
        const mimeType = creative.mimeType ?? (creative.type === 'video' ? 'video/*' : 'image/*');
        if (text && campaignMediaShare) {
          await campaignMediaShare.share(creative.uri, mimeType, text);
          return;
        }
        if (!(await isAvailableAsync())) {
          setError('fileSharingUnavailable');
          return;
        }
        await shareAsync(creative.uri, { mimeType });
      } else if (directChat) {
        await Linking.openURL(`https://wa.me/${normalizedPhone.slice(1)}?text=${encodeURIComponent(text)}`);
      } else {
        await Share.share({ message: text });
      }
    } catch {
      setError('shareError');
    } finally {
      setBusy(false);
    }
  };

  const action = (
    label: string,
    onPress: () => void,
    { primary = false, disabled = false }: { primary?: boolean; disabled?: boolean } = {},
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.action,
        {
          borderColor: primary ? colors.primary : colors.border,
          backgroundColor: primary ? colors.primary : colors.surface,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text style={[styles.label, { color: primary ? (isDark ? colors.background : '#FFFFFF') : colors.text }]}>{label}</Text>
    </Pressable>
  );

  const previewCreative = creative && (
    creative.type === 'video' ? (
      <View style={[styles.panel, { borderColor: colors.border }]}>
        <Ionicons name="videocam-outline" size={22} color={colors.primary} />
        <Text style={{ color: colors.text }}>{creative.fileName || t('common.newsCategories.video')}</Text>
      </View>
    ) : (
      <Image
        accessibilityLabel={t('campaignManager.outreach.attachedPhoto')}
        source={{ uri: creative.uri }}
        style={styles.preview}
        resizeMode="contain"
      />
    )
  );

  return (
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View style={styles.toolbar}>
        <ChoiceMenu
          label={t('campaignManager.outreach.channel')}
          value={channel}
          onChange={(choice) => {
            setReviewedChannel(null);
            setError(null);
            onChannelChange(choice);
          }}
          options={CHANNELS.map(({ value, labelKey, icon }) => ({ value, label: t(labelKey), icon }))}
        />
      </View>

      {channel === 'facebook' && <FacebookStagingPublishing key={campaignId} campaignId={campaignId} />}
      {channel === 'voice' && <VoiceHistory campaignId={campaignId} />}
      {isWhatsApp && (
        <>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {t(reviewing ? 'campaignManager.outreach.review' : 'campaignManager.outreach.compose')}
          </Text>
          {reviewing ? (
            <>
              <View style={[styles.panel, { borderColor: colors.border }]}>
                {directChat && <Text selectable style={[styles.label, { color: colors.text }]}>{normalizedPhone}</Text>}
                {previewCreative}
                {Boolean(text) && <Text selectable style={{ color: colors.text }}>{text}</Text>}
              </View>
              <Text style={{ color: colors.textSecondary }}>
                {t(channel === 'status'
                  ? 'campaignManager.outreach.statusHandoff'
                  : directChat ? 'campaignManager.outreach.directHandoff' : 'campaignManager.outreach.chatHandoff')}
              </Text>
              {creative && Boolean(text) && !campaignMediaShare && (
                <Text style={{ color: colors.textSecondary }}>{t('campaignManager.outreach.captionHint')}</Text>
              )}
              {action(t(directChat ? 'campaignManager.outreach.openChat' : 'campaignManager.outreach.openShare'), share, { primary: true, disabled: busy })}
              {action(t('common.edit'), () => { setReviewedChannel(null); setError(null); }, { disabled: busy })}
            </>
          ) : (
            <>
              <TextInput
                accessibilityLabel={t('campaignManager.outreach.message')}
                placeholder={t('campaignManager.outreach.message')}
                placeholderTextColor={colors.textSecondary}
                multiline
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChangeText={setMessage}
                style={[styles.input, styles.message, { color: colors.text, borderColor: colors.border }]}
              />
              {previewCreative}
              <View style={styles.actions}>
                {action(t(creative ? 'campaignManager.outreach.replaceMedia' : 'campaignManager.facebookAddMedia'), selectCreative, { disabled: busy })}
                {creative && action(t('campaignManager.facebookRemoveMedia'), () => { setCreative(null); setError(null); }, { disabled: busy })}
              </View>
              {canUseNumber && (
                <>
                  <Text style={[styles.label, { color: colors.text }]}>{t('campaignManager.outreach.number')}</Text>
                  <TextInput
                    accessibilityLabel={t('campaignManager.outreach.number')}
                    placeholder="+91"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="phone-pad"
                    autoComplete="off"
                    maxLength={32}
                    value={phone}
                    onChangeText={setPhone}
                    style={[styles.input, { color: colors.text, borderColor: invalidNumber ? colors.danger : colors.border }]}
                  />
                  {invalidNumber && <Text style={{ color: colors.danger }}>{t('campaignManager.outreach.invalidNumber')}</Text>}
                </>
              )}
              {action(t('campaignManager.outreach.review'), () => {
                Keyboard.dismiss();
                setError(null);
                setReviewedChannel(channel);
              }, { primary: true, disabled: busy || !canReview })}
            </>
          )}
          {error && (
            <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>
              {t(`campaignManager.outreach.${error}`)}
            </Text>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700' },
  label: { fontSize: 15, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center', padding: 12, borderWidth: 1, borderRadius: 10, flexShrink: 1 },
  input: { padding: 12, borderWidth: 1, borderRadius: 10, minHeight: 48, fontSize: 16 },
  message: { minHeight: 110, textAlignVertical: 'top' },
  panel: { padding: 12, borderWidth: 1, borderRadius: 10, gap: 8 },
  preview: { width: '100%', height: 200 },
});
