import { fireEvent, render, screen } from '@testing-library/react-native';
import CompareSheet from '../components/CompareSheet';
import { apiClient } from '../lib/api';
import { fetchHistoricalPodiumForConstituency } from '../lib/historicalPodiumStore';
import type { UnifiedConstituency } from '../lib/stateDataAdapter';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en-IN' } }),
}));
jest.mock('../lib/constants', () => ({ getPartyColor: () => '#2459A8' }));
jest.mock('../lib/stateTranslations', () => ({
  getLocalizedConstituencyName: (_number: number, _state: string, name: string) => name,
}));
jest.mock('../lib/api', () => ({ apiClient: { constituencies: { getConstituency: jest.fn() } } }));
jest.mock('../lib/historicalPodiumStore', () => ({
  fetchHistoricalPodiumForConstituency: jest.fn(),
  getLocalizedCandidateName: (name: string) => name,
}));

const first = { acNo: 1, name: 'Sirpur', district: 'Kumuram Bheem Asifabad' } as UnifiedConstituency;
const second = { acNo: 89, name: 'Huzurnagar', district: 'Suryapet' } as UnifiedConstituency;
const seatFor = (number: number | string) => number === 1 ? first : second;

it('searches independently on each side and compares canonical recorded results', async () => {
  jest.mocked(apiClient.constituencies.getConstituency).mockImplementation(async (_state, number) => ({
    id: 'TS-AC-' + number,
    acNo: Number(number),
    name: seatFor(number).name,
    district: seatFor(number).district,
    stateCode: 'TS',
    reservationStatus: 'GEN',
    currentMLA: number === 1 ? 'Current Sirpur member' : 'Current Huzurnagar member',
    currentParty: number === 1 ? 'BJP' : 'INC',
  }));
  jest.mocked(fetchHistoricalPodiumForConstituency).mockImplementation(async (_state, number) => [{
    year: 2023,
    constituencyName: seatFor(number).name,
    winner: { name: 'Election winner', party: number === 1 ? 'BJP' : 'INC', votes: number === 1 ? 63702 : 116707 },
    marginWinnerToRunnerUp1: number === 1 ? 3088 : 44888,
    firstRunnerUp: null,
    secondRunnerUp: null,
  }]);

  render(<CompareSheet stateCode="TS" constituencies={[first, second]} visible onClose={jest.fn()} />);
  fireEvent.press(screen.getByRole('button', { name: 'compare.selectA' }));
  fireEvent.changeText(screen.getByPlaceholderText('screenLabels.CompareSheet.search'), 'Sirp');
  fireEvent.press(screen.getByRole('button', { name: 'compare.selectB' }));
  expect(screen.getByRole('button', { name: 'Huzurnagar' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Huzurnagar' }));
  fireEvent.press(screen.getByRole('button', { name: 'compare.selectA' }));
  expect(screen.queryByRole('button', { name: 'Huzurnagar' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Sirpur' }));

  expect(await screen.findByText('63,702')).toBeOnTheScreen();
  expect(screen.getByText('1,16,707')).toBeOnTheScreen();
  expect(screen.getByText('3,088')).toBeOnTheScreen();
  expect(screen.getByText('Current Sirpur member · BJP')).toBeOnTheScreen();
  expect(apiClient.constituencies.getConstituency).toHaveBeenCalledWith('TS', 89);
});
