import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import DiscoveryHubSheet from '../components/DiscoveryHubSheet';
import { SCREEN_GUIDES } from '../lib/discoveryCatalog';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: any, opts: any) => {
      const titles: Record<string, string> = {
        'discovery.guides.map.title': 'Map Discovery Guide',
        'discovery.guides.map.purpose': 'Navigate constituencies across India',
        'discovery.guides.explore.title': 'Explore Search Guide',
        'discovery.guides.explore.purpose': 'Search and filter legislative assemblies',
      };
      return titles[key] || opts?.defaultValue || key;
    },
    i18n: { language: 'en' },
  }),
}));

describe('Screen Guidance Integration', () => {
  it('renders Map guidance when sourceScreen is map', () => {
    render(
      <DiscoveryHubSheet
        visible={true}
        onClose={jest.fn()}
        sourceScreen="map"
        initialSection="guide"
      />,
    );

    expect(screen.getByText('Map Discovery Guide')).toBeTruthy();
    expect(screen.getByText(/Use the map to find your constituency/)).toBeTruthy();
  });

  it('renders Explore guidance when sourceScreen is explore', () => {
    render(
      <DiscoveryHubSheet
        visible={true}
        onClose={jest.fn()}
        sourceScreen="explore"
        initialSection="guide"
      />,
    );

    expect(screen.getByText('Explore Search Guide')).toBeTruthy();
    expect(screen.getByText(/Browse constituencies and open the related profiles/)).toBeTruthy();
  });

  it('verifies all screen guides specify valid verified routes', () => {
    const keys = Object.keys(SCREEN_GUIDES);
    expect(keys.length).toBeGreaterThanOrEqual(25);

    for (const key of keys) {
      const entry = SCREEN_GUIDES[key];
      expect(entry.verifiedRoute.startsWith('/')).toBe(true);
      expect(entry.topics.length).toBeGreaterThan(0);
    }
  });

  it('opens the active Civic Metrics section and switches to another topic in place', () => {
    render(
      <DiscoveryHubSheet
        visible
        onClose={jest.fn()}
        sourceScreen="civic-metrics"
        topic="hearings"
      />,
    );
    expect(screen.getByText(/Switch between upcoming hearings/)).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'discoveryGuide.topics, Hearings' }));
    fireEvent.press(screen.getByRole('button', { name: 'RTI' }));
    expect(screen.getByText(/identify the right public authority/)).toBeOnTheScreen();
  });

  it('shows and opens a result found only in help and never silently switches to Map for unknown screens', () => {
    render(<DiscoveryHubSheet visible onClose={jest.fn()} sourceScreen="unrecognized" />);
    expect(screen.getByText('Feature Directory')).toBeOnTheScreen();
    expect(screen.queryByText('Current Screen')).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: 'Search' }));
    fireEvent.changeText(
      screen.getByPlaceholderText('Search features, goals, or help...'),
      'original video',
    );
    fireEvent.press(screen.getByRole('button', { name: /Upload an original video/ }));
    expect(screen.getByText(/choose a supported video from your device/)).toBeOnTheScreen();
    expect(screen.queryByText('Current Screen')).toBeNull();
  });
});
