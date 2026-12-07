import { API_BASE_URL } from './constants';
import type {
  AppFeatureFlags,
  DelimitationProjectionsDTO,
  ProductDashboardMetricsDTO,
  ProductUsageReportDTO,
} from '@kshetra/shared';
import { DEFAULT_FEATURE_FLAGS } from '@kshetra/shared';
import { supabase } from './supabase';

async function authenticatedHeaders(): Promise<Record<string, string>> {
  if (!supabase) {
    throw new Error('Secure admin authentication is not configured for this web-admin environment.');
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error('Unable to read the current admin session.');
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in with an authorized account to perform this action.');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  timestamp?: string;
  uptime?: number;
}

export interface FlagResponse {
  status: string;
  flags: AppFeatureFlags;
  updatedAt?: string;
}

export interface ContributorVerificationQueueItem {
  id: string;
  userId: string;
  fullLegalName: string;
  phoneNumber: string;
  phoneVerified: boolean;
  createdAt: string;
  selfieSignedUrl: string | null;
  evidenceAvailable: boolean;
}

export interface RepresentativeCorrection {
  id: number;
  representative_id: string;
  source_url: string | null;
  citation: string | null;
  diff: Record<string, { from: unknown; to: unknown }>;
  submitted_at: string;
}

function parseFlags(payload: unknown): AppFeatureFlags {
  const candidate = payload && typeof payload === 'object' && 'flags' in payload
    ? (payload as { flags?: unknown }).flags
    : payload;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    throw new Error('The feature flag API returned an incomplete response.');
  }
  const flags = candidate as Record<string, unknown>;
  const validated: AppFeatureFlags = { ...DEFAULT_FEATURE_FLAGS };
  for (const key of Object.keys(DEFAULT_FEATURE_FLAGS) as Array<keyof AppFeatureFlags>) {
    if (typeof flags[key] !== 'boolean') {
      throw new Error(`The feature flag API returned an invalid value for ${key}.`);
    }
    validated[key] = flags[key];
  }
  return validated;
}

export type SubmissionKind = 'post' | 'short';
export type PublicationDecision = 'approved' | 'rejected';
export interface ReviewSubmission {
  id: string;
  updated_at: string;
  content?: string;
  type?: string;
  state_code: string | null;
  constituency_id?: string;
  title?: string;
  description?: string;
  video_url?: string | null;
  language?: string;
  duration?: number;
  rights_confirmed_at?: string;
  media_metadata?: import('@kshetra/shared').ShortMediaMetadata;
  polls?: { question: string; poll_options: { label: string; sort_order: number }[] } | null;
  post_media?: {
    id: string;
    media_type: string;
    alt_text: string | null;
    sort_order: number;
    reviewUrl: string | null;
  }[];
  post_hashtags?: { hashtags: { tag: string } }[];
}
export const api = {
  async getSubmissions(
    kind: SubmissionKind,
    offset = 0,
  ): Promise<{ records: ReviewSubmission[]; hasMore: boolean }> {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/content-submissions/${kind}?limit=20&offset=${offset}`,
      { headers: await authenticatedHeaders() },
    );
    if (!res.ok) throw new Error(`Could not load submissions (${res.status}).`);
    const body = await res.json();
    if (
      body.success !== true ||
      !Array.isArray(body.data?.records) ||
      typeof body.data?.hasMore !== 'boolean'
    )
      throw new Error('The queue response is incomplete.');
    return body.data;
  },
  async reviewSubmission(
    kind: SubmissionKind,
    item: ReviewSubmission,
    decision: PublicationDecision,
  ) {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/content-submissions/${kind}/${encodeURIComponent(item.id)}/review`,
      {
        method: 'POST',
        headers: await authenticatedHeaders(),
        body: JSON.stringify({ decision, expectedUpdatedAt: item.updated_at }),
      },
    );
    if (res.status === 409)
      throw new Error('The submission changed. Refresh the queue and review it again.');
    if (res.status === 403)
      throw new Error('Another authorized reviewer must review this submission.');
    if (!res.ok) throw new Error(`Could not save the decision (${res.status}).`);
    const body = await res.json();
    const expected = kind === 'short' && decision === 'rejected' ? 'removed' : decision;
    if (body.success !== true || body.data?.id !== item.id || body.data.status !== expected)
      throw new Error('The server did not confirm the decision.');
  },
  async getHealth(): Promise<HealthResponse> {
    const res = await fetch(`${API_BASE_URL}/api/health`);
    if (!res.ok) throw new Error(`Healthcheck failed with status ${res.status}`);
    return res.json();
  },

  async getFlags(): Promise<AppFeatureFlags> {
    const res = await fetch(`${API_BASE_URL}/api/v1/config/flags`);
    if (!res.ok) throw new Error(`Failed to fetch flags: ${res.status}`);
    return parseFlags(await res.json());
  },

  async getProductDashboardMetrics(): Promise<ProductDashboardMetricsDTO> {
    const headers = await authenticatedHeaders();
    const res = await fetch(`${API_BASE_URL}/api/v1/dashboard/metrics`, { headers });
    if (!res.ok) throw new Error(`Product analytics unavailable (${res.status})`);
    const body: unknown = await res.json();
    const payload =
      body && typeof body === 'object' && 'data' in body ? (body as { data?: unknown }).data : body;
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('activation' in payload) ||
      !('retention' in payload) ||
      !('engagement' in payload) ||
      !('geographyDensity' in payload) ||
      !('revenue' in payload) ||
      !('dataQuality' in payload) ||
      !('generatedAt' in payload)
    ) {
      throw new Error('Product analytics response is incomplete.');
    }
    return payload as ProductDashboardMetricsDTO;
  },

  async getProductUsageReport(days: number): Promise<ProductUsageReportDTO> {
    const headers = await authenticatedHeaders();
    const res = await fetch(`${API_BASE_URL}/api/v1/dashboard/usage?days=${days}`, { headers });
    if (!res.ok) throw new Error(`Product usage unavailable (${res.status})`);
    const { data } = await res.json();
    if (!data || !Array.isArray(data.daily) || !Array.isArray(data.screens) || !Array.isArray(data.events)) {
      throw new Error('Invalid product usage response.');
    }
    return data;
  },

  async updateFlags(flags: Partial<AppFeatureFlags>): Promise<FlagResponse> {
    const headers = await authenticatedHeaders();
    const res = await fetch(`${API_BASE_URL}/api/v1/config/flags`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(flags),
    });
    if (!res.ok) throw new Error(`Failed to update flags: ${res.status}`);
    const payload: unknown = await res.json();
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('status' in payload) ||
      payload.status !== 'updated'
    ) {
      throw new Error('The API did not confirm that the feature flag update was saved.');
    }
    const parsedFlags = parseFlags(payload);
    return {
      status: 'updated',
      flags: parsedFlags,
      ...('updatedAt' in payload && typeof payload.updatedAt === 'string'
        ? { updatedAt: payload.updatedAt }
        : {}),
    };
  },

  async getConstituencies(stateCode: string = 'TS') {
    const res = await fetch(`${API_BASE_URL}/api/v1/states/${stateCode}/constituencies`);
    if (!res.ok) throw new Error(`Failed to fetch constituencies: ${res.status}`);
    return res.json();
  },

  async getStates() {
    const res = await fetch(`${API_BASE_URL}/api/v1/states`);
    if (!res.ok) throw new Error(`Failed to fetch states: ${res.status}`);
    return res.json();
  },

  async getDelimitationProjections(
    model: 'constitutional_proportional' | 'expansion_safe',
  ): Promise<DelimitationProjectionsDTO> {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/delimitation/projections?model=${encodeURIComponent(model)}`,
    );
    if (!res.ok) throw new Error(`Failed to fetch delimitation projections: ${res.status}`);

    const body: unknown = await res.json();
    const result =
      body && typeof body === 'object' && 'data' in body ? (body as { data?: unknown }).data : body;
    if (!result || typeof result !== 'object') {
      throw new Error('The delimitation API returned an incomplete projection response.');
    }
    const payload = result as Partial<DelimitationProjectionsDTO>;
    const validProjectionRows =
      Array.isArray(payload.projections) &&
      payload.projections.every(
        (row) =>
          row &&
          typeof row.stateCode === 'string' &&
          typeof row.stateName === 'string' &&
          typeof row.population === 'number' &&
          typeof row.currentSeats === 'number' &&
          typeof row.projectedSeats === 'number' &&
          typeof row.seatChange === 'number' &&
          typeof row.dataStatus === 'string',
      );
    if (
      !validProjectionRows ||
      !payload.summary ||
      !payload.provenance ||
      !Array.isArray(payload.provenance.inputDatasetVersions)
    ) {
      throw new Error('The delimitation API returned an incomplete projection response.');
    }
    return payload as DelimitationProjectionsDTO;
  },

  async getCivicIssues() {
    const res = await fetch(`${API_BASE_URL}/api/v1/civic/issues?limit=100`);
    if (!res.ok) throw new Error(`Failed to fetch civic issues: ${res.status}`);
    return res.json();
  },

  async getRepresentativeCorrections(): Promise<RepresentativeCorrection[]> {
    const response = await fetch(`${API_BASE_URL}/api/v1/admin/representative-edits`, {
      headers: await authenticatedHeaders(),
    });
    if (!response.ok) throw new Error('The correction queue could not be loaded.');
    const payload = await response.json();
    if (!Array.isArray(payload.records)) throw new Error('The correction queue returned an incomplete response.');
    return payload.records;
  },

  async reviewRepresentativeCorrection(id: number, decision: 'approved' | 'rejected', note: string) {
    const response = await fetch(`${API_BASE_URL}/api/v1/admin/representative-edits/${id}/review`, {
      headers: await authenticatedHeaders(), method: 'POST', body: JSON.stringify({ decision, note }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.message ?? 'The review could not be saved.');
  },

  async updateCivicIssueStatus(id: string, status: string, note?: string) {
    const headers = await authenticatedHeaders();
    const res = await fetch(
      `${API_BASE_URL}/api/v1/civic/issues/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status, note }),
      },
    );
    if (!res.ok) throw new Error(`Civic issue update failed: ${res.status}`);
    return res.json();
  },

  async getModerationQueue() {
    const headers = await authenticatedHeaders();
    const res = await fetch(`${API_BASE_URL}/api/v1/moderation/queue`, { headers });
    if (!res.ok) throw new Error(`Moderation queue unavailable: ${res.status}`);
    return res.json();
  },

  async getPendingModerationCount(): Promise<number> {
    const headers = await authenticatedHeaders();
    const res = await fetch(`${API_BASE_URL}/api/v1/moderation/queue/summary`, { headers });
    if (!res.ok) throw new Error(`Moderation queue count unavailable: ${res.status}`);
    const body: unknown = await res.json();
    if (
      !body ||
      typeof body !== 'object' ||
      !('success' in body) ||
      body.success !== true ||
      !('data' in body) ||
      !body.data ||
      typeof body.data !== 'object' ||
      !('totalPending' in body.data) ||
      typeof body.data.totalPending !== 'number' ||
      !Number.isInteger(body.data.totalPending) ||
      body.data.totalPending < 0
    ) {
      throw new Error('Moderation queue count response is invalid.');
    }
    return body.data.totalPending;
  },

  async getContributorVerificationQueue(
    limit: number,
    offset: number,
  ): Promise<{
    records: ContributorVerificationQueueItem[];
    hasMore: boolean;
    limit: number;
    offset: number;
    signedUrlExpiresInSeconds: number;
  }> {
    const headers = await authenticatedHeaders();
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/contributor-verifications?${params}`, {
      headers,
    });
    if (res.status === 401) {
      throw new Error('Please sign in with a Poligram app account for this environment.');
    }
    if (res.status === 403) {
      throw new Error(
        'Your Poligram account is signed in, but contributor-review access has not been assigned.',
      );
    }
    if (!res.ok) throw new Error(`Contributor verification queue unavailable (${res.status}).`);
    const body = (await res.json()) as { success?: boolean; data?: unknown };
    const data = body.data as
      | Partial<{
          records: ContributorVerificationQueueItem[];
          hasMore: boolean;
          limit: number;
          offset: number;
          signedUrlExpiresInSeconds: number;
        }>
      | undefined;
    if (
      body.success !== true ||
      !data ||
      !Array.isArray(data.records) ||
      typeof data.hasMore !== 'boolean' ||
      typeof data.limit !== 'number' ||
      typeof data.offset !== 'number' ||
      typeof data.signedUrlExpiresInSeconds !== 'number'
    ) {
      throw new Error('The contributor verification queue returned incomplete data.');
    }
    return data as {
      records: ContributorVerificationQueueItem[];
      hasMore: boolean;
      limit: number;
      offset: number;
      signedUrlExpiresInSeconds: number;
    };
  },

  async reviewContributorVerification(
    recordId: string,
    decision: 'verified' | 'rejected',
    rejectionReason?: string,
  ): Promise<{ id: string; userId: string; status: 'verified' | 'rejected'; updatedAt: string }> {
    const headers = await authenticatedHeaders();
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/contributor-verifications/${encodeURIComponent(recordId)}/review`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ decision, ...(rejectionReason ? { rejectionReason } : {}) }),
      },
    );
    if (!res.ok) throw new Error(`Contributor review decision was not saved (${res.status}).`);
    const body = (await res.json()) as { success?: boolean; data?: unknown };
    const data = body.data as
      Partial<{ id: string; userId: string; status: string; updatedAt: string }> | undefined;
    if (
      body.success !== true ||
      !data ||
      data.id !== recordId ||
      data.status !== decision ||
      typeof data.userId !== 'string' ||
      typeof data.updatedAt !== 'string'
    ) {
      throw new Error('The contributor review API did not confirm the decision.');
    }
    return {
      id: data.id,
      userId: data.userId,
      status: data.status,
      updatedAt: data.updatedAt,
    };
  },

  async decideModeration(action: {
    reportId: string;
    targetPostId?: string;
    targetCommentId?: string;
    targetUserId?: string;
    actionType: 'dismiss' | 'delete_content' | 'ban';
    reason: string;
  }) {
    const headers = await authenticatedHeaders();
    if (!supabase) {
      throw new Error(
        'Secure admin authentication is not configured for this web-admin environment.',
      );
    }
    const { data } = await supabase.auth.getSession();
    const moderatorId = data.session?.user.id;
    if (!moderatorId) throw new Error('Sign in with an authorized account to perform this action.');
    const res = await fetch(`${API_BASE_URL}/api/v1/moderation/action`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...action, moderatorId }),
    });
    if (!res.ok) throw new Error(`Moderation action failed: ${res.status}`);
    return res.json();
  },
};
