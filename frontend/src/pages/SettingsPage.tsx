import React, { useState } from 'react';
import { InfoButton } from '../components/common/InfoButton';
import { APP_LANGUAGES, useLanguage } from '../contexts/LanguageContext';

export const SettingsPage: React.FC = () => {
  const { language, setLanguage } = useLanguage();
  const [dailyReminder, setDailyReminder] = useState(() => localStorage.getItem('nuvyra-daily-reminder') !== 'off');

  const reminderChange = (enabled: boolean) => {
    setDailyReminder(enabled);
    localStorage.setItem('nuvyra-daily-reminder', enabled ? 'on' : 'off');
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Privacy & System Preferences</h1>
        <p className="text-slate-400 text-sm mt-1">Choose how NUVYRA communicates with you and review how your research data is handled.</p>
      </div>
      <section className="rounded-2xl bg-[#111827] border border-slate-800 p-6 space-y-5">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-white">Interface language</h2>
          <InfoButton title="Interface language">Your selection is shared across the application and saved on this device. Changing it does not delete your account, check-ins, or saved progress. Some specialist screens and AI-generated content may still have limited language coverage while translations are completed.</InfoButton>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {APP_LANGUAGES.map((item) => (
            <button key={item.value} type="button" aria-pressed={language === item.value} onClick={() => setLanguage(item.value)}
              className={`group min-h-[88px] rounded-2xl border p-4 text-left transition-all duration-200 ${language === item.value ? 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/30' : 'border-slate-700 bg-slate-900/60 hover:border-slate-500 hover:bg-slate-800/80'}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-xl font-semibold text-white">{item.native}</span>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${language === item.value ? 'border-sky-400 bg-sky-400 text-slate-950' : 'border-slate-600 text-transparent'}`}>✓</span>
              </span>
              <span className="mt-2 block text-xs text-slate-400">{item.label}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="rounded-2xl bg-gradient-to-br from-[#121B2B] to-[#0E1524] border border-sky-500/20 p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold text-white">Privacy, in plain language</h2><span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">Guided check-in</span><InfoButton title="Privacy scope">This disclosure applies only to the guided voice/video check-in. The separate general file-upload feature has different storage and retention behaviour. NUVYRA is a research prototype, not a medical device.</InfoButton></div>
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 space-y-2">
          <p className="text-sm font-semibold text-white">What happens when you record</p>
          <ul className="space-y-1 text-xs leading-5 text-slate-300">
            <li>• Voice and video are sent to the authenticated service only after your separate consent.</li>
            <li>• Original audio and video are stored in private object storage and linked to the check-in until you delete them.</li>
            <li>• Approved numerical descriptors and capture-quality metadata may be saved with the check-in.</li>
            <li>• Video processing can use a short-lived temporary file. Cleanup is attempted after processing, but an abrupt server interruption can prevent cleanup.</li>
            <li>• You can delete the original recordings, recording metadata, and audio/video-derived measurements for an individual check-in. This does not delete your self-reported answers or unrelated uploaded files.</li>
          </ul>
        </div>
        <p className="text-[11px] leading-5 text-slate-400">Important: files uploaded separately through the general Files feature follow a different storage path and may be retained. Do not treat this guided check-in privacy description as applying to those uploads.</p>
      </div>
      <section className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-5 space-y-2">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold text-white">Family caregiving profiles</h2><span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200">Not available yet</span></div>
        <p className="text-xs leading-5 text-slate-300">Your check-ins, history and AI comparisons currently belong to your signed-in account. NUVYRA does not yet create separate, independently stored profiles for a parent, grandparent or other family member. Please do not mix another person's health information into your own profile.</p>
        <p className="text-[11px] leading-5 text-slate-400">A safe family mode needs separate subject profiles, explicit caregiver permission, and strict separation of check-ins, files, laboratory records, reminders and AI baselines. A simple local label would not protect those records, so NUVYRA will not pretend that it does.</p>
      </section>
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-6 space-y-6 divide-y divide-slate-800">
        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2"><div><h3 className="text-sm font-medium text-white">Anonymized Telemetry Identifier</h3><p className="text-xs text-slate-500">Unique subject code used in research data exports</p></div><InfoButton title="Telemetry identifier">This is a project identifier used to connect your longitudinal measurements. It is not a medical diagnosis or score.</InfoButton></div>
          <span className="text-xs font-mono text-sky-400 bg-sky-500/10 px-3 py-1 rounded-lg border border-sky-500/20">NV-88219-BETA</span>
        </div>
        <div className="flex items-center justify-between pt-6">
          <div className="flex items-center gap-2"><div><h3 className="text-sm font-medium text-white">Daily Check-in Reminder</h3><p className="text-xs text-slate-500">Keep the daily reminder preference on this device</p></div><InfoButton title="Daily reminder">A reminder helps you collect measurements consistently. It does not mean you need to complete a check-in at a particular medical interval.</InfoButton></div>
          <input type="checkbox" checked={dailyReminder} onChange={(e) => reminderChange(e.target.checked)} className="accent-sky-500 w-4 h-4 rounded cursor-pointer" />
        </div>
      </div>
      <section className="rounded-2xl bg-[#111827] border border-slate-800 p-6">
        <div className="flex items-center gap-2"><h2 className="text-base font-bold text-white">About NUVYRA</h2><InfoButton title="About the software">NUVYRA combines several everyday-device signals over time to look for changes from a person's own usual pattern. It is a research prototype, not a diagnostic tool.</InfoButton></div>
        <p className="mt-2 text-sm leading-6 text-slate-400">NUVYRA uses multimodal digital-biomarker features, personal baselines, data-quality checks and longitudinal AI analysis to help users understand changes in their own recorded patterns.</p>
      </section>
    </div>
  );
};
