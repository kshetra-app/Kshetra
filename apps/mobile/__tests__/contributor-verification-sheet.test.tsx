import { act, fireEvent, render, screen } from '@testing-library/react-native';
import KYCVerificationSheet from '../components/KYCVerificationSheet';
import { useContributorVerificationStore } from '../stores/contributorVerification';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../components/DiscoveryGuideButton', () => ({ DiscoveryGuideHint: () => null }));
jest.mock('../lib/contentAccountability', () => ({ submitKYC: jest.fn() }));
jest.mock('../stores/auth', () => ({
  useAuthStore: (select: (state: { user: { id: string } }) => unknown) =>
    select({ user: { id: 'member' } }),
}));

it('replaces the verification form with a dismissible receipt for the saved pending record', () => {
  const store = useContributorVerificationStore.getState();
  store.setOwnerUserId('member');
  store.clearServerStatus('member');
  store.setShowKYCSheet(true);
  const view = render(<KYCVerificationSheet />);
  try {
    expect(screen.getByText('kycSheet.whyNeeded')).toBeOnTheScreen();

    act(() => store.setKYCRecord({
      id: 'review',
      userId: 'member',
      status: 'pending',
      verifiedAt: null,
      rejectionReason: null,
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    }));
    expect(screen.queryByText('kycSheet.whyNeeded')).toBeNull();
    expect(screen.getByText('kycSheet.pendingReviewMsg')).toBeOnTheScreen();
    const done = screen.getByRole('button', { name: 'common.done' });
    expect(done).toHaveStyle({ flex: 0, minHeight: 48, width: '100%', maxWidth: 280 });
    fireEvent.press(done);
    expect(useContributorVerificationStore.getState().showKYCSheet).toBe(false);
    expect(useContributorVerificationStore.getState().kycRecord?.status).toBe('pending');
  } finally {
    view.unmount();
    store.setOwnerUserId(null);
  }
});
