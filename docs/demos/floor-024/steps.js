// Footsteps by the material under the walker (sfx/footstep-<material>-<1..3>.json), and what the monsters say.
// No DOM and no Three.js here.
const stride = {walk:.9,run:1.7}; // metres between two footfalls
const runAt = 3.6; // m/s above which the walker runs

// The ground under the player: a zone id (null outside every place), whether a road is under the feet, and the height.
// `snow` is the cold snap of the year-end event, which lies on the town and the harbour.
export function materialOf(zone, road, height, snow = false) {
  if (snow && (zone === 'panareze' || zone === 'dawn-harbor')) return 'snow';
  if (zone === 'dawn-harbor' || zone === 'pontoon-market') return 'wood';
  if (zone === 'reed-shore') return height > 1 ? 'wood' : 'mud';
  if (zone === 'sunken-town') return height < -.1 ? 'water' : 'stone';
  if (zone === 'old-sluice' || zone === 'bellback-arena') return 'grate';
  if (zone === 'panareze' || zone === 'exit-025' || road) return 'stone';
  return 'mud';
}

// `play(id, {pitch,gain})`. Call `update` every frame with where the player stands and whether he is on the ground and free to walk.
export function createFootsteps({play, random = Math.random}) {
  let last = null, walked = 0, variant = 0;
  return {
    update({x,z,height,zone,road,walking,snow}, dt) {
      const prev = last;
      last = [x,z];
      if (!prev || !walking || !dt) { walked = 0; return; }
      const moved = Math.hypot(x-prev[0],z-prev[1]);
      // A jump of several metres is a teleport or a ride, not a walk.
      if (moved > 2) { walked = 0; return; }
      const speed = moved/dt, running = speed > runAt;
      walked += moved;
      if (walked < stride[running ? 'run' : 'walk']) return;
      walked = 0;
      // Never the same variant twice in a row, and the pitch moves with the pace by no more than 5%.
      variant = (variant+1+Math.floor(random()*2))%3;
      play('footstep-'+materialOf(zone,road,height,snow)+'-'+(variant+1),{pitch:1+Math.max(-.05,Math.min(.05,(speed-3)*.02)),gain:running ? 1 : .8});
    }
  };
}

const lines = {
  crab:{warn:'crab-warn',attack:'crab-charge'},
  perch:{warn:'perch-warn',attack:'perch-leap'},
  wolf:{warn:'wolf-growl',attack:'wolf-leap'},
  slime:{warn:'slime-warn',attack:'slime-slam'},
  goblin:{warn:'goblin-taunt',attack:'goblin-throw'},
  guard:{warn:'guard-warn',attack:'guard-punch'}
};

// Watches the monsters in reach each frame and says what changed: the warning and the attack once each, and a fall. The blows
// on them sound in strike-sound.js, and the guardian in boss-sound.js. `list` is `foes.all`; `fell()` plays the fall.
export function createFoeSound({play, fell}) {
  const seen = new Map();
  return {
    update(list = []) {
      for (const foe of list) {
        const before = seen.get(foe.id)?.state ?? foe.state, set = lines[foe.kind];
        seen.set(foe.id,{state:foe.state});
        // The guardian has sounds of its own.
        if (foe.phase !== undefined || foe.state === before) continue;
        if (foe.state === 'dead' && !foe.gone) fell();
        else if (foe.state === 'warning' && set) play(set.warn);
        else if (foe.state === 'attack' && set) play(set.attack);
      }
    }
  };
}
