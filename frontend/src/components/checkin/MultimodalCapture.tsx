import React, { useRef, useState } from 'react';
import { aiService } from '../../services/aiService';

type MediaFiles = { audio: File; video: File };
type Props = { onReady: (token: string | null) => void; onQualityReady?: (result: any | null) => void };

async function toWav(blob: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const channels = decoded.numberOfChannels;
    const length = decoded.length;
    const interleaved = new Float32Array(length * channels);
    for (let c = 0; c < channels; c++) {
      const data = decoded.getChannelData(c);
      for (let i = 0; i < length; i++) interleaved[i * channels + c] = data[i] || 0;
    }
    const buffer = new ArrayBuffer(44 + interleaved.length * 2);
    const view = new DataView(buffer);
    const write = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
    write(0, 'RIFF'); view.setUint32(4, 36 + interleaved.length * 2, true); write(8, 'WAVE');
    write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, channels, true); view.setUint32(24, decoded.sampleRate, true);
    view.setUint32(28, decoded.sampleRate * channels * 2, true); view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true); write(36, 'data'); view.setUint32(40, interleaved.length * 2, true);
    let offset = 44;
    for (const sample of interleaved) {
      const value = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, value < 0 ? value * 32768 : value * 32767, true);
      offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  } finally { await context.close(); }
}

export const MultimodalCapture: React.FC<Props> = ({ onReady, onQualityReady }) => {
  const [consent, setConsent] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [recording, setRecording] = useState<'audio' | 'video' | null>(null);
  const [checking, setChecking] = useState(false);
  const [quality, setQuality] = useState<any>(null);
  const [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const start = async (kind: 'audio' | 'video') => {
    try {
      setError(''); setQuality(null); onReady(null); onQualityReady?.(null);
      const stream = await navigator.mediaDevices.getUserMedia(kind === 'audio'
        ? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } }
        : { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } }, audio: false });
      streamRef.current = stream;
      const mime = kind === 'audio'
        ? (MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm')
        : (MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : 'video/webm');
      const media = new MediaRecorder(stream, { mimeType: mime });
      chunks.current = [];
      media.ondataavailable = event => { if (event.data.size) chunks.current.push(event.data); };
      media.onstop = async () => {
        try {
          const raw = new Blob(chunks.current, { type: mime });
          if (kind === 'audio') {
            const wav = await toWav(raw);
            setAudioFile(new File([wav], 'nuvyra-voice.wav', { type: 'audio/wav' }));
          } else {
            setVideoFile(new File([raw], 'nuvyra-face.webm', { type: 'video/webm' }));
          }
        } catch {
          setError(kind === 'audio' ? 'This browser could not prepare the audio. Please try a supported browser and record again.' : 'The video could not be prepared. Please record again.');
        } finally {
          stream.getTracks().forEach(track => track.stop());
          streamRef.current = null;
          setRecording(null);
        }
      };
      recorder.current = media;
      media.start(250);
      setRecording(kind);
    } catch {
      setError('Camera or microphone permission was not granted. Check your browser permission, then try again. You can stop here without submitting a recording.');
    }
  };

  const stop = () => { if (recorder.current?.state === 'recording') recorder.current.stop(); };

  const validate = async () => {
    if (!consent || !audioFile || !videoFile) return;
    setChecking(true); setError(''); setQuality(null);
    try {
      const result = await aiService.validateMultimodal(audioFile, videoFile);
      setQuality(result);
      onQualityReady?.(result);
      if (!result.analysis_token) throw new Error('The server did not return a valid recording approval. Please run the quality check again.');
      onReady(result.analysis_token);
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      setQuality(detail?.audio || detail?.video ? detail : null);
      onQualityReady?.(null);
      const reasons = [detail?.audio?.reasons, detail?.video?.reasons].flat().filter(Boolean).join(' ');
      setError(reasons || detail?.message || 'One or both recordings did not pass the 80% quality check. Please adjust the guidance and record again.');
      onReady(null);
    } finally { setChecking(false); }
  };

  const redo = (kind: 'audio' | 'video') => {
    if (kind === 'audio') setAudioFile(null); else setVideoFile(null);
    setQuality(null); setError(''); onReady(null); onQualityReady?.(null);
  };

  return <section className="rounded-3xl border border-sky-400/25 bg-[#0d1929] p-5 sm:p-7 space-y-5">
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">Multimodal research · required consent for voice and face processing</p>
      <h3 className="mt-2 text-xl font-semibold text-white">A short guided recording</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">Two short recordings help NUVYRA measure voice acoustics and visible facial movement over time. They are not used to diagnose a condition.</p>
    </div>
    <div className="rounded-2xl border border-slate-700 bg-slate-900/70 p-4 space-y-2">
      <p className="text-sm font-semibold text-white">Before you begin</p>
      <ul className="list-disc pl-5 text-xs leading-5 text-slate-300 space-y-1">
        <li>Choose a quiet room and turn off music or television.</li>
        <li>Use your normal speaking voice. Do not imitate, whisper, or force a particular expression.</li>
        <li>Keep the phone steady at eye level, with your full face visible and evenly lit.</li>
        <li>Remove filters; avoid strong backlighting, hats, or anything covering your face.</li>
      </ul>
    </div>
    <label className="flex items-start gap-3 rounded-xl border border-slate-700 bg-slate-900/70 p-3 cursor-pointer">
      <input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); onReady(null); onQualityReady?.(null); setQuality(null); }} className="mt-1 accent-sky-400"/>
      <span className="text-xs leading-5 text-slate-300">I agree to NUVYRA processing these voice and face recordings to calculate experimental signal measurements. The recordings are sent securely for temporary processing, are not intentionally retained by this workflow, and only approved numerical features and quality metadata are saved. I can withdraw consent and delete saved modality measurements from the relevant check-in.</span>
    </label>
    <div className="grid sm:grid-cols-2 gap-3">
      <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
        <div className="text-2xl">🎙️</div>
        <h4 className="font-semibold text-white">1. Voice · about 20 seconds</h4>
        <p className="text-xs leading-5 text-slate-400">Read naturally: “Today I am taking a moment to check in. I will describe how my day has been, what I have been doing, and anything I have noticed.” Then speak freely for a few seconds.</p>
        <p className="text-xs text-slate-300">{audioFile ? 'Recording prepared' : 'No voice recording yet'}</p>
        {recording === 'audio' ? <button type="button" onClick={stop} className="w-full rounded-xl bg-rose-500/20 border border-rose-400/40 py-2 text-sm text-rose-200">Stop voice recording</button>
          : <button type="button" disabled={!consent || !!recording || checking} onClick={() => start('audio')} className="w-full rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">{audioFile ? 'Record voice again' : 'Start voice recording'}</button>}
        {audioFile && <button type="button" onClick={() => redo('audio')} className="text-xs text-sky-300 underline">Discard and redo voice</button>}
      </div>
      <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
        <div className="text-2xl">📷</div>
        <h4 className="font-semibold text-white">2. Face video · about 12 seconds</h4>
        <p className="text-xs leading-5 text-slate-400">Look toward the camera naturally. Keep your head comfortably still for a few seconds, then slowly look a little left and right when prompted. Do not exaggerate movements.</p>
        <p className="text-xs text-slate-300">{videoFile ? 'Video prepared' : 'No video recording yet'}</p>
        {recording === 'video' ? <button type="button" onClick={stop} className="w-full rounded-xl bg-rose-500/20 border border-rose-400/40 py-2 text-sm text-rose-200">Stop video recording</button>
          : <button type="button" disabled={!consent || !!recording || checking} onClick={() => start('video')} className="w-full rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">{videoFile ? 'Record video again' : 'Start video recording'}</button>}
        {videoFile && <button type="button" onClick={() => redo('video')} className="text-xs text-sky-300 underline">Discard and redo video</button>}
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={!consent || !audioFile || !videoFile || checking || !!recording} onClick={validate} className="rounded-xl bg-gradient-to-r from-sky-400 to-teal-300 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40">{checking ? 'Checking recording quality…' : 'Check both recordings'}</button>
      {quality?.quality_passed && <span className="text-sm text-emerald-300">Both recordings passed · Audio {quality.audio.quality_score}% · Video {quality.video.quality_score}%</span>}
    </div>
    {quality && <div className="grid sm:grid-cols-2 gap-3">
      {(['audio', 'video'] as const).map(key => <div key={key} className="rounded-xl border border-slate-700 p-3">
        <p className="text-sm font-semibold text-white capitalize">{key} quality: {quality[key]?.quality_score ?? 0}%</p>
        <p className="mt-1 text-xs text-slate-400">Required: 80%. {quality[key]?.quality_passed ? 'Passed.' : 'Please improve the recording and retry.'}</p>
        <div className="mt-2 space-y-1">
          {Object.entries(quality[key]?.quality_checks || {}).map(([metric, rawScore]) => {
            const score = Number(rawScore);
            return <div key={metric} className="flex items-center justify-between gap-3 text-[10px] text-slate-400"><span className="capitalize">{metric.replace(/_/g, ' ')}</span><span className={score < 80 ? 'text-amber-200' : 'text-emerald-300'}>{score.toFixed(0)}%</span></div>;
          })}
        </div>
        {quality[key]?.reasons?.map((reason: string) => <p key={reason} className="mt-1 text-xs text-amber-200">• {reason}</p>)}
      </div>)}
    </div>}
    {error && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{error}</p>}
    <p className="text-[11px] leading-5 text-slate-500">Quality is a technical recording-usability estimate, not a measure of health or medical accuracy. If either score is below 80%, no measurements are accepted and this check-in cannot be submitted.</p>
  </section>;
};
