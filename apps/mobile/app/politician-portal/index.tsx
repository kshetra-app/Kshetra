import { useState, useMemo, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Pressable } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePoliticianPortalStore } from '../../stores/politicianPortal';
import PoliticianPortalCard from '../../components/PoliticianPortalCard';
import EventCard from '../../components/EventCard';
import ManifestoCard from '../../components/ManifestoCard';
import { useTheme } from '../../lib/theme';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';
import { IS_LIVE_ENVIRONMENT } from '../../lib/environment';
import { isArchivedDiscoveryRoute } from '../../lib/discoveryCatalog';

type Tab = 'politicians' | 'events' | 'manifestos' | 'surveys';

const TAB_KEYS: { key: Tab; i18nKey: string; icon: string }[] = [
  { key: 'politicians', i18nKey: 'pages.tabPoliticians', icon: 'people' },
  { key: 'events', i18nKey: 'politicianPortal.tabs.events', icon: 'calendar' },
  { key: 'manifestos', i18nKey: 'politicianPortal.tabs.manifesto', icon: 'document-text' },
  { key: 'surveys', i18nKey: 'politicianPortal.tabs.surveys', icon: 'bar-chart' },
];

export default function PoliticianPortalScreen() {
  if (isArchivedDiscoveryRoute('/politician-portal')) {
    return <Redirect href="/(tabs)/more" />;
  }
  return <PoliticianPortalContent />;
}

function PoliticianPortalContent() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState<Tab>('politicians');
  const [refreshing, setRefreshing] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);
  const insets = useSafeAreaInsets();

  const politicians = usePoliticianPortalStore((s) => s.politicians);
  const events = usePoliticianPortalStore((s) => s.events);
  const manifestos = usePoliticianPortalStore((s) => s.manifestos);
  const surveys = usePoliticianPortalStore((s) => s.surveys);
  const rsvpEvent = usePoliticianPortalStore((s) => s.rsvpEvent);
  const loadPortal = usePoliticianPortalStore((s) => s.loadPortal);
  const portalLoadStatus = usePoliticianPortalStore((s) => s.portalLoadStatus);
  const portalLoadErrors = usePoliticianPortalStore((s) => s.portalLoadErrors);

  useEffect(() => {
    if (IS_LIVE_ENVIRONMENT) void loadPortal();
  }, [loadPortal]);

  const upcomingEvents = useMemo(() => {
    return events
      .filter((e) => new Date(e.startTime).getTime() > Date.now() && e.status !== 'cancelled')
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [events]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPortal();
    setRefreshing(false);
  }, [loadPortal]);

  const selectedTabHasData =
    (activeTab === 'politicians' && politicians.length > 0) ||
    (activeTab === 'events' && events.length > 0) ||
    (activeTab === 'manifestos' && manifestos.length > 0) ||
    (activeTab === 'surveys' && surveys.length > 0);

  const showLiveLoadState = IS_LIVE_ENVIRONMENT && !selectedTabHasData;
  const selectedTabFailed = portalLoadErrors.includes(activeTab);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: t('politicianPortal.screenTitle'),
          headerShown: true,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.primary,
          headerRight: () => (
            <Pressable
              accessibilityLabel={t('discovery.pageHelp.openHelp', { defaultValue: 'Page Help' })}
              style={{ padding: 4 }}
              onPress={() => setHelpVisible(true)}
            >
              <Ionicons name="help-circle-outline" size={22} color={colors.primary} />
            </Pressable>
          ),
        }}
      />

      {/* Tab Bar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.tabBar, { borderBottomColor: colors.border }]} contentContainerStyle={styles.tabBarContent}>
        {TAB_KEYS.map((tab) => (
          <Pressable
            key={tab.key}
            style={[
              styles.tab,
              { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 },
              activeTab === tab.key && { backgroundColor: colors.primary, borderColor: colors.primary },
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === tab.key }}
            onPress={() => setActiveTab(tab.key)}
          >
            <Ionicons name={(activeTab === tab.key ? tab.icon : `${tab.icon}-outline`) as any} size={16} color={activeTab === tab.key ? '#FFFFFF' : colors.textMuted} />
            <Text style={[styles.tabLabel, { color: colors.textSecondary }, activeTab === tab.key && { color: '#FFFFFF', fontWeight: '700' }]}>{t(tab.i18nKey)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView style={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
        {IS_LIVE_ENVIRONMENT && (portalLoadStatus === 'idle' || portalLoadStatus === 'loading') && (
          <View style={styles.emptyState}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('common.loading')}</Text>
          </View>
        )}

        {IS_LIVE_ENVIRONMENT && (portalLoadStatus === 'error' || portalLoadStatus === 'partial') && showLiveLoadState && selectedTabFailed && (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('common.error')}</Text>
            <Pressable style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => void loadPortal()}>
              <Text style={styles.retryLabel}>{t('common.retry')}</Text>
            </Pressable>
          </View>
        )}

        {activeTab === 'politicians' && (
          <>
            <Text style={styles.sectionTitle}>{t('politicianPortal.registeredPoliticians')}</Text>
            {politicians.map((p) => (
              <PoliticianPortalCard key={p.id} politician={p} />
            ))}
            {IS_LIVE_ENVIRONMENT && (portalLoadStatus === 'loaded' || portalLoadStatus === 'partial') && !selectedTabFailed && politicians.length === 0 && <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('common.noResults')}</Text>}
          </>
        )}

        {activeTab === 'events' && (
          <>
            {upcomingEvents.length > 0 && (
              <View>
                <Text style={styles.sectionTitle}>{t('politicianPortal.upcomingEvents')}</Text>
                {upcomingEvents.map((e) => (
                  <EventCard key={e.id} event={e} onRSVP={() => rsvpEvent(e.id)} />
                ))}
              </View>
            )}
            <Text style={styles.sectionTitle}>{t('politicianPortal.allEvents')}</Text>
            {events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
            {IS_LIVE_ENVIRONMENT && (portalLoadStatus === 'loaded' || portalLoadStatus === 'partial') && !selectedTabFailed && events.length === 0 && <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('common.noResults')}</Text>}
          </>
        )}

        {activeTab === 'manifestos' && (
          <>
            <Text style={styles.sectionTitle}>{t('politicianPortal.eManifestos')}</Text>
            {manifestos.map((m) => (
              <ManifestoCard key={m.id} manifesto={m} />
            ))}
            {IS_LIVE_ENVIRONMENT && (portalLoadStatus === 'loaded' || portalLoadStatus === 'partial') && !selectedTabFailed && manifestos.length === 0 && <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('common.noResults')}</Text>}
          </>
        )}

        {activeTab === 'surveys' && (
          <>
            <Text style={styles.sectionTitle}>{t('politicianPortal.opinionSurveys')}</Text>
            {surveys.map((s) => (
              <View key={s.id} style={styles.surveyCard}>
                <Text style={styles.surveyQuestion}>{s.title}</Text>
                <Text style={styles.surveyMeta}>{s.description}{s.responseCount !== null ? ` · ${t('politicianPortal.responsesCount', { count: s.responseCount })}` : ''}</Text>
                {s.questions.slice(0, 3).map((q) => (
                  <View key={q.id} style={styles.optionRow}>
                    <Text style={styles.optionLabel} numberOfLines={1}>{q.text}</Text>
                    <View style={[styles.typePill, { backgroundColor: q.isRequired ? '#EF444420' : '#6B728020' }]}>
                      <Text style={[styles.typeText, { color: q.isRequired ? '#EF4444' : '#6B7280' }]}>{q.type}</Text>
                    </View>
                  </View>
                ))}
                {s.results && (
                  <Text style={styles.resultsLabel}>{t('politicianPortal.completedResponses', { count: s.results.totalResponses })}</Text>
                )}
              </View>
            ))}
            {IS_LIVE_ENVIRONMENT && (portalLoadStatus === 'loaded' || portalLoadStatus === 'partial') && !selectedTabFailed && surveys.length === 0 && <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('common.noResults')}</Text>}
          </>
        )}

        <View style={{ height: insets.bottom + 100 }} />
      </ScrollView>

      {/* Contextual Guidance */}
      <DiscoveryHubSheet
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        sourceScreen="politician-portal"
        topic={activeTab}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: { maxHeight: 48, borderBottomWidth: 1 },
  tabBarContent: { paddingHorizontal: 12, gap: 4, alignItems: 'center' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  tabActive: {},
  tabLabel: { fontSize: 12, fontWeight: '600' },
  tabLabelActive: { fontWeight: '700' },
  content: { flex: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginHorizontal: 16, marginTop: 16, marginBottom: 10 },
  surveyCard: { borderRadius: 16, marginHorizontal: 16, marginVertical: 6, padding: 14, borderWidth: 1 },
  surveyQuestion: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  surveyMeta: { fontSize: 11, marginBottom: 10 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  optionLabel: { fontSize: 12, width: 100 },
  optionBar: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  optionBarFill: { height: '100%', borderRadius: 4 },
  optionPct: { fontSize: 12, fontWeight: '700', width: 36, textAlign: 'right' },
  typePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  typeText: { fontSize: 9, fontWeight: '700' },
  resultsLabel: { fontSize: 11, fontWeight: '600', marginTop: 8 },
  emptyState: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 36, paddingHorizontal: 24 },
  emptyText: { textAlign: 'center', fontSize: 13, paddingVertical: 12 },
  retryButton: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8 },
  retryLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
