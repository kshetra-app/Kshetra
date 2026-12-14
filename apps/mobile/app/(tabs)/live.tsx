import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';
import CommunityGeographySelector from '../../components/CommunityGeographySelector';
import { useCommunityGeography } from '../../lib/useCommunityGeography';
import { fetchLiveEvents } from '../../lib/supabaseDataService';
import { ChoiceMenu, CompactToolbar, ToolbarButton } from '../../components/CompactToolbar';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  } from 'react-native';
import { Pressable } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from 'react-i18next';
import { mapDbEventToLiveEvent, useLiveExchangeStore } from '../../stores/liveExchange';
import { useAuthStore } from '../../stores/auth';
import { LiveStreamCard } from '../../components/LiveStreamCard';
import type { LiveEvent } from '../../lib/lmxTypes';
import { communityTopicLabel, useCommunityTopics } from '../../lib/communityTopics';
import { useTheme } from '../../lib/theme';
import { isInContentPeriod } from '@kshetra/shared';

type FreshnessFilter = 'recent' | 'live' | 'replay' | 'archive';

export interface LiveTabScreenProps {
  hideHeader?: boolean;
  searchQuery?: string;
}

export default function LiveTabScreen({ hideHeader = false, searchQuery = '' }: LiveTabScreenProps = {}) {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Zustand v5 has no built-in selector memoization, so a selector that returns
  // a fresh array (filter+sort) must be wrapped in useShallow — otherwise every
  // render produces a new reference and React infinite-loops (crashes in release).
  const events = useLiveExchangeStore(useShallow((s) => s.getLiveTabFeed()));
  const refreshEvents = useLiveExchangeStore((s) => s.refreshEvents);
  const { stateCode, scope, constituency } = useCommunityGeography();
  const liveState = scope === 'national' ? undefined : stateCode;
  const [stateResults, setStateResults] = useState<{ state: string; events: LiveEvent[] }>();
  const requestSequence = useRef(0);
  const role = useAuthStore((s) => s.user?.app_metadata?.role);
  const canReview = ['moderator', 'admin', 'super_admin', 'compliance_officer'].includes(role);

  const [category, setCategory] = useState('all');
  const catalog = useCommunityTopics();
  const [freshness, setFreshness] = useState<FreshnessFilter>('recent');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState(false);

  const refresh = useCallback(async () => {
    const request = ++requestSequence.current;
    setRefreshing(true);
    setFeedError(false);
    try {
      if (liveState) {
        const rows = await fetchLiveEvents({ stateCode: liveState });
        if (request === requestSequence.current) {
          setStateResults({ state: liveState, events: rows.map(mapDbEventToLiveEvent) });
        }
      } else {
        await refreshEvents();
      }
    } catch {
      if (request === requestSequence.current) setFeedError(true);
    } finally {
      if (request === requestSequence.current) setRefreshing(false);
    }
  }, [liveState, refreshEvents]);

  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { requestSequence.current++; };
  }, [refresh]));

  const scopedEvents = useMemo(() => {
    if (!liveState) return events;
    if (stateResults?.state !== liveState) return [];
    return stateResults.events.filter((event) =>
      event.stateCode === liveState &&
      (scope !== 'constituency' || event.constituencyAcNo === constituency?.acNo),
    );
  }, [constituency?.acNo, events, liveState, scope, stateResults]);

  const filtered = useMemo(() => {
    const matches = scopedEvents.filter((e) => {
      if (category !== 'all' && e.issueCategory !== category) return false;
      const archived = e.status === 'archived' ||
        (e.status === 'ended' && !isInContentPeriod(e.endedAt ?? e.startedAt, 'recent'));
      if (freshness === 'recent' && archived) return false;
      if (freshness === 'live' && e.status !== 'live') return false;
      if (freshness === 'replay' && (e.status !== 'ended' || archived)) return false;
      if (freshness === 'archive' && !archived) return false;
      if (verifiedOnly && e.accreditationTier === 'citizen') return false;
      if (searchQuery && searchQuery.trim().length > 0) {
        const q = searchQuery.trim().toLowerCase();
        const matchesReporter = e.reporterName?.toLowerCase().includes(q);
        const matchesOrg = e.organizationName?.toLowerCase().includes(q);
        const matchesLoc = e.districtName?.toLowerCase().includes(q) || e.locality?.toLowerCase().includes(q);
        const matchesTag = e.tags?.some((t: string) => t.toLowerCase().includes(q));
        const matchesHeadline = e.title?.toLowerCase().includes(q) || e.ai?.autoHeadline?.toLowerCase().includes(q) || e.ai?.summary?.toLowerCase().includes(q);
        if (!matchesReporter && !matchesOrg && !matchesLoc && !matchesTag && !matchesHeadline) return false;
      }
      return true;
    });

    return matches.sort((a, b) => {
      const aDate = Date.parse(a.endedAt ?? a.startedAt) || 0;
      const bDate = Date.parse(b.endedAt ?? b.startedAt) || 0;
      if (freshness !== 'archive' && a.status === 'live' && b.status !== 'live') return -1;
      if (freshness !== 'archive' && b.status === 'live' && a.status !== 'live') return 1;
      if (freshness === 'recent' && a.status !== b.status) {
        return a.status === 'live' ? -1 : 1;
      }
      return bDate - aDate;
    });
  }, [scopedEvents, category, freshness, verifiedOnly, searchQuery]);

  const liveCount = scopedEvents.filter((e) => e.status === 'live').length;

  const openEvent = (e: LiveEvent) => router.push(`/live/${e.id}` as any);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {!hideHeader && (
        <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>{t('lmx.screenTitle')}</Text>
        </View>
      )}
      <CompactToolbar>
        {!hideHeader && <DiscoveryGuideButton sourceScreen="live_feed" topic="browse" />}
        <CommunityGeographySelector />
        <ChoiceMenu
          compact
          searchable
          label={t('lmx.goLiveScreen.category')}
          valueLabel={category === 'all' ? t('lmx.goLiveScreen.category') : undefined}
          value={category}
          selected={category !== 'all'}
          onChange={setCategory}
          options={[
            { value: 'all', label: t('lmx.filters.all') },
            ...catalog.topics.filter((topic) => topic.for_live && (topic.enabled || scopedEvents.some((event) => event.issueCategory === topic.code)))
              .map((topic) => ({ value: topic.code, label: communityTopicLabel(topic, i18n.language, t) })),
          ]}
        />
        <ChoiceMenu<FreshnessFilter>
          label={t('common.archive')}
          value={freshness}
          selected={freshness !== 'recent'}
          onChange={setFreshness}
          options={[
            { value: 'recent', label: t('feed.sort.latest'), icon: 'time-outline' },
            { value: 'live', label: t('lmx.filters.liveNow'), detail: t('lmx.liveNow', { count: liveCount }), icon: 'radio-outline' },
            { value: 'replay', label: t('lmx.filters.replays'), icon: 'play-circle-outline' },
            { value: 'archive', label: t('common.archive'), icon: 'archive-outline' },
          ]}
        />
        <ToolbarButton label={t('lmx.filters.verified')} icon="shield-checkmark-outline" selected={verifiedOnly} onPress={() => setVerifiedOnly((value) => !value)} />
        {canReview && (
          <ToolbarButton label={t('lmx.moderation.title')} icon="checkmark-done-outline" onPress={() => router.push('/live/moderation-queue')} />
        )}
        <ToolbarButton label={t('lmx.goLive')} icon="radio" primary onPress={() => router.push('/live/go-live')} />
      </CompactToolbar>

      <FlatList
        data={filtered}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <LiveStreamCard event={item} onPress={openEvent} />}
        refreshing={refreshing}
        onRefresh={refresh}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="videocam-off" size={40} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
              {refreshing ? t('common.loading') : feedError
                ? t('lmx.empty.loadFailed', { defaultValue: 'Live could not refresh.' }) : t('lmx.empty.title')}
            </Text>
            <Text style={[styles.emptySub, { color: colors.textMuted }]}>
              {feedError ? t('lmx.empty.retry', { defaultValue: 'Pull down to try again.' }) : refreshing ? '' : t('lmx.empty.subtitle')}
            </Text>
            <Pressable
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: colors.primary,
                paddingVertical: 11,
                paddingHorizontal: 20,
                borderRadius: 22,
                marginTop: 16,
              }}
              onPress={() => router.push('/live/go-live')}
            >
              <Ionicons name="radio" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
                {t('lmx.goLive', { defaultValue: 'Start a Broadcast' })}
              </Text>
            </Pressable>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 10 },
  title: { fontSize: 26, fontWeight: '800' },
  chipActive: {},
  list: { padding: 16, paddingBottom: 120 },
  empty: { alignItems: 'center', paddingTop: 80, gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center', paddingHorizontal: 40 },
});
