import { Service, computed, inject, signal } from '@angular/core';
import { parseToneLink } from '@/app/lib/query';
import { planVoice, playbackShift, shiftPlan } from '@/app/lib/schedule';
import {
  canPlayEntries,
  createToneEntry,
  entryIsValid,
  type ToneEntry,
  type TonePatch,
} from '@/app/lib/tone';
import { AUDIO_ENGINE, type AudioEngine } from '@/app/core/audio-engine';

@Service()
export class ToneSession {
  private readonly audio = inject(AUDIO_ENGINE);
  private readonly entryState = signal<ToneEntry[]>([createToneEntry({ temp: true })]);
  private readonly playingState = signal(false);
  private readonly elapsedState = signal(0);
  private readonly audioSupportedState = signal(this.audio.supported());
  private readonly gestureHintState = signal(false);
  private readonly linkErrorState = signal<string | null>(null);

  readonly entries = this.entryState.asReadonly();
  readonly playing = this.playingState.asReadonly();
  readonly elapsedMs = this.elapsedState.asReadonly();
  readonly audioSupported = this.audioSupportedState.asReadonly();
  readonly gestureHint = this.gestureHintState.asReadonly();
  readonly linkError = this.linkErrorState.asReadonly();
  readonly canPlay = computed(() => canPlayEntries(this.entryState()));

  private startedAt = 0;
  private timer = 0;
  private runId = 0;
  private starting = false;
  private linkLoaded = false;
  private ended = new Set<string>();
  private view: Window | null = null;
  private onVisible: (() => void) | null = null;

  constructor() {
    this.audio.onVoiceEnded = (id) => this.handleEnded(id);
  }

  attach(view: Window): void {
    if (this.view === view) return;
    this.detach();
    this.view = view;
    this.onVisible = () => {
      if (view.document.visibilityState === 'visible' && this.playingState()) {
        void this.audio.resume();
        this.captureElapsed();
      }
    };
    view.document.addEventListener('visibilitychange', this.onVisible);
  }

  detach(): void {
    if (this.view && this.onVisible) {
      this.view.document.removeEventListener('visibilitychange', this.onVisible);
    }
    this.stopClock();
    this.view = null;
    this.onVisible = null;
  }

  loadLink(search: string): void {
    if (this.linkLoaded) return;
    this.linkLoaded = true;
    const parsed = parseToneLink(search);
    if (parsed == null) return;
    if ('error' in parsed) {
      this.linkErrorState.set(parsed.error);
      return;
    }
    this.entryState.set([...parsed.entries, createToneEntry({ temp: true })]);
    if (parsed.start && canPlayEntries(parsed.entries)) this.gestureHintState.set(true);
  }

  update(id: string, patch: TonePatch): void {
    if (this.playingState()) return;
    this.entryState.update((list) => {
      let commit = false;
      const next = list.map((entry) => {
        if (entry.id !== id) return entry;
        const updated: ToneEntry = { ...entry, ...patch };
        if (entry.temp && patch.frequency != null && patch.frequency.trim() !== '') {
          updated.temp = false;
          commit = true;
        }
        return updated;
      });
      if (commit && !next.some((entry) => entry.temp)) next.push(createToneEntry({ temp: true }));
      return next;
    });
  }

  remove(id: string): void {
    if (this.playingState()) return;
    this.entryState.update((list) => {
      const next = list.filter((entry) => entry.id !== id || entry.temp);
      return next.some((entry) => entry.temp) ? next : [...next, createToneEntry({ temp: true })];
    });
  }

  async play(): Promise<void> {
    if (this.playingState() || this.starting || !this.canPlay()) return;
    if (!this.audio.supported()) {
      this.audioSupportedState.set(false);
      return;
    }
    this.starting = true;
    const run = ++this.runId;
    try {
      // Both calls stay on the gesture stack. Await only the resume promise.
      this.audio.ensureContext();
      await this.audio.resume();
    } catch {
      if (run === this.runId) {
        this.gestureHintState.set(true);
        this.starting = false;
      }
      return;
    }
    if (run !== this.runId) {
      this.starting = false;
      return;
    }
    if (this.audio.state !== 'running') {
      this.gestureHintState.set(true);
      this.starting = false;
      return;
    }
    this.begin(run);
  }

  stop(): void {
    const wasPlaying = this.playingState();
    this.runId++;
    this.starting = false;
    this.playingState.set(false);
    this.stopClock();
    if (!wasPlaying) return;
    this.captureElapsed();
    this.audio.stopAll();
    this.restoreTemp();
  }

  private begin(run: number): void {
    if (run !== this.runId) {
      this.starting = false;
      return;
    }
    const committed = this.entryState().filter((entry) => !entry.temp && entryIsValid(entry));
    this.entryState.set(committed);
    this.ended.clear();
    this.gestureHintState.set(false);
    const now = this.audio.currentTime;
    this.startedAt = now;
    this.elapsedState.set(0);
    const planned = committed.map((entry) => ({
      entry,
      plan: planVoice(now, this.audio.sampleRate, entry),
    }));
    const shift = playbackShift(
      now,
      planned.flatMap((item) => (item.plan ? [item.plan] : [])),
    );
    for (const item of planned) {
      if (!item.plan) {
        this.ended.add(item.entry.id);
        continue;
      }
      try {
        this.audio.startVoice(item.entry.id, shiftPlan(item.plan, shift));
      } catch {
        this.ended.add(item.entry.id);
      }
    }
    this.playingState.set(true);
    this.starting = false;
    if (committed.length > 0 && committed.every((entry) => this.ended.has(entry.id))) {
      this.finish();
      return;
    }
    this.startClock();
  }

  private handleEnded(id: string): void {
    if (!this.playingState()) return;
    this.ended.add(id);
    const live = this.entryState();
    if (live.length > 0 && live.every((entry) => this.ended.has(entry.id))) this.finish();
  }

  private finish(): void {
    this.playingState.set(false);
    this.stopClock();
    this.captureElapsed();
    this.restoreTemp();
  }

  private restoreTemp(): void {
    this.entryState.update((list) =>
      list.some((entry) => entry.temp) ? list : [...list, createToneEntry({ temp: true })],
    );
  }

  private startClock(): void {
    this.stopClock();
    this.captureElapsed();
    const view = this.view ?? globalThis;
    // Whole seconds don't need display frames, and background tabs pause those.
    this.timer = view.setInterval(() => this.captureElapsed(), 200);
  }

  private stopClock(): void {
    if (!this.timer) return;
    const view = this.view ?? globalThis;
    view.clearInterval(this.timer);
    this.timer = 0;
  }

  private captureElapsed(): void {
    this.elapsedState.set(Math.max(0, (this.audio.currentTime - this.startedAt) * 1000));
  }
}
