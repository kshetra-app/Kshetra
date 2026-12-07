import { useEvent } from 'expo';
import { VideoView, useVideoPlayer, type VideoSource } from 'expo-video';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

export default function PersonalVideoPlayer({ source }: { source: VideoSource }) {
  const { t } = useTranslation();
  const player = useVideoPlayer(source);
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  return (
    <View style={styles.player}>
      <VideoView player={player} nativeControls allowsVideoFrameAnalysis={false}
        contentFit="contain" style={StyleSheet.absoluteFill} />
      {status === 'loading' && <View pointerEvents="none" style={styles.overlay}>
        <ActivityIndicator color="#fff" />
      </View>}
      {status === 'error' && <View style={styles.overlay}>
        <Text style={styles.message}>{t('personalMedia.videoUnavailable')}</Text>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  player: { width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: '#0b1220', overflow: 'hidden' },
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', padding: 20 },
  message: { color: '#fff', textAlign: 'center' },
});
