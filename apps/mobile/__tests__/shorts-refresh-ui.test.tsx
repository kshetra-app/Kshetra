import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FlatList } from 'react-native';
import ShortsScreen from '../app/(tabs)/shorts';
import type { PoliticalShort } from '../data/politicalShortsData';
import { fetchShorts } from '../lib/supabaseDataService';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({}),
  useRouter: () => ({}),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../lib/environment', () => ({ IS_LIVE_ENVIRONMENT: true }));
jest.mock('../lib/constants', () => ({ API_BASE_URL: 'https://poligram.example' }));
jest.mock('../lib/useCommunityGeography', () => ({
  useCommunityGeography: () => ({ stateCode: 'TS', scope: 'state' }),
}));
jest.mock('../lib/storage', () => ({
  mmkvStorage: { getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('../lib/offlineSync', () => ({ enqueue: jest.fn() }));
jest.mock('../lib/supabaseDataService', () => ({ fetchShorts: jest.fn() }));
jest.mock('../stores/auth', () => ({
  useAuthStore: (select: (state: { initialized: boolean }) => unknown) => select({ initialized: true }),
}));
jest.mock('../components/CommunityGeographySelector', () => () => null);
jest.mock('../components/DiscoveryGuideButton', () => ({ DiscoveryGuideButton: () => null }));
jest.mock('../components/ShortsPlayerModal', () => () => null);
jest.mock('../components/ComposeSheet', () => () => null);
jest.mock('../components/CompactToolbar', () => ({
  ChoiceMenu: () => null,
  CompactToolbar: () => null,
  ToolbarButton: () => null,
}));

it('shows a newly approved Short after refreshing the open Telangana list', async () => {
  const short: PoliticalShort = {
    id: 'approved-short',
    title: 'A newly approved Short',
    description: 'A community update',
    channelName: 'Verified contributor',
    channelVerified: true,
    stateCode: 'TS',
    stateName: 'Telangana',
    constituencyId: 'TS-AC-67',
    districtName: 'Hyderabad',
    hashtags: [],
    viewCount: 0,
    likeCount: 0,
    commentCount: 0,
    duration: 8,
    createdAt: new Date().toISOString(),
    videoUrl: 'https://example.com/approved-short.mp4',
    visibilityLevel: 'state',
    uploadedBy: 'verified-contributor',
    gradientColors: ['#0F2027', '#203A43'],
    stateAccent: '#4F8EF7',
  };
  const fetch = jest.mocked(fetchShorts);
  fetch.mockResolvedValueOnce([]);
  render(<ShortsScreen hideHeader />);
  await act(async () => {});
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(short.title)).toBeNull();

  let resolveRefresh!: (items: PoliticalShort[]) => void;
  fetch.mockReturnValueOnce(new Promise((resolve) => { resolveRefresh = resolve; }));
  fireEvent(screen.UNSAFE_getByType(FlatList), 'refresh');
  expect(screen.UNSAFE_getByType(FlatList).props.refreshing).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenLastCalledWith('TS', 'recent', 0, expect.any(Number));

  await act(async () => { resolveRefresh([short]); });
  expect(screen.getByText(short.title)).toBeOnTheScreen();
  expect(screen.UNSAFE_getByType(require('expo-image').Image).props.source).toBe(
    'https://poligram.example/api/v1/shorts/approved-short/thumbnail',
  );
  expect(screen.UNSAFE_getByType(FlatList).props.refreshing).toBe(false);
}, 20_000);
