import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotificationsStore } from '../../stores/notifications';
import { useAuthStore } from '../../stores/auth';
import { selectOwnedUnreadCount } from '../../lib/notificationInboxOwnership';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';
import { useTheme } from '../../lib/theme';
import { tapLight } from '../../lib/haptics';
import {
  getFeaturedMoreItem,
  getMoreMenuSections,
  type FeatureDirectoryItem,
} from '../../lib/discoveryCatalog';

export default function MoreScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const unread = useNotificationsStore((s) => selectOwnedUnreadCount(s, userId));
  const [showDiscoveryHub, setShowDiscoveryHub] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const featuredPagesAndLeaders = getFeaturedMoreItem();
  const moreSections = getMoreMenuSections().map(({ category, items }) => ({
    key: category,
    title: t(`discovery.categories.${category}`, { defaultValue: 'More' }),
    items,
  }));

  const go = (item: FeatureDirectoryItem) => {
    tapLight();
    router.push(item.route as any);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: colors.border }]}
      >
        <View style={styles.headerRow}>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.title, { color: colors.text }]}>
              {t('more.title', { defaultValue: t('tabs.more', { defaultValue: 'More' }) })}
            </Text>
          </View>
          <Pressable
            style={[styles.helpTrigger, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push('/search')}
            accessibilityRole="button"
            accessibilityLabel={t('search.title')}
          >
            <Ionicons name="search" size={19} color={colors.primary} />
          </Pressable>
          <Pressable
            style={[
              styles.helpTrigger,
              { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border },
            ]}
            onPress={() => {
              tapLight();
              setShowDiscoveryHub(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('discovery.hubTitle', { defaultValue: 'Discovery Hub' })}
          >
            <Ionicons name="sparkles-outline" size={17} color={colors.gold || colors.primary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
        {featuredPagesAndLeaders && (
          <Pressable
            accessibilityRole="button"
            style={[
              styles.featuredCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => go(featuredPagesAndLeaders)}
          >
            <View style={styles.featuredContent}>
              <View
                style={[styles.featuredIconWrap, { backgroundColor: colors.background }]}
              >
                <Ionicons name="people" size={24} color={colors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.featuredTitle, { color: colors.text }]}>{t(featuredPagesAndLeaders.titleKey)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </View>
          </Pressable>
        )}

        {moreSections.map((section) => (
          <GroupedSection
            key={section.key}
            title={section.title}
            items={section.items}
            expanded={expandedSection === section.key}
            onToggle={() => setExpandedSection((current) => current === section.key ? null : section.key)}
            onPress={go}
            unread={unread}
          />
        ))}
      </ScrollView>

      <DiscoveryHubSheet
        visible={showDiscoveryHub}
        onClose={() => setShowDiscoveryHub(false)}
        sourceScreen="more"
        topic={expandedSection ?? undefined}
      />
    </View>
  );
}

function GroupedSection({
  title,
  items,
  expanded,
  onToggle,
  onPress,
  unread,
}: {
  title: string;
  items: FeatureDirectoryItem[];
  expanded: boolean;
  onToggle: () => void;
  onPress: (item: FeatureDirectoryItem) => void;
  unread: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.sectionWrap}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={[styles.groupTrigger, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={onToggle}>
        <Text style={[styles.rowTitle, styles.rowTextWrap, { color: colors.text }]}>{title}</Text>
        {!expanded && unread > 0 && items.some((item) => item.id === 'notifications') && (
          <View style={[styles.badgePill, { backgroundColor: colors.primary }]}>
            <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
          </View>
        )}
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textSecondary} />
      </Pressable>
      {expanded && <View
        style={[
          styles.cardContainer,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const badge = item.id === 'notifications' && unread > 0 ? unread : undefined;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              style={[
                styles.rowItem,
                !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border + '60' },
              ]}
              onPress={() => onPress(item)}
            >
              <View style={[styles.rowIconWrap, { backgroundColor: item.color + '15' }]}>
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={item.color}
                />
              </View>

              <View style={styles.rowTextWrap}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{t(item.titleKey)}</Text>
              </View>

              <View style={styles.rowRight}>
                {badge ? (
                  <View style={[styles.badgePill, { backgroundColor: colors.primary }]}>
                    <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
                  </View>
                ) : (
                  <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  headerRow: {
    width: '100%',
    maxWidth: 768,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  content: {
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
    paddingTop: 8,
  },
  helpTrigger: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  featuredCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 4,
  },
  featuredContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  featuredIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featuredTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sectionWrap: {
    marginBottom: 6,
    marginHorizontal: 16,
  },
  groupTrigger: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 10,
  },
  cardContainer: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: 4,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 12,
  },
  rowIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlignVertical: 'center',
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgePill: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
