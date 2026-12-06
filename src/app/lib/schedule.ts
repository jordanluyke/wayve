import { clamp } from '@/app/lib/math';
import {
  delaySeconds,
  durationSeconds,
  entryIsValid,
  parseNumber,
  type OscillatorTypeName,
  type ToneEntry,
} from '@/app/lib/tone';

export const ATTACK_SECONDS = 0.015;
export const RELEASE_SECONDS = 0.03;
/** Exponential ramps cannot start or end at exactly zero. */
export const MIN_GAIN = 0.0001;
/**
 * A full-scale oscillator peaks at 1. Several of those sum into a hard clip,
 * so 100% volume is this much gain and the master compressor catches the rest.
 */
export const VOICE_HEADROOM = 0.25;

export interface VoiceSchedule {
  startAt: number;
  attackEnd: number;
  releaseAt: number | null;
  stopAt: number | null;
  frequency: number;
  gain: number;
  pan: number;
  type: OscillatorTypeName;
}

export interface GainEvent {
  op: 'set' | 'exp';
  value: number;
  time: number;
}

export function voiceGain(volumePercent: number): number {
  const linear = clamp(volumePercent, 0, 100) / 100;
  return linear * linear * VOICE_HEADROOM;
}

export function planVoice(now: number, sampleRate: number, entry: ToneEntry): VoiceSchedule | null {
  if (entry.temp || !entryIsValid(entry)) return null;
  const frequencyValue = parseNumber(entry.frequency);
  const volume = parseNumber(entry.volume);
  const pan = parseNumber(entry.pan);
  if (frequencyValue == null || volume == null || pan == null) return null;

  const nyquist = Math.max(0, sampleRate / 2);
  const startAt = now + delaySeconds(entry);
  const duration = durationSeconds(entry);
  const gain = voiceGain(volume);
  const planned: VoiceSchedule = {
    startAt,
    attackEnd: startAt + ATTACK_SECONDS,
    releaseAt: null,
    stopAt: null,
    frequency: clamp(frequencyValue, 0, nyquist),
    gain,
    pan: clamp(pan, -1, 1),
    type: entry.oscillationType,
  };
  if (duration == null) return planned;

  const attack = Math.min(ATTACK_SECONDS, duration / 3);
  const release = Math.min(RELEASE_SECONDS, duration / 3);
  const stopAt = startAt + duration;
  const attackEnd = startAt + attack;
  return {
    ...planned,
    attackEnd,
    releaseAt: Math.max(attackEnd, stopAt - release),
    stopAt,
  };
}

/** Scheduling a moment in the past throws, so slide the whole plan forward. */
export function alignPlan(plan: VoiceSchedule, now: number): VoiceSchedule {
  const shift = Math.max(0, now - plan.startAt);
  if (shift === 0) return plan;
  return {
    ...plan,
    startAt: plan.startAt + shift,
    attackEnd: plan.attackEnd + shift,
    releaseAt: plan.releaseAt == null ? null : plan.releaseAt + shift,
    stopAt: plan.stopAt == null ? null : plan.stopAt + shift,
  };
}

export function envelopeEvents(plan: VoiceSchedule): GainEvent[] {
  if (plan.gain <= 0) return [{ op: 'set', value: 0, time: plan.startAt }];
  const floor = Math.min(MIN_GAIN, plan.gain / 2);
  const events: GainEvent[] = [
    { op: 'set', value: floor, time: plan.startAt },
    { op: 'exp', value: plan.gain, time: plan.attackEnd },
  ];
  if (plan.releaseAt != null && plan.stopAt != null) {
    if (plan.releaseAt > plan.attackEnd) {
      events.push({ op: 'set', value: plan.gain, time: plan.releaseAt });
    }
    events.push({ op: 'exp', value: floor, time: plan.stopAt });
  }
  return events;
}

export function releaseEvents(
  now: number,
  startAt: number,
  currentGain: number,
): { events: GainEvent[]; stopAt: number } {
  if (now < startAt) {
    return { events: [{ op: 'set', value: 0, time: startAt }], stopAt: startAt };
  }
  const stopAt = now + RELEASE_SECONDS;
  if (currentGain <= 0) return { events: [{ op: 'set', value: 0, time: now }], stopAt };
  const floor = Math.min(MIN_GAIN, currentGain / 2);
  return {
    events: [
      { op: 'set', value: Math.max(currentGain, floor), time: now },
      { op: 'exp', value: floor, time: stopAt },
    ],
    stopAt,
  };
}
