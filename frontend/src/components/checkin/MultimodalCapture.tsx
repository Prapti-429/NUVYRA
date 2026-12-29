import React, { useEffect, useRef, useState } from 'react';
import { aiService } from '../../services/aiService';

type Props = {
  onReady: (token: string | null) => void;
  onQualityReady?: (result: any | null) => void;
  onFileReady?: (kind: 'audio' | 'video', file: File | null, analysisFile?: File | null) => void;
};

type CaptureKind = 'audio' | 'video';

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

export const MultimodalCapture: React.FC<Props> = ({ onReady, onQualityReady, onFileReady }) => {
  const [consent, setConsent] = useState(false);
  const [audioPermission, setAudioPermission] = useState(false);
  const [videoPermission, setVideoPermission] = useState(false);
  const [requestingPermissions, setRequestingPermissions] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioOriginalFile, setAudioOriginalFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [recording, setRecording] = useState<CaptureKind | null>(null);
  const [checking, setChecking] = useState(false);
  const [quality, setQuality] = useState<any>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const meterLastUpdateRef = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const mounted = useRef(true);
  const consentRef = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current && recorder.current.state !== 'inactive') {
        recorder.current.onstop = null;
        recorder.current.stop();
      }
      stopTracks(streamRef.current);
      streamRef.current = null;
      stopTracks(previewStreamRef.current);
      previewStreamRef.current = null;
      audioContextRef.current?.close().catch(() => undefined);
      if (meterFrameRef.current !== null) cancelAnimationFrame(meterFrameRef.current);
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

  const start = async (kind: CaptureKind) => {
    if (!consent) {
      setError('Please accept the recording consent first.');
      return;
    }
    if (kind === 'audio' && !audioPermission) {
      setError('Enable microphone access first using the permission button above.');
      return;
    }
    if (kind === 'video' && !videoPermission) {
      setError('Enable camera access first using the permission button above.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(describeMediaError(new Error('Recording is unavailable'), kind));
      return;
    }

    setError('');
    setStatus('');
    clearApproval();
    if (kind === 'audio') { setAudioFile(null); setAudioOriginalFile(null); onFileReady?.('audio', null); }
    else { setVideoFile(null); onFileReady?.('video', null); }

    let stream: MediaStream | null = null;
    try {
      const livePreview = previewStreamRef.current;
      if (livePreview) {
        stream = new MediaStream(livePreview.getTracks().filter(track => kind === 'audio' ? track.kind === 'audio' : track.kind === 'video').map(track => track.clone()));
      } else {
        stream = await navigator.mediaDevices.getUserMedia(kind === 'audio'
          ? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false }, video: false }
          : { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } }, audio: false });
      }
      streamRef.current = stream;

      const mimeType = supportedMimeType(kind);
      const media = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunks.current = [];

      media.ondataavailable = event => {
        if (event.data && event.data.size > 0) chunks.current.push(event.data);
      };
      media.onerror = () => {
        stopTracks(stream);
        streamRef.current = null;
        recorder.current = null;
        if (mounted.current) {
          setRecording(null);
          setError('The browser encountered a recording error. Please check device access and record again.');
        }
      };
      media.onstop = async () => {
        try {
          if (!consentRef.current) return;
          const raw = new Blob(chunks.current, { type: media.mimeType || (kind === 'audio' ? 'audio/webm' : 'video/webm') });
          if (!raw.size) throw new Error('No recording data was captured. Please try again and keep the recording running for a few seconds.');

          if (kind === 'audio') {
            const wav = await toWav(raw);
            if (!consentRef.current) return;
            if (!wav.size) throw new Error('The microphone recording could not be prepared. Please record again.');
            if (mounted.current) {
              const original = new File([raw], 'nuvyra-voice' + (raw.type.includes('ogg') ? '.ogg' : raw.type.includes('mp4') ? '.m4a' : '.webm'), { type: raw.type || 'audio/webm' });
              setAudioFile(new File([wav], 'nuvyra-voice.wav', { type: 'audio/wav' }));
              setAudioOriginalFile(original);
              onFileReady?.('audio', original, new File([wav], 'nuvyra-voice.wav', { type: 'audio/wav' }));
            }
          } else {
            if (mounted.current) {
              const original = new File([raw], 'nuvyra-face.webm', { type: raw.type || 'video/webm' });
              setVideoFile(original);
              onFileReady?.('video', original);
            }
          }
          if (mounted.current) setStatus(kind === 'audio' ? 'Voice recording is ready for the quality check.' : 'Face video is ready for the quality check.');
        } catch (recordingError) {
          if (mounted.current) setError(recordingError instanceof Error ? recordingError.message : 'The recording could not be prepared. Please record again.');
        } finally {
          stopTracks(stream);
          if (streamRef.current === stream) streamRef.current = null;
          recorder.current = null;
          if (mounted.current) setRecording(null);
        }
      };

      recorder.current = media;
      media.start(250);
      setRecording(kind);
      setStatus(kind === 'audio' ? 'Recording voice… Select Stop when you have finished speaking.' : 'Recording face video… Select Stop when you have finished.');
    } catch (recordingError) {
      stopTracks(stream);
      streamRef.current = null;
      recorder.current = null;
      setRecording(null);
      setError(describeMediaError(recordingError, kind));
    }
  };

  const stop = () => {
    if (recorder.current?.state === 'recording') {
      recorder.current.stop();
      setStatus('Preparing your recording…');
    }
  };

  const validate = async () => {
    if (!consent || !audioFile || !audioOriginalFile || !videoFile || recording || checking) return;
    setChecking(true);
    setError('');
    setStatus('Checking audio and video separately against the 80% capture-quality threshold…');
    clearApproval();
    try {
      const result = await aiService.validateMultimodal(audioFile, videoFile, audioOriginalFile);
      const audioScore = Number(result?.audio?.quality_score);
      const videoScore = Number(result?.video?.quality_score);
      if (!result?.quality_passed || !result?.analysis_token || !Number.isFinite(audioScore) || !Number.isFinite(videoScore) || audioScore < 80 || videoScore < 80) {
        setQuality(result);
        throw new Error('Both recordings must independently reach at least 80%. Please review the scores and record the failed modality again.');
      }
      setQuality(result);
      onQualityReady?.(result);
      onReady(result.analysis_token);
      stopTracks(previewStreamRef.current);
      previewStreamRef.current = null;
      setPreviewStream(null);
      setStatus('Both recordings passed. Review the measurements below, then save your check-in.');
    } catch (validationError: any) {
      const detail = validationError?.response?.data?.detail;
      const failedResult = detail && (detail.audio || detail.video) ? detail : null;
      if (failedResult) {
        setQuality(failedResult);
        onQualityReady?.(null);
      }
      const reasons = [failedResult?.audio?.reasons, failedResult?.video?.reasons]
        .flat()
        .filter(Boolean)
        .join(' ');
      setError(reasons || validationError?.message || 'NUVYRA could not complete the recording quality check. Please try again.');
      onReady(null);
      if (!failedResult) onQualityReady?.(null);
    } finally {
      setChecking(false);
    }
  };

  const redo = (kind: CaptureKind) => {
    if (kind === 'audio') { setAudioFile(null); setAudioOriginalFile(null); onFileReady?.('audio', null); }
    else { setVideoFile(null); onFileReady?.('video', null); }
    clearApproval();
    setError('');
    setStatus('');
  };

  const withdrawConsent = () => {
    consentRef.current = false;
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    stopTracks(streamRef.current);
    streamRef.current = null;
    stopTracks(previewStreamRef.current);
    previewStreamRef.current = null;
    setPreviewStream(null);
    setAudioLevel(0);
    recorder.current = null;
    chunks.current = [];
    setConsent(false);
    setAudioPermission(false);
    setVideoPermission(false);
    setAudioFile(null);
    setAudioOriginalFile(null);
    setVideoFile(null);
    onFileReady?.('audio', null);
    onFileReady?.('video', null);
    setRecording(null);
    setError('');
    setStatus('Consent withdrawn. No recording can be submitted.');
    clearApproval();
  };

  const permissionGranted = audioPermission && videoPermission;
  const canRecordAudio = consent && audioPermission && !recording && !checking && !requestingPermissions;
  const canRecordVideo = consent && videoPermission && !recording && !checking && !requestingPermissions;

  return (
    <section className="rounded-3xl border border-sky-400/25 bg-[#0d1929] p-5 sm:p-7 space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">Multimodal research · required consent for voice and face processing</p>
        <h3 className="mt-2 text-xl font-semibold text-white">A short guided recording</h3>
        <p className="mt-2 text-sm leading-6 text-slate-300">Two short recordings let NUVYRA calculate experimental voice-acoustic and visible-movement descriptors. These are not diagnoses and are kept separate from what you report about yourself.</p>
      </div>

      <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-4" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">Privacy status · Guided check-in</span><span className="text-[10px] text-emerald-100">Consent required</span></div>
        <p className="mt-2 text-sm font-semibold text-white">Temporary media processing · numerical descriptors may be saved</p>
        <ul className="mt-2 space-y-1 text-xs leading-5 text-slate-300">
          <li>• Voice and video are sent to NUVYRA's authenticated service only after you consent.</li>
          <li>• Raw recordings are not intentionally retained by this guided check-in workflow.</li>
          <li>• Approved numerical descriptors and capture-quality metadata can be saved with this check-in.</li>
          <li>• Video processing may use a short-lived temporary file; cleanup is attempted after processing. An abrupt server interruption can prevent cleanup.</li>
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
            I agree to NUVYRA processing these voice and face recordings to calculate experimental signal measurements. The recordings are sent to the authenticated service for temporary processing. Raw recordings are not intentionally retained by this guided check-in, although a temporary video-processing file may remain if the server stops unexpectedly. Approved numerical descriptors and quality metadata may be saved with this check-in. I can withdraw consent before submission and delete saved modality measurements from the relevant check-in.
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
          <p className="mt-2 text-[10px] text-slate-400">{audioLevel < 3 ? 'Speak at your normal volume to check microphone activity.' : audioLevel > 75 ? 'Strong input detected; avoid speaking too close to the microphone.' : 'Microphone activity detected · relative level only, not a calibrated sound measurement.'}</p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-slate-900/70 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-200">Camera framing preview</p>
          <div className="relative mx-auto max-w-xs overflow-hidden rounded-xl bg-slate-950 aspect-video">
            <video ref={videoPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-[12%_25%] rounded-[45%] border-2 border-dashed border-emerald-300/90" />
            <span className="absolute bottom-2 left-2 rounded bg-slate-950/75 px-2 py-1 text-[9px] text-white">Keep your face inside the guide</span>
          </div>
          <p className="mt-2 text-[10px] text-slate-400">This is a positioning guide, not automated face detection. No live face classification is performed in the browser.</p>
        </div>
      </div>}

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
          <div className="text-2xl">🎙️</div>
          <h4 className="font-semibold text-white">1. Voice · about 20 seconds</h4>
          <p className="text-xs leading-5 text-slate-400">Read naturally: “Today I am taking a moment to check in. I will describe how my day has been, what I have been doing, and anything I have noticed.” Then speak freely for a few seconds.</p>
          <p className="text-xs text-slate-300">{audioFile ? 'Recording prepared' : 'No voice recording yet'}</p>
          {recording === 'audio'
            ? <button type="button" onClick={stop} className="w-full rounded-xl bg-rose-500/20 border border-rose-400/40 py-2 text-sm text-rose-200">Stop voice recording</button>
            : <button type="button" disabled={!canRecordAudio} onClick={() => start('audio')} className="w-full rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">{audioFile ? 'Record voice again' : 'Start voice recording'}</button>}
          {audioFile && <button type="button" onClick={() => redo('audio')} className="text-xs text-sky-300 underline">Discard and redo voice</button>}
        </div>

        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
          <div className="text-2xl">📷</div>
          <h4 className="font-semibold text-white">2. Face video · about 12 seconds</h4>
          <p className="text-xs leading-5 text-slate-400">Look toward the camera naturally. Keep your head comfortably still for a few seconds, then slowly look a little left and right. Do not exaggerate movements.</p>
          <p className="text-xs text-slate-300">{videoFile ? 'Video prepared' : 'No video recording yet'}</p>
          {recording === 'video'
            ? <button type="button" onClick={stop} className="w-full rounded-xl bg-rose-500/20 border border-rose-400/40 py-2 text-sm text-rose-200">Stop video recording</button>
            : <button type="button" disabled={!canRecordVideo} onClick={() => start('video')} className="w-full rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">{videoFile ? 'Record video again' : 'Start video recording'}</button>}
          {videoFile && <button type="button" onClick={() => redo('video')} className="text-xs text-sky-300 underline">Discard and redo video</button>}
        </div>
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
        {quality?.quality_passed && <span className="text-sm text-emerald-300">Both recordings passed · Audio {quality.audio.quality_score}% · Video {quality.video.quality_score}%</span>}
      </div>

      {status && <p className="text-xs text-sky-200" aria-live="polite">{status}</p>}

      {quality && (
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
      )}

      {error && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{error}</p>}
      <p className="text-[11px] leading-5 text-slate-500">Quality is a technical recording-usability estimate, not a measure of health or medical accuracy. If either score is below 80%, no measurements are accepted and this check-in cannot be submitted.</p>
    </section>
  );
};
