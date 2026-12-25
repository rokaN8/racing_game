// Mutators (docs/game-spec.md → Mutators): every one can be ridden clean on every Track, and none touches normal scores.
import { describe, expect, it } from 'vitest';
import { launchAtGo, newState, respawn, step } from '../src/bike/physics';
import { TUNING, ROCKET_WINDOW } from '../src/bike/tuning';
import { tuningAt } from '../src/difficulty';
import { createGhost, pilotRun } from '../src/ghost';
import { mutated, MUTATOR_IDS, MUTATORS, stepMutator, stepWith, type MutatorId } from '../src/mutators';
import { createPilot, DT, NONE } from '../src/pilot';
import { bakeTrack } from '../src/track/bake';
import { TRACKS } from '../src/track/tracks';

const full = { ...NONE, throttle: 1 };
const RIDDEN = MUTATOR_IDS.filter(id => id !== 'blackout'); // looks only: physics sees no difference

describe.each(TRACKS)('$name', track => {
  const baked = bakeTrack(track);
  // [difficulty level, Laps]: the most help over two Laps, so the line is crossed at speed, and the least over one
  it.each(RIDDEN.flatMap(id => [[id, 0, 2], [id, 1, 1]] as const))('%s: the Pilot rides clean at difficulty %i', (id, level, laps) => {
    const T = { ...baked, halfWidth: baked.halfWidth * (MUTATORS[id].width ?? 1) }, P = tuningAt(level);
    const { pilot } = createPilot(T, mutated(P, id)), o = { ...track.pilot, ...MUTATORS[id].pilot }, st = newState(T);
    launchAtGo(st, ROCKET_WINDOW / 2);
    for (let i = 0; i < 90 * laps / DT && st.laps < laps && !st.respawns; i++) stepWith(id, st, pilot(st, o), P, T, DT);
    expect(st.respawns, st.msg).toBe(0);
    expect(st.laps).toBe(laps);
  });
});

describe('stepWith', () => {
  const T = bakeTrack(TRACKS[0]);
  it('with none on is a plain step', () => {
    const a = newState(T), b = newState(T);
    for (let i = 0; i < 300; i++) { stepWith(null, a, full, TUNING, T, DT); step(b, full, TUNING, T, DT); }
    expect(a).toEqual(b);
  });
  it('Always Boost never runs out, comes back after a respawn, and leaves the button dead', () => {
    const st = newState(T), hold = { ...full, boost: true };
    for (let i = 0; i < 3 / DT; i++) stepWith('boost', st, hold, TUNING, T, DT);
    expect(st.speed).toBeGreaterThan(TUNING.topSpeed + 10);
    expect(st.boostCD).toBeLessThanOrEqual(0);
    respawn(st, T, TUNING, 'test');
    expect(st.boostT).toBe(0);
    stepWith('boost', st, hold, TUNING, T, DT);
    expect(st.boostT).toBe(Infinity);
  });
});

it('Track select steps through Off and every Mutator, and wraps', () => {
  let id: MutatorId | null = null; const seen = [];
  do { id = stepMutator(id, 1); seen.push(id); } while (id);
  expect(seen).toEqual([...MUTATOR_IDS, null]);
  expect(stepMutator(null, -1)).toBe(MUTATOR_IDS.at(-1));
});

it("a Mutator's Ghost and scores keep to their own key, and its Pilot Ghost rides with it on", () => {
  const kept = new Map<string, string>(), T = bakeTrack(TRACKS[0]);
  const s = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as unknown as Storage;
  const g = createGhost(s, { id: 'allround.moon', L: T.L, cpS: T.cpS }), st = newState(T), { pilot } = createPilot(T, mutated(TUNING, 'moon'));
  while (!st.laps) { stepWith('moon', st, pilot(st, { airControl: true }), TUNING, T, DT); g.record(st); }
  expect([...kept.keys()]).toEqual(['neon-racer.track.allround.moon.v1']);
  expect(createGhost(s, { id: 'allround', L: T.L, cpS: T.cpS }).scores).toEqual([]);
  const time = (id: MutatorId | null) => { const run = pilotRun(T, TRACKS[0].pilot, 1, id); for (;;) { const r = run.next(); if (r.done) return r.value.dist!.at(-1)!; } };
  expect(time('boost')).toBeLessThan(time(null) - 5);
});
