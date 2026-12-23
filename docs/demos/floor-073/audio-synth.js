/**
 * Rich Procedural Web Audio BGM & Soundscape for Floor 73: Spire of Echoes.
 * - 88 BPM 3/4 nocturnal library waltz (Em -> C -> G -> B7)
 * - Felt-piano / harp arpeggio chords + music-box celesta melody
 * - Warm filtered cello pad + gentle stereo hall echo (1.8s library acoustics)
 * - Subtle filtered mist wind bed + brass clockwork ticks
 * - Crisp SAO crystalline chimes, footsteps, mimic gear-stutter & gate unlock fanfare
 * Zero external copyrighted audio; 100% original Web Audio synthesis.
 */

export function createFloor73Audio() {
  let ctx = null;
  let master = null;
  let reverbBus = null;
  let noiseStarted = false;
  let muted = false;
  let loopId = null;
  let step = 0;

  const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // 4-bar waltz progression (12 beats total, 88 BPM -> ~682ms/beat)
  // Chords: Em, C, G, B7
  const CHORDS = [
    [52, 59, 64, 67], // Em
    [48, 55, 60, 64], // C
    [43, 50, 55, 59], // G
    [47, 54, 57, 63]  // B7
  ];

  // Expressive celesta / music-box lead melody (MIDI notes, null = rest)
  const MELODY = [
    76, null, 74,   // bar 1 (Em)
    71, 72, 74,     // bar 2 (C)
    79, null, 74,   // bar 3 (G)
    71, 72, 71      // bar 4 (B7)
  ];

  const BASS = [40, 36, 43, 35]; // E2, C2, G2, B1

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);

      // Gentle library hall echo bus (delay + feedback + lowpass)
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.34; // ~half-beat echo
      const feedback = ctx.createGain();
      feedback.gain.value = 0.32;
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 2200;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.35;

      reverbBus = ctx.createGain();
      reverbBus.connect(delay);
      delay.connect(wetFilter);
      wetFilter.connect(feedback);
      feedback.connect(delay);
      wetFilter.connect(wetGain);
      wetGain.connect(master);
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (!noiseStarted && ctx && master) {
      startMistWind();
    }
    return ctx;
  }

  function startMistWind() {
    noiseStarted = true;
    const sampleRate = ctx.sampleRate;
    const bufferSize = sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish noise
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    noise.connect(lp);
    lp.connect(g);
    g.connect(master);
    noise.start();
  }

  function playNote(freq, duration, { type = 'triangle', vol = 0.16, attack = 0.015, sendEcho = true, filterHz = null } = {}) {
    const ac = ensureContext();
    if (!ac || muted) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    let tail = osc;
    if (filterHz) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterHz, now);
      tail.connect(f);
      tail = f;
    }
    tail.connect(gain);
    gain.connect(master);
    if (sendEcho && reverbBus) gain.connect(reverbBus);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  function playCelloPad(freq, duration) {
    playNote(freq, duration, { type: 'sawtooth', vol: 0.075, attack: 0.28, sendEcho: true, filterHz: 380 });
    playNote(freq * 1.003, duration, { type: 'triangle', vol: 0.06, attack: 0.32, sendEcho: true, filterHz: 460 });
  }

  function playMusicBox(freq) {
    playNote(freq, 1.35, { type: 'sine', vol: 0.11, attack: 0.006, sendEcho: true });
    playNote(freq * 2, 0.72, { type: 'triangle', vol: 0.035, attack: 0.004, sendEcho: true });
  }

  function tickMusic() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const idx = step % 12;
    const bar = Math.floor(idx / 3);
    const beat = idx % 3;
    const chord = CHORDS[bar];

    // Beat 1 of each bar: warm cello root + harp low note
    if (beat === 0) {
      playCelloPad(midiToHz(BASS[bar]), 2.1);
      playNote(midiToHz(chord[0]), 1.4, { type: 'triangle', vol: 0.11, attack: 0.012, sendEcho: true, filterHz: 1400 });
    } else if (beat === 1) {
      playNote(midiToHz(chord[1]), 0.95, { type: 'triangle', vol: 0.08, attack: 0.012, sendEcho: true, filterHz: 1500 });
      playNote(midiToHz(chord[2]), 0.95, { type: 'triangle', vol: 0.075, attack: 0.016, sendEcho: true, filterHz: 1500 });
    } else {
      playNote(midiToHz(chord[3]), 0.95, { type: 'triangle', vol: 0.08, attack: 0.012, sendEcho: true, filterHz: 1600 });
    }

    // Music-box lead melody
    const mel = MELODY[idx];
    if (mel !== null) {
      playMusicBox(midiToHz(mel));
    }

    // Subtle brass clockwork tick-tock
    playNote(idx % 2 === 0 ? 1760 : 1320, 0.032, { type: 'square', vol: 0.018, attack: 0.002, sendEcho: false });
    step++;
  }

  return {
    resume() {
      ensureContext();
      if (!loopId) {
        // Trigger first beat immediately so user hears music right away
        tickMusic();
        loopId = setInterval(tickMusic, 682);
      }
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.05);
      }
      if (!muted) this.resume();
      return muted;
    },
    isMuted() {
      return muted;
    },
    playChime() {
      playNote(1046.5, 0.25, { type: 'sine', vol: 0.16, attack: 0.005 });
      setTimeout(() => playNote(1318.5, 0.32, { type: 'sine', vol: 0.14, attack: 0.005 }), 75);
    },
    playStutter() {
      playNote(320, 0.07, { type: 'sawtooth', vol: 0.13, attack: 0.002, sendEcho: false });
      setTimeout(() => playNote(210, 0.1, { type: 'square', vol: 0.11, attack: 0.002, sendEcho: false }), 68);
    },
    playStep() {
      playNote(155, 0.05, { type: 'triangle', vol: 0.055, attack: 0.002, sendEcho: false });
    },
    playJump() {
      playNote(260, 0.14, { type: 'sine', vol: 0.11, attack: 0.005, sendEcho: false });
      setTimeout(() => playNote(390, 0.12, { type: 'triangle', vol: 0.08, attack: 0.005, sendEcho: false }), 45);
    },
    playLand() {
      playNote(110, 0.09, { type: 'triangle', vol: 0.12, attack: 0.002, sendEcho: false });
    },
    playFlame() {
      playNote(185, 0.28, { type: 'sawtooth', vol: 0.07, attack: 0.02, filterHz: 420 });
      playNote(280, 0.22, { type: 'triangle', vol: 0.08, attack: 0.02, filterHz: 600 });
    },
    playGateUnlock() {
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
        setTimeout(() => playNote(hz, 0.85, { type: 'triangle', vol: 0.2, attack: 0.01 }), i * 110);
      });
    },
    dispose() {
      if (loopId) clearInterval(loopId);
      loopId = null;
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    }
  };
}
