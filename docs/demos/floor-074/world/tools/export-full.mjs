#!/usr/bin/env node
// Writes the whole floor as one plain GLB (no meshopt, textures embedded) for Blender and other DCC tools.
// Usage: node tools/export-full.mjs <out.glb>. Run after build.mjs and overview.mjs. Too big for the repo's 3 MB GLB rule: keep the output outside the repo.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
import { NodeIO, Logger } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import { dequantize, mergeDocuments, prune, unpartition, transformMesh } from '@gltf-transform/functions';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), F1 = path.join(ROOT, '../../floor-001/textures/pbr/'), F46 = path.join(ROOT, '../../floor-046/textures/'), T = path.join(ROOT, 'textures/'), OUT = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), 'floor-074-world-full.glb'));
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), read = async f => { const d = await io.read(path.join(ROOT, 'models', f)); d.setLogger(new Logger(Logger.Verbosity.ERROR)); return d; };
// colour, normal, roughness, gain, saturation, metalness: the same numbers as TUNE in src/kit.mjs, without its weathering noise
const MAT = { castle: [F1 + 'castle_stone', 1.42, .56, 0], brick: [T + 'brick', 1.05, .84, 0], ashlar: [T + 'ashlar', 1.22, .9, 0], plaster: [F1 + 'plaster', 1.62, .9, 0], timber: [F1 + 'oak_wood', 1.75, .5, 0], roof: [F1 + 'roof', 1.22, .94, 0], cobble: [F1 + 'cobble', 1.5, .9, 0], rock: [F46 + 'rock', .8, .34, 0], dirt: [F46 + 'mud', 1.8, .95, 0], obsidian: [T + 'obsidian', 1, 1, 0], iron: [T + 'iron', 1.35, 1, .72], cloth: [T + 'cloth', 1.05, 1, 0], window: [T + 'window', .62, 1, 0] };
const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, enc = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055, LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255)), S = 1024;
async function maps(name) {
  const [base, gain, sat] = MAT[name], own = base.startsWith(T), get = f => sharp(f).removeAlpha().resize(S, S, { fit: 'fill' }).raw().toBuffer(), a = await get(base + (own ? '_a.webp' : '_diff.webp')), n = await get(base + (own ? '_n.webp' : '_nor.webp')), r = own ? null : await get(base + '_rough.webp'), mr = Buffer.alloc(S * S * 3);
  for (let i = 0; i < a.length; i += 3) {
    const c = [LIN[a[i]] * gain, LIN[a[i + 1]] * gain, LIN[a[i + 2]] * gain], g = c[0] * .3 + c[1] * .55 + c[2] * .15; let q = c.map(v => g + (v - g) * sat);
    if (name === 'timber') { const m = (q[0] + q[1] + q[2]) / 3; q = q.map((v, k) => v * .18 + m * [1.42, .99, .62][k] * .82); }
    for (let k = 0; k < 3; k++) a[i + k] = Math.round(255 * enc(Math.min(1, Math.max(0, q[k]))));
    mr[i + 1] = own ? n[i + 2] : r[i]; mr[i + 2] = Math.round(255 * MAT[name][3]);
    const x = n[i] / 127.5 - 1, y = (name === 'window' ? -1 : 1) * (n[i + 1] / 127.5 - 1); n[i + 1] = Math.round((y + 1) * 127.5); n[i + 2] = Math.round((Math.sqrt(Math.max(0, 1 - x * x - y * y)) + 1) * 127.5);
  }
  const jpg = b => sharp(b, { raw: { width: S, height: S, channels: 3 } }).jpeg({ quality: 86, chromaSubsampling: '4:4:4' }).toBuffer(); return Promise.all([jpg(a), jpg(n), jpg(mr)]);
}
const doc = await read('terrain.glb'), root = doc.getRoot(), scene = root.listScenes()[0]; scene.setName('Floor 074'); const top = n => { const g = doc.createNode(n); scene.addChild(g); return g; };
scene.listChildren()[0].setName('terrain');
const buf = root.listBuffers()[0], groups = {}, protos = new Map();
for (const f of ['town-1', 'town-2', 'town-3', 'town-4', 'town-5', 'town-6', 'landmarks', 'wilds', 'far', 'props', 'trees']) {
  const src = await read(f + '.glb'), before = new Set(root.listScenes()); mergeDocuments(doc, src); const sc = root.listScenes().find(s => !before.has(s)), key = f.replace(/-\d$/, ''), lib = key === 'props' || key === 'trees'; groups[key] ??= top(key);
  for (const n of sc.listChildren()) { sc.removeChild(n); lib ? protos.set(n.getName(), n) : groups[key].addChild(n); } sc.dispose();
}
// one material per name; the texture set is attached once
const mats = {}; for (const m of root.listMaterials()) { const k = m.getName(); if (!mats[k]) mats[k] = m; } for (const me of root.listMeshes()) for (const p of me.listPrimitives()) p.setMaterial(mats[p.getMaterial().getName()]);
await doc.transform(dequantize()); // before the UV edit
const seenUV = new Set(), seenC = new Set();
for (const me of root.listMeshes()) for (const p of me.listPrimitives()) {
  const k = p.getMaterial().getName(), uv = p.getAttribute('TEXCOORD_0'), c = p.getAttribute('COLOR_0');
  if (uv && MAT[k] && k !== 'window' && !seenUV.has(uv)) { seenUV.add(uv); const a = Float32Array.from(uv.getArray()); for (let i = 1; i < a.length; i += 2) a[i] = 1 - a[i]; uv.setArray(a); }
  if (c && k !== 'ground' && !seenC.has(c)) { seenC.add(c); const e = [], a = new Float32Array(c.getCount() * 3), g = k === 'glow' || k === 'flame' ? 1.27 : 1.275; for (let i = 0; i < c.getCount(); i++) { c.getElement(i, e); const o = e[3] ?? 1, ao = MAT[k] ? .72 + .28 * Math.min(1, Math.max(0, (o - .1) / .85)) : 1; for (let j = 0; j < 3; j++) a[i * 3 + j] = Math.min(1, e[j] * g * ao); } c.setType('VEC3').setNormalized(false).setArray(a); } // alpha held AO or sway, never opacity
}
{ const p = root.listMeshes().flatMap(m => m.listPrimitives()).find(p => p.getMaterial().getName() === 'ground'), n = scene.listChildren().find(n => n.getName() === 'terrain'), v = p.getAttribute('POSITION'), M = n.getWorldMatrix(), uv = new Float32Array(v.getCount() * 2), e = []; for (let i = 0; i < v.getCount(); i++) { v.getElement(i, e); uv[i * 2] = (e[0] * M[0] + M[12] + 1400) / 2800; uv[i * 2 + 1] = (e[2] * M[10] + M[14] + 1400) / 2800; } p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf)); p.setAttribute('COLOR_0', null); mats.ground.setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0).setBaseColorTexture(doc.createTexture('ground').setMimeType('image/jpeg').setImage(await sharp(path.join(os.tmpdir(), 'f074-ground.png')).jpeg({ quality: 88 }).toBuffer())); }
for (const k of Object.keys(MAT)) if (mats[k]) { const [a, n, mr] = await maps(k), tx = (s, b) => doc.createTexture(`${k}_${s}`).setMimeType('image/jpeg').setImage(b); mats[k].setBaseColorFactor([1, 1, 1, 1]).setBaseColorTexture(tx('color', a)).setNormalTexture(tx('normal', n)).setMetallicRoughnessTexture(tx('mr', mr)).setRoughnessFactor(1).setMetallicFactor(1); }
{ const a = await sharp(T + 'foliage_top.webp').metadata(), im = await sharp({ create: { width: a.width, height: a.height * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: T + 'foliage_top.webp', top: 0, left: 0, blend: 'over' }, { input: T + 'foliage_bottom.webp', top: a.height, left: 0, blend: 'over' }]).png({ compressionLevel: 9 }).toBuffer(), t = doc.createTexture('foliage').setMimeType('image/png').setImage(im); for (const k of ['leaf', 'tree']) mats[k]?.setBaseColorFactor([1, 1, 1, 1]).setBaseColorTexture(t).setAlphaMode('MASK').setAlphaCutoff(.42).setDoubleSided(true).setRoughnessFactor(.9).setMetallicFactor(0); }
mats.glow?.setBaseColorFactor([1, .8, .5, 1]).setEmissiveFactor([1, .62, .25]); mats.water?.setBaseColorFactor([.35, .6, .7, .7]).setAlphaMode('BLEND').setRoughnessFactor(.08).setMetallicFactor(0); mats.portal?.setBaseColorFactor([.3, .7, 1, .5]).setAlphaMode('BLEND').setEmissiveFactor([.2, .5, .8]);
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (p.getMaterial().getName() === 'flame') { m.removePrimitive(p); } // camera-facing in the shader, meaningless as static mesh
// instances: shared meshes, one node each
const world = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/world.json'))), place = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/placements.json'))), hb = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/height.bin'))), tb = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/trees.bin')));
const { heightAt } = await import('./height-read.mjs'), at = heightAt(world.heightfield, hb); let count = 0;
for (const p of protos.values()) if (p.getMesh()) { transformMesh(p.getMesh(), p.getMatrix()); p.setTranslation([0, 0, 0]).setScale([1, 1, 1]); } // geometry back to metres around the model's own origin
const put = (parent, id, x, y, z, ry, s) => { const p = protos.get(id); if (!p) throw Error('no model ' + id); parent.addChild(doc.createNode('').setMesh(p.getMesh()).setTranslation([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]).setRotation([0, +Math.sin(ry / 2).toFixed(4), 0, +Math.cos(ry / 2).toFixed(4)]).setScale([s, s, s])); count++; };
const gp = top('props'), gt = top('trees'); for (const [id, arr] of Object.entries(place)) { const g = doc.createNode(id); gp.addChild(g); for (const [x, y, z, ry, s] of arr) put(g, id, x, y, z, ry, s); }
const kinds = world.species.map(s => { const g = doc.createNode(s.id); gt.addChild(g); return g; });
for (let i = 0; i < tb.length / 8; i++) { const x = tb.readUInt16LE(i * 8) / 65535 * 2800 - 1400, z = tb.readUInt16LE(i * 8 + 2) / 65535 * 2800 - 1400, k = tb[i * 8 + 6]; put(kinds[k], world.species[k].id + '_lod1', x, at(x, z) - .05, z, tb[i * 8 + 5] / 255 * 6.2832, tb[i * 8 + 4] / 100); }
for (const p of protos.values()) p.dispose(); for (const n of [...groups.props?.listChildren() ?? []]) n.dispose(); for (const g of [groups.props, groups.trees]) g?.dispose();
for (const e of root.listExtensionsUsed()) e.dispose(); await doc.transform(prune({ keepAttributes: true }), unpartition()); fs.mkdirSync(path.dirname(OUT), { recursive: true }); await io.write(OUT, doc); console.log(path.basename(OUT), (fs.statSync(OUT).size / 1048576).toFixed(1) + ' MB', count, 'instances,', root.listMeshes().length, 'meshes');
