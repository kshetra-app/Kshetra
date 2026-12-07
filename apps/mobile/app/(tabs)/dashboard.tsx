import { useReturnToOrigin } from '../../lib/navigation';
import { ChoiceList, ChoiceMenu, CompactToolbar, ToolbarButton, ToolbarSheet } from '../../components/CompactToolbar';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { apiClient } from '../../lib/api';
import { validWebLink } from '../../lib/feedAttachments';
import { getUnifiedConstituenciesForState } from '../../lib/stateDataAdapter';
import { useState, useMemo, Component, useEffect, useCallback, type ReactNode } from 'react';
import {
  Alert,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Share,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { getCivicIssueScopeKey, useCivicStore } from '../../stores/civic';
import IssueCard from '../../components/IssueCard';
import ReportIssueSheet from '../../components/ReportIssueSheet';
import ExportSheet from '../../components/ExportSheet';
import { ISSUE_CATEGORY_CONFIG, resolvePromiseScope } from '../../lib/civicTypes';
import { useResponsive } from '../../lib/responsive';
import PromiseCard from '../../components/PromiseCard';
import type { IssueCategory, IssueStatus, CivicScope, PromiseScopeSelection } from '../../lib/civicTypes';
import { useTranslation } from 'react-i18next';
import { useActiveStateStore } from '../../stores/activeState';
import { resolveConstituencyForState, useMyConstituencyStore } from '../../stores/myConstituency';
import { usePromiseStore } from '../../stores/promises';
import { useAuthStore } from '../../stores/auth';
import { STATES } from '@kshetra/shared';
import { IS_LIVE_ENVIRONMENT } from '../../lib/environment';
import i18n from '../../i18n';
import { useTheme } from '../../lib/theme';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';
import { gateContentAction, logContentAction } from '../../lib/contentAccountability';
import { setCivicIssueRealtimeScope } from '../../lib/realtimeService';
import StateSwitcher from '../../components/StateSwitcher';
import { getLocalizedStateName } from '../../lib/seedTranslations';

const SCOPE_OPTIONS: { key: CivicScope; icon: string; tKey: string }[] = [
  { key: 'constituency', icon: 'location', tKey: 'common.scopes.myConstituency' },
  { key: 'state', icon: 'map', tKey: 'common.scopes.myState' },
  { key: 'national', icon: 'globe', tKey: 'common.scopes.national' },
];

// ─── Error Boundary to prevent Fabric native crashes ───
class DashboardErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: string }
> {
  state = { hasError: false, error: '' };
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, error: err.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, backgroundColor: '#FAF6EE', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <Ionicons name="warning" size={48} color="#A8201A" />
          <Text style={{ color: '#16100E', fontSize: 18, fontWeight: '700', marginTop: 12 }}>{i18n.t('common.error', { defaultValue: 'Dashboard Error' })}</Text>
          <Text style={{ color: '#5C554E', fontSize: 13, marginTop: 8, textAlign: 'center' }}>{this.state.error}</Text>
          <Pressable
            style={{ marginTop: 16, backgroundColor: '#A8201A', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 }}
            onPress={() => this.setState({ hasError: false, error: '' })}
          >
            <Text style={{ color: '#FAF6EE', fontWeight: '700' }}>{i18n.t('common.retry', { defaultValue: 'Retry' })}</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

type DashboardTab = 'issues' | 'activity' | 'promises';

const TAB_KEYS: { key: DashboardTab; tKey: string; icon: string }[] = [
  { key: 'issues', tKey: 'dashboard.tabs.issues', icon: 'alert-circle' },
  { key: 'promises', tKey: 'dashboard.tabs.promises', icon: 'ribbon' },
  { key: 'activity', tKey: 'profileExtended.activity', icon: 'pulse' },
];

const STATUS_FILTER_KEYS: { key: IssueStatus | 'all'; tKey: string }[] = [
  { key: 'all', tKey: 'dashboard.statusFilters.all' },
  { key: 'open', tKey: 'dashboard.statusFilters.open' },
  { key: 'acknowledged', tKey: 'dashboard.statusFilters.acknowledged' },
  { key: 'in_progress', tKey: 'dashboard.statusFilters.inProgress' },
  { key: 'resolved', tKey: 'dashboard.statusFilters.resolved' },
];

export default function DashboardScreen() {
  return (
    <DashboardErrorBoundary>
      <DashboardContent />
    </DashboardErrorBoundary>
  );
}

function DashboardContent() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t, i18n: translations } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/more');
  const [activeTab, setActiveTab] = useState<DashboardTab>('issues');
  const [promiseSelection, setPromiseSelection] = useState<PromiseScopeSelection | null>(null);
  const [reportVisible, setReportVisible] = useState(false);
  const [exportVisible, setExportVisible] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);

  // Stores — select raw state, never call methods inside selectors
  const stateCode = useActiveStateStore((s) => s.stateCode);
  const myHome = useMyConstituencyStore((s) => s.home);
  const scopeFilter = useCivicStore((s) => s.scopeFilter);
  const setScopeFilter = useCivicStore((s) => s.setScopeFilter);
  const issueFilter = useCivicStore((s) => s.issueFilter);
  const statusFilter = useCivicStore((s) => s.statusFilter);
  const allIssues = useCivicStore((s) => s.issues);
  const allHeadlines = useCivicStore((s) => s.headlines);
  const toggleUpvote = useCivicStore((s) => s.toggleUpvote);
  const toggleFollow = useCivicStore((s) => s.toggleFollow);
  const shareIssue = useCivicStore((s) => s.shareIssue);
  const addIssue = useCivicStore((s) => s.addIssue);
  const setIssueFilter = useCivicStore((s) => s.setIssueFilter);
  const setStatusFilter = useCivicStore((s) => s.setStatusFilter);
  const issueLoadStatus = useCivicStore((s) => s.issueLoadStatus);
  const issueLoadScopeKey = useCivicStore((s) => s.issueLoadScopeKey);
  const issueLoadTotal = useCivicStore((s) => s.issueLoadTotal);
  const issueLoadPage = useCivicStore((s) => s.issueLoadPage);
  const issueLoadLimit = useCivicStore((s) => s.issueLoadLimit);
  const issueLoadMoreError = useCivicStore((s) => s.issueLoadMoreError);
  const issueRefreshing = useCivicStore((s) => s.issueRefreshing);
  const issueRefreshError = useCivicStore((s) => s.issueRefreshError);
  const loadIssuesForScope = useCivicStore((s) => s.loadIssuesForScope);
  const loadMoreIssuesForScope = useCivicStore((s) => s.loadMoreIssuesForScope);

  // Promise store — select raw arrays, derive in useMemo
  const allPromises = usePromiseStore((s) => s.promises);
  const promiseUpdates = usePromiseStore((s) => s.updates);
  const promiseLoadStatus = usePromiseStore((s) => s.promiseLoadStatus);
  const promiseLoadState = usePromiseStore((s) => s.promiseLoadStateCode);
  const promiseRefreshing = usePromiseStore((s) => s.promiseRefreshing);
  const promiseRefreshError = usePromiseStore((s) => s.promiseRefreshError);
  const promiseViewer = usePromiseStore((s) => s.promiseLoadViewerId);
  const pendingPromiseFollows = usePromiseStore((s) => s.pendingPromiseFollows);
  const viewerId = useAuthStore((s) => s.user?.id ?? null);
  const toggleFollowPromise = usePromiseStore((s) => s.toggleFollowPromise);
  const loadPromisesForState = usePromiseStore((s) => s.loadForState);

  const home = resolveConstituencyForState(stateCode, null, myHome, getUnifiedConstituenciesForState(stateCode));
  const constituencyId = home ? `${stateCode}-AC-${home.acNo}` : undefined;
  const issueScopeKey = getCivicIssueScopeKey(scopeFilter, stateCode, constituencyId, issueFilter, statusFilter);
  const issueScopeReady = !IS_LIVE_ENVIRONMENT || (
    issueLoadScopeKey === issueScopeKey &&
    (issueLoadStatus === 'loaded' || issueLoadStatus === 'loading_more')
  );
  const issueScopeLoading = issueLoadStatus === 'loading' ||
    issueLoadStatus === 'idle' || issueLoadScopeKey !== issueScopeKey;
  const hasMoreIssues = IS_LIVE_ENVIRONMENT && issueLoadTotal !== null &&
    issueLoadPage * issueLoadLimit < issueLoadTotal;
  const promiseScope = resolvePromiseScope(stateCode, Boolean(home), promiseSelection);
  const promiseQueryState = promiseScope === 'national' ? 'NATIONAL' : stateCode;
  const promiseScopeLoaded = promiseLoadState === promiseQueryState && promiseViewer === viewerId;
  const displayedScope = activeTab === 'promises' ? promiseScope : scopeFilter;

  const selectDisplayedScope = (scope: CivicScope) => {
    if (activeTab === 'promises') {
      setPromiseSelection({ stateCode, scope });
    } else {
      setScopeFilter(scope);
    }
  };

  const selectDashboardState = (code: string) => {
    setPromiseSelection(null);
    setScopeFilter(code === 'IN' ? 'national' : 'state');
  };

  useEffect(() => {
    setCivicIssueRealtimeScope(scopeFilter, stateCode, constituencyId);
  }, [scopeFilter, stateCode, constituencyId]);

  useEffect(() => {
    if (stateCode === 'IN') {
      if (scopeFilter === 'state' || scopeFilter === 'constituency') {
        setScopeFilter('national');
      }
    }
  }, [stateCode, scopeFilter, setScopeFilter]);

  useFocusEffect(
    useCallback(() => {
      if (!IS_LIVE_ENVIRONMENT || (stateCode === 'IN' && scopeFilter !== 'national')) return;
      if (!(scopeFilter === 'constituency' && !constituencyId)) {
        void loadIssuesForScope(scopeFilter, stateCode, constituencyId).catch(() => undefined);
      }
    }, [
      constituencyId,
      issueFilter,
      statusFilter,
      loadIssuesForScope,
      scopeFilter,
      stateCode,
    ]),
  );

  useFocusEffect(useCallback(() => {
    if (IS_LIVE_ENVIRONMENT && activeTab === 'promises') {
      void loadPromisesForState(promiseQueryState, true, true);
    }
  }, [activeTab, loadPromisesForState, promiseQueryState, viewerId]));

  const [activity, setActivity] = useState<{ key: string; total: number | null }>();
  const activityScope = getCivicIssueScopeKey(scopeFilter, stateCode, constituencyId);
  useFocusEffect(useCallback(() => {
    if (activeTab !== 'activity' || !IS_LIVE_ENVIRONMENT || (scopeFilter === 'constituency' && !constituencyId)) return;
    if (scopeFilter === 'state' && stateCode === 'IN') return;
    let active = true;
    setActivity(undefined);
    apiClient.civic.listIssues({ scope: scopeFilter, stateCode, constituencyId, limit: 1 })
      .then(({ total }) => { if (active) setActivity({ key: activityScope, total }); })
      .catch(() => { if (active) setActivity({ key: activityScope, total: null }); });
    return () => { active = false; };
  }, [activeTab, activityScope, scopeFilter, stateCode, constituencyId]));
  const activityTotal = activity?.key === activityScope ? activity.total : null;

  // Strict scope demarcation for promises: each level shows ONLY its own content.
  const scopedPromises = useMemo(() => {
    const datedPromises = IS_LIVE_ENVIRONMENT
      ? allPromises.filter((promise) => promise.sourceUrl && validWebLink(promise.sourceUrl) && Number.isFinite(Date.parse(promise.promisedDate)))
      : allPromises;
    if (promiseScope === 'constituency') {
      return home
        ? datedPromises.filter((p) => p.stateCode === stateCode && p.constituencyAcNo === home.acNo)
        : [];
    }
    if (promiseScope === 'national') {
      return datedPromises.filter((p) => p.stateCode === 'NATIONAL');
    }
    return datedPromises.filter((p) => p.stateCode === stateCode && p.constituencyAcNo == null);
  }, [allPromises, promiseScope, stateCode, home]);

  // Scope-filtered data — derive in useMemo from raw arrays
  const { issues, headlines } = useMemo(() => {
    let filteredIssues = allIssues;
    let filteredHeadlines = allHeadlines;

    if (scopeFilter === 'constituency' && constituencyId) {
      filteredIssues = allIssues.filter((i) => i.constituencyId === constituencyId);
      filteredHeadlines = allHeadlines.filter((h) => h.constituencyId === constituencyId);
    } else if (scopeFilter === 'state') {
      filteredIssues = allIssues.filter((i) => i.stateCode === stateCode);
      filteredHeadlines = allHeadlines.filter((h) => h.stateCode === stateCode);
    }

    // Apply issue filters
    if (issueFilter && issueFilter !== 'all') {
      filteredIssues = filteredIssues.filter((i) => i.category === issueFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      filteredIssues = filteredIssues.filter((i) => i.status === statusFilter);
    }

    return { issues: filteredIssues, headlines: filteredHeadlines };
  }, [allIssues, allHeadlines, scopeFilter, stateCode, constituencyId, issueFilter, statusFilter]);

  const currentStateName = getLocalizedStateName(stateCode, translations.language, STATES[stateCode]?.name ?? stateCode);

  const labelForScope = (scope: CivicScope) => {
    if (scope === 'constituency' && home) return home.name;
    return scope === 'state' ? currentStateName : t('common.scopes.allIndia');
  };
  const scopeLabel = labelForScope(displayedScope);
  const issueCount = IS_LIVE_ENVIRONMENT ? (issueScopeReady ? issueLoadTotal : null) : issues.length;

  const issueStats = useMemo(() => {
    const open = issues.filter((i) => i.status === 'open').length;
    const inProgress = issues.filter((i) => i.status === 'in_progress' || i.status === 'acknowledged').length;
    const resolved = issues.filter((i) => i.status === 'resolved' || i.status === 'closed').length;
    const critical = issues.filter((i) => i.severity === 'critical').length;
    return { open, inProgress, resolved, critical };
  }, [issues]);

  const topCategories = useMemo(() => {
    const counts = new Map<IssueCategory, number>();
    for (const issue of issues) {
      counts.set(issue.category, (counts.get(issue.category) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [issues]);

  const { insets } = useResponsive();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Compact Header ── */}
      <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back', { defaultValue: 'Back' })}
          style={styles.dashboardBack}
          onPress={goBack}
        >
          <Ionicons name="arrow-back" size={23} color={colors.text} />
        </Pressable>
        <View style={styles.dashboardHeading}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{t('dashboard.title')}</Text>
          {activeTab === 'issues' && issueCount !== null && (
            <Text style={[styles.scopeIndicatorText, { color: colors.textMuted }]}>
              {issueCount} {t(issueCount === 1 ? 'common.item' : 'common.items')}
            </Text>
          )}
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel={t('discovery.pageHelp.openHelp', { defaultValue: 'Page Help' })}
            style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}
            onPress={() => setHelpVisible(true)}
          >
            <Ionicons name="help-circle-outline" size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]} onPress={() => setExportVisible(true)}>
            <Ionicons name="download-outline" size={18} color={colors.teal} />
          </Pressable>
          {activeTab === 'issues' && (
            <Pressable style={[styles.reportButton, { backgroundColor: colors.primary }]} onPress={() => setReportVisible(true)}>
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </Pressable>
          )}
        </View>
      </View>

      <CompactToolbar>
        <View style={{ flex: 1.3, minWidth: 0 }}>
          <StateSwitcher allowWideLabel onStateSelected={selectDashboardState} />
        </View>
        <ChoiceMenu
          label={t('feed.selectRegion')}
          value={displayedScope}
          onChange={selectDisplayedScope}
          options={SCOPE_OPTIONS.map((option) => ({
            value: option.key,
            label: t(option.tKey),
            detail: option.key === 'state' && stateCode !== 'IN' ? currentStateName : option.key === 'constituency' ? myHome?.name : undefined,
            disabled: (option.key === 'constituency' && !home) || (stateCode === 'IN' && option.key !== 'national'),
          }))}
        />
        <ChoiceMenu
          label={t('dashboard.title')}
          value={activeTab}
          onChange={setActiveTab}
          options={TAB_KEYS.map((tab) => ({ value: tab.key, label: t(tab.tKey) }))}
        />
        <ToolbarButton icon="ellipsis-horizontal" label={t('tabs.more')} onPress={() => setShortcutsOpen(true)} />
      </CompactToolbar>

      {shortcutsOpen && (
        <ToolbarSheet title={t('tabs.more')} onClose={() => setShortcutsOpen(false)}>
          <ChoiceList
            options={[
              { value: '/civic-metrics', label: t('dashboardExtended.civicMetrics'), icon: 'bar-chart-outline' },
              { value: '/live-election', label: t('more.tiles.electionResults'), icon: 'stats-chart-outline' },
            ]}
            onChange={(route) => {
              setShortcutsOpen(false);
              router.push(route);
            }}
          />
        </ToolbarSheet>
      )}

      {/* ── Content ── */}
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={activeTab === 'promises'}
        refreshControl={activeTab === 'promises' ? (
          <RefreshControl
            refreshing={promiseScopeLoaded && promiseRefreshing}
            onRefresh={() => {
              if (!promiseRefreshing) void loadPromisesForState(promiseQueryState, true, true);
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
            accessibilityLabel={t('common.refresh')}
          />
        ) : undefined}
      >
        {activeTab === 'issues' && (
          <View style={styles.tabContent}>
            {(issueRefreshing || issueRefreshError) && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
                {issueRefreshing && <ActivityIndicator size="small" color={colors.primary} />}
                <Text style={{ color: issueRefreshError ? colors.textMuted : colors.text, fontSize: 12 }}>
                  {issueRefreshing
                    ? t('common.updating', { defaultValue: 'Updating issues…' })
                    : t('dashboard.showingPreviousIssues', { defaultValue: 'Could not refresh. Showing previously loaded issues.' })}
                </Text>
                {issueRefreshError && (
                  <Pressable onPress={() => void loadIssuesForScope(scopeFilter, stateCode, constituencyId, true).catch(() => undefined)}>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                      {t('common.retry', { defaultValue: 'Retry' })}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
            {IS_LIVE_ENVIRONMENT && scopeFilter === 'constituency' && !constituencyId ? (
              <View style={styles.emptyState}>
                <Ionicons name="location-outline" size={40} color={colors.textMuted} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  {t('dashboard.selectConstituency', { defaultValue: 'Set your home constituency to view local issues, or choose State or National.' })}
                </Text>
              </View>
            ) : IS_LIVE_ENVIRONMENT && !issueScopeReady ? (
              <View style={styles.emptyState}>
                {issueScopeLoading ? (
                  <ActivityIndicator size="large" color={colors.primary} />
                ) : (
                  <Ionicons name="cloud-offline-outline" size={40} color={colors.textMuted} />
                )}
                <Text style={[styles.emptyTitle, { color: colors.text, marginTop: 10 }]}>
                  {issueScopeLoading
                    ? t('common.loading')
                    : t('dashboard.issuesUnavailable', { defaultValue: 'Civic issues could not be loaded. The empty state is not being treated as zero issues.' })}
                </Text>
                {!issueScopeLoading && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void loadIssuesForScope(scopeFilter, stateCode, constituencyId, true).catch(() => undefined)}
                    style={[styles.retryButton, { backgroundColor: colors.primary }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t('common.retry')}</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <>
            {/* Compact stats row */}
            <View style={styles.statsRow}>
              {[
                { value: issueStats.open, label: t('dashboard.statusFilters.open'), color: colors.primary },
                { value: issueStats.inProgress, label: t('dashboardExtended.inProgress'), color: colors.gold },
                { value: issueStats.resolved, label: t('dashboard.statusFilters.resolved'), color: colors.teal },
                { value: issueStats.critical, label: t('dashboardExtended.critical'), color: colors.danger },
              ].map((stat) => (
                <View key={stat.label} style={[styles.statCard, { backgroundColor: colors.surface, borderLeftColor: stat.color, borderColor: colors.border }]}>
                  <Text style={[styles.statValue, { color: colors.text }]}>{stat.value}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>{stat.label}</Text>
                </View>
              ))}
            </View>

            {IS_LIVE_ENVIRONMENT && issueLoadTotal !== null && (
              <Text style={{ color: colors.textMuted, fontSize: 11, marginHorizontal: 4, marginBottom: 8 }}>
                {t('dashboard.loadedMatches', { defaultValue: '{{shown}} of {{total}} matching reports loaded. The counts above summarize the loaded reports.', shown: issues.length, total: issueLoadTotal })}
              </Text>
            )}

            <CompactToolbar>
              <ChoiceMenu<IssueStatus | 'all'>
                label={t('representative.status')}
                valueLabel={statusFilter === 'all' ? t('representative.status') : undefined}
                value={statusFilter}
                selected={statusFilter !== 'all'}
                onChange={setStatusFilter}
                options={STATUS_FILTER_KEYS.map(({ key, tKey }) => ({ value: key, label: t(tKey) }))}
              />
              <ChoiceMenu<IssueCategory | 'all'>
                label={t('reportIssue.category')}
                valueLabel={!issueFilter || issueFilter === 'all' ? t('reportIssue.category') : undefined}
                value={issueFilter ?? 'all'}
                selected={!!issueFilter && issueFilter !== 'all'}
                onChange={setIssueFilter}
                options={[
                  { value: 'all', label: t('common.all') },
                  ...topCategories.map(({ category, count }) => ({
                    value: category,
                    label: t(`reportIssue.categories.${category}`, { defaultValue: ISSUE_CATEGORY_CONFIG[category].label }),
                    detail: String(count),
                  })),
                ]}
              />
              {(statusFilter !== 'all' || (issueFilter && issueFilter !== 'all')) && (
                <ToolbarButton icon="refresh-outline" label={t('common.resetFilters')}
                  onPress={() => { setStatusFilter('all'); setIssueFilter('all'); }} />
              )}
            </CompactToolbar>

            {/* Issue list */}
            {issues.length === 0 && IS_LIVE_ENVIRONMENT && hasMoreIssues &&
              (statusFilter !== 'all' || (issueFilter && issueFilter !== 'all')) ? (
              <View style={styles.emptyState}>
                <Ionicons name="search-outline" size={42} color={colors.textMuted} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  {translateScreenLabel("screenLabels.dashboard.noLoadedReportsMatchTheseFiltersMoreReports")}
                </Text>
              </View>
            ) : issues.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="checkmark-circle-outline" size={48} color={colors.textMuted} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('dashboard.noIssues')}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4, paddingHorizontal: 32 }}>
                  {t('dashboard.noIssuesHint', { defaultValue: 'No civic issues reported for this view. Report a local issue to notify representatives.' })}
                </Text>
                <Pressable
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: colors.primary,
                    paddingVertical: 12,
                    paddingHorizontal: 20,
                    borderRadius: 22,
                    marginTop: 16,
                    elevation: 3,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.15,
                    shadowRadius: 4,
                  }}
                  onPress={() => setReportVisible(true)}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                    {t('civic.reportIssue', { defaultValue: 'Report a Civic Issue' })}
                  </Text>
                </Pressable>
              </View>
            ) : (
              issues.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  onUpvote={async () => {
                    if (!gateContentAction('upvote_issue')) return;
                    if (!await toggleUpvote(issue.id)) {
                      Alert.alert(t('common.error'), t('issueDetail.actionFailed', { defaultValue: 'The change could not be saved. Please try again.' }));
                      return;
                    }
                    logContentAction('upvote_issue', {
                      type: 'civic_issue',
                      id: issue.id,
                      body: 'upvote',
                      screenName: 'dashboard',
                    });
                  }}
                  onFollow={async () => {
                    if (!gateContentAction('follow_issue')) return;
                    if (!await toggleFollow(issue.id)) {
                      Alert.alert(t('common.error'), t('issueDetail.actionFailed', { defaultValue: 'The change could not be saved. Please try again.' }));
                      return;
                    }
                    logContentAction('follow_issue', {
                      type: 'civic_issue',
                      id: issue.id,
                      body: 'follow',
                      screenName: 'dashboard',
                    });
                  }}
                  onShare={async () => {
                    const text = shareIssue(issue.id);
                    try { await Share.share({ message: text }); } catch (_) {}
                  }}
                  onPress={() => router.push(`/issue/${issue.id}` as any)}
                />
              ))
            )}
            {hasMoreIssues && (
              <View style={{ alignItems: 'center', marginVertical: 12 }}>
                {issueLoadMoreError && (
                  <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 8 }}>
                    {translateScreenLabel("screenLabels.dashboard.couldNotLoadTheNextPageTheReports")}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={issueLoadStatus === 'loading_more'}
                  onPress={() => void loadMoreIssuesForScope(scopeFilter, stateCode, constituencyId).catch(() => undefined)}
                  style={[styles.retryButton, { backgroundColor: colors.primary, opacity: issueLoadStatus === 'loading_more' ? 0.7 : 1 }]}
                >
                  {issueLoadStatus === 'loading_more' ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                      {issueLoadMoreError
                        ? t('common.retry', { defaultValue: 'Retry' })
                        : t('common.loadMore', { defaultValue: 'Load more issues' })}
                    </Text>
                  )}
                </Pressable>
              </View>
            )}
              </>
            )}
          </View>
        )}

        {activeTab === 'promises' && (
          <View style={styles.tabContent}>
            {promiseScopeLoaded && (promiseRefreshing || promiseRefreshError) && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
                {promiseRefreshing && <ActivityIndicator size="small" color={colors.primary} />}
                <Text style={{ color: promiseRefreshError ? colors.textMuted : colors.text, fontSize: 12 }}>
                  {promiseRefreshing
                    ? t('common.updating', { defaultValue: 'Updating promises…' })
                    : t('dashboard.showingPreviousPromises', { defaultValue: 'Could not refresh. Showing previously loaded promises.' })}
                </Text>
                {promiseRefreshError && (
                  <Pressable onPress={() => void loadPromisesForState(promiseQueryState, true, true)}>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                      {t('common.retry', { defaultValue: 'Retry' })}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
            {/* Promise list */}
            {IS_LIVE_ENVIRONMENT && (!promiseScopeLoaded || promiseLoadStatus === 'idle' || promiseLoadStatus === 'loading') ? (
              <View style={styles.emptyState}>
                <Text style={[styles.emptyTitle, { color: colors.textMuted }]}>{t('common.loading')}</Text>
              </View>
            ) : IS_LIVE_ENVIRONMENT && promiseLoadStatus === 'error' ? (
              <View style={styles.emptyState}>
                <Text style={[styles.emptyTitle, { color: colors.textMuted }]}>{t('common.error')}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void loadPromisesForState(promiseQueryState, true)}
                  style={[styles.retryButton, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t('common.retry')}</Text>
                </Pressable>
              </View>
            ) : scopedPromises.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="ribbon-outline" size={48} color="#1F2937" />
                <Text style={styles.emptyTitle}>{t('dashboardExtended.noPromisesTracked')}</Text>
                <Text style={{ color: colors.textMuted }}>{scopeLabel}</Text>
                {promiseScope !== 'state' && stateCode !== 'IN' && (
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.retryButton, { backgroundColor: colors.primary }]}
                    onPress={() => selectDisplayedScope('state')}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                      {t('common.scopes.myState')} · {currentStateName}
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              scopedPromises.map((promise) => {
                const evidence = promiseUpdates
                  .filter((entry) => entry.promiseId === promise.id && entry.toStatus === promise.status &&
                    entry.sourceUrl && validWebLink(entry.sourceUrl) && Number.isFinite(Date.parse(entry.createdAt)))
                  .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
                return <PromiseCard
                  key={promise.id}
                  promise={promiseViewer === viewerId ? promise : { ...promise, userFollowing: false }}
                  followPending={pendingPromiseFollows[promise.id] || (viewerId !== null && promiseViewer !== viewerId)}
                  statusEvidence={evidence?.sourceUrl ? { sourceUrl: evidence.sourceUrl, createdAt: evidence.createdAt } : undefined}
                  onFollow={async () => {
                    if (!viewerId) {
                      router.push('/auth/sign-in');
                      return;
                    }
                    if (!await toggleFollowPromise(promise.id)) {
                      Alert.alert(t('common.error'), t('issueDetail.actionFailed', { defaultValue: 'The change could not be saved. Please try again.' }));
                    }
                  }}
                />;
              })
            )}
          </View>
        )}

        {activeTab === 'activity' && (
          <View style={styles.emptyState}>
            <Ionicons name="pulse-outline" size={36} color={colors.primary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('dashboard.tabs.activity', { defaultValue: 'Poligram Activity' })}</Text>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {activityTotal !== null
                ? t('dashboard.activityReportCount', { count: activityTotal, defaultValue: '{{count}} reports in {{scope}}', scope: scopeLabel })
                : !activity && !(scopeFilter === 'constituency' && !constituencyId)
                  ? t('common.loading') : t('common.dataUnavailable')}
            </Text>
            {activityTotal !== null && (
              <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
                {t('dashboard.activityDefinition', { defaultValue: 'Counts reports submitted through Poligram across all categories and statuses for this area.' })}
              </Text>
            )}
          </View>
        )}

        <View style={styles.bottomPadding} />
      </ScrollView>

      {/* Report Issue Sheet */}
      {reportVisible && (
        <ReportIssueSheet
          visible={reportVisible}
          onClose={() => setReportVisible(false)}
          onSubmit={async (issue) => {
            const issueId = await addIssue(issue);
            setReportVisible(false);
            router.push(`/issue/${issueId}`);
            return issueId;
          }}
        />
      )}

      {/* Export Sheet */}
      <ExportSheet
        visible={exportVisible}
        onClose={() => setExportVisible(false)}
        issues={issueScopeReady ? issues : []}
        scopeLabel={labelForScope(scopeFilter)}
        coverage={t('export.loadedIssueCoverage', {
          defaultValue: '{{matched}} of {{total}} matching reports loaded for this area and these filters.',
          matched: issues.length, total: issueLoadTotal ?? 0,
        })}
      />

      {/* Contextual Page Guidance */}
      <DiscoveryHubSheet
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        sourceScreen="dashboard"
        topic={activeTab}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#10B98118',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reportButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
  },
  scopeChipActive: {
    backgroundColor: '#A8201A',
    borderColor: '#A8201A',
  },
  scopeIndicatorText: {
    fontSize: 11,
    color: '#8E7B6F',
    fontWeight: '600',
  },
  tabActive: {
    backgroundColor: '#A8201A',
  },
  dashboardHeading: { flex: 1, minWidth: 0 },
  dashboardBack: { width: 44, minHeight: 44, justifyContent: 'center' },
  scroll: {
    flex: 1,
  },
  tabContent: {
    paddingHorizontal: 0,
  },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 10,
    gap: 6,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderLeftWidth: 3,
    borderWidth: 1,
    borderColor: '#E8DED1',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#241814',
  },
  statLabel: {
    fontSize: 9,
    color: '#8E7B6F',
    fontWeight: '600',
    marginTop: 1,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#6D5549',
    marginTop: 8,
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 12,
  },
  sentimentItem: {
    marginHorizontal: 16,
  },
  bottomPadding: {
    height: 100,
  },
  delimBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#D8BC7E',
  },
  delimBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  delimIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F9F4E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  delimBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#241814',
  },
  delimBannerSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8E7B6F',
    marginTop: 1,
  },
});
