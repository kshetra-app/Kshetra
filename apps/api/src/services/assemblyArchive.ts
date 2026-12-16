import * as fs from 'fs';
import * as path from 'path';
import { PARTIES_13_LANG } from '@kshetra/shared';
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

// Older imports matched on name alone. Never present a different election's
// filing as evidence for this contest. Leave official result fields intact.
export function guardFilingYear(candidate: Record<string, unknown>, year: number) {
  if (typeof candidate?.affidavitUrl !== 'string') return;
  const match = /^https?:\/\/(?:www\.)?myneta\.info\/[^/?#]*?((?:19|20)\d{2})[^/?#]*\//i.exec(
    candidate.affidavitUrl,
  );
  // Some later by-elections are published inside the prior general election's directory.
  if (!match || (candidate.affidavitElectionYear ?? Number(match[1])) === year) return;
  for (const key of [
    'affidavitUrl',
    'education',
    'profession',
    'criminalCases',
    'seriousCriminalCases',
    'caseDetails',
    'totalAssets',
    'totalLiabilities',
    'selfMovableAssets',
    'selfImmovableAssets',
    'spouseMovableAssets',
    'spouseImmovableAssets',
  ]) {
    delete candidate[key];
  }
  if (!candidate.photoVerified) delete candidate.photoUrl;
}

export function loadServerPodium(stateCode: string): any | null {
  const code = stateCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  if (serverPodiumCache.has(code)) return serverPodiumCache.get(code);
  const file = path.join(PODIUM_DIR, `${code.toLowerCase()}-podium.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const contests of Object.values(data)) {
      if (!Array.isArray(contests)) continue;
      for (const contest of contests) {
        for (const slot of ['winner', 'firstRunnerUp', 'secondRunnerUp']) {
          guardFilingYear(contest[slot], Number(contest.year));
        }
      }
    }
    // Preserve pre-delimitation contests without assigning them to unrelated modern seats.
    if (code === 'AP' || code === 'AS') {
      for (const key of Object.keys(data)) {
        if (key.startsWith('historical-')) delete data[key];
      }
    }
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
