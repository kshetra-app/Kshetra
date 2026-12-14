import { View, Text, StyleSheet, Linking } from 'react-native';
import { Pressable } from './ControlTour';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import type { StateBudgetSummary } from '../lib/civicMetricsTypes';
import { validWebLink } from '../lib/feedAttachments';
import { BUDGET_CATEGORY_CONFIG, getUtilizationColor } from '../lib/civicMetricsTypes';
import CivicVerificationDate from './CivicVerificationDate';

interface BudgetCardProps {
  summary: StateBudgetSummary;
  onPress?: () => void;
}

const budgetAmount = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function formatCrores(crores: number): string {
  return `₹${budgetAmount.format(crores)} Cr`;
}

export default function BudgetCard({ summary, onPress }: BudgetCardProps) {
  const { t } = useTranslation();
  const unavailable = t('common.dataUnavailable');
  const utilizationColor = summary.overallUtilization === null
    ? '#6B7280'
    : getUtilizationColor(summary.overallUtilization);
  const formatOptionalCrores = (value: number | null) => value === null ? unavailable : formatCrores(value);

  return (
    <Pressable style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>{t('civicMetrics.stateBudget')} {summary.fiscalYear}</Text>
          <Text style={styles.subtitle}>
            {summary.stateCode} · {summary.budgetBasis === 'gross_expenditure_estimate'
              ? t('civicMetrics.grossEstimate', { defaultValue: 'Gross expenditure estimate' })
              : t('civicMetrics.totalBudget')} · {formatCrores(summary.totalBudgetCrores)}
          </Text>
        </View>
        {summary.overallUtilization !== null && <View style={[styles.utilizationBadge, { backgroundColor: utilizationColor + '20' }]}>
          <Text style={[styles.utilizationText, { color: utilizationColor }]}>
            {summary.overallUtilization === null ? unavailable : `${summary.overallUtilization}%`}
          </Text>
          <Text style={styles.utilizationLabel}>{t('civicMetrics.utilized')}</Text>
        </View>}
      </View>

      {/* Category breakdown */}
      {summary.categoryBreakdown.slice(0, 5).map((cat) => {
        const config = BUDGET_CATEGORY_CONFIG[cat.category as keyof typeof BUDGET_CATEGORY_CONFIG];
        const categoryColor = cat.utilization === null ? '#6B7280' : getUtilizationColor(cat.utilization);
        return (
          <View key={cat.category} style={styles.categoryRow}>
            <View style={styles.categoryInfo}>
              <Ionicons name={(config?.icon || 'ellipsis-horizontal') as any} size={14} color={config?.color || '#6B7280'} />
              <Text style={styles.categoryName}>{config?.label || cat.category}</Text>
            </View>
            <View style={styles.categoryBar}>
              {cat.utilization !== null && (
                <View style={[styles.categoryBarFill, {
                  width: `${Math.max(0, Math.min(100, cat.utilization))}%`,
                  backgroundColor: categoryColor,
                }]} />
              )}
            </View>
            <Text style={styles.categoryAmount}>{formatOptionalCrores(cat.allocated)}</Text>
          </View>
        );
      })}

      {/* Fiscal indicators */}
      <View style={styles.fiscalRow}>
        {summary.fiscalDeficitCrores !== null && <View style={styles.fiscal}>
          <Text style={styles.fiscalLabel}>{t('civicMetrics.fiscalDeficit')}</Text>
          <Text style={[styles.fiscalValue, { color: summary.fiscalDeficitCrores === null ? '#6B7280' : '#EF4444' }]}>
            {formatOptionalCrores(summary.fiscalDeficitCrores)}
          </Text>
        </View>}
        {summary.revenueDeficitCrores !== null && <View style={styles.fiscal}>
          <Text style={styles.fiscalLabel}>{t('civicMetrics.revenueDeficit')}</Text>
          <Text style={[styles.fiscalValue, { color: summary.revenueDeficitCrores === null ? '#6B7280' : '#F59E0B' }]}>
            {formatOptionalCrores(summary.revenueDeficitCrores)}
          </Text>
        </View>}
        {summary.debtToGDPRatio !== null && <View style={styles.fiscal}>
          <Text style={styles.fiscalLabel}>{t('civicMetrics.debtGDP')}</Text>
          <Text style={[styles.fiscalValue, {
            color: summary.debtToGDPRatio === null ? '#6B7280' : summary.debtToGDPRatio > 25 ? '#EF4444' : '#10B981',
          }]}>
            {summary.debtToGDPRatio === null ? unavailable : `${summary.debtToGDPRatio}%`}
          </Text>
        </View>}
      </View>
      <CivicVerificationDate date={summary.sourceVerifiedOn} />
      {summary.sourceUrl && validWebLink(summary.sourceUrl) && (
        <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(summary.sourceUrl!).catch(() => undefined); }}>
          <Text style={styles.source}>{t('civicMetrics.viewBudgetSource', { defaultValue: 'Official budget publication' })} ↗</Text>
        </Pressable>
      )}
      {summary.priorEstimates?.map((entry) => (
        <View key={entry.fiscalYear} style={styles.prior}>
          <Text style={styles.title}>{entry.fiscalYear}</Text>
          <Text style={styles.subtitle}>{t('civicMetrics.originalEstimate', { defaultValue: 'Original estimate' })} · {formatCrores(entry.original)}</Text>
          {entry.revised !== null && <Text style={styles.subtitle}>{t('civicMetrics.revisedEstimate', { defaultValue: 'Revised estimate' })} · {formatCrores(entry.revised)}</Text>}
          <CivicVerificationDate date={entry.sourceVerifiedOn} />
          {entry.sourceUrl && validWebLink(entry.sourceUrl) && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(entry.sourceUrl!).catch(() => undefined); }}>
            <Text style={styles.source}>{t('civicMetrics.viewBudgetSource', { defaultValue: 'Official budget publication' })} ↗</Text>
          </Pressable>}
        </View>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, marginHorizontal: 16, marginVertical: 8, padding: 16, borderWidth: 1, borderColor: '#E8DED1' },
  source: { color: '#1D4ED8', paddingVertical: 10, fontWeight: '600' },
  prior: { borderTopWidth: 1, borderColor: '#E8DED1', paddingTop: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  title: { fontSize: 16, fontWeight: '800', color: '#241814' },
  subtitle: { fontSize: 12, color: '#988275', marginTop: 2 },
  utilizationBadge: { alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  utilizationText: { fontSize: 18, fontWeight: '900' },
  utilizationLabel: { fontSize: 9, color: '#988275' },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  categoryInfo: { flexDirection: 'row', alignItems: 'center', gap: 4, width: 110 },
  categoryName: { fontSize: 11, color: '#6D5549', fontWeight: '600' },
  categoryBar: { flex: 1, height: 6, backgroundColor: '#E8DED1', borderRadius: 3, overflow: 'hidden' },
  categoryBarFill: { height: '100%', borderRadius: 3 },
  categoryAmount: { fontSize: 11, color: '#988275', fontWeight: '600', width: 50, textAlign: 'right' },
  fiscalRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E8DED1' },
  fiscal: { alignItems: 'center' },
  fiscalLabel: { fontSize: 10, color: '#988275', fontWeight: '600' },
  fiscalValue: { fontSize: 14, fontWeight: '800', marginTop: 2 },
});
