// dev-mode.js — 開發者模式（?dev=1 閘門，預設關）：座標/FPS/calls、傳送、飛行。純邏輯可測。
export const DEV_TELEPORTS = [
  { id:'spawn', label:'出生點', x:0, z:58 },
  { id:'viewpoint', label:'Lectio 觀景點', x:255, z:-246 },
  { id:'intel', label:'巷尾情報點', x:238, z:-231.7 },
  { id:'lectio', label:'Lectio 主城', x:255, z:-205 },
];
export function parseDevFlag(search){ try{ return new URLSearchParams(search).get('dev')==='1'; }catch{ return false; } }
export function flyVertical(keys){ return (keys.has('Space')?1:0) - ((keys.has('ControlLeft')||keys.has('KeyC'))?1:0); }
export function formatDevHud({x,y,z,fps,calls,fly}){ return `DEV x:${x.toFixed(1)} y:${y.toFixed(1)} z:${z.toFixed(1)} FPS:${Math.round(fps)} calls:${calls} fly:${fly?'ON (Space↑ C↓)':'OFF (F)'}`; }
