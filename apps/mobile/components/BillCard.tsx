import { View, Text, StyleSheet, } from 'react-native';
import { Pressable } from './ControlTour';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import type { Bill } from '../lib/civicMetricsTypes';
import { getBillStatusLabel } from '../lib/civicMetricsTypes';
import CivicVerificationDate from './CivicVerificationDate';

interface BillCardProps {
  bill: Bill;
  onPress?: () => void;
  onSupport?: () => void;
  onOppose?: () => void;
}

export default function BillCard({ bill, onPress, onSupport, onOppose }: BillCardProps) {
  const { t } = useTranslation();
  const unavailable = t('common.dataUnavailable');
  const opinionKnown = [bill.publicOpinion.support, bill.publicOpinion.oppose, bill.publicOpinion.neutral]
    .every((value) => value !== null);
  const totalOpinion = opinionKnown
    ? bill.publicOpinion.support! + bill.publicOpinion.oppose! + bill.publicOpinion.neutral!
    : null;
  const supportPct = totalOpinion === null
    ? null
    : totalOpinion > 0
      ? Math.round((bill.publicOpinion.support! / totalOpinion) * 100)
      : 0;

  const statusColor = bill.status === 'enacted' ? '#10B981' : bill.status === 'lapsed' || bill.status === 'withdrawn' ? '#EF4444' : '#3B82F6';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.typeBadge, { backgroundColor: bill.type === 'money' || bill.type === 'finance' ? '#F59E0B20' : '#3B82F620' }]}>
          <Text style={[styles.typeText, { color: bill.type === 'money' || bill.type === 'finance' ? '#F59E0B' : '#3B82F6' }]}>{bill.type.replace('_', ' ').toUpperCase()}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{getBillStatusLabel(bill.status)}</Text>
        </View>
      </View>

      <Text style={styles.title} numberOfLines={2}>{bill.title}</Text>
      <Text style={styles.meta}>
        {t('civicMetrics.introducedBy')} {bill.introducedBy}
        {bill.introducedByParty ? ` (${bill.introducedByParty})` : ''} · {bill.houseIntroduced.replace('_', ' ')}
      </Text>

      <Text style={styles.summary} numberOfLines={3}>{bill.summary}</Text>
      <CivicVerificationDate date={bill.sourceVerifiedOn} />
      {onPress && (
        <Pressable accessibilityRole="link" onPress={onPress} style={styles.sourceLink}>
          <Ionicons name="document-text-outline" size={14} color="#1D4ED8" />
          <Text style={styles.sourceText}>{t('civicMetrics.officialBillText', { defaultValue: 'Official text' })}</Text>
        </Pressable>
      )}

      {/* Timeline */}
      {bill.timeline.length > 0 && (
        <View style={styles.timelineRow}>
          <Ionicons name="time" size={12} color="#6B7280" />
          <Text style={styles.timelineText}>{bill.timeline[bill.timeline.length - 1].action} ({bill.timeline[bill.timeline.length - 1].date})</Text>
        </View>
      )}

      {/* Public Opinion */}
      <View style={styles.opinionSection}>
        <Text style={styles.opinionLabel}>
          {t('civicMetrics.publicOpinion')} ({totalOpinion === null
            ? unavailable
            : `${totalOpinion.toLocaleString()} ${t('common.votes')}`})
        </Text>
        {supportPct !== null && (
          <View style={styles.opinionBar}>
            <View style={[styles.opinionFill, { width: `${supportPct}%`, backgroundColor: '#10B981' }]} />
          </View>
        )}
        <View style={styles.opinionActions}>
          {opinionKnown ? (
            <>
              <Pressable style={styles.opinionButton} onPress={onSupport}>
                <Ionicons name="thumbs-up" size={14} color="#10B981" />
                <Text style={[styles.opinionCount, { color: '#10B981' }]}>{bill.publicOpinion.support}</Text>
              </Pressable>
              <Text style={styles.opinionPct}>{supportPct}% {t('civicMetrics.support')}</Text>
              <Pressable style={styles.opinionButton} onPress={onOppose}>
                <Ionicons name="thumbs-down" size={14} color="#EF4444" />
                <Text style={[styles.opinionCount, { color: '#EF4444' }]}>{bill.publicOpinion.oppose}</Text>
              </Pressable>
            </>
          ) : <Text style={styles.opinionPct}>{unavailable}</Text>}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, marginHorizontal: 16, marginVertical: 6, padding: 14, borderWidth: 1, borderColor: '#E8DED1' },
  header: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  typeText: { fontSize: 9, fontWeight: '800' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontSize: 10, fontWeight: '700' },
  title: { fontSize: 15, fontWeight: '700', color: '#241814', lineHeight: 20, marginBottom: 4 },
  meta: { fontSize: 11, color: '#988275', marginBottom: 8 },
  summary: { fontSize: 13, color: '#6D5549', lineHeight: 18, marginBottom: 10 },
  sourceLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  sourceText: { color: '#1D4ED8', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10, backgroundColor: '#F5EFE4', padding: 8, borderRadius: 8 },
  timelineText: { fontSize: 11, color: '#6D5549', flex: 1 },
  opinionSection: { borderTopWidth: 1, borderTopColor: '#E8DED1', paddingTop: 10 },
  opinionLabel: { fontSize: 11, color: '#988275', fontWeight: '600', marginBottom: 4 },
  opinionBar: { height: 6, backgroundColor: '#EF444430', borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
  opinionFill: { height: '100%', borderRadius: 3 },
  opinionActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  opinionButton: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
  opinionCount: { fontSize: 12, fontWeight: '700' },
  opinionPct: { fontSize: 11, color: '#988275', fontWeight: '600' },
});
