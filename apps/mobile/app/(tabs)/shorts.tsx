import { ChoiceMenu, CompactToolbar, ToolbarButton } from '../../components/CompactToolbar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PoliticalShort } from '../../data/politicalShortsData';
import { formatCount, formatDuration } from '../../data/politicalShortsData';
import ShortsPlayerModal from '../../components/ShortsPlayerModal';
import ComposeSheet from '../../components/ComposeSheet';
import { usePoliticalShortsStore } from '../../stores/politicalShorts';
import { useActiveStateStore } from '../../stores/activeState';
import { useMyConstituencyStore } from '../../stores/myConstituency';
import { useTheme } from '../../lib/theme';
import { isInContentPeriod, type ContentPeriod } from '@kshetra/shared';

type ShortsScope = 'constituency' | 'state' | 'national';

export interface ShortsScreenProps {
  hideHeader?: boolean;
  searchQuery?: string;
}

export default function ShortsScreen({ hideHeader = false, searchQuery = '' }: ShortsScreenProps = {}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const recentShorts = usePoliticalShortsStore((s) => s.shorts);
  const archivedShorts = usePoliticalShortsStore((s) => s.archivedShorts);
  const shortsHasMore = usePoliticalShortsStore((s) => s.shortsHasMore);
  const shortsLoadingMore = usePoliticalShortsStore((s) => s.shortsLoadingMore);
  const hydrateShorts = usePoliticalShortsStore((s) => s.hydrateShorts);
  const loadMoreShorts = usePoliticalShortsStore((s) => s.loadMoreShorts);
  const stateCode = useActiveStateStore((s) => s.stateCode);
  const myHome = useMyConstituencyStore((s) => s.home);
  const userConstituencyId = myHome ? `${stateCode}-AC-${myHome.acNo}` : undefined;

  const [scope, setScope] = useState<ShortsScope>(stateCode === 'IN' ? 'national' : 'state');
  const [period, setPeriod] = useState<ContentPeriod>('recent');
  const [playerVisible, setPlayerVisible] = useState(false);
  const [uploadVisible, setUploadVisible] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    void hydrateShorts(stateCode, period);
  }, [hydrateShorts, period, stateCode]);

  // Preserve the original targeting/visibility logic from the feed carousel.
  const shorts = useMemo(() => {
    const source = period === 'archive'
      ? [...archivedShorts, ...recentShorts.filter((short) => isInContentPeriod(short.createdAt, 'archive'))]
      : recentShorts.filter((short) => isInContentPeriod(short.createdAt, 'recent'));
    const seenIds = new Set<string>();
    let list = source.filter((short) => {
      if (seenIds.has(short.id)) return false;
      seenIds.add(short.id);
      return true;
    });
    if (scope === 'constituency') {
      if (!userConstituencyId) return [];
      list = list.filter((s) => s.constituencyId === userConstituencyId);
    } else if (scope === 'state') {
      list = list.filter((s) => s.stateCode === stateCode && s.visibilityLevel !== 'constituency');
    } else {
      list = list.filter((s) => s.visibilityLevel === 'national');
    }
    if (searchQuery && searchQuery.trim().length > 0) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (s) =>
          (s.title && s.title.toLowerCase().includes(q)) ||
          (s.channelName && s.channelName.toLowerCase().includes(q)) ||
          (s.description && s.description.toLowerCase().includes(q)) ||
          (s.hashtags && s.hashtags.some((tag: string) => tag.toLowerCase().includes(q))) ||
          (s.districtName && s.districtName.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [archivedShorts, recentShorts, scope, stateCode, userConstituencyId, searchQuery, period]);

  const openShort = useCallback((index: number) => {
    setSelectedIndex(index);
    setPlayerVisible(true);
  }, []);

  const cardWidth = (width - 16 * 2 - 10) / 2;
  const cardHeight = cardWidth * 1.55;

  const SCOPES: { key: ShortsScope; label: string; icon: string; disabled: boolean }[] = [
    { key: 'national', label: t('additionalScreenLabels.shorts.national'), icon: 'globe', disabled: false },
    { key: 'state', label: t('additionalScreenLabels.shorts.state'), icon: 'map', disabled: stateCode === 'IN' },
    { key: 'constituency', label: myHome?.name ?? t('additionalScreenLabels.shorts.area'), icon: 'location', disabled: !myHome || stateCode === 'IN' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {!hideHeader && (
        <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>{t('tabs.shorts')}</Text>
        </View>
      )}
      <CompactToolbar>
        <ChoiceMenu
          label={t('feed.selectRegion')}
          value={scope}
          options={SCOPES.map((item) => ({ value: item.key, label: item.label, disabled: item.disabled }))}
          onChange={setScope}
        />
        <ChoiceMenu<ContentPeriod>
          label={t('common.archive')}
          value={period}
          selected={period === 'archive'}
          onChange={setPeriod}
          options={[
            { value: 'recent', label: t('feed.sort.latest'), detail: t('feed.archiveRecentHint'), icon: 'time-outline' },
            { value: 'archive', label: t('common.archive'), detail: t('shorts.archiveOlderHint'), icon: 'archive-outline' },
          ]}
        />
        <ToolbarButton label={t('shorts.upload')} icon="add" primary onPress={() => setUploadVisible(true)} />
      </CompactToolbar>

      {/* Grid */}
      <FlatList
        data={shorts}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 10, paddingHorizontal: 16 }}
        contentContainerStyle={{ gap: 10, paddingBottom: 100, paddingTop: 4 }}
        onEndReached={() => {
          if (shortsHasMore[period] && shortsLoadingMore === null) {
            void loadMoreShorts(stateCode, period);
          }
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={shortsLoadingMore === period ? <Text style={[styles.periodHint, { color: colors.textMuted }]}>{t('common.loading', { defaultValue: 'Loading…' })}</Text> : null}
        renderItem={({ item, index }) => (
          <ShortCard item={item} width={cardWidth} height={cardHeight} onPress={() => openShort(index)} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="videocam-outline" size={48} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('shorts.noShorts', { defaultValue: 'No shorts at this scope' })}</Text>
            <Pressable style={[styles.emptyBtn, { backgroundColor: colors.primary }]} onPress={() => setUploadVisible(true)}>
              <Text style={styles.emptyBtnText}>{t('shorts.uploadFirst', { defaultValue: 'Upload the first one' })}</Text>
            </Pressable>
          </View>
        }
      />

      {playerVisible && (
        <ShortsPlayerModal
          visible={playerVisible}
          shorts={shorts}
          initialIndex={selectedIndex}
          onClose={() => setPlayerVisible(false)}
        />
      )}
      {uploadVisible && (
        <ComposeSheet initialKind="short" visible={uploadVisible} onClose={() => setUploadVisible(false)} />
      )}
    </View>
  );
}

function ShortCard({ item, width, height, onPress }: { item: PoliticalShort; width: number; height: number; onPress: () => void }) {
  const { colors } = useTheme();
  const visibilityColor =
    item.visibilityLevel === 'constituency' ? colors.gold : item.visibilityLevel === 'state' ? colors.teal : colors.primary;
  return (
    <Pressable onPress={onPress} style={[styles.card, { width, height, borderColor: colors.goldBorder || colors.border }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: item.gradientColors[0], borderRadius: 16 }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: item.gradientColors[1], opacity: 0.45, borderRadius: 16 }]} />
      </View>
      {item.duration > 0 && <View style={styles.durationBadge}>
        <Ionicons name="time-outline" size={10} color="#FFFFFF" />
        <Text style={styles.durationText}>{formatDuration(item.duration)}</Text>
      </View>}
      <View style={[styles.visibilityDot, { backgroundColor: visibilityColor }]} />
      <View style={styles.playIconWrap}>
        <View style={styles.playIcon}>
          <Ionicons name="play" size={22} color="#FFFFFF" style={{ marginLeft: 2 }} />
        </View>
      </View>
      <View style={styles.cardBottom}>
        <View style={[styles.stateBadge, { backgroundColor: item.stateAccent + '35' }]}>
          <Text style={[styles.stateBadgeText, { color: item.stateAccent }]}>{item.stateName}</Text>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
        <View style={styles.viewsRow}>
          <Ionicons name="eye-outline" size={10} color="#F4EBE1" />
          <Text style={styles.viewsText}>{formatCount(item.viewCount)}</Text>
        </View>
      </View>
      {item.channelVerified && (
        <View style={styles.verifiedDot}>
          <Ionicons name="checkmark-circle" size={14} color={colors.gold} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 22, fontWeight: '800' },
  periodHint: { marginLeft: 'auto', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  chipActive: {},
  card: { borderRadius: 16, overflow: 'hidden', borderWidth: 1 },
  durationBadge: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, gap: 3, zIndex: 5 },
  durationText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  visibilityDot: { position: 'absolute', top: 10, left: 10, width: 8, height: 8, borderRadius: 4, zIndex: 5 },
  playIconWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  playIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)' },
  cardBottom: { paddingHorizontal: 10, paddingBottom: 10, gap: 4 },
  stateBadge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  stateBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.3 },
  cardTitle: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', lineHeight: 16 },
  viewsRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  viewsText: { fontSize: 10, color: '#F4EBE1', fontWeight: '600' },
  verifiedDot: { position: 'absolute', bottom: 8, right: 8, zIndex: 5 },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: '700' },
  emptyBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  emptyBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
});
