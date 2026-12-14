import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Dimensions,
  Animated,
  PanResponder,
} from 'react-native';
import { Pressable } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getPartyColor } from '../lib/constants';
import { PARTY_CONFIG, STATES } from '@kshetra/shared';
import { getUnifiedConstituenciesForState, type UnifiedConstituency } from '../lib/stateDataAdapter';
import type { MapColorMode } from './MapColorToggle';
import { useTheme } from '../lib/theme';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/** Build party legend dynamically from state or national seed data, sorted by seat count / states ruled */
export function buildPartyLegend(
  stateCode: string,
  records?: UnifiedConstituency[],
  liveMode = false,
  electionRecords?: Array<{ winnerParty: string }>,
  nationalParties?: Record<string, string>,
): { party: string; label: string; seats: number }[] {
  if (liveMode) {
    const counts = new Map<string, number>();
    const parties = stateCode.toUpperCase() === 'IN'
      ? Object.values(nationalParties ?? {})
      : (electionRecords ?? []).map((record) => record.winnerParty.trim());
    for (const party of parties) {
      if (party) counts.set(party, (counts.get(party) ?? 0) + 1);
    }

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([party, seats]) => ({
        party,
        label: (PARTY_CONFIG as Record<string, { name: string }>)[party]?.name ?? party,
        seats,
      }));
  }

  if (stateCode.toUpperCase() === 'IN') {
    const counts = new Map<string, number>();
    for (const state of Object.values(STATES)) {
      const p = state.rulingParty;
      if (p) {
        counts.set(p, (counts.get(p) ?? 0) + 1);
      }
    }

    // Include other major parties across India from PARTY_CONFIG
    for (const p of Object.keys(PARTY_CONFIG)) {
      if (!counts.has(p) && p !== 'OTH' && p !== 'IND') {
        counts.set(p, 0);
      }
    }
    if (PARTY_CONFIG['IND']) counts.set('IND', 0);
    if (PARTY_CONFIG['OTH']) counts.set('OTH', 0);

    return Array.from(counts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        if (a[0] === 'OTH') return 1;
        if (b[0] === 'OTH') return -1;
        if (a[0] === 'IND') return 1;
        if (b[0] === 'IND') return -1;
        return a[0].localeCompare(b[0]);
      })
      .map(([party, statesRuled]) => ({
        party,
        label: (PARTY_CONFIG as Record<string, { name: string }>)[party]?.name ?? party,
        seats: statesRuled,
      }));
  }

  const constituencies = getUnifiedConstituenciesForState(stateCode);
  if (constituencies.length === 0) return [];

  const counts = new Map<string, number>();
  for (const c of constituencies) {
    const p = c.officeholderStatus === 'VACANT' ? 'VACANT' : c.currentParty || c.winnerParty;
    if (p) {
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
  }

  // Display all active parties without artificial truncation
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([party, seats]) => ({
      party,
      label: party === 'VACANT' ? 'Vacant seat' : (PARTY_CONFIG as Record<string, { name: string }>)[party]?.name ?? party,
      seats,
    }));
}

const MARGIN_LEGEND = [
  { color: '#8B5CF6', label: '> 100,000' },
  { color: '#3B82F6', label: '50,000 – 100,000' },
  { color: '#10B981', label: '20,000 – 50,000' },
  { color: '#F59E0B', label: '5,000 – 20,000' },
  { color: '#EF4444', label: '< 5,000' },
];

const RESERVATION_LEGEND = [
  { color: '#6366F1', label: 'additionalScreenLabels.legend.rangeGeneralGen' },
  { color: '#F59E0B', label: 'additionalScreenLabels.legend.rangeScheduledCasteSc' },
  { color: '#10B981', label: 'additionalScreenLabels.legend.rangeScheduledTribeSt' },
];

const TURNOUT_LEGEND = [
  { color: '#059669', label: '> 82%' },
  { color: '#10B981', label: '76% – 82%' },
  { color: '#FBBF24', label: '72% – 76%' },
  { color: '#F59E0B', label: '68% – 72%' },
  { color: '#EF4444', label: '< 68%' },
];

const LITERACY_LEGEND = [
  { color: '#059669', label: '> 80%' },
  { color: '#10B981', label: '70% – 80%' },
  { color: '#FBBF24', label: '60% – 70%' },
  { color: '#F59E0B', label: '50% – 60%' },
  { color: '#EF4444', label: '< 50%' },
];

const POPULATION_LEGEND = [
  { color: '#1D4ED8', label: '> 350,000' },
  { color: '#2563EB', label: '310,000 – 350,000' },
  { color: '#3B82F6', label: '280,000 – 310,000' },
  { color: '#60A5FA', label: '250,000 – 280,000' },
  { color: '#DBEAFE', label: '< 250,000' },
];

const BATTLEGROUND_LEGEND = [
  { color: '#DC2626', label: 'additionalScreenLabels.legend.rangeCriticalMargin2000' },
  { color: '#F59E0B', label: 'additionalScreenLabels.legend.rangeCompetitive20005000' },
  { color: '#10B981', label: 'additionalScreenLabels.legend.rangeSafeSeat5000' },
];

const SWING_LEGEND = [
  { color: '#8B5CF6', label: 'additionalScreenLabels.legend.rangeSwingSeatPartySwitched' },
  { color: '#10B981', label: 'additionalScreenLabels.legend.rangeRetainedSeatSameParty' },
  { color: '#6B7280', label: 'additionalScreenLabels.legend.rangeNoHistoryAvailable' },
];

interface MapLegendProps {
  guideRef?: React.Ref<View>;
  colorMode?: MapColorMode;
  stateCode?: string;
  records?: UnifiedConstituency[];
  electionRecords?: Array<{ winnerParty: string }>;
  nationalParties?: Record<string, string>;
  liveMode?: boolean;
  initialX?: number;
  initialTop?: number;
}

export default function MapLegend({
  guideRef,
  colorMode = 'party',
  stateCode = 'TS',
  records,
  electionRecords,
  nationalParties,
  liveMode = false,
  initialX = 16,
  initialTop = 160,
}: MapLegendProps) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const partyLegend = useMemo(
    () => buildPartyLegend(stateCode, records, liveMode, electionRecords, nationalParties),
    [stateCode, records, liveMode, electionRecords, nationalParties],
  );

  // Floating Draggable Pan State
  const pan = useRef(new Animated.ValueXY({ x: initialX, y: initialTop })).current;
  const currentPos = useRef({ x: initialX, y: initialTop });
  const hasUserMoved = useRef(false);
  const [panelOpensUpward, setPanelOpensUpward] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);

  useEffect(() => {
    if (initialTop != null && !hasUserMoved.current) {
      pan.setValue({ x: initialX, y: initialTop });
      currentPos.current = { x: initialX, y: initialTop };
      setPanelOpensUpward(initialTop > SCREEN_HEIGHT * 0.55);
    }
  }, [initialTop, initialX, pan]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 3 || Math.abs(gestureState.dy) > 3;
      },
      onPanResponderGrant: () => {
        pan.setOffset({
          x: currentPos.current.x,
          y: currentPos.current.y,
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_, gestureState) => {
        pan.flattenOffset();
        const newX = Math.min(Math.max(10, currentPos.current.x + gestureState.dx), SCREEN_WIDTH - 110);
        const newY = Math.min(Math.max(60, currentPos.current.y + gestureState.dy), SCREEN_HEIGHT - 130);

        if (Math.abs(gestureState.dx) >= 6 || Math.abs(gestureState.dy) >= 6) {
          hasUserMoved.current = true;
        }
        currentPos.current = { x: newX, y: newY };
        pan.setValue({ x: newX, y: newY });
        setPanelOpensUpward(newY > SCREEN_HEIGHT * 0.55);

        // If movement was small, treat as a tap
        if (Math.abs(gestureState.dx) < 6 && Math.abs(gestureState.dy) < 6) {
          setExpanded((prev) => !prev);
        }
      },
    })
  ).current;

  const renderContent = () => {
    if (colorMode === 'margin') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{t('mapLegend.victoryMargin')}</Text>
          {MARGIN_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
          ))}
        </>
      );
    }

    if (colorMode === 'reservation') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{t('mapLegend.seatCategory')}</Text>
          {RESERVATION_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{t(item.label)}</Text>
            </View>
          ))}
        </>
      );
    }

    if (colorMode === 'turnout') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{translateScreenLabel("mapLegend.voterTurnout")}</Text>
          {TURNOUT_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
          ))}
        </>
      );
    }

    if (colorMode === 'literacy') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{translateScreenLabel("mapLegend.literacyRate")}</Text>
          {LITERACY_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
          ))}
        </>
      );
    }

    if (colorMode === 'population') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{translateScreenLabel("mapLegend.populationDensity")}</Text>
          {POPULATION_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
          ))}
        </>
      );
    }

    if (colorMode === 'battleground') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{t('mapLegend.competitiveness')}</Text>
          {BATTLEGROUND_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{t(item.label)}</Text>
            </View>
          ))}
        </>
      );
    }

    if (colorMode === 'swing') {
      return (
        <>
          <Text style={[styles.panelTitle, { color: colors.textMuted }]}>{t('mapLegend.seatStatus')}</Text>
          {SWING_LEGEND.map((item) => (
            <View key={item.label} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={[styles.partyName, { color: colors.textSecondary }]}>{t(item.label)}</Text>
            </View>
          ))}
        </>
      );
    }

    // Default: party legend
    return (
      <>
        <Text style={[styles.panelTitle, { color: colors.textMuted }]}>
          {stateCode === 'IN'
            ? t('mapLegend.stateParties')
            : liveMode
              ? t('mapLegend.latestElectionResults', { defaultValue: 'Latest available election results' })
              : t('mapLegend.parties')}
        </Text>
        {partyLegend.map((item) => {
          const color = getPartyColor(item.party);
          return (
            <View key={item.party} style={styles.row}>
              <View style={[styles.colorDot, { backgroundColor: color }]} />
              <Text style={[styles.partyCode, { color: colors.text }]}>{item.party}</Text>
              <Text style={[styles.partyName, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.party === 'VACANT' ? t('additionalScreenLabels.legend.vacantSeat') : item.label}
              </Text>
              {item.seats > 0 && (
                <Text style={[styles.partySeats, { color: colors.gold || '#FCD34D' }]}>
                  {item.seats}
                </Text>
              )}
            </View>
          );
        })}
        {partyLegend.length === 0 && (
          <Text style={[styles.partyName, { color: colors.textSecondary }]}>
            {liveMode
              ? t('constituencyDirectory.partyRecordsUnavailable', { defaultValue: 'Election party records are unavailable for this view.' })
              : t('constituencyDirectory.noPartyRecords', { defaultValue: 'No party records are available.' })}
          </Text>
        )}
      </>
    );
  };

  return (
    <Animated.View
      style={[
        styles.floatingContainer,
        panelOpensUpward && styles.floatingContainerUpwards,
        {
          transform: [
            { translateX: pan.x },
            { translateY: expanded && panelOpensUpward ? Animated.subtract(pan.y, panelHeight + 6) : pan.y },
          ],
        },
      ]}
      pointerEvents="box-none"
    >
      <View ref={guideRef} collapsable={false} style={styles.toggle} {...panResponder.panHandlers}>
        <Ionicons name="reorder-two" size={14} color="#94A3B8" style={{ marginRight: 2 }} />
        <Ionicons
          name={expanded ? 'close' : 'information-circle'}
          size={14}
          color="#FCD34D"
          style={{ marginRight: 4 }}
        />
        <Text style={styles.toggleText}>{t('mapLegend.legend')}</Text>
      </View>

      {expanded && (
        <View style={styles.panel} onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitleText}>
              {t('mapLegend.legend').toUpperCase()}
            </Text>
            <Pressable onPress={() => setExpanded(false)} hitSlop={10}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </Pressable>
          </View>
          <ScrollView
            style={{ maxHeight: Math.min(280, SCREEN_HEIGHT * 0.45) }}
            contentContainerStyle={{ paddingRight: 4, paddingBottom: 6 }}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            nestedScrollEnabled={true}
            keyboardShouldPersistTaps="handled"
          >
            {renderContent()}

            {/* Always show Selected/Favorite markers */}
            <View style={styles.divider} />
            <View style={styles.row}>
              <View style={[styles.colorDot, styles.selectedDot]} />
              <Text style={[styles.partyName, { color: '#E2E8F0' }]}>{t('mapLegend.selected')}</Text>
            </View>
            <View style={styles.row}>
              <View style={[styles.colorDot, styles.favDot]} />
              <Text style={[styles.partyName, { color: '#E2E8F0' }]}>{t('mapLegend.favorite')}</Text>
            </View>
          </ScrollView>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 90,
    gap: 6,
    alignItems: 'flex-start',
  },
  floatingContainerUpwards: {
    flexDirection: 'column-reverse',
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172AF2',
    borderColor: '#C5A059',
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 9,
    paddingVertical: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 5,
    elevation: 8,
  },
  toggleText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  panel: {
    borderRadius: 14,
    padding: 12,
    minWidth: 220,
    maxWidth: SCREEN_WIDTH * 0.85,
    backgroundColor: '#0F172AF8',
    borderColor: '#C5A059',
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 12,
    zIndex: 100,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  panelTitleText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FCD34D',
    letterSpacing: 0.5,
  },
  panelTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 8,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  selectedDot: {
    backgroundColor: '#FFD700',
    borderWidth: 1,
    borderColor: '#FFF',
  },
  favDot: {
    backgroundColor: '#EF4444',
    borderWidth: 1,
    borderColor: '#FFF',
  },
  partyCode: {
    fontSize: 12,
    fontWeight: '700',
    width: 44,
  },
  partyName: {
    fontSize: 11,
    flex: 1,
  },
  partySeats: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  gradientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  gradientBar: {
    flex: 1,
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  gradientBarHalf: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '50%',
    borderRadius: 6,
  },
  gradientLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginVertical: 6,
  },
});
