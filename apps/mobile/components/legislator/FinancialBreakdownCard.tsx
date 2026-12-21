import { useTranslation as useScreenTranslation } from 'react-i18next';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { moderateScale as ms } from '../../lib/responsive';
import { useTheme } from '../../lib/theme';
import en from '../../i18n/locales/en';

interface FinancialRecord {
  electionYear: number;
  selfMovableAssets?: number | null;
  selfImmovableAssets?: number | null;
  spouseMovableAssets?: number | null;
  spouseImmovableAssets?: number | null;
  dependentsAssets?: number | null;
  totalAssets?: number | null;
  totalLiabilities?: number | null;
  netWorth?: number | null;
  selfIncome?: number | null;
  spouseIncome?: number | null;
  wealthGrowth?: { percentGrowth: number | null; annualizedGrowth: number | null };
}

interface Props {
  records: FinancialRecord[];
  compact?: boolean;
}

export function formatINR(val: number | undefined | null, notDisclosed = en.financialDisclosure.notDisclosed): string {
  if (val === undefined || val === null || isNaN(val) || typeof val !== 'number') return notDisclosed;
  if (Math.abs(val) >= 1_00_00_000) return `₹${(val / 1_00_00_000).toFixed(2).replace(/(\.\d)0$/, '$1')} Cr`;
  if (Math.abs(val) >= 1_00_000) return `₹${(val / 1_00_000).toFixed(1)} L`;
  if (val >= 1000) return `₹${(val / 1000).toFixed(0)}K`;
  return `₹${val.toLocaleString('en-IN')}`;
}

export interface BreakdownComponentItem {
  key: string;
  label: string;
  value: number | null | undefined;
  formattedValue: string;
  isDisclosed: boolean;
}

export interface BreakdownState {
  hasCompleteBreakdown: boolean;
  hasAnyDisclosedComponent: boolean;
  allComponentsUndisclosed: boolean;
  totalAssetsDisclosed: boolean;
  isZeroTotal: boolean;
  statusNotice: string;
  percentages: {
    selfMovPct: number;
    selfImmPct: number;
    spousePct: number;
    depPct: number;
  } | null;
  components: BreakdownComponentItem[];
}

export function resolveBreakdownState(
  record: FinancialRecord,
  notice: (key: keyof typeof en.financialDisclosure) => string = (key) => en.financialDisclosure[key],
): BreakdownState {
  const totalAssets = record.totalAssets;
  const totalAssetsDisclosed = totalAssets != null;
  const isZeroTotal = totalAssets === 0;

  const hasCompleteBreakdown =
    record.selfMovableAssets != null &&
    record.selfImmovableAssets != null &&
    record.spouseMovableAssets != null &&
    record.spouseImmovableAssets != null &&
    record.dependentsAssets != null &&
    totalAssets != null &&
    totalAssets > 0;

  const hasAnyDisclosedComponent =
    record.selfMovableAssets != null ||
    record.selfImmovableAssets != null ||
    record.spouseMovableAssets != null ||
    record.spouseImmovableAssets != null ||
    record.dependentsAssets != null;

  const allComponentsUndisclosed = !hasAnyDisclosedComponent;

  let statusNotice = '';
  if (hasCompleteBreakdown) {
    statusNotice = notice('completeItemization');
  } else if (isZeroTotal) {
    statusNotice = notice('zeroAssets');
  } else if (hasAnyDisclosedComponent) {
    statusNotice = totalAssetsDisclosed
      ? notice('partialItemization')
      : notice('missingTotal');
  } else {
    if (!totalAssetsDisclosed) {
      statusNotice = notice('noAssetsDisclosure');
    } else {
      statusNotice = notice('noItemization');
    }
  }

  let percentages: BreakdownState['percentages'] = null;
  if (hasCompleteBreakdown && totalAssets && totalAssets > 0) {
    const total = totalAssets;
    const selfMov = record.selfMovableAssets!;
    const selfImm = record.selfImmovableAssets!;
    const spouseMov = record.spouseMovableAssets!;
    const spouseImm = record.spouseImmovableAssets!;
    const dep = record.dependentsAssets!;

    percentages = {
      selfMovPct: Math.round((selfMov / total) * 100),
      selfImmPct: Math.round((selfImm / total) * 100),
      spousePct: Math.round(((spouseMov + spouseImm) / total) * 100),
      depPct: dep > 0 ? Math.round((dep / total) * 100) : 0,
    };
  }

  const components: BreakdownComponentItem[] = [
    {
      key: 'selfMovable',
      label: 'Self Movable',
      value: record.selfMovableAssets,
      formattedValue: formatINR(record.selfMovableAssets),
      isDisclosed: record.selfMovableAssets != null,
    },
    {
      key: 'selfImmovable',
      label: 'Self Immovable',
      value: record.selfImmovableAssets,
      formattedValue: formatINR(record.selfImmovableAssets),
      isDisclosed: record.selfImmovableAssets != null,
    },
    {
      key: 'spouseMovable',
      label: 'Spouse Movable',
      value: record.spouseMovableAssets,
      formattedValue: formatINR(record.spouseMovableAssets),
      isDisclosed: record.spouseMovableAssets != null,
    },
    {
      key: 'spouseImmovable',
      label: 'Spouse Immovable',
      value: record.spouseImmovableAssets,
      formattedValue: formatINR(record.spouseImmovableAssets),
      isDisclosed: record.spouseImmovableAssets != null,
    },
  ];

  if (record.dependentsAssets !== undefined) {
    components.push({
      key: 'dependents',
      label: 'Dependents',
      value: record.dependentsAssets,
      formattedValue: formatINR(record.dependentsAssets),
      isDisclosed: record.dependentsAssets != null,
    });
  }

  return {
    hasCompleteBreakdown,
    hasAnyDisclosedComponent,
    allComponentsUndisclosed,
    totalAssetsDisclosed,
    isZeroTotal,
    statusNotice,
    percentages,
    components,
  };
}

export default function FinancialBreakdownCard({ records, compact }: Props) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const missingAmount = translateScreenLabel('financialDisclosure.notDisclosed');
  const { colors } = useTheme();

  if (records.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}>
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.noFinancialDataAvailable")}</Text>
      </View>
    );
  }

  const latest = records[records.length - 1];
  const previous = records.length >= 2 ? records[records.length - 2] : null;
  const totalAssets = latest.totalAssets;
  const isCrorepati = totalAssets != null ? totalAssets >= 1_00_00_000 : false;

  // Compute growth: only if both observations exist and previous is positive
  let growthPercent: number | null = null;
  if (previous && previous.totalAssets != null && totalAssets != null && previous.totalAssets > 0) {
    growthPercent = Math.round(((totalAssets - previous.totalAssets) / previous.totalAssets) * 100);
  }

  const breakdownState = resolveBreakdownState(latest, (key) => translateScreenLabel('financialDisclosure.' + key));

  if (compact) {
    return (
      <View style={[styles.compactContainer, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}>
        <View style={styles.compactRow}>
          <View style={styles.compactItem}>
            <Text style={[styles.compactValue, { color: colors.text }]}>{formatINR(latest.totalAssets, missingAmount)}</Text>
            <Text style={[styles.compactLabel, { color: colors.textMuted }]}>{translateScreenLabel("mla.assets")}</Text>
          </View>
          <View style={[styles.compactDivider, { backgroundColor: colors.border }]} />
          <View style={styles.compactItem}>
            <Text style={[styles.compactValue, { color: colors.text }]}>{formatINR(latest.totalLiabilities, missingAmount)}</Text>
            <Text style={[styles.compactLabel, { color: colors.textMuted }]}>{translateScreenLabel("parliament.liabilities")}</Text>
          </View>
          <View style={[styles.compactDivider, { backgroundColor: colors.border }]} />
          <View style={styles.compactItem}>
            <Text style={[styles.compactValue, { color: growthPercent && growthPercent > 500 ? colors.danger : colors.success }]}>
              {growthPercent !== null ? `${growthPercent > 0 ? '+' : ''}${growthPercent}%` : '—'}
            </Text>
            <Text style={[styles.compactLabel, { color: colors.textMuted }]}>{translateScreenLabel("affidavit.growth")}</Text>
          </View>
        </View>
        {isCrorepati && (
          <View style={styles.crorepatiTag}>
            <Ionicons name="diamond" size={10} color="#D97706" />
            <Text style={styles.crorepatiText}>{translateScreenLabel("exploreExtended.crorepati")}</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="wallet" size={18} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.financialDisclosure")}</Text>
        </View>
        <Text style={[styles.yearBadge, { backgroundColor: colors.surfaceElevated, color: colors.textSecondary }]}>{latest.electionYear}</Text>
      </View>

      {/* Total Net Worth */}
      <View style={[styles.netWorthRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}>
        <View>
          <Text style={[styles.netWorthLabel, { color: colors.textMuted }]}>{translateScreenLabel("legislator.netWorth")}</Text>
          <Text style={[styles.netWorthValue, { color: colors.text }]}>{formatINR(latest.netWorth, missingAmount)}</Text>
        </View>
        {isCrorepati && (
          <View style={styles.crorepatiChip}>
            <Ionicons name="diamond" size={12} color="#D97706" />
            <Text style={styles.crorepatiChipText}>{translateScreenLabel("exploreExtended.crorepati")}</Text>
          </View>
        )}
      </View>

      {/* Asset Breakdown Section */}
      <View style={styles.breakdownSection}>
        <Text style={[styles.breakdownTitle, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.assetBreakdown")}</Text>
        {breakdownState.hasCompleteBreakdown && breakdownState.percentages ? (
          <>
            <View style={[styles.stackBar, { backgroundColor: colors.surfaceElevated }]}>
              <View style={[styles.stackSegment, { flex: Math.max(1, breakdownState.percentages.selfMovPct), backgroundColor: colors.teal }]} />
              <View style={[styles.stackSegment, { flex: Math.max(1, breakdownState.percentages.selfImmPct), backgroundColor: colors.success }]} />
              <View style={[styles.stackSegment, { flex: Math.max(1, breakdownState.percentages.spousePct), backgroundColor: colors.gold }]} />
              {breakdownState.percentages.depPct > 0 && <View style={[styles.stackSegment, { flex: breakdownState.percentages.depPct, backgroundColor: colors.primary }]} />}
            </View>
            <View style={styles.legendRow}>
              <LegendItem color={colors.teal} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.selfMovable")} value={formatINR(latest.selfMovableAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
              <LegendItem color={colors.success} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.selfImmovable")} value={formatINR(latest.selfImmovableAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
            </View>
            <View style={styles.legendRow}>
              <LegendItem color={colors.gold} label={translateScreenLabel("wealthTimeline.spouse")} value={formatINR(latest.spouseMovableAssets! + latest.spouseImmovableAssets!)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
              {latest.dependentsAssets != null && latest.dependentsAssets > 0 && (
                <LegendItem color={colors.primary} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.dependents")} value={formatINR(latest.dependentsAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
              )}
            </View>
          </>
        ) : breakdownState.hasAnyDisclosedComponent ? (
          <>
            <View style={[styles.netWorthRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1, marginBottom: 8 }]}>
              <Text style={[styles.netWorthLabel, { color: colors.textMuted }]}>
                {breakdownState.statusNotice}
              </Text>
            </View>
            <View style={styles.legendRow}>
              <LegendItem color={colors.teal} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.selfMovable")} value={formatINR(latest.selfMovableAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
              <LegendItem color={colors.success} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.selfImmovable")} value={formatINR(latest.selfImmovableAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
            </View>
            <View style={styles.legendRow}>
              <LegendItem color={colors.gold} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.spouseMovable")} value={formatINR(latest.spouseMovableAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
              <LegendItem color={colors.gold} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.spouseImmovable")} value={formatINR(latest.spouseImmovableAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
            </View>
            {latest.dependentsAssets !== undefined && (
              <View style={styles.legendRow}>
                <LegendItem color={colors.primary} label={translateScreenLabel("screenLabels.FinancialBreakdownCard.dependents")} value={formatINR(latest.dependentsAssets, missingAmount)} textSecondary={colors.textSecondary} textPrimary={colors.text} />
              </View>
            )}
          </>
        ) : (
          <View style={[styles.netWorthRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1 }]}>
            <Text style={[styles.netWorthLabel, { color: colors.textMuted }]}>
              {breakdownState.statusNotice}
            </Text>
          </View>
        )}
      </View>

      {/* Income */}
      {((latest.selfIncome != null && latest.selfIncome > 0) || (latest.spouseIncome != null && latest.spouseIncome > 0)) && (
        <View style={[styles.incomeSection, { borderTopColor: colors.border }]}>
          <Text style={[styles.breakdownTitle, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.declaredIncomeItr")}</Text>
          <View style={styles.incomeRow}>
            <View style={[styles.incomeItem, { backgroundColor: colors.surfaceElevated }]}>
              <Text style={[styles.incomeValue, { color: colors.text }]}>{formatINR(latest.selfIncome, missingAmount)}</Text>
              <Text style={[styles.incomeLabel, { color: colors.textMuted }]}>{translateScreenLabel("wealthTimeline.self")}</Text>
            </View>
            <View style={[styles.incomeItem, { backgroundColor: colors.surfaceElevated }]}>
              <Text style={[styles.incomeValue, { color: colors.text }]}>{formatINR(latest.spouseIncome, missingAmount)}</Text>
              <Text style={[styles.incomeLabel, { color: colors.textMuted }]}>{translateScreenLabel("wealthTimeline.spouse")}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Growth across elections */}
      {records.length >= 2 && (
        <View style={[styles.growthSection, { borderTopColor: colors.border }]}>
          <Text style={[styles.breakdownTitle, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.wealthTimeline")}</Text>
          <View style={styles.timelineRow}>
            {records.map((r, idx) => {
              const disclosedAssets = records.map(x => x.totalAssets).filter((a): a is number => a != null);
              const maxAsset = disclosedAssets.length > 0 ? Math.max(...disclosedAssets) : 1;
              const isDisclosed = r.totalAssets != null;
              const barHeight = isDisclosed && maxAsset > 0 && r.totalAssets! > 0
                ? Math.max(2, (r.totalAssets! / maxAsset) * 60)
                : 2;
              return (
                <View key={r.electionYear} style={styles.timelineItem}>
                  <View style={[
                    styles.timelineBar,
                    {
                      height: barHeight,
                      backgroundColor: !isDisclosed ? colors.border : (r.totalAssets === 0 ? colors.textMuted : (idx === records.length - 1 ? colors.primary : colors.teal)),
                      borderStyle: !isDisclosed ? 'dashed' : 'solid',
                    }
                  ]} />
                  <Text style={[styles.timelineYear, { color: colors.textSecondary }]}>{r.electionYear}</Text>
                  <Text style={[styles.timelineVal, { color: colors.textMuted }]}>{formatINR(r.totalAssets, missingAmount)}</Text>
                </View>
              );
            })}
          </View>
          {growthPercent !== null && (
            <View style={[styles.growthChip, growthPercent > 500 && styles.growthChipDanger]}>
              <Ionicons name={growthPercent > 0 ? 'trending-up' : 'trending-down'} size={12} color={growthPercent > 500 ? colors.danger : colors.success} />
              <Text style={[styles.growthChipText, { color: growthPercent > 500 ? colors.danger : colors.success }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.value1Value2SinceValue3", { value1: growthPercent > 0 ? '+' : '', value2: growthPercent, value3: previous?.electionYear })}</Text>
            </View>
          )}
        </View>
      )}

      {/* Liabilities */}
      <View style={[styles.liabilityRow, { borderTopColor: colors.border }]}>
        <Ionicons name="card" size={14} color={colors.danger} />
        <Text style={[styles.liabilityLabel, { color: colors.textSecondary }]}>{translateScreenLabel("screenLabels.FinancialBreakdownCard.totalLiabilities")}</Text>
        <Text style={[styles.liabilityValue, { color: colors.danger }]}>{formatINR(latest.totalLiabilities, missingAmount)}</Text>
      </View>
    </View>
  );
}

function LegendItem({ color, label, value, textSecondary, textPrimary }: { color: string; label: string; value: string; textSecondary?: string; textPrimary?: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={[styles.legendLabel, textSecondary ? { color: textSecondary } : undefined]}>{label}</Text>
      <Text style={[styles.legendValue, textPrimary ? { color: textPrimary } : undefined]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 12,
  },
  emptyText: {
    fontSize: ms(13),
    textAlign: 'center',
    paddingVertical: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: ms(15),
    fontWeight: '700',
  },
  yearBadge: {
    fontSize: ms(11),
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  netWorthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    padding: 12,
    borderRadius: 12,
  },
  netWorthLabel: {
    fontSize: ms(11),
    fontWeight: '500',
  },
  netWorthValue: {
    fontSize: ms(24),
    fontWeight: '800',
  },
  crorepatiChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F59E0B15',
    borderColor: '#F59E0B40',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  crorepatiChipText: {
    fontSize: ms(10),
    fontWeight: '700',
    color: '#D97706',
  },
  breakdownSection: {
    marginBottom: 14,
  },
  breakdownTitle: {
    fontSize: ms(12),
    fontWeight: '600',
    marginBottom: 8,
  },
  stackBar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  stackSegment: {
    height: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: ms(10),
  },
  legendValue: {
    fontSize: ms(10),
    fontWeight: '600',
  },
  incomeSection: {
    marginBottom: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  incomeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  incomeItem: {
    flex: 1,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  incomeValue: {
    fontSize: ms(14),
    fontWeight: '700',
  },
  incomeLabel: {
    fontSize: ms(10),
    marginTop: 2,
  },
  growthSection: {
    marginBottom: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 90,
    marginBottom: 8,
  },
  timelineItem: {
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  timelineBar: {
    width: 20,
    borderRadius: 4,
  },
  timelineYear: {
    fontSize: ms(9),
    fontWeight: '600',
  },
  timelineVal: {
    fontSize: ms(8),
  },
  growthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#10B98115',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  growthChipDanger: {
    backgroundColor: '#EF444415',
  },
  growthChipText: {
    fontSize: ms(10),
    fontWeight: '600',
  },
  growthChipTextDanger: {},
  liabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  liabilityLabel: {
    fontSize: ms(12),
  },
  liabilityValue: {
    fontSize: ms(13),
    fontWeight: '700',
  },
  // Compact mode
  compactContainer: {
    borderRadius: 12,
    padding: 12,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  compactItem: {
    flex: 1,
    alignItems: 'center',
  },
  compactValue: {
    fontSize: ms(13),
    fontWeight: '700',
  },
  compactLabel: {
    fontSize: ms(9),
    marginTop: 2,
  },
  compactDivider: {
    width: 1,
    height: 20,
  },
  crorepatiTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'center',
    marginTop: 8,
  },
  crorepatiText: {
    fontSize: ms(9),
    fontWeight: '700',
  },
});
