import { useAuthStore } from '../stores/auth';
import { useContributorVerificationStore } from '../stores/contributorVerification';
import { getContributorKYCStatus } from './supabaseDataService';

let latestRequest = 0;
export const CONTRIBUTOR_STATUS_REFRESH_MS = 30_000;

/** Hydrate only the signed-in user's non-sensitive review state from the API. */
export async function hydrateContributorKYC(
  userId: string,
  { background = false }: { background?: boolean } = {},
): Promise<void> {
  const store = useContributorVerificationStore.getState();
  if (store.ownerUserId !== userId) return;
  const request = ++latestRequest;
  const recordBeforeRequest = store.kycRecord;

  if (!background) store.setKYCLoadState(userId, 'loading');
  const result = await getContributorKYCStatus(userId);

  if (
    request !== latestRequest ||
    useAuthStore.getState().user?.id !== userId ||
    useContributorVerificationStore.getState().ownerUserId !== userId ||
    useContributorVerificationStore.getState().kycRecord !== recordBeforeRequest
  ) {
    return;
  }

  if (!result.success) {
    if (background && store.kycLoadState === 'ready') return;
    useContributorVerificationStore.getState().setKYCLoadState(userId, 'unavailable');
    return;
  }

  if (result.record) {
    useContributorVerificationStore.getState().setKYCRecord(result.record);
  } else {
    useContributorVerificationStore.getState().clearServerStatus(userId);
  }
}
