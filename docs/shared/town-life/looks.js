// Who wears what in the crowd. Pure numbers, no Three.js: the renderer turns these into per-instance colours.

// Clothes as [light cloth (shirt, blouse, apron), dark cloth (trousers, vest, skirt)] and hair, sRGB hex. A floor passes its own.
export const DEFAULT_OUTFITS = [
  ['E8DEC6','4A5568'],['D9CBB0','6B3F2E'],['CFD8DC','37474F'],['EAD9B5','5B6B3A'],['F0E6D2','7A2E2E'],
  ['C9B79C','2F3E56'],['DCE3D0','6D5A3E'],['E6C9A8','3E5C5A'],['D4D4CC','5A4A6B'],['F2E2C4','8A5A2B'],['BFCAD6','4B4B45']
];
export const DEFAULT_HAIR = ['1E1814','3B2A1E','6A3F22','8C4A2A','9A9288'];

const gcd = (a, b) => b ? gcd(b,a % b) : a;
// The smallest number of kinds every body count divides, so each body gets the same share of the pool.
export const kindsFor = counts => counts.reduce((k,n) => k*n/gcd(k,n),1);

// sRGB hex ('E8DEC6' or '#e8dec6') to linear [r,g,b], the space the shader mixes in.
export function hexToLinear(hex) {
  const n = parseInt(String(hex).replace('#',''),16);
  return [n >> 16 & 255,n >> 8 & 255,n & 255].map(v => {
    const c = v/255;
    return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  });
}

// Body, outfit and hair of the i-th member of the pool. With outfit and hair counts that share no factor with the body count,
// every member of a pool up to bodies*outfits*hairs wears a look of his own and neighbours never match.
export function crowdLook(i, names, {kinds = kindsFor([names.length]),outfits = DEFAULT_OUTFITS.length,hairs = DEFAULT_HAIR.length} = {}) {
  return {body:names[i % kinds % names.length],outfit:i % outfits,hair:i % hairs};
}
