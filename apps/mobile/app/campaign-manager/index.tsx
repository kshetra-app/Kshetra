import { ChoiceMenu, CompactToolbar, ToolbarButton } from '../../components/CompactToolbar';
import React, { useCallback, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Pressable } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useResponsive } from '../../lib/responsive';
import { useTheme } from '../../lib/theme';
import { useCampaignStore } from '../../stores/campaign';

import GrassrootsOverview from '../../components/campaign/GrassrootsOverview';
import SimplifiedOutreach, { type OutreachChannel } from '../../components/campaign/SimplifiedOutreach';
import GrassrootsBooths from '../../components/campaign/GrassrootsBooths';
import GrassrootsWorkers from '../../components/campaign/GrassrootsWorkers';
import CampaignAds from '../../components/campaign/CampaignAds';
import CreateCampaignModal from '../../components/campaign/CreateCampaignModal';
import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';

export type MainCampaignTab = 'overview' | 'outreach' | 'booths' | 'workers' | 'ads';

interface TabItem {
  key: MainCampaignTab;
  icon: string;
  labelKey: string;
  defaultLabel: string;
}

const TABS: TabItem[] = [
  { key: 'overview', icon: 'home', labelKey: 'campaignManager.tabs.overview', defaultLabel: 'Overview' },
  { key: 'outreach', icon: 'megaphone', labelKey: 'campaignManager.outreach.title', defaultLabel: 'Outreach' },
  { key: 'booths', icon: 'location', labelKey: 'campaignManager.tabs.booths', defaultLabel: 'Booths' },
  { key: 'workers', icon: 'people', labelKey: 'campaignManager.tabs.workers', defaultLabel: 'Cadre' },
  { key: 'ads', icon: 'megaphone', labelKey: 'campaignManager.tabs.ads', defaultLabel: 'Ads' },
];

export default function CampaignManagerScreen() {
  const { t } = useTranslation();
  const { insets } = useResponsive();
  const { colors } = useTheme();

  const [activeTab, setActiveTab] = useState<MainCampaignTab>('outreach');
  const [outreachChannel, setOutreachChannel] = useState<OutreachChannel>('chat');
  const [refreshing, setRefreshing] = useState(false);
  const [createCampaignVisible, setCreateCampaignVisible] = useState(false);
  const outreachTopic = outreachChannel === 'chat' || outreachChannel === 'status' ? 'whatsapp' : outreachChannel;

  const loadCampaignWorkspace = useCampaignStore((s) => s.loadCampaignWorkspace);

  useEffect(() => {
    loadCampaignWorkspace();
  }, [loadCampaignWorkspace]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadCampaignWorkspace().finally(() => setRefreshing(false));
  }, [loadCampaignWorkspace]);

  const onCampaignCreated = useCallback(() => {
    loadCampaignWorkspace();
  }, [loadCampaignWorkspace]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: t('campaignManager.screenTitle', { defaultValue: 'Campaign Command Center' }),
          headerShown: true,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.primary,
          headerTitleStyle: { fontWeight: '800', fontSize: 17 },
          headerRight: () => (
            <DiscoveryGuideButton
              sourceScreen="campaign_manager"
              topic={activeTab === 'outreach' ? outreachTopic : activeTab}
            />
          ),
        }}
      />

      <CompactToolbar>
        <ChoiceMenu
          label={t('campaignManager.screenTitle')}
          value={activeTab}
          onChange={setActiveTab}
          options={TABS.map((tab) => ({
            value: tab.key,
            label: t(tab.labelKey, { defaultValue: tab.defaultLabel }),
            icon: tab.icon as keyof typeof Ionicons.glyphMap,
          }))}
        />
        <ToolbarButton
          label={t('campaignManager.createCampaign')}
          icon="add-circle-outline"
          onPress={() => setCreateCampaignVisible(true)}
        />
        <Pressable
          accessibilityLabel={t('common.refresh')}
          accessibilityRole="button"
          accessibilityState={{ disabled: refreshing, busy: refreshing }}
          style={[styles.refresh, { backgroundColor: colors.background, borderColor: colors.border }]}
          onPress={onRefresh}
          disabled={refreshing}
        >
          {refreshing
            ? <ActivityIndicator size="small" color={colors.primary} />
            : <Ionicons name="refresh" size={18} color={colors.text} />}
        </Pressable>
      </CompactToolbar>

      {/* ─── Active Tab Content ─── */}
      <View style={styles.content}>
        {activeTab === 'overview' && (
          <GrassrootsOverview
            onNavigateTab={setActiveTab}
            onOpenOutreach={(channel) => {
              setOutreachChannel(channel);
              setActiveTab('outreach');
            }}
          />
        )}
        <View style={activeTab === 'outreach' ? styles.content : styles.hidden}>
          <SimplifiedOutreach
            channel={outreachChannel}
            onChannelChange={setOutreachChannel}
            active={activeTab === 'outreach'}
          />
        </View>
        {activeTab === 'booths' && <GrassrootsBooths />}
        {activeTab === 'workers' && <GrassrootsWorkers />}
        {activeTab === 'ads' && <CampaignAds />}
      </View>

      {/* Bottom spacer for insets */}
      <View style={{ height: insets.bottom }} />

      <CreateCampaignModal
        visible={createCampaignVisible}
        onClose={() => setCreateCampaignVisible(false)}
        onCreated={onCampaignCreated}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    flex: 1,
  },
  hidden: { display: 'none' },
  refresh: {
    width: 44,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
