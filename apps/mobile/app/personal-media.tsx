import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { ScrollView, Pressable, TextInput } from '../components/ControlTour';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WritingKeyboardButton } from '../components/WritingTools';
import { DiscoveryGuideButton } from '../components/DiscoveryGuideButton';
import PersonalVideoPlayer from '../components/PersonalVideoPlayer';
import { ApiError } from '../lib/api';
import { gateContentAction } from '../lib/contentAccountability';
import { useUnsavedScreenChanges } from '../lib/draftNavigation';
import { useReturnToOrigin } from '../lib/navigation';
import {
  listMediaConnections, loadPersonalMedia, personalMediaImage, personalMediaVideo, removePersonalMedia, savePersonalMedia,
  type AudiencePerson, type MediaAudience, type MediaKind, type PersonalMediaItem,
} from '../lib/personalMedia';
import { PERSONAL_VIDEO_MAX_BYTES, PERSONAL_VIDEO_SECONDS, PROFILE_PHOTO_MAX_BYTES, uploadPersonalMediaAsset } from '../lib/profilePhoto';
import { fetchUserProfile } from '../lib/supabaseDataService';
import { useTheme } from '../lib/theme';
import { useAuthStore } from '../stores/auth';

const audiences = ['everyone', 'connections', 'selected', 'only_me'] as const;

export default function PersonalMediaScreen() {
  const { kind: param } = useLocalSearchParams<{ kind?: string }>();
  const userId = useAuthStore((state) => state.user?.id);
  const kind = param === 'photo' ? 'photo' : 'status';
  return <Editor key={`${userId}:${kind}`} userId={userId} kind={kind} />;
}

function Editor({ userId, kind }: { userId?: string; kind: MediaKind }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const back = useReturnToOrigin(router, '/(tabs)/profile');
  const token = useAuthStore((state) => state.session?.access_token);
  const defaultAudience = kind === 'status' ? 'connections' : 'everyone';
  const [item, setItem] = useState<PersonalMediaItem | null>(null);
  const [legacyPhoto, setLegacyPhoto] = useState<string>();
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset>();
  const [imageRemoved, setImageRemoved] = useState(false);
  const [text, setText] = useState('');
  const [audience, setAudience] = useState<MediaAudience>(defaultAudience);
  const [selected, setSelected] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pickingMedia, setPickingMedia] = useState(false);
  const saving = useRef(false);
  const mediaPickerOpen = useRef(false);
  const pendingUpload = useRef<{ uri: string; path: string; uploadedAt: number } | undefined>(undefined);
  const title = t(kind === 'photo' ? 'personalMedia.photo' : 'personalMedia.status');
  const dirty = Boolean(asset) || imageRemoved || text !== (item?.text ?? '') ||
    audience !== (item?.audience ?? defaultAudience) ||
    [...selected].sort().join(',') !== [...(item?.selectedIds ?? [])].sort().join(',');
  const allowExit = useUnsavedScreenChanges(!loading && !failed && dirty, busy || pickingMedia);
  const sameAccount = () => useAuthStore.getState().user?.id === userId;
  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    setFailed(false);
    try {
      const [current, profile] = await Promise.all([
        loadPersonalMedia(userId, true),
        kind === 'photo' ? fetchUserProfile(userId) : Promise.resolve(null),
      ]);
      if (useAuthStore.getState().user?.id !== userId) return;
      const found = current[kind];
      setItem(found);
      setImageRemoved(false);
      setText(found?.text ?? '');
      setAudience(found?.audience ?? defaultAudience);
      setSelected(found?.selectedIds ?? []);
      const avatar = profile?.status === 'found' && profile.profile.avatar_url;
      setLegacyPhoto(!found && typeof avatar === 'string' ? avatar : undefined);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [userId, kind, defaultAudience]);

  useEffect(() => {
    void load();
  }, [load]);

  const pickMedia = async (video = false, fromCamera = false) => {
    if (!userId || !sameAccount() || saving.current || mediaPickerOpen.current) return;
    mediaPickerOpen.current = true;
    setPickingMedia(true);
    try {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: video ? ['videos'] : ['images'], allowsEditing: !video && kind === 'photo',
        ...(!video && kind === 'photo' ? { aspect: [1, 1] } : {}), quality: 0.8,
        ...(video ? { videoMaxDuration: PERSONAL_VIDEO_SECONDS[kind] } : {}),
      };
      if (fromCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!sameAccount()) return;
        if (!permission.granted) {
          Alert.alert(t('personalMedia.cameraPermission'), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('personalMedia.cameraSettings'), onPress: () => {
              void Linking.openSettings().catch(() => Alert.alert(t('personalMedia.cameraPermission')));
            } },
          ]);
          return;
        }
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
          ...options,
          cameraType: kind === 'photo' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
          ...(video ? { videoQuality: ImagePicker.UIImagePickerControllerQualityType.Low } : {}),
        })
        : await ImagePicker.launchImageLibraryAsync(options);
      if (!sameAccount() || result.canceled || !result.assets[0]) return;
      const chosen = result.assets[0];
      if (video && ((chosen.fileSize ?? 0) > PERSONAL_VIDEO_MAX_BYTES ||
        (chosen.duration ?? 0) > (PERSONAL_VIDEO_SECONDS[kind] + 0.25) * 1000 ||
        (chosen.mimeType && !['video/mp4', 'video/quicktime'].includes(chosen.mimeType)))) {
        Alert.alert(t('personalMedia.videoLimit', { seconds: PERSONAL_VIDEO_SECONDS[kind] }));
        return;
      }
      if (!video && ((chosen.fileSize ?? 0) > PROFILE_PHOTO_MAX_BYTES ||
        (chosen.mimeType && !['image/jpeg', 'image/png', 'image/webp'].includes(chosen.mimeType)))) {
        Alert.alert(t('editProfile.photoRequirements'));
        return;
      }
      pendingUpload.current = undefined;
      setAsset(chosen);
      setImageRemoved(false);
    } catch {
      if (sameAccount()) {
        Alert.alert(t(fromCamera ? 'personalMedia.cameraUnavailable' : 'editProfile.photoUnavailable'));
      }
    } finally {
      mediaPickerOpen.current = false;
      setPickingMedia(false);
    }
  };

  const save = async () => {
    if (!userId || saving.current || mediaPickerOpen.current || !dirty || !sameAccount()) return;
    if (kind === 'status' && !gateContentAction('create_post')) return;
    saving.current = true;
    setBusy(true);
    try {
      if (asset && (pendingUpload.current?.uri !== asset.uri ||
        Date.now() - pendingUpload.current.uploadedAt >= 45 * 60 * 1000)) {
        const path = await uploadPersonalMediaAsset(userId, kind, asset.uri, asset.mimeType, asset.type === 'video');
        pendingUpload.current = { uri: asset.uri, path, uploadedAt: Date.now() };
      }
      if (!sameAccount()) return;
      await savePersonalMedia(kind, {
        expectedVersion: item?.version ?? null,
        ...(pendingUpload.current ? { path: pendingUpload.current.path } :
          (imageRemoved || (kind === 'status' && !item?.active)) ? { path: null } : {}),
        text: kind === 'status' ? text.trim() : null,
        audience,
        selectedIds: audience === 'selected' ? selected : [],
      });
      pendingUpload.current = undefined;
      allowExit();
      back();
    } catch (error) {
      const message = asset?.type === 'video' && error instanceof ApiError && error.statusCode === 422
        ? t('personalMedia.videoLimit', { seconds: PERSONAL_VIDEO_SECONDS[kind] })
        : t('personalMedia.saveFailed');
      Alert.alert(message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const remove = () => {
    Alert.alert(t('personalMedia.remove'), t('personalMedia.removeConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('personalMedia.remove'), style: 'destructive', onPress: async () => {
        if (saving.current || !sameAccount()) return;
        saving.current = true;
        setBusy(true);
        try {
          await removePersonalMedia(kind, item?.version);
          allowExit();
          back();
        } catch {
          Alert.alert(t('personalMedia.saveFailed'));
        } finally {
          saving.current = false;
          setBusy(false);
        }
      } },
    ]);
  };

  const source = asset ? { uri: asset.uri } : personalMediaImage(imageRemoved ? null : item?.image, token) ??
    (legacyPhoto ? { uri: legacyPhoto } : undefined);
  const video = asset ? (asset.type === 'video' ? { uri: asset.uri } : undefined)
    : personalMediaVideo(imageRemoved ? null : item?.video, token);
  const canSave = dirty && (kind === 'photo' ? Boolean(asset || item?.image) : Boolean(text.trim() || source)) &&
    (audience !== 'selected' || selected.length > 0);

  function action(label: string, onPress: () => void, disabled = false, primary = false, inMediaRow = false) {
    return (
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
        style={[styles.button, inMediaRow && styles.mediaButton, { borderColor: colors.border, backgroundColor: primary ? colors.primary : colors.surface,
          opacity: disabled ? 0.5 : 1 }]}>
        <Text style={{ color: primary ? '#fff' : colors.text, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ headerShown: true, title, headerLeft: () => (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} hitSlop={12}>
          <Ionicons name="chevron-back" color={colors.primary} size={26} />
        </Pressable>
      ), headerRight: () => <DiscoveryGuideButton sourceScreen="personal_media" topic={kind} /> }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {loading ? <ActivityIndicator color={colors.primary} /> : !userId ? (
          action(t('auth.signIn'), () => router.push('/auth/sign-in'))
        ) : failed ? (
          <>
            <Text style={{ color: colors.textSecondary }}>{t('personalMedia.loadFailed')}</Text>
            {action(t('common.retry'), () => void load())}
          </>
        ) : (
          <>
            {kind === 'status' && <Text style={{ color: colors.textSecondary }}>{t('personalMedia.statusHint')}</Text>}
            {video ? <PersonalVideoPlayer key={video.uri} source={video} />
              : source && <Image source={source} style={kind === 'photo' ? styles.photo : styles.statusImage}
                cachePolicy="none" contentFit={kind === 'photo' ? 'cover' : 'contain'} />}
            <View style={styles.mediaOptions}>
              {action(t('personalMedia.takePhoto'), () => void pickMedia(false, true), busy || pickingMedia, false, true)}
              {action(t('personalMedia.recordVideo'), () => void pickMedia(true, true), busy || pickingMedia, false, true)}
              {action(t(source && !video ? 'personalMedia.changeImage' : 'personalMedia.addImage'), () => void pickMedia(), busy || pickingMedia, false, true)}
              {action(t(video ? 'personalMedia.changeVideo' : 'personalMedia.addVideo'), () => void pickMedia(true), busy || pickingMedia, false, true)}
            </View>
            <Text style={{ color: colors.textSecondary }}>{t('personalMedia.videoLimit', { seconds: PERSONAL_VIDEO_SECONDS[kind] })}</Text>
            {asset && action(t('common.cancel'), () => {
              pendingUpload.current = undefined;
              setAsset(undefined);
            }, busy)}
            {kind === 'status' && !asset && item?.image && !imageRemoved &&
              action(t(item.video ? 'personalMedia.removeVideo' : 'personalMedia.removeImage'), () => setImageRemoved(true), busy)}
            {kind === 'status' && (
              <>
                <WritingKeyboardButton />
                <TextInput value={text} onChangeText={setText} multiline maxLength={280} editable={!busy}
                  accessibilityLabel={t('personalMedia.statusPlaceholder')} placeholder={t('personalMedia.statusPlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]} />
                <Text style={{ color: colors.textSecondary }}>{text.length}/280</Text>
              </>
            )}
            {legacyPhoto && !asset && <Text style={{ color: colors.textSecondary }}>{t('personalMedia.legacyPhoto')}</Text>}
            {action(t('personalMedia.audienceButton', { audience: t(`personalMedia.audience.${audience}`) }),
              () => setChoosing(!choosing), busy)}
            {choosing && audiences.map((value) => (
              <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: audience === value }}
                disabled={busy} onPress={() => { setAudience(value); setChoosing(false); }}
                style={[styles.choice, { borderColor: colors.border }]}>
                <Ionicons name={audience === value ? 'radio-button-on' : 'radio-button-off'} color={colors.primary} size={22} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{t(`personalMedia.audience.${value}`)}</Text>
                  <Text style={{ color: colors.textSecondary }}>{t(`personalMedia.audienceHint.${value}`)}</Text>
                </View>
              </Pressable>
            ))}
            {audience === 'selected' && <ConnectionPicker selected={selected} onChange={setSelected} disabled={busy} />}
            {action(t(kind === 'status' ? 'personalMedia.publish' : 'common.save'),
              () => void save(), busy || pickingMedia || !canSave, true)}
            {(item?.active || legacyPhoto) && action(t('personalMedia.remove'), remove, busy)}
            {busy && <ActivityIndicator color={colors.primary} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function ConnectionPicker({ selected, onChange, disabled }: {
  selected: string[]; onChange: (ids: string[]) => void; disabled: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<AudiencePerson[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const revision = useRef(0);
  const search = useCallback(async (offset = 0) => {
    const request = ++revision.current;
    setState('loading');
    try {
      const result = await listMediaConnections(query, offset);
      if (request !== revision.current) return;
      setRows((current) => offset
        ? [...new Map([...current, ...result.people].map((person) => [person.id, person])).values()]
        : result.people);
      setNext(result.next);
      setState('ready');
    } catch {
      if (request === revision.current) setState('error');
    }
  }, [query]);

  useEffect(() => {
    setState('loading');
    setRows([]);
    setNext(null);
    const delay = setTimeout(() => void search(), 250);
    return () => { clearTimeout(delay); revision.current++; };
  }, [search]);

  return (
    <View style={{ gap: 6 }}>
      <TextInput accessibilityLabel={t('personalMedia.findConnections')} placeholder={t('personalMedia.findConnections')}
        placeholderTextColor={colors.textMuted} maxLength={80} value={query} onChangeText={setQuery}
        style={[styles.input, { minHeight: 48, color: colors.text, borderColor: colors.border }]} />
      <Text style={{ color: colors.textSecondary }}>{t('personalMedia.selectedCount', { count: selected.length })}</Text>
      {selected.length > 0 && (
        <Pressable accessibilityRole="button" disabled={disabled} style={styles.choice} onPress={() => onChange([])}>
          <Text style={{ color: colors.primary }}>{t('common.clear')}</Text>
        </Pressable>
      )}
      {rows.map((person) => {
        const checked = selected.includes(person.id);
        return (
          <Pressable key={person.id} accessibilityRole="checkbox" accessibilityState={{ checked }}
            disabled={disabled || (!checked && selected.length >= 25)}
            onPress={() => onChange(checked ? selected.filter((id) => id !== person.id) : [...selected, person.id])}
            style={[styles.choice, { borderColor: colors.border }]}>
            <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={colors.primary} />
            <Text style={{ color: colors.text, flex: 1 }}>{person.display_name}</Text>
          </Pressable>
        );
      })}
      {state === 'loading' && <ActivityIndicator color={colors.primary} />}
      {state === 'ready' && !rows.length && <Text style={{ color: colors.textSecondary }}>{t('personalMedia.noConnections')}</Text>}
      {(state === 'error' || (state === 'ready' && next !== null)) && (
        <Pressable accessibilityRole="button" style={styles.choice} onPress={() => void search(state === 'error' ? 0 : next ?? 0)}>
          <Text style={{ color: colors.primary }}>{t(state === 'error' ? 'common.retry' : 'personalMedia.morePeople')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 16, gap: 12 },
  button: { borderWidth: 1, borderRadius: 12, minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, padding: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 100, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  photo: { alignSelf: 'center', width: 110, height: 110, borderRadius: 55 },
  statusImage: { width: '100%', aspectRatio: 1.35, borderRadius: 12 },
  mediaOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mediaButton: { flexGrow: 1, flexBasis: '45%', minWidth: 0 },
});
