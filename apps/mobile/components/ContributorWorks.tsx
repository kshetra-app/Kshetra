import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { PoliticalShort } from '../data/politicalShortsData';
import type { LiveEvent } from '../lib/lmxTypes';
import { fetchLiveEvents, fetchShorts } from '../lib/supabaseDataService';
import { useTheme } from '../lib/theme';
import { mapDbEventToLiveEvent } from '../stores/liveExchange';
import { LiveStreamCard } from './LiveStreamCard';
import ShortsPlayerModal from './ShortsPlayerModal';
import { ToolbarButton } from './CompactToolbar';

type Props = { kind: 'shorts' | 'live'; memberId: string; pageId?: never }
  | { kind: 'shorts'; memberId?: never; pageId: string };

export default function ContributorWorks({ kind, memberId, pageId }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [shorts, setShorts] = useState<PoliticalShort[]>([]);
  const [live, setLive] = useState<LiveEvent[]>([]);
  const [selected, setSelected] = useState<number>();
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(false);
    const load = async () => {
      if (kind === 'shorts') {
        const rows = await fetchShorts(undefined, 'recent', offset, 21, undefined,
          pageId ? { pageId } : { memberId: memberId! });
        if (!rows) throw new Error('Shorts unavailable');
        if (!active) return;
        const page = rows.slice(0, 20);
        setShorts((current) => [...new Map([...(offset ? current : []), ...page].map((item) => [item.id, item])).values()]);
        setHasMore(rows.length > 20);
      } else {
        const rows = await fetchLiveEvents({ contributorId: memberId, offset });
        if (!active) return;
        const page = rows.map(mapDbEventToLiveEvent).filter((event) =>
          event.reporterId === memberId && !event.organizationName && !event.affiliationId && !event.activeBrandKitId,
        );
        setLive((current) => [...new Map([...(offset ? current : []), ...page].map((item) => [item.id, item])).values()]);
        setHasMore(rows.length === 50 && page.length > 0);
      }
    };
    void load().catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, memberId, pageId, offset, revision]));

  return (
    <View style={styles.list}>
      {shorts.map((item, index) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => setSelected(index)} style={[styles.short, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="play-circle-outline" size={24} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
        </Pressable>
      ))}
      {live.map((event) => (
        <LiveStreamCard key={event.id} event={event} onPress={() => router.push({ pathname: '/live/[id]', params: { id: event.id } })} />
      ))}
      {loading && <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.primary} />}
      {!loading && error && <ToolbarButton label={t('common.retry')} value={t('common.retry')} icon="refresh" onPress={() => setRevision((value) => value + 1)} />}
      {!loading && !error && shorts.length === 0 && live.length === 0 && (
        <Text style={{ color: colors.textSecondary }}>{t(kind === 'shorts' ? 'shorts.noShorts' : 'lmx.empty.title')}</Text>
      )}
      {!loading && !error && hasMore && (
        <ToolbarButton label={t('common.loadMore')} value={t('common.loadMore')} onPress={() => setOffset((value) => value + (kind === 'shorts' ? 20 : 50))} />
      )}
      {selected !== undefined && (
        <ShortsPlayerModal visible shorts={shorts} initialIndex={selected} onClose={() => setSelected(undefined)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10, paddingTop: 12 },
  short: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, padding: 12 },
  title: { flex: 1, fontSize: 15, fontWeight: '600' },
});
