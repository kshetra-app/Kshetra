import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useTranslation } from 'react-i18next';
import { ChoiceList, ToolbarSheet } from './CompactToolbar';
import { formatDuration } from '../data/politicalShortsData';
import { downloadOriginalShortVideo, resolveOriginalShortVideo } from '../lib/originalShortVideo';

const speeds = ['0.5', '0.75', '1', '1.25', '1.5', '2'] as const;

export default function ShortVideoPlayback({ path, title }: { path: string; title: string }) {
  const { t, i18n } = useTranslation();
  const [source, setSource] = useState<string | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const downloadInProgress = useRef(false);
  const [seekTime, setSeekTime] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    resolveOriginalShortVideo(path).then((url) => {
      if (!active) return;
      setSource(url);
      setLookupFailed(!url);
    }).catch(() => { if (active) setLookupFailed(true); });
    return () => { active = false; };
  }, [path, attempt]);

  const player = useVideoPlayer(source, (video) => {
    video.loop = true;
    video.muted = true;
    video.timeUpdateEventInterval = 0.25;
    if (source) video.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const { playbackRate } = useEvent(player, 'playbackRateChange', { playbackRate: player.playbackRate });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const time = useEvent(player, 'timeUpdate');
  const duration = Math.max(0, player.duration || 0);
  const position = Math.min(duration, seekTime ?? time?.currentTime ?? 0);
  const error = lookupFailed || status === 'error';
  const ready = Boolean(source) && !error && status === 'readyToPlay';
  const rateLabel = (rate: number) => `${rate.toLocaleString(i18n.resolvedLanguage)}×`;

  const download = async () => {
    if (downloadInProgress.current) return;
    downloadInProgress.current = true;
    setDownloading(true);
    try {
      const filename = await downloadOriginalShortVideo(path, title);
      if (filename) Alert.alert(t('shortsPlayer.downloadSaved'), filename);
    } catch {
      Alert.alert(t('shortsPlayer.downloadFailed'));
    } finally {
      downloadInProgress.current = false;
      setDownloading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.video}>
        {!!source && <VideoView player={player} nativeControls={false} surfaceType="textureView"
          allowsVideoFrameAnalysis={false} contentFit="contain" style={StyleSheet.absoluteFill} />}
        {error ? (
          <View style={styles.centerOverlay}>
            <Text style={styles.label}>{t('shortsPlayer.videoUnavailable')}</Text>
            <Pressable accessibilityRole="button" style={styles.control} onPress={() => {
              setLookupFailed(false);
              setSource(null);
              setAttempt((previous) => previous + 1);
            }}>
              <Text style={styles.label}>{t('common.retry')}</Text>
            </Pressable>
          </View>
        ) : !ready && !isPlaying && (
          <View pointerEvents="none" style={styles.centerOverlay}>
            <ActivityIndicator size="large" color="#FFFFFF" />
          </View>
        )}
      </View>

      {!!source && !error && (
        <View style={styles.controls}>
          <View style={styles.progress}>
            <Text style={styles.time}>{formatDuration(Math.floor(position))}</Text>
            <Slider
              accessibilityLabel={t('shortsPlayer.seek')}
              style={styles.slider}
              minimumValue={0}
              maximumValue={duration || 1}
              value={position}
              disabled={duration <= 0}
              minimumTrackTintColor="#E4E4E4"
              maximumTrackTintColor="#555555"
              thumbTintColor="#FFFFFF"
              onSlidingStart={setSeekTime}
              onValueChange={(value) => { if (seekTime !== null) setSeekTime(value); }}
              onSlidingComplete={(value) => { player.currentTime = value; setSeekTime(null); }}
            />
            <Text style={styles.time}>{formatDuration(Math.floor(duration))}</Text>
          </View>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={t(isPlaying ? 'shortsPlayer.pause' : 'shortsPlayer.play')}
              onPress={() => { if (isPlaying) player.pause(); else player.play(); }} style={styles.control}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={22} color="#FFFFFF" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t(muted ? 'shortsPlayer.unmute' : 'shortsPlayer.mute')}
              onPress={() => { player.muted = !player.muted; }} style={styles.control}>
              <Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={23} color="#FFFFFF" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shortsPlayer.speed')}
              accessibilityValue={{ text: rateLabel(playbackRate) }} accessibilityState={{ expanded: speedOpen }}
              onPress={() => setSpeedOpen(true)} style={styles.control}>
              <Text style={styles.label}>{rateLabel(playbackRate)}</Text>
              <Ionicons name="chevron-down" size={14} color="#FFFFFF" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shortsPlayer.download')}
              accessibilityState={{ busy: downloading, disabled: downloading }}
              disabled={downloading} onPress={() => void download()} style={styles.control}>
              {downloading ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="download-outline" size={24} color="#FFFFFF" />}
            </Pressable>
          </View>
        </View>
      )}

      {speedOpen && (
        <ToolbarSheet title={t('shortsPlayer.speed')} onClose={() => setSpeedOpen(false)}>
          <ChoiceList
            options={speeds.map((speed) => ({ value: speed, label: rateLabel(Number(speed)) }))}
            value={String(playbackRate)}
            onChange={(speed) => { player.playbackRate = Number(speed); setSpeedOpen(false); }}
          />
        </ToolbarSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  video: { flex: 1, backgroundColor: '#000000' },
  centerOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 8 },
  controls: { backgroundColor: '#000000', paddingHorizontal: 12, paddingBottom: 4 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slider: { flex: 1, minWidth: 0, height: 36 },
  time: { color: '#E4E4E4', fontVariant: ['tabular-nums'], fontSize: 12 },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly', gap: 4 },
  control: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    minHeight: 48, minWidth: 48, paddingHorizontal: 8, borderRadius: 10 },
  label: { color: '#FFFFFF', fontWeight: '700', textAlign: 'center' },
});
