// Mutators (docs/game-spec.md → Mutators): optional twists on a run, one at a time, each with its own scores. A Mutator
// overrides the handling passed to physics, or narrows or hides the Track; TUNING and physics.ts never change. Pure.
import { step, type BikeState, type Input } from './bike/physics';
import type { Tuning } from './bike/tuning';
import type { Pilot } from './pilot';
import type { Track } from './track/bake';

export type MutatorId = 'moon' | 'boost' | 'narrow' | 'blackout'; // stable: storage keys use them, so never rename one
export interface Mutator {
  name: string; about: string;
  tuning?: Partial<Tuning>;
  alwaysBoost?: boolean; // the Boost never runs out, and its button does nothing
  width?: number;        // × the Track's half-width
  fog?: [near: number, far: number]; // m: the Track fades into the sky from near, gone at far
  pilot?: Pilot;         // laid over TrackDef.pilot
}
export const MUTATORS: Record<MutatorId, Mutator> = {
  // At half gravity a 55 m/s flight carries just as far as a 78 m/s one at full gravity: the very end of a Landing deck.
  moon: { name: 'Moon', about: 'Half the gravity in the air. Boost off a Kicker and you will overshoot.', tuning: { airGravity: 6 }, pilot: { boost: false, boostStraights: false } },
  boost: { name: 'Always Boost', about: 'The Boost never runs out. Hold on.', tuning: { boostKick: 0 }, alwaysBoost: true },
  narrow: { name: 'Narrow', about: 'Half the Track is gone.', width: 0.5 },
  blackout: { name: 'Blackout', about: 'You only see the Track right in front of you.', fog: [15, 100] },
};
export const MUTATOR_IDS = Object.keys(MUTATORS) as MutatorId[];

// The next choice on Track select, Off (null) included; wraps both ways.
export function stepMutator(id: MutatorId | null, dir: -1 | 1): MutatorId | null {
  const all = [null, ...MUTATOR_IDS];
  return all[(all.indexOf(id) + dir + all.length) % all.length];
}

export const mutated = (P: Tuning, id: MutatorId | null): Tuning => (id ? { ...P, ...MUTATORS[id].tuning } : P);

// One physics step with the Mutator on. P: the handling before it.
export function stepWith(id: MutatorId | null, st: BikeState, inp: Input, P: Tuning, T: Track, dt: number) {
  if (id && MUTATORS[id].alwaysBoost) { st.boostT = Infinity; inp = { ...inp, boost: false }; } // also after a respawn, which ends a Boost
  step(st, inp, mutated(P, id), T, dt);
}
