// Derezz wave (docs/game-spec.md → Derezz wave): its pace, how a run ends, and its top 5.
import { describe, expect, it } from 'vitest';
import { launchAtGo, newState } from '../src/bike/physics';
import { ROCKET_WINDOW, TUNING } from '../src/bike/tuning';
import { stepWith } from '../src/mutators';
import { createPilot, DT } from '../src/pilot';
import { bakeTrack } from '../src/track/bake';
import { TRACKS } from '../src/track/tracks';
import { createWave, loadWave, rankWave, saveWave, WAVE_DELAY, WAVE_GAIN, WAVE_KEY, WAVE_LEAD, WAVE_PACE } from '../src/wave';

const L = 1000, V = 50, LAP = L / V; // a Pilot averaging 50 m/s
type Mode = 'track' | 'air';
// Rides at a steady speed for t seconds, or until the run ends.
function rider() {
  const wave = createWave(L, LAP); let pos = 0;
  const ride = (speed: number, t: number, mode: Mode = 'track') => {
    for (let i = 0; i < Math.round(t / DT); i++) {
      pos += speed * DT;
      const end = wave.step({ mode, s: ((pos % L) + L) % L, respawns: 0 }, DT);
      if (end) return end;
    }
    return null;
  };
  return { wave, ride };
}

describe('the wave', () => {
  it('waits, then rides at its share of the Pilot’s average speed', () => {
    const { wave, ride } = rider();
    ride(V, WAVE_DELAY - DT); expect(wave.at).toBe(0);
    ride(V, 4); expect(wave.at).toBeCloseTo(WAVE_PACE * V * 4, 0);
  });
  it('speeds up with each Lap survived', () => {
    const { wave, ride } = rider();
    ride(V, LAP * 2 + 1); expect(wave.laps).toBe(2);
    const from = wave.at; ride(0, 2); // stopped, so the lead cap doesn't drag it along
    expect(wave.at - from).toBeCloseTo((WAVE_PACE + 2 * WAVE_GAIN) * V * 2, 0);
  });
  it('is never further behind than its lead', () => {
    const { wave, ride } = rider();
    ride(200, 30); expect(wave.behind).toBeCloseTo(WAVE_LEAD, 5);
  });
  it('catches a Bike that stops, but only once it has left', () => {
    const { wave, ride } = rider();
    expect(ride(V, 3)).toBeNull();
    expect(ride(0, 60)).toBe('caught');
    expect(wave.dist).toBeCloseTo(150, 0);
    expect(wave.time).toBeCloseTo(WAVE_DELAY + 150 / (WAVE_PACE * V), 0);
  });
  it("can't catch in flight; landing is judged", () => {
    const { ride } = rider();
    ride(V, 3);
    expect(ride(0, 30, 'air')).toBeNull();
    expect(ride(0, DT)).toBe('caught');
  });
  it('one life: any respawn ends the run at the distance before it', () => {
    const { wave, ride } = rider();
    ride(V, 10);
    expect(wave.step({ mode: 'track', s: 20, respawns: 1 }, DT)).toBe('crashed');
    expect(wave.dist).toBeCloseTo(500, 0);
  });
  it('rolling back over the start line is no Lap gained', () => {
    const { wave, ride } = rider();
    ride(-5, 2); expect(wave.dist).toBe(0);
    ride(5, 1); expect(wave.laps).toBe(0);
  });
});

it.each(TRACKS)('$name: the Pilot survives a few Laps, then is caught', track => {
  const T = bakeTrack(track), st = newState(T), { pilot } = createPilot(T), wave = createWave(T.L, track.pilotTimes[1]);
  launchAtGo(st, ROCKET_WINDOW / 2);
  let end = null;
  for (let i = 0; i < 1200 / DT && !end; i++) { stepWith(null, st, pilot(st, track.pilot), TUNING, T, DT); end = wave.step(st, DT); }
  expect(end).toBe('caught');
  expect(wave.laps).toBeGreaterThanOrEqual(3);
  expect(wave.laps).toBeLessThanOrEqual(12);
}, 20000);

describe('its top 5', () => {
  const store = (v: string | null) => { const m = { v }; return { m, getItem: () => m.v, setItem: (_: string, x: string) => { m.v = x; } } as unknown as Storage & { m: { v: string } }; };
  const at = (dist: number) => ({ dist, date: 1 });
  it('ranks furthest first, an equal distance below, five at most', () => {
    const top = [at(500), at(400), at(300), at(200), at(100)];
    expect(rankWave(top, 400, 2)).toMatchObject({ rank: 3, scores: { length: 5 } });
    expect(rankWave(top, 100, 2).rank).toBeNull();
    expect(rankWave([], 0, 2)).toEqual({ scores: [], rank: null });
  });
  it('comes back from storage; garbage and blocked storage read as none', () => {
    const s = store(null);
    saveWave(s, { allround: [at(500)] });
    expect(WAVE_KEY).toBe('neon-racer.wave.v1');
    expect(loadWave(s)).toEqual({ allround: [at(500)] });
    for (const bad of [null, '{', '[]', '7', '{"a":3}']) expect(loadWave(store(bad)), `${bad}`).toEqual({});
    expect(loadWave(store('{"a":[{"dist":"x"},null,{"dist":5,"date":1}]}'))).toEqual({ a: [at(5)] });
    const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } } as unknown as Storage;
    expect(loadWave(blocked)).toEqual({}); expect(() => saveWave(blocked, {})).not.toThrow(); expect(loadWave(null)).toEqual({});
  });
});
