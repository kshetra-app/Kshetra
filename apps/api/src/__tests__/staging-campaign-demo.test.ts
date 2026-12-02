import { ENVIRONMENT_CONFIGS } from '@kshetra/shared';
import { canCreateStagingDemoCampaign } from '../lib/stagingCampaignDemo';

const now = Date.parse('2026-12-02T12:00:00Z');
const staging = {
  RAILWAY_ENVIRONMENT_NAME: 'Staging',
  SUPABASE_URL: ENVIRONMENT_CONFIGS.staging.supabaseUrl,
  STAGING_CAMPAIGN_DEMO_USER_IDS: 'demo-owner, second-demo-owner',
  STAGING_CAMPAIGN_DEMO_UNTIL: '2026-12-09T12:00:00Z',
};

it('admits email-confirmed demo accounts only before the Staging deadline', () => {
  expect(canCreateStagingDemoCampaign('demo-owner', true, staging, now)).toBe(true);
  expect(canCreateStagingDemoCampaign('second-demo-owner', true, staging, now)).toBe(true);
  expect(canCreateStagingDemoCampaign('other-owner', true, staging, now)).toBe(false);
  expect(canCreateStagingDemoCampaign('demo-owner', false, staging, now)).toBe(false);
  expect(
    canCreateStagingDemoCampaign(
      'demo-owner',
      true,
      staging,
      Date.parse(staging.STAGING_CAMPAIGN_DEMO_UNTIL),
    ),
  ).toBe(false);
});

it('fails closed for mismatched deployment markers, database, or deadline', () => {
  for (const mismatch of [
    { RAILWAY_ENVIRONMENT_NAME: 'Production' },
    { APP_ENV: 'production' },
    { SUPABASE_URL: ENVIRONMENT_CONFIGS.production.supabaseUrl },
    { STAGING_CAMPAIGN_DEMO_UNTIL: undefined },
  ]) {
    expect(canCreateStagingDemoCampaign('demo-owner', true, { ...staging, ...mismatch }, now)).toBe(
      false,
    );
  }
});
