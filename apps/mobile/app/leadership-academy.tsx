import { useReturnToOrigin } from '../lib/navigation';
import { DiscoveryGuideButton } from '../components/DiscoveryGuideButton';
/**
 * LeadershipAcademy — Full screen for aspiring leaders.
 * Shows modules grouped by category, civic score, badges, challenges, and aspirant directory.
 */
import { useTranslation as useScreenTranslation } from 'react-i18next';
import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { ScrollView, Pressable } from '../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useResponsive } from '../lib/responsive';
import { useAspirantStore } from '../stores/aspirant';
import { useAuthStore } from '../stores/auth';
import { useTheme } from '../lib/theme';
import CivicScoreCard from '../components/CivicScoreCard';
import CivicBadgeGrid from '../components/CivicBadgeGrid';
import ChallengeCard from '../components/ChallengeCard';
import ModuleDetailModal from '../components/ModuleDetailModal';
import { ChoiceMenu, CompactToolbar, ToolbarButton } from '../components/CompactToolbar';
import { useActiveStateStore } from '../stores/activeState';
import {
  BADGE_CONFIG,
  MODULE_CATEGORY_CONFIG,
  CIVIC_LEVEL_CONFIG,
  type ModuleCategory,
  type LeadershipModule,
  type AspirantProfile,
  type CivicBadge,
  type CivicScoreBreakdown,
  type CommunityChallenge,
  type ChallengeParticipation,
} from '../lib/aspirantTypes';
import { isAspirantMetricAvailable } from '../lib/aspirantTypes';

type AcademyTab = 'modules' | 'challenges' | 'badges' | 'community';

const TAB_KEYS: { key: AcademyTab; tKey: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'modules', tKey: 'leadershipAcademy.tabs.modules', icon: 'school' },
  { key: 'challenges', tKey: 'leadershipAcademy.tabs.challenges', icon: 'flash' },
  { key: 'badges', tKey: 'leadershipAcademy.badges', icon: 'ribbon' },
  { key: 'community', tKey: 'leadershipAcademy.aspiringLeaders', icon: 'people' },
];

export default function LeadershipAcademyScreen() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/more');
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState<AcademyTab>('modules');
  const [selectedModule, setSelectedModule] = useState<LeadershipModule | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const stateCode = useActiveStateStore((state) => state.stateCode);
  const profile = useAspirantStore((s: any) => s.profile) as AspirantProfile | null;
  const modules = useAspirantStore((s: any) => s.modules) as LeadershipModule[];
  const academyStatus = useAspirantStore((s: any) => s.academyStatus) as 'idle' | 'loading' | 'ready' | 'error';
  const academyBadgesStatus = useAspirantStore((s: any) => s.academyBadgesStatus) as 'idle' | 'loading' | 'ready' | 'error';
  const academyChallengesStatus = useAspirantStore((s: any) => s.academyChallengesStatus) as 'idle' | 'loading' | 'ready' | 'error';
  const authUserId = useAuthStore((s) => s.user?.id);
  const badges = useAspirantStore((s: any) => s.badges) as CivicBadge[];
  const getCivicScore = useAspirantStore((s: any) => s.getCivicScore) as () => CivicScoreBreakdown | null;
  const getCompletedModules = useAspirantStore((s: any) => s.getCompletedModules) as () => string[];
  const getActiveChallenges = useAspirantStore((s: any) => s.getActiveChallenges) as () => CommunityChallenge[];
  const startModule = useAspirantStore((s: any) => s.startModule) as (id: string) => Promise<void>;
  const completeModule = useAspirantStore((s: any) => s.completeModule) as (id: string, quizScore?: number) => Promise<void>;
  const submitModuleQuiz = useAspirantStore((s: any) => s.submitModuleQuiz) as (id: string, answers: Array<{ questionId: string; selectedIndex: number }>) => Promise<any>;
  const hydrateAcademy = useAspirantStore((s: any) => s.hydrateAcademy) as (state?: string) => Promise<void>;
  const hydrateAcademyBadges = useAspirantStore((s: any) => s.hydrateAcademyBadges) as () => Promise<void>;
  const hydrateAspirantProfile = useAspirantStore((s: any) => s.hydrateAspirantProfile) as () => Promise<void>;
  const joinChallenge = useAspirantStore((s: any) => s.joinChallenge) as (id: string) => Promise<void>;
  const challengeProgress = useAspirantStore((s: any) => s.challengeProgress) as ChallengeParticipation[];
  const publicAspirants = useAspirantStore((s: any) => s.publicAspirants) as AspirantProfile[];
  const publicAspirantsStatus = useAspirantStore((s: any) => s.publicAspirantsStatus) as 'idle' | 'loading' | 'ready' | 'error';
  const hydrateAspirants = useAspirantStore((s: any) => s.hydrateAspirants) as () => Promise<void>;
  const endorseAspirant = useAspirantStore((s: any) => s.endorseAspirant) as (id: string) => void;
  const endorsedIds = useAspirantStore((s: any) => s.endorsedIds) as string[];

  const civicScore = getCivicScore();
  const unavailableLabel = t('constituency.dataUnavailable', { defaultValue: 'Unavailable' });
  const completedModuleIds = getCompletedModules();
  const activeChallenges = getActiveChallenges();

  const refreshModules = () => hydrateAcademy(stateCode === 'IN' ? undefined : stateCode);

  useEffect(() => {
    void hydrateAcademy(stateCode === 'IN' ? undefined : stateCode);
    void hydrateAcademyBadges();
    void hydrateAspirantProfile();
    void hydrateAspirants();
  }, [hydrateAcademy, hydrateAcademyBadges, hydrateAspirantProfile, hydrateAspirants, authUserId, stateCode]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshModules(), hydrateAcademyBadges(), hydrateAspirantProfile(), hydrateAspirants()]);
    } finally {
      setRefreshing(false);
    }
  };

  const openModule = async (mod: LeadershipModule) => {
    try {
      await startModule(mod.id);
      setSelectedModule(mod);
    } catch (error: any) {
      Alert.alert(translateScreenLabel("screenLabels.leadershipAcademy.moduleUnavailable"), error?.message || translateScreenLabel("screenLabels.leadershipAcademy.theModuleCouldNotBeOpenedRight"));
    }
  };

  const handleJoinChallenge = async (challengeId: string) => {
    try {
      await joinChallenge(challengeId);
    } catch (error: any) {
      Alert.alert(translateScreenLabel("screenLabels.leadershipAcademy.couldNotJoinChallenge"), error?.message || translateScreenLabel("common.tryAgain"));
    }
  };

  // Group modules by category
  const moduleGroups = useMemo(() => {
    const groups = new Map<ModuleCategory, LeadershipModule[]>();
    for (const m of modules) {
      const arr = groups.get(m.category) || [];
      arr.push(m);
      groups.set(m.category, arr);
    }
    return Array.from(groups.entries());
  }, [modules]);

  const { insets } = useResponsive();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.backButton}>
            <Ionicons name="arrow-back" size={22} color={colors.primary} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{t('leadershipAcademy.title')}</Text>
        </View>
        <Text style={[styles.headerSubtitle, { color: colors.textSecondary, marginLeft: 52 }]}>{t('leadershipAcademy.subtitle')}</Text>
      </View>

      <CompactToolbar>
        <ChoiceMenu<AcademyTab>
          label={t('leadershipAcademy.title')}
          value={activeTab}
          selected
          onChange={setActiveTab}
          options={TAB_KEYS.map((tab) => ({ value: tab.key, label: t(tab.tKey), icon: tab.icon }))}
        />
        <DiscoveryGuideButton sourceScreen="leadership_academy" topic={activeTab} />
      </CompactToolbar>

      <ScrollView
        key={activeTab}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        {activeTab === 'modules' && civicScore && (
          <View style={styles.scoreSection}>
            <CivicScoreCard score={civicScore} displayName={profile?.displayName} />
          </View>
        )}

        {/* MODULES TAB */}
        {activeTab === 'modules' && (
          <View style={styles.tabContent}>
            {(academyStatus === 'idle' || academyStatus === 'loading') && (
              <View style={styles.empty}><ActivityIndicator color="#4F8EF7" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.leadershipAcademy.loadingModules")}</Text></View>
            )}
            {academyStatus === 'error' && (
              <View style={styles.empty}><Ionicons name="cloud-offline-outline" size={40} color="#6B7280" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.leadershipAcademy.leadershipAcademyIsCurrentlyUnavailable")}</Text>
                <View style={styles.retryRow}>
                  <ToolbarButton label={t('common.retry')} value={t('common.retry')} onPress={() => void refreshModules()} />
                </View></View>
            )}
            {academyStatus === 'ready' && modules.length === 0 && (
              <View style={styles.empty}><Ionicons name="school-outline" size={40} color="#6B7280" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.leadershipAcademy.noPublishedModulesAreAvailable")}</Text></View>
            )}
            {academyStatus === 'ready' && moduleGroups.map(([category, mods]) => {
              const catConfig = MODULE_CATEGORY_CONFIG[category];
              return (
                <View key={category} style={styles.moduleGroup}>
                  <View style={styles.moduleGroupHeader}>
                    <Ionicons name={catConfig.icon as any} size={16} color={catConfig.color} />
                    <Text style={[styles.moduleGroupTitle, { color: catConfig.color }]}>
                      {t(`leadershipAcademy.categories.${category}`, { defaultValue: catConfig.label })}
                    </Text>
                    <Text style={[styles.moduleGroupCount, { color: colors.textSecondary }]}>{t('leadershipAcademy.moduleCount', { count: mods.length })}</Text>
                  </View>
                  {mods.map((mod) => {
                    const isCompleted = completedModuleIds.includes(mod.id);
                    const modKey = ({
                      'mod-1': 'howElectionsWork',
                      'mod-2': 'filingNomination',
                      'mod-3': 'electionSymbols',
                      'mod-4': 'grassrootsCampaign',
                      'mod-5': 'fundraising',
                      'mod-6': 'rpaAct',
                    } as Record<string, string>)[mod.id];
                    const localizedTitle = modKey ? t(`leadershipAcademy.moduleNames.${modKey}`, { defaultValue: mod.title }) : mod.title;
                    const localizedType = t(`leadershipAcademy.contentTypes.${mod.contentType}`, { defaultValue: mod.contentType });
                    const localizedDiff = t(`leadershipAcademy.difficulty.${mod.difficulty}`, { defaultValue: mod.difficulty });
                    return (
                      <Pressable
                        key={mod.id}
                        style={[styles.moduleCard, { backgroundColor: colors.surface, borderColor: colors.border }, isCompleted && styles.moduleCardComplete]}
                        onPress={() => { void openModule(mod); }}
                      >
                        <View style={styles.moduleLeft}>
                          <Ionicons
                            name={isCompleted ? 'checkmark-circle' : 'play-circle'}
                            size={20}
                            color={isCompleted ? '#10B981' : catConfig.color}
                          />
                        </View>
                        <View style={styles.moduleInfo}>
                          <Text style={[styles.moduleTitle, { color: colors.text }]}>{localizedTitle}</Text>
                          <Text style={[styles.moduleMeta, { color: colors.textSecondary }]}>
                            {mod.durationMinutes} {t('leadershipAcademy.min', { defaultValue: 'min' })} · {localizedType} · {localizedDiff}
                          </Text>
                        </View>
                        {mod.isPremium && (
                          <View style={styles.premiumBadge}>
                            <Ionicons name="diamond" size={10} color="#F59E0B" />
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        )}

        {/* CHALLENGES TAB */}
        {activeTab === 'challenges' && (
          <View style={styles.tabContent}>
            {(academyChallengesStatus === 'idle' || academyChallengesStatus === 'loading') ? (
              <View style={styles.empty}><ActivityIndicator color="#4F8EF7" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.loadingChallenges')}</Text></View>
            ) : academyChallengesStatus === 'error' ? (
              <View style={styles.empty}>
                <Ionicons name="cloud-offline-outline" size={40} color="#6B7280" />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.challengesUnavailable')}</Text>
                <Pressable onPress={() => void refreshModules()}><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('common.retry')}</Text></Pressable>
              </View>
            ) : activeChallenges.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="flash-outline" size={48} color="#1F2937" />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  {t('leadershipAcademy.noActiveChallenges')}
                </Text>
              </View>
            ) : (
              activeChallenges.map((ch) => (
                <ChallengeCard
                  key={ch.id}
                  challenge={ch}
                  participation={challengeProgress.find((cp) => cp.challengeId === ch.id)}
                  onJoin={() => void handleJoinChallenge(ch.id)}
                />
              ))
            )}
          </View>
        )}

        {/* BADGES TAB */}
        {activeTab === 'badges' && (
          <View style={styles.tabContent}>
            {(academyBadgesStatus === 'idle' || academyBadgesStatus === 'loading') ? (
              <View style={styles.empty}><ActivityIndicator color="#4F8EF7" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.loadingBadges')}</Text></View>
            ) : academyBadgesStatus === 'error' ? (
              <View style={styles.empty}>
                <Ionicons name="cloud-offline-outline" size={40} color="#6B7280" />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.badgesUnavailable')}</Text>
                <Pressable onPress={() => void hydrateAcademyBadges()}><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('common.retry')}</Text></Pressable>
              </View>
            ) : (
              <>
                <Text style={[styles.badgeHeader, { color: colors.textSecondary }]}>
                  {badges.length} {t('leadershipAcademy.earned')} · {Math.max(0, Object.keys(BADGE_CONFIG).length - badges.length)} {t('leadershipAcademy.locked')}
                </Text>
                <CivicBadgeGrid earned={badges} />
              </>
            )}
          </View>
        )}

        {/* COMMUNITY TAB */}
        {activeTab === 'community' && (
          <View style={styles.tabContent}>
            <View style={styles.communityHeader}>
              <Ionicons name="people" size={18} color="#8B5CF6" />
              <Text style={[styles.communityTitle, { color: colors.text }]}>{t('leadershipAcademy.aspiringLeaders')}</Text>
            </View>
            <View style={styles.directoryAction}>
              <ToolbarButton
                label={t('pages.tabAspirants')}
                value={t('pages.tabAspirants')}
                icon="people-outline"
                onPress={() => router.push({ pathname: '/pages', params: { tab: 'aspirants' } })}
              />
            </View>
            {(publicAspirantsStatus === 'idle' || publicAspirantsStatus === 'loading') ? (
              <View style={styles.empty}><ActivityIndicator color="#4F8EF7" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.loadingAspirants')}</Text></View>
            ) : publicAspirantsStatus === 'error' ? (
              <View style={styles.empty}><Ionicons name="cloud-offline-outline" size={40} color="#6B7280" /><Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.aspirantsUnavailable')}</Text>
                <View style={styles.retryRow}>
                  <ToolbarButton label={t('common.retry')} value={t('common.retry')} onPress={() => void hydrateAspirants()} />
                </View>
              </View>
            ) : publicAspirants.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="people-outline" size={48} color="#1F2937" />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('leadershipAcademy.noPublicAspirants')}</Text>
              </View>
            ) : (
              publicAspirants.map((asp) => {
                const scoreAvailable = isAspirantMetricAvailable(asp, 'civicScore');
                const levelConfig = CIVIC_LEVEL_CONFIG[
                  !scoreAvailable ? 'observer' :
                  asp.civicScore >= 1000 ? 'champion' :
                  asp.civicScore >= 600 ? 'leader' :
                  asp.civicScore >= 300 ? 'advocate' :
                  asp.civicScore >= 100 ? 'contributor' : 'observer'
                ];
                const isEndorsed = endorsedIds.includes(asp.id);
                return (
                  <View key={asp.id} style={[styles.aspirantCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={styles.aspirantRow}>
                      <View style={[styles.aspirantAvatar, { backgroundColor: levelConfig.color + '30' }]}>
                        <Ionicons name={levelConfig.icon as any} size={20} color={levelConfig.color} />
                      </View>
                      <View style={styles.aspirantInfo}>
                        <Text style={[styles.aspirantName, { color: colors.text }]}>{asp.displayName}</Text>
                        <Text style={[styles.aspirantBio, { color: colors.textSecondary }]} numberOfLines={2}>{asp.bio}</Text>
                        <View style={styles.aspirantMeta}>
                          {asp.targetConstituencyName && (
                            <Text style={[styles.aspirantTarget, { color: colors.textSecondary }]}>
                              {asp.targetConstituencyName} · {asp.targetElectionYear}
                            </Text>
                          )}
                          {scoreAvailable ? (
                            <View style={[styles.levelTag, { backgroundColor: levelConfig.color + '20' }]}>
                              <Text style={[styles.levelTagText, { color: levelConfig.color }]}>
                                {levelConfig.label}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                      <View style={styles.aspirantScore}>
                        <Text style={[styles.aspirantScoreValue, { color: levelConfig.color }]}>
                          {scoreAvailable ? asp.civicScore : unavailableLabel}
                        </Text>
                        <Text style={[styles.aspirantScoreLabel, { color: colors.textSecondary }]}>{t('leadershipAcademy.civicScore')}</Text>
                      </View>
                    </View>
                    <Pressable
                      style={[styles.endorseBtn, { borderColor: colors.border }]}
                      onPress={() => !isEndorsed && endorseAspirant(asp.id)}
                      disabled={isEndorsed}
                    >
                      <Ionicons
                        name={isEndorsed ? 'heart' : 'heart-outline'}
                        size={15}
                        color={isEndorsed ? '#EF4444' : '#9CA3AF'}
                      />
                      <Text style={[styles.endorseText, { color: isEndorsed ? '#B91C1C' : colors.text }]}>
                        {isEndorsed ? t('leadershipAcademy.endorsed') : t('leadershipAcademy.endorse')}
                      </Text>
                      <Text style={[styles.endorseCount, { color: colors.textSecondary }]}>
                        · {isAspirantMetricAvailable(asp, 'communityEndorsements')
                          ? asp.communityEndorsements
                          : unavailableLabel}
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>
        )}

        <View style={{ height: Math.max(insets.bottom, 20) + 40 }} />
      </ScrollView>

      {/* Module reader */}
      <ModuleDetailModal
        visible={!!selectedModule}
        module={selectedModule}
        isCompleted={selectedModule ? completedModuleIds.includes(selectedModule.id) : false}
        onClose={() => setSelectedModule(null)}
        onComplete={async (quizScore?: number) => {
          if (selectedModule) await completeModule(selectedModule.id, quizScore);
          setSelectedModule(null);
        }}
        onSubmitQuiz={(answers) => selectedModule
          ? submitModuleQuiz(selectedModule.id, answers)
          : Promise.reject(new Error('No module is selected'))}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerTitle: { flex: 1, minWidth: 0, fontSize: 22, fontWeight: '800' },
  backButton: { width: 44, minHeight: 44, justifyContent: 'center' },
  headerSubtitle: { fontSize: 14, marginTop: 2 },
  scoreSection: { paddingHorizontal: 16, marginBottom: 12 },
  scroll: { flex: 1, paddingTop: 12 },
  tabContent: { paddingHorizontal: 16 },
  // Modules
  moduleGroup: { marginBottom: 20 },
  moduleGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  moduleGroupTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  moduleGroupCount: { fontSize: 11 },
  moduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
    borderWidth: 1,
  },
  moduleCardComplete: { borderColor: '#10B98140' },
  moduleLeft: { marginRight: 10 },
  moduleInfo: { flex: 1 },
  moduleTitle: { fontSize: 13, fontWeight: '700' },
  moduleMeta: { fontSize: 11, marginTop: 2 },
  premiumBadge: {
    borderRadius: 6,
    padding: 4,
  },
  // Community
  communityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  communityTitle: { fontSize: 17, fontWeight: '700' },
  aspirantCard: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  aspirantRow: { flexDirection: 'row', alignItems: 'center' },
  endorseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  endorseText: { fontSize: 12, fontWeight: '700' },
  endorseCount: { fontSize: 11 },
  aspirantAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  aspirantInfo: { flex: 1 },
  aspirantName: { fontSize: 14, fontWeight: '800' },
  aspirantBio: { fontSize: 11, marginTop: 2 },
  aspirantMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  aspirantTarget: { fontSize: 10 },
  levelTag: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  levelTagText: { fontSize: 9, fontWeight: '700' },
  aspirantScore: { alignItems: 'center', marginLeft: 8 },
  aspirantScoreValue: { fontSize: 18, fontWeight: '900' },
  aspirantScoreLabel: { fontSize: 9, fontWeight: '600' },
  aspirantEndorsements: { fontSize: 9, marginTop: 2 },
  // Badges
  badgeHeader: { fontSize: 13, marginBottom: 12 },
  // Empty
  empty: { alignItems: 'center', paddingTop: 60 },
  retryRow: { flexDirection: 'row', maxWidth: 180, marginTop: 12 },
  directoryAction: { flexDirection: 'row', marginBottom: 12 },
  emptyText: { textAlign: 'center', fontSize: 16, fontWeight: '700', marginTop: 8 },
});
