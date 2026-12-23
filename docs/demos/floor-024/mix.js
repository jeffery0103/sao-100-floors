// The `mix` block and `pan` fields that floors/floor-024/music/render.mjs and sfx/render.mjs read, played with Web Audio nodes.
// A description without `mix` plays exactly as before: no softening, no filter, no echo, no level change.
// No DOM and no Three.js here.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// render.mjs softEnvelope: the attack, decay and release are never shorter than this, so notes do not click.
export function softEnvelope(env = {}) {
  return {...env,
    attack:Math.max(env.attack ?? .01,.006),
    decay:Math.max(env.decay ?? .08,.04),
    sustain:env.sustain ?? .5,
    release:Math.max(env.release ?? .12,.08)};
}

// Equal-power position, -1 left .. 1 right, as render.mjs places a voice or layer.
export const panOf = (...values) => clamp(values.find(v => Number.isFinite(v)) ?? 0,-1,1);

// What render.mjs would do with `mix`, as plain numbers. `kind` is 'music' or an sfx category.
// render.mjs scales every file to its loudness target; here the target is taken relative to the default one, so files keep the levels
// they were balanced at in game and a target 6 dB lower plays at half the amplitude.
export function mixSettings(mix, kind = 'music') {
  if (!mix) return null;
  const music = kind === 'music';
  const lowpassDefault = music ? 9200 : kind === 'footstep' ? 3600 : kind === 'ambience' ? 5200 : 6800;
  const targetDefault = music || kind !== 'footstep' ? -18 : -24;
  const echo = mix.echo && mix.echo.mix > 0 ? (music ? {
    delay:(mix.echo.delayMs ?? 95)/1000,
    feedback:clamp(mix.echo.feedback ?? .18,0,.55),
    wet:clamp(mix.echo.mix,0,.35),
    cross:clamp(mix.echo.stereo ?? .15,0,.5)
  } : {
    delay:(mix.echo.delayMs ?? 70)/1000,
    feedback:clamp(mix.echo.feedback ?? .16,0,.45),
    wet:clamp(mix.echo.mix,0,.28),
    cross:0
  }) : null;
  return {
    lowpass:mix.lowpassHz ?? lowpassDefault,
    echo,
    gain:10**(((mix.targetLoudnessDb ?? targetDefault)-targetDefault)/20)
  };
}

// The node chain for `settings` (from mixSettings) ending in `destination`; returns the node to connect into.
// lowpass -> dry + one echo tap (delay * feedback * wet, crossed between the sides by `cross`) -> level.
export function mixChain(context, settings, destination) {
  if (!settings) return destination;
  const level = context.createGain();
  level.gain.value = settings.gain;
  level.connect(destination);
  let input = level;
  if (settings.echo && context.createDelay) {
    const {delay,feedback,wet,cross} = settings.echo, join = context.createGain(), tap = context.createDelay(1);
    tap.delayTime.value = delay;
    join.connect(level);
    join.connect(tap);
    if (cross > 0 && context.createChannelSplitter && context.createChannelMerger) {
      const split = context.createChannelSplitter(2), merge = context.createChannelMerger(2);
      tap.connect(split);
      for (const [from,to,share] of [[0,0,1-cross],[1,1,1-cross],[0,1,cross],[1,0,cross]]) {
        const g = context.createGain();
        g.gain.value = feedback*wet*share;
        split.connect(g,from);
        g.connect(merge,0,to);
      }
      merge.connect(level);
    } else {
      const g = context.createGain();
      g.gain.value = feedback*wet;
      tap.connect(g).connect(level);
    }
    input = join;
  }
  if (settings.lowpass && settings.lowpass < 22050*.45) {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = settings.lowpass;
    filter.Q.value = .5; // gentle, close to render.mjs's one-pole smoothing
    filter.connect(input);
    input = filter;
  }
  return input;
}

// A StereoPanner in front of `destination` when `pan` is not centre (and the context has one).
export function panTo(context, pan, destination) {
  if (!pan || !context.createStereoPanner) return destination;
  const node = context.createStereoPanner();
  node.pan.value = pan;
  node.connect(destination);
  return node;
}
