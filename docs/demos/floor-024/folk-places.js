// Who stands where, in map metres: the market, the west gate and the harbour. `radius` keeps the walker from stepping into them.
export const folk = [
  {file:'./folk_baker.glb',center:[-103.5,38.8],yaw:.3,radius:.45},
  {file:'./folk_flower.glb',center:[-98.4,38.9],yaw:.35,radius:.45},
  {file:'./folk_child.glb',center:[-94.7,38],yaw:.6,radius:.3},
  {file:'./folk_fisher.glb',center:[-92.7,39.3],yaw:-.3,radius:.35},
  {file:'./folk_merchant.glb',center:[-87.5,38.7],yaw:-.45,radius:.45},
  {file:'./folk_guard.glb',center:[-125.6,3.9],yaw:-.35,radius:.55,always:true},
  {file:'./folk_mender.glb',center:[-435,3.4],yaw:1,radius:.8},
  {file:'./folk_ferry.glb',center:[-426.3,-4.6],yaw:-2.5,radius:.4}
];

// From six in the morning to ten at night, and only where they can be made out. The guard (`always`) keeps his post all night.
export const shown = (distance,hours,always = false) => distance < 45 && (always || (hours >= 6 && hours < 22));
// The files wait until the player comes near. The sun's shadows reach about 13 m.
export const needed = distance => distance < 60;
export const shaded = distance => distance < 16;
