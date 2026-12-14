import { useReturnToOrigin } from '../../lib/navigation';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
} from 'react-native';
import { GuideNote, ScrollView, Pressable } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLiveExchangeStore } from '../../stores/liveExchange';
import type { AlertAcknowledgment, DepartmentAlert } from '../../lib/lmxTypes';
import { DEPARTMENT_CONFIG, ACK_CONFIG, TIER_CONFIG } from '../../lib/lmxTypes';
import { useTheme } from '../../lib/theme';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';

/**
 * Department Console — in-app simulation of the Kshetra-hosted department
 * dashboard (doc Section 12, 17). A subscribed office sees reporter-initiated
 * alerts routed to it by jurisdiction, with feed access + AI context, and
 * acknowledges each as genuine / false / unable-to-verify. That acknowledgment
 * feeds directly back into the reporter's credibility score (doc Section 12.6).
 */
export default function DepartmentDashboardScreen() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/more');
  const { colors } = useTheme();

  const departments = useLiveExchangeStore((s) => s.departments);
  const alerts = useLiveExchangeStore((s) => s.alerts);
  const getEventById = useLiveExchangeStore((s) => s.getEventById);
  const acknowledgeAlert = useLiveExchangeStore((s) => s.acknowledgeAlert);
  const hydrateAlerts = useLiveExchangeStore((s) => s.hydrateAlerts);

  const [departmentId, setDepartmentId] = useState<string>(departments[0]?.id ?? '');
  const [helpVisible, setHelpVisible] = useState(false);

  useEffect(() => {
    hydrateAlerts(departmentId);
  }, [departmentId, hydrateAlerts]);

  const selectedDept = departments.find((d) => d.id === departmentId);

  const inbox = useMemo(
    () =>
      alerts
        .filter((a) => a.departmentId === departmentId)
        .sort((a, b) => new Date(b.dispatchedAt).getTime() - new Date(a.dispatchedAt).getTime()),
    [alerts, departmentId],
  );

  const pending = inbox.filter((a) => !a.acknowledgment).length;

  const ack = (alertId: string, verdict: AlertAcknowledgment) =>
    acknowledgeAlert(alertId, verdict, selectedDept?.officeName ?? 'department');

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={goBack} hitSlop={10}>
          <Ionicons name="chevron-back" size={26} color={colors.primary} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>{t('departments.title', { defaultValue: 'Department Console' })}</Text>
        <Pressable
          accessibilityLabel={t('discovery.pageHelp.openHelp', { defaultValue: 'Page Help' })}
          style={{ padding: 4 }}
          onPress={() => setHelpVisible(true)}
        >
          <Ionicons name="help-circle-outline" size={22} color={colors.textSecondary} />
        </Pressable>
      </View>

      {/* Department picker */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.deptRow}
      >
        {departments.map((d) => {
          const cfg = DEPARTMENT_CONFIG[d.departmentType];
          const active = d.id === departmentId;
          const cnt = alerts.filter((a) => a.departmentId === d.id && !a.acknowledgment).length;
          return (
            <Pressable
              key={d.id}
              onPress={() => setDepartmentId(d.id)}
              style={[styles.deptChip, active && { backgroundColor: cfg.color + '22', borderColor: cfg.color }]}
            >
              <Ionicons name={cfg.icon as any} size={14} color={active ? cfg.color : '#9CA3AF'} />
              <Text style={[styles.deptChipText, active && { color: cfg.color }]} numberOfLines={1}>
                {d.officeName}
              </Text>
              {cnt > 0 && (
                <View style={styles.cntBadge}>
                  <Text style={styles.cntText}>{cnt}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {selectedDept && (
        <View style={styles.deptInfo}>
          <View style={styles.deptInfoRow}>
            <Ionicons name="location" size={12} color="#6B7280" />
            <Text style={styles.deptInfoText}>
              {[selectedDept.districtName, selectedDept.stateCode].filter(Boolean).join(', ')} ·{' '}
              {selectedDept.jurisdictionType.replace('_', ' ')}
            </Text>
          </View>
          <View style={[styles.subBadge, { backgroundColor: selectedDept.verified ? '#10B98122' : '#F59E0B22' }]}>
            <Ionicons
              name={selectedDept.verified ? 'shield-checkmark' : 'time'}
              size={11}
              color={selectedDept.verified ? '#10B981' : '#F59E0B'}
            />
            <Text style={[styles.subText, { color: selectedDept.verified ? '#10B981' : '#F59E0B' }]}>
              {selectedDept.subscriptionStatus} · {selectedDept.deliveryMethod}
            </Text>
          </View>
        </View>
      )}

      <GuideNote title={t('departments.title')} hint={inbox.length ? t('departments.pendingAlerts', { count: pending }) : t('departments.noAlerts')}>
      <View style={styles.summaryRow}>
        <Text style={styles.summaryText}>{translateScreenLabel("screenLabels.dashboard.value1AlertSValue2AwaitingAcknowledgment", { value1: inbox.length, value2: pending })}</Text>
      </View>
      </GuideNote>

      <FlatList
        data={inbox}
        keyExtractor={(a) => a.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <AlertCard alert={item} eventName={getEventById(item.liveEventId)?.reporterName} onAck={ack}
            onOpen={() => router.push(`/live/${item.liveEventId}` as any)} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="notifications-off" size={40} color="#374151" />
            <Text style={styles.emptyText}>{t('departments.noAlerts', { defaultValue: 'No alerts routed to this office yet' })}</Text>
          </View>
        }
      />

      {/* Contextual Guidance */}
      <DiscoveryHubSheet
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        sourceScreen="departments"
      />
    </View>
  );
}

function AlertCard({
  alert,
  eventName,
  onAck,
  onOpen,
}: {
  alert: DepartmentAlert;
  eventName?: string;
  onAck: (id: string, verdict: AlertAcknowledgment) => void;
  onOpen: () => void;
}) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const dcfg = DEPARTMENT_CONFIG[alert.departmentType];
  const acked = alert.acknowledgment ? ACK_CONFIG[alert.acknowledgment] : null;
  const event = useLiveExchangeStore((s) => s.getEventById(alert.liveEventId));

  const localizeAckVerdict = (verdict: AlertAcknowledgment) => {
    switch (verdict) {
      case 'genuine': return t('departments.genuine', { defaultValue: 'Genuine Alert' });
      case 'false': return t('departments.falseAlarm', { defaultValue: 'False Alarm' });
      case 'unable_to_verify': return t('departments.unableToVerify', { defaultValue: 'Unable to Verify' });
      default: return '';
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={[styles.cardIcon, { backgroundColor: dcfg.color + '22' }]}>
          <Ionicons name={dcfg.icon as any} size={18} color={dcfg.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{translateScreenLabel("screenLabels.dashboard.value1Alert", { value1: dcfg.label })}</Text>
          <Text style={styles.cardMeta}>
            {eventName ?? translateScreenLabel("screenLabels.dashboard.reporter")} · {new Date(alert.dispatchedAt).toLocaleTimeString()}
          </Text>
        </View>
        {event && (
          <View style={[styles.tierBadge, { borderColor: TIER_CONFIG[event.accreditationTier].color }]}>
            <Text style={[styles.tierText, { color: TIER_CONFIG[event.accreditationTier].color }]}>
              {TIER_CONFIG[event.accreditationTier].label}
            </Text>
          </View>
        )}
      </View>

      {!!alert.aiSummary && <Text style={styles.aiSummary}>{alert.aiSummary}</Text>}

      <View style={styles.cardStats}>
        <View style={styles.stat}>
          <Ionicons name="location" size={12} color="#6B7280" />
          <Text style={styles.statText}>
            {alert.gpsLat?.toFixed(3)}, {alert.gpsLng?.toFixed(3)}
          </Text>
        </View>
        {event && (
          <View style={styles.stat}>
            <Ionicons name="pulse" size={12} color="#10B981" />
            <Text style={styles.statText}>{t('departments.reporterCredibility', { defaultValue: 'Credibility' })} {Math.round(event.credibilityScore)}</Text>
          </View>
        )}
      </View>

      <Pressable style={styles.watchBtn} onPress={onOpen}>
        <Ionicons name="play-circle" size={16} color="#4F8EF7" />
        <Text style={styles.watchText}>{translateScreenLabel("screenLabels.dashboard.watchLiveFeed")}</Text>
      </Pressable>

      {acked ? (
        <View style={[styles.ackedBar, { backgroundColor: acked.color + '18' }]}>
          <Ionicons name={acked.icon as any} size={15} color={acked.color} />
          <Text style={[styles.ackedText, { color: acked.color }]}>
            {t('departments.acknowledge', { defaultValue: 'Acknowledged' })}: {localizeAckVerdict(alert.acknowledgment!)}
          </Text>
        </View>
      ) : (
        <View style={styles.ackRow}>
          {(Object.keys(ACK_CONFIG) as AlertAcknowledgment[]).map((v) => {
            const cfg = ACK_CONFIG[v];
            return (
              <Pressable
                key={v}
                onPress={() => onAck(alert.id, v)}
                style={[styles.ackBtn, { borderColor: cfg.color }]}
              >
                <Ionicons name={cfg.icon as any} size={13} color={cfg.color} />
                <Text style={[styles.ackBtnText, { color: cfg.color }]}>{localizeAckVerdict(v)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 12,
  },
  title: { fontSize: 18, fontWeight: '800' },
  deptRow: { paddingHorizontal: 16, gap: 8, paddingBottom: 4 },
  deptChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 220,
    borderWidth: 1,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
  },
  deptChipText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  cntBadge: { minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  cntText: { fontSize: 9, fontWeight: '800', color: '#FFFFFF' },
  deptInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 10 },
  deptInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  deptInfoText: { fontSize: 11, fontWeight: '600' },
  subBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  subText: { fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  summaryRow: { paddingHorizontal: 16, marginTop: 12 },
  summaryText: { fontSize: 12, fontWeight: '600' },
  list: { padding: 16, paddingBottom: 100 },
  card: { borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: { width: 38, height: 38, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '800' },
  cardMeta: { fontSize: 11, marginTop: 2 },
  tierBadge: { borderWidth: 1, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  tierText: { fontSize: 9, fontWeight: '800' },
  aiSummary: { fontSize: 12, lineHeight: 17, marginTop: 10 },
  cardStats: { flexDirection: 'row', gap: 14, marginTop: 10 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { fontSize: 11, fontWeight: '600' },
  watchBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  watchText: { fontSize: 12, fontWeight: '700' },
  ackRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  ackBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    borderWidth: 1, paddingVertical: 9, borderRadius: 9,
  },
  ackBtnText: { fontSize: 10, fontWeight: '800' },
  ackedBar: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, padding: 10, borderRadius: 9 },
  ackedText: { fontSize: 12, fontWeight: '800' },
  empty: { alignItems: 'center', paddingTop: 80, gap: 8 },
  emptyText: { fontSize: 14, fontWeight: '600' },
});
