import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, } from 'react-native';
import { Pressable } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import type { AdCreative } from '../lib/campaignTypes';
import { AD_FORMAT_CONFIG, formatBudget } from '../lib/campaignTypes';

interface AdPerformanceCardProps {
  ad: AdCreative;
  onPress?: () => void;
  onPause?: () => void;
}

export default function AdPerformanceCard({ ad, onPress, onPause }: AdPerformanceCardProps) {
  const { t } = useTranslation();
  const formatConfig = AD_FORMAT_CONFIG[ad.format];
  const perf = ad.performance;
  const isActive = ad.status === 'active';

  return (
    <Pressable style={styles.card} onPress={onPress}>
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.formatBadge, { backgroundColor: '#4F8EF715' }]}>
          <Ionicons name={formatConfig.icon as any} size={12} color="#4F8EF7" />
          <Text style={styles.formatLabel}>{formatConfig.label}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: isActive ? '#10B98120' : ad.status === 'paused' ? '#F59E0B20' : '#6B728020' }]}>
          <Text style={[styles.statusText, { color: isActive ? '#10B981' : ad.status === 'paused' ? '#F59E0B' : '#6B7280' }]}>{ad.status.toUpperCase()}</Text>
        </View>
      </View>

      <Text style={styles.name}>{ad.name}</Text>
      <Text style={styles.headline} numberOfLines={1}>{ad.headline}</Text>

      {/* Performance KPIs */}
      {perf ? <View style={styles.kpiRow}>
        <View style={styles.kpi}>
          <Text style={styles.kpiValue}>{perf.impressions > 1000000 ? `${(perf.impressions / 1000000).toFixed(1)}M` : `${Math.round(perf.impressions / 1000)}K`}</Text>
          <Text style={styles.kpiLabel}>{t('campaignManager.impressions')}</Text>
        </View>
        <View style={styles.kpi}>
          <Text style={[styles.kpiValue, { color: '#10B981' }]}>{perf.ctr.toFixed(1)}%</Text>
          <Text style={styles.kpiLabel}>{t('campaignManager.ctr')}</Text>
        </View>
        <View style={styles.kpi}>
          <Text style={styles.kpiValue}>{formatBudget(perf.spend)}</Text>
          <Text style={styles.kpiLabel}>{t('campaignManager.spent')}</Text>
        </View>
        <View style={styles.kpi}>
          <Text style={[styles.kpiValue, { color: perf.roi > 200 ? '#10B981' : '#F59E0B' }]}>{perf.roi}%</Text>
          <Text style={styles.kpiLabel}>ROI</Text>
        </View>
      </View> : (
        <Text style={styles.noMetrics}>{t('campaignManager.noVerifiedAdMetrics', { defaultValue: 'Delivery metrics are unavailable until verified ad delivery is connected.' })}</Text>
      )}

      {/* Sentiment */}
      {perf ? <View style={styles.sentimentRow}>
        <Text style={styles.sentimentLabel}>{t('outreach.sentiment')}:</Text>
        <View style={styles.sentimentBar}>
          <View style={[styles.sentimentFill, { width: `${perf.sentimentPositive}%`, backgroundColor: '#10B981' }]} />
          <View style={[styles.sentimentFill, { width: `${perf.sentimentNeutral}%`, backgroundColor: '#6B7280' }]} />
          <View style={[styles.sentimentFill, { width: `${perf.sentimentNegative}%`, backgroundColor: '#EF4444' }]} />
        </View>
        <Text style={styles.sentimentPct}>{perf.sentimentPositive}% +</Text>
      </View> : null}

      {/* ECI Compliance */}
      <View style={styles.complianceRow}>
        <Ionicons name={ad.status === 'draft' || ad.status === 'pending_review' ? 'time-outline' : ad.isECICompliant ? 'checkmark-circle' : 'warning'} size={14} color={ad.status === 'draft' || ad.status === 'pending_review' ? '#B45309' : ad.isECICompliant ? '#10B981' : '#EF4444'} />
        <Text style={[styles.complianceText, { color: ad.status === 'draft' || ad.status === 'pending_review' ? '#B45309' : ad.isECICompliant ? '#10B981' : '#EF4444' }]}>
          {ad.status === 'draft' || ad.status === 'pending_review'
            ? t('campaignManager.adComplianceNotReviewed', { defaultValue: 'Compliance has not been reviewed' })
            : ad.isECICompliant ? t('campaignManager.eciCompliant') : t('campaignManager.complianceIssue')}
        </Text>
        {ad.disclosureText && <Text style={styles.disclosureText} numberOfLines={1}>{t('campaignManager.paidBy')}: {ad.paidForBy}</Text>}
      </View>

      {/* Actions */}
      {isActive && onPause && (
        <Pressable style={styles.pauseButton} onPress={onPause}>
          <Ionicons name="pause" size={14} color="#F59E0B" />
          <Text style={styles.pauseText}>{t('campaignManager.pauseAd')}</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, marginHorizontal: 16, marginVertical: 6, padding: 14, borderWidth: 1, borderColor: '#E8DED1' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  formatBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  formatLabel: { fontSize: 11, fontWeight: '700', color: '#4F8EF7' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontSize: 10, fontWeight: '800' },
  name: { fontSize: 15, fontWeight: '700', color: '#241814', marginBottom: 2 },
  headline: { fontSize: 12, color: '#6D5549', marginBottom: 12 },
  noMetrics: { fontSize: 12, color: '#6D5549', paddingVertical: 12 },
  kpiRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12, paddingVertical: 8, backgroundColor: '#F5EFE4', borderRadius: 10, paddingHorizontal: 12 },
  kpi: { alignItems: 'center' },
  kpiValue: { fontSize: 15, fontWeight: '800', color: '#241814' },
  kpiLabel: { fontSize: 9, color: '#988275', marginTop: 2, fontWeight: '600' },
  sentimentRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  sentimentLabel: { fontSize: 11, color: '#988275', fontWeight: '600' },
  sentimentBar: { flex: 1, height: 6, flexDirection: 'row', borderRadius: 3, overflow: 'hidden' },
  sentimentFill: { height: '100%' },
  sentimentPct: { fontSize: 11, color: '#10B981', fontWeight: '700', minWidth: 36, textAlign: 'right' },
  complianceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#E8DED1' },
  complianceText: { fontSize: 11, fontWeight: '700' },
  disclosureText: { fontSize: 10, color: '#988275', flex: 1, textAlign: 'right' },
  pauseButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, paddingVertical: 8, backgroundColor: '#F59E0B10', borderRadius: 8, borderWidth: 1, borderColor: '#F59E0B30' },
  pauseText: { fontSize: 12, fontWeight: '700', color: '#F59E0B' },
});
