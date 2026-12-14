import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, } from 'react-native';
import { Pressable, TextInput } from '../../components/ControlTour';
import { useFeedStore } from '../../stores/feed';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useTheme } from '../../lib/theme';
import { useFeatureFlags } from '../../lib/featureFlags';
import { useLiveExchangeStore } from '../../stores/liveExchange';
import { useNotificationsStore } from '../../stores/notifications';
import { useDMStore } from '../../stores/dmStore';
import { useAuthStore } from '../../stores/auth';
import { selectOwnedUnreadCount } from '../../lib/notificationInboxOwnership';
import FeedScreen from './feed';
import ShortsScreen from './shorts';
import LiveTabScreen from './live';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';
import { apiClient } from '../../lib/api';
import { trackProductEvent } from '../../lib/analytics';

export type CommunitySegment = 'feed' | 'shorts' | 'live';

interface SegmentOption {
  key: CommunitySegment;
  labelKey: string;
  defaultLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  flagEnabled: boolean;
  showLiveDot?: boolean;
}

export default function CommunityScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const flags = useFeatureFlags();

  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);
  const userId = user?.id ?? null;
  const notificationUnreadCount = useNotificationsStore((s) => selectOwnedUnreadCount(s, userId));
  const dmUnreadCount = useDMStore((s) => s.unreadCount);
  const refreshDMUnreadCount = useDMStore((s) => s.refreshUnreadCount);

  // Fetch DM unread count on mount and when user session changes
  useEffect(() => {
    if (user?.id) {
      refreshDMUnreadCount(user.id, session?.access_token);
    }
  }, [user?.id, session?.access_token, refreshDMUnreadCount]);

  // In-memory state only (never persisted, resets to feed on unmount/entry)
  const [activeSegment, setActiveSegment] = useState<CommunitySegment>('feed');
  const [showDiscoveryHub, setShowDiscoveryHub] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const universalSearchQuery = useFeedStore((state) => state.searchQuery);
  const setSearchQuery = useFeedStore((state) => state.setSearchQuery);

  // Live count for real-time red dot badge
  const liveEvents = useLiveExchangeStore(useShallow((s) => s.getLiveTabFeed()));
  const liveCount = liveEvents.filter((e) => e.status === 'live').length;

  const segments: SegmentOption[] = useMemo(
    () => [
      {
        key: 'feed',
        labelKey: 'tabs.feed',
        defaultLabel: 'Feed',
        icon: 'chatbubbles',
        flagEnabled: flags.enableFeed,
      },
      {
        key: 'shorts',
        labelKey: 'tabs.shorts',
        defaultLabel: 'Shorts',
        icon: 'play-circle',
        flagEnabled: flags.enableShortsTab,
      },
      {
        key: 'live',
        labelKey: 'tabs.live',
        defaultLabel: 'Live',
        icon: 'radio',
        flagEnabled: flags.enableLiveTab,
        showLiveDot: liveCount > 0,
      },
    ],
    [flags.enableFeed, flags.enableShortsTab, flags.enableLiveTab, liveCount],
  );

  // Visible segments according to feature flags
  const visibleSegments = useMemo(
    () => segments.filter((s) => s.flagEnabled),
    [segments],
  );

  // Active segment resolution: fallback to first visible if current is disabled
  const effectiveSegment = useMemo(() => {
    const isCurrentActiveVisible = visibleSegments.some((s) => s.key === activeSegment);
    if (!isCurrentActiveVisible && visibleSegments.length > 0) {
      return visibleSegments[0].key;
    }
    return activeSegment;
  }, [activeSegment, visibleSegments]);

  const searchPlaceholder = useMemo(() => {
    if (effectiveSegment === 'feed') return t('feed.searchPlaceholder', { defaultValue: 'Search discussions, news, #tags...' });
    if (effectiveSegment === 'shorts') return t('shorts.searchPlaceholder', { defaultValue: 'Search shorts, creators, topics...' });
    return t('lmx.searchPlaceholder', { defaultValue: 'Search live rooms, issues, speakers...' });
  }, [effectiveSegment, t]);


  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Persistent Community Header (Logo, Notifications, DMs) */}
      <View
        style={[
          styles.persistentHeader,
          {
            paddingTop: insets.top + 6,
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Text accessibilityRole="header" style={[styles.brandText, { color: colors.text }]}>
          {t('tabs.community')}
        </Text>

        <View style={styles.headerIconsRow}>
          {/* Guide & Discovery Hub button */}
          <Pressable
            style={[styles.headerIconButton, { backgroundColor: colors.background, borderColor: colors.goldBorder || colors.border }]}
            onPress={() => setShowDiscoveryHub(true)}
            accessibilityLabel={t('discovery.tabs.guide', { defaultValue: 'Community Guide' })}
          >
            <Ionicons name="sparkles-outline" size={19} color={colors.gold || colors.primary} />
          </Pressable>

          {/* Notifications Bell -> /notifications */}
          <Pressable
            style={[styles.headerIconButton, { backgroundColor: colors.background, borderColor: colors.border }]}
            onPress={() => router.push('/notifications')}
            accessibilityHint={t('discovery.features.notifications.desc')} accessibilityLabel={t('more.tiles.notifications', { defaultValue: 'Notifications' })}
          >
            <Ionicons name="notifications-outline" size={19} color={colors.text} />
            {notificationUnreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {notificationUnreadCount > 99 ? '99+' : notificationUnreadCount}
                </Text>
              </View>
            )}
          </Pressable>

          {/* Universal Search (Search across Feed, Shorts, Live) */}
          <Pressable
            style={[
              styles.headerIconButton,
              { backgroundColor: colors.background, borderColor: colors.border },
              (searchOpen || universalSearchQuery.length > 0) && { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
            ]}
            onPress={() => setSearchOpen((v) => !v)}
              accessibilityLabel={t('common.search')} accessibilityHint={searchPlaceholder}
          >
            <Ionicons
              name={searchOpen ? 'close' : 'search'}
              size={19}
              color={(searchOpen || universalSearchQuery.length > 0) ? colors.primary : colors.text}
            />
          </Pressable>

          {/* DM Paper-Plane -> /messages (Dedicated Unread Count, never merged) */}
          <Pressable
            style={[styles.headerIconButton, { backgroundColor: colors.background, borderColor: colors.border }]}
            onPress={() => router.push('/messages' as any)}
            accessibilityHint={t('discovery.features.messages.desc')} accessibilityLabel={t('more.tiles.messages', { defaultValue: 'Direct Messages' })}
          >
            <Ionicons name="paper-plane-outline" size={19} color={colors.text} />
            {dmUnreadCount > 0 && (
              <View style={[styles.badge, { backgroundColor: '#10B981' }]}>
                <Text style={styles.badgeText}>
                  {dmUnreadCount > 99 ? '99+' : dmUnreadCount}
                </Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {/* Universal Expandable Search Bar */}
      {searchOpen && (
        <View style={[styles.universalSearchBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <Ionicons name="search" size={16} color={colors.primary} />
          <TextInput
            style={[styles.universalSearchInput, { color: colors.text }]}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.textMuted}
            value={universalSearchQuery}
            onChangeText={setSearchQuery}
            autoFocus
            clearButtonMode="while-editing"
          />
          {universalSearchQuery.length > 0 && (
            <Pressable accessibilityLabel={t('common.clear')} onPress={() => setSearchQuery('')} hitSlop={6}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      )}

      {/* Horizontal Segmented Control (Feed | Shorts | Live) */}
      <View
        style={[
          styles.segmentedContainer,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View
          style={[
            styles.pillTrack,
            {
              backgroundColor: colors.background,
              borderColor: colors.goldBorder || colors.border,
            },
          ]}
        >
          {visibleSegments.map((item) => {
            const isActive = effectiveSegment === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  if (item.key === effectiveSegment) return;
                  setActiveSegment(item.key);
                  void trackProductEvent(apiClient, 'screen_viewed', { screen: `/${item.key}` });
                }}
                style={[
                  styles.pillButton,
                  isActive && [styles.pillButtonActive, { backgroundColor: colors.primary }],
                ]}
                accessibilityRole="tab"
                accessibilityHint={t(item.key === 'feed' ? 'discovery.features.communityFeed.desc' : item.key === 'shorts' ? 'discovery.features.shorts.desc' : 'discovery.features.poligramLive.desc')}
                accessibilityState={{ selected: isActive }}
              >
                <View style={styles.pillContent}>
                  <Ionicons
                    name={item.icon}
                    size={14}
                    color={isActive ? '#FFFFFF' : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.pillText,
                      { color: isActive ? '#FFFFFF' : colors.textSecondary },
                      isActive && styles.pillTextActive,
                    ]}
                  >
                    {t(item.labelKey, { defaultValue: item.defaultLabel })}
                  </Text>
                  {item.showLiveDot && (
                    <View
                      style={[
                        styles.liveDot,
                        { backgroundColor: '#EF4444' },
                      ]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Content Area */}
      <View style={styles.contentArea}>
        {effectiveSegment === 'feed' && <FeedScreen hideHeader />}
        {effectiveSegment === 'shorts' && <ShortsScreen hideHeader searchQuery={universalSearchQuery} />}
        {effectiveSegment === 'live' && <LiveTabScreen hideHeader searchQuery={universalSearchQuery} />}
      </View>
    
      <DiscoveryHubSheet
        visible={showDiscoveryHub}
        onClose={() => setShowDiscoveryHub(false)}
        sourceScreen={effectiveSegment === 'live' ? 'live_feed' : effectiveSegment}
      />
</View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  segmentedContainer: {
    paddingHorizontal: 12,
    paddingBottom: 4,
    borderBottomWidth: 1,
    zIndex: 20,
  },
  pillTrack: {
    flexDirection: 'row',
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillButton: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillButtonActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  pillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    width: '100%',
  },
  pillText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  pillTextActive: {
    fontWeight: '800',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginLeft: 2,
  },
  contentArea: {
    flex: 1,
  },
  universalSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  universalSearchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  persistentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 4,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 25,
  },
  brandText: {
    flex: 1,
    minWidth: 0,
    fontSize: 20,
    fontWeight: '800',
  },
  headerIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  headerIconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#EF4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
});
