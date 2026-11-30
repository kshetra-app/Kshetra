import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../lib/theme';
import { getDiscoveryGuide } from '../lib/discoveryCatalog';
import DiscoveryHubSheet from './DiscoveryHubSheet';

interface GuideLocation {
  sourceScreen: string;
  topic?: string;
}

export function DiscoveryGuideButton({ sourceScreen, topic }: GuideLocation) {
  const [visible, setVisible] = useState(false);
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('discovery.tabs.guide')}
        onPress={() => setVisible(true)}
        style={styles.button}
      >
        <Ionicons name="help-circle-outline" size={22} color={colors.primary} />
      </Pressable>
      {visible && (
        <DiscoveryHubSheet
          visible
          sourceScreen={sourceScreen}
          topic={topic}
          onClose={() => setVisible(false)}
        />
      )}
    </>
  );
}

// Inline help keeps forms and video dialogs on their current modal.
export function DiscoveryGuideHint({ sourceScreen, topic }: GuideLocation) {
  const [open, setOpen] = useState(false);
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const entry = getDiscoveryGuide(sourceScreen)?.topics.find((item) => item.id === topic);
  if (!entry) return null;

  return (
    <View style={[styles.hint, { borderColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('discovery.tabs.guide')}
        onPress={() => setOpen((previous) => !previous)}
        style={styles.hintToggle}
      >
        <Ionicons name="help-circle-outline" size={17} color={colors.primary} />
        <Text style={[styles.hintLabel, { color: colors.primary }]}>
          {t('discovery.tabs.guide')}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={colors.primary} />
      </Pressable>
      {open && (
        <View style={styles.hintBody}>
          {i18n.language && !i18n.language.startsWith('en') && (
            <Text style={{ color: colors.textSecondary }}>{t('discoveryGuide.language')}</Text>
          )}
          <Text style={{ color: colors.text, fontWeight: '700' }}>{entry.title}</Text>
          <Text style={{ color: colors.textSecondary }}>{entry.body}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  hint: {
    marginHorizontal: 12,
    marginVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  hintToggle: {
    flexDirection: 'row',
    minHeight: 44,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  hintLabel: { flex: 1, fontWeight: '700' },
  hintBody: { paddingHorizontal: 10, paddingBottom: 10, gap: 6 },
});
