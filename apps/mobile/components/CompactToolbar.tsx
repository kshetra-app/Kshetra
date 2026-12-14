import { useState, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Pressable, TextInput, Modal } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export function CompactToolbar({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      persistentScrollbar
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.toolbarContent}
      style={[
        styles.toolbar,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}
    >
      {children}
    </ScrollView>
  );
}

export function ToolbarButton({
  label,
  icon,
  value,
  onPress,
  selected,
  expanded,
  count,
  primary,
  fit,
}: {
  label: string;
  icon?: IconName;
  value?: string;
  onPress: () => void;
  selected?: boolean;
  expanded?: boolean;
  count?: number;
  primary?: boolean;
  fit?: boolean;
}) {
  const { colors } = useTheme();
  const foreground = primary ? '#FFFFFF' : selected ? colors.primary : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value && value !== label ? `${label}, ${value}` : label}
      accessibilityState={{ selected, expanded }}
      onPress={onPress}
      style={[
        styles.control,
        value ? styles.controlWithText : styles.iconControl,
        fit && styles.fitControl,
        {
          backgroundColor: primary
            ? colors.primary
            : selected
              ? colors.primaryLight
              : colors.background,
          borderColor: primary || selected ? colors.primary : colors.border,
        },
      ]}
    >
      {icon && <Ionicons name={icon} size={17} color={foreground} />}
      {value && (
        <Text numberOfLines={1} style={[styles.controlLabel, fit && styles.fitLabel, { color: foreground }]}>
          {value}
        </Text>
      )}
      {expanded !== undefined && <Ionicons name="chevron-down" size={12} color={foreground} />}
      {!!count && (
        <View style={[styles.badge, { backgroundColor: colors.primary }]}>
          <Text style={styles.badgeLabel}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function ToolbarSheet({
  title,
  onClose,
  children,
  compact,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { t } = useTranslation();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={compact ? 'padding' : undefined}
        style={[
          styles.overlay,
          compact && styles.compactOverlay,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + (compact ? 8 : 0) },
        ]}
      >
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            compact && styles.compactSheet,
            compact && { maxHeight: Math.min(300, Math.round(height * 0.48)) },
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.text }]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={styles.close}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface ChoiceOption<Value extends string | null> {
  value: Value;
  label: string;
  detail?: string;
  icon?: IconName;
  disabled?: boolean;
}

export function ChoiceList<Value extends string | null>({
  options,
  value,
  onChange,
  searchable,
  compact,
}: {
  options: readonly ChoiceOption<Value>[];
  value?: Value;
  onChange: (value: Value) => void;
  searchable?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const visibleOptions = query
    ? options.filter((option) =>
        `${option.label} ${option.value ?? ''}`.toLocaleLowerCase().includes(query),
      )
    : options;

  return (
    <>
      {searchable && (
        <TextInput
          style={[styles.search, { borderColor: colors.border, color: colors.text }]}
          value={search}
          onChangeText={setSearch}
          accessibilityLabel={t('common.search')}
          placeholder={t('common.search')}
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
        />
      )}
      <ScrollView keyboardShouldPersistTaps="handled" style={compact && styles.compactOptions}>
        {visibleOptions.map((option) => {
          const selected = option.value === value;
          const color = option.disabled
            ? colors.textMuted
            : selected
              ? colors.primary
              : colors.text;
          return (
            <Pressable
              key={JSON.stringify(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: option.disabled }}
              disabled={option.disabled}
              onPress={() => onChange(option.value)}
              style={[
                styles.option,
                { borderBottomColor: colors.border },
                selected && { backgroundColor: colors.primaryLight },
              ]}
            >
              {option.icon && <Ionicons name={option.icon} size={18} color={color} />}
              <View style={styles.optionText}>
                <Text style={[styles.optionLabel, { color }]}>{option.label}</Text>
                {option.detail && (
                  <Text style={[styles.optionDetail, { color: colors.textSecondary }]}>
                    {option.detail}
                  </Text>
                )}
              </View>
              {selected && <Ionicons name="checkmark" size={19} color={color} />}
            </Pressable>
          );
        })}
        {visibleOptions.length === 0 && (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            {t('common.noResults')}
          </Text>
        )}
      </ScrollView>
    </>
  );
}

export function ChoiceMenu<Value extends string | null>({
  label,
  valueLabel,
  icon,
  options,
  value,
  onChange,
  selected,
  searchable,
  compact,
  fit,
}: {
  label: string;
  valueLabel?: string;
  icon?: IconName;
  options: readonly ChoiceOption<Value>[];
  value?: Value;
  onChange: (value: Value) => void;
  selected?: boolean;
  searchable?: boolean;
  compact?: boolean;
  fit?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ToolbarButton
        label={label}
        value={valueLabel ?? options.find((option) => option.value === value)?.label ?? label}
        icon={icon}
        selected={selected}
        fit={fit}
        expanded={open}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
      />
      {open && (
        <ToolbarSheet title={label} compact={compact} onClose={() => setOpen(false)}>
          <ChoiceList
            options={options}
            value={value}
            searchable={searchable}
            compact={compact}
            onChange={(next) => {
              setOpen(false);
              onChange(next);
            }}
          />
        </ToolbarSheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexGrow: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolbarContent: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  control: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 5,
  },
  controlWithText: { flexGrow: 1, flexShrink: 0, paddingHorizontal: 8 },
  fitControl: { flex: 1, minWidth: 0 },
  iconControl: { width: 44 },
  controlLabel: { fontSize: 13, fontWeight: '700' },
  fitLabel: { flexShrink: 1 },
  badge: {
    position: 'absolute',
    top: 0,
    end: 1,
    minWidth: 15,
    minHeight: 15,
    paddingHorizontal: 3,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeLabel: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: '#00000066',
  },
  compactOverlay: { justifyContent: 'flex-start', paddingHorizontal: 12, backgroundColor: '#00000040' },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '85%',
    paddingBottom: 6,
    borderWidth: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  compactSheet: { borderRadius: 18, flexShrink: 1, maxWidth: 440 },
  compactOptions: { flexGrow: 0, flexShrink: 1 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 6 },
  sheetTitle: { flex: 1, fontSize: 18, fontWeight: '800', paddingVertical: 8 },
  close: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  search: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    marginHorizontal: 16,
    marginVertical: 6,
  },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: { flex: 1 },
  optionLabel: { fontSize: 15, fontWeight: '600' },
  optionDetail: { fontSize: 13, marginTop: 3 },
  empty: { padding: 16 },
});
