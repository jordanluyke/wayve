import { createToneEntry } from '@/app/lib/tone';
import {
  alignPlan,
  envelopeEvents,
  playbackShift,
  planVoice,
  releaseEvents,
  SCHEDULE_LOOKAHEAD,
  shiftPlan,
  voiceGain,
  VOICE_HEADROOM,
} from '@/app/lib/schedule';

const now = 10;

function eventsStayPositive(events: { op: string; value: number; time: number }[]) {
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (event.op === 'exp') expect(event.value).toBeGreaterThan(0);
    if (i > 0) expect(event.time).toBeGreaterThanOrEqual(events[i - 1].time);
  }
}

describe('voiceGain', () => {
  it('leaves headroom at full volume and stays silent at zero', () => {
    expect(voiceGain(100)).toBe(VOICE_HEADROOM);
    expect(voiceGain(50)).toBeCloseTo(0.0625);
    expect(voiceGain(0)).toBe(0);
  });
});

describe('planVoice', () => {
  it('schedules delay and duration on the audio clock', () => {
    const plan = planVoice(
      now,
      48000,
      createToneEntry({
        frequency: '440',
        delayAmount: '500',
        delayUnit: 'ms',
        durationAmount: '2',
        durationUnit: 's',
        pan: '-0.25',
      }),
    );
    expect(plan).not.toBeNull();
    expect(plan?.startAt).toBeCloseTo(10.5);
    expect(plan?.stopAt).toBeCloseTo(12.5);
    expect(plan?.pan).toBe(-0.25);
    expect(plan && plan.attackEnd <= (plan.releaseAt ?? 0)).toBe(true);
    expect(plan && (plan.releaseAt ?? 0) <= (plan.stopAt ?? 0)).toBe(true);
  });

  it('holds a tone open when duration is empty', () => {
    const plan = planVoice(now, 48000, createToneEntry({ frequency: '440' }));
    expect(plan?.stopAt).toBeNull();
    expect(plan?.releaseAt).toBeNull();
  });

  it('clamps a tone to Nyquist', () => {
    const plan = planVoice(now, 8000, createToneEntry({ frequency: '20000' }));
    expect(plan?.frequency).toBe(4000);
  });

  it('keeps a short duration ordered', () => {
    const plan = planVoice(
      now,
      48000,
      createToneEntry({ frequency: '440', durationAmount: '10', durationUnit: 'ms' }),
    );
    expect(plan?.stopAt).toBeCloseTo(now + 0.01);
    expect(plan && plan.startAt < plan.attackEnd).toBe(true);
    expect(plan && plan.attackEnd <= (plan.releaseAt ?? 0)).toBe(true);
    expect(plan && (plan.releaseAt ?? 0) <= (plan.stopAt ?? 0)).toBe(true);
  });
});

describe('envelopes', () => {
  it('fades in and out without ramping through zero', () => {
    const plan = planVoice(
      now,
      48000,
      createToneEntry({ frequency: '440', durationAmount: '1', durationUnit: 's' }),
    );
    expect(plan).not.toBeNull();
    const events = envelopeEvents(plan!);
    eventsStayPositive(events);
    expect(events[0]).toMatchObject({ op: 'set', time: now });
    expect(events.at(-1)?.op).toBe('exp');
  });

  it('sets silence instead of an exponential ramp at volume 0', () => {
    const plan = planVoice(now, 48000, createToneEntry({ frequency: '440', volume: '0' }));
    expect(envelopeEvents(plan!)).toEqual([{ op: 'set', value: 0, time: now }]);
  });

  it('does not stop a tone before it was scheduled to start', () => {
    const release = releaseEvents(1, 5, 0.2);
    expect(release.stopAt).toBe(5);
    expect(release.events).toEqual([{ op: 'set', value: 0, time: 5 }]);
  });

  it('releases an audible tone over a short fade', () => {
    const release = releaseEvents(5, 1, 0.2);
    expect(release.stopAt).toBeGreaterThan(5);
    eventsStayPositive(release.events);
  });
});

describe('alignPlan', () => {
  it('shifts every timestamp when the start time is already past', () => {
    const plan = planVoice(
      now,
      48000,
      createToneEntry({ frequency: '440', durationAmount: '1', durationUnit: 's' }),
    )!;
    const aligned = alignPlan(plan, plan.startAt + 0.25);
    expect(aligned.startAt - plan.startAt).toBeCloseTo(0.25);
    expect((aligned.stopAt ?? 0) - (plan.stopAt ?? 0)).toBeCloseTo(0.25);
    expect(aligned.attackEnd - plan.attackEnd).toBeCloseTo(0.25);
  });

  it('leaves a future plan alone', () => {
    const plan = planVoice(now, 48000, createToneEntry({ frequency: '440', delayAmount: '1' }))!;
    expect(alignPlan(plan, now)).toBe(plan);
  });
});

describe('playbackShift', () => {
  it('moves the earliest tone past the lookahead and keeps later gaps', () => {
    const immediate = planVoice(now, 48000, createToneEntry({ frequency: '440' }))!;
    const delayed = planVoice(
      now,
      48000,
      createToneEntry({ frequency: '531', delayAmount: '250', delayUnit: 'ms' }),
    )!;
    const shift = playbackShift(now, [immediate, delayed]);
    expect(shift).toBeCloseTo(SCHEDULE_LOOKAHEAD);
    const shiftedImmediate = shiftPlan(immediate, shift);
    const shiftedDelayed = shiftPlan(delayed, shift);
    expect(shiftedImmediate.startAt).toBeCloseTo(now + SCHEDULE_LOOKAHEAD);
    expect(shiftedDelayed.startAt - shiftedImmediate.startAt).toBeCloseTo(0.25);
  });

  it('does not delay a tone that already starts after the lookahead', () => {
    const plan = planVoice(
      now,
      48000,
      createToneEntry({ frequency: '440', delayAmount: '1', durationAmount: '1' }),
    )!;
    expect(playbackShift(now, [plan])).toBe(0);
  });
});
