import {grove} from './grove.mjs';
// Metres, +X east, -Z north. Local origin = the gate (Demo z=48).
import {shell,market,furnishing} from './layout.mjs';
export const spawn = { x: 0, z: 10, yaw: 0, pitch: .105 };
export const radius = .32;
export const wings = [-1,1].flatMap(s=>[8,12,16,20].map(x=>x*s));
export const houses = [-1,1].flatMap(s=>[-8,-17].map(z=>[s*12,z])).concat([[-10,-42],[16.6,-26],[-16.6,-26]]);
export const lamps = [-1,1].flatMap(s=>[6,-5,-15,-21,-32].map(z=>[s*(z===-32?8.15:4.7),z]));
// Studio v0.1 gate (pier + base trim), parapet and wall proxies.
// Fixed 1.75m player always clears the arch. Rectangles: centre X,Z, width,depth.
export const solids = [
  ...grove.map(([x,z,r])=>[x,z,r*2,r*2]),
  ...[-1,1].flatMap(s=>[[s*2.65,0,1.74,1.56],[s*4.65,0,2.62,.94]]),
  ...wings.map(x=>[x,0,4,.54]),
  ...houses.map(([x,z])=>[x,z,7.4,8.1]),
  ...lamps.map(([x,z])=>[x,z,.5,.5]),
  [0,-28,4,4],[6,-47.15,.66,.61],...shell,...market,...furnishing.map(([, ...rect])=>rect)
];
export function clear(x,z) {
  if (Math.abs(x)>19-radius || z>16-radius || z< -52+radius) return false;
  return !solids.some(([cx,cz,w,d]) =>
    Math.max(0,Math.abs(x-cx)-w/2)**2 + Math.max(0,Math.abs(z-cz)-d/2)**2 < radius**2);
}
export function look(p,dx,dy) {
  p.yaw -= dx*.003;
  p.pitch = Math.min(1.35,Math.max(-1.35,p.pitch-dy*.003));
}
export function step(p,side,forward,dt,fast=false) {
  const speed=(fast?5.6:3.2)*Math.max(0,Math.min(dt,.05))/Math.max(1,Math.hypot(side,forward));
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  const dx=(side*c-forward*s)*speed,dz=(-side*s-forward*c)*speed;
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.065));
  for(let i=0;i<n;i++){
    if(clear(p.x+dx/n,p.z)) p.x+=dx/n;
    if(clear(p.x,p.z+dz/n)) p.z+=dz/n;
  }
}
