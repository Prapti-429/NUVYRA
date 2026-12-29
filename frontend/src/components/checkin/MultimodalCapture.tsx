import React, { useEffect, useRef, useState } from 'react';
import { aiService } from '../../services/aiService';

type Props = {
  language?: string;
  onReady: (token: string | null) => void;
  onQualityReady?: (result: any | null) => void;
};

type CaptureKind = 'audio' | 'video' | 'both';

const PROMPTS: Record<string, string> = {
  English: "I am taking a quiet moment to check in on my energy, sleep, and overall comfort so I can track my personal health patterns clearly.",
  Hindi: "मैं अपनी ऊर्जा, नींद और समग्र सहजता के बारे में जानने के लिए एक शांत पल ले रहा/रही हूँ, ताकि मैं अपने स्वास्थ्य के व्यक्तिगत पैटर्न को स्पष्ट रूप से समझ सकूँ।",
  Marathi: "माझी ऊर्जा, झोप आणि एकूण आराम समजून घेण्यासाठी मी हा शांत क्षण घेत आहे, जेणेकरून माझ्या आरोग्यातील वैयक्तिक बदल स्पष्टपणे नोंदवता येतील.",
  Bengali: "আমি আমার শক্তি, ঘুম এবং সামগ্রিক স্বাচ্ছন্দ্য সম্পর্কে খোঁজ নিতে একটু শান্ত সময় নিচ্ছি, যাতে আমার ব্যক্তিগত স্বাস্থ্যধারা স্পষ্টভাবে অনুসরণ করতে পারি।",
  Tamil: "எனது ஆற்றல், தூக்கம் மற்றும் ஒட்டுமொத்த நலத்தைப் பற்றி கவனிக்க இந்த அமைதியான தருணத்தை எடுத்துக்கொள்கிறேன்; இதனால் எனது தனிப்பட்ட உடல்நலப் போக்குகளைத் தெளிவாகக் கண்காணிக்க முடியும்.",
  Telugu: "నా శక్తి, నిద్ర మరియు మొత్తం సౌకర్యాన్ని గమనించడానికి నేను ఈ ప్రశాంతమైన క్షణాన్ని తీసుకుంటున్నాను, తద్వారా నా వ్యక్తిగత ఆరోగ్య ధోరణులను స్పష్టంగా అనుసరించగలను."
};
const DAY_INTROS: Record<string, string> = {
  English: "Today is {day}.",
  Hindi: "आज {day} है।",
  Marathi: "आज {day} आहे.",
  Bengali: "আজ {day}।",
  Tamil: "இன்று {day}.",
  Telugu: "ఈ రోజు {day}."
};
const LOCALES: Record<string, string> = { English: 'en-IN', Hindi: 'hi-IN', Marathi: 'mr-IN', Bengali: 'bn-IN', Tamil: 'ta-IN', Telugu: 'te-IN' };

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}

function describeMediaError(error: unknown, kind?: CaptureKind): string {
  const name = error instanceof DOMException ? error.name : '';
  const device = kind === 'audio' ? 'microphone' : kind === 'video' ? 'camera' : 'camera or microphone';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return `Access to your ${device} was blocked. Allow it for this site in your browser or device settings, then retry. If you are using an installed Android app, check its camera and microphone permissions in Android Settings.`;
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return kind === 'audio'
      ? 'No microphone was found. Connect or enable a microphone and try again.'
      : kind === 'video'
        ? 'No front-facing camera was found. Check your device camera and try again.'
        : 'A camera or microphone could not be found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return `Your ${device} may already be in use by another app. Close other apps using it and try again.`;
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'The requested recording settings are not supported by this device. Try again; NUVYRA will use a simpler capture setting.';
  }
  if (name === 'AbortError') {
    return 'The device stopped the recording request. Please try again.';
  }
  if (!window.isSecureContext) {
    return 'Camera and microphone access requires a secure connection (HTTPS). Open NUVYRA using its HTTPS address.';
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'This browser does not provide camera and microphone access. Open NUVYRA in an up-to-date version of Chrome, Edge, Safari, or Firefox.';
  }
  return error instanceof Error && error.message
    ? error.message
    : 'NUVYRA could not access the recording device. Check your device and browser permissions, then retry.';
}

async function toWav(blob: Blob): Promise<Blob> {
  const AudioContextConstructor =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioContextConstructor) {
    throw new Error('This browser cannot convert the recording to the audio format required for analysis. Please use an up-to-date Chrome, Edge, Safari, or Firefox browser.');
  }

  const context = new AudioContextConstructor();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    if (!decoded.length || !decoded.numberOfChannels) {
      throw new Error('The microphone recording was empty. Please record again.');
    }

    const channels = decoded.numberOfChannels;
    const length = decoded.length;
    const interleaved = new Float32Array(length * channels);
    for (let channel = 0; channel < channels; channel++) {
      const data = decoded.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        interleaved[i * channels + channel] = data[i] || 0;
      }
    }

    const buffer = new ArrayBuffer(44 + interleaved.length * 2);
    const view = new DataView(buffer);
    const write = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
    };
    write(0, 'RIFF');
    view.setUint32(4, 36 + interleaved.length * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, decoded.sampleRate, true);
    view.setUint32(28, decoded.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    write(36, 'data');
    view.setUint32(40, interleaved.length * 2, true);

    let offset = 44;
    for (const sample of interleaved) {
      const value = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, value < 0 ? value * 32768 : value * 32767, true);
      offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  } finally {
    await context.close().catch(() => undefined);
  }
}

function supportedMimeType(kind: CaptureKind): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }

  const candidates = kind === 'audio'
    ? ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

  return candidates.find(candidate => MediaRecorder.isTypeSupported(candidate));
}

export const MultimodalCapture: React.FC<Props> = ({ onReady, onQualityReady, language = 'English' }) => {
  const [consent, setConsent] = useState(false);
  const [audioPermission, setAudioPermission] = useState(false);
  const [videoPermission, setVideoPermission] = useState(false);
  const [requestingPermissions, setRequestingPermissions] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [recording, setRecording] = useState<CaptureKind | null>(null);
  const [checking, setChecking] = useState(false);
  const [quality, setQuality] = useState<any>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [frameBrightness, setFrameBrightness] = useState<number | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const brightnessFrameRef = useRef<number | null>(null);
  const meterLastUpdateRef = useRef(0);
  const recorders = useRef<MediaRecorder[]>([]);
  const chunks = useRef<{ audio: Blob[]; video: Blob[] }>({ audio: [], video: [] });
  const recordingTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mounted = useRef(true);
  const consentRef = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recordingTimerRef.current !== null) window.clearTimeout(recordingTimerRef.current);
      recorders.current.forEach(media => { if (media.state !== 'inactive') { media.onstop = null; media.stop(); } });
      recorders.current = [];
      stopTracks(streamRef.current);
      streamRef.current = null;
      stopTracks(previewStreamRef.current);
      previewStreamRef.current = null;
      audioContextRef.current?.close().catch(() => undefined);
      if (meterFrameRef.current !== null) cancelAnimationFrame(meterFrameRef.current);
      if (brightnessFrameRef.current !== null) cancelAnimationFrame(brightnessFrameRef.current);
    };
  }, []);

  useEffect(() => {
    const video = videoPreviewRef.current;
    if (video) {
      video.srcObject = previewStream;
      if (previewStream) void video.play().catch(() => undefined);
    }
    if (!previewStream) { setAudioLevel(0); return; }
    const AudioContextConstructor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return;
    const context = new AudioContextConstructor();
    audioContextRef.current = context;
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    const source = context.createMediaStreamSource(previewStream);
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const measure = (timestamp: number) => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) { const centered = (sample - 128) / 128; sum += centered * centered; }
      const rms = Math.sqrt(sum / samples.length);
      if (timestamp - meterLastUpdateRef.current >= 120) {
        setAudioLevel(Math.min(100, Math.round(rms * 320)));
        meterLastUpdateRef.current = timestamp;
      }
      meterFrameRef.current = requestAnimationFrame(measure);
    };
    measure(0);
    return () => {
      if (meterFrameRef.current !== null) cancelAnimationFrame(meterFrameRef.current);
      source.disconnect();
      analyser.disconnect();
      context.close().catch(() => undefined);
      if (audioContextRef.current === context) audioContextRef.current = null;
    };
  }, [previewStream]);

  useEffect(() => {
    const video = videoPreviewRef.current;
    if (!previewStream || !video) { setFrameBrightness(null); return; }
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 45;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let lastSample = 0;
    let active = true;
    const sample = (timestamp: number) => {
      if (!active) return;
      if (context && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && timestamp - lastSample >= 500) {
        try {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let total = 0;
          for (let i = 0; i < pixels.length; i += 4) total += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
          setFrameBrightness(Math.round(total / (pixels.length / 4)));
          lastSample = timestamp;
        } catch { setFrameBrightness(null); }
      }
      brightnessFrameRef.current = requestAnimationFrame(sample);
    };
    brightnessFrameRef.current = requestAnimationFrame(sample);
    return () => {
      active = false;
      if (brightnessFrameRef.current !== null) cancelAnimationFrame(brightnessFrameRef.current);
      brightnessFrameRef.current = null;
    };
  }, [previewStream]);

  const clearApproval = () => {
    setQuality(null);
    onReady(null);
    onQualityReady?.(null);
  };

  const requestDevicePermissions = async () => {
    if (!consent) {
      setError('Please read and accept the recording consent before enabling your camera and microphone.');
      return;
    }
    if (!window.isSecureContext) {
      setError(describeMediaError(new Error('Insecure context')));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(describeMediaError(new Error('Media devices unavailable')));
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('This browser does not support recording. Update your browser or open NUVYRA in Chrome, Edge, Safari, or Firefox.');
      return;
    }

    setRequestingPermissions(true);
    setError('');
    setStatus('Requesting camera and microphone access…');
    try {
      const livePreview = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (!mounted.current || !consentRef.current) { stopTracks(livePreview); return; }
      previewStreamRef.current = livePreview;
      setPreviewStream(livePreview);
      setAudioPermission(true);
      setVideoPermission(true);
      setStatus('Camera and microphone are ready. Check the live framing guide and microphone activity before recording.');
    } catch (permissionError) {
      setError(describeMediaError(permissionError));
      setStatus('');
    } finally {
      if (mounted.current) setRequestingPermissions(false);
    }
  };

  const start = async () => {
    if (!consent || !audioPermission || !videoPermission || !previewStreamRef.current) {
      setError('Please accept consent and enable both camera and microphone before recording.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('This browser does not support synchronized audio/video recording. Please update your browser.');
      return;
    }
    setError(''); setStatus(''); clearApproval(); setAudioFile(null); setVideoFile(null);
    chunks.current = { audio: [], video: [] };
    const livePreview = previewStreamRef.current;
    const audioTrack = livePreview.getAudioTracks()[0]?.clone();
    const videoTrack = livePreview.getVideoTracks()[0]?.clone();
    if (!audioTrack || !videoTrack) {
      audioTrack?.stop(); videoTrack?.stop();
      setError('Both a working microphone and front camera are required. Please enable both and retry.');
      return;
    }
    const combined = new MediaStream([audioTrack, videoTrack]);
    streamRef.current = combined;
    try {
      const audioMime = supportedMimeType('audio');
      const videoMime = supportedMimeType('video');
      const audioRecorder = audioMime ? new MediaRecorder(new MediaStream([audioTrack]), { mimeType: audioMime }) : new MediaRecorder(new MediaStream([audioTrack]));
      const videoRecorder = videoMime ? new MediaRecorder(new MediaStream([videoTrack]), { mimeType: videoMime }) : new MediaRecorder(new MediaStream([videoTrack]));
      let completed = 0;
      const finishOne = async (kind: 'audio' | 'video', recorderInstance: MediaRecorder) => {
        try {
          if (!consentRef.current) return;
          const raw = new Blob(chunks.current[kind], { type: recorderInstance.mimeType || (kind === 'audio' ? 'audio/webm' : 'video/webm') });
          if (!raw.size) throw new Error(kind === 'audio' ? 'No microphone audio was captured.' : 'No camera video was captured.');
          if (kind === 'audio') {
            const wav = await toWav(raw);
            if (!wav.size) throw new Error('The voice recording could not be prepared. Please repeat the check-in.');
            if (mounted.current && consentRef.current) setAudioFile(new File([wav], 'nuvyra-voice.wav', { type: 'audio/wav' }));
          } else if (mounted.current && consentRef.current) {
            setVideoFile(new File([raw], 'nuvyra-face.webm', { type: raw.type || 'video/webm' }));
          }
        } catch (captureError) {
          if (mounted.current) setError(captureError instanceof Error ? captureError.message : 'The recording could not be prepared. Please repeat the check-in.');
        } finally {
          completed += 1;
          if (completed === 2) {
            stopTracks(combined);
            if (streamRef.current === combined) streamRef.current = null;
            recorders.current = [];
            if (mounted.current) { setRecording(null); setStatus('The synchronized 12-second recording is ready for quality and report-confidence checks.'); }
          }
        }
      };
      audioRecorder.ondataavailable = event => { if (event.data?.size) chunks.current.audio.push(event.data); };
      videoRecorder.ondataavailable = event => { if (event.data?.size) chunks.current.video.push(event.data); };
      audioRecorder.onerror = videoRecorder.onerror = () => {
        recorders.current.forEach(item => { if (item.state !== 'inactive') item.stop(); });
        stopTracks(combined);
        if (mounted.current) { setRecording(null); setError('The browser encountered a recording error. Please repeat the synchronized capture.'); }
      };
      audioRecorder.onstop = () => { void finishOne('audio', audioRecorder); };
      videoRecorder.onstop = () => { void finishOne('video', videoRecorder); };
      recorders.current = [audioRecorder, videoRecorder];
      setRecording('both');
      setStatus('Recording voice and front-camera video together… Read the prompt naturally for 12 seconds.');
      audioRecorder.start(200);
      videoRecorder.start(200);
      recordingTimerRef.current = window.setTimeout(() => {
        recorders.current.forEach(item => { if (item.state === 'recording') item.stop(); });
        recordingTimerRef.current = null;
        if (mounted.current) setStatus('12 seconds complete. Preparing both synchronized recordings…');
      }, 12000);
    } catch (captureError) {
      stopTracks(combined); streamRef.current = null; recorders.current = []; setRecording(null);
      setError(describeMediaError(captureError));
    }
  };

  const validate = async () => {
    if (!consent || !audioFile || !videoFile || recording || checking) return;
    setChecking(true);
    setError('');
    setStatus('Checking audio and video separately against the 80% capture-quality threshold…');
    clearApproval();
    try {
      const result = await aiService.validateMultimodal(audioFile, videoFile);
      const audioScore = Number(result?.audio?.quality_score);
      const videoScore = Number(result?.video?.quality_score);
      const reportConfidence = Number(result?.report_confidence?.score);
      if (!result?.accepted || !result?.quality_passed || !result?.analysis_token || !Number.isFinite(audioScore) || !Number.isFinite(videoScore) || audioScore < 80 || videoScore < 80 || !Number.isFinite(reportConfidence) || reportConfidence < 50) {
        setQuality(result);
        throw new Error('Both recordings must independently reach at least 80%. Please review the scores and record the failed modality again.');
      }
      setQuality(result);
      onQualityReady?.(result);
      onReady(result.analysis_token);
      setAudioFile(null); setVideoFile(null); chunks.current = { audio: [], video: [] };
      stopTracks(previewStreamRef.current);
      previewStreamRef.current = null;
      setPreviewStream(null);
      setStatus('Both recordings passed. Review the measurements below, then save your check-in.');
    } catch (validationError: any) {
      const detail = validationError?.response?.data?.detail;
      const failedResult = detail && (detail.audio || detail.video) ? detail : null;
      setAudioFile(null); setVideoFile(null); chunks.current = { audio: [], video: [] };
      if (failedResult) {
        setQuality(failedResult);
        onQualityReady?.(null);
      }
      const reasons = [failedResult?.audio?.reasons, failedResult?.video?.reasons].flat().filter(Boolean).join(' ');
      setError(failedResult?.message || (failedResult?.report_confidence?.score < 50 ? 'Signal report confidence is below 50%. This attempt was rejected and will not count. Please repeat the guided reading and recording.' : reasons) || validationError?.message || 'NUVYRA could not complete the recording quality check. Please try again.');
      onReady(null);
      if (!failedResult) onQualityReady?.(null);
    } finally {
      setChecking(false);
    }
  };

  const withdrawConsent = () => {
    consentRef.current = false;
    if (recordingTimerRef.current !== null) window.clearTimeout(recordingTimerRef.current);
    recorders.current.forEach(media => { if (media.state !== 'inactive') media.stop(); });
    recorders.current = [];
    stopTracks(streamRef.current);
    streamRef.current = null;
    stopTracks(previewStreamRef.current);
    previewStreamRef.current = null;
    setPreviewStream(null);
    setAudioLevel(0);
    recorders.current = [];
    chunks.current = { audio: [], video: [] };
    setConsent(false);
    setAudioPermission(false);
    setVideoPermission(false);
    setAudioFile(null);
    setVideoFile(null);
    setRecording(null);
    setError('');
    setStatus('Consent withdrawn. No recording can be submitted.');
    clearApproval();
  };

  const permissionGranted = audioPermission && videoPermission;
  const canRecord = consent && audioPermission && videoPermission && !recording && !checking && !requestingPermissions;

  return (
    <section className="rounded-3xl border border-sky-400/25 bg-[#0d1929] p-5 sm:p-7 space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">Multimodal research · required consent for voice and face processing</p>
        <h3 className="mt-2 text-xl font-semibold text-white">A short guided recording</h3>
        <p className="mt-2 text-sm leading-6 text-slate-300">One synchronized voice-and-camera recording lets NUVYRA calculate experimental acoustic and facial-landmark-derived descriptors. These are not diagnoses and are kept separate from what you report about yourself.</p>
      </div>

      <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-4" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">Privacy status · Guided check-in</span><span className="text-[10px] text-emerald-100">Consent required</span></div>
        <p className="mt-2 text-sm font-semibold text-white">Temporary media processing · numerical descriptors may be saved</p>
        <ul className="mt-2 space-y-1 text-xs leading-5 text-slate-300">
          <li>• Voice and video are sent to NUVYRA's authenticated service only after you consent.</li>
          <li>• Raw audio and video are not stored in the database or object storage.</li>
          <li>• Audio is processed in memory; the video decoder uses a short-lived temporary staging file with cleanup after processing.</li>
          <li>• An abrupt server interruption can interrupt temporary-file cleanup. Only approved numerical descriptors and quality metadata may be saved.</li>
        </ul>
        <p className="mt-2 text-[10px] leading-4 text-slate-400">This disclosure applies only to the guided check-in. Files uploaded separately through the general Files area have different storage and retention behaviour.</p>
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

      <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3 space-y-3">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={event => {
              if (event.target.checked) {
                consentRef.current = true;
                setConsent(true);
                setError('');
                setStatus('Consent recorded for this check-in. Next, enable camera and microphone access.');
              } else {
                withdrawConsent();
              }
            }}
            className="mt-1 accent-sky-400"
          />
          <span className="text-xs leading-5 text-slate-300">
            I agree to NUVYRA processing these voice and face recordings to calculate experimental signal measurements. The recordings are sent to the authenticated service for temporary processing. Raw audio and video are not stored in the database or object storage. Audio is processed in memory; video decoding uses a short-lived temporary staging file that is deleted in a cleanup step. An abrupt server interruption can interrupt that cleanup. Approved numerical descriptors and quality metadata may be saved with this check-in. I can withdraw consent before submission and delete saved modality measurements from the relevant check-in.
          </span>
        </label>
        <button
          type="button"
          disabled={!consent || requestingPermissions || permissionGranted}
          onClick={requestDevicePermissions}
          className="w-full rounded-xl bg-sky-400 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"
        >
          {requestingPermissions ? 'Requesting device permissions…' : permissionGranted ? 'Camera and microphone enabled' : 'Allow camera and microphone'}
        </button>
        <p className="text-xs text-slate-400" aria-live="polite">
          Microphone: {audioPermission ? 'permission granted' : 'permission not yet granted'} · Camera: {videoPermission ? 'permission granted' : 'permission not yet granted'}
        </p>
      </div>

      {consent && previewStream && <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-700 bg-slate-900/70 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-200">Live microphone check</p>
          <div className="h-3 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-[width] duration-100" style={{ width: audioLevel + '%' }} /></div>
          <p className="mt-2 text-[10px] text-slate-400">{audioLevel < 3 ? 'Low input at the moment. If you are silent, this suggests a quieter room; speak normally to test the microphone.' : audioLevel > 75 ? 'Strong input detected; avoid speaking too close to the microphone.' : audioLevel > 12 ? 'Background sound or handling noise may be present. Try a quieter room if you are not speaking.' : 'Low relative input detected. The server will assess speech-to-background ratio after capture.'}</p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-slate-900/70 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-200">Camera framing preview</p>
          <div className="relative mx-auto max-w-xs overflow-hidden rounded-xl bg-slate-950 aspect-video">
            <video ref={videoPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-[12%_25%] rounded-[45%] border-2 border-dashed border-emerald-300/90" />
            <span className="absolute bottom-2 left-2 rounded bg-slate-950/75 px-2 py-1 text-[9px] text-white">Keep your face inside the guide</span>
          </div>
          <p className="mt-2 text-[10px] text-slate-400">{frameBrightness === null ? "Checking frame lighting…" : frameBrightness < 65 ? "Frame looks dim. Add soft front lighting before recording." : frameBrightness > 210 ? "Frame looks overexposed. Reduce direct light or backlighting." : "Frame brightness looks usable. Keep your face centered inside the guide."} This is a whole-frame brightness estimate; the server checks face-region lighting and actual landmarks after capture.</p>
        </div>
      </div>}

      <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3"><h4 className="font-semibold text-white">Synchronized capture · 12 seconds</h4><span className="text-xs text-teal-200">{recording ? 'Recording both' : 'Voice + camera required'}</span></div>
        <p className="text-xs leading-5 text-slate-400">Read this prompt naturally while looking toward the camera. The microphone and front camera start together and stop automatically after 12 seconds.</p>
        <blockquote className="rounded-xl border border-slate-700 bg-slate-950/70 p-4 text-sm leading-6 text-slate-100">“{(DAY_INTROS[language] || DAY_INTROS.English).replace('{day}', new Intl.DateTimeFormat(LOCALES[language] || 'en-IN', { weekday: 'long' }).format(new Date()))} {PROMPTS[language] || PROMPTS.English}”</blockquote>
        <p className="text-xs text-slate-300">{audioFile && videoFile ? 'Both recordings prepared' : 'Both recordings are required; they are captured in one synchronized session.'}</p>
        {recording === 'both'
          ? <div className="rounded-xl border border-sky-400/25 bg-sky-400/5 p-3 text-center text-sm text-sky-100" role="status" aria-live="polite">Recording in progress · this capture will stop automatically at 12 seconds.</div>
          : <button type="button" disabled={!canRecord} onClick={start} className="w-full rounded-xl bg-sky-400 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40">{requestingPermissions ? 'Preparing devices…' : 'Start 12-second synchronized capture'}</button>}
        <p className="text-[10px] leading-4 text-slate-500">The microphone meter is a provisional relative-level check, not calibrated noise measurement. The live brightness guide samples the camera frame; server-side speech-to-background and face-region checks determine final recording quality.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!consent || !audioFile || !videoFile || checking || !!recording || requestingPermissions}
          onClick={validate}
          className="rounded-xl bg-gradient-to-r from-sky-400 to-teal-300 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"
        >
          {checking ? 'Checking recording quality…' : 'Check both recordings'}
        </button>
        {quality?.accepted && <span className="text-sm text-emerald-300">Accepted · Audio {quality.audio.quality_score}% · Video {quality.video.quality_score}% · Signal report confidence {quality.report_confidence?.score}%</span>}
      </div>

      {status && <p className="text-xs text-sky-200" aria-live="polite">{status}</p>}

      {quality && (
        <div className="space-y-3">
          <div className={'rounded-xl border p-3 ' + (quality.report_confidence?.score >= 50 ? 'border-emerald-400/30 bg-emerald-400/5' : 'border-amber-400/30 bg-amber-400/5')}><p className="text-sm font-semibold text-white">Signal report confidence: {quality.report_confidence?.score ?? '—'}%</p><p className="mt-1 text-xs text-slate-400">Minimum acceptance: 50%. This is an uncalibrated signal-usability estimate based on feature coverage and temporal support—not medical accuracy or diagnostic certainty. {quality.report_confidence?.score < 50 ? 'This attempt is rejected and will not count. Please repeat the guided reading and recording.' : 'The signal report meets the minimum usability gate.'}</p></div>
        <div className="grid sm:grid-cols-2 gap-3">
          {(['audio', 'video'] as const).map(key => (
            <div key={key} className="rounded-xl border border-slate-700 p-3">
              <p className="text-sm font-semibold text-white capitalize">{key} quality: {quality[key]?.quality_score ?? '—'}%</p>
              <p className="mt-1 text-xs text-slate-400">Required: 80%. {quality[key]?.quality_passed ? 'Passed.' : 'Please improve the recording and retry.'}</p>
              <div className="mt-2 space-y-1">
                {Object.entries(quality[key]?.quality_checks || {}).map(([metric, rawScore]) => {
                  const score = Number(rawScore);
                  return <div key={metric} className="flex items-center justify-between gap-3 text-[10px] text-slate-400"><span className="capitalize">{metric.replace(/_/g, ' ')}</span><span className={score < 80 ? 'text-amber-200' : 'text-emerald-300'}>{score.toFixed(0)}%</span></div>;
                })}
              </div>
              {quality[key]?.reasons?.map((reason: string) => <p key={reason} className="mt-1 text-xs text-amber-200">• {reason}</p>)}
            </div>
          ))}
        </div>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{error}</p>}
      <p className="text-[11px] leading-5 text-slate-500">Both modalities must independently reach 80% technical usability. The separate signal report confidence gate is 50%. Failing either gate rejects the attempt; no report is saved and the check-in does not count.</p>
    </section>
  );
};
