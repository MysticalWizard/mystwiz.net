// Trains on a drawn track, as keyframes: a transform for every corner, which the browser can
// animate on its own, without running a script or laying out the page every frame.

export type Point = readonly [x: number, y: number];

/** How far along the track (0 to 1) the train is at which part of the loop's time (0 to 1). */
export type Timing = readonly (readonly [distance: number, time: number])[];

export interface TrackKeyframe {
  offset: number;
  transform: string;
}

const STEADY: Timing = [
  [0, 0],
  [1, 1],
];

const round = (n: number, digits: number) => Number(n.toFixed(digits)) + 0;

/** The straights between the track's corners, with where each one starts along the track. */
function straights(track: readonly Point[]) {
  let start = 0;
  return track.slice(1).map((to, i) => {
    const from = track[i];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const angle =
      (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
    const straight = { from, to, start, length, angle };
    start += length;
    return straight;
  });
}

export function trackLength(track: readonly Point[]): number {
  return straights(track).reduce((sum, { length }) => sum + length, 0);
}

/**
 * Keyframes for a train that runs the track from end to end, facing the way it goes. It turns on
 * the spot at a corner, which takes two keyframes at the same offset.
 */
export function trackKeyframes(
  track: readonly Point[],
  timing: Timing = STEADY,
): TrackKeyframe[] {
  const total = trackLength(track);
  const timeAt = (distance: number) => {
    const next = Math.max(
      1,
      timing.findIndex(([d]) => d >= distance),
    );
    const [d0, t0] = timing[next - 1];
    const [d1, t1] = timing[next];
    return t0 + ((distance - d0) / (d1 - d0)) * (t1 - t0);
  };

  return straights(track).flatMap(({ from, to, start, length, angle }) => {
    const first = start / total;
    const last = Math.min(1, (start + length) / total);
    const between = timing
      .map(([distance]) => distance)
      .filter((distance) => distance > first && distance < last);
    return [first, ...between, last].map((distance) => {
      const k = (distance - first) / (last - first);
      const x = round(from[0] + (to[0] - from[0]) * k, 2);
      const y = round(from[1] + (to[1] - from[1]) * k, 2);
      return {
        offset: round(timeAt(distance), 4),
        transform: `translate(${x}px, ${y}px) rotate(${round(angle, 2)}deg)`,
      };
    });
  });
}
