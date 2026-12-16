import { guardFilingYear, loadServerPodium } from '../services/assemblyArchive';

describe('historical disclosures', () => {
  it('preserves results and removes disclosures from unrelated elections', () => {
    const result = { name: 'Candidate', party: 'IND', votes: 500 };
    const candidate = {
      ...result,
      affidavitUrl: 'https://www.myneta.info/AndhraPradesh2024/candidate.php?candidate_id=2372',
      totalAssets: 200,
      criminalCases: 0,
      caseDetails: [],
      photoUrl: 'unverified',
    };
    guardFilingYear(candidate, 2019);
    expect(candidate).toEqual(result);
  });

  it('respects the actual filing year for verified by-election documents', () => {
    const archive = loadServerPodium('TS');
    for (const [seat, year, ids] of [
      [71, 2024, [2297, 2296, 2295]],
      [61, 2025, [null, null, 2310]],
    ] as const) {
      const election = archive[seat].find((c: { year: number }) => c.year === year);
      ids.forEach((id, i) => {
        if (!id) return;
        const candidate = election[['winner', 'firstRunnerUp', 'secondRunnerUp'][i]];
        expect(candidate.affidavitElectionYear).toBe(year);
        expect(candidate.affidavitUrl).toContain('candidate_id=' + id);
      });
    }
  });
});
