// The recorded combat sounds: blows by what they land on, swings and sword skills, parries, and the guardian's moves.
// They were rendered with SoundForge SFX Engine (MIT) from floors/floor-024/sfx/soundforge/; each has a few takes, and every
// play picks another take with its own small change of pitch and loudness, so a run of blows never repeats itself.
import { takes } from './combat-sfx-data.js';

const base = new URL('./sfx/combat/',import.meta.url), banks = new WeakMap();

// What a monster is made of decides how a blade on it sounds. The guardian sounds through boss-sound.js.
const matter = {wolf:'fur',goblin:'flesh',heron:'flesh',moth:'flesh',rival:'flesh',crab:'chitin',frostcrab:'chitin',snail:'chitin',
  guard:'armor',perch:'wet',goldperch:'wet',slime:'wet'};
export const material = kind => kind === 'guardian' ? null : matter[kind] ?? (kind ? 'flesh' : 'wood');

// The takes of every sound for one audio context, fetched and decoded the first time it is asked for.
export function bankOf(ctx, fetcher = globalThis.fetch) {
  let bank = banks.get(ctx);
  if (bank) return bank;
  bank = {buffers:{},last:{}};
  banks.set(ctx,bank);
  if (fetcher && ctx.decodeAudioData) for (const [id,{n}] of Object.entries(takes)) for (let i = 1; i <= n; i++) {
    fetcher(new URL(id+'-'+i+'.mp3',base)).then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data))
      .then(buffer => (bank.buffers[id] ??= []).push(buffer)).catch(() => { /* that take stays silent */ });
  }
  return bank;
}

// Plays one take of `id` on `ctx`, `at` seconds from now. `rate` raises the pitch, `gain` the loudness. Returns the source,
// or null while the takes are still on their way.
export function play(ctx, id, {gain = 1, rate = 1, at = 0, out = ctx.destination} = {}) {
  const bank = bankOf(ctx), list = bank.buffers[id], take = takes[id];
  if (!list?.length || !take) return null;
  let i = Math.floor(Math.random()*list.length);
  if (list.length > 1 && i === bank.last[id]) i = (i+1)%list.length;
  bank.last[id] = i;
  const source = ctx.createBufferSource(), level = ctx.createGain();
  source.buffer = list[i];
  source.playbackRate.value = rate*(1+(Math.random()*2-1)*take.spread);
  level.gain.value = gain*take.gain*(.88+Math.random()*.12);
  source.connect(level).connect(out);
  source.start(ctx.currentTime+at);
  return source;
}
