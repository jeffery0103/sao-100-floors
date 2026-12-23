import * as town from '../../shared/town-life/walk.js';
import {clear} from './movement.mjs';
import {shops,stalls} from './layout.mjs';

// S28 uses east/north. Scene uses east/south. No alternate path solver.
export const enhanced=typeof town.chat==='function';
const free=(x,y)=>clear(x,-y);
export function population(mobile=false){
  let seed=74263;
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function route(id,points,loop=true,width=1.2){
    const r=town.routeFrom([],{id,points,loop},{round:1.6});
    town.fit(r,free,width);
    return r;
  }
  const street=route('avenue',[[-1.85,3],[1.85,3],[1.85,21],[-1.85,21]]);
  const ring=route('waystone',[[3.42,22],[3.42,32.5],[-3.42,32.5],[-3.42,22]],true,.8);
  const toInn=route('amber-key',[[.3,10],[.3,21],[3.2,22],[3.2,29],[6.72,30],[6.72,35.1]],false,.8);
  const routes=[street,ring,toInn];
  const crowd=town.createCrowd(routes,mobile?6:13,{rng,pairs:.38,room:1.05,meander:.29});
  const keepers=shops.map(({x,z})=>({x:Math.sign(x)*7.58,y:-z,yaw:-Math.sign(x)*Math.PI/2}));
  for(const [x,z] of stalls)keepers.push({x,y:-z+.54,yaw:0});
  keepers.push({x:6,y:47.15,yaw:0,maren:true});
  const browsers=[-1,1].map((s,i)=>{
    const r=route('supplies'+i,[[s*3.16,5],[s*3.16,19]],false,.8);
    const stops=town.stopsFor(r,shops.map(o=>({kind:'cart',center:[o.x,-o.z]})),{gap:6});
    return town.createWalker(r,{rng,start:i?7:1,lane:0,stops,speed:1.05});
  });
  const people=[...crowd.members,...browsers,...keepers];
  const player={x:0,y:0},target=[0,0];
  return {people,routes,crowd,browsers,keepers,update(dt,p,hours=15.25){
    target[0]=player.x=p.x;target[1]=player.y=-p.z;
    crowd.update(dt,hours,player,browsers);
    for(const w of browsers)w.update(dt,target,free,crowd.members);
    town.chat?.(browsers,rng);
  }};
}
