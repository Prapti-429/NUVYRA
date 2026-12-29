import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/api';

type ChecklistItem = {
  id: string;
  item_key: string;
  title: string;
  message: string;
  status: 'pending' | 'snoozed' | 'not_available' | 'uploaded';
  snoozed_until?: string | null;
  due: boolean;
};

const statusLabel = (item: ChecklistItem) => {
  if (item.status === 'uploaded') return 'Uploaded';
  if (item.status === 'not_available') return 'Not available — you can add it later';
  if (item.status === 'snoozed') {
    return item.snoozed_until ? 'Reminder postponed until ' + new Date(item.snoozed_until).toLocaleDateString() : 'Reminder postponed';
  }
  return 'Not uploaded';
};

export const DocumentChecklistReminder: React.FC = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await apiClient.get('/past-history/document-checklist');
      const next = (response.data?.items || []) as ChecklistItem[];
      setItems(next);
      setOpen(next.some(item => item.due));
    } catch {
      // A temporary API outage must not block the signed-in workspace.
    }
  }, []);

  useEffect(() => {\n    void load();\n    const refresh = () => { void load(); };\n    window.addEventListener('nuvyra:documents-updated', refresh);\n    return () => window.removeEventListener('nuvyra:documents-updated', refresh);\n  }, [load]);

  const act = async (item: ChecklistItem, action: string) => {
    setSaving(item.item_key);
    setError('');
    try {
      await apiClient.post('/past-history/document-checklist/' + item.item_key + '/action', { action });
      await load();
    } catch (e: any) {
      setError(e?.message || 'Could not update this reminder. Please try again.');
    } finally {
      setSaving(null);
    }
  };

  const outstanding = items.filter(item => item.status !== 'uploaded');
  const dueItems = items.filter(item => item.due);
  if (!items.length) return null;

  return <>
    {outstanding.length > 0 && <div className="border-b border-amber-500/20 bg-amber-950/30 px-4 sm:px-8 py-2.5">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-amber-100">
          <span aria-hidden="true">●</span>
          <span><strong>{outstanding.length} medical-record reminder{outstanding.length === 1 ? '' : 's'}</strong> · {outstanding.filter(x => x.status === 'pending' || x.due).length} awaiting action</span>
        </div>
        <Link to="/notifications" className="font-semibold text-amber-200 underline underline-offset-2">View in Notifications</Link>
      </div>
    </div>}

    {open && dueItems.length > 0 && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby="document-reminder-title">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111827] p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-300">A quick setup reminder</p><h2 id="document-reminder-title" className="mt-2 text-xl font-bold text-white">Add your existing medical records</h2></div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800" aria-label="Close reminder">✕</button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-300">If you have them, upload your latest blood-test reports and a recent prescription from any doctor. These help keep your personal record together. <strong className="text-white">They are optional</strong> — if you have never had these or do not have copies, choose “I don't have this”.</p>
        <div className="mt-5 space-y-4">
          {dueItems.map(item => <section key={item.item_key} className="rounded-xl border border-slate-700 bg-slate-900/70 p-4">
            <h3 className="font-semibold text-white">{item.title}</h3><p className="mt-1 text-xs leading-5 text-slate-400">{item.message}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" disabled={saving === item.item_key} onClick={() => { setOpen(false); navigate('/past-history?upload=' + item.item_key); }} className="rounded-lg bg-sky-400 px-3 py-2.5 text-xs font-semibold text-slate-950 disabled:opacity-50">Upload now</button>
              <button type="button" disabled={saving === item.item_key} onClick={() => void act(item, 'snooze_10_days')} className="rounded-lg border border-slate-600 px-3 py-2.5 text-xs text-slate-200 disabled:opacity-50">Remind me in 10 days</button>
              <button type="button" disabled={saving === item.item_key} onClick={() => void act(item, 'later')} className="rounded-lg border border-slate-600 px-3 py-2.5 text-xs text-slate-200 disabled:opacity-50">I'll do it later (tomorrow)</button>
              <button type="button" disabled={saving === item.item_key} onClick={() => void act(item, 'not_available')} className="rounded-lg border border-slate-600 px-3 py-2.5 text-xs text-slate-300 disabled:opacity-50">I don't have this</button>
            </div>
          </section>)}
        </div>
        {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
        <p className="mt-4 text-[11px] leading-5 text-slate-500">Choosing a reminder time does not mark a document as uploaded. NUVYRA marks it uploaded only after a file is successfully saved to your account. You can revisit these reminders from Notifications at any time.</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-4 w-full rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Close for now</button>
      </div>
    </div>}

    {outstanding.length > 0 && <div className="fixed bottom-4 right-4 z-[80] max-w-[calc(100vw-2rem)]">
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-full border border-amber-400/30 bg-[#172033] px-4 py-3 text-xs font-semibold text-amber-100 shadow-xl shadow-black/30 hover:bg-slate-800">
        <span aria-hidden="true">♢</span> Medical records <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">{outstanding.length}</span>
      </button>
    </div>}
    <div className="sr-only" aria-live="polite">{items.map(item => item.title + ': ' + statusLabel(item)).join('. ')}</div>
  </>;
};
