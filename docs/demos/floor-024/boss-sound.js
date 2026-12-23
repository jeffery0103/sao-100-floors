// The guardian's sounds: the bells and what is left of them, its shell and hammer, the logs, the water of the chamber, and a
// sign of its own before every attack. The blows, bells and water are recorded takes (combat-sfx.js); only the standing water
// of the chamber is made on the spot. Nothing here is read back by the rules.
import { toMap, walls, waters } from './chamber-plan.js';
import { play } from './combat-sfx.js';

// The three bells sound lower one after the other: the playback rate of the one recorded toll.
const bells = [1,.89,.667];
const [cx,cy] = toMap([0,0]), [west,south,east,north] = walls.chamber, carries = 30; // metres the water is heard outside

// Every attack has its own beat and its own matter, so that it is known without looking. Steps of 1/60 s in the state of the
// guardian: a beat is played when its step comes, so a warning that is broken off falls silent by itself.
export const signs = {
  // Metal, three clacks going up; the bright fourth says when to parry.
  strike:[[1,'clack',0],[14,'clack',1],[28,'clack',2],[42,'glint']],
  // Dry plates, one quick rattle going down.
  sweep:Array.from({length:11},(_,i) => [1+i*5,'plate',i/10]),
  // Hollow wood, knocking twice and waiting.
  drift:[1,10,33,42,65,74].map((at,i) => [at,'wood',i/5]),
  // A singing tone that swells, higher and sooner each time.
  ring:[1,28,50,68,82,93,102].map((at,i) => [at,'hum',i/6]),
  // Only water, breath after breath, longer than any other sign.
  flow:[1,48,95,140,180,215,243].map((at,i) => [at,'swell',i/6]),
  // Stamping in the shallows, like a gallop that starts.
  charge:[1,22,38,50,59,66].map((at,i) => [at,'stamp',i/5])
};
const turns = {
  wake:[[1,'groan',1],[70,'plate',.3],[80,'plate',.6],[92,'plate',.9]],
  shift:[[1,'groan',.8],[45,'grind'],[95,'grind'],[150,'rise']],
  dead:[[1,'groan',.7],[50,'plate',.4],[62,'plate',.7],[78,'plate',1],[110,'fall'],[135,'knell']]
};
// The blows themselves, after their warning. The logs, the ring and the wall of water have events of their own.
const blows = {
  strike:[...signs.strike,[54,'swing'],[61,'thud']],
  sweep:[...signs.sweep,[66,'sweep']],
  rush:Array.from({length:26},(_,i) => [1+i*9,'stamp',1])
};
const score = {...signs,...turns,...blows};

export function createBossSound(line) {
  let context, noise, out, bus, water, state = 'sleep', last = 0, health = 0, quiet = 0, next = 0, murmur = 0;

  function open() {
    const ctx = line();
    if (!ctx) { cut(); return null; }
    if (ctx.state !== 'running') return null;
    if (ctx !== context) {
      cut();
      context = ctx;
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      bus = channel(1);
      murmur = ctx.currentTime+4;
      next = 0;
    }
    return ctx;
  }
  function channel(level) {
    const gain = context.createGain();
    gain.gain.value = level;
    gain.connect(out);
    return gain;
  }
  // At once, for a line that was switched off: what is left must not go on when it is switched on again.
  function cut() {
    if (!context) return;
    out.disconnect();
    still(0);
    context = out = bus = null;
  }
  function still(after) {
    water?.sources.forEach(s => s.stop(context.currentTime+after));
    water = null;
  }
  function fade(gain) { gain.gain.setTargetAtTime(0,context.currentTime,.06); }
  const sound = (id, rate = 1, gain = 1) => play(context,id,{rate,gain,out:bus});

  // ---------- one beat each, `k` goes from 0 to 1 over a warning ----------

  const beats = {
    clack(i) { sound('boss-tick-metal',1.26**i); },
    glint() { sound('boss-glint'); },
    plate(k) { sound('boss-tick-plate',1.15-.35*k,.7+.3*k); },
    wood(k) { sound('boss-tick-wood',1,.7+.3*k); },
    hum(k) { sound('boss-hum',2**(k*.75),.6+.4*k); },
    swell(k) { sound('water-swell',.9+.25*k,.6+.4*k); },
    stamp(k) { sound('boss-stamp',1,.7+.3*k); },
    swing() { sound('boss-swing'); },
    sweep() { sound('boss-sweep'); },
    thud() { sound('boss-slam',1.1,.6); },
    groan(k) { sound('boss-groan',k); },
    grind() { sound('boss-grind'); },
    rise() { sound('water-surge',.9,.7); },
    fall() { sound('boss-fall'); },
    knell() { sound('bell-toll',.5); }
  };

  return {
    bell(i) { if (open()) sound('bell-toll',bells[i] ?? .75); },
    slam() { if (open()) sound('boss-slam'); },
    flow() { if (open()) sound('water-surge'); },
    splash() { if (open()) sound('water-splash'); },
    // After every step of the rules: the signs before the attacks, blows on the guardian, its change and its death.
    follow(boss) {
      const heard = open(), lost = boss.health < health;
      health = boss.health;
      if (boss.state !== state) {
        // Back to sleep: the hero has fallen or left, and the fight must not sound on behind him.
        if (heard && boss.state === 'sleep') { fade(bus); bus = channel(1); }
        state = boss.state;
        last = 0;
      }
      const from = last;
      last = boss.t;
      if (quiet) quiet--;
      if (!heard) return;
      for (const [at,name,k] of score[state] ?? []) if (at > from && at <= boss.t) beats[name](k);
      for (const e of boss.events) {
        if (e.kind === 'reel') sound('boss-reel');
        else if (e.kind === 'bell' && state !== 'shift') sound('bell-knock');
      }
      // A dull knock on the shell; on the open gills it is wet.
      if (lost && !quiet) { quiet = 5; sound(boss.open ? 'hit-gill' : 'hit-bell'); }
    },
    // Each frame, with the place of the player: the water of the chamber, and the bells that still hum while nobody fights.
    room(x, z, level) {
      const u = x-cx, v = -z-cy, away = Math.hypot(Math.max(west-u,0,u-east),Math.max(south-v,0,v-north));
      const ctx = open();
      if (!ctx || ctx.currentTime < next) return;
      const now = ctx.currentTime, near = Math.max(0,1-away/carries);
      next = now+.12;
      if (!near) {
        if (water) { fade(water.gain); still(.5); }
        return;
      }
      if (!water) {
        if (noise?.sampleRate !== ctx.sampleRate) {
          noise = ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
          const data = noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = 2*Math.random()-1;
        }
        const gain = channel(0), filters = [['bandpass',.6],['lowpass',.5]].map(([type,q]) => {
          const filter = ctx.createBiquadFilter();
          filter.type = type;
          filter.Q.value = q;
          filter.connect(gain);
          return filter;
        });
        const sources = filters.map((filter,i) => {
          const source = ctx.createBufferSource();
          source.buffer = noise;
          source.loop = true;
          source.playbackRate.value = i ? .5 : .83;
          source.connect(filter);
          source.start(now);
          return source;
        });
        filters[1].frequency.value = 140;
        water = {gain,sources,filter:filters[0]};
      }
      // It laps slowly, and runs louder and lower once it has risen.
      const high = Math.max(0,Math.min(1,(level-waters[0])/(waters[1]-waters[0]))), lap = .5+.3*Math.sin(now*.9)+.2*Math.sin(now*2.3);
      water.gain.gain.setTargetAtTime(near*near*(.03+.025*high)*(.7+.6*lap),now,.2);
      water.filter.frequency.setTargetAtTime(520-120*high+150*lap,now,.3);
      if (now < murmur) return;
      murmur = now+14+10*Math.random();
      // Never while it fights: there the bells count down to the ring.
      if (near === 1 && (state === 'sleep' || state === 'dead')) sound('bell-toll',bells[Math.floor(Math.random()*3)]/2,.3);
    },
    // When the chamber is put away.
    stop() {
      if (!context) return;
      if (!line() || context.state !== 'running') return cut();
      fade(bus);
      if (water) { fade(water.gain); still(.5); }
      context = out = bus = null;
    }
  };
}
