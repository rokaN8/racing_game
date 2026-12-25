import { Fog, Vector3, WebGLRenderer, type Color } from 'three';
import { launchAtGo, newState, respawn } from './bike/physics';
import { bar, beat, isMuted, setMusic, setReact, setVolumes, sfx, updateEngine, updateWind } from './audio';
import { layerOn } from './audio/react';
import { createPreview, MENU_SONG } from './audio/songs';
import { ghostPass } from './audio/wind';
import { createChaseCamera } from './camera';
import { createGhost, migrateOldGhost, pilotRun, type Recording } from './ghost';
import { MUTATOR_IDS, MUTATORS, mutated, stepWith, type MutatorId } from './mutators';
import { openGhostStore } from './ghostStore';
import { createDifficulty, shownLevel } from './difficulty';
import { drawCenter, drawHud, drawMap, lapBanner, legBanner, waveBanner } from './hud';
import { onGhostLine, onRespawn, readInput, rumble, stopRumble } from './input';
import { createGhostLine, ghostLineOn, toggleGhostLine } from './render/ghostLine';
import { css } from './render/palette';
import { createExplosion, EXPLOSION_T } from './render/explosion';
import { createBloom, createScene } from './render/scene';
import { createWaveWall, WAVE_COLOR } from './render/wave';
import { createSpeedFeel, type Hit } from './render/speedFeel';
import { bakeTrack, sampleAt } from './track/bake';
import { TRACKS, type TrackDef } from './track/tracks';
import { bank, createRunStats, loadTotals, saveTotals } from './stats';
import { loadFound, saveFound, shardPositions, touchedShard } from './shards';
import { loadTour, rankTour, saveTour, tourPilotTime } from './tour';
import {
  DEFAULT_SETTINGS, FOV_DEG, gainOf, loadSettings, motionReduced, saveSettings, stepSetting, type SettingRow,
} from './settings';
import { createMenu } from './ui/menu';
import { DEFAULT_LAPS, LAP_OPTIONS, WAVE_LAPS } from './ui/menuState';
import { createWave, loadWave, rankWave, saveWave, type WaveEnd } from './wave';

let storage: Storage | null = null, idb: IDBFactory | null = null;
try { storage = localStorage; } catch { /* blocked: High scores live in memory only */ }
try { idb = indexedDB; } catch { /* Firefox before 127 throws here when blocked: Ghosts live in memory only */ }
const ghostStore = openGhostStore(idb);
migrateOldGhost(storage, TRACKS[0].id); // the best Lap from before Tracks belongs to Overdrive

// Every Track's world is built at boot; picking a Track swaps which one is drawn and ridden. width: × the Track's
// half-width, for a Mutator that narrows it (docs/game-spec.md → Mutators), whose world is built when first ridden.
function buildWorld(track: TrackDef, width = 1) {
  const baked = bakeTrack(track), T = { ...baked, halfWidth: baked.halfWidth * width };
  const outline = { // the top-down outline, for Track select and the minimap
    colors: [css(track.palette.primary), css(track.palette.secondary)] as [string, string],
    outline: T.pos.map((p, i) => ({ x: p.x, z: p.z, gap: T.gap[i] })), checkpoints: T.cpS.map(s => Math.round(s / T.ds)),
  };
  const shardAt = shardPositions(T, track.shards);
  return { track, T, shardAt, ...createScene(T, track.palette, track.name, shardAt, track.dressing), outline };
}
const worlds = TRACKS.map(track => buildWorld(track)), narrowed = new Map<string, World>();
type World = ReturnType<typeof buildWorld>;
let w = worlds[0], laps = DEFAULT_LAPS, mutator: MutatorId | null = null;
// High scores and a Ghost per Track, lap count and Mutator, made when first asked for. The Ghosts load from the Ghost
// store when a run first starts (selectTrack), and the Pilot Ghost's run is only built once a run needs it (pilots).
const ghosts = new Map<string, ReturnType<typeof createGhost>>(), pilots = new Map<string, Generator<void, Recording>>();
const ghostKey = (id: string, n: number, m: MutatorId | null) => `${id}.${m ?? ''}.${n}`;
function ghostFor({ track, T }: World, n: number, m: MutatorId | null) {
  const key = ghostKey(track.id, n, m);
  let g = ghosts.get(key);
  if (!g) ghosts.set(key, g = createGhost(storage, { id: m ? `${track.id}.${m}` : track.id, L: T.L, cpS: T.cpS }, n, Date.now, ghostStore));
  return g;
}
const difficulty = createDifficulty(storage, w.track.id); // docs/game-spec.md → Adaptive difficulty
// Data shards (docs/game-spec.md → Data shards): found per Track id, saved the moment one is touched.
const found = loadFound(storage);
const foundOn = (id: string) => (found[id] ??= new Set());
let shardMsg = '', shardMsgT = 0;
const ghost = () => ghostFor(w, laps, mutator);
const handling = () => mutated(difficulty.tuning, mutator);
const ghostLine = createGhostLine(); // docs/game-spec.md → Ghost line
onGhostLine(toggleGhostLine);
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const st = newState(w.T);
const { camera, update: updateCamera, orbit: finishCam, setFov } = createChaseCamera();
// Run stats and Lifetime stats (docs/game-spec.md → Run stats): the run is banked into the totals when it ends
// (Finish, Restart, Quit, a new Track) or the page goes, then counts on from zero.
const runStats = createRunStats(st);
let totals = loadTotals(storage);
function bankRun(finished: boolean) {
  const r = { ...runStats.stats };
  totals = bank(totals, r, finished); saveTotals(storage, totals); runStats.reset(st);
  return r;
}
addEventListener('pagehide', () => bankRun(false));
const speedFeel = createSpeedFeel();
let hit: Hit | null = null; // this frame's Sketchy landing or crash, for the shake
const msgEl = document.getElementById('msg')!;

const renderer = new WebGLRenderer({ antialias: true });
// ponytail: pixel ratio capped at 2 since bloom runs at full resolution; drop to 1 or render bloom at half size if a dense screen misses 60 fps.
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // Settings → Quality may drop it to 1
document.body.prepend(renderer.domElement);
const bloom = createBloom(renderer, w.scene, camera);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  bloom.resize(innerWidth, innerHeight);
  for (const x of [...worlds, ...narrowed.values()]) x.resizeLines(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Settings (docs/game-spec.md → Settings): applied at boot and on every change.
let settings = loadSettings(storage);
const osReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => motionReduced(settings, osReducedMotion.matches);
function applySettings() {
  setVolumes(gainOf(settings.music), gainOf(settings.sound));
  setFov(FOV_DEG[settings.fov]);
  renderer.setPixelRatio(settings.quality === 'high' ? Math.min(devicePixelRatio, 2) : 1); resize();
  document.body.classList.toggle('show-fps', settings.fps);
}
applySettings();
const onOff = (b: boolean, yes = 'On', no = 'Off') => (b ? yes : no);
const SETTING_TEXT: Record<SettingRow, () => string> = {
  music: () => `${settings.music} %${isMuted() ? ' · muted (M)' : ''}`, sound: () => `${settings.sound} %`,
  motion: () => ({ auto: 'Auto', on: 'On', off: 'Off' })[settings.motion],
  fov: () => `${{ narrow: 'Narrow', normal: 'Normal', wide: 'Wide' }[settings.fov]} ${FOV_DEG[settings.fov]}°`,
  quality: () => onOff(settings.quality === 'high', 'High', 'Low'), fps: () => onOff(settings.fps, 'Show', 'Hide'), ghostLine: () => onOff(ghostLineOn()),
};
function changeSetting(row: SettingRow | 'reset', dir: -1 | 1 = 1) {
  if (row === 'reset') { settings = { ...DEFAULT_SETTINGS }; if (ghostLineOn()) toggleGhostLine(); }
  else if (row === 'ghostLine') toggleGhostLine();
  else settings = stepSetting(settings, row, dir);
  saveSettings(storage, settings); applySettings();
  if (row === 'music' || row === 'sound') sfx.level(row);
}

// A run: a 3-2-1 countdown at the line, `laps` Laps, then the Finish screen. Physics only steps while racing and no
// screen is open, so the clock and the Ghost both start on GO, and Pause freezes everything.
const COUNTDOWN = 3;
let phase: 'countdown' | 'racing' | 'finished' = 'countdown', countT = COUNTDOWN, goT = 0;
let heldFor: number | null = null; // how long the current throttle press has been held in the countdown (Rocket start)
let prevBest = ghost().bestTime;
let split: number | null = null, splitT = 0;
let liveGap: number | null = null, liveGapT = 0; // the live gap to the Ghost, read 10x a second
let banner = '', bannerT = 0, lapsShown = 0; // the Lap banner, and how many of the run's Laps it has announced

// Grand tour (docs/game-spec.md → Grand tour): every Track in order, one Lap each, one total. Each leg is a 1-Lap run
// of its Track (its Ghost, its top 5); between legs the clock stops, a banner shows, then the next Track's countdown.
// tour: the legs ridden so far, null when not touring. legT: seconds left of the banner between two legs.
const LEG_BANNER = 2, TOUR_PILOT = tourPilotTime(TRACKS);
let tour: { leg: number; legs: number[] } | null = null, legT = 0, tourScores = loadTour(storage, TRACKS.length);
const touring = () => menu.track === worlds.length; // the Grand tour was the last thing picked on Track select
const tourSoFar = () => (tour ? sum(tour.legs) : 0);
// Derezz wave (docs/game-spec.md → Derezz wave): the wave while one is ridden, else null. Its runs have no Lap limit and
// are never recorded, so the Ghost module and the High scores don't see them. waveEnd: how it ended, until Finish opens.
let wave: ReturnType<typeof createWave> | null = null, waveEnd: WaveEnd | null = null;
const waveScores = loadWave(storage), waveWall = createWaveWall();
const waveTop = (id: string) => (waveScores[id] ??= []);
function startTour() { tour = { leg: 0, legs: [] }; legT = 0; selectTrack(0, 1); }
const again = () => (touring() ? startTour() : retry()); // Retry and Restart: a tour starts over from leg 1

// keep: the Grand tour's next leg, so the run's stats carry on rather than being banked.
function retry(keep = false) {
  if (!keep) bankRun(false);
  Object.assign(st, newState(w.T)); runStats.reset(st, keep); difficulty.start(w.track.id);
  ghost().restart();
  wave = laps === WAVE_LAPS ? createWave(w.T.L, w.track.pilotTimes[1]) : null; waveEnd = null;
  w.trail.update(st.pos, st.quat, true, false);
  phase = 'countdown'; countT = COUNTDOWN; heldFor = null; split = null; liveGap = null; liveGapT = 0; bannerT = 0; lapsShown = 0; snap = true; wreckT = 0;
}
// The Pilot Ghost, while there's no Ghost of your own at this Track and lap count. Its run is built from the first run
// that needs it, from its countdown, `ms` a frame (a 5-Lap run is ~30,000 physics steps), so it never drops a frame.
function buildPilot(ms: number) {
  if (wave || !ghost().needsPilot) return;
  const key = ghostKey(w.track.id, laps, mutator), run = pilots.get(key) ?? pilotRun(w.T, w.track.pilot, laps, mutator);
  pilots.set(key, run);
  for (const end = performance.now() + ms; ;) {
    const r = run.next();
    if (r.done) return ghost().setPilot(r.value);
    if (performance.now() >= end) return;
  }
}
function selectTrack(i: number, n: number, keep = false, m: MutatorId | null = null) {
  const { width, fog } = m ? MUTATORS[m] : {};
  w = worlds[i]; laps = n; mutator = m;
  if (width) {
    let thin = narrowed.get(w.track.id);
    if (!thin) { narrowed.set(w.track.id, thin = buildWorld(w.track, width)); thin.resizeLines(innerWidth, innerHeight); }
    w = thin;
  }
  w.scene.fog = fog ? new Fog((w.scene.background as Color).getHex(), ...fog) : null;
  if (n !== WAVE_LAPS) void ghost().load(); // once a session; the countdown covers the read
  bloom.setScene(w.scene);
  document.body.classList.toggle('light', !!w.track.palette.light); // the HUD in black (index.html)
  retry(keep);
}
function finish() {
  phase = 'finished';
  const lapTimes = ghost().lastRun!, time = sum(lapTimes);
  if (tour) {
    tour.legs.push(time);
    if (tour.leg < worlds.length - 1) { // a leg: the banner, then the next Track
      banner = legBanner(tour.leg + 1, worlds.length, time, sum(tour.legs), worlds[tour.leg + 1].track.name); bannerT = legT = LEG_BANNER;
      return;
    }
    const prev = tourScores[0]?.time ?? null, r = rankTour(tourScores, tour.legs, Date.now()), legs = tour.legs;
    tourScores = r.scores; saveTour(storage, tourScores); tour = null;
    return menu.open('finish', { time: r.time, lapTimes: legs, delta: prev === null ? null : r.time - prev, rank: r.rank, stats: bankRun(true) });
  }
  menu.open('finish', { time, lapTimes, delta: prevBest === null ? null : time - prevBest, rank: ghost().lastRank, stats: bankRun(true) });
}

// The explosion has played out: rank the wave run and show it.
function finishWave(end: WaveEnd) {
  const id = w.track.id, dist = wave!.dist, prev = waveTop(id)[0]?.dist ?? null, r = rankWave(waveTop(id), dist, Date.now());
  waveScores[id] = r.scores; saveWave(storage, waveScores); waveEnd = null;
  menu.open('finish', { dist, end, lapTimes: [], delta: prev === null ? null : dist - prev, rank: r.rank, stats: bankRun(true) });
}

const menu = createMenu(document.getElementById('ui')!, worlds.map(x => ({
  name: x.track.name, kind: x.track.kind, ...x.outline, pilotTimes: x.track.pilotTimes,
  scores: (n, m) => ghostFor(x, n, m).scores, ideal: (n, m) => ghostFor(x, n, m).idealTime,
  wave: () => waveTop(x.track.id), length: x.T.L,
  shards: () => ({ found: foundOn(x.track.id).size, total: x.shardAt.length }),
})), effect => {
  if (effect === 'resume') return;
  if (effect === 'resetSettings') return changeSetting('reset');
  if (effect === 'restart') return again();
  if (effect === 'endRun') { tour = null; return retry(); } // quitting a tour throws it away
  if ('setting' in effect) return changeSetting(effect.setting, effect.dir);
  if ('start' in effect) { tour = null; return effect.start === 'tour' ? startTour() : selectTrack(effect.start, effect.laps, false, effect.mutator); }
  if (effect.reset === 'tour' || effect.reset === 'all') { tourScores = []; saveTour(storage, tourScores); }
  if (effect.reset === 'tour') return;
  for (const x of effect.reset === 'all' ? worlds : [worlds[effect.reset]]) {
    waveScores[x.track.id] = [];
    for (const n of LAP_OPTIONS) for (const m of [null, ...MUTATOR_IDS]) ghostFor(x, n, m).clear();
  }
  saveWave(storage, waveScores);
}, pause, () => totals, row => SETTING_TEXT[row](), { scores: () => tourScores, pilotTime: TOUR_PILOT });
menu.open('menu');
// Pause (Esc / Start), and leaving the game mid-run: a hidden tab or the window losing focus (docs/game-spec.md →
// Screens). Already on a screen, nothing changes. Stops any rumble, as no frame may come to do it while hidden.
function pause() {
  if (menu.screen || phase === 'finished') return;
  menu.open('pause', { raceTime: tourSoFar() + sum(ghost().run) + st.lapTime, lap: tour ? tour.leg + 1 : ghost().run.length + 1, dist: wave?.dist ?? 0 });
  stopRumble();
}
addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', pause);

onRespawn(() => {
  if (menu.screen === 'finish') { again(); menu.close(); }
  else if (!menu.screen && phase === 'racing') respawn(st, w.T, handling(), 'Respawn');
});

// Fixed 120 Hz physics; render smooths orientation only.
const DT = 1 / 120, shownQuat = st.quat.clone();
let trailRespawns = -1; // respawn count the trail last saw: -1 starts it fresh at the Bike
let acc = 0, last = performance.now(), snap = true, seenRespawns = 0;
// A crash plays the explosion where the Bike was, with the Bike hidden, the camera held and physics paused (so it
// costs no race time); then the camera snaps to the respawn as before.
const boom = createExplosion();
let wreckT = 0;
// Last frame's state, to spot sound and rumble events.
let was = { mode: st.mode, respawns: st.respawns, lastCP: st.lastCP, laps: st.laps, boostT: st.boostT, padHits: st.padHits };
const toGhost = new Vector3(), camFwd = new Vector3(), camRight = new Vector3();
const preview = createPreview(); // which Track's Song the Menu plays; null for its own
let ghostAhead: number | null = null; // the Ghost's distance ahead of the camera last frame, for the Ghost whoosh
renderer.setAnimationLoop(now => {
  const frame = Math.min(0.1, (now - last) / 1000); last = now; acc += frame;
  const inp = readInput();
  menu.tick(frame);
  const frozen = menu.screen !== null;
  // Rocket start (docs/game-spec.md → Rocket start): time the current throttle press through the countdown, judge it at GO
  if (phase === 'countdown' && !frozen) heldFor = inp.throttle > 0.5 ? (heldFor ?? 0) + frame : null;
  if (phase === 'countdown' && !frozen && (countT -= frame) <= 0) {
    phase = 'racing'; goT = 0.7; prevBest = ghost().bestTime;
    const go = launchAtGo(st, heldFor);
    if (go === 'rocket') { sfx.boost(); sfx.perfect(); rumble(1, 1, 120); }
    if (go === 'stall') { sfx.stall(); rumble(0.6, 0, 200); }
    if (go) { msgEl.classList.remove('pop'); void msgEl.offsetWidth; msgEl.classList.add('pop'); }
  }
  if (tour && legT > 0 && !frozen && (legT -= frame) <= 0) { tour.leg++; selectTrack(tour.leg, 1, true); } // on to the next leg
  if (!frozen) buildPilot(phase === 'racing' ? Infinity : 4); // done by GO on any sane machine; if not, finished outright
  if (phase !== 'racing' || frozen || wreckT > 0) acc = 0; // nothing piles up to catch up on at GO, on Resume or after a crash
  while (acc >= DT) {
    stepWith(mutator, st, inp, difficulty.tuning, w.T, DT); acc -= DT; runStats.step(st, DT);
    if (!mutator && !wave) difficulty.step(st, w.T.cpS.length); // a Mutator or the wave rides at the Track's level but never moves it
    const got = touchedShard(st.pos, w.shardAt, foundOn(w.track.id));
    if (got !== null) {
      foundOn(w.track.id).add(got); saveFound(storage, found);
      shardMsg = `Shard ${foundOn(w.track.id).size}/${w.shardAt.length}`; shardMsgT = 1.5;
      sfx.shard(); rumble(0, 0.3, 60);
      msgEl.classList.remove('pop'); void msgEl.offsetWidth; msgEl.classList.add('pop');
    }
    if (wave) {
      const end = wave.step(st, DT);
      if (end) { // the crash's explosion plays, then Finish opens (below); caught, the Bike goes the same way
        if (end === 'caught') respawn(st, w.T, handling(), 'Derezzed');
        phase = 'finished'; waveEnd = end; break;
      }
      if (wave.laps > lapsShown) { banner = waveBanner(wave.laps); bannerT = 2.4; }
      lapsShown = wave.laps;
      w.trail.update(st.pos, st.quat, trailRespawns !== st.respawns, st.boostT > 0); trailRespawns = st.respawns;
      continue;
    }
    const s = ghost().record(st);
    if (s !== null) { split = s; splitT = 2; }
    const done = ghost().run.length; // a closed Lap that isn't the last: announce the next one
    if (done > lapsShown && done < laps) { banner = lapBanner(done + 1, laps, st.lastLap!, s); bannerT = 2.4; }
    lapsShown = done;
    w.trail.update(st.pos, st.quat, st.respawns !== trailRespawns, st.boostT > 0); // also catches an R-key respawn between steps
    trailRespawns = st.respawns;
    if (st.laps === laps) { finish(); break; }
  }
  // The live gap holds while Airborne (the distance doesn't move) and is read on the Track 10x a second, so it doesn't flicker.
  if (phase === 'racing' && st.mode === 'track' && (liveGapT -= frame) <= 0) { liveGap = ghost().liveGap(st); liveGapT = 0.1; }
  if (st.respawns !== seenRespawns) {
    if (st.respawns > seenRespawns) { // a crash, not a retry: the Bike still shows last frame's pose, the crash spot
      w.scene.add(boom.points); boom.start(w.bike.position, w.bike.quaternion); wreckT = EXPLOSION_T;
    }
    seenRespawns = st.respawns; snap = true;
  }
  if (!frozen) { wreckT -= frame; boom.update(frame); }
  if (waveEnd && wreckT <= 0 && !frozen) finishWave(waveEnd);
  const wrecked = wreckT > 0 || (!!wave && phase === 'finished'); // a wave run ends with the Bike gone

  // Sound and rumble: one-shots when state changes ('>' so a retry's reset to zero is silent). Rumble only during a
  // run (the last Lap's still plays as Finish opens; Pause stops it), and a new one replaces the one playing, so these
  // go in rising order of importance.
  const buzz: typeof rumble = (...a) => { if (!frozen) rumble(...a); };
  if (st.lastCP > was.lastCP) { sfx.checkpoint(); buzz(0, 0.3, 40); }
  if (st.laps > was.laps) { sfx.lap(); buzz(0, 0.4, 50); buzz(0, 0.4, 50, 120); }
  if (st.boostT > was.boostT) { sfx.boost(); buzz(0.15, 0.3, 150); }
  if (st.padHits > was.padHits) { sfx.pad(); buzz(0, 0.5, 200); }
  if (st.respawns > was.respawns) { sfx.crash(); buzz(1, 1, 400); hit = 'crash'; }
  else if (was.mode === 'air' && st.mode === 'track') { // landing grades (docs/game-spec.md → Landing grades)
    sfx.land();
    if (st.landGrade === 'perfect') { sfx.perfect(); buzz(0, 0.6, 40); buzz(0, 0.6, 40, 90); }
    else { if (st.landGrade === 'sketchy') { sfx.sketchy(); hit = 'sketchy'; } buzz(0.25 + 0.75 * Math.min(1, st.landOff / difficulty.tuning.landingTolerance), 0.3, 120); }
    msgEl.classList.remove('pop'); void msgEl.offsetWidth; msgEl.classList.add('pop'); // replay the pop
  }
  was = { mode: st.mode, respawns: st.respawns, lastCP: st.lastCP, laps: st.laps, boostT: st.boostT, padHits: st.padHits };
  // The Menu Song covers the Menu screens, but resting on a Track in Track select previews its Song; the Track's Song its countdown, race, Pause and Finish. Pause muffles it.
  const inMenu = menu.screen !== null && menu.screen !== 'pause' && menu.screen !== 'finish';
  const previewed = preview(inMenu ? menu.focused : TRACKS.indexOf(w.track), frame); // off the Menu: this Track's, so Finish → Track select keeps it going
  setMusic(!inMenu ? w.track.song : previewed === null ? MENU_SONG : worlds[previewed].track.song, menu.screen === 'pause');
  updateEngine(phase === 'racing' && !frozen && !wrecked ? (st.mode === 'track' ? st.speed : st.vel.length()) : 0, st.mode === 'air');
  // Wind and Ghost whoosh (docs/game-spec.md → Wind and Ghost whoosh). The Ghost is placed against the camera
  // (last frame's): how far ahead of it, and how far to its side for the pan. A respawn starts the pass check over.
  const speed = st.mode === 'track' ? Math.abs(st.speed) : st.vel.length(), racing = phase === 'racing' && !frozen && !wrecked;
  updateWind(speed, st.mode === 'air', st.mode === 'track' ? w.T.halfWidth - Math.abs(st.d) : null, frame, racing);
  if (racing && w.ghostBike.visible && !snap) {
    toGhost.copy(w.ghostBike.position).sub(st.pos); camera.getWorldDirection(camFwd); camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    const ahead = toGhost.dot(camFwd), dist = toGhost.length();
    if (ghostPass(ghostAhead, ahead, dist)) sfx.whoosh(toGhost.dot(camRight) / Math.max(dist, 1));
    ghostAhead = ahead;
  } else ghostAhead = null;
  // Reactive music (docs/game-spec.md → Reactive music): the Song follows the ride
  setReact({ racing, air: st.mode === 'air', airT: st.airT, boost: st.boostT > 0, layer: tour ? layerOn(worlds.length, tour.leg, st.lastCP, w.T.cpS.length) : layerOn(laps, ghost().run.length, st.lastCP, w.T.cpS.length) });
  // Track edges pulse on the live Song's kick: up to 1.3× brightness, gone in 0.15 s.
  const sinceKick = reduced() ? null : beat();
  w.pulse(sinceKick === null ? 1 : 1 + 0.3 * Math.max(0, 1 - sinceKick / 0.15));
  w.ripple(st.s, reduced() ? null : bar()); // the Rung ripple chases ahead of the Bike each bar

  shardMsgT -= frame;
  const showShard = shardMsgT > 0 && !(st.msgT > 0 && st.msgT > shardMsgT); // the newer message wins
  msgEl.textContent = wave && phase === 'finished' ? (waveEnd ? (waveEnd === 'caught' ? 'Derezzed' : 'Crashed') : '') : showShard ? shardMsg : st.msgT > 0 ? st.msg : '';
  msgEl.dataset.grade = showShard ? 'shard' : st.msgKind;
  w.updateShards(now / 1000, foundOn(w.track.id));
  goT -= frame; splitT -= frame; if (!frozen) bannerT -= frame;
  drawCenter(phase === 'countdown' ? `<div class="count">${Math.ceil(countT)}</div>` : goT > 0 ? '<div class="count">GO</div>'
    : bannerT > 0 ? banner : '');
  ghostLine.update(w.scene, phase === 'racing' && !frozen ? ghost().lineAhead(st) : null);
  w.bike.visible = !wrecked;
  if (!wrecked) {
    if (snap) shownQuat.copy(st.quat); else shownQuat.slerp(st.quat, 1 - Math.exp(-20 * frame));
    w.bike.position.copy(st.pos); w.bike.quaternion.copy(shownQuat); w.updateBike(st, frame);
  }
  const run = ghost().run;
  drawHud(st, shownQuat, splitT > 0 ? split : null, wave
    ? { time: wave.time, lap: wave.laps + 1, laps, best: null, liveGap: null, wave: { behind: wave.behind, best: waveTop(w.track.id)[0]?.dist ?? null } } : tour
    ? { time: tourSoFar() + sum(run) + st.lapTime, lap: tour.leg + 1, laps: worlds.length, best: ghost().bestTime, liveGap, unit: 'Leg' }
    : { time: sum(run) + st.lapTime, lap: run.length + 1, laps, best: ghost().bestTime, liveGap, mutator: mutator ? MUTATORS[mutator].name : undefined }, shownLevel(difficulty.level));
  w.ghostBike.visible = phase !== 'countdown' && ghost().pose(w.ghostBike.position, w.ghostBike.quaternion);
  waveWall(w.scene, w.T, wave && phase !== 'countdown' ? wave.at : null);
  if (!frozen) drawMap(w.outline, st.pos, wave ? sampleAt(w.T, wave.at).p : w.ghostBike.visible ? w.ghostBike.position : null, wave ? WAVE_COLOR : undefined);
  if (phase === 'finished' && !wave) finishCam(st, frame, reduced()); // docs/game-spec.md → Finish cam; a wave run's camera stays at the wreck
  else {
    if (!wrecked) { updateCamera(st, shownQuat, frame, snap); snap = false; } // held at the crash; snaps once it's over
    bloom.setSplit(speedFeel.update(w.scene, camera, st, frame, hit, reduced()));
  }
  hit = null;
  w.horizon.position.copy(camera.position); // at infinity: it moves with the camera, never nearer
  w.updateDressing?.(reduced() ? 0 : now / 1000, camera.position, bar());
  bloom.render();
});
