import { rim } from './map-state.js';
import { local } from './city-map.js';
import { legend } from './map-marks.js';
const ink = {lake:'#123f4d',deep:'#0c2d3a',land:'#d8c9a3',edge:'#fff3d2',road:'#f2dfb0',faint:'#8fb3b5',player:'#ffffff',goal:'#ffb347',stone:'#6fe6e0'};

function trace(ctx, points, project, close) {
  ctx.beginPath();
  points.forEach((p,i) => { const [x,y] = project(p); i ? ctx.lineTo(x,y) : ctx.moveTo(x,y); });
  if (close) ctx.closePath();
}

function arrow(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0,-size); ctx.lineTo(size*.7,size*.8); ctx.lineTo(0,size*.4); ctx.lineTo(-size*.7,size*.8);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0b2530';
  ctx.lineWidth = size*.28;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function label(ctx, text, x, y, size, color = '#fff') {
  ctx.font = `600 ${size}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size*.3;
  ctx.strokeStyle = '#0b2530';
  ctx.strokeText(text,x,y);
  ctx.fillStyle = color;
  ctx.fillText(text,x,y);
}

// Draws onto two square canvases handed to whichever interface is installed.
// `shops()` gives small round marks [{center,label,color}] for the places the player may enter now (the HUD only draws the canvas).
export const serviceRadius = 100, serviceSpan = 1500;
// How many shop and people marks the circle holds: fewer when they have to be drawn large.
export const serviceCount = grow => grow > 1.5 ? 4 : 8; // metres: the circle and the full map show shops and people when this close

export function createMapView(state, mini, full, city, stones = () => [], shops = () => []) {
  mini.width = mini.height = 256;
  full.width = full.height = 1400;
  const view = {x:500,y:1520,span:4300}; // map point in the centre and metres across
  // Unfinished places are always marked. Finished ones wait until the player learns of them.
  const visible = id => state.level(id) !== 'unknown' || !state.places.find(p => p.id === id).open;
  const clampView = () => {
    view.span = Math.min(7700,Math.max(160,view.span));
    view.x = Math.min(3850,Math.max(-3850,view.x));
    view.y = Math.min(3850,Math.max(-3850,view.y));
  };
  const projection = (size,x,y,span) => ([px,py]) => [size/2+(px-x)*size/span,size/2-(py-y)*size/span];

  function lines(ctx, project, scale, floor, all) {
    for (const route of state.routes) {
      const walked = state.walked(route.id);
      // A dashed line must not give away a place the player has not found.
      if (route.open ? !walked : !all || !visible(route.from) || !visible(route.to)) continue;
      trace(ctx,route.points,project);
      ctx.lineCap = 'round';
      ctx.setLineDash(route.open ? [] : [floor*2.5,floor*3]);
      const width = route.open ? Math.max(floor,route.width*scale) : floor*.7;
      if (route.open) {
        ctx.lineWidth = width+floor*.9;
        ctx.strokeStyle = '#0b2530';
        ctx.stroke();
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = route.open ? ink.road : ink.faint;
      ctx.stroke();
      ctx.setLineDash([]);
      for (const stop of route.stops ?? []) {
        trace(ctx,stop.polygon,project,true);
        ctx.fillStyle = ink.road;
        ctx.fill();
      }
    }
  }
  function land(ctx, place, project, width) {
    const level = state.level(place.id);
    trace(ctx,place.outline,project,true);
    ctx.setLineDash(place.open ? [] : [width*3,width*3]);
    if (place.open) { ctx.globalAlpha = level === 'chart' ? .45 : 1; ctx.fillStyle = ink.land; ctx.fill(); }
    ctx.lineWidth = width;
    ctx.strokeStyle = place.open ? ink.edge : ink.faint;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }

  // Streets and roofs of the main city, drawn once and then scaled like a picture.
  const plan = city && mini.cloneNode(), reach = 190;
  if (plan) {
    plan.width = plan.height = 1520;
    const ctx = plan.getContext('2d'), project = projection(1520,0,0,reach*2);
    const fill = (ring,color) => { trace(ctx,ring,project,true); ctx.fillStyle = color; ctx.fill(); };
    for (const isle of city.islands) {
      fill(isle.polygon,ink.land);
      ctx.lineWidth = 5;
      ctx.strokeStyle = ink.edge;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    for (const b of city.bridges) {
      trace(ctx,b.path,project);
      for (const [extra,color] of [[8,'#0b2530'],[0,ink.road]]) {
        ctx.lineWidth = b.width*4+extra;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
    for (const b of city.buildings) {
      const {width:w,depth:d,gate} = city.types[b.type];
      if (!gate) fill([[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y]) => local(b,x/2,y/2)),'#8d7f68');
    }
  }
  function streets(ctx, project) {
    const [x0,y0] = project([-reach,reach]), [x1] = project([reach,reach]);
    ctx.drawImage(plan,x0,y0,x1-x0,x1-x0);
  }

  return {
    mini(point, heading, goal) {
      const ctx = mini.getContext('2d'), size = 256, c = size/2, radius = state.radius;
      const project = projection(size,point[0],point[1],radius*2);
      ctx.clearRect(0,0,size,size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(c,c,c-3,0,7);
      ctx.clip();
      ctx.fillStyle = ink.lake;
      ctx.fillRect(0,0,size,size);
      for (const ring of [.33,.66]) {
        ctx.beginPath();
        ctx.arc(c,c,c*ring,0,7);
        ctx.strokeStyle = '#ffffff1f';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      lines(ctx,project,size/radius/2,7,false);
      for (const place of state.places) {
        const level = state.level(place.id);
        if (!place.open || level === 'unknown') continue;
        if (level === 'seen') label(ctx,'？',...project(place.center),42,ink.goal);
        else if (plan && place.id === 'panareze') streets(ctx,project);
        else land(ctx,place,project,5);
      }
      // Shops and people only while the circle is zoomed in on a place, so the wide view of the roads stays clear.
      // On a small circle (a phone) the marks grow to stay readable, and only the nearest few are drawn.
      const grow = Math.min(2.6,Math.max(1,size/(mini.clientWidth || size)*.8));
      const near = shops().filter(m => !m.service || state.radius <= serviceRadius)
        .map(m => ({...m,far:Math.hypot(m.center[0]-point[0],m.center[1]-point[1])}))
        .sort((a,b) => a.far-b.far);
      const drawn = [];
      for (const {center,label:text,color,service} of [...near.filter(m => !m.service),...near.filter(m => m.service)]) {
        const [x,y] = project(center);
        if (Math.hypot(x-c,y-c) > c-14*grow) continue;
        // A mark that would cover one already drawn is left for the full map.
        if (service && (drawn.length >= serviceCount(grow) || drawn.some(([dx,dy]) => Math.hypot(x-dx,y-dy) < 19*grow))) continue;
        if (service) drawn.push([x,y]);
        ctx.beginPath();
        ctx.arc(x,y,9*grow,0,7);
        ctx.fillStyle = color;
        ctx.strokeStyle = '#0b2530';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fill();
        label(ctx,text,x,y,13*grow,'#0b2530');
      }
      if (goal) {
        const {angle,distance,outside} = rim(point,goal,radius*.86);
        if (outside) {
          const r = c-24, sin = Math.sin(angle), cos = Math.cos(angle);
          arrow(ctx,c+sin*r,c-cos*r,angle,17,ink.goal);
          label(ctx,distance < 1000 ? Math.round(distance)+' m' : (distance/1000).toFixed(1)+' km',c,cos < -.5 ? c-62 : c+74,36,ink.goal);
        } else {
          const [x,y] = project(goal);
          ctx.beginPath();
          ctx.arc(x,y,11,0,7);
          ctx.fillStyle = ink.goal;
          ctx.strokeStyle = '#0b2530';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.fill();
        }
      }
      arrow(ctx,c,c,heading,19,ink.player);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(c,c,c-4,0,7);
      ctx.strokeStyle = '#d9ae70';
      ctx.lineWidth = 6;
      ctx.stroke();
      label(ctx,'北',c,20,24);
    },
    full(point, heading, goal, chosen) {
      const ctx = full.getContext('2d'), size = full.width;
      const project = projection(size,view.x,view.y,view.span), scale = size/view.span;
      ctx.fillStyle = ink.deep;
      ctx.fillRect(0,0,size,size);
      const [ox,oy] = project([0,0]);
      ctx.beginPath();
      ctx.arc(ox,oy,3850*scale,0,7);
      ctx.fillStyle = ink.lake;
      ctx.fill();
      lines(ctx,project,scale,6,true);
      // Keep names at 14 px on screen however small the panel is.
      const pixel = size/(full.clientWidth || 600), font = 14*pixel, taken = [];
      // Names go above their place, or below when that spot is taken, or are left out.
      function name(text, x, y, reach, height, color) {
        const width = text.length*height;
        for (const at of [y-reach-height*.8,y+reach+height*.8]) {
          const box = [x-width/2,at-height*.6,x+width/2,at+height*.6];
          if (taken.some(b => box[0]<b[2] && box[2]>b[0] && box[1]<b[3] && box[3]>b[1])) continue;
          taken.push(box);
          return label(ctx,text,x,at,height,color);
        }
      }
      const shown = state.places.filter(p => visible(p.id)).map(place => {
        const [x,y] = project(place.center);
        const reach = Math.max(...place.outline.map(p => Math.hypot(p[0]-place.center[0],p[1]-place.center[1])))*scale;
        return {place,x,y,level:state.level(place.id),reach:Math.max(reach,6*pixel)};
      });
      for (const {place,x,y,reach,level} of shown) {
        if (place.open && level === 'seen') continue;
        if (plan && place.id === 'panareze' && reach > 12*pixel) streets(ctx,project);
        else if (reach > 6*pixel) land(ctx,place,project,2*pixel);
        else { // Too small to read at this zoom, so use a fixed mark.
          ctx.beginPath();
          ctx.arc(x,y,6*pixel,0,7);
          ctx.fillStyle = ink.land;
          ctx.strokeStyle = '#0b2530';
          ctx.lineWidth = 2*pixel;
          ctx.stroke();
          ctx.fill();
        }
      }
      for (const {place,x,y,reach,level} of shown.sort((a,b) => b.place.open-a.place.open)) {
        const known = level === 'walked' || level === 'chart';
        if (place.open) name(known ? place.name : '？',x,y,reach,font,known ? '#fff' : ink.goal);
        else name(known ? place.name : '尚未開放',x,y,reach,font*.9,'#c5d9d9');
      }
      // Ripple rings on every stone the player can travel to.
      for (const {place,usable} of stones()) {
        if (!usable) continue;
        const [x,y] = project(place.stone), picked = place.id === chosen;
        for (const [width,color] of [[5,'#0b2530'],[2.2,picked ? ink.goal : ink.stone]]) {
          for (const r of picked ? [5,9,13] : [4.5,8.5]) {
            ctx.beginPath();
            ctx.arc(x,y,r*pixel,0,7);
            ctx.strokeStyle = color;
            ctx.lineWidth = width*pixel;
            ctx.stroke();
          }
        }
      }
      const zoomed = view.span <= serviceSpan;
      for (const {center,label:text,color,service} of shops()) {
        if (service && !zoomed) continue;
        const [x,y] = project(center);
        if (x < 0 || y < 0 || x > size || y > size) continue;
        ctx.beginPath();
        ctx.arc(x,y,7*pixel,0,7);
        ctx.fillStyle = color;
        ctx.strokeStyle = '#0b2530';
        ctx.lineWidth = 2.5*pixel;
        ctx.stroke();
        ctx.fill();
        label(ctx,text,x,y,10*pixel,'#0b2530');
      }
      if (goal) {
        const [x,y] = project(goal);
        ctx.beginPath();
        ctx.arc(x,y,10*pixel,0,7);
        ctx.strokeStyle = ink.goal;
        ctx.lineWidth = 2.5*pixel;
        ctx.stroke();
      }
      arrow(ctx,...project(point),heading,9*pixel,ink.player);
      // The legend of the marks, bottom right; zoom in on the town to see them.
      {
        const row = font*1.35, w = font*7.2, h = row*(legend.length+1)+font*.6, x0 = size-w-12*pixel, y0 = size-h-12*pixel;
        ctx.fillStyle = '#0b2530d0';
        ctx.fillRect(x0,y0,w,h);
        label(ctx,zoomed ? '圖例' : '放大城鎮可見圖例標記',x0+w/2,y0+row*.7,font*(zoomed ? 1 : .75),'#c5d9d9');
        legend.forEach((l,i) => {
          const y = y0+row*(i+1.6), x = x0+font*1.1;
          ctx.beginPath();
          ctx.arc(x,y,7*pixel,0,7);
          ctx.fillStyle = l.color;
          ctx.fill();
          label(ctx,l.label,x,y,10*pixel,'#0b2530');
          ctx.textAlign = 'left';
          ctx.fillStyle = '#fff';
          ctx.font = font*.85+'px system-ui';
          ctx.fillText(l.text,x+font,y);
          ctx.textAlign = 'center';
        });
      }
      const metres = [20,50,100,200,500,1000,2000].find(m => m*scale > 60*pixel) ?? 2000;
      const left = 16*pixel, foot = size-16*pixel;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2*pixel;
      ctx.beginPath();
      ctx.moveTo(left,foot); ctx.lineTo(left+metres*scale,foot);
      ctx.stroke();
      label(ctx,metres < 1000 ? metres+' 公尺' : metres/1000+' 公里',left+metres*scale/2,foot-font,font*.9);
      arrow(ctx,size-24*pixel,24*pixel,0,9*pixel,'#fff');
      label(ctx,'北',size-24*pixel,44*pixel,font);
    },
    pan(dx, dy) { view.x -= dx*view.span; view.y += dy*view.span; clampView(); },
    zoom(factor, x, y) {
      const before = view.span;
      view.span /= factor;
      clampView();
      view.x += (x-.5)*(before-view.span);
      view.y -= (y-.5)*(before-view.span);
      clampView();
    },
    // x and y run from 0 to 1 across the canvas.
    pick(x, y) {
      const px = view.x+(x-.5)*view.span, py = view.y-(y-.5)*view.span;
      let best = null, near = view.span*.06;
      for (const place of state.places) {
        if (!visible(place.id)) continue;
        const reach = Math.hypot(place.center[0]-px,place.center[1]-py);
        if (reach < near || reach < 110 && !best) { best = place; near = reach; }
      }
      return best?.id;
    }
  };
}
