import { render, screen } from '@testing-library/react-native';
import CampaignAds from '../components/campaign/CampaignAds';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../stores/campaign', () => ({
  useCampaignStore: require('zustand').create(() => ({
    campaigns: [],
    selectedCampaignId: null,
    ads: [],
  })),
}));

it('renders Ads when the account has no campaign without repeatedly updating', () => {
  render(<CampaignAds />);
  expect(screen.getByText('campaignManager.adDraftsTitle')).toBeOnTheScreen();
  expect(screen.getAllByText('campaignManager.noCampaignForAds').length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: 'campaignManager.createAdDraft' })).toBeDisabled();
});
