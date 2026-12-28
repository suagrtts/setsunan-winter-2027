export interface RecordedWavResult {
  base64: string;
  mimeType: 'audio/wav';
  durationSec: number;
}

export interface AudioRecorderCallbacks {
  onLevels: (bars: number[]) => void;
  onDuration: (seconds: number) => void;
  onAutoStop?: (result: RecordedWavResult) => void;
  onError?: (friendlyMessage: string) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const BAR_COUNT = 20;
const MAX_DURATION_SEC = 45;

function encodePcmToWavBase64(chunks: Float32Array[], inputSampleRate: number): string {
  const totalSamples = chunks.reduce((sum, arr) => sum + arr.length, 0);
  if (totalSamples === 0) return '';

  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  // Linear downsample to 16kHz mono for crisp Gemini speech comprehension & small payload
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.round(totalSamples / ratio));
  const resampled = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i += 1) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(totalSamples - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    const sample = merged[idx0] * (1 - frac) + merged[idx1] * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    resampled[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const dataByteLength = resampled.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (pos: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(pos + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // 16-bit PCM
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let writePos = 44;
  for (let i = 0; i < resampled.length; i += 1) {
    view.setInt16(writePos, resampled[i], true);
    writePos += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function getFriendlyMicError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Microphone recording requires HTTPS. Open the app over a secure connection to use voice.';
  }

  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name ?? '')
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission was blocked. Allow microphone access in your browser address bar and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was detected on this device. Connect a mic or type your question instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is busy in another app. Close the other app and try again.';
  }
  if (name === 'SecurityError') {
    return 'Microphone access is restricted in this browser window.';
  }
  return 'Could not start the microphone right now. Check browser permissions or type your question.';
}

export class AudioRecorderController {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;

  private pcmChunks: Float32Array[] = [];
  private sampleRate = 48000;
  private startedAt = 0;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private isRecording = false;
  private callbacks: AudioRecorderCallbacks | null = null;

  public async start(callbacks: AudioRecorderCallbacks): Promise<void> {
    if (this.isRecording) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error(getFriendlyMicError({ name: 'NotFoundError' }));
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      throw new Error(getFriendlyMicError(err));
    }

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtxCtor) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error('This browser does not support Web Audio recording.');
    }

    try {
      const ctx = new AudioCtxCtor();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;

      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      this.pcmChunks = [];
      this.sampleRate = ctx.sampleRate || 48000;

      processor.onaudioprocess = (event) => {
        if (!this.isRecording) return;
        const input = event.inputBuffer.getChannelData(0);
        this.pcmChunks.push(new Float32Array(input));
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      this.stream = stream;
      this.audioCtx = ctx;
      this.sourceNode = source;
      this.analyserNode = analyser;
      this.processorNode = processor;
      this.silentGainNode = silentGain;
      this.callbacks = callbacks;
      this.startedAt = Date.now();
      this.isRecording = true;

      callbacks.onDuration(0);
      this.startMeters();
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      this.cleanup();
      throw new Error(getFriendlyMicError(err));
    }
  }

  private startMeters(): void {
    const analyser = this.analyserNode;
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const tickWaveform = () => {
      if (!this.isRecording || !this.callbacks) return;
      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        const bars: number[] = [];
        // Focus on human speech frequency bins (roughly lower 60% of spectrum)
        const usableBins = Math.max(BAR_COUNT, Math.floor(freqData.length * 0.6));
        const binStep = Math.max(1, Math.floor(usableBins / BAR_COUNT));

        for (let i = 0; i < BAR_COUNT; i += 1) {
          let sum = 0;
          const start = i * binStep;
          for (let j = 0; j < binStep && start + j < usableBins; j += 1) {
            sum += freqData[start + j];
          }
          const avg = sum / binStep / 255;
          const shaped = Math.min(1, Math.max(0.08, Math.pow(avg, 0.75) * 1.18));
          bars.push(Number(shaped.toFixed(3)));
        }
        this.callbacks.onLevels(bars);
      }
      this.rafId = window.requestAnimationFrame(tickWaveform);
    };

    this.rafId = window.requestAnimationFrame(tickWaveform);

    this.timerId = window.setInterval(() => {
      if (!this.isRecording || !this.callbacks) return;
      const elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
      this.callbacks.onDuration(Math.min(MAX_DURATION_SEC, elapsed));
      if (elapsed >= MAX_DURATION_SEC) {
        const autoStopCb = this.callbacks.onAutoStop;
        const result = this.stop();
        if (result && autoStopCb) {
          autoStopCb(result);
        }
      }
    }, 250);
  }

  public stop(): RecordedWavResult | null {
    if (!this.isRecording) return null;
    this.isRecording = false;

    const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    const chunks = this.pcmChunks;
    const sampleRate = this.sampleRate;

    this.cleanup();

    const base64 = encodePcmToWavBase64(chunks, sampleRate);
    if (!base64) return null;

    return {
      base64,
      mimeType: 'audio/wav',
      durationSec,
    };
  }

  public cancel(): void {
    this.isRecording = false;
    this.cleanup();
  }

  private cleanup(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    try {
      this.processorNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.analyserNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.sourceNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.silentGainNode?.disconnect();
    } catch {
      // ignore
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
    }

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {
        // ignore
      });
    }

    this.stream = null;
    this.audioCtx = null;
    this.sourceNode = null;
    this.analyserNode = null;
    this.processorNode = null;
    this.silentGainNode = null;
    this.pcmChunks = [];
    this.callbacks = null;
  }
}

export function formatRecordingDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
