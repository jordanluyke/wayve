import { clamp } from '@/app/lib/math';
import { isTimeUnit, timeUnitSeconds, type TimeUnitId } from '@/app/lib/time';

export const OSCILLATOR_TYPES = ['sine', 'square', 'triangle', 'sawtooth'] as const;
export type OscillatorTypeName = (typeof OSCILLATOR_TYPES)[number];

/** Above this, a tone is outside what a 48 kHz context can play. */
export const MAX_FREQUENCY = 24000;

export interface ToneEntry {
  id: string;
  frequency: string;
  oscillationType: OscillatorTypeName;
  delayAmount: string;
  delayUnit: TimeUnitId;
  durationAmount: string;
  durationUnit: TimeUnitId;
  volume: string;
  pan: string;
  temp: boolean;
}

export type TonePatch = Partial<
  Pick<
    ToneEntry,
    | 'frequency'
    | 'oscillationType'
    | 'delayAmount'
    | 'delayUnit'
    | 'durationAmount'
    | 'durationUnit'
    | 'volume'
    | 'pan'
  >
>;

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2, 12);
}

export function createToneEntry(partial: Partial<ToneEntry> = {}): ToneEntry {
  return {
    id: partial.id ?? createId(),
    frequency: partial.frequency ?? '',
    oscillationType: partial.oscillationType ?? 'sine',
    delayAmount: partial.delayAmount ?? '',
    delayUnit: partial.delayUnit ?? 's',
    durationAmount: partial.durationAmount ?? '',
    durationUnit: partial.durationUnit ?? 's',
    volume: partial.volume ?? '100',
    pan: partial.pan ?? '0',
    temp: partial.temp ?? false,
  };
}

export function isOscillatorType(value: unknown): value is OscillatorTypeName {
  return typeof value === 'string' && (OSCILLATOR_TYPES as readonly string[]).includes(value);
}

export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let trimmed = value.trim();
  if (trimmed.includes(',') && !trimmed.includes('.')) trimmed = trimmed.replace(',', '.');
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function frequencyError(entry: ToneEntry): string | null {
  const value = parseNumber(entry.frequency);
  if (value == null || value <= 0) return 'Enter a frequency above 0 Hz.';
  if (value > MAX_FREQUENCY) return 'Frequency must be 24000 Hz or below.';
  return null;
}

export function delayError(entry: ToneEntry): string | null {
  if (entry.delayAmount.trim() === '') return null;
  const value = parseNumber(entry.delayAmount);
  if (value == null || value < 0) return 'Delay must be zero or more.';
  return null;
}

export function durationError(entry: ToneEntry): string | null {
  if (entry.durationAmount.trim() === '') return null;
  const value = parseNumber(entry.durationAmount);
  if (value == null || value < 0) return 'Duration must be zero or more.';
  return null;
}

export function volumeError(entry: ToneEntry): string | null {
  const value = parseNumber(entry.volume);
  if (value == null || value < 0 || value > 100) return 'Volume must be from 0 to 100.';
  return null;
}

export function panError(entry: ToneEntry): string | null {
  const value = parseNumber(entry.pan);
  if (value == null || value < -1 || value > 1) return 'Pan must be from -1 to 1.';
  return null;
}

export function entryIsValid(entry: ToneEntry): boolean {
  return (
    frequencyError(entry) == null &&
    delayError(entry) == null &&
    durationError(entry) == null &&
    volumeError(entry) == null &&
    panError(entry) == null &&
    isOscillatorType(entry.oscillationType) &&
    isTimeUnit(entry.delayUnit) &&
    isTimeUnit(entry.durationUnit)
  );
}

export function canPlayEntries(entries: readonly ToneEntry[]): boolean {
  const committed = entries.filter((entry) => !entry.temp);
  return committed.length > 0 && committed.every(entryIsValid);
}

export function delaySeconds(entry: ToneEntry): number {
  const value = parseNumber(entry.delayAmount);
  if (value == null || value < 0) return 0;
  return value * timeUnitSeconds(entry.delayUnit);
}

/** Null means the tone holds until playback stops. Zero does too. */
export function durationSeconds(entry: ToneEntry): number | null {
  const value = parseNumber(entry.durationAmount);
  if (value == null || value <= 0) return null;
  return value * timeUnitSeconds(entry.durationUnit);
}

export function clampField(value: string, min: number, max: number, fallback: string): string {
  const parsed = parseNumber(value);
  if (parsed == null) return fallback;
  return String(clamp(parsed, min, max));
}
