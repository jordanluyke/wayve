export const TIME_UNITS = [
  { id: 'ms', label: 'ms', seconds: 0.001 },
  { id: 's', label: 'sec', seconds: 1 },
  { id: 'm', label: 'min', seconds: 60 },
  { id: 'h', label: 'hour', seconds: 3600 },
] as const;

export type TimeUnitId = (typeof TIME_UNITS)[number]['id'];

const SECONDS: Record<TimeUnitId, number> = {
  ms: 0.001,
  s: 1,
  m: 60,
  h: 3600,
};

export function isTimeUnit(value: unknown): value is TimeUnitId {
  return value === 'ms' || value === 's' || value === 'm' || value === 'h';
}

export function timeUnitSeconds(unit: TimeUnitId): number {
  return SECONDS[unit];
}

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}
