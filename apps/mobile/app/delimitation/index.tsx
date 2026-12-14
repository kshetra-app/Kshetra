import { useShareCard } from '../../components/ShareCardPreview';
import { useReturnToOrigin } from '../../lib/navigation';
import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../../components/ControlTour';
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
const EXPLAINER_REFRESH_MS = 60_000;

export default function DelimitationHub() {
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/more');
  const { t, i18n } = useTranslation();
  const share = useShareCard();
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
  const inFlight = useRef(false);

  const refresh = useCallback(async (manual = false) => {
    if (manual) setLoading(true);
    if (inFlight.current) return;
    inFlight.current = true;
    const id = ++requestId.current;
    try {
      const result = await apiClient.delimitation.getExplainer();
      if (id !== requestId.current) return;
      setData(result);
      setError(false);
    } catch {
      if (id === requestId.current) setError(true);
    } finally {
      if (id === requestId.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, EXPLAINER_REFRESH_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      requestId.current += 1;
      inFlight.current = false;
      clearInterval(interval);
      subscription.remove();
    };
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
  const trackedIds = new Set(data?.parliament.milestones.map((event) => event.id));
  const latestEvents = events.filter((event) => trackedIds.has(event.id));
  const earlierEvents = events.filter((event) => !trackedIds.has(event.id));
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];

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
  const timelineEvent = (event: (typeof events)[number]) => (
    <View key={event.id} style={card}>
      {body(`${date(event.date)}${event.authority ? ` · ${event.authority}` : ''}`)}
      {title(event.title)}
      {event.description && body(event.description)}
      {event.sourceUrl && source(t('common.openSource'), event.sourceUrl)}
    </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.background }}>
      <CompactToolbar>
        <ToolbarButton label={t('common.back')} icon="arrow-back" onPress={goBack} />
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
              const url = CANONICAL_API_URL + '/embed/delimitation/' + current.code;
              const formatComparison = (row: { current: number; draftArithmetic: number }) =>
                number.format(row.current) + ' → ' + number.format(row.draftArithmetic);
              share({
                theme: 'election',
                label: t('delimitation.title'),
                title: stateLabel(current),
                context: t('delimitationProposal.seats'),
                summary: t('delimitationProposal.arithmetic', { percent: number.format(data.increasePercent) }),
                facts: [
                  { label: t('parliament.lokSabha'), value: formatComparison(current.lokSabha) },
                  ...(current.assembly ? [{ label: t('delimitationProposal.assembly'), value: formatComparison(current.assembly) }] : []),
                  ...(data.parliament.bills ?? []).map((bill) => ({
                    label: t(`delimitationProposal.billScope${bill.number}`, { defaultValue: bill.title }),
                    value: t(`delimitationProposal.${bill.stage}`),
                    detail: bill.date ? date(bill.date) : undefined,
                  })),
                ],
                source: t('delimitationProposal.draftSource'),
                sourceUrl: data.draftUrl,
                url,
              });
            }} />
          )}
        </CompactToolbar>
      )}
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void refresh(true)} />}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
        {error && !loading && (
          <View style={styles.notice}>
            {body(t('common.dataUnavailable'))}
            <ToolbarButton label={t('common.retry')} value={t('common.retry')} onPress={() => void refresh(true)} />
          </View>
        )}
        {loading && !data && <ActivityIndicator color={colors.primary} />}
        {data && (checkedDate || data.parliament.status === 'unavailable') && (
          <View style={styles.notice}>
            {checkedDate && body(t('delimitationProposal.checked', { date: checkedDate }))}
            {data.parliament.status === 'unavailable' && body(t('delimitationProposal.checkFailed'))}
          </View>
        )}
        {view === 'overview' && data && (
          <>
            {!!data.parliament.bills?.length && (
              <View style={card}>
                {title(t('delimitationProposal.billProgress'))}
                {data.parliament.bills.map((bill) => (
                  <View key={bill.number} style={[styles.bill, { borderTopColor: colors.border }]}>
                    <Text style={[styles.billName, { color: colors.text }]}>
                      {t(`delimitationProposal.billScope${bill.number}`, { defaultValue: bill.title })}
                    </Text>
                    {body(bill.title)}
                    <Text style={[styles.source, { color: colors.text }]}>
                      {t(`delimitationProposal.${bill.stage}`)}{bill.date ? ` · ${date(bill.date)}` : ''}
                    </Text>
                    {source(t('common.openSource'), bill.sourceUrl)}
                  </View>
                ))}
              </View>
            )}
            <View style={card}>
              {title(t('delimitationProposal.title'))}
              {body(t('delimitationProposal.explanation', { percent: number.format(data.increasePercent) }))}
              {body(t('delimitationProposal.boundaries'))}
              {source(t('delimitationProposal.draftSource'), data.draftUrl)}
              {source(t('delimitationProposal.currentOrders'), data.ordersUrl)}
            </View>
          </>
        )}
        {view === 'seats' && data && (
          <>
            {title(t('delimitationProposal.seats'))}
            {body(t('delimitationProposal.arithmetic', { percent: number.format(data.increasePercent) }))}
            {source(t('delimitationProposal.seatSource'), data.baselineUrl)}
            {visibleRows.map((row) => (
              <View key={row.code} style={card}>
                {title(stateLabel(row))}
                {([
                  { label: t('parliament.lokSabha'), seats: row.lokSabha },
                  { label: t('delimitationProposal.assembly'), seats: row.assembly },
                ]).map(({ label, seats }) => seats && (
                  <View key={label} style={styles.seatLine}>
                    {body(label)}
                    <View style={styles.seatComparison}>
                      <View>
                        {body(t('delimitation.currentSeats'))}
                        <Text style={[styles.numbers, { color: colors.text }]}>{number.format(seats.current)}</Text>
                      </View>
                      <View>
                        {body(t('delimitationProposal.draftExample'))}
                        <Text style={[styles.numbers, { color: colors.text }]}>{number.format(Math.round(seats.draftArithmetic))}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </>
        )}
        {view === 'timeline' && (
          <>
            {latestEvents.map(timelineEvent)}
            {data && (
              <View style={card}>
                {title(t('delimitationProposal.schedule'))}
                {body(t('delimitationProposal.scheduleNote'))}
                {data.calendar.map((event) => (
                  <View key={event.house} style={styles.notice}>
                    {body(`${date(event.date)} · ${t(event.house === 'lok_sabha' ? 'parliament.lokSabha' : 'parliament.rajyaSabha')}`)}
                    {source(t('common.openSource'), event.sourceUrl)}
                  </View>
                ))}
              </View>
            )}
            {!!data?.coverage.length && (
              <View style={card}>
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
            {earlierEvents.length > 0 && title(t('delimitationProposal.earlierRecords'))}
            {earlierEvents.map(timelineEvent)}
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
  bill: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 5 },
  billName: { fontSize: 16, fontWeight: '600' },
  notice: { alignItems: 'flex-start' },
  heading: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 21, flexShrink: 1 },
  seatLine: { gap: 5 },
  seatComparison: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  numbers: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sourceButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  source: { fontSize: 14, fontWeight: '600' },
});
