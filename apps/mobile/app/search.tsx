import { useReturnToOrigin } from '../lib/navigation';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Keyboard,
  ActivityIndicator,
} from 'react-native';
import { Pressable, TextInput } from '../components/ControlTour';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { globalSearch, getSearchSuggestions, type SearchResult, type SearchResultType } from '../lib/globalSearch';
import { useRecentsStore } from '../stores/recents';
import MLACard from '../components/MLACard';
import MPCard from '../components/MPCard';
import { getMLAProfileForState } from '../lib/stateDataDispatcher';
import { getMPById } from '../lib/data';
import { useTheme } from '../lib/theme';
import { useAuthStore } from '../stores/auth';
import { usePeopleSearch } from '../lib/usePeopleSearch';
import { PEOPLE_QUERY_MAX_LENGTH } from '../lib/peopleDirectory';
import { CompactToolbar, ToolbarButton } from '../components/CompactToolbar';
import { searchDiscoveryCatalog } from '../lib/discoveryCatalog';
import DiscoveryHubSheet from '../components/DiscoveryHubSheet';

const TYPE_CONFIG: Record<SearchResultType, { icon: string; color: string; label: string }> = {
  constituency: { icon: 'location', color: '#A8201A', label: 'additionalScreenLabels.search.constituency' },
  mla: { icon: 'person', color: '#145C68', label: 'additionalScreenLabels.search.mla' },
  mp: { icon: 'business', color: '#C5A059', label: 'additionalScreenLabels.search.mp' },
  person: { icon: 'person-circle', color: '#2563EB', label: 'additionalScreenLabels.search.person' },
  issue: { icon: 'megaphone', color: '#D3453E', label: 'additionalScreenLabels.search.issue' },
  post: { icon: 'chatbubble', color: '#C5A059', label: 'additionalScreenLabels.search.post' },
  promise: { icon: 'checkmark-done', color: '#C5A059', label: 'additionalScreenLabels.search.promise' },
  feature: { icon: 'sparkles', color: '#8B5CF6', label: 'additionalScreenLabels.search.feature' },
};

export default function GlobalSearchScreen() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/explore');
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { scope: initialScope, q: initialQuery } = useLocalSearchParams<{ scope?: string; q?: string }>();
  const [scope, setScope] = useState<'all' | 'people'>(initialScope === 'people' ? 'people' : 'all');
  const peopleOnly = scope === 'people';
  const viewerId = useAuthStore((state) => state.user?.id);
  const [query, setQuery] = useState(() => initialQuery?.slice(0, PEOPLE_QUERY_MAX_LENGTH) ?? '');
  const directory = usePeopleSearch(query, viewerId, true, peopleOnly);
  const [showDiscoveryHub, setShowDiscoveryHub] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const recents = useRecentsStore((s) => s.recents);
  const clearRecents = useRecentsStore((s) => s.clearRecents);

  useEffect(() => {
    if (initialQuery || initialScope === 'people') return;
    const timer = setTimeout(() => inputRef.current?.focus(), 150);
    return () => clearTimeout(timer);
  }, [initialQuery, initialScope]);

  useEffect(() => {
    if (initialQuery !== undefined) setQuery(initialQuery.slice(0, PEOPLE_QUERY_MAX_LENGTH));
  }, [initialQuery]);

  useEffect(() => {
    setScope(initialScope === 'people' ? 'people' : 'all');
  }, [initialScope]);

  const personResults = useMemo<SearchResult[]>(() => directory.people.map((person) => ({
    id: `person-${person.id}`,
    type: 'person',
    title: person.displayName,
    subtitle: t(person.isVerified ? 'profile.verified' : 'pages.personalPageTitle'),
    avatarUrl: person.avatarUrl,
    route: `/user/${person.id}`,
    score: 88,
  })), [directory.people, t]);

  const localResults = useMemo(() => globalSearch(query), [query]);

  // Local feature and guided goal matching without network/AI overhead (Batch 4)
  const featureResults = useMemo<SearchResult[]>(() => {
    if (query.trim().length < 2) return [];
    const { features, goals } = searchDiscoveryCatalog(query, t);
    const featMapped: SearchResult[] = features
      .filter((f) => !f.isDynamic)
      .slice(0, 3)
      .map((f) => ({
        id: `feature-${f.id}`,
        type: 'feature',
        title: t(f.titleKey, { defaultValue: f.id }),
        subtitle: t(f.descKey, { defaultValue: 'Feature & Help' }),
        route: f.route,
        score: 85,
      }));
    const goalMapped: SearchResult[] = goals
      .slice(0, 2)
      .map((g) => ({
        id: `goal-${g.id}`,
        type: 'feature',
        title: t(g.titleKey, { defaultValue: g.id }),
        subtitle: t(g.descKey, { defaultValue: 'Guided Goal' }),
        route: g.targetRoute || '/(tabs)',
        score: 86,
      }));
    return [...goalMapped, ...featMapped];
  }, [query, t]);

  const results = useMemo(() => {
    if (peopleOnly) return personResults;
    const combined = [...featureResults, ...personResults, ...localResults];
    return combined.sort((a, b) => b.score - a.score);
  }, [featureResults, personResults, localResults, peopleOnly]);
  const suggestions = useMemo(() => getSearchSuggestions(), []);

  const handleSelect = useCallback((item: SearchResult) => {
    Keyboard.dismiss();
    router.push(item.route as any);
  }, [router]);

  const handleSuggestion = useCallback((text: string) => {
    setQuery(text);
  }, []);

  const renderResult = useCallback(({ item }: { item: SearchResult }) => {
    // ── MLA result: render full MLACard ──────────────────────────────
    if (item.type === 'mla' && item.meta?.stateCode && item.meta?.acNo != null) {
      const mlaProfile = getMLAProfileForState(item.meta.stateCode, item.meta.acNo);
      if (mlaProfile) {
        return (
          <Pressable style={styles.cardWrapper} onPress={() => handleSelect(item)}>
            <MLACard profile={mlaProfile} />
            <View style={styles.cardChevron}>
              <Ionicons name="chevron-forward" size={14} color="#4F8EF7" />
            </View>
          </Pressable>
        );
      }
    }

    // ── MP result: render full MPCard ────────────────────────────────
    if (item.type === 'mp' && item.meta?.mpId) {
      const mpProfile = getMPById?.(item.meta.mpId);
      if (mpProfile) {
        return (
          <Pressable style={styles.cardWrapper} onPress={() => handleSelect(item)}>
            <MPCard profile={mpProfile} compact />
            <View style={styles.cardChevron}>
              <Ionicons name="chevron-forward" size={14} color="#8B5CF6" />
            </View>
          </Pressable>
        );
      }
    }

    // ── Default: flat row for constituency/issue/post/promise ────────
    const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.constituency;
    return (
      <Pressable accessibilityRole="button" style={[styles.resultCard, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => handleSelect(item)}>
        <View style={[styles.resultIcon, { backgroundColor: config.color + '20' }]}>
          {item.avatarUrl
            ? <Image source={item.avatarUrl} style={styles.resultPhoto} contentFit="cover" cachePolicy="none" />
            : <Ionicons name={config.icon as any} size={16} color={config.color} />}
        </View>
        <View style={styles.resultContent}>
          <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
          <Text style={[styles.resultSub, { color: colors.textSecondary }]} numberOfLines={2}>{item.subtitle}</Text>
        </View>
        <View style={[styles.typeBadge, { backgroundColor: config.color + '15' }]}>
          <Text style={[styles.typeBadgeText, { color: config.color }]}>{t(config.label)}</Text>
        </View>
      </Pressable>
    );
  }, [colors, handleSelect, t]);

  const showResults = peopleOnly || query.trim().length >= 1;

  const resultStatus = () => {
    if (peopleOnly && !viewerId) return (
      <Pressable accessibilityRole="button" style={styles.resultStatus} onPress={() => router.push('/auth/sign-in')}>
        <Text style={{ color: colors.primary }}>{t('peopleSearch.signIn')}</Text>
      </Pressable>
    );
    if (directory.status === 'loading' || directory.status === 'loadingMore') return (
      <ActivityIndicator accessibilityLabel={t('common.loading')} style={styles.resultStatus} color={colors.primary} />
    );
    if (directory.status === 'error' || directory.status === 'moreError') return (
      <Pressable accessibilityRole="button" style={styles.resultStatus} onPress={
        directory.status === 'moreError' ? directory.loadMore : directory.retry
      }>
        <Text style={{ color: colors.primary }}>{t('peopleSearch.unavailable')} {t('common.retry')}</Text>
      </Pressable>
    );
    if (peopleOnly && query.trim().length === 1) return (
      <Text style={[styles.resultStatus, { color: colors.textSecondary }]}>{t('peopleSearch.enterName')}</Text>
    );
    if (directory.hasMore) return (
      <Pressable accessibilityRole="button" style={styles.resultStatus} onPress={directory.loadMore}>
        <Text style={{ color: colors.primary }}>{t('peopleSearch.more')}</Text>
      </Pressable>
    );
    return null;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={colors.statusBar} />

      {/* Search Bar */}
      <View style={styles.searchBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={goBack} style={[styles.backBtn, { backgroundColor: colors.primaryLight, borderColor: colors.goldBorder || colors.border }]}>
          <Ionicons name="arrow-back" size={20} color={colors.primary} />
        </Pressable>
        <View style={[styles.inputWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search" size={16} color="#6B7280" />
          <TextInput
            ref={inputRef}
            style={[styles.input, { color: colors.text }]}
            accessibilityLabel={t(peopleOnly ? 'peopleSearch.byName' : 'search.title')}
            placeholder={t(peopleOnly ? 'peopleSearch.byName' : 'search.placeholder')}
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={PEOPLE_QUERY_MAX_LENGTH}
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
            blurOnSubmit={false}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color="#4B5563" />
            </Pressable>
          )}
        </View>
      </View>

      <CompactToolbar>
        <ToolbarButton label={t('common.all')} value={t('common.all')} selected={!peopleOnly} onPress={() => setScope('all')} />
        <ToolbarButton label={t('peopleSearch.title')} value={t('peopleSearch.title')} selected={peopleOnly} onPress={() => setScope('people')} />
        <ToolbarButton
          value={t('partyRegistry.title')}
          label={t('partyRegistry.title')}
          onPress={() => {
            Keyboard.dismiss();
            router.push('/parties');
          }}
        />
      </CompactToolbar>

      {showResults ? (
        <View style={styles.resultsList}>
          {results.length > 0 ? (
            <>
              <Text style={styles.resultCount}>{t('search.resultCount', { count: results.length })}</Text>
              <FlashList
                data={results}
                renderItem={renderResult}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                refreshing={false}
                onRefresh={viewerId && (peopleOnly || query.trim().length >= 2) ? directory.retry : undefined}
                ListFooterComponent={resultStatus()}
              />
            </>
          ) : resultStatus() ?? (
            <View style={styles.emptyState}>
              <Ionicons name="search" size={40} color="#374151" />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {peopleOnly ? t('peopleSearch.empty') : t('search.noResults')}
              </Text>
              {peopleOnly && viewerId && !query.trim() && (
                <Pressable accessibilityRole="link" onPress={() => router.push('/edit-profile')}>
                  <Text style={[styles.emptyText, { color: colors.primary }]}>{t('peopleSearch.allow')}</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.idleContent}>
          {/* Recent searches */}
          {recents.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{t('search.recentSearches')}</Text>
                <Pressable onPress={clearRecents}>
                  <Text style={styles.clearText}>{t('search.clearRecent')}</Text>
                </Pressable>
              </View>
              {recents.slice(0, 5).map((r) => (
                <Pressable
                  key={r.acNo}
                  style={styles.recentRow}
                  onPress={() => router.push(`/constituency/${r.stateCode ? `${r.stateCode}-AC-${r.acNo}` : `TS-AC-${r.acNo}`}` as any)}
                >
                  <Ionicons name="time" size={14} color="#4B5563" />
                  <Text style={styles.recentText}>{r.name}</Text>
                  <Text style={styles.recentMeta}>{r.party}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Suggestions */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('ai.suggestions')}</Text>
            <View style={styles.suggestionsWrap}>
              {suggestions.map((s) => (
                <Pressable key={s} style={styles.suggestionChip} onPress={() => handleSuggestion(s)}>
                  <Text style={styles.suggestionText}>{s}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Discovery & Guided Pathways */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('discovery.goalsHeading', { defaultValue: 'Explore by Goal' })}</Text>
            <Pressable
              style={[styles.tipCard, { borderColor: colors.goldBorder || colors.border, backgroundColor: colors.surface }]}
              onPress={() => setShowDiscoveryHub(true)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="compass" size={20} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.tipText, { marginBottom: 2, color: colors.text }]}>
                    {t('discovery.hubTitle', { defaultValue: 'POLIGRAM Discovery Hub' })}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    {t('discovery.hubSubtitle', { defaultValue: 'Explore goals, all features, and page guidance' })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </View>
            </Pressable>
          </View>

          {/* Search tips */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('search.tryDifferent')}</Text>
            <View style={styles.tipCard}>
              <Text style={styles.tipText}>{translateScreenLabel("screenLabels.search.trySearchingBy")}</Text>
              <Text style={styles.tipExample}>{translateScreenLabel("screenLabels.search.constituencyNameJubileeHills")}</Text>
              <Text style={styles.tipExample}>{translateScreenLabel("screenLabels.search.acNumber141")}</Text>
              <Text style={styles.tipExample}>{translateScreenLabel("screenLabels.search.mlaNameRevanthReddy")}</Text>
              <Text style={styles.tipExample}>{translateScreenLabel("screenLabels.search.partyBjpOrInc")}</Text>
              <Text style={styles.tipExample}>{translateScreenLabel("screenLabels.search.issueWaterSupply")}</Text>
            </View>
          </View>
        </View>
      )}

      <DiscoveryHubSheet
        visible={showDiscoveryHub}
        onClose={() => setShowDiscoveryHub(false)}
        sourceScreen="search"
        topic={scope === 'people' ? 'people' : 'query'}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  searchBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  backBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  inputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingHorizontal: 12, gap: 8, borderWidth: 1 },
  input: { flex: 1, fontSize: 15, paddingVertical: 12 },

  resultsList: { flex: 1, paddingHorizontal: 12, paddingTop: 8 },
  resultStatus: { padding: 16, textAlign: 'center', alignItems: 'center' },
  resultCount: { fontSize: 11, fontWeight: '600', marginBottom: 8, marginLeft: 4 },

  // Rich card wrapper (MLA / MP results)
  cardWrapper: {
    marginBottom: 8,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
  },
  cardChevron: {
    position: 'absolute',
    top: 16,
    right: 14,
  },

  // Flat row (other result types)
  resultCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, padding: 10, marginBottom: 4, gap: 10, borderWidth: 1 },
  resultIcon: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  resultPhoto: { width: 32, height: 32, borderRadius: 8 },
  resultContent: { flex: 1 },
  resultTitle: { fontSize: 14, fontWeight: '700' },
  resultSub: { fontSize: 11, marginTop: 1 },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  typeBadgeText: { fontSize: 9, fontWeight: '800' },

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 14 },

  idleContent: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  clearText: { fontSize: 12, fontWeight: '600' },

  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 0.5 },
  recentText: { flex: 1, fontSize: 14, fontWeight: '600' },
  recentMeta: { fontSize: 12, fontWeight: '600' },

  suggestionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  suggestionChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1 },
  suggestionText: { fontSize: 12, fontWeight: '600' },

  tipCard: { borderRadius: 10, padding: 12, borderWidth: 1 },
  tipText: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  tipExample: { fontSize: 12, lineHeight: 20 },
});
