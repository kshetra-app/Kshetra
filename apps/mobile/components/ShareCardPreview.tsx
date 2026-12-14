import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Platform, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { Pressable, Modal } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { Image as RemoteImage } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import qrcode from 'qrcode-generator';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { campaignMediaShare } from '../lib/campaignMediaShare';
import { type ShareCard, type ShareTheme, shareExcerpt, shareMessage } from '../lib/shareContent';
import { useTheme } from '../lib/theme';

const palette = {
  conversation: { ink: '#123664', accent: '#115D9D', paper: '#EDF6FF', mark: '#FECC73', icon: 'chatbubbles-outline' },
  video: { ink: '#35205F', accent: '#6440A4', paper: '#F3EEFC', mark: '#F9B2DE', icon: 'play-circle-outline' },
  civic: { ink: '#06504F', accent: '#086768', paper: '#E6F7F2', mark: '#FDCF76', icon: 'location-outline' },
  election: { ink: '#182B49', accent: '#9D3B0C', paper: '#FFF3E2', mark: '#FEB05D', icon: 'stats-chart-outline' },
  identity: { ink: '#263F58', accent: '#215D70', paper: '#EAF5F8', mark: '#80E0CE', icon: 'people-outline' },
  news: { ink: '#64294A', accent: '#81385E', paper: '#FFF0F6', mark: '#F9BA96', icon: 'newspaper-outline' },
} as const satisfies Record<ShareTheme, {
  ink: string; accent: string; paper: string; mark: string; icon: keyof typeof Ionicons.glyphMap;
}>;

const ShareContext = createContext<(card?: ShareCard) => void>(() => {});

function ShareQr({ url }: { url: string }) {
  const symbol = useMemo(() => {
    if (url.length > 300) return undefined;
    const qr = qrcode(0, 'M');
    qr.addData(url, 'Byte');
    qr.make();
    const size = qr.getModuleCount();
    const modules: string[] = [];
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        if (qr.isDark(row, column)) modules.push(`M${column + 4},${row + 4}h1v1h-1z`);
      }
    }
    return { size: size + 8, path: modules.join('') };
  }, [url]);
  return symbol ? <Svg width={92} height={92} viewBox={`0 0 ${symbol.size} ${symbol.size}`} accessible={false}>
    <Rect width={symbol.size} height={symbol.size} fill="#FFFFFF" />
    <Path d={symbol.path} fill="#142438" />
  </Svg> : null;
}

export function useShareCard() {
  return useContext(ShareContext);
}

export function ShareCardProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [card, setCard] = useState<ShareCard>();
  const open = useCallback((item?: ShareCard) => {
    if (item) setCard(item);
    else Alert.alert(t('common.share'), t('shareCard.unavailable'));
  }, [t]);
  return (
    <ShareContext.Provider value={open}>
      {children}
      {card && <ShareCardPreview key={card.url} card={card} onClose={() => setCard(undefined)} />}
    </ShareContext.Provider>
  );
}

export function ShareCardPreview({ card, onClose }: { card: ShareCard; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const graphic = useRef<View>(null);
  const sharing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [measured, setMeasured] = useState(false);
  const [imageReady, setImageReady] = useState(!card.image);
  const [imageFailed, setImageFailed] = useState(false);
  const tone = palette[card.theme];
  const target = new URL(card.url);

  async function send(asImage: boolean) {
    if (sharing.current) return;
    sharing.current = true;
    setBusy(true);
    setError(false);
    try {
      const message = shareMessage(card, !asImage);
      if (!asImage) {
        await Share.share({ title: card.title, message });
      } else if (graphic.current && await Sharing.isAvailableAsync()) {
        const uri = await captureRef(graphic, { format: 'png', result: 'tmpfile' });
        const file = uri.startsWith('file://') ? uri : `file://${uri}`;
        if (Platform.OS === 'android' && campaignMediaShare) {
          // ViewShot may select external cache. The Android share provider accepts internal cache files.
          const cardFile = new File(Paths.cache, `Poligram-${Date.now()}.png`);
          try {
            new File(file).copy(cardFile);
          } finally {
            releaseCapture(file);
          }
          await campaignMediaShare.share(cardFile.uri, 'image/png', message);
        } else {
          await Sharing.shareAsync(file, { UTI: 'public.png', mimeType: 'image/png', dialogTitle: card.title });
        }
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      sharing.current = false;
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{t('shareCard.preview')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <View ref={graphic} collapsable={false} onLayout={() => setMeasured(true)} style={[styles.graphic, { backgroundColor: tone.paper }]}>
              <View style={[styles.hero, { backgroundColor: tone.ink }]}>
                <View style={styles.heroTop}>
                  <View style={styles.brand}>
                    <Image source={require('../assets/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors />
                    {card.wordmark !== false && <Text style={styles.brandText}>Poligram</Text>}
                  </View>
                  <View style={[styles.emblem, { backgroundColor: tone.mark }]}>
                    <Ionicons name={tone.icon} size={23} color={tone.ink} />
                  </View>
                </View>
                <Text style={[styles.category, { color: tone.mark }]}>{card.label}</Text>
                <Text style={styles.title}>{shareExcerpt(card.title, 200)}</Text>
                {Boolean(card.context) && <Text style={styles.context}>{shareExcerpt(card.context, 160)}</Text>}
              </View>
              {card.image && !imageFailed && <RemoteImage
                accessibilityIgnoresInvertColors
                source={card.image}
                contentFit="contain"
                style={[styles.media, { backgroundColor: tone.ink }]}
                onLoadEnd={() => setImageReady(true)}
                onError={() => { setImageReady(true); setImageFailed(true); }}
              />}
              <View style={styles.body}>
                {Boolean(card.summary) && <Text style={[styles.summary, { color: tone.ink }]}>{shareExcerpt(card.summary, 460)}</Text>}
                {card.options?.map((option, index) => (
                  <View key={index} style={[styles.option, { borderColor: tone.accent }]}>
                    <View style={[styles.optionMarker, { borderColor: tone.accent }]} />
                    <Text style={[styles.optionText, { color: tone.ink }]}>{option}</Text>
                  </View>
                ))}
                {card.facts?.map(({ label, value, detail }, index) => (
                  <View key={`${index}-${label}`} style={[styles.fact, { borderLeftColor: tone.mark }]}>
                    <Text style={[styles.factLabel, { color: tone.accent }]}>{label}</Text>
                    <Text style={[styles.factValue, { color: tone.ink }]}>{shareExcerpt(value, 220)}</Text>
                    {Boolean(detail) && <Text style={[styles.factDetail, { color: tone.accent }]}>{detail}</Text>}
                  </View>
                ))}
                {Boolean(card.source) && <Text style={[styles.source, { color: tone.ink }]}>{shareExcerpt(card.source, 120)}</Text>}
                {target.href.length <= 300 && <View style={[styles.footerRow, { borderColor: tone.mark }]}>
                  <Text style={[styles.qrLabel, { color: tone.accent }]}>{t('shareCard.scan')}</Text>
                  <ShareQr url={target.href} />
                </View>}
              </View>
            </View>
          </ScrollView>
          {error && <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{t('shareCard.failed')}</Text>}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shareCard.image')} disabled={busy || !measured || !imageReady}
              accessibilityState={{ disabled: busy || !measured || !imageReady }} onPress={() => void send(true)}
              style={[styles.action, { backgroundColor: colors.primary, opacity: !imageReady ? .62 : 1 }]}>
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="image-outline" size={20} color="#FFFFFF" />}
              <Text style={[styles.actionLabel, { color: '#FFFFFF' }]}>{t('shareCard.image')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shareCard.link')} disabled={busy} onPress={() => void send(false)}
              style={[styles.action, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
              <Ionicons name="link-outline" size={20} color={colors.text} />
              <Text style={[styles.actionLabel, { color: colors.text }]}>{t('shareCard.link')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, backgroundColor: '#101B2A99' },
  sheet: { width: '100%', maxWidth: 460, maxHeight: '100%', borderRadius: 24, flexShrink: 1, overflow: 'hidden' },
  header: { paddingLeft: 17, paddingRight: 8, flexDirection: 'row', alignItems: 'center', minHeight: 50 },
  heading: { flex: 1, fontSize: 17, fontWeight: '700' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 4 },
  graphic: { overflow: 'hidden', borderRadius: 14 },
  hero: { padding: 18, gap: 8 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  logo: { width: 28, height: 28, borderRadius: 7, backgroundColor: '#FFFFFF' },
  brandText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', flexShrink: 1 },
  emblem: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  category: { fontSize: 14, fontWeight: '800' },
  title: { color: '#FFFFFF', fontSize: 25, fontWeight: '800' },
  context: { color: '#F4F7FA', fontSize: 13, lineHeight: 19 },
  media: { width: '100%', height: 180 },
  body: { padding: 14, gap: 8 },
  summary: { fontSize: 15, lineHeight: 22 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
  optionMarker: { width: 12, height: 12, borderWidth: 1.5, borderRadius: 6 },
  optionText: { flex: 1, fontSize: 14, fontWeight: '600' },
  fact: { borderLeftWidth: 4, backgroundColor: '#FFFFFF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  factLabel: { fontSize: 12, fontWeight: '700' },
  factValue: { fontSize: 16, fontWeight: '800' },
  factDetail: { marginTop: 3, fontSize: 13 },
  source: { fontSize: 12, lineHeight: 17 },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4, paddingTop: 8 },
  qrLabel: { flex: 1, fontSize: 12, fontWeight: '700' },
  actions: { padding: 12, gap: 8, flexDirection: 'row', flexWrap: 'wrap' },
  action: { minWidth: 120, flexGrow: 1, minHeight: 48, padding: 9, borderRadius: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7 },
  actionLabel: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  error: { paddingHorizontal: 14, paddingTop: 8 },
});
