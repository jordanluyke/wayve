import { formatElapsed, timeUnitSeconds } from '@/app/lib/time';

describe('time units', () => {
  it('converts the units shown in the editor', () => {
    expect(timeUnitSeconds('ms')).toBe(0.001);
    expect(timeUnitSeconds('s')).toBe(1);
    expect(timeUnitSeconds('m')).toBe(60);
    expect(timeUnitSeconds('h')).toBe(3600);
  });
});

describe('formatElapsed', () => {
  it('formats hours, minutes, and seconds', () => {
    expect(formatElapsed(0)).toBe('00:00:00');
    expect(formatElapsed(1000)).toBe('00:00:01');
    expect(formatElapsed(3661000)).toBe('01:01:01');
  });

  it('keeps hours past a day instead of wrapping', () => {
    expect(formatElapsed(90_061_000)).toBe('25:01:01');
  });

  it('floors partial seconds and ignores negatives', () => {
    expect(formatElapsed(1999)).toBe('00:00:01');
    expect(formatElapsed(-50)).toBe('00:00:00');
  });
});
