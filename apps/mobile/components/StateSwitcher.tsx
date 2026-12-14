import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  } from 'react-native';
import { ScrollView, Pressable, TextInput, Modal } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { STATES } from '@kshetra/shared';
import { useActiveStateStore } from '../stores/activeState';
import { isStateSupported, getStateData } from '../lib/stateRegistry';
import { usePrefetchState } from '../lib/usePrefetchState';
import { useTheme } from '../lib/theme';
import { getLocalizedStateName } from '../lib/seedTranslations';

export default function StateSwitcher({
  allowWideLabel = false,
  fitToolbar = false,
  onStateSelected,
  picker,
  searchable = false,
}: {
  allowWideLabel?: boolean;
  fitToolbar?: boolean;
  onStateSelected?: (code: string) => void;
  picker?: { visible: boolean; setVisible: (visible: boolean) => void; focusSearch?: boolean };
  searchable?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [localVisible, setLocalVisible] = useState(false);
  const visible = picker?.visible ?? localVisible;
  const setVisible = picker?.setVisible ?? setLocalVisible;
  const [search, setSearch] = useState('');
  useEffect(() => {
    if (!visible) setSearch('');
  }, [visible]);
  const stateCode = useActiveStateStore((s) => s.stateCode);
  const setStateCode = useActiveStateStore((s) => s.setStateCode);
  const currentState = STATES[stateCode];
  const { prefetch } = usePrefetchState();

  const handleSelect = (code: string) => {
    setStateCode(code);
    onStateSelected?.(code);
    setVisible(false);
  };

  // Phase 4b: Prefetch on hover/focus
  const handlePressIn = (code: string) => {
    prefetch(code);
  };

  const language = (i18n.resolvedLanguage ?? i18n.language ?? 'en').split('-')[0];
  const triggerLabel = getLocalizedStateName(stateCode, language, currentState?.name ?? 'India');
  const normalize = (value: string) => value.normalize('NFKC').replace(/\p{Cf}/gu, '').trim().toLocaleLowerCase(language);
  const query = normalize(search);
  const matches = (...names: string[]) => !query || names.some((name) => {
    const candidate = normalize(name);
    return candidate.startsWith(query) || candidate.split(/[\s-]+/).some((word) => word.startsWith(query));
  });
  const showIndia = matches(t('stateSwitcherExtended.nationalView'), getLocalizedStateName('IN', language, 'India'), 'India');
  const states = Object.values(STATES).map((state) => ({
    ...state,
    localizedName: getLocalizedStateName(state.code, language, state.name),
  })).filter((state) => state.code !== 'IN' && matches(state.localizedName, state.name));

  return (
    <>
      <Pressable
        style={[styles.trigger, allowWideLabel && styles.wideTrigger, fitToolbar && styles.toolbarTrigger, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={triggerLabel}
        accessibilityHint={t('stateSwitcher.selectState')}
        accessibilityState={{ expanded: visible }}
      >
        <Ionicons name="location" size={14} color={colors.primary} />
        <Text style={[styles.triggerText, allowWideLabel && styles.wideTriggerText, fitToolbar && styles.toolbarLabel, { color: colors.text }]} numberOfLines={allowWideLabel ? undefined : 1}>{triggerLabel}</Text>
        <Ionicons name="chevron-down" size={12} color={colors.textSecondary} />
      </Pressable>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setVisible(false)}>
          <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('stateSwitcher.selectState')}</Text>
            {searchable && (
              <TextInput
                accessibilityLabel={t('common.search')}
                placeholder={t('common.search')}
                placeholderTextColor={colors.textMuted}
                style={[styles.search, { borderColor: colors.border, color: colors.text }]}
                autoFocus={picker?.focusSearch}
                autoCorrect={false}
                autoCapitalize="none"
                maxLength={80}
                value={search}
                onChangeText={setSearch}
              />
            )}
            <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {showIndia && <Pressable
                key="IN"
                style={[
                  styles.stateRow,
                  stateCode === 'IN' && { backgroundColor: colors.primaryLight },
                ]}
                onPress={() => handleSelect('IN')}
              >
                <View style={styles.stateInfo}>
                  <Text
                    style={[
                      styles.stateName,
                      { color: colors.text },
                      stateCode === 'IN' && { color: colors.primary, fontWeight: '800' },
                    ]}
                  >
                    {t('stateSwitcherExtended.nationalView')}
                  </Text>
                  <Text style={[styles.stateSeats, { color: colors.textMuted }]}>
                    {t('stateSwitcherExtended.statesAndUTs')}
                  </Text>
                </View>
                {stateCode === 'IN' && (
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                )}
              </Pressable>}

              {states.map((state) => {
                const supported = isStateSupported(state.code);
                const isActive = state.code === stateCode;
                const data = supported ? getStateData(state.code) : null;
                return (
                  <Pressable
                    key={state.code}
                    style={[
                      styles.stateRow,
                      isActive && { backgroundColor: colors.primaryLight },
                      !supported && styles.stateRowDisabled,
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isActive, disabled: !supported }}
                    onPress={() => supported && handleSelect(state.code)}
                    onPressIn={() => supported && handlePressIn(state.code)}
                    disabled={!supported}
                  >
                    <View style={styles.stateInfo}>
                      <Text
                        style={[
                          styles.stateName,
                          { color: colors.text },
                          isActive && { color: colors.primary, fontWeight: '800' },
                          !supported && { color: colors.textMuted },
                        ]}
                      >
                        {state.localizedName}
                      </Text>
                      <Text style={[styles.stateSeats, { color: colors.textMuted }]}>
                        {state.assemblySeats} {t('stateSwitcher.constituencies')}
                      </Text>
                    </View>
                    {isActive && (
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    )}
                    {supported && !isActive && (
                      <View style={[
                        styles.statusBadge,
                        data?.hasFullData
                          ? styles.statusFull
                          : styles.statusStub,
                      ]}>
                        <Text style={[styles.statusText, { color: data?.hasFullData ? colors.success : colors.gold }]}>
                          {data?.hasFullData ? t('stateSwitcher.full') : `${data?.loadedCount}/${state.assemblySeats}`}
                        </Text>
                      </View>
                    )}
                    {!supported && (
                      <Text style={styles.comingSoon}>{t('stateSwitcher.comingSoon')}</Text>
                    )}
                  </Pressable>
                );
              })}
              {!showIndia && states.length === 0 && (
                <Text style={[styles.empty, { color: colors.textMuted }]}>{t('common.noResults')}</Text>
              )}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 4,
    maxWidth: 130,
    shadowColor: '#2C1810',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  triggerText: {
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 90,
    flexShrink: 1,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  wideTrigger: { maxWidth: '100%', minHeight: 44 },
  wideTriggerText: { maxWidth: undefined, flexShrink: 1 },
  toolbarTrigger: { maxWidth: '100%', minHeight: 44, paddingHorizontal: 6, gap: 3 },
  toolbarLabel: { maxWidth: undefined, flex: 1, minWidth: 0 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  sheet: {
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 360,
    maxHeight: '80%',
  },
  scrollArea: {
    maxHeight: 480,
  },
  search: { minHeight: 44, borderWidth: 1, borderRadius: 10, marginBottom: 8, paddingHorizontal: 12 },
  empty: { textAlign: 'center', padding: 18 },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
    textAlign: 'center',
  },
  stateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
  },
  stateRowDisabled: {
    opacity: 0.5,
  },
  stateInfo: {
    flex: 1,
  },
  stateName: {
    fontSize: 15,
    fontWeight: '600',
  },
  stateSeats: {
    fontSize: 12,
    marginTop: 2,
  },
  comingSoon: {
    fontSize: 11,
    color: '#D97706',
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusFull: {
    backgroundColor: '#10B98120',
  },
  statusStub: {
    backgroundColor: '#F59E0B20',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
