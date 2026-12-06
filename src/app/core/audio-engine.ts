import { InjectionToken, Service, inject } from '@angular/core';
import {
  alignPlan,
  envelopeEvents,
  releaseEvents,
  type GainEvent,
  type VoiceSchedule,
} from '@/app/lib/schedule';

export interface AudioEngine {
  supported(): boolean;
  /** Create the context synchronously. Call this inside the user-gesture stack. */
  ensureContext(): void;
  resume(): Promise<void>;
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly sampleRate: number;
  startVoice(id: string, plan: VoiceSchedule): void;
  stopAll(): void;
  onVoiceEnded: ((id: string) => void) | null;
}

export const AUDIO_ENGINE = new InjectionToken<AudioEngine>('AUDIO_ENGINE', {
  factory: () => inject(WebAudioEngine),
});

interface LiveVoice {
  osc: OscillatorNode;
  gain: GainNode;
  panner: StereoPannerNode | null;
  startAt: number;
  stopping: boolean;
}

type AudioContextCtor = new () => AudioContext;

interface AudioSession {
  type: string;
}

function audioSession(): AudioSession | null {
  const nav = globalThis.navigator as (Navigator & { audioSession?: AudioSession }) | undefined;
  return nav?.audioSession ?? null;
}

/** iOS keeps Web Audio on the ringer channel until the page asks for media playback. */
function usePlaybackSession(): void {
  const session = audioSession();
  if (!session || session.type === 'playback') return;
  try {
    session.type = 'playback';
  } catch {
    // A missing or rejected session must not block the play gesture.
  }
}

function audioContextCtor(): AudioContextCtor | null {
  const scope = globalThis as typeof globalThis & { webkitAudioContext?: AudioContextCtor };
  if (typeof scope.AudioContext === 'function') return scope.AudioContext;
  if (typeof scope.webkitAudioContext === 'function') return scope.webkitAudioContext;
  return null;
}

@Service()
export class WebAudioEngine implements AudioEngine {
  onVoiceEnded: ((id: string) => void) | null = null;

  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices = new Map<string, LiveVoice>();

  supported(): boolean {
    return audioContextCtor() != null;
  }

  get state(): AudioContextState {
    return this.context?.state ?? 'suspended';
  }

  get currentTime(): number {
    return this.context?.currentTime ?? 0;
  }

  get sampleRate(): number {
    return this.context?.sampleRate ?? 48000;
  }

  ensureContext(): void {
    usePlaybackSession();
    if (this.context && this.context.state !== 'closed') return;
    const Ctor = audioContextCtor();
    if (!Ctor) throw new Error('AudioContext is not supported');
    const context = new Ctor();
    const master = context.createGain();
    master.gain.value = 1;
    this.connectMaster(context, master);
    this.context = context;
    this.master = master;
    this.voices.clear();
    // iOS Safari stays silent until some buffer source has started during a gesture.
    this.playSilence(context);
  }

  resume(): Promise<void> {
    this.ensureContext();
    const context = this.context;
    if (!context || context.state === 'running') return Promise.resolve();
    return context.resume().then(() => undefined);
  }

  startVoice(id: string, plan: VoiceSchedule): void {
    this.ensureContext();
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    this.stopVoice(id);
    const aligned = alignPlan(plan, context.currentTime);
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = aligned.type;
    osc.frequency.setValueAtTime(aligned.frequency, aligned.startAt);
    this.applyEvents(gain.gain, envelopeEvents(aligned));

    let panner: StereoPannerNode | null = null;
    if (typeof context.createStereoPanner === 'function') {
      panner = context.createStereoPanner();
      panner.pan.setValueAtTime(aligned.pan, aligned.startAt);
      gain.connect(panner);
      panner.connect(master);
    } else {
      gain.connect(master);
    }
    osc.connect(gain);

    const voice: LiveVoice = {
      osc,
      gain,
      panner,
      startAt: aligned.startAt,
      stopping: false,
    };
    osc.onended = () => {
      if (this.voices.get(id) !== voice) return;
      this.voices.delete(id);
      this.disconnect(voice);
      this.onVoiceEnded?.(id);
    };
    try {
      osc.start(aligned.startAt);
    } catch {
      osc.start();
    }
    if (aligned.stopAt != null) {
      try {
        osc.stop(Math.max(aligned.stopAt, aligned.startAt));
      } catch {
        // A tiny duration can finish before stop() is reached.
      }
    }
    this.voices.set(id, voice);
  }

  stopAll(): void {
    for (const id of [...this.voices.keys()]) this.stopVoice(id);
  }

  private stopVoice(id: string): void {
    const voice = this.voices.get(id);
    const context = this.context;
    if (!voice || !context || voice.stopping) return;
    voice.stopping = true;
    const now = context.currentTime;
    const release = releaseEvents(now, voice.startAt, voice.gain.gain.value);
    try {
      voice.gain.gain.cancelScheduledValues(now);
      this.applyEvents(voice.gain.gain, release.events);
      // stop() may already have been scheduled for a finite duration. A second
      // call throws; the gain release still silences the tone immediately.
      voice.osc.stop(Math.max(release.stopAt, voice.startAt, now));
    } catch {
      // InvalidStateError: this oscillator was already stopped.
    }
  }

  private applyEvents(param: AudioParam, events: GainEvent[]): void {
    for (const event of events) {
      if (event.op === 'set') param.setValueAtTime(event.value, event.time);
      else param.exponentialRampToValueAtTime(event.value, event.time);
    }
  }

  private connectMaster(context: AudioContext, master: GainNode): void {
    try {
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;
      master.connect(compressor);
      compressor.connect(context.destination);
    } catch {
      master.connect(context.destination);
    }
  }

  private playSilence(context: AudioContext): void {
    try {
      const buffer = context.createBuffer(1, 1, context.sampleRate);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start();
    } catch {
      // Unlock is best-effort. resume() still runs from the gesture.
    }
  }

  private disconnect(voice: LiveVoice): void {
    try {
      voice.osc.disconnect();
      voice.gain.disconnect();
      voice.panner?.disconnect();
    } catch {
      // Nodes can already be disconnected when the context closes.
    }
    voice.osc.onended = null;
  }
}
