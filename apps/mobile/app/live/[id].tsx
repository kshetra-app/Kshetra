import { useReturnToOrigin } from '../../lib/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  } from 'react-native';
import { Pressable } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../stores/auth';
import { useLiveExchangeStore } from '../../stores/liveExchange';
import { HlsPlayer } from '../../components/HlsPlayer';
import {
  TIER_CONFIG,
  DEPARTMENT_CONFIG,
  VISIBILITY_CONFIG,
  ACK_CONFIG,
  hasAI,
} from '../../lib/lmxTypes';
import { useLiveTopic } from '../../lib/communityTopics';
import { useTheme } from '../../lib/theme';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';
import { useShareCard } from '../../components/ShareCardPreview';
import { publicShareUrl, shareDate } from '../../lib/shareContent';
import { IS_LIVE_ENVIRONMENT } from '../../lib/environment';
import { apiClient } from '../../lib/api';
import { contributorRoute } from '../../lib/contributorRoute';
import { mapDbEventToLiveEvent } from '../../stores/liveExchange';
import type { LiveEvent } from '../../lib/lmxTypes';
import {
  localizeLocality,
  localizeDistrict,
  localizeState,
  localizeReporterName,
  localizeOrgName,
  formatLiveHeadline,
  formatLocationText,
} from '../../lib/lmxLocalizer';

export default function LivePlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/live');
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const share = useShareCard();
  const lang = i18n.language || 'en';

  const allEvents = useLiveExchangeStore((s) => s.events);
  const cachedEvent = useMemo(() => allEvents.find((e) => e.id === id), [allEvents, id]);
  const [confirmedEvent, setConfirmedEvent] = useState<LiveEvent | null>(null);
  const [loading, setLoading] = useState(IS_LIVE_ENVIRONMENT);
  const event = IS_LIVE_ENVIRONMENT ? confirmedEvent : cachedEvent;
  const cat = useLiveTopic(event?.issueCategory ?? 'general', lang, t);
  const allAlerts = useLiveExchangeStore((s) => s.alerts);
  const alerts = useMemo(() => allAlerts.filter((a) => a.liveEventId === id), [allAlerts, id]);
  const incrementViewers = useLiveExchangeStore((s) => s.incrementViewers);
  const endEvent = useLiveExchangeStore((s) => s.endEvent);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const [helpVisible, setHelpVisible] = useState(false);

  useEffect(() => {
    if (IS_LIVE_ENVIRONMENT) {
      if (!id) return;
      let active = true;
      const load = async () => {
        try {
          const result = await apiClient.get<Record<string, unknown>>(`/api/v1/lmx/live/${encodeURIComponent(id)}`, { authPolicy: 'public' });
          if (active) setConfirmedEvent(mapDbEventToLiveEvent(result.data));
        } catch {
          if (active) setConfirmedEvent(null);
        } finally {
          if (active) setLoading(false);
        }
      };
      void load();
      const timer = setInterval(load, 15000);
      return () => { active = false; clearInterval(timer); };
    }
    if (!event) return;
    incrementViewers(id, 1);
    return () => incrementViewers(id, -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!event) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Ionicons name="alert-circle" size={40} color={colors.textMuted} />
        <Text style={[styles.notFound, { color: colors.textSecondary }]}>{t(loading ? 'common.loading' : 'lmx.player.streamNotFound')}</Text>
        <Pressable onPress={goBack} style={styles.backLink}>
          <Text style={[styles.backLinkText, { color: colors.primary }]}>{t('lmx.player.goBack')}</Text>
        </Pressable>
      </View>
    );
  }

  const tier = TIER_CONFIG[event.accreditationTier];
  const vis = VISIBILITY_CONFIG[event.visibilityMode];
  const isLive = event.status === 'live';
  const isOwner = currentUserId === event.reporterId;
  const aiOn = hasAI(event);

  const localizedLocality = localizeLocality(event.locality, lang);
  const localizedDistrict = localizeDistrict(event.districtName, lang);
  const localizedState = localizeState(event.stateCode, lang);
  const locationLabel = localizedLocality || localizedDistrict || localizedState;

  const headline =
    event.title?.trim() ||
    event.ai?.autoHeadline?.trim() ||
    formatLiveHeadline(cat.name, locationLabel, lang);

  const orgName = event.organizationName ? localizeOrgName(event.organizationName, lang) : null;
  const reporterName = localizeReporterName(event.reporterName, lang);
  const publisher = contributorRoute({ userId: event.reporterId, organizationName: event.organizationName || event.affiliationId || event.activeBrandKitId });
  const locationText = formatLocationText(event.districtName, event.stateCode, lang, t('lmx.card.noLocation'));
  const shareUrl = event.visibilityMode === 'public' && ['cleared', 'bypassed'].includes(event.bufferState) &&
    ['live', 'ended', 'archived'].includes(event.status) ? publicShareUrl('live', event.id) : undefined;

  // Only attempt real playback for actual stream URLs. Go-live events get a
  // placeholder kshetra.in URL (no media plane provisioned yet), so we show a
  // "provisioning" state for those instead of loading a URL that will 404.
  const playableUrl = isLive || !IS_LIVE_ENVIRONMENT ? event.mediaPlaybackHls : event.rawRecordingUrl;
  const playbackSrc =
    playableUrl && !/kshetra\.in/.test(playableUrl)
      ? playableUrl
      : null;

  return (
    <View style={styles.container}>
      {/* Video area */}
      <View style={[styles.player, { paddingTop: insets.top }]}>
        {playbackSrc ? (
          <HlsPlayer
            src={playbackSrc}
            style={StyleSheet.absoluteFill}
            autoPlay={isLive}
            muted
          />
        ) : (
          <View style={styles.playerInner}>
            <Ionicons name={cat.icon as any} size={54} color={cat.color} />
            <Text style={styles.playerNote}>
              {isLive ? t('lmx.player.provisioning') : t('lmx.player.replayUnavailable')}
            </Text>
            <Text style={styles.playerUrl} numberOfLines={1}>{event.streamId}</Text>
          </View>
        )}

        <Pressable style={[styles.closeBtn, { top: insets.top + 8 }]} onPress={goBack}>
          <Ionicons name="chevron-down" size={26} color="#FFFFFF" />
        </Pressable>

        <View style={[styles.topBadges, { top: insets.top + 10 }]}>
          <View style={[styles.liveBadge, { backgroundColor: isLive ? '#EF4444' : '#374151' }]}>
            {isLive && <View style={styles.dot} />}
            <Text style={styles.liveText}>{isLive ? t('lmx.player.live') : t('lmx.player.replay')}</Text>
          </View>
          {!IS_LIVE_ENVIRONMENT && <View style={styles.viewerBadge}>
            <Ionicons name="eye" size={12} color="#FFFFFF" />
            <Text style={styles.viewerText}>{t('lmx.player.viewers', { count: event.viewerCount })}</Text>
          </View>}
          {shareUrl && <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.share')}
            style={[styles.viewerBadge, { minWidth: 44, minHeight: 44, justifyContent: 'center' }]}
            onPress={() => share({
              theme: 'video', label: isLive ? t('lmx.player.live') : t('lmx.player.replay'),
              title: headline, context: [orgName || reporterName, locationLabel, shareDate(event.startedAt ?? undefined, lang)].filter(Boolean).join(' · '),
              facts: [{ label: t('lmx.goLiveScreen.category'), value: cat.name }],
              image: event.thumbnailUrl?.startsWith('https://') ? event.thumbnailUrl : undefined,
              url: shareUrl,
            })}
          >
            <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
          </Pressable>}
          <Pressable
            accessibilityLabel={t('discovery.pageHelp.openHelp', { defaultValue: 'Page Help' })}
            style={[styles.viewerBadge, { marginLeft: 4 }]}
            onPress={() => setHelpVisible(true)}
          >
            <Ionicons name="help-circle-outline" size={14} color="#FFFFFF" />
          </Pressable>
        </View>

        {!!orgName && (
          <View style={styles.brandOverlay}>
            <Text style={styles.brandText}>{orgName}</Text>
          </View>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {/* Title block */}
        <View style={styles.block}>
          <Text style={styles.headline}>
            {headline}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.tierBadge, { borderColor: tier.color }]}>
              <Ionicons name={tier.badgeIcon as any} size={11} color={tier.color} />
              <Text style={[styles.tierText, { color: tier.color }]}>{t(tier.labelKey)}</Text>
            </View>
            <Pressable accessibilityRole={publisher ? 'link' : undefined} disabled={!publisher} hitSlop={8} style={styles.reporterLink}
              onPress={() => publisher && router.push(publisher)}>
              <Text style={styles.reporter} numberOfLines={1}>{reporterName}</Text>
            </Pressable>
            {!IS_LIVE_ENVIRONMENT && <View style={styles.credPill}>
              <Ionicons name="pulse" size={11} color="#10B981" />
              <Text style={styles.credText}>{Math.round(event.credibilityScore)}</Text>
            </View>}
          </View>

          <View style={styles.chipsRow}>
            <View style={[styles.pill, { backgroundColor: cat.color + '22' }]}>
              <Ionicons name={cat.icon as any} size={11} color={cat.color} />
              <Text style={[styles.pillText, { color: cat.color }]}>{cat.name}</Text>
            </View>
            <View style={[styles.pill, { backgroundColor: vis.color + '22' }]}>
              <Ionicons name={vis.icon as any} size={11} color={vis.color} />
              <Text style={[styles.pillText, { color: vis.color }]}>{t(vis.labelKey)}</Text>
            </View>
            <View style={styles.pill}>
              <Ionicons name="location" size={11} color="#9CA3AF" />
              <Text style={styles.pillText}>{locationText}</Text>
            </View>
          </View>
        </View>

        {/* AI panel — only when AI is active */}
        {aiOn ? (
          <View style={styles.aiPanel}>
            <View style={styles.aiHeader}>
              <Ionicons name="sparkles" size={15} color="#A855F7" />
              <Text style={styles.aiTitle}>{t('lmx.player.aiEnrichment')}</Text>
              <Text style={styles.aiProvider}>{event.ai?.modelProvider}</Text>
            </View>
            {!!event.ai?.summary && <Text style={styles.aiSummary}>{event.ai.summary}</Text>}
            {!!event.ai?.transcript && (
              <>
                <Text style={styles.aiLabel}>{t('lmx.player.transcript')}</Text>
                <Text style={styles.aiBody}>{event.ai.transcript}</Text>
              </>
            )}
            <View style={styles.aiStats}>
              {typeof event.ai?.emergencyScore === 'number' && (
                <AiStat label={t('lmx.player.emergency')} value={`${Math.round(event.ai.emergencyScore)}`} />
              )}
              {typeof event.ai?.crowdEstimate === 'number' && (
                <AiStat label={t('lmx.player.crowd')} value={`${event.ai.crowdEstimate}`} />
              )}
              {typeof event.ai?.authenticityScore === 'number' && (
                <AiStat label={t('lmx.player.authenticity')} value={`${Math.round(event.ai.authenticityScore)}`} />
              )}
            </View>
          </View>
        ) : null}

        {/* Department alerts fired */}
        {alerts.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.sectionTitle}>{t('lmx.player.departmentAlerts')}</Text>
            {alerts.map((al) => {
              const dcfg = DEPARTMENT_CONFIG[al.departmentType];
              const ack = al.acknowledgment ? ACK_CONFIG[al.acknowledgment] : null;
              return (
                <View key={al.id} style={styles.alertRow}>
                  <View style={[styles.alertIcon, { backgroundColor: dcfg.color + '22' }]}>
                    <Ionicons name={dcfg.icon as any} size={16} color={dcfg.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertLabel}>{t(dcfg.labelKey)}</Text>
                    <Text style={styles.alertStatus}>
                      {al.deliveryStatus === 'dispatched' ? t('lmx.player.dispatched') : al.deliveryStatus}
                    </Text>
                  </View>
                  {ack ? (
                    <View style={[styles.ackBadge, { backgroundColor: ack.color + '22' }]}>
                      <Ionicons name={ack.icon as any} size={12} color={ack.color} />
                      <Text style={[styles.ackText, { color: ack.color }]}>{t(ack.labelKey)}</Text>
                    </View>
                  ) : (
                    <Text style={styles.pendingText}>{t('lmx.player.awaitingAck')}</Text>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* Owner controls */}
        {!IS_LIVE_ENVIRONMENT && isOwner && isLive && (
          <View style={styles.block}>
            <Pressable style={styles.endBtn} onPress={() => endEvent(event.id)}>
              <Ionicons name="stop-circle" size={20} color="#FFFFFF" />
              <Text style={styles.endBtnText}>{t('lmx.player.endBroadcast')}</Text>
            </Pressable>
            <Text style={styles.ownerHint}>
              {t('lmx.player.bufferState')} {event.bufferState} · {t('lmx.player.streamId')} {event.streamId}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Contextual Guidance */}
      <DiscoveryHubSheet
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        sourceScreen="live-player"
      />
    </View>
  );
}

function AiStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.aiStat}>
      <Text style={styles.aiStatValue}>{value}</Text>
      <Text style={styles.aiStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center', gap: 10 },
  notFound: { fontSize: 15, fontWeight: '700' },
  backLink: { marginTop: 6 },
  backLinkText: { fontSize: 14, fontWeight: '700' },
  player: { height: 260, backgroundColor: '#000000', justifyContent: 'center', alignItems: 'center' },
  playerInner: { alignItems: 'center', gap: 8 },
  playerNote: { fontSize: 13, fontWeight: '700' },
  playerUrl: { fontSize: 10, maxWidth: 260 },
  closeBtn: { position: 'absolute', left: 12, padding: 4 },
  topBadges: { position: 'absolute', right: 12, flexDirection: 'row', gap: 8 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  liveText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  viewerBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  viewerText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  brandOverlay: { position: 'absolute', bottom: 12, left: 12, backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  brandText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  block: { paddingHorizontal: 16, paddingTop: 16 },
  headline: { fontSize: 19, fontWeight: '800', lineHeight: 25 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  tierBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  tierText: { fontSize: 10, fontWeight: '800' },
  reporterLink: { flex: 1, minWidth: 0 },
  reporter: { fontSize: 13, fontWeight: '700' },
  credPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  credText: { fontSize: 11, fontWeight: '800' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  pillText: { fontSize: 11, fontWeight: '700' },
  aiPanel: { margin: 16, marginBottom: 0, padding: 14, borderRadius: 14, borderWidth: 1 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiTitle: { flex: 1, fontSize: 14, fontWeight: '800' },
  aiProvider: { fontSize: 10, fontWeight: '700' },
  aiSummary: { fontSize: 13, lineHeight: 19, marginTop: 10 },
  aiLabel: { fontSize: 11, fontWeight: '800', marginTop: 12, textTransform: 'uppercase' },
  aiBody: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  aiStats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  aiStat: { flex: 1, borderRadius: 10, padding: 10, alignItems: 'center', borderWidth: 1 },
  aiStatValue: { fontSize: 18, fontWeight: '800' },
  aiStatLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1 },
  alertIcon: { width: 34, height: 34, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  alertLabel: { fontSize: 13, fontWeight: '700' },
  alertStatus: { fontSize: 11, marginTop: 2 },
  ackBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  ackText: { fontSize: 10, fontWeight: '800' },
  pendingText: { fontSize: 10, fontWeight: '600' },
  endBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#EF4444', paddingVertical: 13, borderRadius: 12 },
  endBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  ownerHint: { fontSize: 11, textAlign: 'center', marginTop: 8 },
});
