import { createToneEntry, isOscillatorType, parseNumber, type ToneEntry } from '@/app/lib/tone';
import { isTimeUnit } from '@/app/lib/time';

const LINK_ERROR = "This link's tones could not be read.";

export interface ParsedToneLink {
  entries: ToneEntry[];
  start: boolean;
}

export function parseToneLink(search: string): ParsedToneLink | { error: string } | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (!params.has('entries')) return null;
  const raw = params.get('entries');
  if (raw == null || raw.trim() === '') return { error: LINK_ERROR };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { error: LINK_ERROR };
    return {
      entries: parsed.flatMap((item) => {
        const entry = toneFromUnknown(item);
        return entry == null ? [] : [entry];
      }),
      start: params.get('start') === 'true',
    };
  } catch {
    return { error: LINK_ERROR };
  }
}

export function serializeEntry(entry: ToneEntry): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  const frequency = parseNumber(entry.frequency);
  out['frequency'] = frequency ?? entry.frequency;
  if (entry.oscillationType !== 'sine') out['oscillationType'] = entry.oscillationType;
  const delay = parseNumber(entry.delayAmount);
  if (delay != null && delay !== 0) {
    out['delayAmount'] = delay;
    if (entry.delayUnit !== 's') out['delayUnit'] = entry.delayUnit;
  }
  const duration = parseNumber(entry.durationAmount);
  if (duration != null && duration !== 0) {
    out['durationAmount'] = duration;
    if (entry.durationUnit !== 's') out['durationUnit'] = entry.durationUnit;
  }
  const volume = parseNumber(entry.volume);
  if (volume != null && volume !== 100) out['volume'] = volume;
  const pan = parseNumber(entry.pan);
  if (pan != null && pan !== 0) out['pan'] = pan;
  return out;
}

export function toneShareUrl(href: string, entries: readonly ToneEntry[]): string {
  const url = new URL(href);
  url.hash = '';
  const params = new URLSearchParams();
  params.set('entries', JSON.stringify(entries.filter((entry) => !entry.temp).map(serializeEntry)));
  params.set('start', 'true');
  url.search = params.toString();
  return url.toString();
}

function toneFromUnknown(value: unknown): ToneEntry | null {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return createToneEntry({
    frequency: amountString(record['frequency']),
    oscillationType: isOscillatorType(record['oscillationType'])
      ? record['oscillationType']
      : 'sine',
    delayAmount: amountString(record['delayAmount']),
    delayUnit: isTimeUnit(record['delayUnit']) ? record['delayUnit'] : 's',
    durationAmount: amountString(record['durationAmount']),
    durationUnit: isTimeUnit(record['durationUnit']) ? record['durationUnit'] : 's',
    volume: amountString(record['volume'], '100'),
    pan: amountString(record['pan'], '0'),
    temp: false,
  });
}

function amountString(value: unknown, fallback = ''): string {
  if (value == null || value === '') return fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return value.trim();
  return fallback;
}
