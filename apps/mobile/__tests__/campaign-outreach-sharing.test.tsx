import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { shareAsync } from 'expo-sharing';
import { Linking, Share } from 'react-native';
import SimplifiedOutreach, { type OutreachChannel } from '../components/campaign/SimplifiedOutreach';
import { campaignMediaShare } from '../lib/campaignMediaShare';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }),
}));
jest.mock('../lib/theme', () => ({ useTheme: () => ({ colors: {}, isDark: false }) }));
jest.mock('../lib/environment', () => ({ IS_LIVE_ENVIRONMENT: true }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/campaignMediaShare', () => ({
  campaignMediaShare: { share: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../components/campaign/FacebookStagingPublishing', () => ({
  __esModule: true,
  default: ({ campaignId }: { campaignId: string }) => {
    const { Text } = require('react-native');
    return <Text>{campaignId}</Text>;
  },
}));
jest.mock('../stores/campaign', () => ({
  useCampaignStore: require('zustand').create(() => ({
    selectedCampaignId: 'selected-campaign',
    obdBroadcastsAvailable: true,
    obdBroadcastsLoading: false,
    obdBroadcasts: [
      {
        id: 'own',
        campaignId: 'selected-campaign',
        title: 'Previous broadcast',
        status: 'completed',
        totalRecipients: 4,
        totalCostINR: 5,
        answeredCount: 0,
        busyCount: 1,
        unreachableCount: 3,
      },
      {
        id: 'other',
        campaignId: 'other-campaign',
        title: 'Another campaign broadcast',
        status: 'completed',
      },
    ],
  })),
}));

function Composer({ initialChannel = 'chat' }: { initialChannel?: OutreachChannel }) {
  const [channel, setChannel] = useState(initialChannel);
  return <SimplifiedOutreach channel={channel} onChannelChange={setChannel} />;
}

const label = (name: string) => `campaignManager.outreach.${name}`;
const button = (key: string) => screen.getByRole('button', { name: key });

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('validates one international number and opens a prefilled chat only after review', async () => {
  const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  render(<Composer />);
  expect(button(label('review'))).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText(label('message')), 'ప్రజా సమావేశం & update');
  const phone = screen.getByLabelText(label('number'));
  fireEvent.changeText(phone, '5550000123');
  expect(screen.getByText(label('invalidNumber'))).toBeOnTheScreen();
  expect(button(label('review'))).toBeDisabled();
  fireEvent.changeText(phone, '+1 (202) 555-0123');
  fireEvent.press(button(label('review')));
  expect(openUrl).not.toHaveBeenCalled();
  expect(screen.getByText('+12025550123')).toBeOnTheScreen();
  fireEvent.press(button(label('openChat')));
  await waitFor(() => expect(openUrl).toHaveBeenCalledWith(
    `https://wa.me/12025550123?text=${encodeURIComponent('ప్రజా సమావేశం & update')}`,
  ));
});

it('hands the image and caption to the Status share menu together', async () => {
  const shareText = jest.spyOn(Share, 'share');
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///poster.png', width: 400, height: 300, type: 'image', mimeType: 'image/png' }],
  });
  render(<Composer initialChannel="status" />);
  expect(screen.queryByLabelText(label('number'))).toBeNull();
  fireEvent.changeText(screen.getByLabelText(label('message')), 'Meeting reminder');
  fireEvent.press(button('campaignManager.facebookAddMedia'));
  expect(await screen.findByLabelText(label('attachedPhoto'))).toBeOnTheScreen();
  fireEvent.press(button(label('review')));
  expect(screen.getByText('Meeting reminder')).toBeOnTheScreen();
  fireEvent.press(button(label('openShare')));
  await waitFor(() => expect(campaignMediaShare?.share).toHaveBeenCalledWith(
    'file:///poster.png', 'image/png', 'Meeting reminder',
  ));
  expect(shareAsync).not.toHaveBeenCalled();
  expect(shareText).not.toHaveBeenCalled();
  await waitFor(() => expect(button('common.edit')).toBeEnabled());
  fireEvent.press(button('common.edit'));
  expect(screen.getByDisplayValue('Meeting reminder')).toBeOnTheScreen();
  expect(screen.getByLabelText(label('attachedPhoto'))).toBeOnTheScreen();
});

it('keeps a video and its message together when opening a chat share', async () => {
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///clip.mp4', width: 400, height: 300, type: 'video' }],
  });
  render(<Composer />);
  fireEvent.changeText(screen.getByLabelText(label('message')), 'Meeting video');
  fireEvent.press(button('campaignManager.facebookAddMedia'));
  await screen.findByRole('button', { name: label('replaceMedia') });
  fireEvent.press(button(label('review')));
  fireEvent.press(button(label('openShare')));
  await waitFor(() => expect(campaignMediaShare?.share).toHaveBeenCalledWith(
    'file:///clip.mp4', 'video/*', 'Meeting video',
  ));
  expect(shareAsync).not.toHaveBeenCalled();
});

it('opens device sharing for text when no particular WhatsApp recipient is specified', async () => {
  const shareText = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction });
  render(<Composer />);
  fireEvent.changeText(screen.getByLabelText(label('message')), 'A draft message');
  fireEvent.press(button(label('review')));
  fireEvent.press(button(label('openShare')));
  await waitFor(() => expect(shareText).toHaveBeenCalledWith({ message: 'A draft message' }));
  expect(screen.getByText(label('chatHandoff'))).toBeOnTheScreen();
});

it('uses the saved campaign for Facebook and shows only its recorded voice history', () => {
  const facebook = render(<Composer initialChannel="facebook" />);
  expect(screen.getByText('selected-campaign')).toBeOnTheScreen();
  facebook.unmount();
  render(<Composer initialChannel="voice" />);
  expect(screen.getByText(label('voiceUnavailable'))).toBeOnTheScreen();
  expect(screen.getByText('Previous broadcast')).toBeOnTheScreen();
  expect(screen.queryByText('Another campaign broadcast')).toBeNull();
  expect(screen.queryByRole('button', { name: 'campaignManager.dispatchNow' })).toBeNull();
});
