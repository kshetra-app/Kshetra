import {
  parliamentCheckInterval,
  parseDelimitationCoverage,
  parseParliamentMilestones,
} from '../services/delimitationParliamentMonitor';
import {
  getCanonicalDelimitationStatus,
  getDelimitationExplainer,
} from '../services/delimitationTruth';
import { embedService } from '../services/embedService';

const draftRecord = {
  billName: 'THE CONSTITUTION (ONE HUNDRED AND THIRTY-SECOND AMENDMENT) BILL, 2026',
  billNumber: '158',
  billYear: '2026',
  billIntroducedDate: '2026-11-30 00:00:00.0',
  billIntroducedFile: 'https://sansad.in/getFile/dms/fetch/example',
  billPassedInLSDate: '01/12/2026',
  billPassedInLSFile: 'http://unverified.example/ignored',
  billPassedInRSDate: '2026-12-02',
  billAssentedDate: '2026-12-32',
};

describe('November delimitation explainer', () => {
  it('uses nationwide statutory baselines and preserves unrounded draft arithmetic', () => {
    const result = getDelimitationExplainer({
      checkedAt: null,
      status: 'awaiting_check',
      milestones: [],
    });
    expect(result.rows).toHaveLength(36);
    expect(result.rows.reduce((total, row) => total + row.lokSabha.current, 0)).toBe(543);
    expect(result.rows.reduce((total, row) => total + (row.assembly?.current ?? 0), 0)).toBe(4123);
    expect(result.rows.find((row) => row.code === 'TS')).toMatchObject({
      lokSabha: { current: 17, draftArithmetic: 25.5 },
      assembly: { current: 119, draftArithmetic: 178.5 },
    });
    expect(result.rows.find((row) => row.code === 'KA')?.assembly).toEqual({
      current: 224,
      draftArithmetic: 336,
    });
    expect(result.rows.find((row) => row.code === 'LA')?.assembly).toBeNull();
    const html = embedService.renderWidgetHtml('delimitation', 'TS-AC-62', result);
    expect(html).toContain('Telangana');
    expect(html).toContain('Rounded draft estimate');
    expect(html).toContain('<td>119</td><td>179</td>');
    expect(html).toContain('<td>17</td><td>26</td>');
    expect(html).toContain('27 November 2026 draft');
    expect(html).not.toMatch(/2,95,000|4,12,000|Boundary Parity/);
  });

  it('publishes only dated official milestones and never treats the agenda as an outcome', () => {
    expect(parseParliamentMilestones([draftRecord], '2026-11-29')).toEqual([]);
    const events = parseParliamentMilestones([draftRecord], '2026-12-01');
    expect(events.map((event) => [event.id, event.date, event.sourceUrl])).toEqual([
      ['sansad-2026-constitution-introduction', '2026-11-30', draftRecord.billIntroducedFile],
      [
        'sansad-2026-constitution-lok-sabha',
        '2026-12-01',
        'https://sansad.in/ls/legislation/bills',
      ],
    ]);
    expect(parseParliamentMilestones([draftRecord], '2026-12-31')).toHaveLength(3);
  });

  it('rejects older bills, mismatched bill numbers and ambiguous matches', () => {
    expect(
      parseParliamentMilestones(
        [
          { ...draftRecord, billIntroducedDate: '2026-04-16' },
          { ...draftRecord, billNumber: '108' },
          {
            ...draftRecord,
            billName: 'THE CONSTITUTION (ONE HUNDRED AND THIRTY-FIRST AMENDMENT) BILL, 2026',
          },
          { ...draftRecord, billName: 'THE DELIMITATION BILL, 2026.' },
        ],
        '2026-12-01',
      ),
    ).toEqual([]);
    expect(() => parseParliamentMilestones([draftRecord, draftRecord], '2026-12-01')).toThrow(
      'duplicate',
    );
  });

  it('shows independent bill stages from verified dates in the same timeline and status', () => {
    const records = [
      draftRecord,
      {
        ...draftRecord,
        billNumber: '159',
        billName: 'The Delimitation (Second) Bill, 2026',
        billPassedInLSDate: null,
        billPassedInRSDate: null,
      },
    ];
    const milestones = parseParliamentMilestones(records, '2026-12-01');
    const result = getDelimitationExplainer({
      checkedAt: '2026-12-01T11:00:00Z',
      status: 'checked',
      milestones,
    });
    expect(
      result.parliament.bills?.map(({ number, stage, date }) => [number, stage, date]),
    ).toEqual([
      ['158', 'lok_sabha_passed', '2026-12-01'],
      ['159', 'introduced', '2026-11-30'],
      ['160', 'awaiting_record', null],
    ]);
    expect(getCanonicalDelimitationStatus(milestones).statusLabel).toContain('Lok Sabha');

    const advanced = parseParliamentMilestones(records, '2026-12-02');
    expect(getCanonicalDelimitationStatus(advanced).statusLabel).toContain('Rajya Sabha');
    expect(
      getDelimitationExplainer({ checkedAt: null, status: 'unavailable', milestones: advanced })
        .parliament.bills?.[0],
    ).toMatchObject({ stage: 'rajya_sabha_passed', date: '2026-12-02' });
  });

  it('increases polling during the special sittings in India time', () => {
    expect(parliamentCheckInterval(new Date('2026-11-29T18:29:59Z'))).toBe(30 * 60_000);
    expect(parliamentCheckInterval(new Date('2026-11-29T18:30:00Z'))).toBe(5 * 60_000);
    expect(parliamentCheckInterval(new Date('2026-12-03T18:29:59Z'))).toBe(5 * 60_000);
    expect(parliamentCheckInterval(new Date('2026-12-03T18:30:00Z'))).toBe(30 * 60_000);
  });

  it('filters coverage by timestamp and trusted publisher, independent of official milestones', () => {
    const news = (title: string, link: string, date: string) =>
      `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate></item>`;
    const date = 'Mon, 30 Nov 2026 09:00:00 GMT';
    const xml = `<rss><channel>
      ${news('Delimitation Bill introduced in Lok Sabha', 'https://newsonair.gov.in/bill-report/?ref=rss', date)}
      ${news('Delimitation Bill passed', 'https://other.example/untrusted/', date)}
      ${news('Delimitation Bill passed', 'https://newsonair.gov.in/future-report/', 'Tue, 1 Dec 2026 09:00:00 GMT')}
      ${news('City delimitation proposal', 'https://newsonair.gov.in/local-news/', date)}
    </channel></rss>`;
    expect(parseDelimitationCoverage(xml, new Date('2026-11-30T10:00:00Z'))).toEqual([
      {
        title: 'Delimitation Bill introduced in Lok Sabha',
        url: 'https://newsonair.gov.in/bill-report/',
        publishedAt: '2026-11-30T09:00:00.000Z',
      },
    ]);
    expect(() =>
      parseDelimitationCoverage('<html>Unexpected page</html>', new Date(date)),
    ).toThrow();
  });
});
