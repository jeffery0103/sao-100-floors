// Group photo (S37): the party steps in, takes a pose, the camera pushes in and a picture is taken by itself, then a
// preview offers to save or share, to take another with the next pose, or to close. The floor brings the heroes, the
// pose data and the checks; this module owns the order, the camera, the picture and the preview.
import { PHOTO_DEFAULTS, layoutFor, placeParty, entryPoint, nearestLandmark, partyHeading, frameShot, watermarkText, readiness,
  createTimeline, headingTo } from './group-photo-core.js';

const smooth = t => t*t*(3-2*t);
const lerp = (a, b, t) => a+(b-a)*t;
const angleLerp = (a, b, t) => a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

const STYLE = `
html.gp-busy .gp-hide-while-photo,html.gp-busy [data-gp-hide]{visibility:hidden!important}
.gp-button{width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.55);background:rgba(16,22,30,.62);color:#fff;
  display:grid;place-items:center;cursor:pointer;padding:0;touch-action:manipulation}
.gp-button svg{width:22px;height:22px}
.gp-button[aria-disabled=true]{opacity:.45}
.gp-preview{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(6,10,16,.72);font:15px system-ui,sans-serif;color:#fff}
.gp-preview{padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
.gp-card{position:relative;max-width:96vw;display:grid;gap:10px;justify-items:center}
.gp-card img{display:block;height:auto;--gp-room:calc(100dvh - 100px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  width:min(85vw,calc(var(--gp-room)*var(--gp-ar,1.7778)));border-radius:6px;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.gp-row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.gp-row button{min-height:44px;padding:0 18px;border-radius:22px;border:1px solid rgba(255,255,255,.6);background:rgba(20,30,44,.85);color:#fff;font:inherit;cursor:pointer}
.gp-row button.gp-main{background:#e8eef6;color:#122;border-color:#e8eef6}
.gp-close{position:absolute;top:-8px;right:-8px;width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.6);background:rgba(20,30,44,.9);color:#fff;font-size:18px;cursor:pointer}
.gp-note{opacity:.85;font-size:13px}
.gp-flash{position:fixed;inset:0;z-index:2147483001;background:#fff;pointer-events:none}
@media (max-width:700px){.gp-card img{width:min(94vw,calc(62dvh*var(--gp-ar,1.7778)))}.gp-row button{padding:0 14px}}
@media (max-height:520px){.gp-card{gap:6px}.gp-row button{min-height:38px}.gp-close{top:4px;right:4px}}
`;
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.6"/></svg>';

// The badge of the watermark: an original small crest, a diamond with a step pattern for the floors, drawn on a canvas.
export function drawWatermark(ctx, text, {width, height, scale = 1} = {}) {
  const w = width ?? ctx.canvas.width, h = height ?? ctx.canvas.height, size = Math.max(11,Math.round(w*.0115))*scale;
  ctx.save();
  ctx.font = `300 ${size}px "Segoe UI","Noto Sans TC","PingFang TC",system-ui,sans-serif`;
  const textWidth = ctx.measureText(text).width, badge = size*1.5, pad = size*1.1, x = pad, y = h-pad;
  ctx.globalAlpha = .78;
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = size*.35;
  ctx.strokeStyle = ctx.fillStyle = '#f4f1ea';
  ctx.lineWidth = Math.max(1,size*.09);
  const cx = x+badge/2, cy = y-badge/2;
  ctx.beginPath();
  ctx.moveTo(cx,cy-badge/2); ctx.lineTo(cx+badge/2,cy); ctx.lineTo(cx,cy+badge/2); ctx.lineTo(cx-badge/2,cy); ctx.closePath(); ctx.stroke();
  // Three steps rising to the right, for the tower's floors.
  ctx.beginPath();
  const s = badge*.13;
  ctx.moveTo(cx-2*s,cy+1.4*s); ctx.lineTo(cx-2*s,cy+.5*s); ctx.lineTo(cx-.6*s,cy+.5*s); ctx.lineTo(cx-.6*s,cy-.5*s);
  ctx.lineTo(cx+.8*s,cy-.5*s); ctx.lineTo(cx+.8*s,cy-1.5*s); ctx.lineTo(cx+1.6*s,cy-1.5*s);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillText(text,x+badge+size*.6,cy+size*.04);
  ctx.restore();
  return {width:badge+size*.6+textWidth,height:badge};
}

// options: see README. Returns {open, next, close, update, button, get busy, get phase, dispose}.
export function createGroupPhoto(options) {
  const {THREE, renderer, scene, camera, leader, companions = () => [], loadCompanion, poses, ground = () => 0, free = () => true,
    hideForShot = () => () => {}, canShoot = () => true, budget = () => true, landmarks = [], level = () => 'laptop',
    notify = () => {}, occluders = () => [], onBusy = () => {}, key = 'KeyP', root = document.body, labels = {},
    quality = {}, defaults = {}, look = () => {}} = options;
  const render = options.render ?? (() => renderer.render(scene,camera));
  const d = {...PHOTO_DEFAULTS,...defaults};
  const mark = options.watermark === false ? null : {on:true,date:true,...options.watermark};
  const text = {open:'合照',save:'儲存',share:'分享',again:'再拍一張',close:'關閉',half:'半身特寫',full:'全身＋背景',...labels};
  if (!document.getElementById('gp-style')) {
    const style = document.createElement('style'); style.id = 'gp-style'; style.textContent = STYLE; document.head.append(style);
  }
  let timeline = null, cast = [], restore = null, framing = 'half', view = null, from = null, landmark = null, heading = 0;
  let preview = null, blob = null, url = null, unclear = [], fovWas = camera.fov, solo = false, time = 0, winker = 0, wasHeading = 0;
  const buttons = new Set();
  let flash = null, flashAt = 0;

  // Portrait lighting while the party stands (as the floor's still-picture mode): a warm key on the faces from the
  // camera side and a cool rim from behind. options.faceLight false leaves the scene's own light alone.
  const lightOpt = options.faceLight === false ? null : {key:0xfff0e0,keyPower:2,rim:0xa8c8ff,rimPower:3.5,...options.faceLight};
  let rig = null;
  function faceLights(on) {
    if (!lightOpt) return;
    if (on && !rig) {
      const key = new THREE.SpotLight(lightOpt.key,0,8,.5,.6,1.5), rim = new THREE.SpotLight(lightOpt.rim,0,8,.6,.5,1.5);
      key.name = 'GroupPhoto key light'; rim.name = 'GroupPhoto rim light';
      rig = {key,rim}; scene.add(key,key.target,rim,rim.target);
    } else if (!on && rig) {
      for (const l of [rig.key,rig.rim]) { scene.remove(l,l.target); l.dispose(); }
      rig = null;
    }
  }
  function aimLights(k) {
    if (!rig || !cast.length) return;
    const n = cast.length, at = new THREE.Vector3(cast.reduce((s,c) => s+c.spot.x,0)/n,Math.min(...cast.map(c => c.y))+1.5,cast.reduce((s,c) => s+c.spot.z,0)/n);
    const lens = camera.position;
    rig.key.position.copy(at).lerp(lens,.45); rig.key.position.y += .5; rig.key.target.position.copy(at);
    rig.rim.position.copy(at).lerp(lens,-.6); rig.rim.position.y += 1.2; rig.rim.target.position.copy(at);
    rig.key.intensity = lightOpt.keyPower*k; rig.rim.intensity = lightOpt.rimPower*k;
  }
  function setBusy(on) {
    document.documentElement.classList.toggle('gp-busy',on);
    faceLights(on);
    look(on);
    onBusy(on);
    refresh();
  }
  function refresh() {
    const r = readiness({busy:!!timeline,canShoot,budget});
    for (const b of buttons) b.setAttribute('aria-disabled',String(!r.ok));
  }

  // Hides what stands between the camera and the party, and props in the near half of the picture (a notice board in
  // the foreground), and moves the camera in or up past what cannot be hidden. Things over 12 m (houses, ground) stay.
  function clearView(pos, look, fov = camera.fov) {
    const keep = new Set(cast.map(c => c.actor.object).filter(Boolean)), box = new THREE.Box3(), size = new THREE.Vector3(), p = new THREE.Vector3();
    const a = new THREE.Vector3(...pos), heads = cast.map(c => new THREE.Vector3(c.x,c.y+1.5,c.z)), hidden = [];
    const kept = o => { for (let n = o; n; n = n.parent) if (keep.has(n)) return true; return false; };
    // Solid things (walls) cannot be hidden: come in along the line, then go up.
    const solid = occluders();
    if (solid.length) {
      const ray = new THREE.Raycaster(), target = new THREE.Vector3(...look);
      for (let k = 0; k < 8; k++) {
        const dir = target.clone().sub(a), far = dir.length();
        ray.set(a,dir.normalize()); ray.far = far-.8;
        if (!ray.intersectObjects(solid,true).length) break;
        if (k < 4) a.lerp(target,.18); else a.y += .6;
      }
    }
    const ahead = new THREE.Vector3(...look).sub(a), reach = ahead.length(), c = new THREE.Vector3();
    ahead.normalize();
    const wide = Math.tan(fov*Math.PI/360)*Math.max(1,innerWidth/Math.max(1,innerHeight));
    scene.traverse(o => {
      if (!o.visible || !o.isMesh || o.isInstancedMesh || kept(o)) return;
      box.setFromObject(o);
      if (box.isEmpty() || box.getSize(size).length() > 12) return;
      // In the near half of the picture: in front of the camera, inside the frame, well short of the party.
      box.getCenter(c).sub(a);
      const along = c.dot(ahead);
      if (along > .3 && along < reach*.6 && c.addScaledVector(ahead,-along).length() < along*wide+size.length()/2) { o.visible = false; hidden.push(o); return; }
      box.expandByScalar(.15);
      for (const head of heads) for (let i = 1; i < 16; i++) {
        if (!box.containsPoint(p.lerpVectors(a,head,i/16))) continue;
        o.visible = false; hidden.push(o); return;
      }
    });
    unclear.push(...hidden);
    return a.toArray();
  }

  function aimAt(shot) {
    camera.position.set(...shot.pos);
    camera.lookAt(...shot.look);
    if (camera.fov !== shot.fov) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
  }
  // How much of the picture something that cannot be hidden covers in front of the party (up to 80% of the way to
  // it): rays on a 5 x 3 grid.
  function clutter(shot, keep = new Set(cast.map(c => c.actor.object).filter(Boolean))) {
    const eye = camera.clone(), ray = new THREE.Raycaster();
    eye.position.set(...shot.pos); eye.fov = shot.fov; eye.lookAt(...shot.look); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
    const reach = eye.position.distanceTo(new THREE.Vector3(...shot.look));
    const shown = o => { for (let n = o; n; n = n.parent) { if (!n.visible) return false; if (keep.has(n)) return false; } return true; };
    let n = 0;
    for (const x of [-.8,-.4,0,.4,.8]) for (const y of [-.5,0,.5]) {
      ray.setFromCamera({x,y},eye); ray.far = reach*.8;
      if (ray.intersectObjects(scene.children,true).some(h => h.object.isMesh && shown(h.object))) n++;
    }
    return n;
  }
  function shotFor(kind) {
    const spots = cast.map(c => c.spot), y = Math.min(...cast.map(c => c.y));
    const shot = frameShot({spots,ground:y,heading,framing:kind,aspect:innerWidth/Math.max(1,innerHeight),landmark:kind === 'full' ? landmark : null,
      raise:timeline?.pose?.raise ?? 0,d});
    shot.pos = clearView(shot.pos,shot.look,shot.fov);
    return shot;
  }

  // The way the party faces. A whole-body picture would look past a building corner or a stall roof that cannot be
  // hidden: if one stands in front, the party turns (up to 30 degrees each way) to where the least of it is covered,
  // and the camera with it, so that the faces still look into the lens.
  function facing(at, want, y) {
    const keep = new Set([leader.object].filter(Boolean)), aspect = innerWidth/Math.max(1,innerHeight);
    let best = want, worst = Infinity;
    for (const turn of [0,15,-15,30,-30]) {
      const h = want+turn*Math.PI/180, {spots} = placeParty({at,heading:h,free,...layoutFor(aspect,d)});
      const n = clutter(frameShot({spots,ground:y,heading:h,framing:'full',aspect,landmark,d}),keep);
      if (n < worst) { best = h; worst = n; }
      if (!n) break;
    }
    return best;
  }
  async function open() {
    const r = readiness({busy:!!timeline,canShoot,budget});
    if (!r.ok) { notify(r.reason); refresh(); return false; }
    solo = r.solo;
    if (r.note) notify(r.note);
    const at = leader.where(), phone = level() === 'phone';
    landmark = nearestLandmark([at.x,at.z],typeof landmarks === 'function' ? landmarks() : landmarks,d.landmarkReach);
    wasHeading = at.heading;
    heading = facing([at.x,at.z],partyHeading([at.x,at.z],at.heading,landmark),at.y);
    const ids = solo ? [] : companions().slice(0,2);
    const layout = placeParty({at:[at.x,at.z],heading,count:1+ids.length,free,...layoutFor(innerWidth/Math.max(1,innerHeight),d)});
    framing = 'half';
    timeline = createTimeline({poses,d});
    timeline.start();
    restore = hideForShot();
    from = {pos:camera.position.toArray(),look:camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3())).toArray(),fov:camera.fov};
    fovWas = camera.fov;
    setBusy(true);
    const center = layout.spots.find(s => s.slot === 'center');
    cast = [{actor:leader,spot:center,slot:'center',x:center.x,z:center.z,y:ground(center.x,center.z),h:heading,mode:'here'}];
    // The companions load while the leader turns; one that is not there in 0.6 s, or whose way in is blocked, fades in.
    let late = false;
    const timer = new Promise(r => setTimeout(() => { late = true; r(); },600));
    const loads = layout.layout === 'solo' ? [] : ids.map(id => loadCompanion(id,{low:phone}).catch(error => { console.warn('合照同伴載入失敗',id,error); return null; }));
    await Promise.race([Promise.all(loads),timer]);
    const actors = await Promise.all(loads);
    if (!timeline) { actors.forEach(a => a?.leave()); return false; }
    const sides = layout.spots.filter(s => s.slot !== 'center');
    actors.forEach((actor,i) => {
      if (!actor || !sides[i]) return;
      const spot = sides[i], start = entryPoint(spot,heading,d.offstage);
      const blocked = [.33,.66,1].some(k => !free(lerp(start.x,spot.x,k),lerp(start.z,spot.z,k)));
      const mode = late || blocked ? 'fade' : 'walk';
      cast.push({actor,spot,slot:spot.slot,start,x:mode === 'walk' ? start.x : spot.x,z:mode === 'walk' ? start.z : spot.z,y:ground(spot.x,spot.z),h:spot.heading,mode});
    });
    if (actors.some(a => !a) || cast.length < 1+ids.length && !solo) notify('同伴載入失敗，改為單人合照');
    if (cast.some(c => c.mode === 'fade')) { timeline = createTimeline({poses,d,fade:true}); timeline.start(); }
    // One companion winks (never the leader, whose face is the picture's centre); the next picture passes it on.
    winker = cast.length > 1 ? 1+Math.floor(Math.random()*(cast.length-1)) : -1;
    cast.forEach(c => c.actor.opacity?.(c.mode === 'fade' ? 0 : 1));
    view = shotFor('full');
    return true;
  }

  async function shoot() {
    const phone = level() === 'phone', ratio = renderer.getPixelRatio(), lights = quality.lights?.() ?? [];
    const was = lights.map(l => [l,l.shadow.mapSize.x]);
    renderer.setPixelRatio(phone ? quality.phoneRatio ?? 1.5 : quality.pixelRatio ?? 2);
    for (const [l] of was) { l.shadow.mapSize.setScalar(quality.shadow ?? 2048); l.shadow.map?.dispose(); l.shadow.map = null; }
    render();
    // A tall half shot keeps a square from the middle of the screen, where the faces are (see frameShot).
    const src = renderer.domElement, out = document.createElement('canvas'), crop = cast.target?.crop;
    const h = crop ? Math.min(src.height,Math.round(src.width/crop)) : src.height, top = Math.round((src.height-h)/2);
    out.width = src.width; out.height = h;
    const ctx = out.getContext('2d');
    ctx.drawImage(src,0,top,src.width,h,0,0,src.width,h);
    if (mark?.on) drawWatermark(ctx,watermarkText(mark));
    renderer.setPixelRatio(ratio);
    for (const [l,size] of was) { l.shadow.mapSize.setScalar(size); l.shadow.map?.dispose(); l.shadow.map = null; }
    blob = await new Promise(r => out.toBlob(r,'image/png'));
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    window.__groupPhoto = {blob,url,width:out.width,height:out.height,pose:timeline?.pose?.id,framing,solo};
    timeline?.shot();
    showPreview();
    flash?.remove();
    flash = document.createElement('div'); flash.className = 'gp-flash'; root.append(flash); flashAt = time;
  }

  function fileName() { return `sao-group-photo-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.png`; }
  async function save() {
    if (!blob) return;
    const file = new File([blob],fileName(),{type:'image/png'});
    if (level() === 'phone' && navigator.canShare?.({files:[file]})) {
      try { await navigator.share({files:[file],title:mark?.floor ?? 'SAO 100 Floors'}); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove();
  }
  function showPreview() {
    hidePreview();
    preview = document.createElement('div');
    preview.className = 'gp-preview';
    preview.setAttribute('role','dialog');
    preview.setAttribute('aria-label','合照預覽');
    const canShare = level() === 'phone' && !!navigator.canShare;
    preview.innerHTML = `<div class="gp-card"><button class="gp-close" data-gp="close" aria-label="${text.close}">✕</button>
      <img alt="合照預覽" src="${url}" style="--gp-ar:${(window.__groupPhoto?.width||16)/(window.__groupPhoto?.height||9)}"><div class="gp-row">
      <button class="gp-main" data-gp="save">${canShare ? text.save+'／'+text.share : text.save}</button>
      <button data-gp="again">${text.again}</button>
      <button data-gp="framing">${framing === 'half' ? text.full : text.half}</button></div>
      ${solo ? '<div class="gp-note">此處只能單人合照</div>' : ''}</div>`;
    preview.addEventListener('click',e => {
      const act = e.target.closest('[data-gp]')?.dataset.gp;
      if (act === 'save') save();
      else if (act === 'again') next();
      else if (act === 'framing') reframe();
      else if (act === 'close') close();
    });
    root.append(preview);
  }
  function hidePreview() { preview?.remove(); preview = null; }
  function next() { if (!timeline?.next()) return false; hidePreview(); if (cast.length > 2) winker = winker === 1 ? 2 : 1; view = shotFor('full'); return true; }
  function reframe() {
    framing = framing === 'half' ? 'full' : 'half';
    if (!timeline?.next(true)) return false;
    hidePreview();
    return true;
  }
  function close() {
    if (!timeline) return false;
    hidePreview();
    if (timeline.phase === 'idle' || !timeline.close()) finish();
    return true;
  }
  function finish() {
    for (const c of cast) if (c.actor !== leader) c.actor.leave();
    leader.place({x:cast[0]?.x ?? 0,y:cast[0]?.y ?? 0,z:cast[0]?.z ?? 0,heading:wasHeading});
    leader.release?.();
    for (const o of unclear) o.visible = true;
    unclear = [];
    restore?.(); restore = null;
    if (camera.fov !== fovWas) { camera.fov = fovWas; camera.updateProjectionMatrix(); }
    cast = []; timeline = null;
    setBusy(false);
  }

  // Each frame, after the floor's own camera and poses, before the picture is drawn.
  function update(dt) {
    time += dt;
    // The shutter: a white flash that fades over 0.35 s (timed by the game clock, so a recording steps it too).
    if (flash) { const k = 1-(time-flashAt)/.35; if (k <= 0) { flash.remove(); flash = null; } else flash.style.opacity = String(.85*k*k); }
    if (!timeline) return;
    const phase = timeline.update(dt);
    if (phase === 'done') return finish();
    const k = timeline.progress;
    for (const [i,c] of cast.entries()) {
      const {actor} = c;
      if (phase === 'enter' || phase === 'leave') {
        const going = phase === 'leave', t = going ? 1-k : k;
        if (c.mode === 'walk') {
          const done = !going && k >= 1;
          c.x = lerp(c.start.x,c.spot.x,smooth(t)); c.z = lerp(c.start.z,c.spot.z,smooth(t));
          const way = headingTo(going ? [c.spot.x,c.spot.z] : [c.start.x,c.start.z],going ? [c.start.x,c.start.z] : [c.spot.x,c.spot.z]);
          c.y = ground(c.x,c.z);
          actor.place({x:c.x,y:c.y,z:c.z,heading:done ? c.spot.heading : way});
          actor.walk?.({speed:done ? 0 : 1.6,dt,time});
        } else {
          if (actor !== leader) actor.opacity?.(t);
          actor.place({x:c.x,y:c.y,z:c.z,heading:c.spot.heading});
          actor.walk?.({speed:0,dt,time});
        }
        if (actor === leader) { c.h = angleLerp(c.h,heading,Math.min(1,dt*8)); actor.place({x:c.x,y:c.y,z:c.z,heading:c.h}); }
        continue;
      }
      actor.place({x:c.spot.x,y:c.y,z:c.spot.z,heading:c.spot.heading});
      actor.opacity?.(1);
      const since = timeline.since(c.slot);
      if (since < 0) actor.walk?.({speed:0,dt,time});
      else actor.pose?.(timeline.pose,{since,dt,time,slot:c.slot,index:i});
      // Everyone smiles at the camera; one winks for the picture.
      const wink = i === winker && (phase === 'hold' || phase === 'shoot' || phase === 'preview');
      actor.face?.({smile:since < 0 ? .3 : 1,blink:wink ? 1 : 0,time});
    }
    // The camera: wide while the party gathers, then pushes in over d.push seconds.
    if (!view) return;
    if (phase === 'enter' || phase === 'pose' || phase === 'leave') aimAt(blend(from,view,phase === 'leave' ? 1-k : Math.min(1,timeline.phase === 'enter' ? k : 1)));
    else if (phase === 'push') {
      if (!cast.target || cast.target.kind !== framing) cast.target = {kind:framing,...(framing === 'full' ? view : shotFor('half'))};
      aimAt(blend(view,cast.target,smooth(k)));
    } else if (cast.target) aimAt(cast.target);
    aimLights(phase === 'enter' ? 0 : phase === 'leave' ? 1-k : phase === 'pose' ? Math.min(1,k*2) : 1);
    if (phase === 'shoot' && !cast.shooting) { cast.shooting = true; shoot().finally(() => { cast.shooting = false; }); }
    if (phase === 'pose') cast.target = null;
  }
  function blend(a, b, t) {
    return {pos:a.pos.map((v,i) => lerp(v,b.pos[i],t)),look:a.look.map((v,i) => lerp(v,b.look[i],t)),fov:lerp(a.fov,b.fov,t)};
  }

  function onKey(e) {
    if (e.code !== key || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return;
    if (timeline) { if (timeline.phase === 'preview') close(); return; }
    open();
  }
  if (key) addEventListener('keydown',onKey);
  const refreshTimer = setInterval(refresh,500);

  return {
    open, next, close, update, reframe, save,
    // A round camera button; the floor puts it where its HUD wants it.
    button({title = text.open, className = ''} = {}) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gp-button '+className; b.title = title; b.setAttribute('aria-label',title); b.innerHTML = ICON;
      b.addEventListener('click',e => { e.stopPropagation(); if (!timeline) open(); });
      buttons.add(b); refresh();
      return b;
    },
    get busy() { return !!timeline; },
    get phase() { return timeline?.phase ?? 'idle'; },
    get framing() { return framing; },
    get last() { return window.__groupPhoto ?? null; },
    dispose() {
      if (timeline) finish();
      if (key) removeEventListener('keydown',onKey);
      clearInterval(refreshTimer);
      buttons.forEach(b => b.remove()); buttons.clear();
      if (url) URL.revokeObjectURL(url);
    }
  };
}
