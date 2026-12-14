import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ScrollView, useControlTour } from './ControlTour';
import { useTheme } from '../lib/theme';
import {
  DISCOVERY_GOALS,
  SCREEN_GUIDES,
  getDiscoveryGuide,
  guideEntryRoute,
  searchDiscoveryCatalog,
  type GuideMatch,
} from '../lib/discoveryCatalog';

type HubSection = 'guide' | 'goals' | 'directory' | 'search';
type ScreenGroup = GuideMatch['guide']['category'];
const directory = Object.values(SCREEN_GUIDES);

export interface DiscoveryHubSheetProps {
  visible: boolean;
  onClose: () => void;
  sourceScreen?: string;
  topic?: string;
  onWalkthrough?: () => void;
  initialSection?: HubSection;
}

export default function DiscoveryHubSheet({
  visible,
  onClose,
  sourceScreen = 'map',
  topic,
  onWalkthrough,
  initialSection = 'guide',
}: DiscoveryHubSheetProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const start = useControlTour();
  const play = onWalkthrough ?? (start && (() => { onClose(); start(); }));
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  const context = getDiscoveryGuide(sourceScreen);
  const [section, setSection] = useState<HubSection>(initialSection);
  const [selection, setSelection] = useState<GuideMatch>();
  const [showTopics, setShowTopics] = useState(false);
  const [query, setQuery] = useState('');
  const [openGroup, setOpenGroup] = useState<ScreenGroup | null>('primary');
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!visible) return;
    setSection(!context && initialSection === 'guide' ? 'directory' : initialSection);
    setSelection(
      context
        ? { guide: context, topic: context.topics.find((item) => item.id === topic) }
        : undefined,
    );
    setShowTopics(false);
    setQuery('');
    setOpenGroup('primary');
  }, [visible, context, topic, initialSection]);

  const results = useMemo(() => searchDiscoveryCatalog(query, t), [query, t]);
  const guide = selection?.guide ?? context;
  const selectedTopic = selection?.topic ?? guide?.topics[0];
  const translatedTitle = (entry: NonNullable<typeof guide>) =>
    t(entry.titleKey, { defaultValue: entry.title });
  const groupLabels = {
    primary: t('discoveryGuide.mainScreens'),
    civic: t('discovery.categories.civic'),
    media: t('discovery.categories.media'),
    workflow: t('discoveryGuide.workflows'),
  };

  function changeSection(next: HubSection) {
    Keyboard.dismiss();
    setSection(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function select(match: GuideMatch) {
    setSelection(match);
    setShowTopics(false);
    changeSection('guide');
  }

  function openRoute(route: string) {
    onClose();
    router.push(route as Href);
  }

  function renderMatch(match: GuideMatch) {
    const title = translatedTitle(match.guide);
    return (
      <Pressable
        key={`${match.guide.screenKey}/${match.topic?.id ?? ''}`}
        style={[styles.row, { borderBottomColor: colors.border }]}
        onPress={() => select(match)}
        accessibilityRole="button"
        accessibilityLabel={match.topic ? `${match.topic.title}, ${title}` : title}
      >
        <View style={styles.textWrap}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>
            {match.topic?.title ?? title}
          </Text>
          <Text style={[styles.description, { color: colors.textSecondary }]}>
            {match.topic ? title : match.guide.purpose}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
      </Pressable>
    );
  }

  const tabs: { value: HubSection; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    {
      value: 'guide',
      label: t('discovery.tabs.guide', { defaultValue: 'Page Help' }),
      icon: 'help-circle-outline',
    },
    {
      value: 'goals',
      label: t('discovery.tabs.goals', { defaultValue: 'Goals' }),
      icon: 'flag-outline',
    },
    {
      value: 'directory',
      label: t('discovery.tabs.directory', { defaultValue: 'Features' }),
      icon: 'grid-outline',
    },
    {
      value: 'search',
      label: t('common.search', { defaultValue: 'Search' }),
      icon: 'search-outline',
    },
  ];
  const route = guide && guideEntryRoute(guide, selectedTopic);
  const searchMatches = query.trim()
    ? results.guides
    : directory.slice(0, 5).map((entry) => ({ guide: entry }));

  if (!visible) return null;
  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.backdrop, { paddingTop: insets.top + 8 }]}
        behavior={Platform.OS === 'android' ? 'height' : 'padding'}
      >
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom }]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text
              accessibilityRole="header"
              style={[styles.heading, styles.textWrap, { color: colors.text }]}
            >
              {t('discovery.hubTitle', { defaultValue: 'POLIGRAM Discovery & Guide' })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close', { defaultValue: 'Close' })}
              style={styles.iconButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={23} color={colors.text} />
            </Pressable>
          </View>
          <View style={[styles.tabs, { borderBottomColor: colors.border }]}>
            {tabs.map((tab) => {
              const active = section === tab.value;
              const tint = active ? colors.primary : colors.textSecondary;
              return (
                <Pressable
                  key={tab.value}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.tab,
                    { borderBottomColor: active ? colors.primary : 'transparent' },
                  ]}
                  onPress={() =>
                    changeSection(tab.value === 'guide' && !guide ? 'directory' : tab.value)
                  }
                >
                  <Ionicons name={tab.icon} size={16} color={tint} />
                  <Text style={[styles.tabText, { color: tint }]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            {section === 'guide' && guide && selectedTopic && (
              <>
                {guide === context && play && (
                  <Pressable accessibilityRole="button" accessibilityLabel={onWalkthrough ? t('mapTour.title') : t('controlTour.title')} onPress={play}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#123E68', padding: 14, borderRadius: 14 }}>
                    <Ionicons name="play-circle" size={24} color="#67E8F9" />
                    <Text style={{ color: 'white', flex: 1, fontWeight: '700' }}>{onWalkthrough ? t('mapTour.title') : t('controlTour.title')}</Text>
                  </Pressable>
                )}
                {guide === context && (
                  <Text style={[styles.description, { color: colors.textSecondary }]}>
                    {t('discovery.currentScreen', { defaultValue: 'Current Screen' })}
                  </Text>
                )}
                <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
                  {translatedTitle(guide)}
                </Text>
                <Text style={[styles.body, { color: colors.textSecondary }]}>{guide.purpose}</Text>
                {i18n.language && !i18n.language.startsWith('en') && (
                  <Text style={[styles.description, { color: colors.textSecondary }]}>
                    {t('discoveryGuide.language')}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('discoveryGuide.topics')}, ${selectedTopic.title}`}
                  accessibilityState={{ expanded: showTopics }}
                  onPress={() => setShowTopics((open) => !open)}
                  style={[
                    styles.topicToggle,
                    { borderColor: colors.border, backgroundColor: colors.background },
                  ]}
                >
                  <Text style={[styles.rowTitle, styles.textWrap, { color: colors.text }]}>
                    {t('discoveryGuide.topics')}
                  </Text>
                  <Ionicons
                    name={showTopics ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
                {showTopics &&
                  guide.topics.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: item === selectedTopic }}
                      style={[styles.row, { borderBottomColor: colors.border }]}
                      onPress={() => select({ guide, topic: item })}
                    >
                      <Text style={[styles.rowTitle, styles.textWrap, { color: colors.text }]}>
                        {item.title}
                      </Text>
                      {item === selectedTopic && (
                        <Ionicons name="checkmark" size={16} color={colors.primary} />
                      )}
                    </Pressable>
                  ))}
                <View
                  style={[
                    styles.article,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text
                    accessibilityRole="header"
                    style={[styles.rowTitle, { color: colors.text }]}
                  >
                    {selectedTopic.title}
                  </Text>
                  <Text style={[styles.body, { color: colors.textSecondary }]}>
                    {selectedTopic.body}
                  </Text>
                </View>
                {route &&
                  (guide !== context || (selectedTopic.route && selectedTopic.id !== topic)) && (
                    <Pressable
                      style={[styles.row, { borderBottomColor: colors.border }]}
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        guide.entryRoute
                          ? 'discoveryGuide.openStartingPage'
                          : 'discoveryGuide.openPage',
                      )}
                      onPress={() => openRoute(route)}
                    >
                      <Text style={[styles.rowTitle, styles.textWrap, { color: colors.primary }]}>
                        {t(
                          guide.entryRoute
                            ? 'discoveryGuide.openStartingPage'
                            : 'discoveryGuide.openPage',
                        )}
                      </Text>
                      <Ionicons name="arrow-forward" size={17} color={colors.primary} />
                    </Pressable>
                  )}
              </>
            )}

            {section === 'goals' && (
              <>
                <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
                  {t('discovery.goalsHeading', { defaultValue: 'What would you like to do?' })}
                </Text>
                {DISCOVERY_GOALS.map((goal) => (
                  <Pressable
                    key={goal.id}
                    accessibilityRole="button"
                    style={[styles.row, { borderBottomColor: colors.border }]}
                    onPress={() => {
                      if (goal.targetRoute) openRoute(goal.targetRoute);
                    }}
                  >
                    <Ionicons
                      name={goal.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={goal.color}
                    />
                    <View style={styles.textWrap}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {t(goal.titleKey)}
                      </Text>
                      <Text style={[styles.description, { color: colors.textSecondary }]}>
                        {t(goal.descKey)}
                      </Text>
                    </View>
                    <Ionicons name="arrow-forward" size={16} color={colors.textSecondary} />
                  </Pressable>
                ))}
              </>
            )}

            {section === 'directory' && (
              <>
                <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
                  {t('discovery.directoryHeading', { defaultValue: 'Feature Directory' })}
                </Text>
                {(Object.keys(groupLabels) as ScreenGroup[]).map((group) => (
                  <View key={group}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={groupLabels[group]}
                      accessibilityState={{ expanded: openGroup === group }}
                      style={[
                        styles.topicToggle,
                        { borderColor: colors.border, backgroundColor: colors.background },
                      ]}
                      onPress={() => setOpenGroup((active) => (active === group ? null : group))}
                    >
                      <Text style={[styles.rowTitle, styles.textWrap, { color: colors.text }]}>
                        {groupLabels[group]}
                      </Text>
                      <Ionicons
                        name={openGroup === group ? 'chevron-up' : 'chevron-down'}
                        size={17}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                    {openGroup === group &&
                      directory
                        .filter((entry) => entry.category === group)
                        .map((entry) => renderMatch({ guide: entry }))}
                  </View>
                ))}
              </>
            )}

            {section === 'search' && (
              <>
                <View style={[styles.searchBar, { borderColor: colors.border }]}>
                  <Ionicons name="search" size={18} color={colors.textSecondary} />
                  <TextInput
                    style={[styles.searchInput, { color: colors.text }]}
                    accessibilityLabel={t('discovery.searchPlaceholder', {
                      defaultValue: 'Search features, goals, or help...',
                    })}
                    placeholder={t('discovery.searchPlaceholder', {
                      defaultValue: 'Search features, goals, or help...',
                    })}
                    placeholderTextColor={colors.textMuted}
                    value={query}
                    onChangeText={setQuery}
                    autoCorrect={false}
                    returnKeyType="search"
                    onSubmitEditing={Keyboard.dismiss}
                  />
                  {!!query && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.clear')}
                      onPress={() => setQuery('')}
                      style={styles.iconButton}
                    >
                      <Ionicons
                        name="close-circle-outline"
                        size={20}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  )}
                </View>
                {results.goals.length > 0 &&
                  !!query.trim() &&
                  results.goals.map((goal) => (
                    <Pressable
                      key={goal.id}
                      accessibilityRole="button"
                      style={[styles.row, { borderBottomColor: colors.border }]}
                      onPress={() => {
                        if (goal.targetRoute) openRoute(goal.targetRoute);
                      }}
                    >
                      <Text style={[styles.rowTitle, styles.textWrap, { color: colors.text }]}>
                        {t(goal.titleKey)}
                      </Text>
                      <Ionicons name="arrow-forward" size={16} color={colors.textSecondary} />
                    </Pressable>
                  ))}
                {searchMatches.map(renderMatch)}
                {searchMatches.length === 0 && results.goals.length === 0 && (
                  <Text style={[styles.body, { color: colors.textSecondary }]}>
                    {t('common.noResults', { defaultValue: 'No results found' })}
                  </Text>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000075',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    maxHeight: '96%',
    width: '100%',
    maxWidth: 680,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: {
    flexGrow: 1,
    flexBasis: '25%',
    minWidth: 76,
    borderBottomWidth: 2,
    minHeight: 48,
    gap: 3,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 4,
  },
  tabText: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  content: { padding: 16, paddingBottom: 24, gap: 10 },
  heading: { fontSize: 20, fontWeight: '700' },
  textWrap: { flex: 1, minWidth: 0 },
  body: { fontSize: 15, lineHeight: 22 },
  description: { fontSize: 13, lineHeight: 18 },
  article: { padding: 14, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  topicToggle: {
    minHeight: 44,
    padding: 10,
    gap: 8,
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  row: {
    flexDirection: 'row',
    minHeight: 48,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  searchInput: { flex: 1, minHeight: 46, fontSize: 15 },
});
