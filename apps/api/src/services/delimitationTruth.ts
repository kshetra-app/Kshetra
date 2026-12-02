import type {
  DelimitationBillProgress,
  DelimitationExplainerDTO,
  DelimitationStatusDTO,
  DelimitationTimelineDTO,
  MathematicalProvenance,
  TimelineEventItem,
} from '@kshetra/shared';
import { STATES } from '@kshetra/shared';

export const DELIMITATION_DRAFT_SOURCE =
  'https://sansad.in/getFile/dms/fetch/9b7e1bac-fcc7-41ea-851d-3d369a0d0ee1?source=dsp2';
export const DELIMITATION_BILL_TITLE = 'Constitution (132nd Amendment) Bill, 2026';
export const DELIMITATION_BILL_INDEX = 'https://sansad.in/ls/legislation/bills';
export const DELIMITATION_BILLS = [
  {
    id: 'constitution',
    number: '158',
    title: DELIMITATION_BILL_TITLE,
    query: 'Constitution',
    match:
      /^(?:the )?constitution (?:one hundred (?:and )?thirty second|132nd) amendment bill 2026$/,
  },
  {
    id: 'delimitation',
    number: '159',
    title: 'Delimitation (Second) Bill, 2026',
    query: 'Delimitation',
    match: /^(?:the )?delimitation (?:second|2nd|ii) bill 2026$/,
  },
  {
    id: 'union-territories-laws',
    number: '160',
    title: 'Union Territories Laws (Amendment) Second Bill, 2026',
    query: 'Union Territories Laws',
    match: /^(?:the )?union territories laws amendment (?:second|2nd|ii) bill 2026$/,
  },
] as const;

const recordedStages = [
  { key: 'assent', stage: 'assent_recorded', title: 'Presidential assent recorded' },
  { key: 'rajya-sabha', stage: 'rajya_sabha_passed', title: 'Passed Rajya Sabha' },
  { key: 'lok-sabha', stage: 'lok_sabha_passed', title: 'Passed Lok Sabha' },
  { key: 'committee', stage: 'committee', title: 'Referred to committee' },
  { key: 'introduction', stage: 'introduced', title: 'Introduced in Lok Sabha' },
] as const;

export function summarizeDelimitationBills(
  milestones: TimelineEventItem[],
): DelimitationBillProgress[] {
  return DELIMITATION_BILLS.map(({ id, number, title }) => {
    const prefix = `sansad-2026-${id}-`;
    for (const { key, stage } of recordedStages) {
      const record = milestones.find((item) => item.id === prefix + key && item.verified);
      if (record?.sourceUrl) {
        return { number, title, stage, date: record.date, sourceUrl: record.sourceUrl };
      }
    }
    return {
      number,
      title,
      stage: 'awaiting_record',
      date: null,
      sourceUrl: DELIMITATION_BILL_INDEX,
    };
  });
}
const DELIMITATION_REVIEW_DATE = '2026-11-29';
const SITTING_SOURCE =
  'https://newsonair.gov.in/parliament-to-reconvene-from-november-30-for-essential-government-business/';
export const DELIMITATION_SITTING_NEWS =
  'https://newsonair.gov.in/govt-to-introduce-constitution-amendment-delimitation-and-uts-laws-bills-during-special-lok-sabha-sitting/';
export const DELIMITATION_SITTING_START = '2026-11-30';
export const DELIMITATION_SITTING_END = '2026-12-03';
const DELIMITATION_SITTINGS: DelimitationExplainerDTO['calendar'] = [
  { date: DELIMITATION_SITTING_START, house: 'lok_sabha', sourceUrl: SITTING_SOURCE },
  { date: '2026-12-02', house: 'rajya_sabha', sourceUrl: SITTING_SOURCE },
];
const INCREASE_PERCENT = 50;
const comparison = (current: number) => ({ current, draftArithmetic: current + current / 2 });

export function getDelimitationExplainer(
  parliament: DelimitationExplainerDTO['parliament'],
  coverage: DelimitationExplainerDTO['coverage'] = [],
): DelimitationExplainerDTO {
  return {
    billTitle: DELIMITATION_BILL_TITLE,
    draftUrl: DELIMITATION_DRAFT_SOURCE,
    baselineUrl: 'https://www.eci.gov.in/term-of-the-houses',
    ordersUrl: 'https://www.eci.gov.in/delimitation/',
    reviewedOn: DELIMITATION_REVIEW_DATE,
    increasePercent: INCREASE_PERCENT,
    rows: Object.values(STATES)
      .map((state) => ({
        code: state.code,
        name: state.name,
        lokSabha: comparison(state.parliamentarySeats),
        assembly: state.assemblySeats ? comparison(state.assemblySeats) : null,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'en')),
    calendar: DELIMITATION_SITTINGS,
    parliament: { ...parliament, bills: summarizeDelimitationBills(parliament.milestones) },
    coverage,
    timeline: buildDelimitationTimeline(parliament.milestones),
  };
}

/**
 * Curated timeline of source-backed delimitation and Census milestones.
 * This is the single API source used by the route and query service.
 */
const CANONICAL_TIMELINE: TimelineEventItem[] = [
  {
    id: 'LEG-2002-01',
    date: '2002-06-03',
    title: 'Delimitation Act, 2002 enacted',
    significance: 'critical',
    verified: true,
    category: 'gazette_notification',
    sourceUrl:
      'https://www.legislative.gov.in/static/uploads/2025/07/9114eab35ed1da6c31fa85a82e400b28.pdf',
    instrument: 'The Delimitation Act, 2002 (Act No. 33 of 2002)',
    authority: 'Parliament of India',
    description:
      'The Act provides for readjustment of seat allocation and delimitation of territorial constituencies under the statutory process.',
  },
  {
    id: 'LEG-2008-01',
    date: '2008-02-19',
    title: 'Delimitation of Parliamentary and Assembly Constituencies Order, 2008',
    significance: 'critical',
    verified: true,
    category: 'gazette_notification',
    sourceUrl:
      'https://www.eci.gov.in/Documents/Delimitation/DelimitationofParliamentaryAssemblyConstituenciesOrder-2008%28English%29.pdf',
    instrument: 'Delimitation Order, 2008; composite Andhra Pradesh schedules',
    authority: 'Election Commission of India',
    description:
      'The ECI consolidated order contains the historical seat-allocation and constituency schedules, including the then composite State of Andhra Pradesh.',
  },
  {
    id: 'LEG-2014-01',
    date: '2014-03-01',
    title: 'Andhra Pradesh Reorganisation Act, 2014 enacted',
    significance: 'high',
    verified: false,
    category: 'parliamentary_debate',
    instrument: 'Andhra Pradesh Reorganisation Act, 2014 (Act No. 6 of 2014)',
    authority: 'Parliament of India',
    description:
      'The Act provides the statutory framework for the formation of the successor States of Andhra Pradesh and Telangana. The underlying primary document is not yet retained in this repository.',
  },
  {
    id: 'LEG-2014-02',
    date: '2014-06-02',
    title: 'Appointed day for the formation of Telangana',
    significance: 'high',
    verified: false,
    category: 'gazette_notification',
    instrument: 'Andhra Pradesh Reorganisation Act, 2014 and appointed-day notification',
    authority: 'Government of India',
    description:
      'The appointed day under the Reorganisation Act took effect. The primary notification is not yet retained in this repository.',
  },
  {
    id: 'LEG-2015-01',
    date: '2015-04-23',
    title: 'G.S.R. 311(E): Andhra Pradesh Reorganisation (Removal of Difficulties) Order, 2015',
    significance: 'high',
    verified: false,
    category: 'gazette_notification',
    instrument: 'G.S.R. 311(E), dated 23 April 2015',
    authority: 'President of India / Ministry of Home Affairs',
    description:
      'The order provided for specified territorial transfers connected with the Polavaram project. The repository dossier records the instrument, but its primary Gazette document is not retained here.',
    sourceReference:
      'Repository evidence dossier: data/evidence/w020/authoritative/mha_gsr_311e_2015_source_dossier.md',
  },
  {
    id: 'LEG-2018-01',
    date: '2018-09-22',
    title: 'ECI Notification No. 282/AP/2018(DEL)',
    significance: 'high',
    verified: true,
    category: 'gazette_notification',
    sourceUrl:
      'https://www.eci.gov.in/eci-backend/public/api/download?url=LMAhAK6sOPBp%2FNFF0iRfXbEB1EVSLT41NNLRjYNJJP1KivrUxbfqkDatmHy12e%2FzVx8fLfn2ReU7TfrqYobgIsVIzE4H7zCkL60TDPfde3hSidsZ4fuGUaZAjsPMK3mFe%2FOayCb%2Bc1mgC3WIErfdO%2BA072J7HtGm2kYfstpL5XIZTWrH2JWU7UfZrKWF1BUsH9xccKER%2BJMZVGi7SrzX57%2FMm24zs1eyK2AB5zsjcWKzrILRQG%2FBbbQ%2Fx5bNYVaCn7kX4xoHNibbBVAsqukcOQ%3D%3D',
    instrument: 'Notification No. 282/AP/2018(DEL), dated 22 September 2018',
    authority: 'Election Commission of India',
    description:
      'The retained, hash-verified ECI notification amends the Andhra Pradesh constituency extents for Rampachodavaram and Polavaram. The separate Gazette issue and State Gazette counterpart have not been verified.',
    sourceReference:
      'Repository evidence dossier: data/evidence/w020/authoritative/eci_notification_282_ap_2018_source_dossier.md',
  },
  {
    id: 'LEG-CENSUS-2025-06-16',
    date: '2025-06-16',
    title: 'Census of India 2027 notified',
    significance: 'critical',
    verified: true,
    category: 'census_notification',
    sourceUrl:
      'https://censusindia.gov.in/nada/index.php/catalog/45572/download/49769/GAZ_NOTIFICATION_07.pdf',
    instrument: 'Census of India notification, 16 June 2025',
    authority: 'Office of the Registrar General & Census Commissioner, India',
    description:
      'The Government of India notified that the next decennial Census will be Census 2027.',
  },
  {
    id: 'LEG-CENSUS-2026-01-07',
    date: '2026-01-07',
    title: 'First-phase Census 2027 houselisting period notified',
    significance: 'high',
    verified: true,
    category: 'census_notification',
    sourceUrl:
      'https://censusindia.gov.in/nada/index.php/catalog/47084/download/51329/GAZ_NOTIFICATION_10.pdf',
    instrument: 'Gazette Notification S.O. 99(E), dated 7 January 2026',
    authority: 'Office of the Registrar General & Census Commissioner, India',
    description:
      'The notification sets the first-phase houselisting operations period as 1 April through 30 September 2026, with state and union-territory schedules specified separately and subject to later notifications.',
  },
  {
    id: 'LEG-2026-04-16-BILLS-INTRODUCED',
    date: '2026-04-16',
    title: 'Delimitation-related bills introduced in Lok Sabha',
    significance: 'high',
    verified: true,
    category: 'parliamentary_debate',
    sourceUrl: 'https://elibrary.sansad.in/items/50ee895c-e29c-4d40-bfa0-7f1f6212d8a8',
    instrument:
      'Constitution (131st Amendment), Delimitation, and Union Territories Laws (Amendment) Bills, 2026',
    authority: 'Lok Sabha Secretariat',
    description: 'Official parliamentary records list the bills as introduced on 16 April 2026.',
    eventType: 'INTRODUCTION',
    outcome: 'INTRODUCED',
    classification: 'PROPOSED_LEGISLATIVE',
    houseOfIntroduction: 'LOK_SABHA',
    sourceReference: 'Lok Sabha eLibrary records for 16 April 2026',
  },
  {
    id: 'LEG-2026-04-17-BILLS-NOT-PASSED',
    date: '2026-04-17',
    title: 'Delimitation-related bills not passed',
    significance: 'critical',
    verified: true,
    category: 'parliamentary_debate',
    sourceUrl: 'https://elibrary.sansad.in/items/74504ab2-6fce-4a36-9444-7d3bb041af84',
    instrument: 'Lok Sabha record of proceedings, 17 April 2026',
    authority: 'Lok Sabha Secretariat',
    description:
      'The official record identifies the Constitution (131st Amendment), Delimitation, and Union Territories Laws (Amendment) Bills as not passed. This entry does not infer additional legal consequences or report unverified division figures.',
    eventType: 'TERMINAL_STATUS',
    outcome: 'NOT_PASSED',
    classification: 'HISTORICAL_FACT',
    houseOfIntroduction: 'LOK_SABHA',
    sourceReference: 'Lok Sabha eLibrary record published 17 April 2026',
  },
  {
    id: 'LEG-CENSUS-2026-11-02-POPULATION-ENUMERATION',
    date: '2026-11-02',
    title: 'Census 2027 population-enumeration phase notified',
    significance: 'critical',
    verified: true,
    category: 'census_notification',
    sourceUrl: 'https://censusindia.gov.in/nada/index.php/catalog/47179/study-description',
    instrument:
      'ORGI Gazette Notification_13: Population Enumeration (Phase-II) of Census of India 2027',
    authority: 'Office of the Registrar General & Census Commissioner, India',
    description:
      'The ORGI Digital Library catalogues the Phase-II population-enumeration Gazette notification as published on 2 November 2026. The Census of India website lists self-enumeration from 16 to 30 November 2026, door-to-door enumeration from 1 December 2026 to 4 January 2027, and a revisional round from 5 to 9 January 2027 for Uttar Pradesh, Punjab, Goa, and non-snow-bound areas of Uttarakhand. These are scheduled operations; final population results remain unavailable.',
    sourceReference:
      'ORGI Digital Library GAZ_NOTIFICATION_20 (published 2026-11-02); Census of India official homepage, accessed 2026-11-12',
  },
  {
    id: 'LEG-CENSUS-2026-11-16-PHASE-II-SELF-ENUMERATION',
    date: '2026-11-16',
    title: 'Census 2027 Phase-II self-enumeration begins',
    significance: 'high',
    verified: true,
    category: 'census_notification',
    sourceUrl: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2337054&lang=1&reg=1',
    instrument: 'Ministry of Home Affairs / PIB release PRID 2337054',
    authority: 'Ministry of Home Affairs',
    description:
      'Self-enumeration began on 16 November 2026 and is open through 30 November in Goa, Punjab, Uttar Pradesh, and non-snow-bound areas of Uttarakhand. House-to-house population enumeration is scheduled for 1 December 2026 to 4 January 2027, followed by a revisional round from 5 to 9 January. In the remaining States and Union Territories, self-enumeration is scheduled for 10 to 24 January 2027, population enumeration from 25 January to 28 February, and a revisional round from 1 to 5 March. Final population results have not been published.',
    sourceReference:
      'Press Information Bureau, Ministry of Home Affairs, release PRID 2337054, published 2026-11-16',
  },
  {
    id: 'LEG-2026-11-27-BILL-158-DRAFT',
    date: '2026-11-27',
    title: 'Draft Constitution (132nd Amendment) Bill, 2026',
    significance: 'critical',
    verified: true,
    category: 'parliamentary_debate',
    sourceUrl: DELIMITATION_DRAFT_SOURCE,
    authority: 'Lok Sabha Secretariat',
    billNumber: '158 of 2026',
    classification: 'PROPOSED_LEGISLATIVE',
    description:
      'The draft proposes a 50% increase in allocated Lok Sabha seats and in Assembly seats where applicable at the first delimitation after commencement. It ties that exercise to the implementation of women’s reservation. The draft does not publish new constituency boundaries.',
  },
  {
    id: 'LEG-2026-11-27-WITHDRAWAL-PROPOSAL',
    date: '2026-11-27',
    title: 'Withdrawal memorandum published for the April Delimitation Bill',
    significance: 'informational',
    verified: true,
    category: 'parliamentary_debate',
    sourceUrl:
      'https://sansad.in/getFile/dms/fetch/81aab012-c5f0-4653-997b-a57eb5415033?source=dsp2',
    authority: 'Lok Sabha Secretariat',
    classification: 'PROPOSED_LEGISLATIVE',
    description:
      'The memorandum proposes withdrawing the April bill and replacing it with the Delimitation (Second) Bill, 2026.',
  },
  {
    id: 'LEG-2026-11-29-SPECIAL-SITTINGS',
    date: '2026-11-29',
    title: 'Special sittings announced for Lok Sabha and Rajya Sabha',
    significance: 'high',
    verified: true,
    category: 'parliamentary_debate',
    sourceUrl: DELIMITATION_SITTING_NEWS,
    authority: 'Akashvani News',
    classification: 'HISTORICAL_FACT',
    description:
      'Introduction of the three bills was scheduled for the Lok Sabha sitting beginning 30 November. The Rajya Sabha sitting was scheduled to start on 2 December. These are published plans for the sittings.',
  },
];

export function getCanonicalDelimitationTimeline(): TimelineEventItem[] {
  return CANONICAL_TIMELINE.map((event) => ({ ...event }));
}

export function buildDelimitationTimeline(
  milestones: TimelineEventItem[],
): DelimitationTimelineDTO {
  const events = [...getCanonicalDelimitationTimeline(), ...milestones];
  const latestEvent = [...events].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latestEvent) throw new Error('Canonical delimitation timeline has no events');

  return {
    status: 'census_underway',
    totalEvents: events.length,
    verifiedEvents: events.filter((event) => event.verified).length,
    latestEvent: {
      title: latestEvent.title,
      date: latestEvent.date,
      type: latestEvent.category ?? 'statutory_event',
      verified: latestEvent.verified,
      source: latestEvent.authority ?? 'Official record',
    },
    events,
    provenance: getCanonicalDelimitationTimelineProvenance(),
  };
}

export function getCanonicalDelimitationTimelineProvenance(): MathematicalProvenance {
  const { provenance } = getCanonicalDelimitationStatus();

  return {
    ...provenance,
    dataStatus: 'UNVERIFIED',
    inputDatasetVersions: provenance.inputDatasetVersions.map((dataset) => ({
      ...dataset,
      evidenceStatus:
        'Mixed evidence: official-source-linked entries are marked per event; repository-only entries remain explicitly unverified.',
    })),
  };
}

export function getCanonicalDelimitationStatus(
  parliamentMilestones: TimelineEventItem[] = [],
): DelimitationStatusDTO {
  const now = new Date().toISOString();
  const [amendment] = summarizeDelimitationBills(parliamentMilestones);
  const stage = recordedStages.find((record) => record.stage === amendment.stage);
  const lastReviewedAt = `${amendment.date ?? DELIMITATION_REVIEW_DATE}T00:00:00.000Z`;

  return {
    nationalStatus: 'census_underway',
    statusLabel: stage
      ? `Constitution (132nd Amendment) Bill: ${stage.title}`
      : 'November package: draft published',
    description:
      'The 27 November draft proposes a 50% increase in seats at the first delimitation after commencement and ties it to women’s reservation. Current constituency arrangements remain in force until new ones take effect.',
    constitutionalFramework: 'Constitution of India Articles 81, 82, 170, 330, and 332',
    nextMilestone:
      amendment.stage === 'lok_sabha_passed'
        ? 'Check the official record for the next Rajya Sabha action'
        : 'Check the official record for the next legislative or implementation step',
    censusTracking: {
      constitutionalTrigger: 'First census taken after 2026 (Articles 82 and 170)',
      currentExpectedCensusOperation:
        'Census of India 2027 Phase II; self-enumeration and population-enumeration schedules were announced for all States and Union Territories by the Ministry of Home Affairs on 16 November 2026',
      finalPopulationAvailable: false,
    },
    lastUpdated: lastReviewedAt,
    provenance: {
      inputDatasetVersions: [
        {
          datasetId: 'official_delimitation_census_and_parliamentary_records',
          versionTag: `source-review-${DELIMITATION_REVIEW_DATE}`,
          sourceAuthority:
            'Election Commission of India; Legislative Department; Census of India; Lok Sabha Secretariat; Ministry of Home Affairs',
          publicationDate: DELIMITATION_REVIEW_DATE,
          evidenceStatus:
            'Linked claims use official publications; repository-only items are explicitly marked unverified.',
        },
      ],
      methodology: 'CURATED_PRIMARY_SOURCE_STATUS_REVIEW',
      modelVersion: '1.0.0',
      calculatedAt: now,
      legalStatus: 'CURRENT_LEGAL_REGIME',
      outputClassification: 'STATUTORY_FACT',
      dataStatus: 'OFFICIAL',
      evidenceReferences: [
        ...(amendment.date ? [amendment.sourceUrl] : []),
        DELIMITATION_DRAFT_SOURCE,
        SITTING_SOURCE,
        'https://censusindia.gov.in/census.website/en',
        'https://censusindia.gov.in/nada/index.php/catalog/47179/study-description',
        'https://elibrary.sansad.in/items/74504ab2-6fce-4a36-9444-7d3bb041af84',
      ],
    },
  };
}
