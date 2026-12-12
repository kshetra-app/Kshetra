import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import * as dataService from '../lib/supabaseDataService';
import { captureAppFingerprint, captureDeviceFingerprint } from '../lib/deviceFingerprint';
import { IS_LIVE_ENVIRONMENT } from '../lib/environment';
import { useAuthStore } from './auth';
import type {
  LiveEvent,
  LiveEventAI,
  GovernmentDepartment,
  DepartmentAlert,
  DepartmentType,
  Affiliation,
  BrandKit,
  DistributionDestination,
  DistributionProtocol,
  ModerationEvent,
  ReporterCredibility,
  VisibilityMode,
  IssueCategory,
  AccreditationTier,
  HumanDecision,
  AlertAcknowledgment,
} from '../lib/lmxTypes';
import {
  neutralAI,
  computeBufferSeconds,
  computePriorityScore,
  applyAckToCredibility,
  resolveJurisdiction,
} from '../lib/lmxTypes';
import { selectPipeline } from '../lib/mediaPipeline';

// ─── Seed: brand kits + affiliations (doc Section 11) ────────────────────────

const SEED_BRAND_KITS: BrandKit[] = [
  {
    id: 'bk-dc', organizationId: 'org-dc', organizationName: 'Deccan Chronicle',
    logoUrl: null, lowerThirdTemplate: 'classic', colorPrimary: '#C8102E', colorSecondary: '#0A0A1A',
    introBumperUrl: null, outroBumperUrl: null, watermarkUrl: null, isApproved: true,
  },
  {
    id: 'bk-tv9', organizationId: 'org-tv9', organizationName: 'TV9 Network',
    logoUrl: null, lowerThirdTemplate: 'bold', colorPrimary: '#E11D48', colorSecondary: '#111827',
    introBumperUrl: null, outroBumperUrl: null, watermarkUrl: null, isApproved: true,
  },
];

const SEED_AFFILIATIONS: Affiliation[] = [
  {
    id: 'aff-1', contributorId: 'u-j1', organizationId: 'org-dc', organizationName: 'Deccan Chronicle',
    brandKitId: 'bk-dc', contractStart: '2024-01-15', contractEnd: '2027-01-14',
    exclusivityFlag: false, status: 'active',
  },
  {
    id: 'aff-2', contributorId: 'u-j1', organizationId: 'org-tv9', organizationName: 'TV9 Network',
    brandKitId: 'bk-tv9', contractStart: '2025-06-01', contractEnd: '2026-05-31',
    exclusivityFlag: false, status: 'active',
  },
];

// ─── Seed: subscribed government departments (doc Section 12.1) ───────────────

const SEED_DEPARTMENTS: GovernmentDepartment[] = [
  {
    id: 'dep-ps-hyd-1', departmentType: 'police', officeName: 'Hyderabad City Police — Abids PS',
    jurisdictionType: 'police_station', stateCode: 'TS', districtName: 'Hyderabad', mandalName: 'Abids',
    centerLat: 17.3902, centerLng: 78.4744, catchmentRadiusKm: null,
    deliveryMethod: 'dashboard', contactPhone: '100', contactEmail: 'abids.ps@tspolice.gov.in',
    subscriptionStatus: 'active', verified: true,
  },
  {
    id: 'dep-fire-hyd', departmentType: 'fire', officeName: 'Telangana Fire Services — Gandhi Nagar',
    jurisdictionType: 'administrative', stateCode: 'TS', districtName: 'Hyderabad',
    centerLat: 17.4239, centerLng: 78.4738, catchmentRadiusKm: null,
    deliveryMethod: 'dashboard', contactPhone: '101', contactEmail: null,
    subscriptionStatus: 'active', verified: true,
  },
  {
    id: 'dep-hosp-nims', departmentType: 'hospital', officeName: 'NIMS Hospital — Punjagutta',
    jurisdictionType: 'hospital_catchment', stateCode: 'TS', districtName: 'Hyderabad',
    centerLat: 17.4275, centerLng: 78.4489, catchmentRadiusKm: 8,
    deliveryMethod: 'webhook', webhookUrl: 'https://nims.example/alerts', contactPhone: '108',
    contactEmail: null, subscriptionStatus: 'active', verified: true,
  },
  {
    id: 'dep-hosp-osmania', departmentType: 'hospital', officeName: 'Osmania General Hospital',
    jurisdictionType: 'hospital_catchment', stateCode: 'TS', districtName: 'Hyderabad',
    centerLat: 17.3713, centerLng: 78.4804, catchmentRadiusKm: 6,
    deliveryMethod: 'dashboard', contactPhone: '108', contactEmail: null,
    subscriptionStatus: 'active', verified: true,
  },
  {
    id: 'dep-vig-ts', departmentType: 'anti_corruption', officeName: 'TS Anti-Corruption Bureau',
    jurisdictionType: 'administrative', stateCode: 'TS', districtName: 'Hyderabad',
    centerLat: 17.4126, centerLng: 78.4482, catchmentRadiusKm: null,
    deliveryMethod: 'dashboard', contactPhone: null, contactEmail: 'acb@telangana.gov.in',
    subscriptionStatus: 'active', verified: true,
  },
  {
    id: 'dep-collectorate-hyd', departmentType: 'collectorate', officeName: 'Hyderabad District Collectorate',
    jurisdictionType: 'administrative', stateCode: 'TS', districtName: 'Hyderabad',
    centerLat: 17.3850, centerLng: 78.4867, catchmentRadiusKm: null,
    deliveryMethod: 'dashboard', contactPhone: null, contactEmail: null,
    subscriptionStatus: 'active', verified: true,
  },
  {
    id: 'dep-disaster-ts', departmentType: 'disaster_management', officeName: 'TS Disaster Response (SDRF)',
    jurisdictionType: 'administrative', stateCode: 'TS', districtName: 'Hyderabad',
    centerLat: 17.4000, centerLng: 78.4700, catchmentRadiusKm: null,
    deliveryMethod: 'push', contactPhone: null, contactEmail: null,
    subscriptionStatus: 'active', verified: true,
  },
];

// ─── Seed: credibility profiles ──────────────────────────────────────────────

const SEED_CREDIBILITY: ReporterCredibility[] = [
  {
    reporterId: 'u-j1', score: 88, totalStreams: 142, genuineAlerts: 31, falseAlerts: 1,
    unverifiedAlerts: 4, mediaPickups: 58, communityUpvotes: 4200, communityDownvotes: 90,
    departmentAlertsRestricted: false, requiresModeratorCosign: false,
  },
  {
    reporterId: 'u-citizen-1', score: 52, totalStreams: 6, genuineAlerts: 2, falseAlerts: 0,
    unverifiedAlerts: 1, mediaPickups: 1, communityUpvotes: 40, communityDownvotes: 5,
    departmentAlertsRestricted: false, requiresModeratorCosign: false,
  },
];

// ─── Seed: demo live events (so the Live tab renders immediately) ─────────────

function seedEvent(partial: Partial<LiveEvent> & { id: string; streamId: string }): LiveEvent {
  const base: LiveEvent = {
    id: partial.id,
    streamId: partial.streamId,
    reporterId: 'u-citizen-1',
    reporterName: 'Citizen Reporter',
    accreditationTier: 'citizen',
    credibilityScore: 52,
    gpsLat: 17.385, gpsLng: 78.4867,
    stateCode: 'TS', districtName: 'Hyderabad', mandalName: null, constituencyAcNo: null, locality: null,
    issueCategory: 'general', tags: [], language: 'en',
    mediaIngestUrl: null,
    // Real public HLS test streams so the Live tab is genuinely watchable in the
    // demo (the managed media plane is not provisioned yet). Overridden per event.
    mediaPlaybackHls: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mediaPlaybackWebrtc: null, thumbnailUrl: null, multiCameraAngles: [],
    affiliationId: null, activeBrandKitId: null, organizationName: null, exclusivityFlag: false,
    visibilityMode: 'public', alertDepartments: [],
    bufferState: 'cleared', bufferSeconds: 25, humanDecision: 'allow',
    status: 'live', viewerCount: 0, peakViewers: 0, priorityScore: 0,
    contentHash: null, rawRecordingUrl: null, brandedRecordingUrl: null, retentionExpiry: null,
    startedAt: new Date().toISOString(), endedAt: null,
    ai: neutralAI(),
  };
  const merged = { ...base, ...partial };
  merged.priorityScore = computePriorityScore(merged);
  return merged;
}

const now = Date.now();
const SEED_EVENTS: LiveEvent[] = [
  seedEvent({
    id: 'le-1', streamId: 'KX-240001', reporterId: 'u-j1', reporterName: 'Kavitha Reddy',
    accreditationTier: 'senior', credibilityScore: 88,
    mediaPlaybackHls: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8',
    issueCategory: 'breaking_news', tags: ['assembly', 'session'],
    districtName: 'Hyderabad', locality: 'Assembly',
    organizationName: 'Deccan Chronicle', affiliationId: 'aff-1', activeBrandKitId: 'bk-dc',
    viewerCount: 4200, peakViewers: 5100, startedAt: new Date(now - 12 * 60000).toISOString(),
  }),
  seedEvent({
    id: 'le-2', streamId: 'KX-240002', reporterName: 'Anil Kumar',
    issueCategory: 'traffic', tags: ['waterlogging', 'monsoon'],
    districtName: 'Hyderabad', locality: 'Panjagutta',
    gpsLat: 17.4275, gpsLng: 78.4489,
    viewerCount: 860, startedAt: new Date(now - 4 * 60000).toISOString(),
  }),
  seedEvent({
    id: 'le-3', streamId: 'KX-240003', reporterName: 'Sunitha Rao', reporterId: 'u-citizen-1',
    issueCategory: 'emergency', tags: ['fire', 'building'],
    districtName: 'Hyderabad', locality: 'Abids',
    gpsLat: 17.3902, gpsLng: 78.4744,
    alertDepartments: ['fire', 'police'],
    viewerCount: 2100, startedAt: new Date(now - 2 * 60000).toISOString(),
  }),
  seedEvent({
    id: 'le-4', streamId: 'KX-240004', reporterName: 'Ground Report — KA',
    mediaPlaybackHls: 'https://test-streams.mux.dev/pts_shift/master.m3u8',
    stateCode: 'KA', districtName: 'Bengaluru Urban', locality: 'MG Road',
    gpsLat: 12.9757, gpsLng: 77.6068,
    issueCategory: 'civic', tags: ['pothole', 'infrastructure'],
    viewerCount: 320, status: 'ended', endedAt: new Date(now - 30 * 60000).toISOString(),
    startedAt: new Date(now - 90 * 60000).toISOString(),
  }),
];

// ─── Supabase row → TypeScript mappers ─────────────────────────────────

export function mapDbEventToLiveEvent(row: any): LiveEvent {
  return {
    id: row.id,
    streamId: row.stream_id ?? row.id,
    title: row.title,
    reporterId: row.reporter_id,
    reporterName: row.reporter_name ?? 'Unknown',
    accreditationTier: row.accreditation_tier ?? 'citizen',
    credibilityScore: row.credibility_score ?? 50,
    gpsLat: row.gps_lat,
    gpsLng: row.gps_lng,
    stateCode: row.state_code,
    districtName: row.district_name,
    mandalName: row.mandal_name,
    constituencyAcNo: row.constituency_ac_no,
    locality: row.locality,
    issueCategory: row.issue_category ?? 'general',
    tags: row.tags ?? [],
    language: row.language ?? 'en',
    mediaIngestUrl: row.media_ingest_url,
    mediaPlaybackHls: row.media_playback_hls,
    mediaPlaybackWebrtc: row.media_playback_webrtc,
    thumbnailUrl: row.thumbnail_url,
    multiCameraAngles: row.multi_camera_angles ?? [],
    affiliationId: row.affiliation_id,
    activeBrandKitId: row.active_brand_kit_id,
    organizationName: row.organization_name,
    exclusivityFlag: row.exclusivity_flag ?? false,
    visibilityMode: row.visibility_mode ?? 'public',
    alertDepartments: row.alert_departments ?? [],
    bufferState: row.buffer_state ?? 'buffering',
    bufferSeconds: row.buffer_seconds ?? 25,
    humanDecision: row.human_decision,
    status: row.status ?? 'preparing',
    viewerCount: row.viewer_count ?? 0,
    peakViewers: row.peak_viewers ?? 0,
    priorityScore: row.priority_score ?? 0,
    contentHash: row.content_hash,
    rawRecordingUrl: row.raw_recording_url,
    brandedRecordingUrl: row.branded_recording_url,
    retentionExpiry: row.retention_expiry,
    startedAt: row.started_at ?? row.created_at ?? new Date().toISOString(),
    endedAt: row.ended_at,
    ai: row.live_event_ai?.[0] ? mapDbAiToLiveEventAI(row.live_event_ai[0]) : neutralAI(),
  };
}

function mapDbAiToLiveEventAI(row: any): LiveEventAI {
  return {
    aiEnabled: row.ai_enabled ?? false,
    transcript: row.transcript,
    translation: row.translation,
    summary: row.summary,
    autoHeadline: row.auto_headline,
    detectedObjects: row.detected_objects ?? [],
    crowdEstimate: row.crowd_estimate,
    sentiment: row.sentiment,
    emergencyScore: row.emergency_score,
    authenticityScore: row.authenticity_score,
    deepfakeFlag: row.deepfake_flag ?? false,
    violenceFlag: row.violence_flag ?? false,
    weaponFlag: row.weapon_flag ?? false,
    modelProvider: row.model_provider,
    processedAt: row.processed_at,
  };
}

function mapDbDepartmentToGovernmentDepartment(row: any): GovernmentDepartment {
  return {
    id: row.id,
    departmentType: row.department_type,
    officeName: row.office_name,
    jurisdictionType: row.jurisdiction_type,
    stateCode: row.state_code,
    districtName: row.district_name,
    mandalName: row.mandal_name,
    catchmentRadiusKm: row.catchment_radius_km,
    centerLat: row.center_lat,
    centerLng: row.center_lng,
    deliveryMethod: row.delivery_method ?? 'dashboard',
    webhookUrl: row.webhook_url,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    subscriptionStatus: row.subscription_status ?? 'active',
    verified: row.verified ?? false,
  };
}

function mapDbBrandKitToBrandKit(row: any): BrandKit {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    logoUrl: row.logo_url,
    lowerThirdTemplate: row.lower_third_template,
    colorPrimary: row.color_primary ?? '#000000',
    colorSecondary: row.color_secondary ?? '#FFFFFF',
    introBumperUrl: row.intro_bumper_url,
    outroBumperUrl: row.outro_bumper_url,
    watermarkUrl: row.watermark_url,
    isApproved: row.is_approved ?? false,
  };
}

// ─── State ────────────────────────────────────────────────────────────────────

interface LiveExchangeState {
  // AI is OPTIONAL — false until a model is subscribed. Everything works either way.
  aiServiceEnabled: boolean;
  aiModelProvider: string | null;

  events: LiveEvent[];
  departments: GovernmentDepartment[];
  affiliations: Affiliation[];
  brandKits: BrandKit[];
  alerts: DepartmentAlert[];
  credibility: ReporterCredibility[];
  moderationEvents: ModerationEvent[];
  distribution: DistributionDestination[];

  // The reporter currently viewing / operating as (demo: default to citizen)
  currentReporterId: string;

  // ─── Queries ──────────────────────────────────────────────────────────────
  getLiveTabFeed: () => LiveEvent[];
  getEventById: (id: string) => LiveEvent | undefined;
  getEventsByState: (stateCode: string) => LiveEvent[];
  getDepartmentsByType: (type: DepartmentType) => GovernmentDepartment[];
  getActiveAffiliations: (contributorId: string) => Affiliation[];
  getBrandKit: (id: string | null | undefined) => BrandKit | undefined;
  getAlertsForEvent: (eventId: string) => DepartmentAlert[];
  getInboxForDepartment: (departmentId: string) => DepartmentAlert[];
  getCredibility: (reporterId: string) => ReporterCredibility | undefined;
  getModerationQueue: () => LiveEvent[];

  // ─── Actions ────────────────────────────────────────────────────────────────
  setAIService: (enabled: boolean, provider?: string | null) => void;
  setCurrentReporter: (id: string) => void;

  /** Go-live: build the Live Event Object, run buffer + dispatch dept alerts. */
  startLiveEvent: (input: StartLiveInput) => Promise<(LiveEvent & { studioUrl?: string }) | null>;
  clearBuffer: (eventId: string) => void;
  setHumanDecision: (eventId: string, decision: HumanDecision, note?: string) => void;
  incrementViewers: (eventId: string, delta?: number) => void;
  endEvent: (eventId: string) => void;

  /** Attach AI enrichment (only when aiServiceEnabled). No-op otherwise. */
  enrichWithAI: (eventId: string, ai: Partial<LiveEventAI>) => void;

  /** Department acknowledges an alert → feeds reporter credibility. */
  acknowledgeAlert: (alertId: string, ack: AlertAcknowledgment, by?: string) => void;

  addDistribution: (dest: Omit<DistributionDestination, 'id'>) => DistributionDestination;
  subscribeDepartment: (dept: Omit<GovernmentDepartment, 'id'>) => GovernmentDepartment;
  hydrate: () => Promise<void>;
  refreshEvents: () => Promise<void>;
  hydrateAlerts: (departmentId?: string) => Promise<void>;
}

export interface StartLiveInput {
  title: string;
  reporterId: string;
  reporterName: string;
  accreditationTier: AccreditationTier;
  visibilityMode: VisibilityMode;
  alertDepartments: DepartmentType[];
  affiliationId?: string | null;
  issueCategory: IssueCategory;
  tags?: string[];
  language?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  stateCode?: string | null;
  districtName?: string | null;
  locality?: string | null;
  /** Two-way / multi-guest session → routed to the LiveKit interactive tier. */
  interactive?: boolean;
}

let seq = 240100;
function nextStreamId(): string {
  seq += 1;
  return `KX-${seq}`;
}

// ─── Store ──────────────────────────────────────────────────────────────────

export const useLiveExchangeStore = create<LiveExchangeState>()(
  persist(
    (set, get) => ({
      aiServiceEnabled: false,
      aiModelProvider: null,

      events: IS_LIVE_ENVIRONMENT ? [] : SEED_EVENTS,
      departments: IS_LIVE_ENVIRONMENT ? [] : SEED_DEPARTMENTS,
      affiliations: IS_LIVE_ENVIRONMENT ? [] : SEED_AFFILIATIONS,
      brandKits: IS_LIVE_ENVIRONMENT ? [] : SEED_BRAND_KITS,
      alerts: [],
      credibility: IS_LIVE_ENVIRONMENT ? [] : SEED_CREDIBILITY,
      moderationEvents: [],
      distribution: [],
      currentReporterId: IS_LIVE_ENVIRONMENT ? '' : 'u-citizen-1',

      // ─── Queries ──────────────────────────────────────────────────────────

      getLiveTabFeed: () =>
        get()
          .events.filter(
            (e) =>
              e.visibilityMode === 'public' &&
              (e.status === 'live' || e.status === 'ended' || e.status === 'archived') &&
              (e.bufferState === 'cleared' || e.bufferState === 'bypassed'),
          )
          .sort((a, b) => {
            if (a.status === 'live' && b.status !== 'live') return -1;
            if (b.status === 'live' && a.status !== 'live') return 1;
            return b.priorityScore - a.priorityScore;
          }),

      getEventById: (id) => get().events.find((e) => e.id === id),

      getEventsByState: (stateCode) =>
        get().events.filter((e) => e.stateCode === stateCode),

      getDepartmentsByType: (type) =>
        get().departments.filter((d) => d.departmentType === type),

      getActiveAffiliations: (contributorId) =>
        get().affiliations.filter(
          (a) => a.contributorId === contributorId && a.status === 'active',
        ),

      getBrandKit: (id) => (id ? get().brandKits.find((b) => b.id === id) : undefined),

      getAlertsForEvent: (eventId) =>
        get().alerts.filter((a) => a.liveEventId === eventId),

      getInboxForDepartment: (departmentId) =>
        get()
          .alerts.filter((a) => a.departmentId === departmentId)
          .sort((a, b) => new Date(b.dispatchedAt).getTime() - new Date(a.dispatchedAt).getTime()),

      getCredibility: (reporterId) =>
        get().credibility.find((c) => c.reporterId === reporterId),

      getModerationQueue: () =>
        get()
          .events.filter((e) => e.bufferState === 'buffering' || e.bufferState === 'held')
          .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()),

      // ─── Actions ──────────────────────────────────────────────────────────

      refreshEvents: async () => {
        if (!IS_LIVE_ENVIRONMENT && !isSupabaseConfigured) return;
        const rows = await dataService.fetchLiveEvents();
        if (IS_LIVE_ENVIRONMENT || rows.length > 0) set({ events: rows.map(mapDbEventToLiveEvent) });
      },

      hydrate: async () => {
        if (!isSupabaseConfigured) return;
        try {
          const userId = useAuthStore.getState().user?.id ?? null;
          const [events, departments, brandKits, affiliations, alerts, credibility] = await Promise.all([
            dataService.fetchLiveEvents(),
            dataService.fetchDepartments(),
            dataService.fetchBrandKits(),
            userId ? dataService.fetchAffiliations(userId) : Promise.resolve([]),
            dataService.fetchDepartmentAlerts(),
            (async () => {
              if (!userId) return null;
              return dataService.fetchReporterCredibility(userId);
            })(),
          ]);
          
          // Map Supabase snake_case to camelCase LiveEvent objects
          set((state) => ({
            ...state,
            ...(IS_LIVE_ENVIRONMENT || events.length > 0 ? { events: events.map(mapDbEventToLiveEvent) } : {}),
            ...(IS_LIVE_ENVIRONMENT || departments.length > 0 ? { departments: departments.map(mapDbDepartmentToGovernmentDepartment) } : {}),
            ...(IS_LIVE_ENVIRONMENT || brandKits.length > 0 ? { brandKits: brandKits.map(mapDbBrandKitToBrandKit) } : {}),
            ...(IS_LIVE_ENVIRONMENT || affiliations.length > 0 ? {
              affiliations: affiliations.map((row: any) => ({
                id: row.id,
                contributorId: row.contributor_id,
                organizationId: row.organization_id,
                organizationName: row.organization_name,
                brandKitId: row.brand_kit_id ?? null,
                contractStart: row.contract_start ?? null,
                contractEnd: row.contract_end ?? null,
                exclusivityFlag: row.exclusivity_flag ?? false,
                status: row.status,
              })),
            } : {}),
            ...(IS_LIVE_ENVIRONMENT || alerts.length > 0
              ? { alerts: alerts.map((d: any) => ({
                    id: d.id,
                    liveEventId: d.live_event_id ?? '',
                    departmentId: d.department_id ?? '',
                    departmentType: d.department_type,
                    reporterId: d.reporter_id,
                    feedAccessUrl: d.feed_access_url,
                    gpsLat: d.gps_lat ? Number(d.gps_lat) : null,
                    gpsLng: d.gps_lng ? Number(d.gps_lng) : null,
                    aiSummary: d.ai_summary,
                    dispatchedAt: d.dispatched_at,
                    deliveryStatus: d.delivery_status,
                    acknowledgment: d.acknowledgment ?? null,
                    acknowledgedAt: d.acknowledged_at ?? null,
                    acknowledgedBy: d.acknowledged_by ?? null,
                  })) }
              : {}),
            ...(IS_LIVE_ENVIRONMENT ? {
              credibility: credibility ? [{
                reporterId: credibility.reporter_id ?? userId ?? '',
                score: Number(credibility.score ?? credibility.credibility_score ?? 0),
                totalStreams: Number(credibility.total_streams ?? 0),
                genuineAlerts: Number(credibility.genuine_alerts ?? 0),
                falseAlerts: Number(credibility.false_alerts ?? 0),
                unverifiedAlerts: Number(credibility.unverified_alerts ?? 0),
                mediaPickups: Number(credibility.media_pickups ?? 0),
                communityUpvotes: Number(credibility.community_upvotes ?? 0),
                communityDownvotes: Number(credibility.community_downvotes ?? 0),
                departmentAlertsRestricted: credibility.department_alerts_restricted ?? false,
                requiresModeratorCosign: credibility.requires_moderator_cosign ?? false,
              }] : [],
              currentReporterId: userId ?? '',
            } : {}),
          }));
        } catch (e) {
          console.warn('[LMX] hydrate error:', e);
        }
      },

      hydrateAlerts: async (departmentId?: string) => {
        if (!isSupabaseConfigured) return;
        try {
          const dbAlerts = await dataService.fetchDepartmentAlerts(departmentId);
          if (dbAlerts && dbAlerts.length > 0) {
            set((s) => {
              const mapped: DepartmentAlert[] = dbAlerts.map((d: any) => ({
                id: d.id,
                liveEventId: d.live_event_id ?? '',
                departmentId: d.department_id ?? '',
                departmentType: d.department_type,
                reporterId: d.reporter_id,
                feedAccessUrl: d.feed_access_url,
                gpsLat: d.gps_lat ? Number(d.gps_lat) : null,
                gpsLng: d.gps_lng ? Number(d.gps_lng) : null,
                aiSummary: d.ai_summary,
                dispatchedAt: d.dispatched_at,
                deliveryStatus: d.delivery_status,
                acknowledgment: d.acknowledgment ?? null,
                acknowledgedAt: d.acknowledged_at ?? null,
                acknowledgedBy: d.acknowledged_by ?? null,
              }));
              const merged = [...s.alerts];
              for (const item of mapped) {
                const idx = merged.findIndex((a) => a.id === item.id);
                if (idx >= 0) {
                  merged[idx] = item;
                } else {
                  merged.unshift(item);
                }
              }
              return { alerts: merged };
            });
          }
        } catch (e) {
          console.warn('[LMX] hydrateAlerts error:', e);
        }
      },

      setAIService: (enabled, provider = null) =>
        set({ aiServiceEnabled: enabled, aiModelProvider: enabled ? provider : null }),

      setCurrentReporter: (id) => set({ currentReporterId: id }),

      startLiveEvent: async (input) => {
        const state = get();
        const cred = state.credibility.find((c) => c.reporterId === input.reporterId);
        const credibilityScore = cred?.score ?? 50;

        const aff = input.affiliationId
          ? state.affiliations.find((a) => a.id === input.affiliationId)
          : undefined;
        const brandKitId = aff?.brandKitId ?? null;

        const hasDeptAlert = input.alertDepartments.length > 0;
        const ai = neutralAI();
        const bufferSeconds = IS_LIVE_ENVIRONMENT ? 20 : computeBufferSeconds(input.accreditationTier, hasDeptAlert, ai);

        // Accredited+ tiers or department alerts skip the long public buffer.
        const shortTier = input.accreditationTier !== 'citizen';
        const initialBuffer = !IS_LIVE_ENVIRONMENT && (shortTier || hasDeptAlert) ? 'cleared' : 'buffering';

        const id = `le-${Date.now().toString(36)}`;
        const streamId = nextStreamId();

        // Auto-route to the right self-hosted media tier (see lib/mediaPipeline.ts
        // + infra/media/). Picks LiveKit / OME LL-HLS / SRS from the event signals.
        const pipeline = selectPipeline({
          streamId,
          issueCategory: input.issueCategory,
          alertDepartments: input.alertDepartments,
          visibilityMode: input.visibilityMode,
          interactive: input.interactive,
        });

        const event: LiveEvent = {
          id,
          streamId,
          title: input.title,
          reporterId: input.reporterId,
          reporterName: input.reporterName,
          accreditationTier: input.accreditationTier,
          credibilityScore,
          gpsLat: input.gpsLat ?? null,
          gpsLng: input.gpsLng ?? null,
          stateCode: input.stateCode ?? null,
          districtName: input.districtName ?? null,
          mandalName: null,
          constituencyAcNo: null,
          locality: input.locality ?? null,
          issueCategory: input.issueCategory,
          tags: input.tags ?? [],
          language: input.language ?? 'en',
          mediaIngestUrl: pipeline.ingestUrl,
          mediaPlaybackHls: pipeline.playbackHls,
          mediaPlaybackWebrtc: pipeline.playbackWebrtc,
          thumbnailUrl: null,
          multiCameraAngles: [],
          affiliationId: input.affiliationId ?? null,
          activeBrandKitId: brandKitId,
          organizationName: aff?.organizationName ?? null,
          exclusivityFlag: aff?.exclusivityFlag ?? false,
          visibilityMode: input.visibilityMode,
          alertDepartments: input.alertDepartments,
          bufferState: initialBuffer,
          bufferSeconds,
          humanDecision: initialBuffer === 'cleared' ? 'allow' : null,
          status: 'live',
          viewerCount: 0,
          peakViewers: 0,
          priorityScore: 0,
          contentHash: null,
          rawRecordingUrl: null,
          brandedRecordingUrl: null,
          retentionExpiry: null,
          startedAt: new Date().toISOString(),
          endedAt: null,
          ai,
        };
        event.priorityScore = computePriorityScore(event);

        // Dispatch department alerts (reporter-initiated, jurisdiction-resolved).
        const newAlerts: DepartmentAlert[] = [];
        if (hasDeptAlert && input.gpsLat != null && input.gpsLng != null) {
          for (const deptType of input.alertDepartments) {
            const offices = resolveJurisdiction(
              deptType,
              input.gpsLat,
              input.gpsLng,
              state.departments,
            );
            for (const office of offices) {
              newAlerts.push({
                id: `al-${Date.now().toString(36)}-${deptType}-${office.id}`,
                liveEventId: id,
                departmentId: office.id,
                departmentType: deptType,
                reporterId: input.reporterId,
                feedAccessUrl: event.mediaPlaybackHls,
                gpsLat: input.gpsLat,
                gpsLng: input.gpsLng,
                aiSummary: null, // populated later if AI is enabled
                dispatchedAt: new Date().toISOString(),
                deliveryStatus: 'dispatched',
                acknowledgment: null,
                acknowledgedAt: null,
                acknowledgedBy: null,
              });
            }
          }
        }

        // A production broadcast must be created by the authenticated API before
        // the client advertises it or starts the publisher.
        let persistedEvent: Record<string, any> | null = null;
        if (IS_LIVE_ENVIRONMENT || isSupabaseConfigured) {
          const [device, app] = await Promise.all([captureDeviceFingerprint(), captureAppFingerprint()]);
          persistedEvent = await dataService.createLiveEvent({
            stream_id: event.streamId,
            title: input.title,
            reporter_id: event.reporterId,
            reporter_name: event.reporterName,
            accreditation_tier: event.accreditationTier,
            credibility_score: event.credibilityScore,
            gps_lat: event.gpsLat,
            gps_lng: event.gpsLng,
            state_code: event.stateCode,
            district_name: event.districtName,
            issue_category: event.issueCategory,
            tags: event.tags,
            language: event.language,
            visibility_mode: event.visibilityMode,
            alert_departments: event.alertDepartments,
            buffer_state: event.bufferState,
            buffer_seconds: event.bufferSeconds,
            status: event.status,
            priority_score: event.priorityScore,
            started_at: event.startedAt,
            device_context: {
              brand: device.brand?.slice(0, 80),
              model: device.model?.slice(0, 160),
              os: device.os.slice(0, 24),
              osVersion: device.osVersion.slice(0, 40),
              installationId: device.deviceUniqueId?.slice(0, 128),
              appVersion: app.version.slice(0, 40),
              appBuild: app.build?.slice(0, 40),
            },
          });

          if (IS_LIVE_ENVIRONMENT && (!persistedEvent?.id ||
            (!persistedEvent.studio_url && persistedEvent.stream_id !== event.streamId))) {
            return null;
          }
          if (persistedEvent?.id) {
            event.id = persistedEvent.id;
            if (typeof persistedEvent.stream_id === 'string') event.streamId = persistedEvent.stream_id;
            newAlerts.forEach((alert) => { alert.liveEventId = event.id; });
          }
          if (persistedEvent?.media_ingest_url) event.mediaIngestUrl = persistedEvent.media_ingest_url;
          if (persistedEvent?.media_playback_hls !== undefined) event.mediaPlaybackHls = persistedEvent.media_playback_hls;
          if (persistedEvent?.media_playback_webrtc !== undefined) event.mediaPlaybackWebrtc = persistedEvent.media_playback_webrtc;
          if (persistedEvent?.buffer_state) event.bufferState = persistedEvent.buffer_state;
          if (persistedEvent?.status) event.status = persistedEvent.status;
        }

        set((s) => ({
          events: [event, ...s.events],
          alerts: [...newAlerts, ...s.alerts],
        }));

        if (isSupabaseConfigured) {
          for (const al of newAlerts) {
            dataService.dispatchDepartmentAlert({
              live_event_id: al.liveEventId,
              department_id: al.departmentId,
              department_type: al.departmentType,
              reporter_id: al.reporterId,
              feed_access_url: al.feedAccessUrl,
              gps_lat: al.gpsLat,
              gps_lng: al.gpsLng,
              ai_summary: al.aiSummary,
              dispatched_at: al.dispatchedAt,
              delivery_status: al.deliveryStatus,
            }).catch(e => console.warn('[LMX] dispatchDepartmentAlert sync error:', e));
          }
        }

        return typeof persistedEvent?.studio_url === 'string'
          ? { ...event, studioUrl: persistedEvent.studio_url }
          : event;
      },

      clearBuffer: (eventId) =>
        set((s) => ({
          events: s.events.map((e) =>
            e.id === eventId
              ? { ...e, bufferState: 'cleared' as const, humanDecision: 'allow' as const }
              : e,
          ),
        })),

      setHumanDecision: (eventId, decision, note) => {
        set((s) => {
          const bufferState =
            decision === 'allow'
              ? ('cleared' as const)
              : decision === 'cut'
                ? ('cut' as const)
                : decision === 'escalate'
                  ? ('held' as const)
                  : ('cleared' as const);
          return {
            events: s.events.map((e) =>
              e.id === eventId ? { ...e, humanDecision: decision, bufferState } : e,
            ),
            moderationEvents: [
              {
                id: `mod-${Date.now().toString(36)}`,
                liveEventId: eventId,
                layer: 'human_buffer' as const,
                flagType: null,
                raisedBy: 'moderator',
                action: decision,
                note: note ?? null,
                createdAt: new Date().toISOString(),
              },
              ...s.moderationEvents,
            ],
          };
        });
        
        if (isSupabaseConfigured) {
          const state = get();
          dataService.updateLiveEvent(eventId, {
            human_decision: decision,
            buffer_state: decision === 'allow' ? 'cleared' : decision === 'cut' ? 'cut' : decision === 'escalate' ? 'held' : state.events.find(e => e.id === eventId)?.bufferState,
          }).catch(e => console.warn('[LMX] setHumanDecision sync error:', e));
          dataService.logModerationEvent({
            live_event_id: eventId,
            layer: 'human_buffer',
            action: decision,
            note: note || null,
            raised_by: useAuthStore.getState().user?.id ?? 'system',
          }).catch(e => console.warn('[LMX] logModerationEvent sync error:', e));
        }
      },

      incrementViewers: (eventId, delta = 1) => {
        set((s) => ({
          events: s.events.map((e) => {
            if (e.id !== eventId) return e;
            const viewerCount = Math.max(0, e.viewerCount + delta);
            const peakViewers = Math.max(e.peakViewers, viewerCount);
            const updated = { ...e, viewerCount, peakViewers };
            updated.priorityScore = computePriorityScore(updated);
            return updated;
          }),
        }));
        if (isSupabaseConfigured) {
          dataService.incrementViewerCount(eventId, delta).catch(() => {});
        }
      },

      endEvent: (eventId) => {
        let hash = '';
        set((s) => ({
          events: s.events.map((e) => {
            if (e.id === eventId) {
              hash = `sha-${Math.abs(hashStr(e.streamId + e.startedAt)).toString(16)}`;
              return {
                ...e,
                status: 'ended' as const,
                endedAt: new Date().toISOString(),
                contentHash: hash,
                retentionExpiry: new Date(Date.now() + 90 * 86400000).toISOString(),
              };
            }
            return e;
          }),
        }));
        if (isSupabaseConfigured) {
          dataService.endLiveEvent(eventId, hash).catch(e => console.warn('[LMX] endLiveEvent sync error:', e));
        }
      },

      enrichWithAI: (eventId, ai) => {
        if (!get().aiServiceEnabled) return; // AI optional — silently skip.
        set((s) => ({
          events: s.events.map((e) => {
            if (e.id !== eventId) return e;
            const merged: LiveEventAI = {
              ...(e.ai ?? neutralAI()),
              ...ai,
              aiEnabled: true,
              modelProvider: s.aiModelProvider,
              processedAt: new Date().toISOString(),
            };
            const updated = { ...e, ai: merged };
            updated.priorityScore = computePriorityScore(updated);
            return updated;
          }),
          // Backfill AI summary into any pending alerts for this event.
          alerts: s.alerts.map((al) =>
            al.liveEventId === eventId && ai.summary != null
              ? { ...al, aiSummary: ai.summary ?? null }
              : al,
          ),
        }));
      },

      acknowledgeAlert: (alertId, ack, by) => {
        if (isSupabaseConfigured) {
          dataService.acknowledgeDepartmentAlert(alertId, ack, by ?? 'department')
            .catch((e) => console.warn('[LMX] acknowledgeDepartmentAlert sync error:', e));
        }

        set((s) => {
          const alert = s.alerts.find((a) => a.id === alertId);
          if (!alert) return {};
          const updatedAlerts = s.alerts.map((a) =>
            a.id === alertId
              ? {
                  ...a,
                  acknowledgment: ack,
                  acknowledgedAt: new Date().toISOString(),
                  acknowledgedBy: by ?? 'department',
                }
              : a,
          );
          // Feed the reporter's credibility score (doc Section 12.6).
          let credibility = s.credibility;
          const existing = credibility.find((c) => c.reporterId === alert.reporterId);
          if (existing) {
            credibility = credibility.map((c) =>
              c.reporterId === alert.reporterId ? applyAckToCredibility(c, ack) : c,
            );
          }
          return { alerts: updatedAlerts, credibility };
        });
      },

      addDistribution: (dest) => {
        const created: DistributionDestination = {
          ...dest,
          id: `dist-${Date.now().toString(36)}`,
        };
        set((s) => ({ distribution: [...s.distribution, created] }));
        return created;
      },

      subscribeDepartment: (dept) => {
        const created: GovernmentDepartment = {
          ...dept,
          id: `dep-${Date.now().toString(36)}`,
        };
        set((s) => ({ departments: [...s.departments, created] }));
        return created;
      },
    }),
    {
      name: 'kshetra-live-exchange',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => IS_LIVE_ENVIRONMENT ? {} : ({
          aiServiceEnabled: state.aiServiceEnabled,
          aiModelProvider: state.aiModelProvider,
          // Persist user-created runtime data; seed arrays reset on load.
          alerts: state.alerts,
          credibility: state.credibility,
          distribution: state.distribution,
          currentReporterId: state.currentReporterId,
        }),
      merge: (persistedState, currentState) =>
        IS_LIVE_ENVIRONMENT ? currentState : ({ ...currentState, ...(persistedState as Partial<LiveExchangeState>) }),
    },
  ),
);

// Simple string hash for content-hash demo (mirrors simpleContentHash).
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h &= h;
  }
  return h;
}
