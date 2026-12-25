// Sleighride's own Lap checks (shared checks for every Track live in test/track.test.ts), and its Christmas dressing.
import { describe, expect, it } from 'vitest';
import { bakeTrack } from '../../src/track/bake';
import { sleighride } from '../../src/track/tracks/festive';
import { newState, type BikeState } from '../../src/bike/physics';
import { TUNING } from '../../src/bike/tuning';
import { createPilot, type Pilot } from '../../src/pilot';
import { stepEvents } from '../../src/audio/songs';
import { placeProps, wrap } from '../../src/render/dressing';
import { clear } from '../../src/render/scenery';

const T = bakeTrack(sleighride);
const { gaps, ride } = createPilot(T);
const LINED_UP: Pilot = { airControl: true }; // a player lining up each landing

// Leave a Gap's lip at `speed` (Boosting, so speeds over topSpeed hold) and see how it ends.
const jump = (g: number, speed: number) => {
  const st = newState(T);
  Object.assign(st, { s: gaps[g][0] - 1, speed, boostT: speed > TUNING.topSpeed ? 99 : 0 });
  return ride(st, LINED_UP, s => s.respawns > 0 || (s.mode === 'track' && s.s > gaps[g][1] + 5)).at(-1)!;
};

describe('Sleighride', () => {
  it('has 3 Gaps, 3 Loops, 2 Tunnels, a Boost pad and 6 Checkpoints', () => {
    expect(gaps).toHaveLength(3);
    expect(T.up.filter((u, i) => u.y < -0.9 && (i === 0 || T.up[i - 1].y >= -0.9))).toHaveLength(3);
    expect(T.tunnels).toHaveLength(2);
    expect(T.pads).toHaveLength(1);
    expect(T.cpS).toHaveLength(6);
  });

  it.each([0, 1, 2])('Gap %i respawns at 35 m/s and lands at 45, 55, 65 and 75 m/s', g => {
    expect(jump(g, 35).kind).toBe('respawn');
    for (const v of [45, 55, 65, 75]) {
      const end = jump(g, v);
      expect(end.kind, `${v} m/s: ${end.msg}`).toBe('land');
    }
  });

  it.each([['no Boost', {}], ['Boost at the Gaps', { boost: true }], ['Boost on every straight', { boostStraights: true }]] as const)(
    'a full-throttle Lap with %s is clean, never braking, and leaves every lip at 76 m/s or less', (_, o) => {
      const st = newState(T);
      let was = st.mode, lips = 0;
      const events = ride(st, { ...LINED_UP, ...o }, (s: BikeState) => {
        if (was === 'track' && s.mode === 'air') { lips++; expect(s.vel.length()).toBeLessThanOrEqual(76); }
        was = s.mode;
        return s.laps > 0;
      });
      expect(events.filter(e => e.kind === 'respawn')).toEqual([]);
      expect(lips).toBe(3);
      expect(st.lastLap!).toBeGreaterThan(55);
      expect(st.lastLap!).toBeLessThan(70);
    });

  it('plays the tune of Jingle Bells, the chorus from bar 17', () => {
    const tune = (bar: number) => Array.from({ length: 16 }, (_, s) => stepEvents(sleighride.song, bar * 16 + s))
      .flat().flatMap(n => (n.voice === 'tune' ? [n.midi] : []));
    expect(tune(16)).toEqual([76, 76, 76]);     // jin-gle bells
    expect(tune(18)).toEqual([76, 79, 72, 74]); // jin-gle all the
    expect(tune(32)).toEqual(tune(0));          // loops
  });
});

describe('Christmas dressing', () => {
  it('stands plenty of firs, every one clear of the Track', () => {
    const firs = placeProps(T);
    expect(firs.length).toBeGreaterThan(30);
    for (const f of firs) expect(clear(T, f.x, f.z, f.r, T.minY - 2 + f.h)).toBe(true);
  });

  it('keeps every snowflake in the box round the camera', () => {
    for (const cam of [-900, 0, 512.5]) for (const b of [-1e4, 0, 69, 140]) expect(Math.abs(wrap(b, cam) - cam)).toBeLessThanOrEqual(70);
  });
});
