import { describe, expect, it } from 'vitest';
import { trackKeyframes, trackLength } from './track';

describe('track', () => {
  it('measures the track along its corners', () => {
    expect(
      trackLength([
        [0, 0],
        [30, 0],
        [60, 40],
      ]),
    ).toBe(80);
  });

  it('turns the train on the spot at a corner', () => {
    expect(
      trackKeyframes([
        [0, 100],
        [100, 100],
        [100, 0],
      ]),
    ).toEqual([
      { offset: 0, transform: 'translate(0px, 100px) rotate(0deg)' },
      { offset: 0.5, transform: 'translate(100px, 100px) rotate(0deg)' },
      { offset: 0.5, transform: 'translate(100px, 100px) rotate(-90deg)' },
      { offset: 1, transform: 'translate(100px, 0px) rotate(-90deg)' },
    ]);
  });

  it('follows a speed curve, and still reaches the corners on time', () => {
    // Half the time goes to the first quarter of the track; the corner is halfway along.
    const frames = trackKeyframes(
      [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
      [
        [0, 0],
        [0.25, 0.5],
        [1, 1],
      ],
    );
    expect(frames.map((f) => f.offset)).toEqual([0, 0.5, 0.6667, 0.6667, 1]);
    expect(frames[1].transform).toBe('translate(50px, 0px) rotate(0deg)');
    expect(frames[2].transform).toBe('translate(100px, 0px) rotate(0deg)');
    expect(frames[3].transform).toBe('translate(100px, 0px) rotate(90deg)');
  });
});
