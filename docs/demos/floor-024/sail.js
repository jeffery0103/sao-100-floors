// The player's crossing on the ferry: step aboard, sail the line of the schedule, come ashore. Pure timing and the state of it; the scene moves the boat.
// A boat that has left the dock arrives even if the wind rises, as the notice board says; the conditions that stop a departure are checked at boarding (see quest.js `sailing`).
export const times = {board:1.4,sail:32,rush:6}; // seconds; the sail is a demo length of the 6 game minutes of environment.yaml `crossing_game_minutes`

const smooth = u => u*u*(3-2*u);

export function createSail() {
  let phase = 'idle', t = 0, to = null, back = false, quick = false, landed = null;
  return {
    get active() { return phase !== 'idle'; },
    get phase() { return phase; },
    get back() { return back; },
    get to() { return to; },
    // Share of the line covered, eased at both ends.
    get u() { return phase === 'boarding' ? 0 : phase === 'sailing' ? smooth(Math.min(1,t/times.sail)) : phase === 'landing' ? 1 : 0; },
    get boarding() { return phase === 'boarding' ? Math.min(1,t/times.board) : phase === 'idle' ? 0 : 1; },
    get left() { return phase === 'sailing' ? Math.max(0,Math.ceil((times.sail-t)/(quick ? times.rush : 1))) : 0; },
    // `reasons` are the standing causes that stop a departure; returns '' when the player goes aboard, else the words for the player.
    start({to:id,back:returning = false,reasons = []}) {
      if (phase !== 'idle') return '船已經離岸';
      if (reasons.length) return '停航：'+reasons.join('、')+'。可改走東北步橋';
      phase = 'boarding'; t = 0; to = id; back = returning; quick = false; landed = null;
      return '';
    },
    // Hurries the sailing up. Only on the water, so the boarding and the landing are always seen.
    hurry() { if (phase !== 'sailing') return false; quick = true; return true; },
    step(dt) {
      if (phase === 'idle') return;
      t += dt*(quick && phase === 'sailing' ? times.sail/times.rush : 1);
      if (phase === 'boarding' && t >= times.board) { phase = 'sailing'; t = 0; }
      else if (phase === 'sailing' && t >= times.sail) { phase = 'landing'; t = 0; }
    },
    // Once, when the boat is in: the id of the place to step ashore at. The scene then ends the crossing.
    arrived() {
      if (phase !== 'landing' || landed) return null;
      landed = to;
      return to;
    },
    end() { phase = 'idle'; t = 0; to = null; quick = false; landed = null; }
  };
}
