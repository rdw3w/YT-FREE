export interface CapturedFrame {
  dataUrl: string;
  width: number;
  height: number;
}

export interface TabCaptureSession {
  stream: MediaStream;
  videoEl: HTMLVideoElement;
  isCroppedToElement: boolean;
  hasAudioTrack: boolean;
  audioCtx: AudioContext | null;
  gainNode: GainNode | null;
  stop: () => void;
  setAudioGain: (multiplier: number) => void;
}

interface CropTargetStatic {
  fromElement: (element: Element) => Promise<unknown>;
}

interface CroppableTrack extends MediaStreamTrack {
  cropTo?: (target: unknown) => Promise<void>;
}

export function isDisplayMediaSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function')
  );
}

/**
 * Starts a reusable Tab/Screen capture stream so subsequent
 * "+ ADD QUESTION TO PDF" and "TAKE SCREENSHOT" clicks are 1-click instant.
 */
export async function startTabCaptureSession(
  playerElement: HTMLElement | null,
  requestAudio: boolean
): Promise<TabCaptureSession> {
  if (!isDisplayMediaSupported()) {
    throw new Error('Screen capture (getDisplayMedia) is not supported in this browser.');
  }

  const constraints = {
    video: {
      displaySurface: 'browser',
      frameRate: { ideal: 30, max: 60 },
    },
    audio: requestAudio,
    preferCurrentTab: true,
  } as DisplayMediaStreamOptions;

  const stream = await navigator.mediaDevices.getDisplayMedia(constraints);
  const videoTrack = stream.getVideoTracks()[0] as CroppableTrack | undefined;

  let isCroppedToElement = false;
  const CropTargetApi = (window as unknown as { CropTarget?: CropTargetStatic }).CropTarget;

  if (
    playerElement &&
    videoTrack &&
    CropTargetApi &&
    typeof CropTargetApi.fromElement === 'function' &&
    typeof videoTrack.cropTo === 'function'
  ) {
    try {
      const target = await CropTargetApi.fromElement(playerElement);
      await videoTrack.cropTo(target);
      isCroppedToElement = true;
    } catch {
      // User may have selected a screen/window instead of current tab; fall back to rect crop
      isCroppedToElement = false;
    }
  }

  const videoEl = document.createElement('video');
  videoEl.muted = true; // Never play raw video audio directly; audio goes through GainNode if enabled
  videoEl.playsInline = true;
  videoEl.srcObject = stream;

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      videoEl
        .play()
        .then(() => resolve())
        .catch(() => resolve());
    };
    if (videoEl.readyState >= 2) {
      onReady();
      return;
    }
    videoEl.onloadedmetadata = onReady;
    videoEl.onerror = () => reject(new Error('Captured video stream failed to initialize.'));
  });

  // Optional Web Audio API GainNode for true 0-200% amplification when tab audio is shared
  const audioTracks = stream.getAudioTracks();
  let audioCtx: AudioContext | null = null;
  let gainNode: GainNode | null = null;
  const hasAudioTrack = audioTracks.length > 0;

  if (hasAudioTrack) {
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioContextCtor();
      const source = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      gainNode = audioCtx.createGain();
      gainNode.gain.value = 1;
      source.connect(compressor);
      compressor.connect(gainNode);
      gainNode.connect(audioCtx.destination);
    } catch {
      audioCtx = null;
      gainNode = null;
    }
  }

  const stop = () => {
    stream.getTracks().forEach((t) => t.stop());
    videoEl.srcObject = null;
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
  };

  const setAudioGain = (multiplier: number) => {
    if (gainNode && audioCtx) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      gainNode.gain.setTargetAtTime(Math.max(0, Math.min(2, multiplier)), audioCtx.currentTime, 0.02);
    }
  };

  return {
    stream,
    videoEl,
    isCroppedToElement,
    hasAudioTrack,
    audioCtx,
    gainNode,
    stop,
    setAudioGain,
  };
}

/**
 * Captures the current frame from the live TabCaptureSession, cropping cleanly
 * to the YouTube player bounding box at native capture resolution.
 */
export function captureFrameFromSession(
  session: TabCaptureSession,
  playerElement: HTMLElement | null
): CapturedFrame {
  const { videoEl, isCroppedToElement } = session;
  if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
    throw new Error('Capture stream is not ready yet. Wait a moment and try again.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create 2D canvas context.');
  }

  if (isCroppedToElement || !playerElement) {
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  } else {
    const rect = playerElement.getBoundingClientRect();
    const vw = window.innerWidth || rect.width || 1;
    const vh = window.innerHeight || rect.height || 1;
    const scaleX = videoEl.videoWidth / vw;
    const scaleY = videoEl.videoHeight / vh;

    const sx = Math.max(0, Math.round(rect.left * scaleX));
    const sy = Math.max(0, Math.round(rect.top * scaleY));
    const sw = Math.max(1, Math.min(videoEl.videoWidth - sx, Math.round(rect.width * scaleX)));
    const sh = Math.max(1, Math.min(videoEl.videoHeight - sy, Math.round(rect.height * scaleY)));

    canvas.width = sw;
    canvas.height = sh;
    ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh);
  }

  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * Converts an uploaded or clipboard-pasted Blob/File into a lossless PNG data URL.
 */
export function readImageBlobAsPng(blob: Blob): Promise<CapturedFrame> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 1280;
        canvas.height = img.naturalHeight || img.height || 720;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize image canvas.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        resolve({ dataUrl, width: canvas.width, height: canvas.height });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to process image.'));
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('The selected file could not be decoded as an image.'));
    };
    img.src = url;
  });
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
