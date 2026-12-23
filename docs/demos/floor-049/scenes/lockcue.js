// The lock-on cue ("you stand inside a frozen strike") as pure functions, so ?selftest=1 can guard its accessibility behaviour.
// Two parts: a full-screen tint (hue, breathes at 1 Hz, still under reduced motion) and an edge darkening (luminance, static)
// that stays readable when the glare veil whites the screen out.
export const TINT_BASE = 0.2, TINT_SWING = 0.06, VIGNETTE_MAX = 0.85;

// the cue is on while the frozen zone is unfired and the player is inside; the hit (m.fired) ends it at once, no afterglow
export const lockedOn = (m, inside) => !!m && inside && m.locked && !m.fired && m.id !== 'wash';

// 1 Hz breath between 0.14 and 0.26; constant while prefers-reduced-motion is on
export const tintOpacity = (ms, reduced) => TINT_BASE + (reduced ? 0 : TINT_SWING * Math.sin(ms / 1000 * 2 * Math.PI));

// scales with the glare veil: 0 at glare 0 (the original look is untouched), VIGNETTE_MAX at full white-out
export const vignetteOpacity = (on, veil, veilMax) => on ? VIGNETTE_MAX * veil / veilMax : 0;
