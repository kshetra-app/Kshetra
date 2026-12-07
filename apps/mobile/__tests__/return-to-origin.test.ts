import { linkedEntryAboveTabAnchor, returnToOrigin } from '../lib/navigation';

describe('returning from a detail screen', () => {
  it('recognizes a linked entry above the tab anchor', () => {
    const tabs = { key: 'tabs', name: '(tabs)' };
    const search = { key: 'search', name: 'search' };
    expect(linkedEntryAboveTabAnchor({ index: 1, routes: [tabs, search] })).toBeUndefined();
    expect(linkedEntryAboveTabAnchor({
      index: 1, routes: [tabs, { ...search, path: '/search?q=Adilabad' }],
    })).toBe('search');
    expect(linkedEntryAboveTabAnchor({
      index: 2, routes: [tabs, search, { key: 'profile', name: 'user/[userId]', path: '/user/7' }],
    })).toBeUndefined();
  });

  it('recognizes the initial app stack inside the Expo navigation container', () => {
    const tabs = { key: 'tabs', name: '(tabs)' };
    const search = { key: 'search', name: 'search', path: '/search?q=Adilabad' };
    expect(linkedEntryAboveTabAnchor({
      index: 0,
      routes: [{ key: 'expo', name: '__root', state: { index: 1, routes: [tabs, search] } }],
    })).toBe('search');
    expect(linkedEntryAboveTabAnchor({
      index: 0,
      routes: [{ key: 'expo', name: '__root' }],
    })).toBeUndefined();
  });
  it('restores the actual source screen when the app has history', () => {
    const router = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
    returnToOrigin(router, '/messages');
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('lands in the owning section when there is no screen to return to', () => {
    const router = { canGoBack: () => false, back: jest.fn(), replace: jest.fn() };
    returnToOrigin(router, '/messages');
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/messages');
  });
});
