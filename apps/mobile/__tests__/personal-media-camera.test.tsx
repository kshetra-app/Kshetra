import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import PersonalMediaScreen from '../app/personal-media';
import { savePersonalMedia } from '../lib/personalMedia';
import { uploadPersonalMediaAsset } from '../lib/profilePhoto';

let mockKind: 'photo' | 'status';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ kind: mockKind }),
  useRouter: () => ({}),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({
  CameraType: { front: 'front', back: 'back' },
  UIImagePickerControllerQualityType: { Low: 2 },
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));
jest.mock('../components/DiscoveryGuideButton', () => ({ DiscoveryGuideButton: () => null }));
jest.mock('../components/PersonalVideoPlayer', () => () => null);
jest.mock('../components/WritingTools', () => ({ WritingKeyboardButton: () => null }));
jest.mock('../lib/api', () => ({ ApiError: Error }));
jest.mock('../lib/contentAccountability', () => ({ gateContentAction: () => true }));
jest.mock('../lib/draftNavigation', () => ({ useUnsavedScreenChanges: () => jest.fn() }));
jest.mock('../lib/navigation', () => ({ useReturnToOrigin: () => jest.fn() }));
jest.mock('../lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../lib/personalMedia', () => ({
  loadPersonalMedia: jest.fn().mockResolvedValue({ photo: null, status: null }),
  personalMediaImage: () => null,
  personalMediaVideo: () => null,
  savePersonalMedia: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/profilePhoto', () => ({
  PROFILE_PHOTO_MAX_BYTES: 5 * 1024 * 1024,
  PERSONAL_VIDEO_MAX_BYTES: 12 * 1024 * 1024,
  PERSONAL_VIDEO_SECONDS: { photo: 15, status: 60 },
  uploadPersonalMediaAsset: jest.fn().mockResolvedValue('member/captured-media'),
}));
jest.mock('../lib/supabaseDataService', () => ({
  fetchUserProfile: jest.fn().mockResolvedValue({ status: 'found', profile: {} }),
}));
jest.mock('../stores/auth', () => {
  const state = { user: { id: 'member' }, session: null };
  return { useAuthStore: Object.assign((select: (s: typeof state) => unknown) => select(state), {
    getState: () => state,
  }) };
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({
    granted: true, canAskAgain: true, expires: 'never', status: 'granted',
  } as Awaited<ReturnType<typeof ImagePicker.requestCameraPermissionsAsync>>);
});

it.each([
  ['photo', false, 'front', 'personalMedia.takePhoto', 'common.save', 'everyone'],
  ['status', true, 'back', 'personalMedia.recordVideo', 'personalMedia.publish', 'connections'],
] as const)('previews and saves captured media through the existing %s editor', async (
  kind, video, cameraType, captureAction, saveAction, audience,
) => {
  mockKind = kind;
  const mimeType = video ? 'video/mp4' : 'image/jpeg';
  jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///captured', type: video ? 'video' : 'image', width: 400, height: 400, mimeType }],
  });

  render(<PersonalMediaScreen />);
  fireEvent.press(await screen.findByRole('button', { name: captureAction }));
  await waitFor(() => expect(screen.getByRole('button', { name: saveAction })).toBeEnabled());
  expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({
    cameraType,
    mediaTypes: [video ? 'videos' : 'images'],
    ...(video ? { videoMaxDuration: 60 } : { allowsEditing: true, aspect: [1, 1] }),
  }));
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  expect(uploadPersonalMediaAsset).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole('button', { name: saveAction }));
  await waitFor(() => expect(savePersonalMedia).toHaveBeenCalledWith(kind, expect.objectContaining({
    path: 'member/captured-media', audience,
  })));
  expect(uploadPersonalMediaAsset).toHaveBeenCalledWith('member', kind, 'file:///captured', mimeType, video);
});

it('keeps the editor usable when camera permission is denied', async () => {
  mockKind = 'photo';
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValueOnce({
    granted: false, canAskAgain: false, expires: 'never', status: 'denied',
  } as Awaited<ReturnType<typeof ImagePicker.requestCameraPermissionsAsync>>);
  try {
    render(<PersonalMediaScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'personalMedia.takePhoto' }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith(
      'personalMedia.cameraPermission', undefined, expect.arrayContaining([
        expect.objectContaining({ text: 'personalMedia.cameraSettings' }),
      ]),
    ));
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'personalMedia.addImage' })).toBeEnabled();
  } finally {
    alert.mockRestore();
  }
});
