import { getFeedReadScope, resolveCommunityScope } from '../lib/feedReadScope';

describe('Feed read scope', () => {
  it('loads the state feed during startup even when a home constituency is available', () => {
    expect(getFeedReadScope('state', 'TS', 'TS-AC-31')).toEqual({
      stateCode: 'TS',
      constituencyId: null,
    });
  });

  it('uses the constituency only when the reader selects it', () => {
    expect(getFeedReadScope('constituency', 'TS', 'TS-AC-31')).toEqual({
      stateCode: 'TS',
      constituencyId: 'TS-AC-31',
    });
  });

  it('reads National without using the saved constituency', () => {
    expect(getFeedReadScope('national', 'TS', 'TS-AC-31')).toEqual({
      stateCode: 'IN',
      constituencyId: null,
    });
  });

  it('falls back to the selected state when a local choice no longer belongs there', () => {
    expect(resolveCommunityScope('constituency', 'KA')).toBe('state');
    expect(resolveCommunityScope('constituency', 'TS', 62)).toBe('constituency');
  });

  it('uses the nationwide scope on the India map and honors an explicit nationwide choice', () => {
    expect(resolveCommunityScope('constituency', 'IN', 62)).toBe('national');
    expect(resolveCommunityScope('national', 'TS', 62)).toBe('national');
  });
});
