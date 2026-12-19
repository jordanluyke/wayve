import { TestBed } from '@angular/core/testing';
import { SCHEDULE_LOOKAHEAD, type VoiceSchedule } from '@/app/lib/schedule';
import type { AudioEngine } from '@/app/core/audio-engine';
import { AUDIO_ENGINE } from '@/app/core/audio-engine';
import { ToneSession } from '@/app/core/tone-session';

class FakeAudio implements AudioEngine {
  supportedFlag = true;
  state: AudioContextState = 'running';
  currentTime = 4;
  sampleRate = 48000;
  started: string[] = [];
  plans: VoiceSchedule[] = [];
  stopCalls = 0;
  calls: string[] = [];
  onVoiceEnded: ((id: string) => void) | null = null;

  supported(): boolean {
    return this.supportedFlag;
  }

  ensureContext(): void {
    this.calls.push('ensure');
  }

  resume(): Promise<void> {
    this.calls.push('resume');
    return Promise.resolve();
  }

  startVoice(id: string, plan: VoiceSchedule): void {
    this.started.push(id);
    this.plans.push(plan);
  }

  stopAll(): void {
    this.stopCalls += 1;
  }
}

describe('ToneSession', () => {
  let audio: FakeAudio;
  let session: ToneSession;

  beforeEach(() => {
    audio = new FakeAudio();
    TestBed.configureTestingModule({
      providers: [ToneSession, { provide: AUDIO_ENGINE, useValue: audio }],
    });
    session = TestBed.inject(ToneSession);
  });

  afterEach(() => {
    session.stop();
  });

  function commit(frequency = '440'): void {
    session.update(session.entries()[0].id, { frequency });
  }

  it('commits the blank row when a frequency is entered and keeps a new blank row', () => {
    commit('440');
    const rows = session.entries();
    expect(rows.filter((entry) => !entry.temp).map((entry) => entry.frequency)).toEqual(['440']);
    expect(rows.some((entry) => entry.temp)).toBe(true);
    expect(session.canPlay()).toBe(true);
  });

  it('removes a committed row and still leaves a blank one', () => {
    commit('440');
    const blank = session.entries().find((entry) => entry.temp);
    session.update(blank!.id, { frequency: '880' });
    session.remove(session.entries()[0].id);
    expect(
      session
        .entries()
        .filter((entry) => !entry.temp)
        .map((entry) => entry.frequency),
    ).toEqual(['880']);
    expect(session.entries().some((entry) => entry.temp)).toBe(true);
  });

  it('schedules playback after a lookahead so a starting clock cannot skip the tone', async () => {
    commit('440');
    const second = session.entries().find((entry) => entry.temp)!;
    session.update(second.id, { frequency: '531', delayAmount: '250', delayUnit: 'ms' });
    await session.play();
    expect(audio.plans).toHaveLength(2);
    expect(audio.plans[0].startAt).toBeCloseTo(audio.currentTime + SCHEDULE_LOOKAHEAD);
    expect(audio.plans[1].startAt - audio.plans[0].startAt).toBeCloseTo(0.25);
  });

  it('creates and resumes the audio context before awaiting playback', async () => {
    commit();
    let phase = 'sync';
    audio.resume = () => {
      audio.calls.push(`resume:${phase}`);
      return Promise.resolve();
    };
    const pending = session.play();
    phase = 'after-call';
    await pending;
    expect(audio.calls[0]).toBe('ensure');
    expect(audio.calls[1]).toBe('resume:sync');
    expect(session.playing()).toBe(true);
    expect(audio.started).toHaveLength(1);
    expect(session.entries().some((entry) => entry.temp)).toBe(false);
  });

  it('does not start from a shared link until the user plays', () => {
    session.loadLink('?entries=[{"frequency":528},{"frequency":531}]&start=true');
    expect(session.playing()).toBe(false);
    expect(session.gestureHint()).toBe(true);
    expect(audio.calls).toEqual([]);
    expect(session.entries().filter((entry) => !entry.temp)).toHaveLength(2);
    expect(session.canPlay()).toBe(true);
  });

  it('shows an error for a broken link and keeps the blank row', () => {
    session.loadLink('?entries=nope');
    expect(session.linkError()).toBe("This link's tones could not be read.");
    expect(session.entries()).toHaveLength(1);
    expect(session.entries()[0].temp).toBe(true);
  });

  it('asks for a gesture when the context stays suspended', async () => {
    commit();
    audio.state = 'suspended';
    audio.resume = async () => {
      audio.calls.push('resume');
    };
    await session.play();
    expect(session.playing()).toBe(false);
    expect(session.gestureHint()).toBe(true);
    expect(audio.started).toEqual([]);
    expect(session.entries().some((entry) => entry.temp)).toBe(true);
  });

  it('stops when every finite tone ends and brings the blank row back', async () => {
    commit('440');
    const second = session.entries().find((entry) => entry.temp)!;
    session.update(second.id, { frequency: '880', durationAmount: '1' });
    await session.play();
    const ids = session.entries().map((entry) => entry.id);
    audio.onVoiceEnded?.(ids[0]);
    expect(session.playing()).toBe(true);
    audio.onVoiceEnded?.(ids[1]);
    expect(session.playing()).toBe(false);
    expect(session.entries().some((entry) => entry.temp)).toBe(true);
  });

  it('records elapsed time from the audio clock when playback ends', async () => {
    commit();
    await session.play();
    audio.currentTime = 5.2;
    audio.onVoiceEnded?.(session.entries()[0].id);
    expect(session.elapsedMs()).toBeCloseTo(1200);
    expect(session.playing()).toBe(false);
  });

  it('pauses without letting a late ended event restart the blank-row logic twice', async () => {
    commit();
    await session.play();
    const id = session.entries()[0].id;
    session.stop();
    audio.onVoiceEnded?.(id);
    expect(session.playing()).toBe(false);
    expect(audio.stopCalls).toBe(1);
    expect(session.entries().filter((entry) => entry.temp)).toHaveLength(1);
  });

  it('ignores edits while audio is running', async () => {
    commit('440');
    await session.play();
    const id = session.entries()[0].id;
    session.update(id, { frequency: '1000' });
    expect(session.entries()[0].frequency).toBe('440');
  });

  it('reports when this browser has no audio context', async () => {
    commit();
    audio.supportedFlag = false;
    await session.play();
    expect(session.audioSupported()).toBe(false);
    expect(session.playing()).toBe(false);
  });
});
