const GOAL_RADIUS = 0.09;

// 每個子步由呼叫端提供時間，正常頁面沿用遊戲的幀時鐘。
export function* followWalkRoute(points, speed, player, advance, solidAt, eyeHeight) {
  const events = { stuck: [], fell: [], penetrated: [] };
  const samples = [];
  const eye = player.pos;
  const report = (kind, checkpoint, details) => {
    events[kind].push({ checkpoint, position: eye.toArray(), ...details });
  };
  let seconds = 0;
  const lastProgress = eye.clone();
  let progressSeconds = 0;

  for (let i = 1; i < points.length; i++) {
    const [x0,z0,y0] = points[i - 1], [x,z,y] = points[i];
    const distance = Math.hypot(x-x0,z-z0);
    const limit = distance / speed * 2 + 2;
    let segmentSeconds = 0;
    while (Math.hypot(x-eye.x,z-eye.z) > GOAL_RADIUS) {
      const dx = x-eye.x, dz = z-eye.z;
      const stepDt = yield;
      const dt = Math.min(stepDt, Math.hypot(dx, dz) / speed);
      player.yaw = Math.atan2(-dx,-dz);
      advance(dt);
      seconds += dt;
      segmentSeconds += dt;
      progressSeconds += dt;
      const t = distance ? Math.min(1, Math.max(0, ((eye.x-x0)*(x-x0)+(eye.z-z0)*(z-z0)) / (distance*distance))) : 1;
      const expected = y0 + t * (y-y0);
      if (eye.y - eyeHeight < expected - 2) {
        report("fell", i, { expected });
        break;
      }
      const solid = solidAt(eye);
      if (solid) {
        report("penetrated", i, { solid });
        break;
      }
      if (progressSeconds >= 2) {
        if (Math.hypot(eye.x-lastProgress.x,eye.z-lastProgress.z) < 0.2) {
          report("stuck", i, { target: points[i] });
          break;
        }
        lastProgress.copy(eye);
        progressSeconds = 0;
      }
      if (segmentSeconds > limit) {
        report("stuck", i, { target: points[i] });
        break;
      }
    }
    if (Object.values(events).some(issues => issues.length)) break;
    samples.push({ checkpoint: i, target: points[i], position: eye.toArray(), seconds });
  }
  return { speed, seconds, reached: samples.length + 1, checkpoints: points.length,
    stuck: events.stuck.length, fell: events.fell.length, penetrated: events.penetrated.length,
    events, samples };
}
