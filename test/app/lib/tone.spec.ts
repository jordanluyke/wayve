import {
  canPlayEntries,
  clampField,
  createToneEntry,
  delaySeconds,
  durationSeconds,
  entryIsValid,
  parseNumber,
} from '@/app/lib/tone';

describe('parseNumber', () => {
  it('accepts numbers and trims strings', () => {
    expect(parseNumber(440)).toBe(440);
    expect(parseNumber(' 12.5 ')).toBe(12.5);
  });

  it('treats a single comma as a decimal separator', () => {
    expect(parseNumber('440,5')).toBe(440.5);
  });

  it('rejects empty and non-numeric text', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('12abc')).toBeNull();
    expect(parseNumber(Number.NaN)).toBeNull();
  });
});

describe('tone validation', () => {
  it('requires a positive frequency on a committed row', () => {
    expect(entryIsValid(createToneEntry({ frequency: '' }))).toBe(false);
    expect(entryIsValid(createToneEntry({ frequency: '-1' }))).toBe(false);
    expect(entryIsValid(createToneEntry({ frequency: '0' }))).toBe(false);
    expect(entryIsValid(createToneEntry({ frequency: '440' }))).toBe(true);
  });

  it('keeps volume 0 and pan 0', () => {
    const entry = createToneEntry({ frequency: '440', volume: '0', pan: '0' });
    expect(entryIsValid(entry)).toBe(true);
    expect(clampField('0', 0, 100, '100')).toBe('0');
    expect(clampField('', 0, 100, '100')).toBe('100');
    expect(clampField('140', 0, 100, '100')).toBe('100');
    expect(clampField('-2', -1, 1, '0')).toBe('-1');
  });

  it('allows an empty delay or duration and rejects negatives', () => {
    expect(
      entryIsValid(createToneEntry({ frequency: '440', delayAmount: '', durationAmount: '' })),
    ).toBe(true);
    expect(entryIsValid(createToneEntry({ frequency: '440', delayAmount: '-1' }))).toBe(false);
    expect(durationSeconds(createToneEntry({ durationAmount: '' }))).toBeNull();
    expect(durationSeconds(createToneEntry({ durationAmount: '0' }))).toBeNull();
    expect(delaySeconds(createToneEntry({ delayAmount: '500', delayUnit: 'ms' }))).toBe(0.5);
    expect(durationSeconds(createToneEntry({ durationAmount: '2', durationUnit: 'm' }))).toBe(120);
  });

  it('ignores the blank row when deciding if playback can start', () => {
    const temp = createToneEntry({ temp: true });
    const ready = createToneEntry({ frequency: '528' });
    expect(canPlayEntries([temp])).toBe(false);
    expect(canPlayEntries([ready, temp])).toBe(true);
    expect(canPlayEntries([createToneEntry({ frequency: '' }), temp])).toBe(false);
  });
});
