// The Menu, Pause and Finish screens as a pure state machine (docs/game-spec.md → Screens). No DOM: ui/menu.ts draws it
// and feeds it input; main.ts carries out the effects it returns.
import { stepMutator, type MutatorId } from '../mutators';
import { SETTING_ROWS, type SettingRow } from '../settings';

export type Screen = 'menu' | 'select' | 'reset' | 'controls' | 'stats' | 'settings' | 'pause' | 'finish';
export type Item =
  | 'play' | 'stats' | 'settings' | 'controls'            // Menu (Settings also on Pause)
  | { setting: SettingRow } | 'resetSettings'            // Settings (← → step a row)
  | { track: number } | 'tour' | 'mutator' | 'reset'       // Track select (← → set the lap count, or the Mutator on its row; the Grand tour is 1 Lap a leg)
  | { reset: number | 'all' | 'tour' }                     // Reset times
  | 'resume' | 'restart' | 'quit'                          // Pause
  | 'retry' | 'select' | 'menu';                           // Finish
// What the game must do. 'endRun' resets the run before another screen shows; the others close the overlay.
export type Effect = { start: number | 'tour'; laps: number; mutator?: MutatorId } | 'restart' | 'resume' | 'endRun' | { reset: number | 'all' | 'tour' }
  | { setting: SettingRow; dir: -1 | 1 } | 'resetSettings';
export type Action =
  | { type: 'open'; screen: Screen } | { type: 'move'; dir: -1 | 1 } | { type: 'adjust'; dir: -1 | 1 }
  | { type: 'focus'; index: number } // the mouse over an item
  | { type: 'pick' } | { type: 'back' } | { type: 'tick'; dt: number };

export interface MenuState {
  screen: Screen | null;  // null: closed, the run is showing
  focus: number;
  lastFocus: Partial<Record<Screen, number>>; // so coming back to a screen restores its focus
  track: number;          // the last-raced Track (trackCount: the Grand tour): Track select starts on it
  laps: number;           // Laps per run (WAVE_LAPS: the Derezz wave), set with ← → on Track select
  mutator: MutatorId | null; // the Mutator on for the next run, or null; the Grand tour and the Derezz wave ignore it
  armed: number;          // Reset times: the item waiting for its second press, or -1
  armedT: number;         // seconds left to press it again
  cleared: number | 'all' | 'tour' | 'settings' | null; // the last reset carried out, shown for CLEARED_TIME
  settingsFrom: 'menu' | 'pause'; // where Settings was opened from: back returns there
  clearedT: number;
  lockT: number;          // Finish: seconds before a pick counts, so a Boost tap at the line can't skip the result
}

export const ARM_TIME = 3, CLEARED_TIME = 2.5, FINISH_LOCK = 0.7;
export const LAP_OPTIONS = [1, 3, 5], DEFAULT_LAPS = 3;
export const WAVE_LAPS = Infinity; // the lap stepper's last stop: the Derezz wave, ridden until it ends
export const LAP_STOPS = [...LAP_OPTIONS, WAVE_LAPS];
export const initialMenu = (): MenuState => ({
  screen: null, focus: 0, lastFocus: {}, track: 0, laps: DEFAULT_LAPS, mutator: null, armed: -1, armedT: 0, cleared: null, clearedT: 0, lockT: 0, settingsFrom: 'menu',
});

export function itemsFor(screen: Screen | null, trackCount: number): Item[] {
  const tracks = Array.from({ length: trackCount }, (_, i) => i);
  switch (screen) {
    case 'menu': return ['play', 'stats', 'settings', 'controls'];
    case 'select': return [...tracks.map(track => ({ track })), 'tour', 'mutator', 'reset'];
    case 'reset': return [...tracks.map(reset => ({ reset })), { reset: 'tour' }, { reset: 'all' }];
    case 'pause': return ['resume', 'settings', 'restart', 'quit'];
    case 'settings': return [...SETTING_ROWS.map(setting => ({ setting })), 'resetSettings'];
    case 'finish': return ['retry', 'select', 'menu'];
    default: return []; // Controls and Stats have nothing to pick
  }
}

function open(s: MenuState, screen: Screen): MenuState {
  const lastFocus = s.screen ? { ...s.lastFocus, [s.screen]: s.focus } : s.lastFocus;
  const focus = screen === 'select' || screen === 'reset' ? s.track : screen === 'menu' ? lastFocus.menu ?? 0 : 0;
  const settingsFrom = screen === 'settings' ? (s.screen === 'pause' ? 'pause' : 'menu') : s.settingsFrom;
  return { ...s, screen, focus, lastFocus, settingsFrom, armed: -1, cleared: null, clearedT: 0, lockT: screen === 'finish' ? FINISH_LOCK : 0 };
}
const close = (s: MenuState): MenuState => ({ ...s, screen: null, armed: -1 });
const step = (laps: number, dir: number) =>
  LAP_STOPS[Math.min(LAP_STOPS.length - 1, Math.max(0, LAP_STOPS.indexOf(laps) + dir))];

export function reduce(s: MenuState, a: Action, trackCount: number): [MenuState, Effect | null] {
  switch (a.type) {
    case 'open': return [open(s, a.screen), null];
    case 'tick': {
      if (s.armed < 0 && s.clearedT <= 0 && s.lockT <= 0) return [s, null];
      const armedT = s.armedT - a.dt, clearedT = s.clearedT - a.dt;
      return [{
        ...s, lockT: Math.max(0, s.lockT - a.dt),
        ...(s.armed >= 0 ? (armedT > 0 ? { armedT } : { armed: -1, armedT: 0 }) : {}),
        ...(s.clearedT > 0 ? (clearedT > 0 ? { clearedT } : { cleared: null, clearedT: 0 }) : {}),
      }, null];
    }
    case 'adjust': { // ← →: the lap count on Track select, a row's value on Settings, otherwise the same as ↑ ↓
      const it = itemsFor(s.screen, trackCount)[s.focus];
      if (s.screen === 'settings' && typeof it === 'object' && 'setting' in it) return [{ ...s, armed: -1 }, { setting: it.setting, dir: a.dir }];
      if (s.screen !== 'select') return reduce(s, { type: 'move', dir: a.dir }, trackCount);
      if (it === 'mutator') return [{ ...s, mutator: stepMutator(s.mutator, a.dir) }, null];
      return [{ ...s, laps: step(s.laps, a.dir) }, null];
    }
    case 'move': {
      const n = itemsFor(s.screen, trackCount).length;
      return [n ? { ...s, focus: (s.focus + a.dir + n) % n, armed: -1 } : s, null];
    }
    case 'focus': // staying on the same item keeps an armed reset armed
      return [a.index === s.focus || !itemsFor(s.screen, trackCount)[a.index] ? s : { ...s, focus: a.index, armed: -1 }, null];
    case 'back':
      if (s.screen === 'pause') return [close(s), 'resume'];
      if (s.screen === 'reset') return [{ ...open(s, 'select'), focus: trackCount + 2 }, null]; // back onto "Reset times"
      if (s.screen === 'select' || s.screen === 'controls' || s.screen === 'stats') return [open(s, 'menu'), null];
      if (s.screen === 'settings') return [open(s, s.settingsFrom), null];
      return [s, null]; // Menu and Finish have nowhere to go back to
    case 'pick': {
      const it = itemsFor(s.screen, trackCount)[s.focus];
      if (it === undefined || (s.screen === 'finish' && s.lockT > 0)) return [s, null];
      if (typeof it === 'object' && 'track' in it) return [{ ...close(s), track: it.track }, { start: it.track, laps: s.laps, mutator: (s.laps !== WAVE_LAPS && s.mutator) || undefined }];
      if (it === 'tour') return [{ ...close(s), track: trackCount }, { start: 'tour', laps: 1 }];
      if (it === 'mutator') return [{ ...s, mutator: stepMutator(s.mutator, 1) }, null];
      if (typeof it === 'object' && 'setting' in it) return [s, { setting: it.setting, dir: 1 }]; // Enter steps forward
      if (it === 'resetSettings') { // like a reset: the first press arms it, a second within ARM_TIME carries it out
        if (s.armed !== s.focus) return [{ ...s, armed: s.focus, armedT: ARM_TIME, cleared: null, clearedT: 0 }, null];
        return [{ ...s, armed: -1, armedT: 0, cleared: 'settings', clearedT: CLEARED_TIME }, 'resetSettings'];
      }
      if (typeof it === 'object') { // a reset: the first press arms it, a second within ARM_TIME carries it out
        if (s.armed !== s.focus) return [{ ...s, armed: s.focus, armedT: ARM_TIME, cleared: null, clearedT: 0 }, null];
        return [{ ...s, armed: -1, armedT: 0, cleared: it.reset, clearedT: CLEARED_TIME }, { reset: it.reset }];
      }
      switch (it) {
        case 'play': return [open(s, 'select'), null];
        case 'controls': case 'stats': case 'settings': case 'reset': return [open(s, it), null];
        case 'resume': return [close(s), 'resume'];
        case 'restart': case 'retry': return [close(s), 'restart'];
        case 'quit': case 'menu': return [open(s, 'menu'), 'endRun'];
        case 'select': return [open(s, 'select'), 'endRun'];
      }
    }
  }
}

// Medals (docs/game-spec.md → Medals): target times set against the Pilot's run time P at that Track and lap count,
// best first. Compared to the hundredth, as times are shown: a time equal to Gold's, Silver's or Bronze's target
// earns it, while Neon takes beating the Pilot.
export const MEDALS = [['Neon', 1], ['Gold', 1.05], ['Silver', 1.12], ['Bronze', 1.25]] as const;
export type Medal = (typeof MEDALS)[number][0];
const cs = (t: number) => Math.round(t * 100);
export const medalTime = (m: Medal, P: number) => cs(P * MEDALS.find(([name]) => name === m)![1]) / 100;
export const earns = (time: number | null, m: Medal, P: number) =>
  time !== null && (m === 'Neon' ? cs(time) < cs(P) : cs(time) <= cs(medalTime(m, P)));
export const medalRank = (m: Medal | null) => (m ? MEDALS.findIndex(([x]) => x === m) : MEDALS.length); // 0 = Neon, none last
// The best Medal a time earns, or null (none, or no time yet).
export const medalFor = (time: number | null, P: number): Medal | null => MEDALS.find(([m]) => earns(time, m, P))?.[0] ?? null;
