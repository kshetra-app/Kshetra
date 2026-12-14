import { useShareCard } from '../components/ShareCardPreview';
import { shareDate, shareExcerpt } from '../lib/shareContent';
import { useReturnToOrigin } from '../lib/navigation';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Pressable } from '../components/ControlTour';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';
import DiscoveryHubSheet from '../components/DiscoveryHubSheet';
import i18n from '../i18n';

function publisherUrl(value?: string): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * In-app reader. Everything stays inside the app — articles load in a WebView
 * and videos play via the publisher's official embed (YouTube iframe). We never
 * open an external browser.
 */
export default function ReaderScreen() {
  const { t: translateScreenLabel } = useScreenTranslation();
  const router = useRouter();
  const share = useShareCard();
  const goBack = useReturnToOrigin(router, '/(tabs)/news');
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    url?: string;
    title?: string;
    source?: string;
    summary?: string;
    publishedAt?: string;
    videoId?: string;
    provider?: string;
  }>();

  const webRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [helpVisible, setHelpVisible] = useState(false);

  const videoId = typeof params.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(params.videoId)
    ? params.videoId : null;
  const isVideo = videoId !== null;
  const uri = publisherUrl(params.url);

  // For video we use the YouTube IFrame Player API via HTML with a neutral
  // baseUrl (same proven approach as ShortsPlayerModal) to avoid embed Error 152.
  const playerHtml = useMemo(() => `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>*{margin:0;padding:0;overflow:hidden}html,body{width:100%;height:100%;background:#000}#player{position:absolute;top:0;left:0;width:100%;height:100%}</style>
</head><body>
<div id="player"></div>
<script>
var tag=document.createElement('script');
tag.src="https://www.youtube.com/iframe_api";
document.head.appendChild(tag);
var player;
function onYouTubeIframeAPIReady(){
  player=new YT.Player('player',{
    width:'100%',height:'100%',
    videoId:'${videoId ?? ''}',
    playerVars:{playsinline:1,autoplay:1,controls:1,rel:0,modestbranding:1,iv_load_policy:3}
  });
}
</script>
</body></html>`, [videoId]);

  const shareLink = () => {
    const link = isVideo ? `https://www.youtube.com/watch?v=${videoId}` : uri;
    if (link) share({
      theme: 'news', label: i18n.t(isVideo ? 'common.newsCategories.video' : 'screenLabels.reader.article'),
      title: shareExcerpt(params.title, 200) || new URL(link).hostname,
      context: [params.source, shareDate(params.publishedAt, i18n.language)].filter(Boolean).join(' · '),
      summary: shareExcerpt(params.summary, 380), url: link,
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 6, borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={i18n.t('common.back')} hitSlop={10} style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated || colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]} onPress={goBack}>
          <Ionicons name="chevron-down" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {params.title ?? (isVideo ? translateScreenLabel("common.newsCategories.video") : translateScreenLabel("screenLabels.reader.article"))}
          </Text>
          {!!params.source && (
            <Text style={[styles.headerSource, { color: colors.textMuted }]} numberOfLines={1}>
              {params.source}
            </Text>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t('discovery.screenHelp')}
            hitSlop={10}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated || colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]}
            onPress={() => setHelpVisible(true)}
          >
            <Ionicons name="help-circle-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={i18n.t('common.share')} hitSlop={10} style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated || colors.surface, borderColor: colors.goldBorder || colors.border, borderWidth: 1 }]} onPress={shareLink}>
            <Ionicons name="share-social-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Thin progress bar for article loads */}
      {uri && !isVideo && loading && (
        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
          <View style={[styles.progressFill, { width: `${Math.max(8, progress * 100)}%`, backgroundColor: colors.primary }]} />
        </View>
      )}

      {isVideo || uri ? <WebView
        ref={webRef}
        source={isVideo ? { html: playerHtml, baseUrl: 'https://lonelycpp.github.io' } : { uri: uri! }}
        style={styles.web}
        originWhitelist={['*']}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onLoadProgress={({ nativeEvent }) => setProgress(nativeEvent.progress)}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        mixedContentMode="always"
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={[styles.loadingOverlay, { backgroundColor: colors.background }]}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}
      /> : (
        <View style={styles.unavailable}>
          <Text style={{ color: colors.text }}>{i18n.t('constituency.dataUnavailable')}</Text>
        </View>
      )}

      {/* Citation footer */}
      {!!params.source && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 8), borderTopColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="link-outline" size={12} color={colors.textMuted} />
          <Text style={[styles.footerText, { color: colors.textMuted }]} numberOfLines={1}>{translateScreenLabel("screenLabels.reader.contentFromValue1", { value1: params.source })}</Text>
        </View>
      )}
      <DiscoveryHubSheet
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        sourceScreen="reader"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingBottom: 10,
    borderBottomWidth: 0.5,
  },
  iconBtn: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 15, fontWeight: '800' },
  headerSource: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  progressTrack: { height: 2 },
  progressFill: { height: 2 },
  web: { flex: 1 },
  unavailable: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  footer: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 16, paddingTop: 8,
    borderTopWidth: 0.5,
  },
  footerText: { fontSize: 11, fontWeight: '600' },
});
