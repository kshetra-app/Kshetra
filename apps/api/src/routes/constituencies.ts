import type { FastifyInstance } from 'fastify';
import type { ConstituencyBrief } from '@kshetra/shared';
import {
  findConstituencyAtPoint,
  computeElectionAnalytics,
  PARTIES_13_LANG,
} from '@kshetra/shared';
import type { ConstituencyRecord } from '@kshetra/shared';
import * as fs from 'fs';
import * as path from 'path';
import {
  getConstituencies,
  getConstituency,
  getRawConstituency,
  getStateInfo,
  isStateSupported,
  searchConstituencies,
  getConstituencyElectionData,
  canonicalGeographyService,
  getCanonicalConstituencies,
  getCanonicalConstituency,
  getCanonicalConstituencyElectionData,
  getMLAProfile,
  getMLAProfilesForState,
  getMLAProfileForState,
  getCanonicalMLAProfile,
  getCanonicalMLAProfiles,
  getTSElectionHistory,
} from '../services/stateData';
import type { ConstituencyElectionSummary } from '../services/stateData';
import { sendApiError } from '../lib/replyHelper';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { isProductionLikeRuntime } from '../lib/runtimeEnvironment';

/** Preserve the legacy response field while keeping unavailable figures explicit. */
function toLegacyElection2023(recentElection: ConstituencyElectionSummary | null) {
  return {
    winner: recentElection?.winner ?? '',
    winnerName: recentElection?.winnerName ?? '',
    winnerVotes: recentElection?.winnerVotes ?? null,
    runnerUp: recentElection?.runnerUp ?? '',
    margin: recentElection?.margin ?? null,
    marginPercent: recentElection?.marginPercent ?? null,
  };
}

/** Convert only explicit election winner records; reject current-seat fallbacks. */
function constituencyToRecord(c: ConstituencyBrief): ConstituencyRecord | null {
  const elec = getConstituencyElectionData(c.stateCode, c.acNo);
  const rec = elec?.recentElection;
  if (!rec?.winner || !rec.electionYear) return null;

  const winnerVotes =
    rec.winnerVotes != null && Number.isFinite(rec.winnerVotes) && rec.winnerVotes > 0
      ? rec.winnerVotes
      : null;
  const margin =
    rec.margin != null && Number.isFinite(rec.margin) && rec.margin > 0 ? rec.margin : null;

  return {
    acNo: c.acNo,
    name: c.name,
    district: c.district,
    type: (c.reservationStatus as 'GEN' | 'SC' | 'ST') || 'GEN',
    winner: rec.winner,
    winnerVotes,
    runnerUp: rec.runnerUp,
    margin,
  };
}

// ─── AJV SCHEMAS FOR CONSTITUENCY ROUTES ───

const constituencyBriefSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    localizedNames: { type: 'object', additionalProperties: { type: 'string' } },
    parliamentaryConstituencyId: { type: 'string' },
    acNo: { type: 'integer' },
    stateCode: { type: 'string' },
    district: { type: 'string' },
    reservationStatus: { type: 'string' },
    currentParty: { type: 'string' },
    currentPartyId: { type: 'string' },
    currentMLA: { type: 'string' },
  },
  required: [
    'id',
    'name',
    'acNo',
    'stateCode',
    'district',
    'reservationStatus',
    'currentParty',
    'currentMLA',
  ],
};

const listConstituenciesSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
    },
    required: ['stateCode'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        count: { type: 'number' },
        data: {
          type: 'array',
          items: constituencyBriefSchema,
        },
      },
      required: ['state', 'count', 'data'],
    },
  },
};

const getConstituencyDetailSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
      constituencyId: { type: 'string', minLength: 1, maxLength: 64 },
    },
    required: ['stateCode', 'constituencyId'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        ...constituencyBriefSchema.properties,
        electoralStatistics: {
          type: 'object',
          properties: {
            year: { type: 'integer' },
            registeredElectors: { type: 'integer' },
            votesPolled: { type: 'integer' },
            turnoutPercent: { type: 'number' },
            sourceUrl: { type: 'string' },
          },
          required: ['year', 'registeredElectors', 'votesPolled', 'turnoutPercent', 'sourceUrl'],
        },
        censusStatistics: {
          type: 'object',
          properties: {
            year: { type: 'integer' },
            population: { type: 'integer' },
            urbanPercent: { type: 'number' },
            literacyPercent: { type: 'number' },
            scheduledCastePercent: { type: 'number' },
            scheduledTribePercent: { type: 'number' },
            sourceUrl: { type: 'string' },
            boundarySourceUrl: { type: 'string' },
          },
          required: [
            'year',
            'population',
            'urbanPercent',
            'literacyPercent',
            'scheduledCastePercent',
            'scheduledTribePercent',
            'sourceUrl',
            'boundarySourceUrl',
          ],
        },
        recentElection: {
          type: ['object', 'null'],
          properties: {
            electionYear: { type: ['integer', 'null'] },
            electionType: { type: ['string', 'null'], enum: ['GENERAL', 'BYPOLL', null] },
            winner: { type: 'string' },
            winnerName: { type: 'string' },
            winnerVotes: { type: ['number', 'null'] },
            runnerUp: { type: 'string' },
            margin: { type: ['number', 'null'] },
            marginPercent: { type: ['number', 'null'] },
          },
          required: ['electionYear', 'electionType', 'winner', 'winnerName', 'runnerUp'],
        },
        elections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              electionYear: { type: ['integer', 'null'] },
              electionType: { type: ['string', 'null'], enum: ['GENERAL', 'BYPOLL', null] },
              winner: { type: 'string' },
              winnerName: { type: 'string' },
              winnerVotes: { type: ['number', 'null'] },
              runnerUp: { type: 'string' },
              margin: { type: ['number', 'null'] },
              marginPercent: { type: ['number', 'null'] },
            },
            required: ['electionYear', 'electionType', 'winner', 'winnerName'],
          },
        },
        election2023: {
          type: 'object',
          properties: {
            winner: { type: 'string' },
            winnerName: { type: 'string' },
            winnerVotes: { type: ['number', 'null'] },
            runnerUp: { type: 'string' },
            margin: { type: ['number', 'null'] },
            marginPercent: { type: ['number', 'null'] },
          },
          required: ['winner', 'winnerName', 'winnerVotes', 'runnerUp', 'margin', 'marginPercent'],
        },
      },
      required: [
        'id',
        'name',
        'acNo',
        'stateCode',
        'district',
        'reservationStatus',
        'currentParty',
        'currentMLA',
      ],
    },
  },
};

const searchConstituenciesSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
    },
    required: ['stateCode'],
  },
  querystring: {
    type: 'object',
    properties: {
      q: { type: 'string', maxLength: 100 },
      party: { type: 'string', maxLength: 30 },
      district: { type: 'string', maxLength: 50 },
      type: { type: 'string', enum: ['GEN', 'SC', 'ST'] },
      minMargin: { type: 'string', pattern: '^[0-9]+$' },
      maxMargin: { type: 'string', pattern: '^[0-9]+$' },
      sort: { type: 'string', enum: ['name', 'margin_asc', 'margin_desc', 'acNo'] },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        count: { type: 'number' },
        data: {
          type: 'array',
          items: constituencyBriefSchema,
        },
      },
      required: ['state', 'count', 'data'],
    },
  },
};

const analyticsSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
    },
    required: ['stateCode'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        totalConstituencies: { type: 'number' },
        geographicalConstituencies: { type: 'number' },
        electionResultsCoverage: {
          type: 'object',
          properties: {
            constituenciesWithElectionWinners: { type: 'number' },
            constituenciesWithoutElectionWinners: { type: 'number' },
            winnerCoveragePercentage: { type: 'number' },
            constituenciesWithUsableMargins: { type: 'number' },
            constituenciesWithoutUsableMargins: { type: 'number' },
            marginCoveragePercentage: { type: 'number' },
          },
          required: [
            'constituenciesWithElectionWinners',
            'constituenciesWithoutElectionWinners',
            'winnerCoveragePercentage',
            'constituenciesWithUsableMargins',
            'constituenciesWithoutUsableMargins',
            'marginCoveragePercentage',
          ],
        },
        totalDistricts: { type: 'number' },
        partySummary: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              party: { type: 'string' },
              seats: { type: 'number' },
              percentage: { type: 'number' },
            },
            required: ['party', 'seats', 'percentage'],
          },
        },
        districts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              totalSeats: { type: 'number' },
              dominantParty: { type: 'string' },
              parties: { type: 'object', additionalProperties: { type: 'number' } },
            },
            required: ['name', 'totalSeats', 'dominantParty', 'parties'],
          },
        },
        reservationCounts: {
          type: 'object',
          properties: {
            GEN: { type: 'number' },
            SC: { type: 'number' },
            ST: { type: 'number' },
          },
          required: ['GEN', 'SC', 'ST'],
        },
        margins: {
          type: 'object',
          properties: {
            closest: {
              type: 'object',
              properties: {
                constituency: { type: ['string', 'null'] },
                margin: { type: ['number', 'null'] },
              },
              required: ['constituency', 'margin'],
            },
            biggest: {
              type: 'object',
              properties: {
                constituency: { type: ['string', 'null'] },
                margin: { type: ['number', 'null'] },
              },
              required: ['constituency', 'margin'],
            },
          },
          required: ['closest', 'biggest'],
        },
      },
      required: [
        'state',
        'totalConstituencies',
        'geographicalConstituencies',
        'electionResultsCoverage',
        'totalDistricts',
        'partySummary',
        'districts',
        'reservationCounts',
        'margins',
      ],
    },
  },
};

const mlaProfileSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
      acNo: { type: 'string', pattern: '^[0-9]+$' },
    },
    required: ['stateCode', 'acNo'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        acNo: { type: 'number' },
        profile: { type: 'object', additionalProperties: true },
      },
      required: ['state', 'acNo', 'profile'],
    },
  },
};

const mlaListSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
    },
    required: ['stateCode'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        count: { type: 'number' },
        profiles: {
          type: 'array',
          items: { type: 'object', additionalProperties: true },
        },
      },
      required: ['state', 'count', 'profiles'],
    },
  },
};

const electionsSchema = {
  params: {
    type: 'object',
    properties: {
      stateCode: { type: 'string', pattern: '^[A-Z]{2}$' },
    },
    required: ['stateCode'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        state: { type: 'string' },
        count: { type: 'number' },
        elections: {
          type: 'array',
          items: { type: 'object', additionalProperties: true },
        },
      },
      required: ['state', 'count', 'elections'],
    },
  },
};

const locateSchema = {
  querystring: {
    type: 'object',
    properties: {
      lat: { type: 'string', minLength: 1 },
      lng: { type: 'string', minLength: 1 },
    },
    required: ['lat', 'lng'],
  },
  response: {
    200: {
      type: 'object',
      properties: {
        latitude: { type: 'number' },
        longitude: { type: 'number' },
        constituency: {
          anyOf: [constituencyBriefSchema, { type: 'null' }],
        },
        message: { type: 'string' },
      },
      required: ['latitude', 'longitude', 'constituency'],
    },
  },
};

export async function constituencyRoutes(app: FastifyInstance) {
  /** 1. GET /states/:stateCode/constituencies */
  app.get(
    '/states/:stateCode/constituencies',
    {
      schema: listConstituenciesSchema,
    },
    async (request, reply) => {
      const { stateCode } = request.params as { stateCode: string };
      const code = stateCode.toUpperCase();

      // Strangler pattern: Query canonical geography when Supabase is configured (fail-closed on error)
      if (isSupabaseConfigured || isProductionLikeRuntime()) {
        try {
          const dbConstituencies = await canonicalGeographyService.getConstituencies(code);
          if (dbConstituencies && dbConstituencies.length > 0) {
            return {
              state: code,
              count: dbConstituencies.length,
              data: dbConstituencies,
            };
          }
          if (isProductionLikeRuntime()) {
            return sendApiError(
              reply,
              request,
              isSupabaseConfigured ? 404 : 503,
              isSupabaseConfigured ? 'Not Found' : 'Service Unavailable',
              isSupabaseConfigured
                ? `State ${code} has no constituency data available`
                : 'Live constituency data is unavailable because the database is not configured.',
              { code: isSupabaseConfigured ? 'NOT_FOUND' : 'DATA_SOURCE_UNAVAILABLE' },
            );
          }
        } catch (err: any) {
          app.log.error(
            { err: err?.message, stateCode: code },
            'Exception querying database for constituencies',
          );
          return sendApiError(
            reply,
            request,
            500,
            'Internal Server Error',
            'Database error retrieving constituencies',
            {
              code: 'DATABASE_ERROR',
            },
          );
        }
      }

      const data = getConstituencies(code);

      if (data.length === 0) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `State ${code} has no constituency data available`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      return {
        state: code,
        count: data.length,
        data,
      };
    },
  );

  /** 2. GET /states/:stateCode/constituencies/:constituencyId */
  app.get<{
    Params: { stateCode: string; constituencyId: string };
  }>(
    '/states/:stateCode/constituencies/:constituencyId',
    {
      schema: getConstituencyDetailSchema,
    },
    async (request, reply) => {
      const { stateCode, constituencyId } = request.params;
      const code = stateCode.toUpperCase();
      let acNo = parseInt(constituencyId, 10);
      if (isNaN(acNo) && constituencyId.includes('-AC-')) {
        const parts = constituencyId.split('-AC-');
        acNo = parseInt(parts[1], 10);
      }

      // Strangler pattern: Query canonical geography when Supabase is configured (fail-closed on error)
      if (isSupabaseConfigured || isProductionLikeRuntime()) {
        try {
          const row = !isNaN(acNo)
            ? await canonicalGeographyService.getConstituency(code, acNo)
            : ((await canonicalGeographyService.getConstituencies(code)).find(
                (candidate) =>
                  candidate.name.toLowerCase() === constituencyId.toLowerCase() ||
                  candidate.id.toLowerCase() === constituencyId.toLowerCase(),
              ) ?? null);
          if (row) {
            const electionData =
              code === 'KA'
                ? getCitedArchiveElectionData(code, row.acNo)
                : await getCanonicalConstituencyElectionData(code, row.acNo);
            const electionRows = electionData?.elections ?? [];
            const recentElection = electionData?.recentElection ?? electionRows[0] ?? null;
            const elections = withHistoricalByElections(
              code,
              row.acNo,
              electionRows,
              recentElection,
            );
            const election2023 = toLegacyElection2023(
              elections.find((election) => election.electionYear === 2023) ?? null,
            );
            const statistics = row.internalId
              ? await canonicalGeographyService
                  .getConstituencyStatistics(row.internalId)
                  .catch((error: unknown) => {
                    app.log.warn({ err: error, code, acNo }, 'Constituency statistics unavailable');
                    return {};
                  })
              : {};

            return {
              ...row,
              recentElection,
              elections,
              election2023,
              ...statistics,
            };
          }
          if (isProductionLikeRuntime()) {
            return sendApiError(
              reply,
              request,
              isSupabaseConfigured ? 404 : 503,
              isSupabaseConfigured ? 'Not Found' : 'Service Unavailable',
              isSupabaseConfigured
                ? `Constituency ${constituencyId} in ${code} not found`
                : 'Live constituency data is unavailable because the database is not configured.',
              { code: isSupabaseConfigured ? 'NOT_FOUND' : 'DATA_SOURCE_UNAVAILABLE' },
            );
          }
        } catch (err: any) {
          app.log.error(
            { err: err?.message, stateCode: code, acNo },
            'Exception querying database for constituency detail',
          );
          return sendApiError(
            reply,
            request,
            500,
            'Internal Server Error',
            'Database error retrieving constituency detail',
            {
              code: 'DATABASE_ERROR',
            },
          );
        }
      }

      if (isProductionLikeRuntime()) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `Constituency ${constituencyId} in ${code} not found`,
          { code: 'NOT_FOUND' },
        );
      }

      const brief = !isNaN(acNo)
        ? getConstituency(code, acNo)
        : getConstituencies(code).find(
            (c) =>
              c.name.toLowerCase() === constituencyId.toLowerCase() ||
              c.id.toLowerCase() === constituencyId.toLowerCase(),
          );

      if (!brief) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `Constituency ${constituencyId} in ${code} not found`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      const electionData =
        code === 'KA'
          ? getCitedArchiveElectionData(code, brief.acNo)
          : getConstituencyElectionData(code, brief.acNo);
      const electionRows = electionData?.elections ?? [];
      const recentElection = electionData?.recentElection ?? electionRows[0] ?? null;
      const elections = withHistoricalByElections(code, brief.acNo, electionRows, recentElection);

      // @deprecated LEGACY COMPATIBILITY ALIAS (CTO Directive 085)
      // Preserved for unmigrated clients; missing result metrics remain null.
      const election2023 = toLegacyElection2023(
        elections.find((election) => election.electionYear === 2023) ?? null,
      );

      return {
        ...brief,
        recentElection,
        elections,
        election2023,
      };
    },
  );

  /** 3. GET /states/:stateCode/constituencies/search */
  app.get<{
    Params: { stateCode: string };
    Querystring: {
      q?: string;
      party?: string;
      district?: string;
      type?: 'GEN' | 'SC' | 'ST';
      minMargin?: string;
      maxMargin?: string;
      sort?: 'name' | 'margin_asc' | 'margin_desc' | 'acNo';
    };
  }>(
    '/states/:stateCode/constituencies/search',
    {
      schema: searchConstituenciesSchema,
    },
    async (request, reply) => {
      const { stateCode } = request.params;
      const { q, party, district, type, minMargin, maxMargin, sort } = request.query;
      const code = stateCode.toUpperCase();
      let allBriefs = getConstituencies(code);
      if (isSupabaseConfigured || isProductionLikeRuntime()) {
        try {
          const dbAcs = await canonicalGeographyService.getConstituencies(code);
          if (dbAcs && dbAcs.length > 0) {
            allBriefs = dbAcs;
          } else if (isProductionLikeRuntime()) {
            if (!isSupabaseConfigured) {
              return sendApiError(
                reply,
                request,
                503,
                'Service Unavailable',
                'Live constituency data is unavailable because the database is not configured.',
                { code: 'DATA_SOURCE_UNAVAILABLE' },
              );
            }
            allBriefs = [];
          }
        } catch (err: any) {
          if (isProductionLikeRuntime()) {
            return sendApiError(
              reply,
              request,
              500,
              'Internal Server Error',
              'Database error retrieving constituencies',
              { code: 'DATABASE_ERROR' },
            );
          }
        }
      }

      if (allBriefs.length === 0) {
        return { state: code, count: 0, data: [] };
      }

      let results = allBriefs;

      if (q) {
        const lower = q.toLowerCase();
        results = results.filter(
          (c) =>
            c.name.toLowerCase().includes(lower) ||
            Object.values(c.localizedNames ?? {}).some((name) =>
              name.toLowerCase().includes(lower),
            ) ||
            c.district.toLowerCase().includes(lower) ||
            c.currentMLA.toLowerCase().includes(lower) ||
            c.id.toLowerCase().includes(lower) ||
            String(c.acNo).includes(lower),
        );
      }
      if (party) {
        const p = party.toUpperCase();
        results = results.filter((c) => c.currentParty.toUpperCase() === p);
      }
      if (district) {
        const d = district.toLowerCase();
        results = results.filter((c) => c.district.toLowerCase() === d);
      }
      if (type) {
        const t = type.toUpperCase();
        results = results.filter((c) => c.reservationStatus === t);
      }
      if (minMargin || maxMargin) {
        const min = minMargin ? parseInt(minMargin, 10) : -Infinity;
        const max = maxMargin ? parseInt(maxMargin, 10) : Infinity;
        results = results.filter((c) => {
          const raw = getRawConstituency(code, c.acNo);
          const m =
            raw?.margin2025 ??
            raw?.margin2024 ??
            raw?.margin2023 ??
            raw?.margin2022 ??
            raw?.margin2021 ??
            raw?.margin ??
            0;
          return m >= min && m <= max;
        });
      }

      const sorted = [...results];
      switch (sort) {
        case 'name':
          sorted.sort((a, b) => a.name.localeCompare(b.name));
          break;
        case 'margin_asc':
          sorted.sort((a, b) => {
            const rawA = getRawConstituency(code, a.acNo);
            const rawB = getRawConstituency(code, b.acNo);
            const mA =
              rawA?.margin2025 ??
              rawA?.margin2024 ??
              rawA?.margin2023 ??
              rawA?.margin2022 ??
              rawA?.margin ??
              0;
            const mB =
              rawB?.margin2025 ??
              rawB?.margin2024 ??
              rawB?.margin2023 ??
              rawB?.margin2022 ??
              rawB?.margin ??
              0;
            return mA - mB;
          });
          break;
        case 'margin_desc':
          sorted.sort((a, b) => {
            const rawA = getRawConstituency(code, a.acNo);
            const rawB = getRawConstituency(code, b.acNo);
            const mA =
              rawA?.margin2025 ??
              rawA?.margin2024 ??
              rawA?.margin2023 ??
              rawA?.margin2022 ??
              rawA?.margin ??
              0;
            const mB =
              rawB?.margin2025 ??
              rawB?.margin2024 ??
              rawB?.margin2023 ??
              rawB?.margin2022 ??
              rawB?.margin ??
              0;
            return mB - mA;
          });
          break;
        default:
          sorted.sort((a, b) => a.acNo - b.acNo);
      }

      return {
        state: code,
        count: sorted.length,
        data: sorted,
      };
    },
  );

  /** 4. GET /states/:stateCode/analytics */
  app.get<{ Params: { stateCode: string } }>(
    '/states/:stateCode/analytics',
    {
      schema: analyticsSchema,
    },
    async (request, reply) => {
      const { stateCode } = request.params;
      const code = stateCode.toUpperCase();

      if (code !== 'TS') {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `State ${stateCode} not supported yet`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      if (isProductionLikeRuntime()) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Election analytics are unavailable until the production election-results dataset is complete and verified.',
          { code: 'ELECTION_ANALYTICS_UNAVAILABLE' },
        );
      }

      const constituencies = getConstituencies('TS');
      const records = constituencies
        .map(constituencyToRecord)
        .filter((record): record is ConstituencyRecord => record !== null);
      if (records.length === 0) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Election analytics are unavailable because no election winner records are available.',
          { code: 'ELECTION_RESULTS_UNAVAILABLE' },
        );
      }
      const analytics = computeElectionAnalytics(records);
      const marginsWithUsableValues = records.filter((record) => record.margin != null).length;

      return {
        state: 'TS',
        geographicalConstituencies: constituencies.length,
        electionResultsCoverage: {
          constituenciesWithElectionWinners: records.length,
          constituenciesWithoutElectionWinners: constituencies.length - records.length,
          winnerCoveragePercentage:
            constituencies.length > 0
              ? parseFloat(((records.length / constituencies.length) * 100).toFixed(1))
              : 0,
          constituenciesWithUsableMargins: marginsWithUsableValues,
          constituenciesWithoutUsableMargins: constituencies.length - marginsWithUsableValues,
          marginCoveragePercentage:
            constituencies.length > 0
              ? parseFloat(((marginsWithUsableValues / constituencies.length) * 100).toFixed(1))
              : 0,
        },
        ...analytics,
      };
    },
  );

  /** 5. GET /states/:stateCode/mla/:acNo */
  app.get<{
    Params: { stateCode: string; acNo: string };
  }>(
    '/states/:stateCode/mla/:acNo',
    {
      schema: mlaProfileSchema,
    },
    async (request, reply) => {
      const { stateCode, acNo } = request.params;
      const code = stateCode.toUpperCase();

      const state = getStateInfo(code);
      if (!state || state.totalSeats < 1) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `State ${stateCode} not supported yet`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      const num = parseInt(acNo, 10);
      if (!Number.isSafeInteger(num) || num < 1 || num > state.totalSeats) {
        return sendApiError(reply, request, 400, 'Bad Request', 'Invalid AC number', {
          code: 'FST_ERR_VALIDATION',
        });
      }

      const profile =
        code === 'TS' && !isProductionLikeRuntime()
          ? getMLAProfile(num)
          : await getCanonicalMLAProfile(code, num);
      if (!profile) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `MLA profile for AC #${num} not available yet`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      return { state: code, acNo: num, profile };
    },
  );

  const PODIUM_DIR = path.resolve(__dirname, '../../../../data/historical/podiums');
  const assemblyArchiveBoundaryYears = new Map([
    // ECI describes the previous J&K delimitation in its 2022 final order.
    // https://www.eci.gov.in/Documents/Delimitation/DelimitedLandscapeOfUnionTerritoryOfJammuKashmir.pdf
    ['JK', { orderYear: 2022, previousId: '1995', orderId: '2022' }],
    // ECI's 2023 final publication identifies the previous Assam order as 1976 (archive ID 3).
    // https://www.eci.gov.in/Documents/Delimitation/DELIMITATIONASSAM_UPDATED.pdf
    ['AS', { orderYear: 2023, previousId: '3', orderId: '2023' }],
  ]);
  const telanganaResultSources = new Map([
    [1999, 'https://ceotelangana.nic.in/Archives/StasticalReports/StatRep_AP_1999.pdf'],
    [2004, 'https://ceotelangana.nic.in/GE_2004/Statistical_Report_2004.pdf'],
    [
      2023,
      'https://www.eci.gov.in/eci-backend/public/all_files/full-statistical-reports/telangana/2023/Detailed_Results.pdf',
    ],
  ]);
  const serverPodiumCache = new Map<string, any>();

  function loadServerPodium(stateCode: string): any | null {
    const code = stateCode.toUpperCase();
    if (serverPodiumCache.has(code)) return serverPodiumCache.get(code);
    const file = path.join(PODIUM_DIR, `${code.toLowerCase()}-podium.json`);
    if (!fs.existsSync(file)) return null;
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const boundary = assemblyArchiveBoundaryYears.get(code);
      if (code === 'TS' || boundary) {
        for (const contests of Object.values(data)) {
          if (!Array.isArray(contests)) continue;
          for (const contest of contests) {
            if (boundary) {
              if (Number.isSafeInteger(contest?.year) && contest.year !== boundary.orderYear) {
                contest.delimitationId =
                  contest.year < boundary.orderYear ? boundary.previousId : boundary.orderId;
              }
              continue;
            }
            const source = telanganaResultSources.get(contest?.year);
            if (source && !contest.resultSourceUrl) contest.resultSourceUrl = source;
            // Old archive exports used the current name as the translation of the recorded TRS code.
            for (const candidate of [
              contest?.winner,
              contest?.firstRunnerUp,
              contest?.secondRunnerUp,
            ]) {
              if (candidate?.party === 'TRS') candidate.localizedParties = PARTIES_13_LANG.TRS;
            }
          }
        }
      }
      serverPodiumCache.set(code, data);
      return data;
    } catch {
      return null;
    }
  }

  function getCitedArchiveElectionData(stateCode: string, acNo: number, byElectionsOnly = false) {
    const contests: unknown = loadServerPodium(stateCode)?.[acNo];
    if (!Array.isArray(contests)) return null;
    const elections: ConstituencyElectionSummary[] = contests
      .filter(
        (contest) =>
          Number.isSafeInteger(contest?.year) &&
          (contest.electionType === 'GENERAL' || contest.electionType === 'BYPOLL') &&
          (!byElectionsOnly || contest.electionType === 'BYPOLL') &&
          typeof contest.resultSourceUrl === 'string' &&
          contest.resultSourceUrl.startsWith('https://') &&
          typeof contest.winner?.party === 'string' &&
          contest.winner.party.trim() &&
          typeof contest.winner.name === 'string' &&
          contest.winner.name.trim(),
      )
      .map((contest) => {
        const winnerVotes = Number.isSafeInteger(contest.winner.votes)
          ? contest.winner.votes
          : null;
        const runnerUpVotes = contest.firstRunnerUp?.votes;
        const margin =
          winnerVotes !== null &&
          Number.isSafeInteger(runnerUpVotes) &&
          runnerUpVotes >= 0 &&
          winnerVotes >= runnerUpVotes
            ? winnerVotes - runnerUpVotes
            : null;
        const marginPercent =
          margin !== null &&
          Number.isSafeInteger(contest.totalValidVotes) &&
          contest.totalValidVotes > 0 &&
          contest.totalValidVotes >= winnerVotes
            ? Math.round((margin * 10_000) / contest.totalValidVotes) / 100
            : null;
        return {
          electionYear: contest.year,
          electionType: contest.electionType,
          winner: contest.winner.party,
          winnerName: contest.winner.name,
          winnerVotes,
          runnerUp: contest.firstRunnerUp?.party ?? '',
          margin,
          marginPercent,
        };
      })
      .sort((a, b) => b.electionYear! - a.electionYear!);
    return elections.length ? { recentElection: elections[0], elections } : null;
  }

  function withHistoricalByElections(
    stateCode: string,
    acNo: number,
    electionRows: ConstituencyElectionSummary[],
    recentElection: ConstituencyElectionSummary | null,
  ) {
    const existing = electionRows.length ? electionRows : recentElection ? [recentElection] : [];
    if (stateCode === 'KA') return existing;

    const additions = (getCitedArchiveElectionData(stateCode, acNo, true)?.elections ?? []).filter(
      (contest) =>
        !existing.some(
          (row) =>
            row.electionYear === contest.electionYear &&
            (row.electionType === 'BYPOLL' ||
              (row.electionType === null &&
                row.winner === contest.winner &&
                row.winnerVotes !== null &&
                row.winnerVotes === contest.winnerVotes)),
        ),
    );
    if (!additions.length) return existing;
    return [...existing, ...additions].sort(
      (a, b) => (b.electionYear ?? 0) - (a.electionYear ?? 0),
    );
  }

  /** 6. GET /states/:stateCode/mla */
  app.get<{ Params: { stateCode: string } }>('/states/:stateCode/mla', async (request, reply) => {
    const { stateCode } = request.params;
    const code = stateCode.toUpperCase();
    const profiles = await getCanonicalMLAProfiles(code);

    if (!profiles || profiles.length === 0) {
      return sendApiError(
        reply,
        request,
        404,
        'Not Found',
        `State ${stateCode} has no MLA profiles available`,
        {
          code: 'NOT_FOUND',
        },
      );
    }

    return {
      state: code,
      count: profiles.length,
      profiles,
    };
  });

  /** 6b. GET /states/:stateCode/constituencies/:acNo/mla */
  app.get<{ Params: { stateCode: string; acNo: string } }>(
    '/states/:stateCode/constituencies/:acNo/mla',
    async (request, reply) => {
      const { stateCode, acNo } = request.params;
      const code = stateCode.toUpperCase();
      const acNum = parseInt(acNo, 10);
      const profile = await getCanonicalMLAProfile(code, acNum);

      if (!profile) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `MLA profile not found for state ${code} AC ${acNo}`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      return profile;
    },
  );

  /** 6c. GET /states/:stateCode/podium */
  app.get<{ Params: { stateCode: string } }>(
    '/states/:stateCode/podium',
    async (request, reply) => {
      const { stateCode } = request.params;
      const code = stateCode.toUpperCase();
      const data = loadServerPodium(code);

      if (!data) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `Podium records not found for state ${code}`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      return data;
    },
  );

  /** Compact election history for the state map and Explore directory. */
  app.get<{ Params: { stateCode: string } }>(
    '/states/:stateCode/podium-summary',
    async (request, reply) => {
      const code = request.params.stateCode.toUpperCase();
      const podiumByConstituency = loadServerPodium(code);

      if (!podiumByConstituency) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `Podium records not found for state ${code}`,
          { code: 'NOT_FOUND' },
        );
      }

      const data = Object.entries(podiumByConstituency).flatMap(
        ([rawAcNo, contests]: [string, any]) => {
          const acNo = Number(rawAcNo);
          if (!Number.isInteger(acNo) || acNo <= 0 || !Array.isArray(contests)) return [];

          const ordered = contests
            .filter(
              (contest: any) => Number.isInteger(contest?.year) && contest?.winner?.party?.trim(),
            )
            .sort((left: any, right: any) => right.year - left.year);
          const latest = ordered[0];
          if (!latest) return [];

          const history = ordered.flatMap((contest: any) => {
            if (!contest.winner.name?.trim() || !contest.constituencyName?.trim()) return [];
            const winnerVotes = contest.winner.votes;
            const runnerUpVotes = contest.firstRunnerUp?.votes;
            const margin =
              Number.isSafeInteger(winnerVotes) &&
              Number.isSafeInteger(runnerUpVotes) &&
              runnerUpVotes >= 0 &&
              winnerVotes >= runnerUpVotes
                ? winnerVotes - runnerUpVotes
                : null;
            return [
              {
                year: contest.year,
                constituencyName: contest.constituencyName.trim(),
                winnerName: contest.winner.name.trim(),
                winnerParty: contest.winner.party.trim(),
                margin,
                electionType:
                  contest.electionType === 'BYPOLL'
                    ? 'BYPOLL'
                    : contest.electionType === 'GENERAL'
                      ? 'GENERAL'
                      : undefined,
                resultSourceUrl: contest.resultSourceUrl,
              },
            ];
          });
          return [{ acNo, year: latest.year, winnerParty: latest.winner.party.trim(), history }];
        },
      );

      return { state: code, count: data.length, data };
    },
  );

  /** 6d. GET /states/:stateCode/constituencies/:acNo/podium */
  app.get<{ Params: { stateCode: string; acNo: string } }>(
    '/states/:stateCode/constituencies/:acNo/podium',
    async (request, reply) => {
      const { stateCode, acNo } = request.params;
      const code = stateCode.toUpperCase();
      const data = loadServerPodium(code);

      if (!data) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `Podium records not found for state ${code}`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      const contests = data[acNo] || data[parseInt(acNo, 10)] || [];
      return contests;
    },
  );

  /** 7. GET /states/:stateCode/elections */
  app.get<{ Params: { stateCode: string } }>(
    '/states/:stateCode/elections',
    {
      schema: electionsSchema,
    },
    async (request, reply) => {
      const { stateCode } = request.params;
      const code = stateCode.toUpperCase();

      if (code !== 'TS') {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `State ${stateCode} not supported yet`,
          {
            code: 'NOT_FOUND',
          },
        );
      }

      const elections = getTSElectionHistory();

      return {
        state: 'TS',
        count: elections.length,
        elections,
      };
    },
  );

  /** 8. GET /constituencies/locate */
  app.get<{
    Querystring: { lat: string; lng: string };
  }>(
    '/constituencies/locate',
    {
      schema: locateSchema,
    },
    async (request, reply) => {
      const { lat, lng } = request.query;

      const latitude = parseFloat(lat);
      const longitude = parseFloat(lng);

      if (isNaN(latitude) || isNaN(longitude)) {
        return sendApiError(
          reply,
          request,
          400,
          'Bad Request',
          'lat and lng must be valid numbers',
          {
            code: 'FST_ERR_VALIDATION',
          },
        );
      }

      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        return sendApiError(
          reply,
          request,
          400,
          'Bad Request',
          'Latitude must be between -90 and 90, Longitude between -180 and 180',
          {
            code: 'FST_ERR_VALIDATION',
          },
        );
      }

      const result = await canonicalGeographyService.locatePoint({ lat: latitude, lng: longitude });

      return {
        latitude: result.latitude,
        longitude: result.longitude,
        constituency: result.constituency,
        message: result.message,
      };
    },
  );

  /** 9. GET /constituencies/locate/pin/:pinCode (JOB 016) */
  app.get<{
    Params: { pinCode: string };
  }>(
    '/constituencies/locate/pin/:pinCode',
    {
      schema: {
        params: {
          type: 'object',
          properties: {
            pinCode: { type: 'string', pattern: '^\\d{6}$' },
          },
          required: ['pinCode'],
        },
      },
    },
    async (request, reply) => {
      const { pinCode } = request.params;
      const result = await canonicalGeographyService.locateByPinCode(pinCode);
      if (!result.singleMatch && result.candidates.length === 0) {
        return sendApiError(reply, request, 404, 'Not Found', result.message, {
          code: 'PIN_NOT_FOUND',
        });
      }
      return result;
    },
  );

  /** 10. GET /constituencies/:stateCode/:acNo/hierarchy (JOB 013) */
  app.get<{
    Params: { stateCode: string; acNo: string };
  }>(
    '/constituencies/:stateCode/:acNo/hierarchy',
    {
      schema: {
        params: {
          type: 'object',
          properties: {
            stateCode: { type: 'string', minLength: 2, maxLength: 5 },
            acNo: { type: 'string', pattern: '^\\d+$' },
          },
          required: ['stateCode', 'acNo'],
        },
      },
    },
    async (request, reply) => {
      const { stateCode, acNo } = request.params;
      const hierarchy = await canonicalGeographyService.getSubConstituencyHierarchy(
        stateCode,
        parseInt(acNo, 10),
      );
      if (!hierarchy) {
        return sendApiError(
          reply,
          request,
          404,
          'Not Found',
          `Sub-constituency hierarchy not found for state ${stateCode.toUpperCase()} AC ${acNo}`,
          { code: 'HIERARCHY_NOT_FOUND' },
        );
      }
      return hierarchy;
    },
  );
}
