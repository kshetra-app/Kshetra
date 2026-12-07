import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import CreateCampaignModal from '../components/campaign/CreateCampaignModal';

const mockCreateCampaign = jest.fn().mockResolvedValue(undefined);

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en-US' } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 24 }),
}));
jest.mock('../lib/theme', () => ({ useTheme: () => ({ colors: {}, isDark: false }) }));
jest.mock('../stores/campaign', () => ({
  useCampaignStore: (select: (state: { createCampaign: typeof mockCreateCampaign }) => unknown) =>
    select({ createCampaign: mockCreateCampaign }),
}));

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 1, 12) });
  mockCreateCampaign.mockClear();
});

afterEach(() => jest.useRealTimers());

it('preserves the form and saves calendar selections as date-only values across a year boundary', async () => {
  const onClose = jest.fn();
  const onCreated = jest.fn();
  render(<CreateCampaignModal visible onClose={onClose} onCreated={onCreated} />);
  fireEvent.changeText(screen.getByPlaceholderText('campaignManager.campaignNamePlaceholder'), 'Ward meeting');
  fireEvent.changeText(screen.getByPlaceholderText('screenLabels.localBodies.ts'), 'ts');
  fireEvent.press(button(/^campaignManager.startDate,/));
  fireEvent.press(button('Monday, December 28, 2026'));
  fireEvent.press(button(/^campaignManager.endDate,/));
  expect(button('Sunday, December 27, 2026')).toBeDisabled();
  fireEvent.press(button('January 2027'));
  fireEvent.press(button('Saturday, January 2, 2027'));
  expect(screen.getByDisplayValue('Ward meeting')).toBeOnTheScreen();

  await act(async () => fireEvent.press(button('campaignManager.saveCampaignDraft')));
  expect(mockCreateCampaign).toHaveBeenCalledWith(expect.objectContaining({
    name: 'Ward meeting',
    stateCode: 'TS',
    startDate: '2026-12-28',
    endDate: '2027-01-02',
  }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onCreated).toHaveBeenCalledTimes(1);
});

it('returns from the calendar without changing dates and clears a newly invalid end date', () => {
  const onClose = jest.fn();
  render(<CreateCampaignModal visible onClose={onClose} onCreated={jest.fn()} />);
  fireEvent.press(button(/^campaignManager.startDate,/));
  fireEvent.press(button('Monday, December 28, 2026'));
  fireEvent.press(button(/^campaignManager.endDate,/));
  fireEvent.press(button('Tuesday, December 29, 2026'));
  fireEvent.press(button(/^campaignManager.startDate,/));
  fireEvent.press(button('common.back'));
  expect(onClose).not.toHaveBeenCalled();
  expect(button('campaignManager.endDate, Dec 29, 2026')).toBeOnTheScreen();
  fireEvent.press(button(/^campaignManager.startDate,/));
  fireEvent.press(button('Wednesday, December 30, 2026'));
  expect(button('campaignManager.endDate, common.select')).toBeOnTheScreen();
});

it('keeps edits when cancelling the discard prompt and closes only after confirmation', () => {
  const onClose = jest.fn();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    render(<CreateCampaignModal visible onClose={onClose} onCreated={jest.fn()} />);
    fireEvent.changeText(screen.getByPlaceholderText('campaignManager.campaignNamePlaceholder'), 'Ward meeting');

    fireEvent.press(button('common.close'));
    expect(onClose).not.toHaveBeenCalled();
    alert.mock.calls.at(-1)?.[2]?.find((action) => action.text === 'draftNavigation.keepEditing')?.onPress?.();
    expect(screen.getByDisplayValue('Ward meeting')).toBeOnTheScreen();

    fireEvent.press(button('common.close'));
    alert.mock.calls.at(-1)?.[2]?.find((action) => action.text === 'draftNavigation.discard')?.onPress?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockCreateCampaign).not.toHaveBeenCalled();
  } finally {
    alert.mockRestore();
  }
});
