import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { DelimitationExplainerDTO } from '@kshetra/shared';
import { ChoiceMenu, CompactToolbar, ToolbarButton } from '../../components/CompactToolbar';
import { apiClient, CANONICAL_API_URL } from '../../lib/api';
import { getLocalizedStateName } from '../../lib/seedTranslations';
import { useTheme } from '../../lib/theme';
import { useActiveStateStore } from '../../stores/activeState';

type Tab = 'overview' | 'seats' | 'timeline';

export default function DelimitationHub() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { tab, state } = useLocalSearchParams<{ tab?: string; state?: string }>();
  const mapState = useActiveStateStore((store) => store.stateCode);
  const [view, setView] = useState<Tab>(
    tab === 'seats' || tab === 'projections' ? 'seats' : tab === 'timeline' ? 'timeline' : 'overview',
  );
  const [selectedCode, setSelectedCode] = useState<string | null>(
    (state ?? (mapState === 'IN' ? '' : mapState)).toUpperCase() || null,
  );
  const [data, setData] = useState<DelimitationExplainerDTO>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const result = await apiClient.delimitation.getExplainer();
      if (id !== requestId.current) return;
      setData(result);
      setError(false);
    } catch {
      if (id === requestId.current) setError(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]));

  const date = (value: string) => new Date(value).toLocaleDateString(i18n.language, {
    dateStyle: 'medium', timeZone: 'Asia/Kolkata',
  });
  const checkedDate = data?.parliament.checkedAt
    ? new Date(data.parliament.checkedAt).toLocaleString(i18n.language, {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
      })
    : null;
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  const stateLabel = (row: DelimitationExplainerDTO['rows'][number]) =>
    getLocalizedStateName(row.code, i18n.language, row.name);
  const current = data?.rows.find((row) => row.code === selectedCode);
  const visibleRows = current ? [current] : data?.rows ?? [];
  const events = [...(data?.timeline.events ?? [])]
    .filter((event) => event.verified && event.sourceUrl)
    .sort((a, b) => b.date.localeCompare(a.date));

  const title = (value: string) => (
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{value}</Text>
  );
  const body = (value: string) => (
    <Text style={[styles.body, { color: colors.textSecondary }]}>{value}</Text>
  );
  const source = (label: string, url: string) => (
    <Pressable
      accessibilityRole="link"
      onPress={() => { void Linking.openURL(url).catch(() => Alert.alert(t('common.error'))); }}
      style={styles.sourceButton}
    >
      <Text style={[styles.source, { color: colors.primary }]}>{label} ↗</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.background }}>
      <CompactToolbar>
        <ToolbarButton label={t('common.back')} icon="arrow-back" onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/(tabs)/more');
        }} />
        <Text accessibilityRole="header" style={[styles.header, { color: colors.text }]}>{t('delimitation.title')}</Text>
        <ChoiceMenu<Tab>
          label={t('delimitation.title')}
          value={view}
          onChange={setView}
          options={[
            { value: 'overview', label: t('delimitation.overview') },
            { value: 'seats', label: t('delimitationProposal.seats') },
            { value: 'timeline', label: t('delimitation.timeline') },
          ]}
        />
        <DiscoveryGuideButton sourceScreen="delimitation_index" topic={view} />
      </CompactToolbar>
      {view === 'seats' && data && (
        <CompactToolbar>
          <ChoiceMenu<string | null>
            label={t('stateSwitcher.selectState')}
            icon="location-outline"
            value={current?.code ?? null}
            onChange={setSelectedCode}
            searchable
            options={[
              { value: null, label: t('delimitationProposal.allStates') },
              ...data.rows.map((row) => ({ value: row.code, label: stateLabel(row) })),
            ]}
          />
          {current && (
            <ToolbarButton label={t('common.share')} icon="share-social-outline" onPress={() => {
              const url = `${CANONICAL_API_URL}/embed/delimitation/${current.code}`;
              void Share.share({ message: `${stateLabel(current)} · ${t('delimitation.title')}\n${url}` })
                .catch(() => Alert.alert(t('common.error')));
            }} />
          )}
        </CompactToolbar>
      )}
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
        {error && !loading && (
          <View style={styles.notice}>
            {body(t('common.dataUnavailable'))}
            <ToolbarButton label={t('common.retry')} value={t('common.retry')} onPress={() => void refresh()} />
          </View>
        )}
        {loading && !data && <ActivityIndicator color={colors.primary} />}
        {view === 'overview' && data && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {title(t('delimitationProposal.title'))}
            {body(data.billTitle)}
            {body(t('delimitationProposal.explanation', { percent: number.format(data.increasePercent) }))}
            {body(t('delimitationProposal.boundaries'))}
            {source(t('delimitationProposal.draftSource'), data.draftUrl)}
            {source(t('delimitationProposal.currentOrders'), data.ordersUrl)}
          </View>
        )}
        {view === 'seats' && data && (
          <>
            {title(t('delimitationProposal.seats'))}
            {body(t('delimitationProposal.arithmetic', { percent: number.format(data.increasePercent) }))}
            {source(t('delimitationProposal.seatSource'), data.baselineUrl)}
            {visibleRows.map((row) => (
              <View key={row.code} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {title(stateLabel(row))}
                {([
                  { label: t('parliament.lokSabha'), seats: row.lokSabha },
                  { label: t('delimitationProposal.assembly'), seats: row.assembly },
                ]).map(({ label, seats }) => seats && (
                  <View key={label} style={styles.seatLine}>
                    {body(label)}
                    <Text style={[styles.numbers, { color: colors.text }]}>
                      {number.format(seats.current)} → {number.format(seats.draftArithmetic)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </>
        )}
        {view === 'timeline' && (
          <>
            {data && (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {title(t('delimitationProposal.schedule'))}
                {body(t('delimitationProposal.scheduleNote'))}
                {data.calendar.map((event) => (
                  <View key={event.house} style={styles.notice}>
                    {body(`${date(event.date)} · ${t(event.house === 'lok_sabha' ? 'parliament.lokSabha' : 'parliament.rajyaSabha')}`)}
                    {source(t('common.openSource'), event.sourceUrl)}
                  </View>
                ))}
                {checkedDate && body(t('delimitationProposal.checked', { date: checkedDate }))}
                {data.parliament.status === 'unavailable' && body(t('delimitationProposal.checkFailed'))}
              </View>
            )}
            {events.map((event) => (
              <View key={event.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {body(`${date(event.date)}${event.authority ? ` · ${event.authority}` : ''}`)}
                {title(event.title)}
                {event.description && body(event.description)}
                {event.sourceUrl && source(t('common.openSource'), event.sourceUrl)}
              </View>
            ))}
            {!!data?.coverage.length && (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {title(t('tabs.news'))}
                {body('Akashvani News')}
                {data.coverage.map((article) => (
                  <View key={article.url}>
                    {body(date(article.publishedAt))}
                    {source(article.title, article.url)}
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flex: 1, minWidth: 0, fontSize: 17, fontWeight: '700' },
  content: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, gap: 8 },
  notice: { alignItems: 'flex-start' },
  heading: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 21, flexShrink: 1 },
  seatLine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' },
  numbers: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sourceButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  source: { fontSize: 14, fontWeight: '600' },
});
