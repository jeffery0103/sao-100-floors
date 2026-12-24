/**
 * SAO 100 Floors — Aincrad Shared Sky · the words the fireworks write（共用天空：煙火寫的字）
 *
 * Every character is a picture of dots drawn by hand for this file; no font was read or traced. sky-fireworks.js
 * imports it, so it is only ever downloaded with the fireworks. What is written, and on which night, stands in
 * FIREWORK_SHOWS (sky-core.js). A character with no picture here has to be drawn first: the test says which.
 */

// capitals, digits and "!": seven rows from the top, five dots each, one base-32 digit a row (g = 16 = the left dot)
const LATIN = {
  A: '4ahhvhh', B: 'uhhuhhu', C: 'ehggghe', D: 'sihhhis', E: 'vggsggv', F: 'vggsggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e',
  J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hpplljh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih',
  S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhaa4', W: 'hhhllra', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  0: 'ehhhhhe', 1: '4c4444e', 2: 'eh1248v', 3: 'eh161he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v122444', 8: 'ehhehhe',
  9: 'ehhf12c', '!': '4444404'
};

const HAN = {
  新: `
...#........##.
...#.....###...
#######..#.....
.#...#...#.....
..#.#....#.....
#######..######
...#.....#..#..
...#.....#..#..
#######..#..#..
...#.....#..#..
..###....#..#..
.#.#.#...#..#..
#..#..#..#..#..
...#....#...#..
...#....#...#..`,
  年: `
...#...........
...#...........
..############.
..#.....#......
.#......#......
#.......#......
...##########..
...#....#......
...#....#......
...#....#......
###############
........#......
........#......
........#......
........#......`,
  快: `
..#......#.....
..#......#.....
..#......#.....
..#.#.#######..
#.#.#....#..#..
#.#......#..#..
#.#......#..#..
..#..##########
..#......#.....
..#......#.....
..#.....#.#....
..#.....#.#....
..#....#...#...
..#...#.....#..
..#..#.......##`,
  樂: `
..#....#.....#.
.#....#.....#..
#..#.#####.#..#
.##..#...#..##.
.#...#####..#..
#..#.#...#.#..#
####.#####.####
...#..........#
.......#.......
###############
.....#.#.#.....
....#..#..#....
...#...#...#...
.##....#....##.
#......#......#`
};

/** Character → its rows, '#' a dot. */
export const GLYPHS = Object.fromEntries([
  ...Object.entries(LATIN).map(([c, rows]) => [c, [...rows].map((d) => parseInt(d, 32).toString(2).padStart(5, '0').replace(/0/g, '.').replace(/1/g, '#'))]),
  ...Object.entries(HAN).map(([c, art]) => [c, art.trim().split('\n')])
]);

/**
 * The dots of a few lines of text, one line under the other, each in the middle.
 * Returns { dots: [[x, y, line], …], w, h }: one unit from dot to dot, 0,0 the middle, y up, w and h half the size.
 */
export function dotsOf(lines) {
  const set = lines.map((line) => {
    const cells = [];
    let x = 0, h = 0;
    for (const c of line) {
      const g = GLYPHS[c];
      if (!g) { if (c !== ' ') throw new Error(`no picture of "${c}" in sky-fireworks-words.js`); x += 3; continue; }
      cells.push({ g, x });
      x += g[0].length + (g.length > 7 ? 2 : 1);
      h = Math.max(h, g.length);
    }
    const last = cells[cells.length - 1];
    return { cells, h, w: last.x + last.g[0].length };
  });
  const w = Math.max(...set.map((l) => l.w)), gap = 3, h = set.reduce((s, l) => s + l.h + gap, -gap), dots = [];
  let top = 0;
  set.forEach((l, k) => {
    for (const { g, x } of l.cells) g.forEach((row, j) => [...row].forEach((d, i) => {
      if (d === '#') dots.push([x + i - (l.w - 1) / 2, (h - 1) / 2 - top - j, k]);
    }));
    top += l.h + gap;
  });
  return { dots, w: w / 2, h: h / 2 };
}
