import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { aiService, AIAnalysisResponse } from '../services/aiService';
import { InfoButton } from '../components/common/InfoButton';
import { useLanguage, AppLanguage } from '../contexts/LanguageContext';
import { MultimodalCapture } from '../components/checkin/MultimodalCapture';

const PHYSICAL: Record<AppLanguage, string[]> = {
  English: ['Comfortable', 'Muscle stiffness', 'Tremor sensation', 'Physical weakness', 'Pain/discomfort', 'Shortness of breath', 'Other'],
  Hindi: ['आरामदायक', 'मांसपेशियों में जकड़न', 'कंपन जैसा महसूस होना', 'शारीरिक कमजोरी', 'दर्द/असहजता', 'सांस लेने में तकलीफ', 'अन्य'],
  French: ['À l’aise', 'Raideur musculaire', 'Sensation de tremblement', 'Faiblesse physique', 'Douleur/inconfort', 'Essoufflement', 'Autre'],
  Bengali: ['স্বস্তিতে', 'পেশিতে শক্তভাব', 'কাঁপার অনুভূতি', 'শারীরিক দুর্বলতা', 'ব্যথা/অস্বস্তি', 'শ্বাসকষ্ট', 'অন্যান্য'],
  Marathi: ['आरामदायक', 'स्नायूंमध्ये कडकपणा', 'कंप जाणवणे', 'शारीरिक अशक्तपणा', 'वेदना/अस्वस्थता', 'श्वास घेण्यास त्रास', 'इतर'],
  Telugu: ['సౌకర్యంగా ఉంది', 'కండరాల బిగుతు', 'వణుకు అనుభూతి', 'శారీరక బలహీనత', 'నొప్పి/అసౌకర్యం', 'శ్వాస తీసుకోవడంలో ఇబ్బంది', 'ఇతర'],
  Tamil: ['சௌகரியமாக உள்ளது', 'தசை இறுக்கம்', 'நடுக்கம் போன்ற உணர்வு', 'உடல் பலவீனம்', 'வலி/அசௌகரியம்', 'மூச்சுத்திணறல்', 'மற்றவை']
};
const PHYSICAL_OPTIONS_EN = ['Comfortable', 'Muscle stiffness', 'Tremor sensation', 'Physical weakness', 'Pain/discomfort', 'Shortness of breath', 'Other'];
const OBS: Record<AppLanguage, string[]> = {
  English: ['Vocal strain', 'Muscle stiffness', 'Tremor sensation', 'Brain fog', 'Sleep disruption'],
  Hindi: ['आवाज़ में खिंचाव', 'मांसपेशियों में जकड़न', 'कंपन जैसा महसूस होना', 'मानसिक धुंधलापन', 'नींद में बदलाव'],
  French: ['Fatigue vocale', 'Raideur musculaire', 'Sensation de tremblement', 'Brouillard mental', 'Perturbation du sommeil'],
  Bengali: ['কণ্ঠে চাপ', 'পেশিতে শক্তভাব', 'কাঁপার অনুভূতি', 'মনোযোগে ঝাপসাভাব', 'ঘুমের ব্যাঘাত'],
  Marathi: ['आवाजात ताण', 'स्नायूंमध्ये कडकपणा', 'कंप जाणवणे', 'विचारांत धूसरपणा', 'झोपेत बदल'],
  Telugu: ['గొంతులో ఒత్తిడి', 'కండరాల బిగుతు', 'వణుకు అనుభూతి', 'మనసు మబ్బుగా ఉండటం', 'నిద్రలో మార్పు'],
  Tamil: ['குரல் சிரமம்', 'தசை இறுக்கம்', 'நடுக்கம் போன்ற உணர்வு', 'மனத் தெளிவின்மை', 'தூக்கத்தில் இடையூறு']
};
const MOODS = [
  { key: 'better', title: 'Better than usual', icon: '↗', hint: 'Today feels easier' },
  { key: 'same', title: 'About the same', icon: '○', hint: 'Much like a usual day' },
  { key: 'different', title: 'A little different', icon: '◌', hint: 'Some things feel changed' },
  { key: 'significant', title: 'Noticeably different', icon: '✳', hint: 'A clear change for you' }
];
const MOOD_DEVIATION: Record<string, number> = { better: 0.1, same: 0, different: 0.5, significant: 1 };
const PHYSICAL_INDEX: Record<string, number> = {
  Comfortable: 1, 'Muscle stiffness': 2, 'Tremor sensation': 3,
  'Physical weakness': 4, 'Pain/discomfort': 5, 'Shortness of breath': 6, Other: 7
};

export const CheckInResearchPage: React.FC = () => {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [step, setStep] = useState(1);
  const [mood, setMood] = useState('');
  const [moodLevel, setMoodLevel] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [fatigue, setFatigue] = useState<number | null>(null);
  const [sleep, setSleep] = useState<number | null>(null);
  const [sleepHours, setSleepHours] = useState<number | null>(null);
  const [awakenings, setAwakenings] = useState<number | null>(null);
  const [concentration, setConcentration] = useState<number | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  const [physical, setPhysical] = useState('');
  const [physicalNotes, setPhysicalNotes] = useState('');
  const [observations, setObservations] = useState<string[]>([]);
  const [result, setResult] = useState<AIAnalysisResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [deletingMedia, setDeletingMedia] = useState(false);
  const [multimodalToken, setMultimodalToken] = useState<string | null>(null);
  const [multimodalQuality, setMultimodalQuality] = useState<any>(null);
  const [originalAudio, setOriginalAudio] = useState<File | null>(null);
  const [analysisAudio, setAnalysisAudio] = useState<File | null>(null);
  const [originalVideo, setOriginalVideo] = useState<File | null>(null);
  const [multimodalResult, setMultimodalResult] = useState<any>(null);
  const [recordingLinks, setRecordingLinks] = useState<any>(null);
  const [loadingRecordings, setLoadingRecordings] = useState(false);
  const [baselineCount, setBaselineCount] = useState(0);
  const [baselineLoading, setBaselineLoading] = useState(true);

  useEffect(() => {
    let active = true;
    aiService.history(90).then(history => {
      if (active) setBaselineCount(Number(history?.baseline_observations ?? history?.items?.length ?? 0));
    }).catch(() => undefined).finally(() => { if (active) setBaselineLoading(false); });
    return () => { active = false; };
  }, []);

  const physicalLabels = PHYSICAL[language] || PHYSICAL.English;
  const observationLabels = OBS[language] || OBS.English;

  const toggleObservation = (item: string) => {
    setObservations(current => current.includes(item) ? current.filter(value => value !== item) : [...current, item]);
  };

  const coreAnswered = [energy, fatigue, sleep, concentration, stress].filter(value => value !== null).length;
  const validateSurvey = () => {
    if (coreAnswered < 5) {
      setError('Your check-in is not ready yet. Please answer all five core reflections. If you cannot answer one accurately today, pause and return when you can.');
      return false;
    }
    if (![energy, fatigue, sleep, concentration, stress, moodLevel].every(value => value === null || (Number.isFinite(value) && value >= 1 && value <= 5))) {
      setError('Please check your selected ratings. Each rating must be between 1 and 5.');
      return false;
    }
    if ((sleepHours !== null && (!Number.isFinite(sleepHours) || sleepHours < 0 || sleepHours > 24)) || (awakenings !== null && (!Number.isInteger(awakenings) || awakenings < 0 || awakenings > 30))) {
      setError('Please check your sleep hours and number of awakenings.');
      return false;
    }
    setError('');
    return true;
  };

  const analyze = async () => {
    if (!multimodalToken || !originalAudio || !analysisAudio || !originalVideo) {
      setError('Both voice and face recordings must pass the separate 80% capture-quality check before this check-in can be submitted.');
      return;
    }
    if (!validateSurvey()) {
      setStep(1);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await aiService.analyze({
        ...(fatigue !== null ? { fatigue } : {}),
        ...(energy !== null ? { energy_level: energy } : {}),
        ...(sleep !== null ? { sleep_quality: sleep } : {}),
        ...(stress !== null ? { stress_level: stress } : {}),
        ...(concentration !== null ? { concentration_level: concentration } : {}),
        ...(moodLevel !== null ? { mood_level: moodLevel } : {}),
        ...(mood ? { mood_deviation: MOOD_DEVIATION[mood] ?? 0 } : {}),
        ...(physical ? { physical_comfort: PHYSICAL_INDEX[physical], physical_comfort_observation: physical } : {}),
        ...(sleepHours !== null ? { sleep_hours: sleepHours } : {}),
        ...(awakenings !== null ? { sleep_awakenings: awakenings } : {}),
        physical_comfort_notes: [physicalNotes, observations.length ? `Other observations selected: ${observations.join(', ')}` : ''].filter(Boolean).join('\n'),
        source_duration_seconds: 0,
        multimodal_quality_token: multimodalToken
      });
      try {
        const mediaResponse = await aiService.attachMultimodal(response.check_in_id, analysisAudio, originalVideo, originalAudio);
        setMultimodalResult(mediaResponse);
      } catch (mediaError) {
        setMultimodalResult(null);
        setResult(response);
        setError('Your check-in was saved, but NUVYRA could not retain the original recordings. The numerical analysis may be present; please retry the recording upload from this check-in or contact support.');
        return;
      }
      setResult(response);
      setBaselineCount(Number(response.baseline_observations ?? baselineCount + 1));
    } catch (e: any) {
      if (e?.status === 401) navigate('/login');
      else setError(e?.message || 'NUVYRA could not save this check-in. Please review your answers and try again.');
    } finally {
      setLoading(false);
    }
  };

  const loadOriginalRecordings = async () => {
    if (!result?.check_in_id || loadingRecordings) return;
    setLoadingRecordings(true);
    try {
      const response = await aiService.getMultimodalRecordings(result.check_in_id);
      setRecordingLinks(response.recordings ?? {});
    } catch {
      setError('NUVYRA could not create secure playback links. Please sign in again and retry.');
    } finally {
      setLoadingRecordings(false);
    }
  };

  const ratingLabels = [
    ['Energy', energy, setEnergy, ['Very low', 'Low', 'Usual', 'Good', 'High']],
    ['Fatigue', fatigue, setFatigue, ['None', 'A little', 'Some', 'A lot', 'Extreme']],
    ['Sleep quality', sleep, setSleep, ['Very poor', 'Poor', 'Okay', 'Good', 'Very good']],
    ['Concentration', concentration, setConcentration, ['Very difficult', 'Difficult', 'Okay', 'Good', 'Very easy']],
    ['Stress', stress, setStress, ['Very low', 'Low', 'Moderate', 'High', 'Very high']],
    ['Mood (optional)', moodLevel, setMoodLevel, ['Very low', 'Low', 'Okay', 'Good', 'Very good']]
  ] as Array<[string, number | null, React.Dispatch<React.SetStateAction<number | null>>, string[]]>;

  return <main className="mx-auto max-w-4xl space-y-6 py-5 text-white">
    <header className="rounded-3xl border border-slate-800 bg-gradient-to-br from-[#17233a] via-[#111827] to-[#0d1320] p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-300">NUVYRA · DAILY CHECK-IN</p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold">A little check-in with yourself</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">A few thoughtful answers help you notice how your days change over time. There are no right or wrong answers.</p>
        </div>
        <div className="hidden sm:flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-300/20 bg-sky-300/10 text-2xl text-sky-200">✦</div>
      </div>
      <div className="mt-6 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700"><div className={`h-full rounded-full bg-gradient-to-r from-sky-400 to-teal-300 transition-all ${step === 1 ? 'w-1/2' : 'w-full'}`} /></div>
        <span className="text-xs tabular-nums text-slate-400">Step {step} of 2</span>
      </div>
    </header>

    <section className="rounded-2xl border border-sky-400/20 bg-sky-400/5 px-4 py-3 sm:px-5">
      <div className="flex items-center gap-2"><span className="text-lg text-sky-300">✦</span><h2 className="text-sm font-semibold text-sky-100">Your reflections and two guided recordings</h2></div>
      <p className="mt-1 text-xs leading-5 text-slate-300">NUVYRA combines your five reflections with voice and face-video measurements in this experimental research workflow. Both recordings are checked separately and must score at least 80% for capture quality before submission.</p>
      <div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-[10px] text-slate-300">Voice quality ≥ 80%</span><span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-[10px] text-slate-300">Video quality ≥ 80%</span><span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-[10px] text-slate-300">Research-only measurements</span></div>
    </section>

    <section className="rounded-2xl border border-teal-400/20 bg-teal-400/5 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold text-teal-100">Calibrating your personal baseline</p><p className="mt-1 text-xs text-slate-400">{baselineCount >= 5 ? 'Your initial five-check-in calibration is complete. Keep logging to build a richer history.' : 'Each saved check-in adds another point to your personal reference. There is no need to rush.'}</p></div><strong className="text-sm tabular-nums text-teal-200">{baselineLoading ? 'Loading…' : baselineCount >= 5 ? 'Baseline ready' : 'Check-in ' + (baselineCount + 1) + ' of 5'}</strong></div>
      <div className="mt-3 grid grid-cols-5 gap-2" aria-label={baselineCount + ' of 5 baseline check-ins saved'}>{[1,2,3,4,5].map(day => <div key={day} className={'h-2 rounded-full ' + (day <= baselineCount ? 'bg-teal-300' : 'bg-slate-700')} />)}</div>
      <p className="mt-2 text-[10px] text-slate-500">{Math.min(baselineCount, 5)} of 5 initial check-ins saved · This is a product calibration milestone, not a clinical validation threshold.</p>
    </section>
    {error && <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">{error}</div>}

    {step === 1 && !result && <section className="space-y-5">
      <div className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7">
        <div className="flex items-center gap-2"><h2 className="text-lg font-semibold">How has today felt?</h2><p className="mt-1 text-xs text-slate-400">Optional context — choose only if it feels useful.</p><InfoButton title="About this question">This is your own description of today compared with your usual experience. It is not a medical assessment.</InfoButton></div>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MOODS.map(option => <button key={option.key} type="button" aria-pressed={mood === option.key} onClick={() => setMood(option.key)} className={`rounded-2xl border p-4 text-left transition-all ${mood === option.key ? 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/20' : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'}`}>
            <span className="flex items-center justify-between"><span className="text-2xl text-sky-300">{option.icon}</span><span className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] ${mood === option.key ? 'border-sky-300 bg-sky-300 text-slate-950' : 'border-slate-600 text-transparent'}`}>✓</span></span>
            <b className="mt-3 block text-sm text-white">{option.title}</b><span className="mt-1 block text-xs text-slate-400">{option.hint}</span>
          </button>)}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7">
        <div className="mb-5"><h2 className="text-lg font-semibold">A few quick reflections</h2><p className="mt-1 text-xs text-slate-400">Choose the tile that feels closest. Choose the answer that best matches your experience. All five core reflections are needed before this check-in can be saved.</p><div className="mt-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3"><div className="flex items-center justify-between text-xs"><span className="text-slate-300">Core reflections answered</span><strong className="text-sky-300">{coreAnswered} / 5</strong></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-teal-300 transition-all" style={{ width: `${coreAnswered / 5 * 100}%` }} /></div><p className="mt-2 text-[11px] text-slate-500">All 5 are required to continue. This checks that every field is filled—not whether an answer is medically accurate.</p></div></div>
        <div className="grid sm:grid-cols-2 gap-x-7 gap-y-5">
          {ratingLabels.map(([label, value, setter, words], index) => {
            const isCore = index < 5;
            return <div key={label} className="rounded-2xl border border-slate-800 bg-slate-950/40 p-3">
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-slate-200">{label}</span>{isCore && <span className="text-[9px] uppercase tracking-wider text-slate-500">Core</span>}</div>
              <div className="mt-3 grid grid-cols-5 gap-1">
                {words.map((word, optionIndex) => <button key={word} type="button" aria-pressed={value === optionIndex + 1} onClick={() => setter(optionIndex + 1)} className={`min-w-0 rounded-xl border px-1 py-2 text-center transition ${value === optionIndex + 1 ? 'border-sky-400 bg-sky-400/15 text-sky-200' : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600'}`}><span className="block text-sm font-semibold">{optionIndex + 1}</span><span className="mt-1 block truncate text-[9px]">{word}</span></button>)}
              </div>
              <button type="button" onClick={() => setter(null)} className={`mt-2 text-[11px] underline underline-offset-2 ${value === null ? 'text-sky-300' : 'text-slate-500 hover:text-slate-300'}`}>{isCore ? 'Clear answer' : 'Skip this'}</button>
            </div>;
          })}
        </div>
        <div className="mt-6 grid sm:grid-cols-2 gap-4">
          <label className="block"><span className="text-sm text-slate-300">Hours slept <span className="text-xs text-slate-500">(optional)</span></span><input aria-label="Hours slept" className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950 p-3 text-white" type="number" min="0" max="24" step="0.5" value={sleepHours ?? ''} onChange={event => setSleepHours(event.target.value === '' ? null : Number(event.target.value))} /></label>
          <label className="block"><span className="text-sm text-slate-300">Times you woke up <span className="text-xs text-slate-500">(optional)</span></span><input aria-label="Times you woke up" className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950 p-3 text-white" type="number" min="0" max="30" value={awakenings ?? ''} onChange={event => setAwakenings(event.target.value === '' ? null : Number(event.target.value))} /></label>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Anything else about how you feel?</h2>
        <p className="mt-1 text-xs text-slate-400">Optional context. Skip it if you are unsure or would rather not answer.</p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {physicalLabels.map((label, index) => <button key={PHYSICAL_OPTIONS_EN[index]} type="button" aria-pressed={physical === PHYSICAL_OPTIONS_EN[index]} onClick={() => setPhysical(PHYSICAL_OPTIONS_EN[index])} className={`min-h-20 rounded-2xl border p-3 text-left text-xs transition-all ${physical === PHYSICAL_OPTIONS_EN[index] ? 'border-teal-300 bg-teal-400/10 text-teal-100' : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-600'}`}>
            <span className="mb-2 block text-lg text-teal-300">{['✓', '⌁', '≈', '↘', '◇', '≋', '+'][index]}</span>{label}
          </button>)}
        </div>
        <details className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/40 p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-300">Add extra context <span className="text-xs text-slate-500">(optional)</span></summary>
          <textarea aria-label="Additional context" value={physicalNotes} onChange={event => setPhysicalNotes(event.target.value)} placeholder="Anything else you would like NUVYRA to know?" className="mt-3 w-full rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm text-white" rows={2} />
          <div className="mt-4"><p className="mb-2 text-xs text-slate-400">Anything else you noticed?</p><div className="flex flex-wrap gap-2">{observationLabels.map((label, index) => <button key={label} type="button" aria-pressed={observations.includes(OBS.English[index])} onClick={() => toggleObservation(OBS.English[index])} className={`rounded-full border px-3 py-2 text-xs ${observations.includes(OBS.English[index]) ? 'border-sky-400 bg-sky-500/10 text-sky-200' : 'border-slate-800 text-slate-400'}`}>{label}</button>)}</div></div>
        </details>
      </div>

      <button type="button" onClick={() => validateSurvey() && setStep(2)} className="w-full rounded-2xl bg-gradient-to-r from-sky-400 to-teal-300 py-4 font-semibold text-slate-950 shadow-lg shadow-sky-950/20 transition hover:brightness-105">Review my check-in <span className="ml-1">→</span></button>
    </section>}

    {step === 2 && !result && <section className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7 space-y-5">
      <div><p className="text-[11px] uppercase tracking-[0.18em] text-teal-300">Almost there</p><h2 className="mt-2 text-xl font-semibold">Your check-in, at a glance</h2><p className="mt-1 text-sm text-slate-400">Take a quick look before saving. You can go back and change anything.</p></div>
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-4">
          <h3 className="text-sm font-semibold text-white">1. Your reflections</h3>
          <p className="mt-1 text-xs text-slate-400">Your answers are shown exactly as supplied. These five core ratings alone contribute to the experimental self-report index.</p>
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              ['Overall feeling', MOODS.find(item => item.key === mood)?.title || 'Not provided'],
              ['Energy', energy === null ? 'Not answered' : `${energy}/5 · ${ratingLabels[0][3][energy - 1]}`],
              ['Fatigue', fatigue === null ? 'Not answered' : `${fatigue}/5 · ${ratingLabels[1][3][fatigue - 1]}`],
              ['Sleep quality', sleep === null ? 'Not answered' : `${sleep}/5 · ${ratingLabels[2][3][sleep - 1]}`],
              ['Concentration', concentration === null ? 'Not answered' : `${concentration}/5 · ${ratingLabels[3][3][concentration - 1]}`],
              ['Stress', stress === null ? 'Not answered' : `${stress}/5 · ${ratingLabels[4][3][stress - 1]}`],
              ['Mood rating', moodLevel === null ? 'Skipped' : `${moodLevel}/5 · ${ratingLabels[5][3][moodLevel - 1]}`],
              ['Hours slept', sleepHours === null ? 'Not provided' : `${sleepHours} hours`],
              ['Times awakened', awakenings === null ? 'Not provided' : String(awakenings)],
              ['Physical comfort', physical || 'Not provided'],
            ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p><p className="mt-2 text-sm font-medium text-white">{value}</p></div>)}
          </div>
          {physicalNotes && <div className="mt-3 rounded-xl bg-slate-900/70 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">Additional notes</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">{physicalNotes}</p></div>}
          {observations.length > 0 && <div className="mt-3 rounded-xl bg-slate-900/70 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">Other observations</p><p className="mt-1 text-sm text-slate-200">{observations.join(', ')}</p></div>}
        </div>
        <MultimodalCapture onReady={setMultimodalToken} onQualityReady={setMultimodalQuality} onFileReady={(kind, file, analysisFile) => { if (kind === 'audio') { setOriginalAudio(file); setAnalysisAudio(analysisFile ?? null); } else { setOriginalVideo(file); } }} />
        {multimodalQuality?.quality_passed && <div className="rounded-2xl border border-teal-400/30 bg-teal-400/5 p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">2. Recording measurements included in this check-in</h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">These values were extracted by the server from the recordings you just submitted for quality review. They are experimental signal descriptors, not diagnoses. Original recordings are retained in private storage until you delete them. You can delete them together with the experimental measurements.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/70 p-3"><p className="text-[10px] uppercase text-slate-500">Voice capture quality</p><p className="mt-1 text-xl font-semibold text-teal-200">{multimodalQuality.audio?.quality_score ?? '—'}%</p></div>
            <div className="rounded-xl bg-slate-950/70 p-3"><p className="text-[10px] uppercase text-slate-500">Face-video capture quality</p><p className="mt-1 text-xl font-semibold text-teal-200">{multimodalQuality.video?.quality_score ?? '—'}%</p></div>
          </div>
          {(['audio', 'video'] as const).map(modality => {
            const features = Object.entries(multimodalQuality[modality]?.features || {}).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]));
            return <div key={modality} className="rounded-xl border border-slate-700 bg-slate-950/60 p-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">{modality === 'audio' ? 'Voice / acoustic features' : 'Face / visual features'}</h4>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {features.map(([name, value]) => <div key={name} className="flex items-start justify-between gap-3 border-b border-slate-800/70 py-2"><span className="text-xs text-slate-400">{name.replace(/^(audio|video)_/, '').replace(/_/g, ' ')}</span><span className="shrink-0 text-xs font-medium tabular-nums text-white">{value.toFixed(4)}</span></div>)}
              </div>
              {features.length === 0 && <p className="mt-2 text-xs text-slate-500">No numeric features were available for this recording.</p>}
            </div>;
          })}
          <p className="text-[11px] leading-5 text-slate-500">Unavailable measurements are omitted rather than replaced with zero. Audio/video features are stored separately and do not change the numerical self-report index.</p>
        </div>}
      </div>
      <div className="grid sm:grid-cols-2 gap-3"><button type="button" onClick={() => setStep(1)} className="rounded-2xl border border-slate-700 py-3 text-sm font-semibold text-slate-200">Back to edit</button><button type="button" disabled={loading || !multimodalToken} onClick={analyze} className="rounded-2xl bg-gradient-to-r from-sky-400 to-teal-300 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50">{loading ? 'Processing approved measurements…' : multimodalToken ? 'Save check-in' : 'Complete both recording quality checks first'}</button></div>
    </section>}

    {result && <section className="rounded-2xl border border-teal-400/25 bg-teal-400/5 p-4">
      <p className="text-sm font-semibold text-teal-100">Your check-in has been saved</p>
      <p className="mt-1 text-xs leading-5 text-slate-300">{sleepHours !== null ? 'You recorded ' + sleepHours + ' hours of sleep in this saved entry.' : 'Your reflections and selected context are now part of your saved history.'}{physical ? ' You also noted: ' + physical + '.' : ''}{observations.length ? ' Other observations: ' + observations.join(', ') + '.' : ''}</p>
      <p className="mt-2 text-[10px] text-slate-500">This reflects only the information saved in this check-in. NUVYRA will not label it your best or worst without a comparable saved history.</p>
    </section>}
    {result && multimodalResult && <section className="rounded-3xl border border-violet-400/25 bg-violet-400/5 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-violet-200">Experimental multimodal observations</p>
          <h2 className="mt-1 text-lg font-semibold text-white">What NUVYRA measured</h2>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[10px] font-semibold text-emerald-200">Original recordings retained</span>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-300">Your original audio and video were saved to private storage. The measurements below are calculated from analysis copies. They are experimental, recording-dependent observations—not diagnoses, emotions, or validated clinical biomarkers.</p>
      <div className="mt-3">
        <button type="button" onClick={loadOriginalRecordings} disabled={loadingRecordings} className="rounded-xl border border-violet-300/30 bg-violet-300/10 px-3 py-2 text-xs font-semibold text-violet-100 disabled:opacity-50">{loadingRecordings ? 'Preparing secure playback…' : 'View my original recordings'}</button>
        <p className="mt-1 text-[10px] text-slate-500">Playback links are private, require your signed-in account, and expire after 60 seconds.</p>
        {recordingLinks && <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {recordingLinks.audio?.url && <div className="rounded-xl bg-slate-950/60 p-3"><p className="mb-2 text-xs font-medium text-slate-200">Original voice recording</p><audio controls preload="none" className="w-full" src={recordingLinks.audio.url}>Your browser does not support audio playback.</audio></div>}
          {recordingLinks.video?.url && <div className="rounded-xl bg-slate-950/60 p-3"><p className="mb-2 text-xs font-medium text-slate-200">Original face video</p><video controls playsInline preload="none" className="w-full rounded-lg" src={recordingLinks.video.url}>Your browser does not support video playback.</video></div>}
        </div>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-950/60 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">Audio capture quality</p><p className="mt-1 text-lg font-semibold text-white">{Number(multimodalResult.audio_quality_score).toFixed(1)}%</p></div>
        <div className="rounded-2xl bg-slate-950/60 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">Video capture quality</p><p className="mt-1 text-lg font-semibold text-white">{Number(multimodalResult.video_quality_score).toFixed(1)}%</p></div>
        <div className="rounded-2xl bg-slate-950/60 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">Measurements stored</p><p className="mt-1 text-lg font-semibold text-white">{multimodalResult.features?.length ?? 0}</p></div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(multimodalResult.features ?? []).map((feature: any) => <div key={feature.modality + ':' + feature.name} className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 px-3 py-2">
          <div className="min-w-0"><p className="truncate text-xs font-medium text-slate-200">{String(feature.name).replace(/^(audio|video)_/, '').replaceAll('_', ' ')}</p><p className="text-[10px] text-slate-500">{feature.modality === 'audio' ? 'Audio' : 'Video'} · {feature.pattern === 'baseline_building' ? 'Building personal reference' : feature.pattern === 'notable_personal_change' ? 'Different from prior observations' : 'Within observed personal range'}</p></div>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-white">{Number(feature.value).toFixed(3)}</p>
        </div>)}
      </div>
      <p className="mt-4 text-[10px] leading-4 text-slate-500">{(multimodalResult.limitations ?? []).join(' ')}</p>
    </section>}
    {result && <section className="space-y-5">
      <div className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-white">What You Reported</h3><span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-200">Self-reported</span></div>
        <p className="mt-1 text-xs text-slate-400">Your overall feeling and physical-comfort choice are kept as context. They are not turned into numeric index inputs.</p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[['Overall feeling',MOODS.find(item=>item.key===mood)?.title||'Not provided'],['Fatigue',fatigue===null?'Not answered':`${fatigue}/5`],['Energy',energy===null?'Not answered':`${energy}/5`],['Sleep',`${sleep===null?'Not answered':`${sleep}/5`}${sleepHours === null ? '' : ` · ${sleepHours}h`}`],['Stress',stress===null?'Not answered':`${stress}/5`],['Concentration',concentration===null?'Not answered':`${concentration}/5`],['Physical comfort',physical||'Not provided'],['Waking during night',(awakenings === null ? 'Not provided' : String(awakenings))]].map(([label,value])=><div key={label} className="rounded-2xl bg-slate-950/60 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p><p className="mt-2 text-sm font-medium text-white">{value}</p></div>)}
        </div>
      </div>
      <div className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7">
        <p className="text-[11px] uppercase tracking-[0.18em] text-teal-300">Check-in saved</p>
        <h2 className="mt-2 text-xl font-semibold">Your personal picture</h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">{result.explanation}</p>
        <div className="mt-3 rounded-xl border border-sky-400/20 bg-sky-400/5 p-3">
          <p className="text-xs font-semibold text-sky-100">What this AI result actually uses</p>
          <p className="mt-1 text-xs leading-5 text-slate-300">The numerical index is calculated from five self-reported ratings: fatigue, energy, sleep quality, stress and concentration. Voice/video descriptors are analyzed separately and do not change this score. Uploaded documents and verified laboratory values are background context only; they are not score inputs.</p>
        </div>
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-slate-950/60 p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Personal reference</p><b className="mt-2 block text-lg text-white">{result.baseline_observations >= 5 ? 'Ready' : 'Building'}</b></div>
          <div className="rounded-2xl bg-slate-950/60 p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Core reflections supplied</p><b className="mt-2 block text-lg text-white">{Math.round(result.data_quality_score * 5)} of 5</b><p className="mt-1 text-[10px] text-slate-500">Completeness only — not accuracy</p></div>
          {result.baseline_observations >= 5 && <div className="rounded-2xl bg-slate-950/60 p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Personal pattern index</p><b className="mt-2 block text-lg text-white">{result.overall_score.toFixed(0)} / 100</b></div>}
        </div>
        {result.baseline_observations < 5 && <p className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3 text-xs leading-5 text-slate-300">Your personal reference is still taking shape. NUVYRA will show comparisons after at least five check-ins using this version of the method.</p>}
      </div>

      {result.context?.document_count > 0 && <div className="rounded-3xl border border-violet-500/20 bg-violet-500/5 p-5 space-y-3">
        <div><h3 className="font-semibold text-white">Your saved records</h3><p className="mt-1 text-xs leading-5 text-slate-400">NUVYRA found {result.context.document_count} uploaded document(s). These summaries are background context only. Their laboratory values are not used in the personal pattern index.</p></div>
        {(result.context.analyzed_documents || []).slice(0, 5).map((doc, index) => <div key={doc.filename + index} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3"><div className="flex flex-wrap justify-between gap-2"><b className="text-xs text-slate-200">{doc.filename}</b><span className="text-[10px] text-slate-500">{doc.document_type}</span></div>{doc.summary && <p className="mt-2 text-xs leading-5 text-slate-300">{doc.summary}</p>}<p className="mt-2 text-[11px] text-slate-500">Tests mentioned: {doc.tests?.length ? doc.tests.join(', ') : 'Not identified'} · Dates found: {doc.dates?.length ? doc.dates.join(', ') : 'Not identified'}</p></div>)}
      </div>}

      <section className="rounded-3xl border border-sky-500/20 bg-[#101b2b] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-white">Personal Pattern Experiment</h3><span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200">Experimental Signals</span></div>
        <p className="mt-1 text-xs leading-5 text-slate-300">Voice and visual descriptors are an exploratory research layer, not a medical measurement. They are not your reported symptoms, verified laboratory results, or a diagnosis. Lighting, camera position, background noise, language, device quality, and ordinary day-to-day variation can affect them. A baseline comparison appears only after at least three compatible earlier measurements.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-2 text-slate-200">Audio capture quality: {result.multimodal_quality?.audio_quality_score ?? '—'}%</span>
          <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-2 text-slate-200">Video capture quality: {result.multimodal_quality?.video_quality_score ?? '—'}%</span>
          <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-2 text-slate-400">Required: 80% each</span>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Experimental pattern grouping — audio: {result.multimodal_quality?.pattern_classification?.audio || 'baseline building'} · video: {result.multimodal_quality?.pattern_classification?.video || 'baseline building'}</p>
        <div className="mt-4 grid sm:grid-cols-2 gap-2">
          {result.features.filter(feature => ['acoustic', 'facial_visual'].includes(feature.category)).map(feature => (
            <div key={feature.name} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-xs font-medium text-slate-200 capitalize">{feature.name.replace(/^(audio|video)_/, '').replace(/_/g, ' ')}</p>
              <p className="mt-1 text-sm font-semibold text-sky-200">{Number(feature.value).toFixed(3)}</p>
              <p className="mt-1 text-[10px] text-slate-500">{feature.deviation === null || feature.deviation === undefined ? 'Personal baseline building' : 'Robust baseline deviation: ' + feature.deviation + ' MAD'}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-5 text-slate-500">Unavailable measurements are omitted, never replaced with zero. These experimental features must not be used to diagnose, screen for, or rule out a medical condition. They can be affected by recording conditions and should be interpreted only as exploratory changes in a person's own data.</p>
      </section>
      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm font-semibold text-white">Voice and video measurements</p><p className="mt-1 text-xs text-slate-400">Delete the original voice/video recordings and their experimental features for this check-in. Deletion removes both stored files and derived measurements.</p></div>
        <button type="button" disabled={deletingMedia} onClick={async () => {
          setDeletingMedia(true);
          try {
            await aiService.deleteMultimodal(result.check_in_id);
            setRecordingLinks(null);
            setMultimodalResult(null);
            setResult(current => current ? {
              ...current,
              features: current.features.filter(feature => !['acoustic', 'facial_visual'].includes(feature.category)),
              modalities_present: current.modalities_present.filter(item => !['acoustic', 'facial_visual'].includes(item)),
              missing_modalities: [...new Set([...current.missing_modalities, 'acoustic', 'facial_visual'])],
              limitations: [...current.limitations, 'You deleted the experimental audio/video measurements from this check-in.'],
              multimodal_quality: undefined
            } : current);
          } catch { setError('NUVYRA could not delete these measurements right now. Please try again.'); }
          finally { setDeletingMedia(false); }
        }} className="rounded-xl border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 disabled:opacity-40">{deletingMedia ? 'Deleting…' : 'Delete recordings and measurements'}</button>
      </div>
      <div className="rounded-3xl border border-slate-800 bg-[#111827] p-5 sm:p-7"><h3 className="font-semibold">What to keep in mind</h3><ul className="mt-3 space-y-2 text-sm leading-6 text-slate-400">{(result.limitations || []).map(item => <li key={item}>• {item}</li>)}</ul></div>
      <div className="grid sm:grid-cols-2 gap-3"><button type="button" onClick={() => navigate('/trends')} className="rounded-2xl bg-teal-400 py-3 font-semibold text-slate-950">View my trends</button><button type="button" onClick={() => navigate('/dashboard')} className="rounded-2xl border border-slate-700 py-3 font-semibold text-slate-200">Back to home</button></div>
    </section>}
  </main>;
};
