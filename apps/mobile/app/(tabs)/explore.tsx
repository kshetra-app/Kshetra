import { ChoiceList, ToolbarButton, ToolbarSheet } from '../../components/CompactToolbar';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Image,
  Keyboard,
  } from 'react-native';
import { ScrollView, Pressable, TextInput } from '../../components/ControlTour';
import { FlashList } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { getPartyColor } from '../../lib/constants';
import CandidateAvatar from '../../components/CandidateAvatar';
import { useFavoritesStore } from '../../stores/favorites';
import { useActiveStateStore } from '../../stores/activeState';
import StateSwitcher from '../../components/StateSwitcher';
import AISmartSearch from '../../components/AISmartSearch';
import type { UnifiedConstituency } from '../../lib/stateDataAdapter';
import { useConstituencyDirectory } from '../../lib/useConstituencyDirectory';
import { IS_LIVE_ENVIRONMENT } from '../../lib/environment';
import { useTranslation } from 'react-i18next';
import { useResponsive } from '../../lib/responsive';
import PhotoViewerModal from '../../components/PhotoViewerModal';
import { useAffidavitStore } from '../../stores/affidavits';
import ChiefMinisterBadge from '../../components/ChiefMinisterBadge';
import AdCard from '../../components/AdCard';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';
import { AD_INSERT_INTERVAL } from '../../lib/adConfig';
import { useTheme } from '../../lib/theme';
import {
  getLocalizedConstituencyName,
  getLocalizedDistrictName,
  getLocalizedReservation,
  getLocalizedPartyName,
} from '../../lib/stateTranslations';
import { getLocalizedCandidateName, type HistoricalElectionSummary } from '../../lib/historicalPodiumStore';

function constituencyNameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(/\s*\((?:sc|st|gen)\)\s*$/i, '').replace(/[^\p{L}\p{N}]/gu, '');
}

type SortKey = 'acNo' | 'name' | 'margin_asc' | 'margin_desc';

const SORT_OPTION_KEYS: { key: SortKey; tKey: string }[] = [
  { key: 'acNo', tKey: 'explore.sort.acNo' },
  { key: 'name', tKey: 'explore.sort.name' },
  { key: 'margin_asc', tKey: 'explore.sort.marginAsc' },
  { key: 'margin_desc', tKey: 'explore.sort.marginDesc' },
];

export default function ExploreScreen() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [showAISearch, setShowAISearch] = useState(false);
  const [showStatePicker, setShowStatePicker] = useState(false);
  const [focusStateSearch, setFocusStateSearch] = useState(false);
  const [filterPanel, setFilterPanel] = useState<'all' | 'sort' | 'party' | 'district' | 'type' | null>(null);
  const [showDiscoveryHub, setShowDiscoveryHub] = useState(false);
  const [partyFilter, setPartyFilter] = useState<string | null>(null);
  const [districtFilter, setDistrictFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('acNo');
  const [photoViewer, setPhotoViewer] = useState<{ uri: string | null; name: string; party: string } | null>(null);
  const favoriteIds = useFavoritesStore((s) => s.favoriteIds);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const stateCode = useActiveStateStore((s) => s.stateCode);
  const {
    constituencies: allConstituencies,
    electionSummaries,
    status: directoryStatus,
    refresh: refreshDirectory,
  } = useConstituencyDirectory(stateCode);

  const historyByAcNo = useMemo(() => {
    const histories = new Map(electionSummaries?.map((record) => [record.acNo, record.history]));
    return new Map(allConstituencies.map(({ acNo, name }) => {
      const nameKey = constituencyNameKey(name);
      const history = (histories.get(acNo) ?? []).filter(
        (contest) => constituencyNameKey(contest.constituencyName) === nameKey,
      );
      return [acNo, history];
    }));
  }, [allConstituencies, electionSummaries]);

  /** Reset filters and search when switching state to avoid phantom empty results */
  useEffect(() => {
    setPartyFilter(null);
    setDistrictFilter(null);
    setTypeFilter(null);
    setQuery('');
    setShowFavoritesOnly(false);
  }, [stateCode]);

  /** Derive unique parties and districts from data */
  const { parties, districts } = useMemo(() => {
    const pSet = new Set<string>();
    const dSet = new Set<string>();
    for (const c of allConstituencies) {
      const party = IS_LIVE_ENVIRONMENT ? c.currentParty : c.winnerParty;
      if (party) pSet.add(party);
      dSet.add(c.district);
    }
    return {
      parties: [...pSet].sort(),
      districts: [...dSet].sort(),
    };
  }, [allConstituencies]);

  const activeFilterCount = [partyFilter, districtFilter, typeFilter].filter(Boolean).length;
  const openStatePicker = useCallback(() => {
    Keyboard.dismiss();
    setFocusStateSearch(false);
    setShowStatePicker(true);
  }, []);
  const changeStatePickerVisibility = (visible: boolean) => {
    setFocusStateSearch(false);
    setShowStatePicker(visible);
  };
  const partyLabel = (party: string) => getLocalizedPartyName(party, i18n.language) || party;
  const districtLabel = (district: string) => getLocalizedDistrictName(district, i18n.language) || district;
  const typeLabel = (type: string) => getLocalizedReservation(type, i18n.language) || type;
  const sortOptions = SORT_OPTION_KEYS.filter((option) => !IS_LIVE_ENVIRONMENT || option.key === 'acNo' || option.key === 'name')
    .map((option) => ({ value: option.key, label: t(option.tKey) }));

  const clearAllFilters = useCallback(() => {
    setPartyFilter(null);
    setDistrictFilter(null);
    setTypeFilter(null);
    setSortKey('acNo');
  }, []);

  const filtered = useMemo(() => {
    let results = allConstituencies;

    if (showFavoritesOnly) {
      results = results.filter((c) => favoriteIds.includes(c.acNo));
    }

    if (query.trim()) {
      const q = query.toLowerCase().trim();
      results = results.filter((c) => {
        const locName = getLocalizedConstituencyName(
          c.acNo,
          c.stateCode || stateCode,
          c.name,
          i18n.language,
          c.localName,
          c.localizedNames,
        );
        const locDist = getLocalizedDistrictName(c.district, i18n.language) || c.district;
        const representativeName = IS_LIVE_ENVIRONMENT ? c.currentMLA || '' : c.winnerName;
        const representativeParty = IS_LIVE_ENVIRONMENT ? c.currentParty : c.winnerParty;
        const locWinner = getLocalizedCandidateName(representativeName, i18n.language) || representativeName;
        return (
          c.name.toLowerCase().includes(q) ||
          locName.toLowerCase().includes(q) ||
          (c.localName && c.localName.toLowerCase().includes(q)) ||
          c.district.toLowerCase().includes(q) ||
          locDist.toLowerCase().includes(q) ||
          representativeName.toLowerCase().includes(q) ||
          locWinner.toLowerCase().includes(q) ||
          representativeParty.toLowerCase().includes(q) ||
          historyByAcNo.get(c.acNo)?.some((contest) =>
            contest.winnerName.toLowerCase().includes(q) ||
            contest.winnerParty.toLowerCase().includes(q),
          ) ||
          (c.runnerUp && c.runnerUp.toLowerCase().includes(q)) ||
          c.type.toLowerCase() === q ||
          String(c.acNo) === q ||
          String(c.acNo).includes(q)
        );
      });
    }

    if (partyFilter) {
      results = results.filter((c) => (IS_LIVE_ENVIRONMENT ? c.currentParty : c.winnerParty) === partyFilter);
    }
    if (districtFilter) {
      results = results.filter((c) => c.district === districtFilter);
    }
    if (typeFilter) {
      results = results.filter((c) => c.type === typeFilter);
    }

    // Sort
    const sorted = [...results];
    const q = query.toLowerCase().trim();
    if (q && sortKey === 'acNo') {
      // Prioritize name startsWith, then district startsWith, then acNo
      sorted.sort((a, b) => {
        const aNameStarts = a.name.toLowerCase().startsWith(q);
        const bNameStarts = b.name.toLowerCase().startsWith(q);
        if (aNameStarts && !bNameStarts) return -1;
        if (!aNameStarts && bNameStarts) return 1;

        const aDistStarts = a.district.toLowerCase().startsWith(q);
        const bDistStarts = b.district.toLowerCase().startsWith(q);
        if (aDistStarts && !bDistStarts) return -1;
        if (!aDistStarts && bDistStarts) return 1;

        const aRepresentative = IS_LIVE_ENVIRONMENT ? a.currentMLA || '' : a.winnerName;
        const bRepresentative = IS_LIVE_ENVIRONMENT ? b.currentMLA || '' : b.winnerName;
        const aMlaStarts = aRepresentative.toLowerCase().startsWith(q);
        const bMlaStarts = bRepresentative.toLowerCase().startsWith(q);
        if (aMlaStarts && !bMlaStarts) return -1;
        if (!aMlaStarts && bMlaStarts) return 1;

        return a.acNo - b.acNo;
      });
    } else {
      const margin = (item: UnifiedConstituency) =>
        item.margin ?? historyByAcNo.get(item.acNo)?.[0]?.margin;
      switch (sortKey) {
        case 'name':
          sorted.sort((a, b) => a.name.localeCompare(b.name));
          break;
        case 'margin_asc':
          sorted.sort((a, b) => (margin(a) ?? Number.POSITIVE_INFINITY) - (margin(b) ?? Number.POSITIVE_INFINITY));
          break;
        case 'margin_desc':
          sorted.sort((a, b) => (margin(b) ?? Number.NEGATIVE_INFINITY) - (margin(a) ?? Number.NEGATIVE_INFINITY));
          break;
        default: // acNo
          sorted.sort((a, b) => a.acNo - b.acNo);
      }
    }

    return sorted;
  }, [query, showFavoritesOnly, favoriteIds, allConstituencies, partyFilter, districtFilter, typeFilter, sortKey, i18n.language, stateCode, historyByAcNo]);

  const renderItem = useCallback(
    ({ item, index }: { item: UnifiedConstituency; index: number }) => (
      <View>
        <ConstituencyCard
          item={item}
          history={historyByAcNo.get(item.acNo)}
          isFav={isFavorite(item.acNo)}
          onPress={() => {
            Keyboard.dismiss();
            router.push(`/constituency/${item.stateCode}-AC-${item.acNo}` as any);
          }}
          onAvatarPress={(uri, name, party) => setPhotoViewer({ uri, name, party })}
          onToggleFav={() => toggleFavorite(item.acNo)}
        />
        {(index + 1) % AD_INSERT_INTERVAL === 0 && (
          <AdCard screenName="explore" slotIndex={index} />
        )}
      </View>
    ),
    [isFavorite, toggleFavorite, router, historyByAcNo],
  );

  const { insets, contentPaddingBottom } = useResponsive();

  const renderListHeader = useCallback(() => {
    if (query.trim()) {
      return (
        <View style={styles.searchNoticeRow}>
          <Text style={[styles.searchNoticeText, { color: colors.textMuted }]}>{translateScreenLabel("screenLabels.explore.value1Value2Found", { value1: filtered.length, value2: t('explore.constituencies') })}</Text>
        </View>
      );
    }

    return (
      <View>
        {stateCode !== 'IN' && <ChiefMinisterBadge key={stateCode} stateCode={stateCode} />}

        {/* Quick Nav — Parliament, AI Chat, Delimitation */}
        <ScrollView
          horizontal
          persistentScrollbar
          contentContainerStyle={styles.quickNavRow}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            style={[styles.quickNavBtn, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border }]}
            onPress={() => router.push('/parliament' as any)}
          >
            <Ionicons name="business" size={20} color={colors.teal} />
            <Text style={[styles.quickNavText, { color: colors.text }]} numberOfLines={1}>
              {t('exploreExtended.mpsParliament', { defaultValue: 'Parliament & MPs' })}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.quickNavBtn, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border }]}
            onPress={() => router.push('/ai-chat' as any)}
          >
            <Ionicons name="sparkles" size={20} color={colors.gold} />
            <Text style={[styles.quickNavText, { color: colors.text }]} numberOfLines={1}>
              {t('exploreExtended.aiChatAndSearch', { defaultValue: 'AI Chat & AI Search' })}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.quickNavBtn, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border }]}
            onPress={() => router.push('/delimitation' as any)}
          >
            <Ionicons name="resize" size={20} color={colors.primary} />
            <Text style={[styles.quickNavText, { color: colors.text }]} numberOfLines={1}>
              {t('exploreExtended.delimitation', { defaultValue: 'Delimitation' })}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.quickNavBtn, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border }]}
            onPress={() => router.push('/local-bodies' as any)}
          >
            <Ionicons name="home" size={20} color={colors.gold} />
            <Text style={[styles.quickNavText, { color: colors.text }]} numberOfLines={1}>
              {t('exploreExtended.localBodies', { defaultValue: 'Local Bodies' })}
            </Text>
          </Pressable>
        </ScrollView>

        {/* Archived until further notice: AI Smart Search (consolidated into AI Chat & AI Search) */}
        {/*
        <View style={styles.aiSearchToggleRow}>
          <Pressable
            style={[
              styles.aiSearchToggle,
              { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border },
              showAISearch && { backgroundColor: colors.goldLight, borderColor: colors.gold },
            ]}
            onPress={() => setShowAISearch((v) => !v)}
          >
            <Ionicons name="sparkles" size={14} color={showAISearch ? colors.gold : colors.textMuted} />
            <Text
              style={[
                styles.aiSearchToggleText,
                { color: colors.textSecondary },
                showAISearch && { color: colors.gold, fontWeight: '700' },
              ]}
            >
              {t('explore.aiSearch')}
            </Text>
          </Pressable>
        </View>

        {showAISearch && (
          <View style={styles.aiSearchContainer}>
            <AISmartSearch onSelect={(acNo) => {
              Keyboard.dismiss();
              router.push(`/constituency/${stateCode}-AC-${acNo}` as any);
            }} />
          </View>
        )}
        */}
      </View>
    );
  }, [stateCode, query, filtered.length, colors, t, router, showAISearch]);

  const renderEmptyComponent = useCallback(() => {
    if (stateCode === 'IN') {
      return (
        <View style={styles.emptyState}>
          <Pressable
            onPress={openStatePicker}
            accessibilityRole="button"
            accessibilityLabel={t('exploreExtended.selectAState')}
            accessibilityState={{ expanded: showStatePicker }}
            style={({ pressed }) => [styles.emptyStatePicker, pressed && { opacity: 0.72 }]}
          >
            <View style={[styles.emptyIconWrap, { backgroundColor: colors.goldLight, borderColor: colors.goldBorder || colors.border }]}>
              <Ionicons name="map" size={38} color={colors.gold} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('exploreExtended.selectAState')}</Text>
          </Pressable>
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>
            {t('exploreExtended.pleaseSelectState')}
          </Text>
        </View>
      );
    }
    if (showFavoritesOnly) {
      return (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIconWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="heart-outline" size={34} color="#EF4444" />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {t('explore.noFavoritesTitle', { defaultValue: 'No Favorite Constituencies Yet' })}
          </Text>
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>
            {t('explore.noFavoritesSubtitle', { defaultValue: 'Tap the heart icon on any constituency card to pin it here for quick access.' })}
          </Text>
          <Pressable
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.primary,
              paddingVertical: 10,
              paddingHorizontal: 18,
              borderRadius: 20,
              marginTop: 14,
            }}
            onPress={() => setShowFavoritesOnly(false)}
          >
            <Ionicons name="list-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
              {t('explore.showAll', { defaultValue: 'Browse All Constituencies' })}
            </Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.emptyState}>
        <View style={[styles.emptyIconWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search" size={34} color={colors.textMuted} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('common.noResults')}</Text>
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>
          {t('explore.noResultsHint')}
        </Text>
        {activeFilterCount > 0 && (
          <Pressable
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              paddingVertical: 8,
              paddingHorizontal: 14,
              borderRadius: 16,
              marginTop: 12,
            }}
            onPress={clearAllFilters}
          >
            <Ionicons name="close-circle-outline" size={15} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
              {t('explore.clearFilters', { defaultValue: 'Clear Active Filters' })}
            </Text>
          </Pressable>
        )}
      </View>
    );
  }, [stateCode, colors, t, showFavoritesOnly, activeFilterCount, clearAllFilters, openStatePicker, showStatePicker]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: colors.border }]}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                {t('explore.title')}
              </Text>
            </View>
            {stateCode !== 'IN' && (
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                {query.trim()
                  ? `${filtered.length} ${t('explore.constituencies')}`
                  : `${filtered.length} / ${allConstituencies.length} ${t('explore.constituencies')}${showFavoritesOnly ? ` (${t('explore.favoritesOnly')})` : ''}`}
              </Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            <StateSwitcher searchable picker={{ visible: showStatePicker, setVisible: changeStatePickerVisibility, focusSearch: focusStateSearch }} />
            <Pressable
              style={[
                styles.favFilterButton,
                { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border },
                showFavoritesOnly && { backgroundColor: colors.primaryLight },
              ]}
              onPress={() => setShowFavoritesOnly((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ checked: showFavoritesOnly }} accessibilityHint={t('explore.noFavoritesSubtitle')} accessibilityLabel={t('explore.favoritesOnly', { defaultValue: 'Favorites' })}
            >
              <Ionicons
                name={showFavoritesOnly ? 'heart' : 'heart-outline'}
                size={16}
                color={showFavoritesOnly ? colors.primary : colors.textMuted}
              />
            </Pressable>
            <Pressable
              style={[
                styles.favFilterButton,
                { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border },
              ]}
              onPress={() => setShowDiscoveryHub(true)}
              accessibilityRole="button"
              accessibilityLabel={t('discovery.tabs.guide', { defaultValue: 'Explore Guide' })}
            >
              <Ionicons name="sparkles" size={16} color={colors.gold || colors.primary} />
            </Pressable>
          </View>
        </View>

        {/* Persistent Search Bar: Permanently mounted outside virtualized list so keyboard never dismisses on typing */}
        <View style={styles.searchRow}>
          <View style={[styles.searchContainer, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border }]}>
            <Ionicons
              name="search"
              size={18}
              color={colors.textMuted}
              style={styles.searchIcon}
            />
            {stateCode === 'IN' ? (
              <Pressable style={styles.stateSearchTrigger} accessibilityRole="button"
                accessibilityLabel={t('common.search')} accessibilityHint={t('stateSwitcher.selectState')}
                onPress={() => { setFocusStateSearch(true); setShowStatePicker(true); }}>
                <Text style={[styles.stateSearchLabel, { color: colors.textMuted }]}>{t('common.search')}</Text>
              </Pressable>
            ) : <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              accessibilityLabel={t('explore.searchPlaceholder')}
              placeholder={t('common.search')}
              placeholderTextColor={colors.textMuted}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              onSubmitEditing={() => Keyboard.dismiss()}
              blurOnSubmit={false}
              autoCorrect={false}
              autoCapitalize="none"
            />}
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
          <ToolbarButton label={t('partyRegistry.title')} icon="people-outline" onPress={() => router.push('/parties')} />
          <ToolbarButton label={t('explore.filters')} icon="options-outline" count={activeFilterCount}
            selected={activeFilterCount > 0 || sortKey !== 'acNo'} onPress={() => {
              Keyboard.dismiss();
              setFilterPanel('all');
            }} />
        </View>
      </View>

      {filterPanel && (
        <ToolbarSheet title={t(filterPanel === 'all' ? 'explore.filters' : filterPanel === 'sort' ? 'explore.sortBy' : `explore.${filterPanel}`)}
          onClose={() => setFilterPanel(null)}>
          {filterPanel === 'sort' ? (
            <ChoiceList key="sort" options={sortOptions} value={sortKey} onChange={(value) => { setSortKey(value); setFilterPanel('all'); }} />
          ) : filterPanel === 'party' ? (
            <ChoiceList key="party" searchable value={partyFilter}
              options={[{ value: null, label: t('common.all') }, ...parties.map((value) => ({ value, label: partyLabel(value) }))]}
              onChange={(value) => { setPartyFilter(value); setFilterPanel('all'); }} />
          ) : filterPanel === 'district' ? (
            <ChoiceList key="district" searchable value={districtFilter}
              options={[{ value: null, label: t('common.all') }, ...districts.map((value) => ({ value, label: districtLabel(value) }))]}
              onChange={(value) => { setDistrictFilter(value); setFilterPanel('all'); }} />
          ) : filterPanel === 'type' ? (
            <ChoiceList key="type" value={typeFilter}
              options={[{ value: null, label: t('common.all') }, ...['GEN', 'SC', 'ST'].map((value) => ({ value, label: typeLabel(value) }))]}
              onChange={(value) => { setTypeFilter(value); setFilterPanel('all'); }} />
          ) : (
            <ChoiceList
              options={[
                { value: 'sort', label: t('explore.sortBy'), detail: sortOptions.find((option) => option.value === sortKey)?.label },
                { value: 'party', label: t('explore.party'), detail: partyFilter ? partyLabel(partyFilter) : t('common.all') },
                { value: 'district', label: t('explore.district'), detail: districtFilter ? districtLabel(districtFilter) : t('common.all') },
                { value: 'type', label: t('explore.type'), detail: typeFilter ? typeLabel(typeFilter) : t('common.all') },
                { value: 'reset', label: t('explore.clearFilters'), icon: 'refresh-outline' },
              ]}
              onChange={(action) => {
                if (action === 'reset') {
                  clearAllFilters();
                  return;
                }
                setFilterPanel(action);
              }}
            />
          )}
        </ToolbarSheet>
      )}

      {/* Permanently Mounted Virtualized List */}
      <FlashList
        key={stateCode}
        data={stateCode === 'IN' ? [] : filtered}
        extraData={{ stateCode, favoriteIds, showAISearch, query, sortKey, partyFilter, districtFilter, typeFilter }}
        renderItem={renderItem}
        keyExtractor={(item) => `${stateCode}-${item.acNo}`}
        ListHeaderComponent={renderListHeader()}
        ListEmptyComponent={renderEmptyComponent}
        refreshing={IS_LIVE_ENVIRONMENT && directoryStatus === 'LOADING'}
        onRefresh={IS_LIVE_ENVIRONMENT && stateCode !== 'IN' ? refreshDirectory : undefined}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(contentPaddingBottom, 110) },
        ]}
      />

      <DiscoveryHubSheet
        visible={showDiscoveryHub}
        onClose={() => setShowDiscoveryHub(false)}
        sourceScreen="explore"
      />

      <PhotoViewerModal
        visible={!!photoViewer}
        imageUri={photoViewer?.uri ?? null}
        name={photoViewer?.name ?? ''}
        party={photoViewer?.party ?? ''}
        onClose={() => setPhotoViewer(null)}
      />
    </View>
  );
}

const ConstituencyCard = React.memo(function ConstituencyCard({
  item,
  history,
  isFav,
  onPress,
  onAvatarPress,
  onToggleFav,
}: {
  item: UnifiedConstituency;
  history?: HistoricalElectionSummary[];
  isFav: boolean;
  onPress: () => void;
  onAvatarPress?: (uri: string | null, name: string, party: string) => void;
  onToggleFav?: () => void;
}) {
  const representativeParty = IS_LIVE_ENVIRONMENT ? item.currentParty : item.winnerParty;
  const representativeName = IS_LIVE_ENVIRONMENT ? item.currentMLA || '' : item.winnerName;
  const partyColor = getPartyColor(representativeParty);
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();

  const localizedName = getLocalizedConstituencyName(
    item.acNo,
    item.stateCode,
    item.name,
    i18n.language,
    item.localName,
    item.localizedNames,
  );
  const localizedDistrict = getLocalizedDistrictName(item.district, i18n.language) || item.district;
  const localizedType = getLocalizedReservation(item.type || '', i18n.language) || item.type;
  const localizedWinnerParty = getLocalizedPartyName(representativeParty, i18n.language) || representativeParty;
  const localizedWinnerName = getLocalizedCandidateName(representativeName, i18n.language) || representativeName;
  const partyRouter = useRouter();

  // Rich data badges from affidavit store
  const winnerAffidavit = item.stateCode && item.electionYear != null
    ? useAffidavitStore.getState().getWinnerAffidavit(item.stateCode, item.acNo, item.electionYear)
    : null;
  const totalAssets = winnerAffidavit?.totalAssets;
  const criminalCases = winnerAffidavit?.criminalCases;
  const isCrorepati = totalAssets != null && totalAssets >= 1_00_00_000;

  return (
    <Pressable style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border }]} onPress={onPress}>
      <View style={styles.cardLeft}>
        {representativeName ? (
          <CandidateAvatar
            key={`${item.stateCode || ''}-${representativeName}`}
            name={representativeName}
            party={representativeParty}
            size={48}
            onPress={onAvatarPress ? (uri) => { onAvatarPress(uri, representativeName, representativeParty); } : undefined}
          />
        ) : (
          <View style={[styles.unknownCandidate, { backgroundColor: colors.surfaceElevated || colors.surface, borderColor: colors.border }]}>
            <Ionicons name="person-outline" size={20} color={colors.textMuted} />
          </View>
        )}
      </View>
      <View style={styles.cardContent}>
        <Text style={[styles.cardName, { color: colors.text }]}>{localizedName}</Text>
        <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
          #{item.acNo} · {localizedDistrict} · {localizedType}
        </Text>
        <View style={styles.cardWinnerRow}>
          {IS_LIVE_ENVIRONMENT && item.currentPartyId && representativeParty ? (
            <Pressable
              accessibilityRole="link"
              style={[styles.partyBadge, { backgroundColor: partyColor }]}
              onPress={() => partyRouter.push({ pathname: '/parties/[id]', params: { id: item.currentPartyId! } })}
            >
              <Text style={styles.partyBadgeText}>{localizedWinnerParty}</Text>
            </Pressable>
          ) : representativeParty ? (
            <View style={[styles.partyBadge, { backgroundColor: partyColor }]}>
              <Text style={styles.partyBadgeText}>{localizedWinnerParty}</Text>
            </View>
          ) : null}
          <Text style={[styles.cardWinner, { color: colors.textSecondary }]} numberOfLines={1}>
            {representativeName
              ? IS_LIVE_ENVIRONMENT
                ? `${t('constituency.currentMLA')} · ${localizedWinnerName}`
                : `${localizedWinnerName} · ${item.margin != null ? item.margin.toLocaleString() : '—'}`
              : t('constituencyDirectory.officeholderUnavailable', { defaultValue: 'Representative details unavailable' })}
          </Text>
        </View>
        {!!history?.length && (
          <View style={{ gap: 3, marginTop: 6 }}>
            <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
              {t('constituency.electionHistory')}
            </Text>
            {history.slice(0, 2).map((contest, index) => {
              const name = getLocalizedCandidateName(contest.winnerName, i18n.language) || contest.winnerName;
              return (
                <Text key={`${contest.year}-${index}`} style={[styles.cardWinner, { color: colors.textSecondary }]}>
                  {contest.year} · {name} · {contest.winnerParty}
                </Text>
              );
            })}
          </View>
        )}
        {/* Transparency badges row */}
        {(isCrorepati || (criminalCases != null && criminalCases > 0)) && (
          <View style={styles.cardBadgeRow}>
            {isCrorepati && (
              <View style={[styles.cardCrorepatiBadge, { backgroundColor: colors.goldLight }]}>
                <Ionicons name="diamond" size={9} color={colors.gold} />
                <Text style={[styles.cardCrorepatiText, { color: colors.gold }]}>{t('exploreExtended.crorepati')}</Text>
              </View>
            )}
            {criminalCases != null && criminalCases > 0 && (
              <View style={[styles.cardCriminalBadge, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="alert-circle" size={9} color={colors.danger} />
                <Text style={[styles.cardCriminalText, { color: colors.danger }]}>{criminalCases} {criminalCases > 1 ? t('exploreExtended.cases') : t('exploreExtended.case')}</Text>
              </View>
            )}
          </View>
        )}
      </View>
      <Pressable
        hitSlop={10}
        onPress={(e) => {
          e.stopPropagation?.();
          onToggleFav?.();
        }}
        style={styles.cardFavButton}
        accessibilityLabel={isFav ? t('explore.removeFavorite', { defaultValue: 'Remove favorite' }) : t('explore.addFavorite', { defaultValue: 'Add favorite' })}
      >
        <Ionicons
          name={isFav ? 'heart' : 'heart-outline'}
          size={18}
          color={isFav ? colors.primary : colors.textMuted}
        />
      </Pressable>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollHeaderOnly: {
    paddingBottom: 120,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    marginRight: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  favFilterButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8BC7E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  favFilterActive: {
    backgroundColor: '#FBE8E7',
    borderColor: '#A8201A',
  },
  quickNavRow: {
    flexGrow: 1,
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  quickNavBtn: {
    flexGrow: 1,
    flexShrink: 0,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    minHeight: 58,
    borderWidth: 1,
    borderColor: '#D8BC7E',
  },
  quickNavText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#241814',
    textAlign: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#241814',
    includeFontPadding: false,
  },
  subtitle: {
    fontSize: 12,
    color: '#6D5549',
    marginTop: 2,
    includeFontPadding: false,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 6,
    gap: 8,
  },
  searchNoticeRow: {
    paddingVertical: 10,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  searchNoticeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: '#D8BC7E',
  },
  filterToggleActive: {
    backgroundColor: '#FBE8E7',
    borderColor: '#A8201A',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#241814',
    height: 44,
  },
  stateSearchTrigger: { flex: 1, minHeight: 44, justifyContent: 'center' },
  stateSearchLabel: { fontSize: 15 },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 60,
  },
  emptyStatePicker: { alignItems: 'center', alignSelf: 'stretch' },
  emptyIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#241814',
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    color: '#6D5549',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
    alignSelf: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E8DED1',
  },
  cardLeft: {
    marginRight: 12,
  },
  unknownCandidate: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  candidateAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: '#F5EFE4',
  },
  candidateAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  partyBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  partyBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  cardWinnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
    minWidth: 0,
  },
  cardContent: {
    flex: 1,
    minWidth: 0,
  },
  cardName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#241814',
    includeFontPadding: false,
  },
  cardMeta: {
    fontSize: 12,
    color: '#6D5549',
    marginTop: 2,
    includeFontPadding: false,
  },
  cardWinner: {
    fontSize: 11,
    color: '#8E7B6F',
    flex: 1,
    minWidth: 0,
    includeFontPadding: false,
  },
  aiSearchToggleRow: {
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  aiSearchToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8BC7E',
  },
  aiSearchToggleActive: {
    backgroundColor: '#F9F4E8',
    borderColor: '#C5A059',
  },
  aiSearchToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6D5549',
  },
  aiSearchToggleTextActive: {
    color: '#C5A059',
    fontWeight: '700',
  },
  aiSearchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  cardBadgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  cardCrorepatiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F59E0B10',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cardCrorepatiText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#F59E0B',
  },
  cardCriminalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EF444410',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cardCriminalText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#EF4444',
  },
  cardFavButton: {
    padding: 6,
    marginRight: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
