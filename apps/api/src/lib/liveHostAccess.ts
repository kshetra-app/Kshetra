import { ENVIRONMENT_CONFIGS, resolveEnvironment, type LiveHostAccess } from '@kshetra/shared';

const hostingRoles = new Set(['aspirant', 'politician', 'party', 'journalist', 'admin']);

export function isStagingLiveDeployment(
  studioOrigin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const stage = ENVIRONMENT_CONFIGS.staging;
  return (
    env.RAILWAY_ENVIRONMENT_NAME?.trim().toLowerCase() === 'staging' &&
    resolveEnvironment(env.APP_ENV ?? 'staging') === 'staging' &&
    env.SUPABASE_URL === stage.supabaseUrl &&
    studioOrigin === stage.apiBaseUrl
  );
}

export function decideLiveHostAccess(input: {
  hosted: boolean;
  confirmedEmail: boolean;
  role?: string | null;
  verification?: string | null;
  verificationUnavailable?: boolean;
  stagingTester: boolean;
}): LiveHostAccess {
  if (input.hosted && !input.confirmedEmail) return { mode: 'blocked', reason: 'UNVERIFIED_EMAIL' };
  if (input.verificationUnavailable) return { mode: 'blocked', reason: 'VERIFICATION_UNAVAILABLE' };
  if (input.verification === 'suspended' || input.verification === 'revoked') {
    return { mode: 'blocked', reason: 'SUSPENDED' };
  }
  if (input.hosted && input.stagingTester) return { mode: 'staging_test' };
  if (!input.role || !hostingRoles.has(input.role))
    return { mode: 'blocked', reason: 'INELIGIBLE_ROLE' };
  if (input.verification !== 'verified') return { mode: 'blocked', reason: 'UNVERIFIED' };
  return { mode: 'reviewed' };
}
