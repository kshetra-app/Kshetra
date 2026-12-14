import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Switch, Pressable } from './ControlTour';
import { useTranslation } from 'react-i18next';
import { readPeopleDiscoverability, savePeopleDiscoverability } from '../lib/peopleDirectory';
import { useTheme } from '../lib/theme';
import { useAuthStore } from '../stores/auth';

export function PeopleDiscoverability({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState<boolean>();
  const [reading, setReading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setReading(true);
    void readPeopleDiscoverability(userId)
      .then((value) => { if (active) setEnabled(value); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setReading(false); });
    return () => { active = false; };
  }, [retry, userId]);

  const save = async (value: boolean) => {
    if (pending.current || useAuthStore.getState().user?.id !== userId) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const saved = await savePeopleDiscoverability(userId, value);
      setEnabled(saved);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={[styles.label, { color: colors.text }]}>{t('peopleSearch.allow')}</Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{t('peopleSearch.privacy')}</Text>
        </View>
        {reading || saving ? (
          <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.primary} />
        ) : enabled !== undefined ? (
          <Switch
            accessibilityLabel={t('peopleSearch.allow')}
            value={enabled}
            trackColor={{ false: colors.textMuted, true: colors.primary }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={colors.textMuted}
            onValueChange={(value) => void save(value)}
          />
        ) : null}
      </View>
      {failed && (enabled === undefined ? (
        <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)} style={styles.retry}>
          <Text style={{ color: colors.primary }}>{t('common.retry')}</Text>
        </Pressable>
      ) : (
        <Text accessibilityRole="alert" style={[styles.retry, { color: colors.text }]}>{t('editProfile.saveFailed')}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, marginBottom: 24, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, minWidth: 0 },
  label: { fontSize: 15, fontWeight: '700' },
  detail: { fontSize: 13, marginTop: 5 },
  retry: { marginTop: 10, paddingVertical: 8 },
});
