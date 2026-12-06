import { clamp } from '@/app/lib/math';

describe('clamp', () => {
  it('keeps a value inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-2, 0, 10)).toBe(0);
    expect(clamp(12, 0, 10)).toBe(10);
  });

  it('keeps zero when zero is in range', () => {
    expect(clamp(0, 0, 100)).toBe(0);
    expect(clamp(0, -1, 1)).toBe(0);
  });
});
