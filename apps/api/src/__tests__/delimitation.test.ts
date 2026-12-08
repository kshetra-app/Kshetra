/**
 * apps/api/src/__tests__/delimitation.test.ts
 *
 * Milestone W020-G5 — Delimitation API Fastify Route Integration Tests
 * Specification: PLAN-W020-G5-REV-1.2.md (Phases 3 & 4)
 *
 * Verifies all 14 delimitation endpoints against live Fastify instance:
 * 1.  GET  /api/v1/delimitation/projections
 * 2.  GET  /api/v1/delimitation/projections/:stateCode
 * 3.  GET  /api/v1/delimitation/timeline
 * 4.  GET  /api/v1/delimitation/status
 * 5.  GET  /api/v1/delimitation/gainers-losers
 * 6.  POST /api/v1/delimitation/monitor-webhook
 * 7.  GET  /api/v1/delimitation/impact/:pinCode
 * 8.  GET  /api/v1/delimitation/simulate/:stateCode
 * 9.  GET  /api/v1/delimitation/reservation
 * 10. GET  /api/v1/delimitation/reservation/:stateCode
 * 11. GET  /api/v1/delimitation/compare
 * 12. GET  /api/v1/delimitation/mla-impact/:stateCode
 * 13. GET  /api/v1/delimitation/party-projections/:stateCode
 * 14. GET  /api/v1/delimitation/methodology
 *
 * Invariant Assurances:
 * - All success responses conform to ECC-001 ApiSuccessEnvelope<T>
 * - Ingress safety limits: MAX_SAFE_REQUESTED_SEATS = 10000 enforced
 * - Fail-closed monitor webhook authentication (401 on missing/wrong token)
 * - Structured 404 UNSUPPORTED_GEOGRAPHY for unmapped states
 * - Article 332 mathematical conservation bitwise assertions
 * - Scenario enclosure completeness (10 mandatory attributes)
 */

import { buildApp } from '../server';
import type { FastifyInstance } from 'fastify';
import { delimitationService, MAX_SAFE_REQUESTED_SEATS } from '../services/delimitationService';

describe('Delimitation Engine Foundation Routes (W020-G5)', () => {
  let app: FastifyInstance;
  const testSecret = 'test-kshetra-monitor-secret-token-xyz';

  beforeAll(async () => {
    process.env.KSHETRA_MONITOR_SECRET = testSecret;
    app = await buildApp();
  });

  afterAll(async () => {
    delete process.env.KSHETRA_MONITOR_SECRET;
    await app.close();
  });

  describe('Route 1: GET /api/v1/delimitation/projections', () => {
    it('returns 200 with standard ECC-001 envelope and state projections', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/projections',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.requestId).toBeDefined();
      expect(json.timestamp).toBeDefined();
      expect(json.data).toBeDefined();
      expect(json.data.projections.length).toBeGreaterThan(20);
      expect(json.data.provenance).toBeDefined();
      expect(json.data.provenance.outputClassification).toBe('DETERMINISTIC_DERIVED');
      expect(json.data.provenance.dataStatus).toBe('DERIVED');
    });

    it('supports ?model=expansion_safe query parameter', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/projections?model=expansion_safe',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.model).toBe('expansion_safe');
    });
  });

  describe('Route 2: GET /api/v1/delimitation/projections/:stateCode', () => {
    it('returns 200 for governed jurisdiction Telangana (TS)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/projections/TS',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.projection.stateCode).toBe('TS');
      expect(json.data.projection.currentSeats).toBe(119);
      expect(json.data.provenance.outputClassification).toBe('DETERMINISTIC_DERIVED');
      expect(json.data.provenance.dataStatus).toBe('DERIVED');
    });

    it('returns structured 404 UNSUPPORTED_GEOGRAPHY for unknown jurisdiction', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/projections/ZZ',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNSUPPORTED_GEOGRAPHY');
      expect(json.message).toContain('ZZ');
    });
  });

  describe('Route 3: GET /api/v1/delimitation/timeline', () => {
    it('returns 200 with source links and explicit confidence for timeline events', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/timeline',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.totalEvents).toBeGreaterThanOrEqual(8);
      expect(json.data.events).toBeDefined();
      expect(json.data.events.length).toBeGreaterThanOrEqual(8);
      expect(json.data.provenance.dataStatus).toBe('UNVERIFIED');

      // The source dossier has not retained the primary Gazette publication yet.
      const gsr = json.data.events.find((s: any) => s.id === 'LEG-2015-01');
      expect(gsr).toBeDefined();
      expect(gsr.instrument).toContain('G.S.R. 311(E)');
      expect(gsr.date).toBe('2015-04-23');
      expect(gsr.verified).toBe(false);

      // The linked ECI notification is source-verified; its separate Gazette counterpart is not.
      const notif = json.data.events.find((s: any) => s.id === 'LEG-2018-01');
      expect(notif).toBeDefined();
      expect(notif.instrument).toContain('282/AP/2018(DEL)');
      expect(notif.date).toBe('2018-09-22');
      expect(notif.verified).toBe(true);
      expect(notif.sourceUrl).toMatch(/^https:\/\//);

      const phaseTwo = json.data.events.find(
        (event: any) => event.id === 'LEG-CENSUS-2026-11-02-POPULATION-ENUMERATION',
      );
      expect(phaseTwo).toBeDefined();
      expect(phaseTwo.verified).toBe(true);
      expect(phaseTwo.description).toContain('16 to 30 November 2026');

      const currentPhaseTwoSchedule = json.data.events.find(
        (event: any) => event.id === 'LEG-CENSUS-2026-11-16-PHASE-II-SELF-ENUMERATION',
      );
      expect(currentPhaseTwoSchedule).toBeDefined();
      expect(currentPhaseTwoSchedule.date).toBe('2026-11-16');
      expect(currentPhaseTwoSchedule.verified).toBe(true);
      expect(currentPhaseTwoSchedule.sourceUrl).toContain('PRID=2337054');
      expect(currentPhaseTwoSchedule.description).toContain('25 January to 28 February');

      const draft = json.data.events.find(
        (event: any) => event.id === 'LEG-2026-11-27-BILL-158-DRAFT',
      );
      expect(draft).toMatchObject({
        date: '2026-11-27',
        verified: true,
        classification: 'PROPOSED_LEGISLATIVE',
      });
      expect(draft.sourceUrl).toMatch(/^https:\/\/sansad\.in\//);
    });
  });

  describe('GET /api/v1/delimitation/explainer', () => {
    it('uses the same timeline as the public history endpoint and keeps the schedule separate', async () => {
      const response = await app.inject({ method: 'GET', url: '/api/v1/delimitation/explainer' });
      const history = await app.inject({ method: 'GET', url: '/api/v1/delimitation/timeline' });
      expect(response.statusCode).toBe(200);
      expect(history.statusCode).toBe(200);
      const data = response.json().data;
      expect(data.timeline.events).toEqual(history.json().data.events);
      expect(data.rows).toHaveLength(36);
      expect(data.calendar.map((sitting: { date: string }) => sitting.date)).toEqual([
        '2026-11-30',
        '2026-12-02',
      ]);
      expect(
        data.timeline.events.find((event: { date: string }) => event.date === '2026-11-30'),
      ).toBeUndefined();
    });
  });

  describe('Route 4: GET /api/v1/delimitation/status', () => {
    it('returns 200 with national and census tracking status', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/status',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.nationalStatus).toBe('census_underway');
      expect(json.data.censusTracking).toBeDefined();
      expect(json.data.censusTracking.finalPopulationAvailable).toBe(false);
      expect(json.data.lastUpdated).toBe('2026-11-29T00:00:00.000Z');
      expect(json.data.description).toContain('27 November draft proposes a 50% increase');
      expect(json.data.provenance.outputClassification).toBe('STATUTORY_FACT');
      expect(json.data.provenance.dataStatus).toBe('OFFICIAL');
      expect(json.data.censusTracking.paninFutureAnticipatedRegime).toBeUndefined();
    });
  });

  describe('Route 5: GET /api/v1/delimitation/gainers-losers', () => {
    it('returns 200 with gainers and losers arrays', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/gainers-losers',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(Array.isArray(json.data.gainers)).toBe(true);
      expect(Array.isArray(json.data.losers)).toBe(true);
      expect(json.data.provenance.outputClassification).toBe('DETERMINISTIC_DERIVED');
    });
  });

  describe('Route 6: POST /api/v1/delimitation/monitor-webhook', () => {
    const validPayload = {
      type: 'census_gazette_alert',
      entries: [
        {
          id: 'alert-001',
          title: 'Gazette notification on census digital portal',
          date: '2026-09-30',
          relevanceScore: 75,
        },
      ],
      timestamp: new Date().toISOString(),
    };

    it('returns 401 when Authorization header is missing (fail-closed)', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/delimitation/monitor-webhook',
        headers: {
          'content-type': 'application/json',
        },
        payload: validPayload,
      });

      expect(res.statusCode).toBe(401);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when Authorization header contains invalid token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/delimitation/monitor-webhook',
        headers: {
          authorization: 'Bearer wrong-secret-token',
          'content-type': 'application/json',
        },
        payload: validPayload,
      });

      expect(res.statusCode).toBe(401);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNAUTHORIZED');
    });

    it('returns 200 with processed count when valid Bearer token provided', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/delimitation/monitor-webhook',
        headers: {
          authorization: `Bearer ${testSecret}`,
          'content-type': 'application/json',
        },
        payload: validPayload,
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.received).toBe(true);
      expect(json.data.processed).toBe(1);
      expect(json.data.highRelevance).toBe(1);
    });
  });

  describe('Route 7: GET /api/v1/delimitation/impact/:pinCode', () => {
    it('returns 200 with documented multi-AC ambiguity for Hyderabad PIN 500001', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/500001',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.location.stateCode).toBe('TS');
      expect(json.data.status).toBe('AMBIGUOUS_CANDIDATES');
      expect(json.data.currentConstituency).toBeUndefined();
      expect(json.data.proposedConstituency).toBeUndefined();
      expect(json.data.impactAnalysis).toBeUndefined();
      expect(Array.isArray(json.data.candidateConstituencies)).toBe(true);
      expect(json.data.candidateConstituencies.length).toBe(3); // Goshamahal (65), Nampally (63), Malakpet (58)
      expect(json.data.linkageNotice).toContain('intersects 3 assembly constituencies');
      expect(json.data.provenance.outputClassification).toBe('GEOGRAPHIC_APPROXIMATION');
      expect(json.data.provenance.dataStatus).toBe('ESTIMATE');
    });

    it('returns 200 for curated single AC PIN (500004) with authentic canonical constituency and absent proposed data', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/500004',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.status).toBe('LINKED_PROVISIONAL');
      expect(json.data.currentConstituency).toBeDefined();
      expect(json.data.currentConstituency.acNo).toBe(63);
      expect(json.data.currentConstituency.name).toBe('Nampally');
      expect(json.data.proposedConstituency).toBeUndefined();
      expect(json.data.impactAnalysis).toBeUndefined();
    });

    it('returns 200 for Delhi PIN code (110001) mapping to DL with regional info only', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/110001',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.location.stateCode).toBe('DL');
      expect(json.data.location.stateName).toBe('Delhi');
      // Invariant (Directive 123): Regional postal prefix does NOT arbitrarily assign an AC or statewide candidate list
      expect(json.data.currentConstituency).toBeUndefined();
      expect(json.data.proposedConstituency).toBeUndefined();
      expect(json.data.impactAnalysis).toBeUndefined();
      expect(json.data.candidateConstituencies).toBeUndefined();
      expect(json.data.status).toBe('REGIONAL_ONLY');
    });

    it('returns 200 for Maharashtra PIN code (400001) mapping to MH with regional info only (no statewide candidate dump)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/400001',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.location.stateCode).toBe('MH');
      expect(json.data.location.district).toBe('Mumbai');
      // Invariant (Directive 123): Regional postal prefix returns regional info only
      expect(json.data.currentConstituency).toBeUndefined();
      expect(json.data.candidateConstituencies).toBeUndefined();
      expect(json.data.status).toBe('REGIONAL_ONLY');
    });

    it('returns 200 for Karnataka PIN code (560001) mapping to KA with regional info only', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/560001',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.location.stateCode).toBe('KA');
      expect(json.data.location.district).toBe('Bengaluru Urban');
      expect(json.data.currentConstituency).toBeUndefined();
      expect(json.data.candidateConstituencies).toBeUndefined();
      expect(json.data.status).toBe('REGIONAL_ONLY');
    });

    it('returns 404 for unmapped PIN code (999999) without silent fallback to TS', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/999999',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('PIN_NOT_FOUND');
    });

    it('returns 400 for malformed PIN code (less than 6 digits)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/impact/123',
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('Route 8: GET /api/v1/delimitation/simulate/:stateCode', () => {
    it('returns 200 with full scenario enclosure and Hamilton district distribution for TS', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/simulate/TS?seats=119&mode=equal_population',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.targetSeats).toBe(119);
      expect(json.data.scenarioEnclosure).toBeDefined();

      // Check mandatory scenario enclosure attributes
      const enc = json.data.scenarioEnclosure;
      expect(enc.isScenario).toBe(true);
      expect(enc.scenarioId).toBeDefined();
      expect(enc.scenarioName).toBeDefined();
      expect(enc.scenarioAuthor).toBeDefined();
      expect(enc.scenarioDescription).toBeDefined();
      expect(enc.statutoryBasisDisclaimer).toBeDefined();
      expect(enc.hypotheticalParameters).toBeDefined();
      expect(enc.baselineDatasetVersion).toBeDefined();
      expect(enc.modelType).toBeDefined();
      expect(enc.provenance).toBeDefined();
      expect(enc.provenance.legalStatus).toBe('SCENARIO_PROPOSED_REGIME');
      expect(enc.provenance.outputClassification).toBe('SCENARIO_PROJECTION');
      expect(enc.provenance.dataStatus).toBe('SCENARIO');
      expect(enc.provenance.inputDatasetVersions.length).toBeGreaterThan(0);

      // Check Article 332 Conservation
      const resv = json.data.reservation;
      expect(resv.scReserved + resv.stReserved + resv.general).toBe(119);

      // Check district breakdown conservation
      const districtSeatsSum = json.data.districtBreakdown.reduce(
        (s: number, d: any) => s + d.projectedSeats,
        0,
      );
      expect(districtSeatsSum).toBe(119);
    });

    it('rejects seats exceeding MAX_SAFE_REQUESTED_SEATS (10000) with 400', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/simulate/TS?seats=10001',
      });

      expect(res.statusCode).toBe(400);
      const json = JSON.parse(res.payload);
      expect(json.error).toBe('Bad Request');
    });

    it('rejects seats below MIN_SAFE_REQUESTED_SEATS (1) with 400', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/simulate/TS?seats=0',
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns structured 404 UNSUPPORTED_GEOGRAPHY for unknown state', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/simulate/ZZ',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNSUPPORTED_GEOGRAPHY');
    });
  });

  describe('Route 9: GET /api/v1/delimitation/reservation', () => {
    it('returns 200 with national reservation analysis and provenance', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/reservation',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.summary.totalSeats).toBeGreaterThan(0);
      expect(json.data.provenance.outputClassification).toBe('DETERMINISTIC_DERIVED');
      expect(json.data.provenance.dataStatus).toBe('DERIVED');
    });
  });

  describe('Route 10: GET /api/v1/delimitation/reservation/:stateCode', () => {
    it('returns 200 for Telangana with distinct statutory baseline (19 SC, 12 ST) and Census 2011 derivation (18 SC, 10 ST)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/reservation/TS',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.stateCode).toBe('TS');

      // 1. Authoritative Statutory Baseline (Delimitation Order 2008 & APRA 2014)
      const current = json.data.current;
      expect(current.total).toBe(119);
      expect(current.scReserved).toBe(19);
      expect(current.stReserved).toBe(12);
      expect(current.general).toBe(88);
      expect(current.scReserved + current.stReserved + current.general).toBe(119);
      expect(current.outputClassification).toBe('STATUTORY_FACT');
      expect(current.dataStatus).toBe('OFFICIAL');
      expect(current.censusBasis).toContain('Census 2001');

      // 2. POLIGRAM Census 2011 Mathematical Derivation (Hamilton sequence on 2011 demographics)
      const derived = json.data.census2011MathematicalDerivation;
      expect(derived).toBeDefined();
      expect(derived.total).toBe(119);
      expect(derived.scReserved).toBe(18);
      expect(derived.stReserved).toBe(10);
      expect(derived.general).toBe(91);
      expect(derived.scReserved + derived.stReserved + derived.general).toBe(119);
      expect(derived.outputClassification).toBe('DETERMINISTIC_DERIVED');
      expect(derived.dataStatus).toBe('DERIVED');
      expect(derived.disclaimer).toContain('POLIGRAM academic mathematical derivation');

      // Verify mathematical derivation is NOT exposed as statutory fact
      expect(derived.outputClassification).not.toBe('STATUTORY_FACT');
      expect(derived.dataStatus).not.toBe('OFFICIAL');
    });

    it('returns 404 UNSUPPORTED_GEOGRAPHY for unregistered state', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/reservation/ZZ',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNSUPPORTED_GEOGRAPHY');
    });
  });

  describe('Route 11: GET /api/v1/delimitation/compare', () => {
    it('returns 200 for comparing TS and AP', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/compare?states=TS,AP',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.statesCompared).toBe(2);
      expect(json.data.comparison.length).toBe(2);
    });

    it('returns 400 when states query parameter is missing', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/compare',
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns 404 UNSUPPORTED_GEOGRAPHY when all queried states are invalid', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/compare?states=ZZ,YY',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNSUPPORTED_GEOGRAPHY');
    });
  });

  describe('Route 12: GET /api/v1/delimitation/mla-impact/:stateCode', () => {
    it('returns 200 with heuristic provenance for Telangana MLAs', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/mla-impact/TS',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.totalMLAsAnalyzed).toBe(119);
      expect(json.data.provenance.outputClassification).toBe('POLITICAL_HEURISTIC');
      expect(json.data.provenance.dataStatus).toBe('INFERRED');
    });

    it('returns 404 UNSUPPORTED_GEOGRAPHY for unknown jurisdiction', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/mla-impact/ZZ',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNSUPPORTED_GEOGRAPHY');
    });
  });

  describe('Route 13: GET /api/v1/delimitation/party-projections/:stateCode', () => {
    it('returns 200 for Telangana party seat shares', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/party-projections/TS',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.currentAssemblySeats).toBe(119);
      expect(json.data.parties.length).toBeGreaterThan(0);
      expect(json.data.provenance.outputClassification).toBe('POLITICAL_HEURISTIC');
      expect(json.data.provenance.dataStatus).toBe('INFERRED');
    });

    it('returns 404 UNSUPPORTED_GEOGRAPHY for unknown jurisdiction', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/party-projections/ZZ',
      });

      expect(res.statusCode).toBe(404);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('UNSUPPORTED_GEOGRAPHY');
    });
  });

  describe('Route 14: GET /api/v1/delimitation/methodology', () => {
    it('returns 200 with statutory articles and computational safety disclosure', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/methodology',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.constitutionalArticles.length).toBe(4);
      expect(json.data.computationalSafetyPolicy.maxSafeRequestedSeats).toBe(
        MAX_SAFE_REQUESTED_SEATS,
      );
      expect(json.data.computationalSafetyPolicy.statement).toContain(
        'NO constitutional, statutory, electoral, geographic, or legal meaning',
      );
      expect(json.data.provenance.outputClassification).toBe('STATUTORY_FACT');
      expect(json.data.provenance.dataStatus).toBe('OFFICIAL');
    });
  });

  describe('R2 Semantic Hardening: isScenario Source of Truth & Article 332 Formulation', () => {
    it('rejects request attempting to provide isScenario query parameter with HTTP 400 SCENARIO_INPUT_FORBIDDEN', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/simulate/TS?isScenario=true',
      });

      expect(res.statusCode).toBe(400);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('SCENARIO_INPUT_FORBIDDEN');
      expect(json.message).toContain('isScenario is derived exclusively');
    });

    it('rejects request attempting to override is_scenario with HTTP 400 SCENARIO_INPUT_FORBIDDEN', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/projections?is_scenario=false',
      });

      expect(res.statusCode).toBe(400);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('SCENARIO_INPUT_FORBIDDEN');
    });

    it('rejects request attempting to provide simulation boolean with HTTP 400 SCENARIO_INPUT_FORBIDDEN', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/simulate/TS?simulation=true',
      });

      expect(res.statusCode).toBe(400);
      const json = JSON.parse(res.payload);
      expect(json.code).toBe('SCENARIO_INPUT_FORBIDDEN');
    });

    it('proves isScenario is derived exclusively from (legalStatus === SCENARIO_PROPOSED_REGIME)', () => {
      // 1. SCENARIO_PROPOSED_REGIME yields isScenario = true
      const provScenario = delimitationService.buildProvenance(
        'TEST_METHOD',
        'SCENARIO_PROJECTION',
        'SCENARIO',
        [],
        'SCENARIO_PROPOSED_REGIME',
      );
      const encTrue = delimitationService.buildScenarioEnclosure(
        's1',
        'N',
        'D',
        {},
        provScenario,
        {},
      );
      expect(encTrue.isScenario).toBe(true);
      expect(encTrue.provenance.legalStatus).toBe('SCENARIO_PROPOSED_REGIME');

      // 2. All canonical non-scenario regimes yield isScenario = false
      const nonScenarioRegimes = [
        'CURRENT_LEGAL_REGIME',
        'HISTORICAL_LEGAL_REGIME',
        'FUTURE_ANTICIPATED_REGIME',
      ] as const;

      for (const regime of nonScenarioRegimes) {
        const provNonScenario = delimitationService.buildProvenance(
          'TEST_METHOD',
          'DETERMINISTIC_DERIVED',
          'DERIVED',
          [],
          regime,
        );
        const encFalse = delimitationService.buildScenarioEnclosure(
          's2',
          'N',
          'D',
          {},
          provNonScenario,
          {},
        );
        expect(encFalse.isScenario).toBe(false);
        expect(encFalse.provenance.legalStatus).toBe(regime);
      }
    });

    it('confirms methodology formulas state Hamilton is POLIGRAM deterministic allocation applied to Article 332, not mandated by it', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/methodology',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      const algoText = json.data.formulas.article332Algorithm;
      expect(algoText).toContain(
        'POLIGRAM deterministic Hamilton/Largest Remainder allocation applied to the Article 332 proportionality principle',
      );
      expect(algoText).not.toContain('Article 332 mandates');
    });

    it('confirms national reservation analysis uses canonical CURRENT_LEGAL_REGIME (zero SIMULATION_PROPOSED)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/delimitation/reservation',
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.payload);
      expect(json.data.provenance.legalStatus).toBe('CURRENT_LEGAL_REGIME');
      expect(json.data.provenance.legalStatus).not.toBe('SIMULATION_PROPOSED');
      expect(json.data.provenance.legalStatus).not.toBe('SIMULATION_PROPOSED_REGIME');
    });
  });
});
