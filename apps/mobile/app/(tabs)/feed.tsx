import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';
import CommunityGeographySelector from '../../components/CommunityGeographySelector';
import { useCommunityGeography } from '../../lib/useCommunityGeography';
import { ChoiceList, ChoiceMenu, CompactToolbar, ToolbarButton, ToolbarSheet } from '../../components/CompactToolbar';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import React, { useState, useCallback, useMemo } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Alert,
  TextInput,
} from 'react-native';
import { Pressable } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { tapLight } from '../../lib/haptics';
import { mapSupabasePost, useFeedStore } from '../../stores/feed';
import { fetchLinkedPost } from '../../lib/supabaseDataService';
import { useShareCard } from '../../components/ShareCardPreview';
import { makePostShare } from '../../lib/shareContent';
import { useAuthStore } from '../../stores/auth';
import { getFeedReadScope } from '../../lib/feedReadScope';
import PostCard from '../../components/PostCard';
import PollCard from '../../components/PollCard';
import { useResponsive } from '../../lib/responsive';
import ComposeSheet from '../../components/ComposeSheet';
import TrendingHashtags from '../../components/TrendingHashtags';
import PostDetailModal from '../../components/PostDetailModal';
import AdCard from '../../components/AdCard';
import { AD_INSERT_INTERVAL } from '../../lib/adConfig';
import StateSwitcher from '../../components/StateSwitcher';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import {
  getLocalizedPosts,
  getLocalizedHashtag,
} from '../../lib/seedTranslations';
import type { Post, PostType, SortOrder } from '../../lib/feedTypes';
import { isInContentPeriod, type ContentPeriod } from '@kshetra/shared';
import { rankPostsV1 } from '../../lib/feedRanking';
import { useTranslation } from 'react-i18next';
import { useContentPromotionStore } from '../../stores/contentPromotion';
import { useTheme } from '../../lib/theme';
import { gateContentAction, logContentAction } from '../../lib/contentAccountability';

const FILTER_TAB_KEYS: { key: PostType | 'all'; tKey: string; icon: string }[] = [
  { key: 'all', tKey: 'feed.filters.all', icon: 'grid' },
  { key: 'discussion', tKey: 'feed.filters.discussion', icon: 'chatbubbles' },
  { key: 'news', tKey: 'feed.filters.news', icon: 'newspaper' },
  { key: 'question', tKey: 'feed.filters.question', icon: 'help-circle' },
  { key: 'poll', tKey: 'feed.filters.poll', icon: 'stats-chart' },
  { key: 'opinion', tKey: 'feed.filters.opinion', icon: 'megaphone' },
  { key: 'alert', tKey: 'feed.filters.alert', icon: 'alert-circle' },
];

const SORT_OPTIONS: { key: SortOrder; icon: string; tKey: string }[] = [
  { key: 'ranked', icon: 'sparkles-outline', tKey: 'feed.sort.forYou' },
  { key: 'latest', icon: 'time-outline', tKey: 'feed.sort.latest' },
  { key: 'top', icon: 'flame-outline', tKey: 'feed.sort.top' },
  { key: 'discussed', icon: 'chatbubbles-outline', tKey: 'feed.sort.discussed' },
  { key: 'polls', icon: 'stats-chart-outline', tKey: 'feed.sort.polls' },
];

export interface FeedScreenProps {
  hideHeader?: boolean;
}

export default function FeedScreen({ hideHeader = false }: FeedScreenProps = {}) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { postId } = useLocalSearchParams<{ postId?: string }>();
  const [composeVisible, setComposeVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | undefined>(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [detailPost, setDetailPost] = useState<Post | null>(null);
  const [autoFocusReply, setAutoFocusReply] = useState(false);
  const [filterPanel, setFilterPanel] = useState<'filters' | 'sort' | 'type' | null>(null);

  // Store selectors
  const allPosts = useFeedStore((s) => s.posts);
  const feedFilter = useFeedStore((s) => s.feedFilter);
  const selectedHashtag = useFeedStore((s) => s.selectedHashtag);
  const searchQuery = useFeedStore((s) => s.searchQuery);
  const sortBy = useFeedStore((s) => s.sortBy);
  const verifiedOnly = useFeedStore((s) => s.verifiedOnly);
  const feedPeriod = useFeedStore((s) => s.feedPeriod);
  const feedHasMore = useFeedStore((s) => s.feedHasMore);
  const feedLoadingMore = useFeedStore((s) => s.feedLoadingMore);

  const setFilter = useFeedStore((s) => s.setFilter);
  const setHashtagFilter = useFeedStore((s) => s.setHashtagFilter);
  const setSearchQuery = useFeedStore((s) => s.setSearchQuery);
  const setSortBy = useFeedStore((s) => s.setSortBy);
  const setVerifiedOnly = useFeedStore((s) => s.setVerifiedOnly);
  const setFeedPeriod = useFeedStore((s) => s.setFeedPeriod);
  const clearAllFilters = useFeedStore((s) => s.clearAllFilters);

  const addPost = useFeedStore((s) => s.addPost);
  const editPostAction = useFeedStore((s) => s.editPost);
  const deletePost = useFeedStore((s) => s.deletePost);
  const toggleReaction = useFeedStore((s) => s.toggleReaction);
  const votePoll = useFeedStore((s) => s.votePoll);
  const refreshFeed = useFeedStore((s) => s.refreshFeed);
  const refreshFeedIfStale = useFeedStore((s) => s.refreshFeedIfStale);
  const loadMoreFeed = useFeedStore((s) => s.loadMoreFeed);

  const user = useAuthStore((s) => s.user);
  const authReady = useAuthStore((s) => s.initialized);
  const userId = user?.id ?? 'anon';

  useFocusEffect(useCallback(() => {
    if (hideHeader || !authReady || typeof postId !== 'string' || !postId) return;
    let focused = true;
    void fetchLinkedPost(postId, user?.id)
      .catch(() => null)
      .then((row) => {
        if (!focused || useAuthStore.getState().user?.id !== user?.id) return;
        router.setParams({ postId: undefined });
        if (row) {
          setDetailPost(mapSupabasePost(row));
          setAutoFocusReply(false);
        } else {
          Alert.alert(t('constituency.dataUnavailable'));
        }
      });
    return () => { focused = false; };
  }, [authReady, hideHeader, postId, router, t, user?.id]));

  const { stateCode, scope: scopeFilter, constituencyId: effectiveConstituencyId } = useCommunityGeography();
  const { stateCode: feedState, constituencyId: feedConstituency } = getFeedReadScope(
    scopeFilter, stateCode, effectiveConstituencyId,
  );

  const getContentVisibilityLevel = useContentPromotionStore((s) => s.getContentVisibilityLevel);

  useFocusEffect(
    useCallback(() => {
      const refreshCurrentFeed = () => {
        void refreshFeedIfStale(feedState, feedConstituency, feedPeriod);
      };
      refreshCurrentFeed();
      const appStateSubscription = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') refreshCurrentFeed();
      });

      return () => appStateSubscription.remove();
    }, [feedConstituency, feedPeriod, refreshFeedIfStale, feedState, userId]),
  );

  // Derive filtered and sorted posts
  const posts = useMemo(() => {
    let filtered = allPosts.filter(
      (p) => !p.isDeleted && isInContentPeriod(p.createdAt, feedPeriod),
    );

    const promoLevel = (p: Post) => {
      if (p.id.startsWith('seed-') || p.isPinned) return null;
      return getContentVisibilityLevel(
        p.type === 'news' ? 'news' : p.type === 'opinion' ? 'opinion' : 'post',
        p.id,
      );
    };

    // 1. Scope Filter
    if (scopeFilter === 'constituency') {
      if (effectiveConstituencyId) {
        filtered = filtered.filter(
          (p) => p.constituencyId === effectiveConstituencyId && promoLevel(p) !== 'restricted',
        );
      } else {
        filtered = [];
      }
    } else if (scopeFilter === 'state') {
      filtered = filtered.filter(
        (p) => p.stateCode === stateCode && promoLevel(p) !== 'restricted',
      );
    } else {
      filtered = filtered.filter((p) => promoLevel(p) !== 'restricted');
    }

    // 2. Post Type Filter
    if (feedFilter !== 'all') {
      filtered = filtered.filter((p) => p.type === feedFilter);
    }

    // 3. Hashtag Filter
    if (selectedHashtag) {
      const normalizedTag = selectedHashtag.toLowerCase();
      filtered = filtered.filter((p) =>
        p.hashtags?.some((h) => h.toLowerCase() === normalizedTag),
      );
    }

    // 4. Verified Authors Only
    if (verifiedOnly) {
      filtered = filtered.filter((p) => p.author.isVerified);
    }

    // 5. Keyword Search Query
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.content.toLowerCase().includes(q) ||
          p.author.displayName.toLowerCase().includes(q) ||
          (p.constituencyName && p.constituencyName.toLowerCase().includes(q)) ||
          p.hashtags?.some((h) => h.toLowerCase().includes(q)),
      );
    }

    // 6. Sorting
    let sorted: Post[];
    if (sortBy === 'ranked') {
      sorted = rankPostsV1(filtered, {
        constituencyId: effectiveConstituencyId,
        stateCode,
      });
    } else {
      sorted = filtered.sort((a, b) => {
        // Pinned posts always remain at the top
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;

        if (sortBy === 'top') {
          return b.reactionCount - a.reactionCount;
        }
        if (sortBy === 'discussed') {
          return b.replyCount - a.replyCount;
        }
        if (sortBy === 'polls') {
          const votesA = a.poll?.totalVotes ?? 0;
          const votesB = b.poll?.totalVotes ?? 0;
          return votesB - votesA;
        }
        // Default: latest timestamp
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }

    return getLocalizedPosts(sorted, i18n.language);
  }, [
    allPosts,
    scopeFilter,
    stateCode,
    effectiveConstituencyId,
    feedFilter,
    selectedHashtag,
    verifiedOnly,
    searchQuery,
    sortBy,
    getContentVisibilityLevel,
    feedPeriod,
    i18n.language,
  ]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshFeed(feedState, feedConstituency, feedPeriod);
    } finally {
      setRefreshing(false);
    }
  }, [feedConstituency, feedPeriod, refreshFeed, feedState]);

  const changeFeedPeriod = (period: ContentPeriod) => {
    if (period === feedPeriod) return;
    tapLight();
    setFeedPeriod(period);
    void refreshFeed(feedState, feedConstituency, period);
  };

  const share = useShareCard();
  const handleShare = (post: Post) => share(makePostShare(post, t, i18n.language));

  const handleEdit = useCallback((post: Post) => {
    setEditingPost(post);
    setComposeVisible(true);
  }, []);

  const handleDelete = useCallback(
    (post: Post) => {
      if (!gateContentAction('delete_post')) return;
      Alert.alert(
        t('postCard.deleteConfirm'),
        t('postCard.deleteConfirmBody'),
        [
          { text: t('postCard.cancel'), style: 'cancel' },
          {
            text: t('postCard.delete'),
            style: 'destructive',
            onPress: async () => {
              const deleted = await deletePost(post.id);
              if (!deleted) {
                Alert.alert(t('feed.deleteFailed', { defaultValue: 'Could not delete this post. Check your connection and try again.' }));
                return;
              }
              logContentAction('delete_post', {
                type: 'post',
                id: post.id,
                screenName: 'feed',
              });
            },
          },
        ],
      );
    },
    [deletePost, t],
  );

  const handleEditSubmit = useCallback(
    async (postId: string, content: string, language?: string) => {
      return editPostAction(postId, content, undefined, language);
    },
    [editPostAction],
  );

  const handleCardPress = useCallback((post: Post) => {
    setDetailPost(post);
    setAutoFocusReply(false);
  }, []);

  const handleReplyPress = useCallback((post: Post) => {
    setDetailPost(post);
    setAutoFocusReply(true);
  }, []);

  const hasActiveCustomFilters =
    searchQuery.trim().length > 0 ||
    selectedHashtag !== null ||
    verifiedOnly ||
    feedFilter !== 'all';

  const { insets } = useResponsive();
  const typeOptions = FILTER_TAB_KEYS.map((option) => ({ value: option.key, label: t(option.tKey), icon: option.icon as keyof typeof Ionicons.glyphMap }));
  const sortOptions = SORT_OPTIONS.map((option) => ({ value: option.key, label: t(option.tKey), icon: option.icon as keyof typeof Ionicons.glyphMap }));

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Standalone Title (only when not embedded in Community tab) */}
      {!hideHeader && (
        <View style={[styles.standaloneHeader, { paddingTop: insets.top + 8, borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            {t('feed.title')}
          </Text>
        </View>
      )}

      <CompactToolbar>
        {!hideHeader && <DiscoveryGuideButton sourceScreen="feed" topic="filters" />}
        <CommunityGeographySelector />
        <ChoiceMenu<ContentPeriod>
          label={t('common.archive')}
          value={feedPeriod}
          selected={feedPeriod === 'archive'}
          onChange={changeFeedPeriod}
          options={[
            { value: 'recent', label: t('feed.sort.latest'), detail: t('feed.archiveRecentHint'), icon: 'time-outline' },
            { value: 'archive', label: t('common.archive'), detail: t('feed.archiveOlderHint'), icon: 'archive-outline' },
          ]}
        />
        <ToolbarButton
          label={t('explore.filters')}
          icon="options-outline"
          selected={hasActiveCustomFilters || sortBy !== 'ranked'}
          onPress={() => setFilterPanel('filters')}
        />
      </CompactToolbar>

      {filterPanel && (
        <ToolbarSheet
          title={t(filterPanel === 'sort' ? 'common.sortBy' : filterPanel === 'type' ? 'explore.type' : 'explore.filters')}
          onClose={() => setFilterPanel(null)}
        >
          {filterPanel === 'sort' ? (
            <ChoiceList options={sortOptions} value={sortBy}
              onChange={(value) => { tapLight(); setSortBy(value); setFilterPanel(null); }} />
          ) : filterPanel === 'type' ? (
            <ChoiceList options={typeOptions} value={feedFilter}
              onChange={(value) => { tapLight(); setFilter(value); setFilterPanel(null); }} />
          ) : (
            <ChoiceList
              value={verifiedOnly ? 'verified' : undefined}
              options={[
                { value: 'type', label: t('explore.type'), detail: typeOptions.find((option) => option.value === feedFilter)?.label, icon: 'grid-outline' },
                { value: 'sort', label: t('common.sortBy'), detail: sortOptions.find((option) => option.value === sortBy)?.label, icon: 'swap-vertical-outline' },
                { value: 'verified', label: t('feed.sort.verifiedOnly'), icon: 'shield-checkmark-outline' },
                ...(selectedHashtag ? [{ value: 'hashtag', label: `#${selectedHashtag}`, icon: 'close' as const }] : []),
                ...(searchQuery.trim() ? [{ value: 'search', label: searchQuery, icon: 'close' as const }] : []),
                { value: 'reset', label: t('feed.clearFilter'), icon: 'refresh-outline' },
                { value: 'pages', label: translateScreenLabel('pages.screenTitle'), icon: 'people-outline' },
              ]}
              onChange={(action) => {
                tapLight();
                if (action === 'sort' || action === 'type') {
                  setFilterPanel(action);
                  return;
                }
                if (action === 'verified') setVerifiedOnly(!verifiedOnly);
                if (action === 'hashtag') setHashtagFilter(null);
                if (action === 'search') setSearchQuery('');
                if (action === 'reset') clearAllFilters();
                setFilterPanel(null);
                if (action === 'pages') router.push('/pages');
              }}
            />
          )}
        </ToolbarSheet>
      )}

      {/* Posts list */}
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => {
          const isOwner = item.author.id === userId;
          return (
            <View>
              <PostCard
                post={item}
                isOwner={isOwner}
                onPress={() => handleCardPress(item)}
                onReact={async (reaction) => {
                  if (!gateContentAction('react_post')) return;
                  const saved = await toggleReaction(item.id, reaction);
                  if (!saved) {
                    Alert.alert(t('feed.reactionFailed', { defaultValue: 'Could not update your reaction. Check your connection and try again.' }));
                    return;
                  }
                  logContentAction('react_post', {
                    type: 'post',
                    id: item.id,
                    body: reaction,
                    screenName: 'feed',
                  });
                }}
                onReply={() => handleReplyPress(item)}
                onShare={() => handleShare(item)}
                onEdit={() => handleEdit(item)}
                onDelete={() => handleDelete(item)}
                onTagPress={(tag) => setHashtagFilter(tag)}
              />
              {item.poll && (
                <View style={styles.pollContainer}>
                  <PollCard
                    poll={item.poll}
                    onVote={async (optionId) => {
                      if (!gateContentAction('vote_poll')) return;
                      const saved = await votePoll(item.id, optionId);
                      if (!saved) {
                        Alert.alert(t('feed.voteFailed', { defaultValue: 'Could not record your vote. Check your connection and try again.' }));
                        return;
                      }
                      logContentAction('vote_poll', {
                        type: 'poll',
                        id: item.id,
                        body: optionId ?? '',
                        screenName: 'feed',
                      });
                    }}
                  />
                </View>
              )}
              {(index + 1) % AD_INSERT_INTERVAL === 0 && (
                <AdCard screenName="feed" slotIndex={index} />
              )}
            </View>
          );
        }}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onEndReached={() => {
          if (feedHasMore && !feedLoadingMore) {
            void loadMoreFeed(feedState, feedConstituency);
          }
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={feedLoadingMore ? <Text style={[styles.archiveFooter, { color: colors.textMuted }]}>{t('common.loading', { defaultValue: 'Loading…' })}</Text> : null}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          feedFilter === 'all' && !selectedHashtag ? (
            <TrendingHashtags
              posts={posts}
              activeTag={selectedHashtag}
              onTagPress={(tag) => setHashtagFilter(tag)}
              onClearTag={() => setHashtagFilter(null)}
            />
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="chatbubbles-outline" size={48} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {hasActiveCustomFilters ? t('feed.noResults') : t('feed.emptyFeed')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
              {hasActiveCustomFilters
                ? t('feed.noResultsSubtitle', 'Try adjusting your filters or search query.')
                : t('feed.compose')}
            </Text>
            {hasActiveCustomFilters && (
              <Pressable
                style={[styles.emptyClearBtn, { backgroundColor: colors.primary }]}
                onPress={clearAllFilters}
              >
                <Text style={styles.emptyClearBtnText}>{t('feed.clearFilter', 'Reset Filters')}</Text>
              </Pressable>
            )}
          </View>
        }
      />

      {/* Compose sheet */}
      {composeVisible && (
        <ComposeSheet
          visible={composeVisible}
          onClose={() => {
            setComposeVisible(false);
            setEditingPost(undefined);
          }}
          onSubmit={(post) => addPost(post)}
          onEditSubmit={handleEditSubmit}
          editPost={editingPost}
        />
      )}

      {/* Post Detail & Discussion Modal */}
      {detailPost && (
        <PostDetailModal
          visible={!!detailPost}
          post={detailPost}
          autoFocusReply={autoFocusReply}
          onClose={() => {
            setDetailPost(null);
            setAutoFocusReply(false);
          }}
          onEditPost={handleEdit}
        />
      )}

      {/* Floating Action Button (FAB) for Compose */}
      <Pressable
        style={[
          styles.composeFab,
          { backgroundColor: colors.primary },
        ]}
        onPress={() => {
          tapLight();
          setEditingPost(undefined);
          setComposeVisible(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('feed.compose')}
      >
        <Ionicons name="create" size={22} color="#FFFFFF" />
      </Pressable>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  standaloneHeader: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    borderBottomWidth: 0.5,
  },
  stripActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  composeFab: {
    position: 'absolute',
    bottom: 24,
    right: 18,
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 8,
    zIndex: 90,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 0.5,
    zIndex: 10,
  },
  headerLeft: {
    flex: 1,
    marginRight: 8,
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  scopeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  scopeIndicatorText: {
    fontSize: 11,
    fontWeight: '600',
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  composeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  scopeScroll: {
    flexGrow: 0,
    flexShrink: 0,
    height: 46,
    marginBottom: 4,
    zIndex: 5,
  },
  scopeScrollContent: {
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 6,
  },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    gap: 4,
  },
  scopeChipDisabled: {
    opacity: 0.35,
  },
  scopeChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scopeChipTextActive: {
    color: '#FFFFFF',
  },
  archiveFooter: {
    paddingVertical: 14,
    textAlign: 'center',
    fontSize: 12,
  },
  subMenuBar: {
    borderBottomWidth: 0.5,
    paddingVertical: 6,
  },
  subMenuContent: {
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 6,
  },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  sortChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingTop: 8,
    paddingBottom: 100,
  },
  pollContainer: {
    marginHorizontal: 16,
    marginTop: -4,
    marginBottom: 10,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 13,
  },
  emptyClearBtn: {
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  emptyClearBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
