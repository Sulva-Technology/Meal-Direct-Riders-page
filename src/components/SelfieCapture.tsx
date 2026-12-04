import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { ApiError } from '../lib/api';
import { uploadSelfie } from '../lib/endpoints';
import {
  cameraErrorMessage,
  cameraSupported,
  captureSelfieFrame,
  openFrontCamera,
  stopStream,
} from '../lib/selfie';
import type { ProfileRecord } from '../types/api';

interface SelfieCaptureProps {
  /** Called once the selfie is stored. */
  onDone: (profile: ProfileRecord) => void;
  onCancel?: () => void;
  confirmLabel?: string;
}

type Phase = 'starting' | 'live' | 'review' | 'uploading' | 'error';

/**
 * Live front-camera selfie. No <input type="file"> exists here on purpose: the photo can
 * only come from the camera, never from the gallery.
 */
export function SelfieCapture({ onDone, onCancel, confirmLabel = 'Use this selfie' }: SelfieCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>('starting');
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);

  const start = useCallback(async () => {
    setError(null);
    setPhase('starting');
    if (!cameraSupported()) {
      setError('This browser cannot open the camera. Open the rider app in Chrome or Safari on your phone.');
      setPhase('error');
      return;
    }
    try {
      stopStream(streamRef.current);
      const stream = await openFrontCamera();
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      setPhase('live');
    } catch (e) {
      setError(cameraErrorMessage(e));
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    void start();
    return () => stopStream(streamRef.current);
  }, [start]);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  const snap = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const blob = await captureSelfieFrame(video);
      stopStream(streamRef.current);
      streamRef.current = null;
      setShot({ blob, url: URL.createObjectURL(blob) });
      setPhase('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not take the photo.');
      setPhase('error');
    }
  };

  const retake = () => {
    setShot(null);
    void start();
  };

  const confirm = async () => {
    if (!shot) return;
    setPhase('uploading');
    setError(null);
    try {
      const profile = await uploadSelfie(shot.blob);
      onDone(profile);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Your selfie could not be uploaded. Try again.');
      setPhase('review');
    }
  };

  const showVideo = phase === 'starting' || phase === 'live';

  return (
    <div className="space-y-4">
      <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-3xl bg-slate-900 shadow-lg">
        {/* Mirrored preview only; the captured frame is saved un-mirrored. */}
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover [transform:scaleX(-1)] ${showVideo ? '' : 'hidden'}`}
        />
        {shot && !showVideo && <img src={shot.url} alt="Your selfie preview" className="h-full w-full object-cover" />}
        {phase === 'starting' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70">
            <Loader2 className="h-8 w-8 animate-spin text-white" />
          </div>
        )}
        {phase === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm font-medium text-white/90">
            <Camera className="mr-2 h-5 w-5 shrink-0" /> Camera unavailable
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <p className="text-center text-xs text-slate-500">
        Face the camera in good light. Vendors use this photo to confirm it is you at pickup. Photos from your gallery
        are not accepted.
      </p>

      <div className="flex flex-col gap-2">
        {phase === 'live' && (
          <button onClick={() => void snap()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white">
            <Camera className="h-4 w-4" /> Take selfie
          </button>
        )}
        {(phase === 'review' || phase === 'uploading') && (
          <>
            <button
              onClick={() => void confirm()}
              disabled={phase === 'uploading'}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#10B981] text-sm font-semibold text-white disabled:opacity-70"
            >
              {phase === 'uploading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {phase === 'uploading' ? 'Saving…' : confirmLabel}
            </button>
            <button
              onClick={retake}
              disabled={phase === 'uploading'}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 disabled:opacity-60"
            >
              <RefreshCw className="h-4 w-4" /> Retake
            </button>
          </>
        )}
        {phase === 'error' && (
          <button onClick={() => void start()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white">
            <RefreshCw className="h-4 w-4" /> Try camera again
          </button>
        )}
        {onCancel && phase !== 'uploading' && (
          <button onClick={onCancel} className="flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-slate-500">
            <X className="h-4 w-4" /> Cancel
          </button>
        )}
      </div>
    </div>
  );
}

/** Modal wrapper used from Profile and the Show to Vendor screen. */
export function SelfieDialog({ onDone, onClose, title = 'Take your selfie' }: { onDone: (p: ProfileRecord) => void; onClose: () => void; title?: string }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="glass-panel max-h-[95vh] w-full max-w-md overflow-y-auto rounded-3xl p-6">
        <h3 className="mb-4 text-center font-display text-xl font-bold text-slate-900">{title}</h3>
        <SelfieCapture onDone={onDone} onCancel={onClose} />
      </div>
    </div>
  );
}
