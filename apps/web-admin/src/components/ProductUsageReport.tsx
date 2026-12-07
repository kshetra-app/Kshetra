import { useEffect, useState } from 'react';
import type { ProductUsageReportDTO } from '@kshetra/shared';
import { api } from '../lib/api';

const windows = [7, 30, 90];
const number = new Intl.NumberFormat('en-IN');
const dateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});
const eventLabels: Record<string, string> = {
  app_session_started: 'Session started',
  signup_completed: 'Signup completed',
  constituency_selected: 'Constituency selected',
  issue_upvoted: 'Civic issue upvoted',
  issue_created: 'Civic issue created',
  comment_posted: 'Civic issue comment posted',
  screen_viewed: 'Screen opened',
};

function downloadReport(report: ProductUsageReportDTO) {
  const rows = [
    ['From (IST)', 'Through (IST)', 'Report', 'Label', 'Count', 'Observed accounts and installations'],
    [report.fromDate, report.throughDate, 'Summary', 'All events', report.observedEvents, report.observedActors],
    [report.fromDate, report.throughDate, 'Summary', 'Observed sessions', report.observedSessions, null],
    [report.fromDate, report.throughDate, 'Summary', 'Screen opens', report.screenViews, null],
    ...report.daily.map(({ date, events, actors }) => [report.fromDate, report.throughDate, 'Daily', date, events, actors]),
    ...report.screens.map(({ screen, views, actors }) => [report.fromDate, report.throughDate, 'Screen views', screen, views, actors]),
    ...report.events.map(({ event, count }) => [report.fromDate, report.throughDate, 'Event types', event, count, null]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    const text = String(value ?? '');
    const escaped = /^[\s\uFEFF]*[=+@-]/.test(text) ? `'${text}` : text;
    return `"${escaped.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `poligram-usage-${report.fromDate}-to-${report.throughDate}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function screenLabel(screen: string) {
  if (screen === '/') return 'Map';
  return screen.split('/').filter(Boolean).map((part) =>
    part.startsWith('[') ? 'Details' : part.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase()),
  ).join(' › ');
}

export function ProductUsageReport() {
  const [days, setDays] = useState(30);
  const [revision, setRevision] = useState(0);
  const [report, setReport] = useState<ProductUsageReportDTO | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setReport(null);
    setFailed(false);
    api.getProductUsageReport(days)
      .then((data) => { if (current) setReport(data); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [days, revision]);

  const hasObservations = report && report.observedEvents > 0;
  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-4 sm:p-6 space-y-4" aria-labelledby="usage-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="usage-title" className="font-bold text-white">App usage report</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select value={days} onChange={(event) => setDays(Number(event.target.value))}
            aria-label="Reporting period" className="rounded border border-slate-700 bg-slate-900 p-2 text-sm">
            {windows.map((window) => <option key={window} value={window}>Last {window} days</option>)}
          </select>
          <button type="button" className="rounded bg-slate-800 px-3 py-2 text-sm"
            onClick={() => setRevision((value) => value + 1)}>Refresh</button>
          <button type="button" className="rounded bg-blue-800 px-3 py-2 text-sm disabled:opacity-50"
            disabled={!hasObservations} onClick={() => { if (report) downloadReport(report); }}>Download CSV</button>
        </div>
      </div>
      {failed && <p role="status" className="text-slate-300">Usage data could not be loaded. Try refreshing.</p>}
      {!failed && !report && <p role="status" className="text-slate-400">Loading usage data…</p>}
      {report && (
        <p className="text-xs text-slate-400">
          {report.fromDate} to {report.throughDate} (IST).
          {report.coverageStart && <> Collection began {dateTime.format(new Date(report.coverageStart))} IST.</>}
          {' '}Counts cover members and guests who share usage. A signed-in account and a guest installation can be counted separately.
        </p>
      )}
      {report && !hasObservations && <p role="status" className="text-slate-300">No activity was recorded for this period.</p>}
      {hasObservations && (
        <>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              ['Observed accounts and installations', report.observedActors],
              ['Sessions with recorded activity', report.observedSessions],
              ['Screen opens', report.screenViews],
              ['Total recorded events', report.observedEvents],
            ] as const).map(([label, count]) => (
              <div key={label} className="rounded-lg bg-slate-900 p-3">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-1 font-semibold">{number.format(count)}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-3 lg:grid-cols-2">
            <Breakdown title="Most opened screens" rows={report.screens.map((row) => ({
              label: screenLabel(row.screen), count: row.views,
            }))} />
            <Breakdown title="Recorded actions" rows={report.events.map((row) => ({
              label: eventLabels[row.event] || row.event, count: row.count,
            }))} />
          </div>
          <details className="rounded-lg bg-slate-900 p-3">
            <summary className="cursor-pointer text-sm font-medium">Daily breakdown</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr><th className="py-2">Date</th><th>Events</th><th>Accounts and installations</th></tr></thead>
                <tbody>{report.daily.map(({ date, events, actors }) => (
                  <tr key={date} className="border-t border-slate-800">
                    <td className="py-2">{date}</td>
                    <td>{events === null ? 'Unavailable' : number.format(events)}</td>
                    <td>{actors === null ? 'Unavailable' : number.format(actors)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  return (
    <div className="rounded-lg bg-slate-900 p-3">
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      {rows.length === 0 ? <p className="text-xs text-slate-400">No events recorded.</p> : (
        <ul className="max-h-64 space-y-2 overflow-y-auto text-xs">
          {rows.map(({ label, count }) => (
            <li key={label} className="flex justify-between gap-3 text-slate-300">
              <span className="break-all">{label}</span><span>{number.format(count)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
