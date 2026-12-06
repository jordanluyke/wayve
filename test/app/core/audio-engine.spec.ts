import { planVoice } from '@/app/lib/schedule';
import { createToneEntry } from '@/app/lib/tone';
import { WebAudioEngine } from '@/app/core/audio-engine';

class FakeParam {
  events: string[] = [];
  constructor(public value = 0) {}

  setValueAtTime(value: number, time: number): void {
    this.events.push(`set:${value}@${time}`);
    this.value = value;
  }

  exponentialRampToValueAtTime(value: number, time: number): void {
    if (this.value <= 0 || value <= 0) throw new Error(`exp from ${this.value} to ${value}`);
    this.events.push(`exp:${value}@${time}`);
    this.value = value;
  }

  cancelScheduledValues(): void {
    this.events.push('cancel');
  }
}

class FakeNode {
  connections: FakeNode[] = [];

  connect(node: FakeNode): FakeNode {
    this.connections.push(node);
    return node;
  }

  disconnect(): void {}
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1);
}

class FakeOsc extends FakeNode {
  type = 'sine';
  frequency = new FakeParam(440);
  onended: (() => void) | null = null;
  private started = false;
  private stopped = false;
  startTimes: Array<number | undefined> = [];
  stopTimes: Array<number | undefined> = [];

  start(when?: number): void {
    if (this.started) throw new Error('started twice');
    this.started = true;
    this.startTimes.push(when);
  }

  stop(when?: number): void {
    if (this.stopped) throw new Error('stopped twice');
    this.stopped = true;
    this.stopTimes.push(when);
  }
}

class FakePanner extends FakeNode {
  pan = new FakeParam(0);
}

class FakeCompressor extends FakeNode {
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
}

class FakeSource extends FakeNode {
  buffer: unknown = null;
  started = false;

  start(): void {
    this.started = true;
  }
}

class FakeContext {
  static latest: FakeContext | null = null;

  state: AudioContextState = 'suspended';
  currentTime = 3;
  sampleRate = 48000;
  destination = new FakeNode();
  oscillators: FakeOsc[] = [];
  sources: FakeSource[] = [];
  resumeCalls = 0;

  constructor() {
    FakeContext.latest = this;
  }

  async resume(): Promise<void> {
    this.resumeCalls += 1;
    this.state = 'running';
  }

  createGain(): FakeGain {
    return new FakeGain();
  }

  createOscillator(): FakeOsc {
    const osc = new FakeOsc();
    this.oscillators.push(osc);
    return osc;
  }

  createStereoPanner(): FakePanner {
    return new FakePanner();
  }

  createDynamicsCompressor(): FakeCompressor {
    return new FakeCompressor();
  }

  createBuffer(): object {
    return {};
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
}

describe('WebAudioEngine', () => {
  const original = globalThis.AudioContext;

  beforeEach(() => {
    FakeContext.latest = null;
    globalThis.AudioContext = FakeContext as unknown as typeof AudioContext;
  });

  afterEach(() => {
    if (original) globalThis.AudioContext = original;
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });

  function engineWithTone(duration?: string): { engine: WebAudioEngine; osc: FakeOsc } {
    const engine = new WebAudioEngine();
    const entry = createToneEntry({
      frequency: '440',
      durationAmount: duration ?? '',
      pan: '-0.4',
    });
    const plan = planVoice(3, 48000, entry);
    engine.startVoice(entry.id, plan!);
    const osc = FakeContext.latest?.oscillators[0];
    if (!osc) throw new Error('oscillator was not created');
    return { engine, osc };
  }

  it('unlocks the device while creating the context', () => {
    const engine = new WebAudioEngine();
    engine.ensureContext();
    expect(FakeContext.latest?.sources[0]?.started).toBe(true);
    expect(engine.supported()).toBe(true);
  });

  it('asks iOS for a playback session before the context exists', () => {
    const session = { type: 'auto' };
    const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } };
    const previous = nav.audioSession;
    nav.audioSession = session;
    try {
      new WebAudioEngine().ensureContext();
      expect(session.type).toBe('playback');
      expect(FakeContext.latest).not.toBeNull();
    } finally {
      if (previous) nav.audioSession = previous;
      else delete nav.audioSession;
    }
  });

  it('still starts audio when the playback session cannot be set', () => {
    const session = {
      get type(): string {
        return 'auto';
      },
      set type(_value: string) {
        throw new Error('rejected');
      },
    };
    const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } };
    const previous = nav.audioSession;
    nav.audioSession = session;
    try {
      expect(() => new WebAudioEngine().ensureContext()).not.toThrow();
      expect(FakeContext.latest).not.toBeNull();
    } finally {
      if (previous) nav.audioSession = previous;
      else delete nav.audioSession;
    }
  });

  it('routes a tone through gain, pan, and the compressor', () => {
    const { osc } = engineWithTone('1');
    const gain = osc.connections[0] as FakeGain;
    const panner = gain.connections[0] as FakePanner;
    const master = panner.connections[0] as FakeGain;
    const compressor = master.connections[0] as FakeCompressor;
    expect(compressor.connections[0]).toBe(FakeContext.latest?.destination);
    expect(panner.pan.value).toBe(-0.4);
    expect(gain.gain.events.some((event) => event.startsWith('exp:'))).toBe(true);
    expect(osc.stopTimes.length).toBe(1);
    expect(osc.stopTimes[0]).toBeGreaterThan(osc.startTimes[0] ?? 0);
  });

  it('does not schedule a stop for a held tone until playback stops', () => {
    const { engine, osc } = engineWithTone();
    expect(osc.stopTimes).toEqual([]);
    engine.stopAll();
    expect(osc.stopTimes.length).toBe(1);
    expect(() => engine.stopAll()).not.toThrow();
    expect(osc.stopTimes.length).toBe(1);
  });

  it('survives a second stop after a finite tone already scheduled one', () => {
    const { engine, osc } = engineWithTone('2');
    expect(() => engine.stopAll()).not.toThrow();
    expect(osc.stopTimes.length).toBe(1);
    const ended = vi.fn();
    engine.onVoiceEnded = ended;
    osc.onended?.();
    expect(ended).toHaveBeenCalledOnce();
    osc.onended?.();
    expect(ended).toHaveBeenCalledOnce();
  });

  it('resumes a suspended context', async () => {
    const engine = new WebAudioEngine();
    engine.ensureContext();
    expect(FakeContext.latest?.state).toBe('suspended');
    await engine.resume();
    expect(FakeContext.latest?.resumeCalls).toBe(1);
    expect(engine.state).toBe('running');
  });
});
