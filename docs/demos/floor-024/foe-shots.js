// What monsters throw. Each thing in the air meets the player like a weapon: a short line that moves. No Three.js here.
import { shots as kinds } from './foe-data.js';

const most = 6;

export function createShots(stand) {
  const all = Array.from({length:most},(_,i) => {
    const shot = {id:'shot-'+i,live:false,kind:'nut',x:0,y:0,z:0,px:0,py:0,pz:0,vx:0,vy:0,vz:0,age:0,damage:0,reach:0,struck:new Set(),foot:[0,0,0],heavy:false,glint:false,
      get striking() { return shot.live && shot.age > 0; },
      blade(k) {
        const x = shot.px+(shot.x-shot.px)*k, y = shot.py+(shot.y-shot.py)*k, z = shot.pz+(shot.z-shot.pz)*k;
        return [[x,y,z],[x,y+.01,z]];
      },
      // Whatever it met, it is gone.
      landed() { shot.live = false; },
      parried() {}
    };
    return shot;
  });
  return {
    all,
    // From a point towards the player's chest, as the place is now.
    send(foe, {kind}, damage, x, y, z, player) {
      const shot = all.find(s => !s.live), {speed,fall,radius} = kinds[kind];
      if (!shot) return null;
      const dx = player.x-x, dz = player.z-z, time = Math.max(.12,Math.hypot(dx,dz)/speed);
      Object.assign(shot,{live:true,kind,x,y,z,px:x,py:y,pz:z,vx:dx/time,vz:dz/time,vy:(player.y+1.05-y)/time+fall*time/2,age:0,damage,reach:radius});
      // The player turns his guard to where it comes from.
      shot.foot[0] = foe.x;
      shot.foot[1] = foe.y;
      shot.foot[2] = foe.z;
      shot.struck.clear();
      return shot;
    },
    step(emit) {
      for (const shot of all) {
        if (!shot.live) continue;
        const {fall,life} = kinds[shot.kind];
        shot.px = shot.x;
        shot.py = shot.y;
        shot.pz = shot.z;
        shot.vy -= fall/60;
        shot.x += shot.vx/60;
        shot.y += shot.vy/60;
        shot.z += shot.vz/60;
        const ground = stand(shot.x,shot.z,shot.foot[1]);
        if (++shot.age > life || shot.y < (ground ?? shot.foot[1])+.05) {
          shot.live = false;
          emit(shot.kind === 'drop' ? 'splash' : 'clink',shot,shot.x,shot.y,shot.z);
        }
      }
    },
    clear() { for (const shot of all) shot.live = false; }
  };
}
