import { ENVIRONMENT_CONFIGS, resolveEnvironment } from '@kshetra/shared';

export function canCreateStagingDemoCampaign(
  userId: string,
  confirmedEmail: boolean,
  env: NodeJS.ProcessEnv = process.env,
  now: number = Date.now(),
): boolean {
  return (
    confirmedEmail &&
    env.RAILWAY_ENVIRONMENT_NAME?.trim().toLowerCase() === 'staging' &&
    resolveEnvironment(env.APP_ENV ?? 'staging') === 'staging' &&
    env.SUPABASE_URL?.trim().replace(/\/+$/, '') === ENVIRONMENT_CONFIGS.staging.supabaseUrl &&
    Date.parse(env.STAGING_CAMPAIGN_DEMO_UNTIL ?? '') > now &&
    (env.STAGING_CAMPAIGN_DEMO_USER_IDS ?? '').split(',').some((id) => id.trim() === userId)
  );
}
