import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import ContentTranslation from '../components/ContentTranslation';

const mockTranslate = jest.fn();
let mockLanguage = 'en';

jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    supportsLanguage: (language: string) => ['en', 'te'].includes(language),
    translate: (...args: unknown[]) => mockTranslate(...args),
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: mockLanguage } }),
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({ colors: { text: '#000000' }, isDark: false }),
}));

beforeEach(() => {
  mockTranslate.mockReset();
  mockLanguage = 'en';
});

const original = 'మన ఊరి గ్రంథాలయం ఈరోజు తెరిచి ఉంది.';
const translation = 'Our village library is open today.';

function renderMessage() {
  return render(
    <>
      <Text>{original}</Text>
      <ContentTranslation text={original} sourceHint="te" />
    </>,
  );
}

it('translates only on request and preserves access to the original text', async () => {
  mockTranslate.mockResolvedValue(translation);
  renderMessage();

  expect(mockTranslate).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'contentTranslation.translate' }));
  expect(await screen.findByText(translation)).toBeTruthy();
  expect(mockTranslate).toHaveBeenCalledWith(original, 'te', 'en');
  expect(screen.getByText(original)).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'contentTranslation.showOriginal' }));
  expect(screen.queryByText(translation)).toBeNull();
  expect(screen.getByText(original)).toBeTruthy();
});

it('retains original text when the device cannot translate it', async () => {
  mockTranslate.mockRejectedValue(new Error('model download failed'));
  renderMessage();

  fireEvent.press(screen.getByRole('button', { name: 'contentTranslation.translate' }));
  expect(await screen.findByText('contentTranslation.unavailable')).toBeTruthy();
  expect(screen.getByText(original)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'contentTranslation.translate' })).toBeTruthy();
});

it('shows only the original in an unsupported app language', () => {
  mockLanguage = 'ml';
  renderMessage();

  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText(original)).toBeTruthy();
  expect(mockTranslate).not.toHaveBeenCalled();
});
