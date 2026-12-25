// Adaptive difficulty (docs/game-spec.md → Adaptive difficulty).
import { describe, expect, it } from 'vitest';
import { newState, step, type Input } from '../src/bike/physics';
import { TUNING } from '../src/bike/tuning';
import { createDifficulty, DIFFICULTY_KEY, DROP, RISE, shownLevel, START_LEVEL, tuningAt } from '../src/difficulty';
import { createPilot, DT, lapDone } from '../src/pilot';
import { bakeTrack } from '../src/track/bake';
import { TRACKS } from '../src/track/tracks';

const fake = (value: string | null = null) => {
  const data = new Map<string, string>(value === null ? [] : [[DIFFICULTY_KEY, value]]);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as unknown as Storage;
};
const at = (laps: number, lastCP: number, respawns = 0) => ({ laps, lastCP, respawns });

it('level 0 is the locked handling, and full steer holds the same turns at every level', () => {
  expect(tuningAt(0)).toEqual(TUNING);
  for (const l of [0.3, 1]) expect(tuningAt(l).steerRate * tuningAt(l).steerResponse).toBeCloseTo(TUNING.steerRate * TUNING.steerResponse);
  expect([shownLevel(0), shownLevel(1)]).toEqual([1, 10]);
});

it('climbs over a clean Lap, falls on a respawn, and the Checkpoint after one earns nothing', () => {
  const d = createDifficulty(null, 'a');
  for (const [laps, cp] of [[0, 0], [0, 1], [0, 1], [1, 0]]) d.step(at(laps, cp), 2);
  expect(d.level).toBeCloseTo(START_LEVEL + RISE);
  d.step(at(1, 0, 1), 2); d.step(at(1, 0, 1), 2);
  expect(d.level).toBeCloseTo(START_LEVEL + RISE - DROP);
  d.step(at(1, 1, 1), 2);
  expect(d.level).toBeCloseTo(START_LEVEL + RISE - DROP);
  d.step(at(2, 0, 1), 2);
  expect(d.level).toBeCloseTo(START_LEVEL + RISE * 1.5 - DROP);
});

it('stays between 0 and 1', () => {
  const d = createDifficulty(null, 'a');
  d.step(at(0, 0, 50), 2);
  expect(d.level).toBe(0);
  d.start('a');
  for (let k = 1; k < 50; k++) d.step(at(k, 0), 1);
  expect(d.level).toBe(1);
});

it('keeps a level per Track, across runs and reloads', () => {
  const s = fake(), d = createDifficulty(s, 'a');
  d.step(at(1, 0), 1); d.start('b');
  expect(d.level).toBe(START_LEVEL);
  d.step(at(0, 0, 1), 1);
  const again = createDifficulty(s, 'a');
  expect(again.level).toBeCloseTo(START_LEVEL + RISE);
  again.start('b');
  expect(again.level).toBeCloseTo(START_LEVEL - DROP);
});

it('survives storage that is garbage or blocked', () => {
  for (const v of ['{', '[1]', '5', '{"a":"x"}', '{"a":null}']) expect(createDifficulty(fake(v), 'a').level).toBe(START_LEVEL);
  expect(createDifficulty(fake('{"a":7,"b":"x"}'), 'a').level).toBe(1);
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } } as unknown as Storage;
  const d = createDifficulty(blocked, 'a');
  d.step(at(1, 0), 1);
  expect(d.level).toBeCloseTo(START_LEVEL + RISE);
});

describe.each(TRACKS)('$name at the hardest difficulty', track => {
  const T = bakeTrack(track);
  const lap = (level: number, late: boolean) => {
    const P = tuningAt(level), { pilot } = createPilot(T, P), st = newState(T), steers: number[] = [], msgs: string[] = [];
    for (let i = 0; i < 100 / DT && !lapDone(st); i++) {
      const inp: Input = pilot(st, track.pilot), n = st.respawns;
      if (late) { // a poor keyboard rider: on/off steering, a quarter of a second behind
        const x = st.d + 0.15 * st.latVel;
        steers.push(Math.abs(x) < 1.2 ? 0 : -Math.sign(x));
        if (st.mode === 'track') inp.steer = steers[i - 30] ?? 0;
      }
      step(st, inp, P, T, DT);
      if (st.respawns > n) msgs.push(st.msg);
    }
    return { st, msgs };
  };
  it('still rides clean, as fast as with the most help', () => {
    const hard = lap(1, false);
    expect(hard.msgs).toEqual([]);
    expect(hard.st.lastLap!).toBeLessThan(lap(0, false).st.lastLap! + 0.5);
  });
  it('punishes late steering more than with the most help', () => {
    expect(lap(1, true).st.respawns).toBeGreaterThan(lap(0, true).st.respawns);
  });
});
