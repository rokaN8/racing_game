// Adaptive difficulty (docs/game-spec.md → Adaptive difficulty): how much the Bike's handling helps, per Track. A level
// of 0 is the locked TUNING, the most help; 1 the least. It climbs with every Checkpoint reached clean and falls with
// every respawn, and is kept in localStorage. Pure except for the guarded storage calls.
import { MathUtils } from 'three';
import type { BikeState } from './bike/physics';
import { HARDEST, TUNING, type Tuning } from './bike/tuning';

export const DIFFICULTY_KEY = 'neon-racer.difficulty.v1';
export const START_LEVEL = 0.3; // a Track never ridden
export const RISE = 0.1, DROP = 0.2; // per clean Lap (shared out over its Checkpoints); per respawn

const clamp = (v: number) => MathUtils.clamp(v, 0, 1);

export function tuningAt(level: number): Tuning {
  const steerResponse = MathUtils.lerp(TUNING.steerResponse, HARDEST.steerResponse, level);
  return {
    ...TUNING, steerResponse,
    steerRate: TUNING.steerRate * TUNING.steerResponse / steerResponse, // full steer holds the same turns at every level
    landingTolerance: MathUtils.lerp(TUNING.landingTolerance, HARDEST.landingTolerance, level),
  };
}

// The level as shown: 1 to 10.
export const shownLevel = (level: number) => 1 + Math.round(level * 9);

// Blocked, missing or garbage storage reads as no Track ridden; a bad entry alone is skipped.
function load(storage: Storage | null): Map<string, number> {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(DIFFICULTY_KEY) ?? 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return new Map(Object.entries(raw).filter((e): e is [string, number] => Number.isFinite(e[1])).map(([id, v]) => [id, clamp(v)]));
    }
  } catch { /* blocked or garbage */ }
  return new Map();
}

export function createDifficulty(storage: Storage | null, trackId: string) {
  const levels = load(storage);
  let id = trackId, passed = 0, respawns = 0, clean = true, level = 0, tuning = TUNING;
  const read = () => { level = levels.get(id) ?? START_LEVEL; tuning = tuningAt(level); };
  function change(by: number) {
    levels.set(id, clamp(level + by)); read();
    try { storage?.setItem(DIFFICULTY_KEY, JSON.stringify(Object.fromEntries(levels))); } catch { /* blocked or full: this session only */ }
  }
  read();
  return {
    get level() { return level; },
    get tuning(): Tuning { return tuning; },
    // A run from the line on this Track.
    start(track: string) { id = track; passed = 0; respawns = 0; clean = true; read(); },
    // Call once per physics step, after step().
    step(st: Pick<BikeState, 'laps' | 'lastCP' | 'respawns'>, checkpoints: number) {
      if (st.respawns > respawns) { change(-DROP * (st.respawns - respawns)); respawns = st.respawns; clean = false; }
      const at = st.laps * checkpoints + st.lastCP;
      if (at <= passed) return;
      passed = at; // the first Checkpoint after a respawn earns nothing
      if (clean) change(RISE / checkpoints);
      clean = true;
    },
  };
}
