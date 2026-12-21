import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { LokSabhaResults } from '../components/LokSabhaResults';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key:string) => key, i18n:{language:'en'}}),
}));
jest.mock('../components/ControlTour', () => require('react-native'));
jest.mock('../lib/constants', () => ({API_BASE_URL:'https://example.test'}));
jest.mock('../lib/theme', () => ({useTheme:()=>({colors:{}})}));
const original = global.fetch;
afterEach(()=>{global.fetch=original;jest.restoreAllMocks();});

it('changes year, searches candidates, and opens the selected year’s original report',async()=>{
  const archive = require('../../../data/historical/lok-sabha-results.json');
  const open = jest.spyOn(Linking,'openURL').mockResolvedValue(true);
  global.fetch=jest.fn(async(url: unknown)=> {
    const year=Number(String(url).split('/').at(-2));
    return {ok:true,json:async()=>({...archive[year],year,years:[2024,1999]})} as Response;
  });
  render(<LokSabhaResults/>);
  await screen.findByText('1999');
  const input=screen.getByPlaceholderText('parliament.searchLokSabhaByMember');
  fireEvent.changeText(input,'Surat Dalal');
  expect(await screen.findByText('electionArchive.unopposed')).toBeTruthy();
  fireEvent.press(screen.getByText('1999'));
  await screen.findByText('common.noResults');
  fireEvent.changeText(input,'Srikakulam Yerrannaidu');
  expect(await screen.findByText('SRIKAKULAM')).toBeTruthy();
  fireEvent.press(screen.getByRole('link'));
  expect(open).toHaveBeenCalledWith(archive[1999].sources[0]+'#page=166');
});

it('offers retry when the report cannot load',async()=>{
  global.fetch=jest.fn().mockRejectedValue(new Error('offline'));
  render(<LokSabhaResults/>);
  fireEvent.press(await screen.findByText('electionArchive.retry'));
  expect(await screen.findByText('electionArchive.retry')).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});
