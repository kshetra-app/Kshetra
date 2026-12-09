import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../lib/api';
import {
  partitionConstituencyNews,
  type ConstituencyNewsScope,
} from '../lib/constituencyNewsService';
import type { NewsItem } from '../lib/newsTypes';
import { useTheme } from '../lib/theme';
import { useNewsStore } from '../stores/news';
import { ChoiceMenu, CompactToolbar, ToolbarButton } from './CompactToolbar';
import NewsCard from './NewsCard';

type Filter = ConstituencyNewsScope | 'all';
const SCOPES: readonly ConstituencyNewsScope[] = ['constituency', 'district', 'state'];
const PAGE_SIZE = 8;

interface Props {
  stateCode: string;
  constituencyId: string;
  labels: Record<ConstituencyNewsScope, string>;
  names: { constituency: readonly string[]; district: readonly string[] };
}

export default function ConstituencyNews({ stateCode, constituencyId, labels, names }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const [visibleCounts, setVisibleCounts] = useState<
    Partial<Record<ConstituencyNewsScope, number>>
  >({});
  const [reload, setReload] = useState(0);
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const bookmarks = useNewsStore((store) => store.bookmarks);
  const toggleBookmark = useNewsStore((store) => store.toggleBookmark);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    void apiClient.news
      .getFeed({
        state: stateCode,
        scope: 'constituency',
        constituencyId,
        limit: 100,
        refresh: reload > 0,
      })
      .then(({ items: articles }) => {
        if (active) setItems(articles);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [constituencyId, reload, stateCode]);

  const groups = useMemo(
    () => partitionConstituencyNews(items, stateCode, constituencyId, names),
    [constituencyId, items, names, stateCode],
  );
  const visibleScopes = filter === 'all' ? SCOPES : [filter];
  const hasStories = visibleScopes.some((scope) => groups[scope].length > 0);
  const refresh = () => {
    if (!loading) setReload((version) => version + 1);
  };

  return (
    <View>
      <CompactToolbar>
        <ChoiceMenu<Filter>
          label={t('news.selectReach')}
          icon="location-outline"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('common.all') },
            ...SCOPES.map((scope) => ({
              value: scope,
              label: labels[scope],
              detail: t(`common.scopes.${scope}`),
            })),
          ]}
        />
        <ToolbarButton label={t('common.refresh')} icon="refresh-outline" onPress={refresh} />
      </CompactToolbar>
      {loading && <ActivityIndicator style={styles.status} color={colors.primary} />}
      {failed && (
        <View style={styles.status}>
          <Text style={{ color: colors.textSecondary }}>
            {items.length ? t('news.refreshFailed') : t('common.newsUnavailableDescription')}
          </Text>
          <ToolbarButton
            label={t('common.retry')}
            value={t('common.retry')}
            icon="refresh-outline"
            onPress={refresh}
          />
        </View>
      )}
      {!loading && !failed && !hasStories && (
        <View style={styles.status}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>
            {t('screenLabels.news.noStoriesAreAvailableForThisArea')}
          </Text>
          {filter !== 'state' && groups.state.length > 0 && (
            <ToolbarButton
              label={t('news.showState', { state: labels.state })}
              value={t('news.showState', { state: labels.state })}
              icon="globe-outline"
              onPress={() => setFilter('state')}
            />
          )}
        </View>
      )}
      {visibleScopes.map((scope) => {
        const articles = groups[scope];
        if (articles.length === 0) return null;
        const limit = visibleCounts[scope] ?? PAGE_SIZE;
        return (
          <View key={scope} style={styles.section}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
              {labels[scope]} · {t(`common.scopes.${scope}`)}
            </Text>
            {articles.slice(0, limit).map((item) => (
              <NewsCard
                key={item.id}
                item={item}
                bookmarked={bookmarks.includes(item.id)}
                onToggleBookmark={() => toggleBookmark(item.id)}
              />
            ))}
            {articles.length > limit && (
              <ToolbarButton
                label={t('common.loadMore')}
                value={t('common.loadMore')}
                onPress={() =>
                  setVisibleCounts((counts) => ({ ...counts, [scope]: limit + PAGE_SIZE }))
                }
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  status: { padding: 16, gap: 12, alignItems: 'flex-start' },
  section: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  heading: { fontSize: 16, fontWeight: '700' },
});
