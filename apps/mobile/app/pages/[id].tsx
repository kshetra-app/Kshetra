import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useShareCard } from '../../components/ShareCardPreview';
import { makePostShare, publicShareUrl, shareExcerpt } from '../../lib/shareContent';
import { useTranslation } from 'react-i18next';
import type { PageDTO } from '@kshetra/shared';
import { apiClient } from '../../lib/api';
import { fetchPartyPagePosts } from '../../lib/supabaseDataService';
import { useTheme } from '../../lib/theme';
import { useAuthStore } from '../../stores/auth';
import { mapSupabasePost } from '../../stores/feed';
import type { Post } from '../../lib/feedTypes';
import { CompactToolbar, ToolbarButton } from '../../components/CompactToolbar';
import ContributorWorks from '../../components/ContributorWorks';
import PostCard from '../../components/PostCard';
import PostDetailModal from '../../components/PostDetailModal';
import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';

const PAGE_SIZE = 20;

export default function PublisherPageRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const viewerId = useAuthStore((state) => state.user?.id);
  return <PublisherPage key={JSON.stringify([id, viewerId])} id={id} viewerId={viewerId} />;
}

function PublisherPage({ id, viewerId }: { id: string; viewerId?: string }) {
  const { t, i18n } = useTranslation();
  const share = useShareCard();
  const { colors } = useTheme();
  const router = useRouter();
  const [page, setPage] = useState<PageDTO>();
  const [tab, setTab] = useState<'posts' | 'shorts'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [detail, setDetail] = useState<Post>();
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    const load = async () => {
      const response = await apiClient.get<{ page: PageDTO }>(`/api/v1/pages/${encodeURIComponent(id)}`, { authPolicy: 'public' });
      if (!active) return;
      const publisher = response.data.page;
      if (publisher.partyId) {
        router.replace({ pathname: '/parties/[id]', params: { id: publisher.partyId } });
        return;
      }
      setPage(publisher);
      const rows = await fetchPartyPagePosts(publisher.id, viewerId, PAGE_SIZE + 1, offset);
      if (!active) return;
      const next = rows.slice(0, PAGE_SIZE).map(mapSupabasePost);
      setPosts((current) => [...new Map([...(offset ? current : []), ...next].map((post) => [post.id, post])).values()]);
      setHasMore(rows.length > PAGE_SIZE);
    };
    void load().catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, viewerId, offset, revision, router]));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{
        headerShown: true,
        title: page?.title ?? t('pages.screenTitle'),
        headerRight: () => <DiscoveryGuideButton sourceScreen="publisher_page" />,
      }} />
      <FlatList
        contentContainerStyle={styles.body}
        data={tab === 'posts' ? posts : []}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <PostCard post={item} onPress={() => setDetail(item)} onReply={() => setDetail(item)} onShare={() => share(makePostShare(item, t, i18n.language))} />}
        ListHeaderComponent={page ? <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>{page.title}</Text>
          <Text style={{ color: colors.textSecondary }}>@{page.handle}</Text>
          {page.bio && <Text style={{ color: colors.text }}>{page.bio}</Text>}
          <CompactToolbar>
            <ToolbarButton label={t('common.share')} icon="share-social-outline" onPress={() => {
              const url = publicShareUrl('page', page.id);
              share(url ? { theme: 'identity', label: t('pages.title'), title: page.title, context: '@' + page.handle, summary: shareExcerpt(page.bio, 220), url } : undefined);
            }} />
            <ToolbarButton label={t('profile.posts')} value={t('profile.posts')} selected={tab === 'posts'} onPress={() => setTab('posts')} />
            <ToolbarButton label={t('tabs.shorts')} value={t('tabs.shorts')} selected={tab === 'shorts'} onPress={() => setTab('shorts')} />
          </CompactToolbar>
          {tab === 'shorts' && <ContributorWorks pageId={page.id} kind="shorts" />}
        </View> : null}
        ListEmptyComponent={!loading && !failed && page && tab === 'posts' ? <Text style={{ color: colors.textSecondary }}>{t('profile.noPublicPosts')}</Text> : null}
        ListFooterComponent={tab !== 'posts' ? null : loading ? <ActivityIndicator color={colors.primary} /> : failed ? (
          <ToolbarButton label={t('common.retry')} value={t('common.retry')} icon="refresh" onPress={() => setRevision((value) => value + 1)} />
        ) : hasMore ? (
          <ToolbarButton label={t('common.loadMore')} value={t('common.loadMore')} onPress={() => setOffset((value) => value + PAGE_SIZE)} />
        ) : null}
      />
      {detail && <PostDetailModal visible post={detail} onClose={() => setDetail(undefined)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800' },
  header: { gap: 8, marginBottom: 12 },
});
