import { contributorRoute } from '../lib/contributorRoute';

const member = '9f707c67-83de-45d7-82d8-be5d8cae8a07';
const page = 'be9dbbb0-23b0-478f-a945-2bbeac83a6c6';

it('opens the same personal Page from every surface that has the member ID', () => {
  for (const userId of [member, member, member]) {
    expect(contributorRoute({ userId })).toEqual({ pathname: '/user/[userId]', params: { userId: member } });
  }
});

it('never substitutes a staff account for an associated party, Page or newsroom', () => {
  expect(contributorRoute({ userId: member, pageId: page, partyId: 'party-registry-id' })).toEqual({
    pathname: '/parties/[id]', params: { id: 'party-registry-id' },
  });
  expect(contributorRoute({ userId: member, pageId: page })).toEqual({
    pathname: '/pages/[id]', params: { id: page },
  });
  expect(contributorRoute({ userId: member, organizationName: 'News desk' })).toBeUndefined();
  expect(contributorRoute({ userId: 'system' })).toBeUndefined();
});
