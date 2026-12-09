import { useState } from 'react';
import { TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ChoiceMenu } from '../components/CompactToolbar';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));

const options = [
  { value: 'national', label: 'National' },
  { value: 'constituency', label: 'My constituency', disabled: true },
  { value: 'TS', label: 'తెలంగాణ' },
];

function RegionMenu({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('national');
  return (
    <ChoiceMenu
      label="Location"
      value={value}
      onChange={(nextValue: string) => {
        setValue(nextValue);
        onChange(nextValue);
      }}
      searchable
      options={options}
    />
  );
}

it('shows the active choice, lets users find a regional label, and closes after selection', () => {
  const onChange = jest.fn();
  render(<RegionMenu onChange={onChange} />);
  fireEvent.press(screen.getByRole('button', { name: 'Location, National' }));
  expect(screen.getByRole('button', { name: 'National', selected: true })).toBeOnTheScreen();

  act(() => screen.UNSAFE_getByType(TextInput).props.onChangeText('తెలం'));
  expect(screen.UNSAFE_getByType(TextInput).props.value).toBe('తెలం');
  expect(screen.queryByRole('button', { name: 'My constituency' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'తెలంగాణ' }));

  expect(onChange).toHaveBeenCalledWith('TS');
  expect(screen.queryByLabelText('common.search')).toBeNull();
  expect(screen.getByRole('button', { name: 'Location, తెలంగాణ' })).toBeOnTheScreen();
  expect(screen.getByText('తెలంగాణ')).toHaveProp('numberOfLines', 1);
}, 20_000);

it('keeps unavailable choices inactive and dismisses without changing the selection', () => {
  const onChange = jest.fn();
  render(<RegionMenu onChange={onChange} />);
  fireEvent.press(screen.getByRole('button', { name: 'Location, National' }));
  const unavailable = screen.getByRole('button', { name: 'My constituency' });
  expect(unavailable).toBeDisabled();
  fireEvent.press(unavailable);
  fireEvent.press(screen.getByRole('button', { name: 'common.close' }));

  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Location, National' })).toBeOnTheScreen();
});
