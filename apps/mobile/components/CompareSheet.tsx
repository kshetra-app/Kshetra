import { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Pressable, TextInput, Modal } from './ControlTour';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getPartyColor } from '../lib/constants';
import type { UnifiedConstituency } from '../lib/stateDataAdapter';
import { apiClient } from '../lib/api';
import type { ConstituencyDetailDTO } from '../lib/api/endpoints/constituencies';
import { fetchHistoricalPodiumForConstituency, getLocalizedCandidateName, type HistoricalPodiumContest } from '../lib/historicalPodiumStore';
import { getLocalizedConstituencyName } from '../lib/stateTranslations';

interface CompareSheetProps {
  visible: boolean;
  stateCode: string;
  constituencies: UnifiedConstituency[];
  initialAcNo?: number;
  initialOtherAcNo?: number;
  onClose: () => void;
}

function useCompareRecords(stateCode: string, acNo: number | null) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    detail?: ConstituencyDetailDTO;
    contests: HistoricalPodiumContest[];
    error: boolean;
  }>();
  const key = [stateCode, acNo, revision].join(':');

  useEffect(() => {
    if (acNo === null) return;
    let active = true;
    void Promise.all([
      apiClient.constituencies.getConstituency(stateCode, acNo),
      fetchHistoricalPodiumForConstituency(stateCode, acNo),
    ]).then(([detail, contests]) => {
      if (active) setResult({ key, detail, contests, error: false });
    }).catch(() => {
      if (active) setResult({ key, contests: [], error: true });
    });
    return () => { active = false; };
  }, [acNo, key, stateCode]);

  return {
    result: result?.key === key ? result : undefined,
    retry: () => setRevision((n) => n + 1),
  };
}

function ConstituencyPicker({
  constituencies,
  nameFor,
  onSelect,
}: {
  constituencies: UnifiedConstituency[];
  nameFor: (c: UnifiedConstituency) => string;
  onSelect: (c: UnifiedConstituency) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');

  const results = useMemo(() => {
    if (!q.trim()) return constituencies;
    const query = q.trim().toLocaleLowerCase();
    return constituencies
      .filter(
        (c) =>
          c.name.toLocaleLowerCase().includes(query) ||
          nameFor(c).toLocaleLowerCase().includes(query) ||
          c.district.toLowerCase().includes(query) ||
          String(c.acNo).includes(query),
      );
  }, [q, constituencies, nameFor]);

  return (
    <View style={styles.picker}>
      <View style={styles.pickerSearch}>
        <Ionicons name="search" size={16} color="#6B7280" />
        <TextInput
          style={styles.pickerInput}
          placeholder={t('screenLabels.CompareSheet.search')}
          placeholderTextColor="#4B5563"
          value={q}
          onChangeText={setQ}
          autoCorrect={false}
        />
      </View>
      <FlatList
        data={results}
        ListEmptyComponent={<Text style={styles.emptyText}>{t('mapSearch.noResults')}</Text>}
        keyExtractor={(c) => String(c.acNo)}
        keyboardShouldPersistTaps="handled"
        style={styles.pickerList}
        renderItem={({ item }) => (
          <Pressable
            style={styles.pickerItem}
            accessibilityRole="button"
            accessibilityLabel={nameFor(item)}
            onPress={() => onSelect(item)}
          >
            <View style={[styles.pickerDot, { backgroundColor: getPartyColor(item.currentParty) }]} />
            <Text style={styles.pickerName}>{nameFor(item)}</Text>
            <Text style={styles.pickerAc}>#{item.acNo}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

export default function CompareSheet({
  visible, stateCode, constituencies, initialAcNo, initialOtherAcNo, onClose,
}: CompareSheetProps) {
  const { t, i18n } = useTranslation();
  const [leftAcNo, setLeftAcNo] = useState(initialAcNo ?? null);
  const [rightAcNo, setRightAcNo] = useState(initialOtherAcNo ?? null);
  const [pickingSide, setPickingSide] = useState<'left' | 'right' | null>(null);
  const left = constituencies.find((c) => c.acNo === leftAcNo);
  const right = constituencies.find((c) => c.acNo === rightAcNo);
  const leftData = useCompareRecords(stateCode, leftAcNo);
  const rightData = useCompareRecords(stateCode, rightAcNo);
  const nameFor = (seat: UnifiedConstituency) =>
    getLocalizedConstituencyName(seat.acNo, stateCode, seat.name, i18n.language, seat.localName, seat.localizedNames);
  const number = new Intl.NumberFormat(i18n.language);
  const format = (n: number | null | undefined, unit = '') => n == null ? '—' : number.format(n) + unit;
  const columns = [leftData, rightData].map(({ result }) => {
    const name = result?.detail?.name.trim().toLocaleLowerCase('en-IN');
    const contests = (result?.contests ?? [])
      .filter((contest) => contest.winner && (!contest.constituencyName || contest.constituencyName.trim().toLocaleLowerCase('en-IN') === name))
      .sort((a, b) => b.year - a.year || Number(b.electionType === 'BYPOLL') - Number(a.electionType === 'BYPOLL'));
    return { detail: result?.detail, contests, latest: contests[0] };
  });
  const history = [...new Set(columns.flatMap(({ contests }) => contests.map(({ year }) => year)))].sort((a, b) => b - a);
  const renderRow = (label: string, values: Array<string | undefined>) => {
    if (values.every((value) => !value || value === '—')) return null;
    return (
      <View key={label} style={styles.statRow}>
        <Text style={styles.statValue}>{values[0] || '—'}</Text>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{values[1] || '—'}</Text>
      </View>
    );
  };
  const section = (label: string) => (
    <View style={styles.sectionDivider}><Text style={styles.sectionLabel}>{label}</Text></View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={pickingSide ? () => setPickingSide(null) : onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t('compare.title')}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={8}>
            <Ionicons name="close" size={24} color="#4B5563" />
          </Pressable>
        </View>
        <View style={styles.selectorsRow}>
          <Pressable style={styles.selector} accessibilityRole="button" onPress={() => setPickingSide('left')}>
            <Text style={left ? styles.selectorName : styles.selectorPlaceholder}>{left ? nameFor(left) : t('compare.selectA')}</Text>
          </Pressable>
          <Pressable style={styles.swapButton} accessibilityRole="button" accessibilityLabel={t('compare.swap')} onPress={() => {
            setLeftAcNo(rightAcNo);
            setRightAcNo(leftAcNo);
          }}>
            <Ionicons name="swap-horizontal" size={20} color="#2459A8" />
          </Pressable>
          <Pressable style={styles.selector} accessibilityRole="button" onPress={() => setPickingSide('right')}>
            <Text style={right ? styles.selectorName : styles.selectorPlaceholder}>{right ? nameFor(right) : t('compare.selectB')}</Text>
          </Pressable>
        </View>
        {pickingSide ? (
          <View style={styles.pickerOverlay}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{t(pickingSide === 'left' ? 'compare.selectA' : 'compare.selectB')}</Text>
              <Pressable onPress={() => setPickingSide(null)} accessibilityLabel={t('common.close')} hitSlop={8}>
                <Ionicons name="close" size={20} color="#4B5563" />
              </Pressable>
            </View>
            <ConstituencyPicker
              key={pickingSide}
              constituencies={constituencies.filter((seat) => seat.acNo !== (pickingSide === 'left' ? rightAcNo : leftAcNo))}
              nameFor={nameFor}
              onSelect={(seat) => {
                if (pickingSide === 'left') setLeftAcNo(seat.acNo);
                else setRightAcNo(seat.acNo);
                setPickingSide(null);
              }}
            />
          </View>
        ) : left && right ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {(!leftData.result || !rightData.result) && <ActivityIndicator accessibilityLabel={t('common.loading')} />}
            {(leftData.result?.error || rightData.result?.error) && (
              <Pressable accessibilityRole="button" onPress={() => {
                if (leftData.result?.error) leftData.retry();
                if (rightData.result?.error) rightData.retry();
              }}>
                <Text style={styles.emptyText}>{t('common.error')} · {t('common.retry')}</Text>
              </Pressable>
            )}
            {renderRow(t('constituency.currentMlaSection'), [left, right].map((seat, index) => {
              const detail = columns[index].detail;
              const name = detail?.currentMLA ?? seat.currentMLA;
              const party = detail?.currentParty ?? seat.currentParty;
              return name ? [getLocalizedCandidateName(name, i18n.language) || name, party].filter(Boolean).join(' · ') : undefined;
            }))}
            {columns.some(({ latest }) => latest) && (
              <>
                {section(t('compare.election'))}
                {renderRow(t('constituency.winner'), columns.map(({ latest }) =>
                  latest?.winner ? [latest.year, latest.electionType === 'BYPOLL' ? t('electionArchive.byElection') : undefined, getLocalizedCandidateName(latest.winner.name, i18n.language) || latest.winner.name, latest.winner.party].filter(Boolean).join(' · ') : undefined,
                ))}
                {renderRow(t('compare.winnerVotes'), columns.map(({ latest }) => format(latest?.winner?.votes)))}
                {renderRow(t('compare.margin'), columns.map(({ latest }) => format(latest?.marginWinnerToRunnerUp1)))}
              </>
            )}
            {columns.some(({ detail }) => detail?.electoralStatistics) && (
              <>
                {section(t('compare.totalVoters'))}
                {renderRow(t('mapExtended.registeredVoters'), columns.map(({ detail }) => {
                  const stats = detail?.electoralStatistics;
                  return stats ? [stats.year, format(stats.registeredElectors)].join(' · ') : undefined;
                }))}
                {renderRow(t('constituency.votesPolled'), columns.map(({ detail }) => format(detail?.electoralStatistics?.votesPolled)))}
                {renderRow(t('constituency.turnout'), columns.map(({ detail }) => format(detail?.electoralStatistics?.turnoutPercent, '%')))}
              </>
            )}
            {columns.some(({ detail }) => detail?.censusStatistics) && (
              <>
                {section(t('compare.demographics'))}
                {renderRow(t('compare.population'), columns.map(({ detail }) => {
                  const stats = detail?.censusStatistics;
                  return stats ? [stats.year, format(stats.population)].join(' · ') : undefined;
                }))}
                {renderRow(t('compare.literacy'), columns.map(({ detail }) => format(detail?.censusStatistics?.literacyPercent, '%')))}
              </>
            )}
            {history.length > 0 && (
              <>
                {section(t('compare.historical'))}
                {history.map((year) => renderRow(
                  t('screenLabels.CompareSheet.value1Winner', { value1: year }),
                  columns.map(({ contests }) => contests
                    .filter((contest) => contest.year === year)
                    .map((contest) => [contest.winner?.party, contest.electionType === 'BYPOLL' ? t('electionArchive.byElection') : undefined].filter(Boolean).join(' · '))
                    .join('\n')),
                ))}
              </>
            )}
          </ScrollView>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="git-compare" size={40} color="#4B5563" />
            <Text style={styles.emptyText}>{t('screenLabels.CompareSheet.selectTwoConstituenciesToCompareThemSideBy')}</Text>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5EFE4',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E8DED1',
  },
  headerTitle: {
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '800',
    color: '#241814',
  },
  selectorsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  selector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E8DED1',
  },
  selectorName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#241814',
  },
  selectorPlaceholder: {
    fontSize: 14,
    color: '#4B5563',
    fontWeight: '600',
  },
  swapButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#4F8EF720',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  sectionDivider: {
    borderTopWidth: 0.5,
    borderTopColor: '#E8DED1',
    marginTop: 16,
    paddingTop: 12,
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F8EF7',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#241814',
    flexShrink: 1,
    textAlign: 'center',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6F5141',
    textAlign: 'center',
    width: 72,
    flexShrink: 0,
  },
  compareAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8DED1',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 20,
  },
  // ─── Picker ───
  pickerOverlay: {
    flex: 1,
    backgroundColor: '#F5EFE4',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E8DED1',
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#241814',
  },
  picker: {
    flex: 1,
  },
  pickerSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8DED1',
    borderRadius: 10,
    marginHorizontal: 16,
    marginVertical: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  pickerInput: {
    flex: 1,
    fontSize: 14,
    color: '#241814',
    height: 40,
  },
  pickerList: {
    flex: 1,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E8DED1',
    gap: 10,
  },
  pickerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pickerName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#241814',
  },
  pickerAc: {
    fontSize: 12,
    color: '#6F5141',
  },
});
