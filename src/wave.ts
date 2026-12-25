// Derezz wave (docs/game-spec.md → Derezz wave): survival. A wall of light rides the Track behind the Bike, faster each
// Lap; one crash, or the wave reaching you, ends the run. The score is how far you got. Pure but for storage.
import type { BikeState } from './bike/physics';

export const WAVE_DELAY = 5;                    // s after GO before it leaves the line
export const WAVE_PACE = 0.75, WAVE_GAIN = 0.08; // its speed: × the Pilot's average there, and how much more each Lap you complete
export const WAVE_LEAD = 400;                   // m: it is never further behind than this
export type WaveEnd = 'caught' | 'crashed';

// L: the Track's length. pilotLap: the Pilot's 1-Lap time on it.
export function createWave(L: number, pilotLap: number) {
  let at = 0, pos = 0, dist = 0, time = 0, lastS = 0;
  return {
    get at() { return at; },     // how far round the wave is, in m from the start, Laps included
    get dist() { return dist; }, // how far the Bike got: the score
    get time() { return time; },
    get laps() { return Math.floor(dist / L); }, // survived
    get behind() { return Math.max(0, pos - at); },
    // Call once per physics step, after step(). Returns how the run ended, or null while it goes on.
    step(st: Pick<BikeState, 'mode' | 's' | 'respawns'>, dt: number): WaveEnd | null {
      if (st.respawns > 0) return 'crashed'; // one life; `dist` is still from before the respawn
      time += dt;
      const moved = st.s - lastS; lastS = st.s; // the short way round, so rolling back over the line isn't a Lap gained
      pos += moved - L * Math.round(moved / L); dist = Math.max(dist, pos);
      if (time > WAVE_DELAY) at += (WAVE_PACE + WAVE_GAIN * Math.floor(dist / L)) * (L / pilotLap) * dt;
      at = Math.max(at, dist - WAVE_LEAD);
      return at >= pos && st.mode === 'track' && time > WAVE_DELAY ? 'caught' : null; // in the air the distance holds still: judged on landing
    },
  };
}

// The furthest runs per Track, furthest first.
export interface WaveScore { dist: number; date: number }
export type WaveScores = Record<string, WaveScore[]>;
export const WAVE_KEY = 'neon-racer.wave.v1', WAVE_MAX = 5;
const isScore = (x: unknown): x is WaveScore => {
  const s = x as Partial<WaveScore> | null;
  return !!s && Number.isFinite(s.dist) && s.dist! > 0 && Number.isFinite(s.date);
};

// Blocked, missing or garbage storage reads as none; a bad entry alone is skipped.
export function loadWave(storage: Storage | null): WaveScores {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(WAVE_KEY) ?? 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return Object.fromEntries(Object.entries(raw).filter(([, v]) => Array.isArray(v))
      .map(([id, v]) => [id, (v as unknown[]).filter(isScore).sort((a, b) => b.dist - a.dist).slice(0, WAVE_MAX)]));
  } catch { /* blocked or garbage: none */ }
  return {};
}
export function saveWave(storage: Storage | null, scores: WaveScores) {
  try { storage?.setItem(WAVE_KEY, JSON.stringify(scores)); } catch { /* blocked or full: this session only */ }
}

// A run slotted into the top 5: an equal distance ranks below the one already there. rank: 1-5, or null outside.
export function rankWave(scores: readonly WaveScore[], dist: number, date: number) {
  let i = scores.findIndex(s => dist > s.dist);
  if (i < 0) i = scores.length;
  if (i >= WAVE_MAX || !(dist > 0)) return { scores: [...scores], rank: null };
  return { scores: [...scores.slice(0, i), { dist, date }, ...scores.slice(i)].slice(0, WAVE_MAX), rank: i + 1 };
}
