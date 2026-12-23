// Blade segments against capsules. Points are [x, y, z] in metres.
const mix = (a,b,k) => a.map((v,i) => v+(b[i]-v)*k);
const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
const span = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));

// Shortest distance between segments ab and cd, and the point halfway between the two nearest points.
export function segmentGap(a,b,c,d) {
  const u = b.map((v,i) => v-a[i]), v = d.map((w,i) => w-c[i]), w = a.map((x,i) => x-c[i]);
  const uu = dot(u,u), vv = dot(v,v), uv = dot(u,v), uw = dot(u,w), vw = dot(v,w);
  const cross = uu*vv-uv*uv;
  let s = cross > 1e-9*uu*vv ? clamp((uv*vw-vv*uw)/cross,0,1) : 0;
  const t = vv ? clamp((uv*s+vw)/vv,0,1) : 0;
  s = uu ? clamp((uv*t-uw)/uu,0,1) : 0;
  const p = mix(a,b,s), q = mix(c,d,t);
  return {gap:span(p,q),point:mix(p,q,.5)};
}

// Nothing can touch before the blade has covered the remaining gap, so each look skips that far ahead.
function touch([a0,b0],[a1,b1],capsule,slack) {
  const travel = Math.max(span(a0,a1),span(b0,b1)), limit = capsule.radius+slack;
  for (let k = 0;;) {
    const {gap,point} = segmentGap(mix(a0,a1,k),mix(b0,b1,k),capsule.a,capsule.b);
    if (gap <= limit) return {at:k,point};
    if (k === 1 || !travel) return null;
    k = Math.min(1,k+Math.max(gap-limit,.0005)/travel);
  }
}

// blade(k) gives [hilt, tip] at fraction k of one step. struck holds the ids this attack has already hit.
// slack is how far outside the blade still counts.
export function sweep(blade,targets,struck,slack) {
  const ends = [blade(0),blade(1)];
  const n = clamp(Math.ceil(Math.max(span(ends[0][0],ends[1][0]),span(ends[0][1],ends[1][1]))/.15),1,16);
  const path = Array.from({length:n+1},(_,i) => blade(i/n));
  const hits = [];
  for (const {id,capsules} of targets) {
    if (struck.has(id)) continue;
    let first = null;
    for (let i = 0; i < n && !first; i++) {
      for (const capsule of capsules) {
        const found = touch(path[i],path[i+1],capsule,slack);
        if (found && !(first?.at <= (i+found.at)/n)) first = {target:id,point:found.point,at:(i+found.at)/n};
      }
    }
    if (first) { struck.add(id); hits.push(first); }
  }
  return hits.sort((a,b) => a.at-b.at);
}
