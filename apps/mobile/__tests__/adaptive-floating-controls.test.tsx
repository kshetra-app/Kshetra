import React from 'react';
import { Animated } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import AdaptiveFloatingControls from '../components/AdaptiveFloatingControls';
import mockTelugu from '../i18n/locales/te';

let mockLanguage = 'en';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => {
      if (mockLanguage === 'te' && key === 'mapExtended.view3D') return mockTelugu.mapExtended?.view3D;
      return opts?.defaultValue || key;
    },
    i18n: { language: mockLanguage },
  }),
}));

jest.mock('../lib/haptics', () => ({
  tapLight: jest.fn(),
  selectionChanged: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));

describe('<AdaptiveFloatingControls /> Component Behavioral Specs', () => {
  afterEach(() => { mockLanguage = 'en'; jest.restoreAllMocks(); });

  const defaultProps = {
    stateCode: 'IN',
    selectedConstituency: null,
    mapCompareActive: false,
    focusedDistrict: '',
    is3DMode: false,
    locating: false,
    isImmersive: false,
    onOpenSearch: jest.fn(),
    onOpenCompare: jest.fn(),
    onReset: jest.fn(),
    onToggle3D: jest.fn(),
    onToggleDistrict: jest.fn(),
    onOpenDelimitation: jest.fn(),
    onLocateMe: jest.fn(),
  };

  it('keeps the full state toolbar inside the measured map when the tab bar returns', () => {
    const move = jest.spyOn(Animated.ValueXY.prototype, 'setValue');
    const props = { ...defaultProps, initialY: 170, frameSize: { width: 320, height: 560 } };
    const { rerender } = render(<AdaptiveFloatingControls {...props} />);
    rerender(<AdaptiveFloatingControls {...props} stateCode="TS" />);
    const rail = () => screen.getByTestId('map-floating-controls');
    rail().props.onLayout( { nativeEvent: { layout: { width: 66, height: 410 } } });
    expect(move).toHaveBeenCalledWith({ x: 244, y: 142 });
    rerender(<AdaptiveFloatingControls {...props} stateCode="TS" frameSize={{ width: 300, height: 500 }} />);
    expect(move).toHaveBeenCalledWith({ x: 224, y: 82 });
  });

  it('renders only 3D View and Locate on National Overview (IN) to prevent map obstruction', () => {
    render(<AdaptiveFloatingControls {...defaultProps} stateCode="IN" />);

    // 3D View and Locate should be present
    expect(screen.getByText('3D View')).toBeTruthy();
    expect(screen.getByText('Locate')).toBeTruthy();

    // Constituency-level controls should NOT be visible on national overview
    expect(screen.queryByText('common.search')).toBeNull();
    expect(screen.queryByText('Compare')).toBeNull();
    expect(screen.queryByText('District')).toBeNull();
    expect(screen.queryByText('delimitationProposal.seats')).toBeNull();
    expect(screen.queryByText('Reset')).toBeNull();
  });

  it('renders full suite of controls on state overview (e.g. TS / AP)', () => {
    render(<AdaptiveFloatingControls {...defaultProps} stateCode="TS" />);

    expect(screen.getByText('common.search')).toBeTruthy();
    expect(screen.getByText('Compare')).toBeTruthy();
    expect(screen.getByText('Reset')).toBeTruthy();
    expect(screen.getByText('3D View')).toBeTruthy();
    expect(screen.getByText('delimitationProposal.seats')).toBeTruthy();
    expect(screen.getByText('Locate')).toBeTruthy();
  });

  it('keeps the map unobstructed on selection and shows District control when expanded', () => {
    render(
      <AdaptiveFloatingControls
        {...defaultProps}
        stateCode="TS"
        selectedConstituency={{ acNo: 81, name: 'Nagarkurnool', district: 'Nagarkurnool' }}
      />
    );

    const expandControls = screen.getByLabelText('Expand Controls');
    expect(expandControls).toBeTruthy();
    fireEvent.press(expandControls);
    expect(screen.getByText('District')).toBeTruthy();
  });

  it('opens the state seat comparison from the map', () => {
    const onOpenDelimitation = jest.fn();
    render(<AdaptiveFloatingControls {...defaultProps} stateCode="TS" onOpenDelimitation={onOpenDelimitation} />);

    fireEvent.press(screen.getByRole('button', { name: 'delimitationProposal.seats' }));
    expect(onOpenDelimitation).toHaveBeenCalledTimes(1);
  });

  it('shows glowing reset button when 3D mode is active on National Overview', () => {
    render(<AdaptiveFloatingControls {...defaultProps} stateCode="IN" is3DMode={true} />);

    expect(screen.getByText('3D on')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '3D', selected: true })).toBeOnTheScreen();
    expect(screen.getByText('Reset')).toBeTruthy();
  });

  it('uses the Telugu label for the 3D view control', () => {
    mockLanguage = 'te';
    render(<AdaptiveFloatingControls {...defaultProps} />);
    expect(screen.getByText(mockTelugu.mapExtended!.view3D!)).toBeOnTheScreen();
    expect(screen.queryByText('3D View')).toBeNull();
  });

  it('triggers onToggle3D when 3D button is pressed', () => {
    const onToggle3D = jest.fn();
    render(<AdaptiveFloatingControls {...defaultProps} onToggle3D={onToggle3D} />);

    const button3D = screen.getByText('3D View');
    fireEvent.press(button3D);
    expect(onToggle3D).toHaveBeenCalled();
  });

  it('triggers onLocateMe when Locate button is pressed', () => {
    const onLocateMe = jest.fn();
    render(<AdaptiveFloatingControls {...defaultProps} onLocateMe={onLocateMe} />);

    const locateBtn = screen.getByText('Locate');
    fireEvent.press(locateBtn);
    expect(onLocateMe).toHaveBeenCalled();
  });

  it('can toggle minimize to collapse into a single beacon and expand back', () => {
    render(<AdaptiveFloatingControls {...defaultProps} stateCode="IN" />);

    // Initially expanded
    expect(screen.getByText('3D View')).toBeTruthy();

    // Minimize via drag handle
    const minimizePill = screen.getByLabelText('Minimize Controls');
    fireEvent.press(minimizePill);

    // After minimize, 3D View text is hidden
    expect(screen.queryByText('3D View')).toBeNull();
    const expandBtn = screen.getByLabelText('Expand Controls');
    expect(expandBtn).toBeTruthy();

    // Expand again
    fireEvent.press(expandBtn);
    expect(screen.getByText('3D View')).toBeTruthy();
  });
});
