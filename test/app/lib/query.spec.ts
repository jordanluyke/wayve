import { createToneEntry } from '@/app/lib/tone';
import { parseToneLink, toneShareUrl } from '@/app/lib/query';

const README_LINK = '?entries=[{"frequency":528},{"frequency":531}]&start=true';

describe('parseToneLink', () => {
  it('reads the frequency link from the original readme', () => {
    const parsed = parseToneLink(README_LINK);
    expect(parsed).not.toBeNull();
    expect(parsed && 'entries' in parsed && parsed.entries.map((entry) => entry.frequency)).toEqual(
      ['528', '531'],
    );
    expect(parsed && 'start' in parsed && parsed.start).toBe(true);
  });

  it('keeps waveform, timing, volume, and pan when they are present', () => {
    const parsed = parseToneLink(
      '?entries=' +
        encodeURIComponent(
          JSON.stringify([
            {
              frequency: 440,
              oscillationType: 'square',
              delayAmount: 250,
              delayUnit: 'ms',
              durationAmount: 2,
              durationUnit: 's',
              volume: 0,
              pan: -0.5,
            },
          ]),
        ),
    );
    const entry = parsed && 'entries' in parsed ? parsed.entries[0] : null;
    expect(entry).toMatchObject({
      frequency: '440',
      oscillationType: 'square',
      delayAmount: '250',
      delayUnit: 'ms',
      durationAmount: '2',
      durationUnit: 's',
      volume: '0',
      pan: '-0.5',
      temp: false,
    });
  });

  it('falls back when a unit or waveform is unknown', () => {
    const parsed = parseToneLink(
      '?entries=' +
        encodeURIComponent(
          JSON.stringify([{ frequency: 440, oscillationType: 'noise', delayUnit: 'fortnight' }]),
        ),
    );
    const entry = parsed && 'entries' in parsed ? parsed.entries[0] : null;
    expect(entry?.oscillationType).toBe('sine');
    expect(entry?.delayUnit).toBe('s');
  });

  it('returns null when the link has no entries param', () => {
    expect(parseToneLink('')).toBeNull();
    expect(parseToneLink('?start=true')).toBeNull();
  });

  it('reports a bad payload instead of throwing', () => {
    expect(parseToneLink('?entries=not-json')).toEqual({
      error: "This link's tones could not be read.",
    });
    expect(parseToneLink('?entries=' + encodeURIComponent('{"frequency":440}'))).toEqual({
      error: "This link's tones could not be read.",
    });
  });

  it('does not treat start as automatic unless the value is true', () => {
    const parsed = parseToneLink(
      '?entries=' + encodeURIComponent('[{"frequency":440}]') + '&start=false',
    );
    expect(parsed && 'start' in parsed && parsed.start).toBe(false);
  });
});

describe('toneShareUrl', () => {
  it('round-trips committed tones and drops the blank row', () => {
    const entries = [
      createToneEntry({ frequency: '528' }),
      createToneEntry({
        frequency: '440',
        oscillationType: 'triangle',
        delayAmount: '250',
        delayUnit: 'ms',
        durationAmount: '1',
        durationUnit: 's',
        volume: '40',
        pan: '0.5',
      }),
      createToneEntry({ temp: true }),
    ];
    const url = toneShareUrl('https://wayve.jordanluyke.com/path', entries);
    const parsed = parseToneLink(new URL(url).search);
    expect(parsed && 'start' in parsed && parsed.start).toBe(true);
    expect(parsed && 'entries' in parsed && parsed.entries).toMatchObject([
      { frequency: '528', oscillationType: 'sine', volume: '100', pan: '0' },
      {
        frequency: '440',
        oscillationType: 'triangle',
        delayAmount: '250',
        delayUnit: 'ms',
        durationAmount: '1',
        volume: '40',
        pan: '0.5',
      },
    ]);
  });
});
