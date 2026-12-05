// Live-camera selfie helpers. There is deliberately no file-picker path anywhere in
// this feature: the only way to produce a selfie is a frame grabbed from the front
// camera stream, so a rider cannot upload a gallery photo or someone else's picture.

export const SELFIE_SIZE = 640;
export const SELFIE_QUALITY = 0.85;
export const SELFIE_CONTENT_TYPE = 'image/jpeg';
// Backend avatar cap is 2 MiB; a 640px JPEG is far below this.
export const SELFIE_MAX_BYTES = 2 * 1024 * 1024;

/** Centered square crop of a w x h frame. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

/** Rider-readable reason a camera could not start. */
export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access is blocked. Allow camera permission for this site in your browser settings, then try again.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No front camera was found on this device. Use a phone with a camera to take your selfie.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Your camera is being used by another app. Close it and try again.';
  }
  return 'Could not start your camera. Check your browser permissions and try again.';
}

export function cameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/** Open the front camera. Audio is never requested. */
export function openFrontCamera(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
    audio: false,
  });
}

export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/** Grab the current video frame as a square JPEG. */
export function captureSelfieFrame(video: HTMLVideoElement): Promise<Blob> {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || !videoHeight) return Promise.reject(new Error('Camera is not ready yet.'));
  const { sx, sy, size } = squareCrop(videoWidth, videoHeight);
  const out = Math.min(SELFIE_SIZE, size);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Could not process the photo.'));
  ctx.drawImage(video, sx, sy, size, size, 0, 0, out, out);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not process the photo.'))),
      SELFIE_CONTENT_TYPE,
      SELFIE_QUALITY,
    );
  });
}
