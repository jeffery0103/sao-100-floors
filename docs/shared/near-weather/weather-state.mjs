const TYPES = new Set(['clear', 'snow', 'rain', 'fog']);
const QUALITIES = new Set(['high', 'medium', 'low', 'mobile', 'minimal']);
const MAX_WIND_SPEED = 256;
const DEG_TO_RAD = Math.PI / 180;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
let motionQuery = null;
let motionQueryFrom = null;

/**
 * The player's wish for less motion: the system's reduce-motion setting, or the shared menu's
 * "reduce motion" switch, which floors show as class `still` on <body> (see the aincrad-ui README).
 * False where neither exists, such as in Node.
 */
export function prefersReducedMotion() {
  const matchMediaFn = typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia : null;
  if (matchMediaFn !== motionQueryFrom) {
    motionQueryFrom = matchMediaFn;
    motionQuery = matchMediaFn ? globalThis.matchMedia(REDUCED_MOTION) : null;
  }
  const menu = typeof document !== 'undefined' && document.body?.classList?.contains('still') === true;
  return motionQuery?.matches === true || menu;
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function wrap(value, period) {
  const remainder = value % period;
  return remainder < 0 ? (remainder + period) % period : remainder || 0;
}

function clamp(value, max) {
  return Math.min(max, Math.max(0, value));
}

function writeWeather(options, source, out) {
  const sourceType = source?.type;
  const type = TYPES.has(sourceType) ? sourceType : options.type;
  const quality = QUALITIES.has(options.quality) ? options.quality : source?.quality;
  const intensity = clamp(finiteOr(source?.intensity, finiteOr(options.intensity, 1)), 1);
  const hour = wrap(finiteOr(source?.hour, finiteOr(options.hour, 12)), 24);
  const brightness = finiteOr(source?.brightness, options.brightness);
  const windDeg = wrap(finiteOr(source?.windDeg, finiteOr(options.windDeg, 300)), 360);
  const windSpeed = clamp(finiteOr(source?.windSpeed, finiteOr(options.windSpeed, 2)), MAX_WIND_SPEED);
  const windAngle = windDeg * DEG_TO_RAD;
  const firstPerson = options.firstPerson === true;
  const droplets = options.droplets === true;
  const reduceMotion = options.reduceMotion === 'auto' ? prefersReducedMotion() : options.reduceMotion === true;

  out.type = TYPES.has(type) ? type : 'clear';
  out.intensity = intensity;
  out.quality = QUALITIES.has(quality) ? quality : 'medium';
  out.windDeg = windDeg;
  out.windSpeed = windSpeed;
  out.windX = (-Math.sin(windAngle) * windSpeed) || 0;
  out.windZ = (Math.cos(windAngle) * windSpeed) || 0;
  out.hour = hour;
  out.brightness = clamp(Number.isFinite(brightness) ? brightness : Math.cos((hour - 12) * Math.PI / 12), 1);
  out.firstPerson = firstPerson;
  out.droplets = droplets;
  out.reduceMotion = reduceMotion;
  out.activeDrops = out.type === 'rain' && intensity >= 0.7 && firstPerson && droplets && !reduceMotion;
  return out;
}

/** Sample the source once and write normalized weather into the supplied output object. */
export function resolveWeather(options = {}, out = {}) {
  const source = options.source;
  if (typeof source === 'function') {
    try {
      return writeWeather(options, source(), out);
    } catch {
      // A failed sample uses the caller's manual settings for this frame.
    }
  }
  return writeWeather(options, null, out);
}
