import { bindHomeAccount, refreshAccountHome, saveAccountHome } from '../lib/accountHome';
import { useMyConstituencyStore } from '../stores/myConstituency';

const mockRead = jest.fn();
const mockUpdate = jest.fn();
jest.mock('../lib/api', () => ({ apiClient: { users: { updateProfile: (p: any) => mockUpdate(p) } } }));
jest.mock('../i18n', () => ({ t: (k: string) => k }));
jest.mock('../lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ eq: (_: string, id: string) => ({ single: () => mockRead(id) }) }) }) },
}));
jest.mock('../lib/stateDataAdapter', () => ({
  getUnifiedConstituenciesForState: (state: string) => state === 'TS'
    ? [{ acNo: 89, name: 'Huzurnagar' }, { acNo: 1, name: 'Sirpur' }] : [],
}));

const home = () => useMyConstituencyStore.getState().home;
afterEach(() => { bindHomeAccount(null); jest.clearAllMocks(); });

it('restores each account separately across repeated login, changes and clears', async () => {
  const db = new Map<string, string | null>([['a', 'TS-AC-89'], ['b', 'TS-AC-1']]);
  mockRead.mockImplementation(id => ({ data: { constituency_id: db.get(id) } }));
  mockUpdate.mockImplementation(({ userId, constituencyId }) => {
    db.set(userId, constituencyId);
    return { success: true, profile: { user_id: userId, constituency_id: constituencyId } };
  });
  for (const id of ['a', 'b', 'a', 'b', 'a']) {
    bindHomeAccount(id);
    expect(home()).toBeNull();
    await refreshAccountHome(id);
    expect(home()?.name).toBe(id === 'a' ? 'Huzurnagar' : 'Sirpur');
    bindHomeAccount(null);
    expect(home()).toBeNull();
  }
  bindHomeAccount('a');
  expect(await saveAccountHome(null)).toBe(true);
  expect(db.get('a')).toBeNull();
  expect(db.get('b')).toBe('TS-AC-1');
  expect(await saveAccountHome({ stateCode: 'TS', acNo: 89, name: 'wrong', district: '', party: '' })).toBe(true);
  expect(db.get('a')).toBe('TS-AC-89');
  expect(home()?.name).toBe('Huzurnagar');
});

it('ignores late reads and writes after an account switch', async () => {
  bindHomeAccount('a');
  mockRead.mockResolvedValueOnce({ data: { constituency_id: 'TS-AC-89' } });
  const pending = refreshAccountHome('a');
  bindHomeAccount('b');
  await pending;
  expect(home()).toBeNull();
  mockUpdate.mockResolvedValueOnce({ success: true, profile: { user_id: 'b', constituency_id: 'TS-AC-1' } });
  const write = saveAccountHome({ stateCode: 'TS', acNo: 1, name: 'Sirpur', district: '', party: '' });
  bindHomeAccount('a');
  expect(await write).toBe(false);
  expect(home()).toBeNull();
});
