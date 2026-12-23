// Selftest cases for camera3d.js. selftest.js calls selftestCamera(ok) once.
import {viewAngles} from './camera3d.js';

export function selftestCamera(ok){
  ok("[相機] 默認俯角不變", Math.abs(viewAngles(0).view - 0.2) < 1e-9 && viewAngles(0).arm === 0.2);
  ok("[相機] 抬頭到頂能看見 34° 仰角的柱頂", viewAngles(1.15).view < -0.6);
  ok("[相機] 抬頭時臂角不低於水平", viewAngles(1.15).arm === 0.02);
  ok("[相機] 低頭時臂角仍夾在 1.1", viewAngles(-0.9).arm === 1.1);
}
