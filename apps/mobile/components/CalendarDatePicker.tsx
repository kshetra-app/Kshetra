import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../lib/theme';

function currentCalendarDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function formatCalendarDate(date: Date, language: string, full = false): string {
  return new Intl.DateTimeFormat(language, {
    dateStyle: full ? 'full' : 'medium',
    timeZone: 'UTC',
    calendar: 'gregory',
  }).format(date);
}

export default function CalendarDatePicker({
  value,
  minimumDate,
  onSelect,
}: {
  value: Date | null;
  minimumDate?: Date;
  onSelect: (date: Date) => void;
}) {
  const { t, i18n } = useTranslation();
  const { colors, isDark } = useTheme();
  const language = i18n.resolvedLanguage || i18n.language || 'en';
  const today = currentCalendarDate();
  const initialDate = value ?? (minimumDate && minimumDate > today ? minimumDate : today);
  const [month, setMonth] = useState(
    () => new Date(Date.UTC(initialDate.getUTCFullYear(), initialDate.getUTCMonth(), 1)),
  );
  const year = month.getUTCFullYear();
  const monthNumber = month.getUTCMonth();
  const previousMonth = new Date(Date.UTC(year, monthNumber - 1, 1));
  const nextMonth = new Date(Date.UTC(year, monthNumber + 1, 1));
  const daysInMonth = new Date(Date.UTC(year, monthNumber + 1, 0)).getUTCDate();
  const leadingDays = month.getUTCDay();
  const weeks = Math.ceil((leadingDays + daysInMonth) / 7);
  const previousDisabled = Boolean(minimumDate && month <= minimumDate);
  const monthLabel = new Intl.DateTimeFormat(language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
    calendar: 'gregory',
  });
  const weekdayLabel = new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' });
  const numberLabel = new Intl.NumberFormat(language);

  return (
    <View style={[styles.calendar, { borderColor: colors.border }]}>
      <View style={styles.week}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={monthLabel.format(previousMonth)}
          accessibilityState={{ disabled: previousDisabled }}
          disabled={previousDisabled}
          onPress={() => setMonth(previousMonth)}
          style={styles.arrow}
        >
          <Ionicons name="chevron-back" size={22} color={previousDisabled ? colors.textMuted : colors.primary} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={[styles.month, { color: colors.text }]}>
          {monthLabel.format(month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={monthLabel.format(nextMonth)}
          onPress={() => setMonth(nextMonth)}
          style={styles.arrow}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.primary} />
        </Pressable>
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: 7 }, (_, weekday) => (
          <Text key={weekday} style={[styles.weekday, { color: colors.textSecondary }]}>
            {weekdayLabel.format(new Date(Date.UTC(2024, 0, 7 + weekday)))}
          </Text>
        ))}
      </View>
      {Array.from({ length: weeks }, (_, week) => (
        <View key={week} style={styles.week}>
          {Array.from({ length: 7 }, (_, weekday) => {
            const day = week * 7 + weekday - leadingDays + 1;
            if (day < 1 || day > daysInMonth) return <View key={weekday} style={styles.day} />;
            const date = new Date(Date.UTC(year, monthNumber, day));
            const selected = value?.getTime() === date.getTime();
            const isToday = today.getTime() === date.getTime();
            const disabled = Boolean(minimumDate && date < minimumDate);
            return (
              <Pressable
                key={weekday}
                accessibilityRole="button"
                accessibilityLabel={formatCalendarDate(date, language, true)}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => onSelect(date)}
                style={[
                  styles.day,
                  isToday && { borderWidth: 1, borderColor: colors.primary },
                  selected && { backgroundColor: colors.primary },
                ]}
              >
                <Text style={{ color: selected ? (isDark ? colors.background : '#FFFFFF') : disabled ? colors.textMuted : colors.text }}>
                  {numberLabel.format(day)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      {(!minimumDate || today >= minimumDate) && (
        <Pressable accessibilityRole="button" style={styles.today} onPress={() => onSelect(today)}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>{t('notifications.today')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { borderWidth: 1, borderRadius: 14, padding: 6 },
  week: { flexDirection: 'row', alignItems: 'center' },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  month: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, paddingVertical: 8 },
  day: { flex: 1, minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  today: { alignSelf: 'center', minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
});
