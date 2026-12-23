// Owner: valley-floor builder. The pure rules of the swing and of the
// spider that hunts you on foot. Nothing here is lit by the setting files: every number below is a stage choice for game feel, except where it says it is read.
// Ground rules (spawn distance = spec.night.detectM, the 4 s judgement = SPIDER_EVERY_S) stay in features/valley.js and the yaml.
export const SWING = {windup: 0.14, strike: 0.14, recover: 0.3, lock: 0.12};   // seconds; a click inside windup+strike+recover+lock is ignored (no spam)
export const SWING_TOTAL = SWING.windup + SWING.strike + SWING.recover + SWING.lock;
export const REACH = 1.6, ARC = 1.2;     // metres from the eye (about a 1 m blade plus the arm), half-angle in radians (~70 deg) of the fan in front of you
export const SPIDER_R = 1.0, SPIDER_SPEED = 2.4, GRAB_DIST = 1.3, GRAB_DELAY = 0.5, DEATH_S = 1;   // body radius m, crawl m/s, it grabs this close after this long, death animation s
export const LOSE_TRACK_S = 1.2;         // standing still / lantern lit: the spider stops, then gives up after this long

/** 'windup' | 'strike' | 'recover' | null for a swing that has run t seconds. */
export function swingPhase(t){
  if (t < SWING.windup) return 'windup';
  if (t < SWING.windup + SWING.strike) return 'strike';
  return t < SWING.windup + SWING.strike + SWING.recover ? 'recover' : null;
}

/** Pure. Is a spider at (sx,sz) inside the fan of a player at (px,pz) facing `heading` (radians from +x toward +z)? */
export function swingHits(px, pz, heading, sx, sz){
  const dx = sx - px, dz = sz - pz, d = Math.hypot(dx, dz);
  if (d > REACH + SPIDER_R) return false;
  if (d <= SPIDER_R) return true;   // on top of you: any swing connects
  let a = Math.atan2(dz, dx) - heading; a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= ARC;
}

/** A new spider at `dist` metres, in front of the player (bearing varies with n). */
export function spawnSpider(px, pz, heading, dist, n){
  const a = heading + (((n * 0.618) % 1) - 0.5) * 1.2;
  return {x: px + Math.cos(a) * dist, z: pz + Math.sin(a) * dist, hold: 0, idle: 0, dead: 0, counted: false};
}

/** Pure-ish. Advance a spider by dt real seconds. hunting = the grab rule still holds (dark, night, foot section, you moving).
 *  Returns 'grab' (it got you), 'gone' (lost track / death animation over) or null. */
export function stepSpider(sp, px, pz, hunting, dt){
  if (sp.dead > 0){ sp.dead -= dt; return sp.dead <= 0 ? 'gone' : null; }
  if (!hunting){ sp.idle += dt; sp.hold = 0; return sp.idle >= LOSE_TRACK_S ? 'gone' : null; }
  sp.idle = 0;
  const dx = px - sp.x, dz = pz - sp.z, d = Math.hypot(dx, dz);
  if (d > GRAB_DIST){ const s = Math.min(SPIDER_SPEED * dt, d - GRAB_DIST); sp.x += dx / d * s; sp.z += dz / d * s; return null; }
  sp.hold += dt;
  return sp.hold >= GRAB_DELAY ? 'grab' : null;
}
