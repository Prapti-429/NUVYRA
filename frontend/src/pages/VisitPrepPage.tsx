import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { aiService, AIAnalysisResponse, AIHistoryPoint } from '../services/aiService';

type ConfirmedLab = {
  test_name: string;
  value: string;
  unit: string;
  reference_range_text: string;
  collection_date?: string | null;
  status: string;
  explanation?: string;
  verified: boolean;
};

const dateLabel = (value?: string | null) => {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not recorded' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const VisitPrepChart: React.FC<{ points: AIHistoryPoint[] }> = ({ points }) => {
  if (!points.length) return <p className="text-sm text-slate-500">No saved check-ins are available in this 30-day window.</p>;
  const values = points.map(point => Number(point.score)).filter(Number.isFinite);
  if (!values.length) return <p className="text-sm text-slate-500">No usable pattern scores are available for this period.</p>;
  const width = 720, height = 150, pad = 18;
  const min = Math.min(...values, 0), max = Math.max(...values, 100), range = Math.max(1, max - min);
  const coords = values.map((value, index) => ({
    x: pad + index * (width - pad * 2) / Math.max(1, values.length - 1),
    y: height - pad - (value - min) / range * (height - pad * 2),
    value
  }));
  const path = coords.map((point, index) => (index ? 'L' : 'M') + point.x.toFixed(1) + ' ' + point.y.toFixed(1)).join(' ');
  return <div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Personal pattern index across saved check-ins in the last 30 days" className="w-full h-36">
      {[0, 50, 100].map(value => {
        const y = height - pad - value / 100 * (height - pad * 2);
        return <g key={value}><line x1={pad} x2={width - pad} y1={y} y2={y} stroke="#d6d3d1" strokeDasharray="4 5" /><text x="2" y={y - 3} fill="#78716c" fontSize="10">{value}</text></g>;
      })}
      <path d={path} fill="none" stroke="#718b78" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="4" fill="#718b78"><title>{point.value.toFixed(1)}</title></circle>)}
    </svg>
    <div className="flex justify-between text-[11px] text-stone-500"><span>{dateLabel(points[0]?.generated_at)}</span><span>{points.length} saved observations</span><span>{dateLabel(points[points.length - 1]?.generated_at)}</span></div>
    <p className="mt-2 text-[11px] text-stone-500">This is an experimental self-report pattern index, not a medical measurement or diagnosis.</p>
  </div>;
};

export const VisitPrepPage: React.FC = () => {
  const navigate = useNavigate();
  const [history, setHistory] = useState<AIHistoryPoint[]>([]);
  const [latest, setLatest] = useState<AIAnalysisResponse | null>(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([aiService.history(90), aiService.latest().catch(() => null)])
      .then(([historyResponse, latestResponse]) => {
        if (!active) return;
        setHistory(historyResponse?.items || []);
        setLatest(latestResponse);
      })
      .catch((reason: any) => { if (active) setError(reason?.message || 'Your visit summary could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const recentPoints = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return [...history]
      .filter(point => {
        const timestamp = new Date(point.generated_at).getTime();
        return Number.isFinite(timestamp) && timestamp >= cutoff;
      })
      .sort((a, b) => new Date(a.generated_at).getTime() - new Date(b.generated_at).getTime());
  }, [history]);

  const confirmedLabs = useMemo(() => {
    const documents = latest?.context?.analyzed_documents || [];
    return documents.flatMap(document => (document.confirmed_lab_results || [])
      .filter((lab: ConfirmedLab) => lab.verified === true)
      .map((lab: ConfirmedLab) => ({ ...lab, filename: document.filename })));
  }, [latest]);

  const outOfRangeLabs = confirmedLabs.filter(lab => lab.status === 'below_lab_range' || lab.status === 'above_lab_range');
  const trendLabel = recentPoints.length > 1 ? recentPoints[recentPoints.length - 1].trend || 'Available in chart' : 'Not enough saved observations';
  const latestPoint = recentPoints[recentPoints.length - 1];

  return <main className="visit-prep mx-auto max-w-5xl space-y-5 p-4 sm:p-6 text-stone-800">
    <style>{`
      .visit-prep { color: #292f2b; }
      @media print {
        @page { size: A4 portrait; margin: 12mm; }
        body { background: #fff !important; color: #292f2b !important; }
        body * { visibility: hidden !important; }
        .visit-prep, .visit-prep * { visibility: visible !important; }
        .visit-prep { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; max-width: none !important; padding: 0 !important; margin: 0 !important; color: #292f2b !important; font-size: 10pt !important; }
        .visit-prep .no-print { display: none !important; }
        .visit-prep .print-card { background: #fff !important; border: 1px solid #d6d3d1 !important; box-shadow: none !important; break-inside: avoid; }
        .visit-prep h1 { font-size: 21pt !important; }
        .visit-prep h2 { font-size: 12pt !important; }
        .visit-prep p, .visit-prep li { color: #44403c !important; }
        .visit-prep svg { max-height: 105px !important; }
        .visit-prep .print-notes { min-height: 46px !important; white-space: pre-wrap; }
      }
    `}</style>

    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">NUVYRA · APPOINTMENT PREPARATION</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Visit Prep</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">A concise review of your recent self-reported pattern and the laboratory results you have personally verified. Experimental voice/video descriptors are excluded from this summary. Bring the original reports and discuss any questions with your healthcare professional.</p>
      </div>
      <div className="no-print flex flex-wrap gap-2">
        <button type="button" onClick={() => navigate('/reports')} className="rounded-xl border border-stone-300 px-4 py-2 text-sm">Back to reports</button>
        <button type="button" onClick={() => window.print()} disabled={loading} className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Print / Save 1-Page Summary</button>
      </div>
    </header>

    {error && <div role="alert" className="no-print rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</div>}
    {loading ? <div className="print-card rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">Loading your saved information…</div> : <>
      <section className="print-card rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Your recent 30-day check-in trend</h2><p className="mt-1 text-xs text-stone-500">Based on saved check-ins dated within the last 30 days.</p></div>
          <div className="text-right"><p className="text-xs text-stone-500">Latest self-report pattern</p><p className="mt-1 text-sm font-semibold">{trendLabel}</p></div>
        </div>
        <div className="mt-3"><VisitPrepChart points={recentPoints} /></div>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-stone-100 pt-3 sm:grid-cols-3">
          <div><p className="text-[11px] text-stone-500">Saved check-ins</p><p className="mt-1 text-lg font-semibold">{recentPoints.length}</p></div>
          <div><p className="text-[11px] text-stone-500">Personal Pattern Experiment index</p><p className="mt-1 text-lg font-semibold">{latestPoint && Number.isFinite(Number(latestPoint.score)) ? Number(latestPoint.score).toFixed(1) : 'Not available'}</p></div>
          <div><p className="text-[11px] text-stone-500">Report generated</p><p className="mt-1 text-sm font-medium">{new Date().toLocaleDateString()}</p></div>
        </div>
      </section>

      <section className="print-card rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">Verified laboratory results</h2><p className="mt-1 text-xs text-stone-500">Only results you confirmed against the original uploaded report are shown.</p></div><span className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600">{confirmedLabs.length} verified</span></div>
        {outOfRangeLabs.length > 0 && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-semibold text-amber-900">Results outside the laboratory's stated reference range</p><div className="mt-2 space-y-2">{outOfRangeLabs.slice(0, 4).map((lab, index) => <div key={lab.test_name + lab.filename + index} className="flex flex-wrap justify-between gap-2 border-b border-amber-100 pb-2 last:border-0 last:pb-0"><div><p className="text-sm font-semibold text-stone-800">{lab.test_name}</p><p className="text-[11px] text-stone-600">{lab.collection_date ? dateLabel(lab.collection_date) : 'Date not recorded'} · {lab.reference_range_text || 'Reference range not recorded'}</p><p className="text-[11px] text-stone-600">{lab.filename}</p></div><div className="text-right"><p className="text-sm font-semibold">{lab.value} {lab.unit}</p><p className="text-[11px] font-medium text-amber-800">{lab.status === 'below_lab_range' ? 'Below stated range' : 'Above stated range'}</p></div></div>)}</div></div>}
        {confirmedLabs.length === 0 ? <p className="mt-3 text-sm text-stone-500">No user-verified laboratory results are available in the latest saved document context.</p> : <div className="mt-3 grid gap-2 sm:grid-cols-2">{confirmedLabs.slice(0, 6).map((lab, index) => <div key={lab.test_name + lab.filename + index} className="rounded-xl border border-stone-200 p-3"><div className="flex justify-between gap-2"><p className="text-sm font-semibold">{lab.test_name}</p><p className="text-sm">{lab.value} {lab.unit}</p></div><p className="mt-1 text-[11px] text-stone-500">{lab.reference_range_text || 'Reference range not recorded'} · {dateLabel(lab.collection_date)}</p></div>)}</div>}
        {confirmedLabs.length > 6 && <p className="mt-2 text-[10px] text-stone-500">Showing the six most recent confirmed entries available in this summary. Review Past History for the complete record.</p>}<p className="mt-3 text-[10px] leading-4 text-stone-500">An out-of-range flag only means the value is outside the reference interval you confirmed from that laboratory. It does not establish a diagnosis or urgency. Please review it with your clinician.</p>
      </section>

      <section className="print-card rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Questions and notes for your appointment</h2>
        <p className="mt-1 text-xs text-stone-500">These notes are added to this printout only; they are not saved to your NUVYRA account.</p>
        <textarea className="no-print mt-3 w-full rounded-xl border border-stone-300 bg-white p-3 text-sm text-stone-800" rows={3} value={notes} onChange={event => setNotes(event.target.value)} placeholder="What would you like to ask or remember during your appointment?" />
        <div className="print-notes mt-2 min-h-10 rounded-lg border border-stone-200 p-3 text-sm">{notes.trim() || 'No appointment notes added.'}</div>
      </section>
    </>}
    <footer className="text-[10px] leading-4 text-stone-500">NUVYRA is an observational software prototype, not a diagnostic system or medical device. Its personal pattern index and signal measurements are exploratory. This summary is for discussion with a qualified healthcare professional, not for diagnosis or treatment decisions.</footer>
  </main>;
};

export default VisitPrepPage;
