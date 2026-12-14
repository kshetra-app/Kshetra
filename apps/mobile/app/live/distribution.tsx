import { useReturnToOrigin } from '../../lib/navigation';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Share,
} from 'react-native';
import { GuideNote, ScrollView, Pressable, TextInput } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useLiveExchangeStore } from '../../stores/liveExchange';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../lib/theme';
import DiscoveryHubSheet from '../../components/DiscoveryHubSheet';

/**
 * Recipient-side distribution config (doc Section 7a). Fastest-to-ship pieces:
 *   1. YouTube/RTMP relay — paste a stream key; the hub adds it as one more
 *      output branch on the already-branded, already-moderated feed.
 *   2. Embeddable player — copy-paste <iframe> pointing at the HLS/WebRTC feed.
 *   3. SRT endpoint — provisioned per partner for professional playout.
 * All reuse the protocol-agnostic distribution layer; no new client software.
 */
export default function DistributionScreen() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const goBack = useReturnToOrigin(router, '/(tabs)/live');
  const { colors } = useTheme();
  const { t } = useTranslation();

  const events = useLiveExchangeStore(useShallow((s) => s.getLiveTabFeed().filter((event) => event.status === 'live')));
  const addDistribution = useLiveExchangeStore((s) => s.addDistribution);

  const [selectedId, setSelectedId] = useState<string>(events[0]?.id ?? '');
  const [relayKey, setRelayKey] = useState('');
  const [relaySaved, setRelaySaved] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);

  const selected = events.find((e) => e.id === selectedId);

  const hlsUrl = selected?.mediaPlaybackHls;

  const embedSnippet = useMemo(
    () => !hlsUrl ? null :
      `<iframe\n  src="https://embed.kshetra.in/player?src=${encodeURIComponent(hlsUrl)}"\n  width="640" height="360"\n  frameborder="0"\n  allow="autoplay; fullscreen; picture-in-picture"\n  allowfullscreen>\n</iframe>`,
    [hlsUrl],
  );

  const srtEndpoint = selected
    ? `srt://ingest-ap-south-1.kshetra.in:8890?streamid=partner/${selected.streamId}`
    : null;

  const copy = async (text: string) => {
    try {
      await Share.share({ message: text });
    } catch {
      /* share sheet dismissed — no-op */
    }
  };

  const saveRelay = () => {
    if (!selected || !relayKey.trim()) return;
    addDistribution({
      liveEventId: selected.id,
      organizationId: selected.affiliationId ?? null,
      protocol: 'rtmp',
      destinationUrl: 'rtmp://a.rtmp.youtube.com/live2',
      streamKey: relayKey.trim(),
      branded: true,
      brandKitId: selected.activeBrandKitId ?? null,
      active: true,
      health: 'unknown',
    });
    setRelaySaved(true);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={goBack} hitSlop={10}>
          <Ionicons name="chevron-back" size={26} color={colors.primary} />
        </Pressable>
        <Text style={styles.title}>{t('lmx.distribution.title')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('discovery.screenHelp')}
          onPress={() => setHelpVisible(true)} hitSlop={10}>
          <Ionicons name="help-circle-outline" size={24} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {/* Feed picker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.feedRow}>
          {events.map((e) => (
            <Pressable
              key={e.id}
              onPress={() => { setSelectedId(e.id); setRelaySaved(false); }}
              style={[styles.feedChip, selectedId === e.id && styles.feedChipActive]}
            >
              <Text style={[styles.feedChipText, selectedId === e.id && styles.feedChipTextActive]} numberOfLines={1}>
                {e.streamId} · {e.reporterName}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {!selected ? (
          <GuideNote title={t('lmx.distribution.title')} hint={t(events.length ? 'lmx.distribution.selectStream' : 'lmx.distribution.noActiveStreams')}>
            <Text style={{ margin: 20, color: colors.text }}>{t(events.length ? 'lmx.distribution.selectStream' : 'lmx.distribution.noActiveStreams')}</Text>
          </GuideNote>
        ) : <>
        {/* 1. YouTube / RTMP relay */}
        <Card icon="logo-youtube" color="#EF4444" title={t('lmx.distribution.youtubeRelay')}
          hint={t('lmx.distribution.youtubeRelayDesc')}>
          <TextInput
            style={styles.input}
            placeholder={t('lmx.distribution.streamKey')}
            placeholderTextColor="#4B5563"
            value={relayKey}
            onChangeText={(t) => { setRelayKey(t); setRelaySaved(false); }}
            autoCapitalize="none"
          />
          <Pressable disabled={!relayKey.trim()} style={[styles.btn, { backgroundColor: colors.primary, opacity: relayKey.trim() ? 1 : 0.5 }, relaySaved && styles.btnDone]} onPress={saveRelay}>
            <Ionicons name={relaySaved ? 'checkmark' : 'add-circle'} size={16} color="#FFFFFF" />
            <Text style={styles.btnText}>{relaySaved ? t('lmx.distribution.relayAdded') : t('lmx.distribution.addRelay')}</Text>
          </Pressable>
        </Card>

        {/* 2. Embeddable player */}
        {embedSnippet && <Card icon="code-slash" color="#14B8A6" title={t('lmx.distribution.embeddablePlayer')}
          hint={t('lmx.distribution.embeddablePlayerDesc')}>
          <View style={styles.codeBox}>
            <Text style={styles.code}>{embedSnippet}</Text>
          </View>
          <Pressable style={styles.copyBtn} onPress={() => copy(embedSnippet)}>
            <Ionicons name="copy" size={15} color="#14B8A6" />
            <Text style={styles.copyText}>{t('lmx.distribution.copySnippet')}</Text>
          </Pressable>
        </Card>}

        {/* 3. SRT endpoint */}
        {srtEndpoint && <Card icon="git-network" color="#4F8EF7" title={t('lmx.distribution.srtEndpoint')}
          hint={t('lmx.distribution.srtEndpointDesc')}>
          <View style={styles.codeBox}>
            <Text style={styles.code}>{srtEndpoint}</Text>
          </View>
          <Pressable style={styles.copyBtn} onPress={() => copy(srtEndpoint)}>
            <Ionicons name="copy" size={15} color="#4F8EF7" />
            <Text style={[styles.copyText, { color: '#4F8EF7' }]}>{t('lmx.distribution.copyEndpoint')}</Text>
          </Pressable>
        </Card>}

        {/* 4. Universal web receiver */}
        <Card icon="tv" color="#F59E0B" title={t('lmx.distribution.webReceiver')}
          hint={t('lmx.distribution.webReceiverDesc')}>
          <View style={styles.codeBox}>
            <Text style={styles.code}>https://receiver.kshetra.in</Text>
          </View>
          <Text style={styles.note}>
            {translateScreenLabel("screenLabels.distribution.shipsAsASeparateLightweightBuildAppsWeb")}
          </Text>
        </Card>
        </>}
      </ScrollView>

      {/* Contextual Guidance */}
      <DiscoveryHubSheet
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        sourceScreen="live-distribution"
      />
    </View>
  );
}

function Card({
  icon,
  color,
  title,
  hint,
  children,
}: {
  icon: string;
  color: string;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: color + '22' }]}>
          <Ionicons name={icon as any} size={18} color={color} />
        </View>
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      <Text style={styles.cardHint}>{hint}</Text>
      <View style={{ marginTop: 12 }}>{children}</View>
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
  feedRow: { paddingHorizontal: 16, gap: 8, paddingBottom: 8 },
  feedChip: {
    maxWidth: 220, borderWidth: 1,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18,
  },
  feedChipActive: {},
  feedChipText: { fontSize: 12, fontWeight: '700' },
  feedChipTextActive: {},
  card: { marginHorizontal: 16, marginTop: 14, borderRadius: 14, padding: 14, borderWidth: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardHint: { fontSize: 12, marginTop: 8, lineHeight: 17 },
  input: {
    borderRadius: 10, borderWidth: 1,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 13,
  },
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 11, borderRadius: 10, marginTop: 10,
  },
  btnDone: {},
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  codeBox: { borderRadius: 10, borderWidth: 1, padding: 12 },
  code: { fontSize: 11, fontFamily: 'monospace', lineHeight: 16 },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start' },
  copyText: { fontSize: 12, fontWeight: '700' },
  note: { fontSize: 11, marginTop: 10, lineHeight: 16 },
});
