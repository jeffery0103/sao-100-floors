// Where monsters stand. Placement is this project's own; species come from floors/floor-074/README.md section 4.
// y: feet height to search from, for places with more than one floor. leash: how far one follows, in metres.
export const FOES = [
  { kind: 'lizardman', tag: 'sample', x: 582, y: 52, z: -811, yaw: -2.2, leash: 24 },
  { kind: 'servant', x: 597, y: 52, z: -822, yaw: 1.2, leash: 20 }, { kind: 'servant', x: 589, y: 52, z: -834, yaw: 2.6, leash: 20 },
  { kind: 'lizardman', x: 468, z: -683, yaw: -1, leash: 30, roam: 7 }, { kind: 'lizardman', x: -52, z: -398, yaw: 2.2, leash: 28, roam: 6 },
  { kind: 'servant', x: -341, y: 22, z: -482, yaw: 0, leash: 26 }, { kind: 'servant', x: -330, y: 22, z: -500, yaw: .4, leash: 26 },
];
export const DUMMIES = [[-636, 907], [-633.2, 909.6], [-637.4, 911]];
