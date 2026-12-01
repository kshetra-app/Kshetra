import {
  DISCOVERY_GOALS,
  FEATURE_DIRECTORY,
  SCREEN_GUIDES,
  getDiscoveryGuide,
  getMoreMenuSections,
  guideEntryRoute,
  isArchivedDiscoveryRoute,
  searchDiscoveryCatalog,
} from '../lib/discoveryCatalog';

describe('Discovery Catalog Specification Compliance', () => {
  it('defines exactly the 6 approved user goals', () => {
    expect(DISCOVERY_GOALS).toHaveLength(6);
    const ids = DISCOVERY_GOALS.map((g) => g.id);
    expect(ids).toEqual([
      'understand_my_area',
      'find_representatives',
      'stay_informed',
      'participate_community',
      'understand_elections',
      'leadership_journey',
    ]);
  });

  it('guarantees unique IDs across feature directory and goals', () => {
    const goalIds = new Set(DISCOVERY_GOALS.map((g) => g.id));
    expect(goalIds.size).toBe(DISCOVERY_GOALS.length);

    const featureIds = new Set(FEATURE_DIRECTORY.map((f) => f.id));
    expect(featureIds.size).toBe(FEATURE_DIRECTORY.length);
  });

  it('ensures no feature directory item has fabricated placeholder dynamic route without isDynamic=true', () => {
    for (const item of FEATURE_DIRECTORY) {
      if (item.route.includes(':') || item.route.includes('[id]')) {
        expect(item.isDynamic).toBe(true);
      }
      expect(item.route).not.toBe('');
      expect(item.titleKey).toBeTruthy();
    }
  });

  it('provides screen guides for key application screens without network dependency', () => {
    expect(SCREEN_GUIDES['map']).toBeDefined();
    expect(SCREEN_GUIDES['explore']).toBeDefined();
    expect(SCREEN_GUIDES['community']).toBeDefined();
    expect(SCREEN_GUIDES['news']).toBeDefined();
    expect(SCREEN_GUIDES['more']).toBeDefined();
    expect(SCREEN_GUIDES['profile']).toBeDefined();
    expect(SCREEN_GUIDES['dashboard']).toBeDefined();
    expect(SCREEN_GUIDES['intelligence']).toBeDefined();
    expect(SCREEN_GUIDES['constituency_detail']).toBeDefined();

    for (const [key, guide] of Object.entries(SCREEN_GUIDES)) {
      expect(guide.screenKey).toBe(key);
      expect(guide.topics.length).toBeGreaterThanOrEqual(2);
      expect(guide.verifiedRoute).toBeTruthy();
    }
  });

  it('finds specific guide topics and resolves guide destinations without fake IDs', () => {
    const untranslated = (key: string) => key;
    const results = searchDiscoveryCatalog('follow a pledge', untranslated);
    expect(results.guides).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          guide: expect.objectContaining({ screenKey: 'dashboard' }),
          topic: expect.objectContaining({ id: 'promises' }),
        }),
      ]),
    );
    expect(getDiscoveryGuide('live-go-live')?.screenKey).toBe('go_live');
    expect(getDiscoveryGuide('unknown_route')).toBeUndefined();
    expect(guideEntryRoute(SCREEN_GUIDES.party_profile)).toBe('/parties');
    expect(
      guideEntryRoute(
        SCREEN_GUIDES.delimitation_index,
        SCREEN_GUIDES.delimitation_index.topics.find((topic) => topic.id === 'seats'),
      ),
    ).toBe('/delimitation?tab=seats');
  });

  it('searches the catalog locally and deterministically', () => {
    const mockT = (key: string, opts?: any) => {
      const dict: Record<string, string> = {
        'discovery.goals.understandArea.title': 'Understand my area',
        'tabs.news': 'News',
        'more.tiles.civicDashboard': 'Civic Dashboard',
        'discovery.guides.map.title': 'Map Guide',
      };
      return dict[key] ?? opts?.defaultValue ?? key;
    };

    const emptySearch = searchDiscoveryCatalog('', mockT);
    expect(emptySearch.goals).toHaveLength(6);
    expect(emptySearch.features).toHaveLength(FEATURE_DIRECTORY.length);

    const newsSearch = searchDiscoveryCatalog('news', mockT);
    expect(newsSearch.features.some((f) => f.id === 'news')).toBe(true);

    const areaSearch = searchDiscoveryCatalog('area', mockT);
    expect(areaSearch.goals.some((g) => g.id === 'understand_my_area')).toBe(true);
  });

  it('hides the archived Politician Portal from More, Search, and Guide', () => {
    const route = '/politician-portal';
    expect(isArchivedDiscoveryRoute(route)).toBe(true);
    expect(getMoreMenuSections().flatMap(({ items }) => items).some((item) => item.route === route)).toBe(false);
    expect(getDiscoveryGuide('politician-portal')).toBeUndefined();
    const results = searchDiscoveryCatalog('politician portal', (key) => key);
    expect(results.features.some((item) => item.route === route)).toBe(false);
    expect(results.guides.some(({ guide }) => guide.verifiedRoute === route)).toBe(false);
  });
});
