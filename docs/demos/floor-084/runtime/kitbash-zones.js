// AI-assisted original floor implementation for @Angus20030.
import * as THREE from 'three/webgpu';
import { CELL, PALETTE, ZONES, seedRandom } from './floor.config.js';
import { CELLS, surfaceAt } from './topology.js';
const box = new THREE.BoxGeometry(1, 1, 1);
const jointGeo = new THREE.IcosahedronGeometry(1, 1);
const beamCylinder = new THREE.CylinderGeometry(.85, 1, 1, 10);
const spinAxis = new THREE.Vector3(0, 1, 0);
const beamAxis = new THREE.Vector3(0, 1, 0);
function individual(parent, geo, material, x, y, z, sx, sy, sz, shadows = true) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    parent.add(m);
    return m;
}
function batch(parts, material, castShadow) {
    // These pieces share the same geometry, so one instanced draw is enough even
    // when the compatibility backend has no multi-draw extension.
    const result = new THREE.InstancedMesh(box, material, parts.length);
    const position = new THREE.Object3D();
    const tint = new THREE.Color();
    let id = 0;
    for (const [x, y, z, sx, sy, sz, color, rx, rz = 0] of parts) {
        position.position.set(x, y, z);
        position.scale.set(sx, sy, sz);
        position.rotation.set(0, rx, rz, 'YXZ');
        position.updateMatrix();
        result.setMatrixAt(id, position.matrix);
        result.setColorAt(id++, tint.setHex(color));
    }
    result.castShadow = castShadow;
    result.receiveShadow = true;
    result.computeBoundingSphere();
    return result;
}
export function createWorld(scene, materials) {
    const colors = PALETTE;
    const random = seedRandom(84064);
    const slabs = Array.from(ZONES, () => []);
    const metal = Array.from(ZONES, () => []);
    const details = Array.from(ZONES, () => []);
    const n = (value) => (random() - .5) * value;
    const lights = [];
    const footings = [];
    for (const cell of CELLS) {
        const { x, z, left, right, edge, row, col, zone } = cell;
        const y = (left + right) / 2;
        const slope = Math.atan2(right - left, CELL);
        const stone = zone === 0 || zone === 3 ? 0x48536a : 0x3a4c5a;
        slabs[zone].push([x, y - .40, z, CELL * 1.005, .8, CELL, stone, 0, slope]);
        details[zone].push([x, y + .018, z - 3.92, 7.98, .035, .045, 0x9aadb7, 0, slope]);
        details[zone].push([x - 3.95, left + .022, z, .038, .04, 7.92, colors.dark, 0]);
        for (let side = 0; side < 2; side++) {
            if (!edge[side])
                continue;
            const railZ = z + (side ? CELL / 2 : -CELL / 2);
            metal[zone].push([x, y + .96, railZ, 8.03, .14, .18, colors.steel, 0, slope]);
            metal[zone].push([x, y + .49, railZ, 8.03, .08, .12, colors.dark, 0, slope]);
            metal[zone].push([x, y - .72, railZ, 8.08, .70, .45, colors.dark, 0, slope]);
            for (let i = -3; i <= 3; i += 3) {
                const postY = y + i / CELL * (right - left);
                details[zone].push([x + i, postY + .51, railZ, .20, 1.04, .24, colors.bronze, 0]);
            }
            if (col % 2 === 0) {
                metal[zone].push([x, y - 4.2, railZ, .52, 8.0, .74, colors.dark, 0]);
                details[zone].push([x + 2, y - 3.55, railZ, .24, 6.7, .42, colors.steel, 0, -.55]);
            }
        }
        if (row === 16 && col % 3 === 1) {
            lights.push([x, y + 2.8, z - (zone === 2 ? 2.9 : 5.9)]);
            footings.push([x, y, z]);
        }
        for (let side = 2; side < 4; side++) {
            if (!edge[side])
                continue;
            const railX = x + (side === 2 ? -4 : 4);
            metal[zone].push([railX, (side === 2 ? left : right) + 1, z, .17, .14, 8, colors.steel, 0]);
        }
    }
    function tower(zone, x, z, w, h, y) {
        const arr = metal[zone];
        const fine = details[zone];
        arr.push([x, y + h * .5, z, w, h, w, 0x304057, 0]);
        arr.push([x, y + h + .25, z, w + .70, .54, w + .65, colors.dark, 0]);
        arr.push([x, y + h + .72, z, w * .8, .52, w * .8, colors.steel, Math.PI / 4]);
        arr.push([x, y + h + 1.45, z, w * .43, 1.07, w * .43, colors.dark, 0]);
        arr.push([x, y + h + 2.72, z, .22, 2.0, .22, colors.steel, 0]);
        for (const d of [-1, 1]) {
            for (const e of [-1, 1]) {
                arr.push([x + d * w * .48, y + h * .50, z + e * w * .48, .33, h, .33, colors.steel, 0]);
            }
            for (let i = .9; i < h - .5; i += 1.9) {
                for (const e of [-1, 1]) {
                    fine.push([x + d * w * .505, y + i, z + e * w * .19, .07, .90, w * .17, 0xaa7744, 0]);
                    fine.push([x + e * w * .19, y + i, z + d * w * .505, w * .17, .90, .07, 0xaa7744, 0]);
                }
            }
        }
    }
    for (let i = 0; i < 10; i++) {
        const x = 14 + (i % 5) * 4.4;
        const z = i < 5 ? -18 + n(3) : 18 + n(3);
        tower(0, x, z, 3.1 + random(), 5 + random() * 7, 0);
    }
    const arc = new THREE.CylinderGeometry(.17, .17, 1, 7);
    const arch = new THREE.InstancedMesh(arc, materials.armor, 56);
    const archPart = new THREE.Object3D();
    const archStart = new THREE.Vector3(), archEnd = new THREE.Vector3(), archDirection = new THREE.Vector3();
    for (const x of [25, 37, 60, 121]) {
        const baseY = surfaceAt(x, 0) ?? 0;
        const radius = x > 110 ? 13 : 9;
        const zIndex = ZONES.findIndex(z => x >= z.from * CELL && x < (z.to + 1) * CELL);
        for (const side of [-1, 1]) {
            metal[zIndex].push([x, baseY + 1.02, side * radius, 1.03, 2.10, 1.03, colors.dark, 0]);
            metal[zIndex].push([x, baseY + .13, side * radius, 1.46, .27, 1.35, colors.bronze, 0]);
        }
        for (let i = 0; i < 14; i++) {
            const a = i * Math.PI / 14, b = (i + 1) * Math.PI / 14;
            const id = [25, 37, 60, 121].indexOf(x) * 14 + i;
            archStart.set(x, baseY + 2.1 + Math.sin(a) * radius, Math.cos(a) * radius);
            archEnd.set(x, baseY + 2.1 + Math.sin(b) * radius, Math.cos(b) * radius);
            archDirection.subVectors(archEnd, archStart);
            archPart.position.copy(archStart).addScaledVector(archDirection, .5);
            archPart.quaternion.setFromUnitVectors(beamAxis, archDirection.normalize());
            archPart.scale.set(3.1, archStart.distanceTo(archEnd) + .09, 2.6);
            archPart.updateMatrix();
            arch.setMatrixAt(id, archPart.matrix);
        }
    }
    arch.castShadow = false;
    arch.receiveShadow = true;
    scene.add(arch);
    for (let i = 0; i < 5; i++) {
        const x = 42 + i * 4.6;
        const z = i % 2 ? -12 : 12;
        tower(1, x, z, 3.4, 3.4 + random() * 4, surfaceAt(x, z) ?? 0);
    }
    for (const x of [77, 92, 99]) {
        const y = surfaceAt(x, 0) ?? 0;
        metal[2].push([x, y + 5, -6.5, .50, 10, .55, colors.dark, 0]);
        metal[2].push([x, y + 5, 6.5, .50, 10, .55, colors.dark, 0]);
        metal[2].push([x, y + 9.5, 0, .46, .42, 13, colors.steel, 0]);
    }
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const x = 121 + Math.cos(a) * 13;
        const z = Math.sin(a) * 16;
        tower(3, x, z, 3.2, 7 + random() * 8, surfaceAt(x, z) ?? 9);
    }
    for (let i = 0; i < 8; i++) {
        const x = 139 + i * 4.9;
        const h = 9 + random() * 6;
        const y = surfaceAt(x, 0) ?? 9;
        for (const z of [-15.4, 15.4])
            tower(4, x, z, 3.0, h, y);
        if (i % 2 === 0)
            metal[4].push([x, y + h - 1, 0, .72, .85, 30.5, colors.dark, 0]);
    }
    // A decagonal crown of buttresses frames the arena without blocking in-range movement.
    for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const x = 207 + Math.cos(a) * 20.5;
        const z = Math.sin(a) * 27;
        tower(5, x, z, 3.4, (i % 2 ? 11 : 16), 14);
        metal[5].push([x, 19.8, z, .43, 9, .44, colors.bronze, 0, Math.sin(a) * .33]);
    }
    const device = (x, z, y, radius, golden = false) => {
        const group = new THREE.Group();
        group.position.set(x, y, z);
        scene.add(group);
        individual(group, new THREE.TorusGeometry(radius, .24, 8, 48), materials.copper, 0, 0, 0, 1, 1, 1);
        individual(group, new THREE.TorusGeometry(radius * .81, .062, 6, 40), golden ? materials.ember : materials.glow, 0, 0, 0, 1, 1, 1, false);
        return group;
    };
    const portal = device(6.6, 0, 3.4, 3.12);
    portal.rotation.y = Math.PI / 2;
    const endPortal = device(241, 0, 18.6, 2.7, true);
    endPortal.rotation.y = Math.PI / 2;
    const telescope = device(125, 0, 19.7, 7.5);
    telescope.rotation.set(1.04, -.33, .15);
    individual(telescope, new THREE.CircleGeometry(6.93, 48), materials.armor, 0, 0, -.1, 1, 1, 1);
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const ray = individual(telescope, box, materials.glow, Math.cos(a) * 3.62, Math.sin(a) * 3.62, .05, 6.76, .025, .035, false);
        ray.rotation.z = a;
    }
    metal[3].push([125, 13.7, 0, 2.6, 8.5, 2.6, colors.dark, 0]);
    const crown = device(211, 0, 30, 17);
    crown.rotation.x = Math.PI / 2;
    const tracks = device(208, 0, 14.02, 17.1, true);
    tracks.rotation.x = Math.PI / 2;
    // Dissimilar arena components share a packed batch. Repeated trusses use
    // InstancedMesh above so the WebGL backend does not need multi-draw.
    const splice = new THREE.BatchedMesh(5, 1300, 3900, materials.copper);
    const bracket = splice.addGeometry(box);
    const pin = splice.addGeometry(beamCylinder);
    const mount = new THREE.Object3D();
    for (const [i, geo, x, y, z, w, h, d] of [
        [0, bracket, 207, 14.6, -13, 2.8, 1.2, 2.8],
        [1, bracket, 207, 14.6, 13, 2.8, 1.2, 2.8],
        [2, pin, 206, 16.1, -13, .48, 3.2, .48],
        [3, pin, 206, 16.1, 13, .48, 3.2, .48],
        [4, bracket, 221, 14.9, 0, 2.6, 1.8, 2.1],
    ]) {
        mount.position.set(x, y, z);
        mount.scale.set(w, h, d);
        mount.updateMatrix();
        splice.setMatrixAt(splice.addInstance(geo), mount.matrix);
    }
    scene.add(splice);
    const gears = [];
    for (const [x, y, z, r] of [[52, 8.2, 12, 2.0], [152, 12, -14, 5.2], [167, 13, 14, 4.0]]) {
        const gear = device(x, z, y, r, true);
        const teeth = [];
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8;
            teeth.push([Math.cos(a) * r, Math.sin(a) * r, 0, .54, .39, .55, colors.bronze, 0, a]);
        }
        gear.add(batch(teeth, materials.armor, false));
        gears.push(gear);
    }
    const flags = [];
    for (const x of [76, 90, 101]) {
        const y = surfaceAt(x, 0) ?? 0;
        const flag = individual(scene, box, materials.cloth, x, y + 3.4, -6.6, 1.8, .62, .05, false);
        flags.push(flag);
    }
    for (const [x, y, z] of lights) {
        const zone = ZONES.findIndex(t => x >= t.from * CELL && x < (t.to + 1) * CELL);
        metal[zone].push([x, y - 1.4, z, .11, 2.8, .12, colors.dark, 0]);
        individual(scene, box, zone === 0 || zone === 1 ? materials.ember : materials.glow, x, y, z, .34, .51, .34, false);
    }
    // Brass direction plates follow the main walking route and share the zone detail batches.
    for (const x of [21, 33, 49, 65, 77, 89, 101, 109, 129, 141, 153, 165, 181, 233]) {
        const col = Math.floor(x / CELL);
        const zone = ZONES.findIndex(({ from, to }) => col >= from && col <= to);
        const floor = surfaceAt(x, 0);
        const ahead = surfaceAt(x + .5, 0);
        const behind = surfaceAt(x - .5, 0);
        if (zone < 0 || floor === null || ahead === null || behind === null) continue;
        const grade = ahead - behind;
        for (const offset of [-.42, .42]) {
            for (const side of [-1, 1]) {
                const angle = side * .78;
                const pitch = Math.atan(grade * Math.cos(angle));
                details[zone].push([x + offset, floor + offset * grade + .042, side * .27,
                    .78, .03, .14, colors.gold, angle, pitch]);
            }
        }
    }
    const chunks = ZONES.map((zone, i) => {
        const coarse = batch(slabs[i], materials.stone, false);
        const structures = batch(metal[i], materials.steel, true);
        const fine = batch(details[i], materials.steel, false);
        scene.add(coarse, structures, fine);
        return { min: zone.from * CELL, max: (zone.to + 1) * CELL, coarse, structures, fine };
    });
    const stars = new Float32Array(410 * 3);
    for (let i = 0; i < stars.length; i += 3) {
        const az = random() * Math.PI * 2;
        const y = .13 + random() * .84;
        const radius = Math.sqrt(1 - y * y) * 345;
        stars[i] = 110 + Math.cos(az) * radius;
        stars[i + 1] = 330 * y;
        stars[i + 2] = Math.sin(az) * radius;
    }
    const starGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xd1e6f8, size: .48, transparent: true, opacity: .75, depthWrite: false, fog: false })));
    const locked = (x, z, w) => {
        const gate = new THREE.Group();
        gate.position.set(x, surfaceAt(x, z) ?? 0, z);
        scene.add(gate);
        const bars = [[0, 3.2, 0, .34, .56, w * 2, colors.bronze, 0]];
        for (let j = -w + .3; j < w; j += .70)
            bars.push([0, 2.6, j, .2, 5.2, .16, colors.steel, 0]);
        gate.add(batch(bars, materials.steel, true));
        return gate;
    };
    const mirrorGate = locked(137, 0, 19.8);
    const shortcutGate = locked(137, -24, 4);
    const bossGate = locked(185, 0, 36);
    const shutter = locked(228, 0, 36);
    const pointLights = [new THREE.PointLight(0xffa549, 110, 18), new THREE.PointLight(0x78ddff, 160, 22)];
    pointLights[0].position.set(49, 4.2, 4);
    pointLights[1].position.set(210, 22, 0);
    scene.add(...pointLights);
    function tick(time, x, wind, mirror) {
        for (const chunk of chunks) {
            const distance = Math.max(chunk.min - x, x - chunk.max, 0);
            chunk.fine.visible = distance < 60;
            chunk.structures.castShadow = distance < 130;
        }
        telescope.rotation.z += mirror ? .002 : .00045;
        for (let i = 0; i < gears.length; i++)
            gears[i].rotation.z = time * (i % 2 === 0 ? .4 : -.27);
        for (let i = 0; i < flags.length; i++)
            flags[i].rotation.y = wind * .85 + Math.sin(time * 9 + i) * .15;
    }
    return { tick, mirrorGate, shortcutGate, bossGate, shutter, endPortal, footings };
}
export function marker(scene, materials, x, z, warm = false) {
    const group = new THREE.Group();
    group.position.set(x, surfaceAt(x, z) ?? 0, z);
    scene.add(group);
    individual(group, beamCylinder, materials.armor, 0, .45, 0, .36, .9, .36);
    individual(group, jointGeo, warm ? materials.ember : materials.glow, 0, 1.18, 0, .24, .36, .24, false);
    return group;
}
const rigsByScene = new WeakMap();
function addRigBatch(scene, root) {
    let registry = rigsByScene.get(scene);
    if (!registry) {
        registry = { roots: [], batches: [] };
        rigsByScene.set(scene, registry);
    }
    registry.roots.push(root);
    const batches = registry.batches;
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !object.visible)
            return;
        const geometry = object.geometry, material = object.material, shadows = object.castShadow;
        let batch = batches.find(entry => entry.mesh.geometry === geometry && entry.mesh.material === material && entry.mesh.castShadow === shadows);
        if (!batch) {
            const mesh = new THREE.InstancedMesh(geometry, material, 128);
            mesh.count = 0;
            mesh.castShadow = shadows;
            mesh.receiveShadow = object.receiveShadow;
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            scene.add(mesh);
            batch = { mesh, parts: [] };
            batches.push(batch);
        }
        batch.parts.push({ root, part: object });
        object.visible = false;
    });
}
export function updateRigBatches(scene) {
    const registry = rigsByScene.get(scene);
    if (!registry)
        return;
    for (const rig of registry.roots)
        if (rig.visible)
            rig.updateMatrixWorld(true);
    for (const { mesh, parts } of registry.batches) {
        let count = 0;
        for (const { root, part } of parts) {
            if (!root.visible)
                continue;
            mesh.setMatrixAt(count++, part.matrixWorld);
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (count > 0)
            mesh.instanceMatrix.needsUpdate = true;
    }
}
export function createRig(scene, mat, kind) {
    const root = new THREE.Group();
    const torso = new THREE.Group();
    root.add(torso);
    const enemy = kind === 'beast' || kind === 'guard' || kind === 'boss';
    const size = kind === 'boss' ? 2.2 : kind === 'beast' ? .62 : 1;
    root.scale.setScalar(size);
    const armor = enemy ? mat.copper : mat.armor;
    const lamp = enemy ? mat.ember : mat.glow;
    const hip = individual(torso, box, mat.cloth, 0, .89, 0, .38, .24, .3, false);
    hip.rotation.y = .055;
    individual(torso, jointGeo, armor, 0, 1.29, 0, .36, .31, .225);
    individual(torso, beamCylinder, armor, 0, 1.64, 0, .105, .15, .105, false);
    individual(torso, jointGeo, armor, 0, 1.79, 0, .16, .17, .151, false);
    individual(torso, box, lamp, 0, 1.80, .132, .24, .035, .033, false);
    individual(torso, jointGeo, lamp, 0, 1.31, .196, .083, .098, .035, false);
    if (kind === 'boss') {
        const crest = new THREE.TorusGeometry(.30, .022, 7, 30);
        individual(torso, crest, lamp, 0, 1.30, .207, 1, 1, 1, false);
        individual(torso, box, mat.copper, 0, 1.96, -.035, .39, .10, .44).rotation.z = .065;
    }
    const shoulders = [new THREE.Group(), new THREE.Group()];
    const hips = [new THREE.Group(), new THREE.Group()];
    for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const shoulder = shoulders[i], leg = hips[i];
        shoulder.position.set(side * .34, 1.44, 0);
        shoulder.rotation.z = side * .12;
        torso.add(shoulder);
        individual(shoulder, jointGeo, armor, 0, -.035, 0, .17, .14, .16, false);
        individual(shoulder, beamCylinder, mat.cloth, 0, -.215, 0, .092, .28, .084, false);
        individual(shoulder, box, armor, 0, -.43, 0, .15, .21, .15, false);
        leg.position.set(side * .14, .90, 0);
        root.add(leg);
        individual(leg, beamCylinder, armor, 0, -.20, 0, .095, .42, .102, false);
        individual(leg, jointGeo, mat.cloth, 0, -.43, .02, .096, .105, .10, false);
        individual(leg, box, armor, 0, -.63, -.005, .16, .34, .17, false);
        individual(leg, box, mat.cloth, 0, -.835, .062, .19, .128, .26, false);
    }
    const hand = shoulders[1];
    const blade = individual(hand, box, mat.armor, 0, -.56, .77, .065, .115, 1.15, false);
    const edge = individual(hand, box, lamp, .034, -.56, .80, .008, .035, 1.07, false);
    const guard = individual(hand, box, mat.copper, 0, -.56, .214, .25, .065, .045, false);
    if (kind === 'npc' || kind === 'beast') {
        blade.visible = false;
        edge.visible = false;
        guard.visible = false;
    }
    if (kind === 'beast') {
        torso.rotation.x = .72;
        torso.position.y = -.31;
        shoulders.forEach(s => { s.rotation.z *= 4; });
    }
    scene.add(root);
    addRigBatch(scene, root);
    return { root, torso, shoulders, hips, blade, enemy };
}
export function animateRig(rig, time, pace, action, lean = 0) {
    const gait = Math.sin(time * (rig.enemy ? 9 : 12)) * pace;
    rig.hips[0].rotation.x = gait * .63;
    rig.hips[1].rotation.x = -gait * .63;
    rig.shoulders[0].rotation.x = -gait * .38;
    rig.shoulders[1].rotation.x = gait * .42 - Math.sin(action * Math.PI) * 1.82;
    rig.shoulders[1].rotation.y = Math.sin(action * Math.PI) * 1.32;
    rig.torso.rotation.z = lean + Math.sin(time * 2.6) * .016;
    if (rig.root.scale.x >= 1)
        rig.torso.position.y = Math.abs(gait) * .035;
}
export function pointRig(rig, heading) {
    rig.root.quaternion.setFromAxisAngle(spinAxis, Math.PI / 2 - heading);
}
export function placeBeam(mesh, from, to, direction) {
    direction.subVectors(to, from);
    mesh.position.copy(from).addScaledVector(direction, .5);
    mesh.quaternion.setFromUnitVectors(beamAxis, direction.normalize());
    mesh.scale.y = from.distanceTo(to);
}
