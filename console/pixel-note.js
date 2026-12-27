// A sticky note left on the machine, for people who don't scroll.
import { Layer, K, shade } from "./pixel-kit.js";
import { handwrite, scriptWidth } from "./pixel-parts.js";

// Two cuts of the same note: a wide one to hang off the monitor, a square one for
// the gap beside the tapes on narrow screens.
const NOTES = {
  wide: { w: 84, h: 31, lines: [["more cool stuff", 6, 6], ["down there!!", 8, 17]], arrow: [75, 16, 11] },
  square: { w: 55, h: 47, lines: [["more cool", 5, 8], ["stuff down", 3, 19], ["there!!", 5, 30]], arrow: [44, 29, 13] }
};
// Stuck on by hand, so not quite straight: every so often it slips by a pixel
const rise = x => -Math.floor(x / 26);
const slide = y => Math.floor(y / 20);
const CURL = 6;

export function drawNote(cut) {
  const { w, h, lines, arrow } = NOTES[cut];
  const lift = -rise(w);
  const L = new Layer(w + 3, h + lift);
  // where a point on the paper ends up, and back again
  const at = (i, j) => [i + slide(j), j + lift + rise(i)];
  L.each(0, 0, L.w, L.h, (x, y) => {
    const j = y - lift - rise(x);
    const i = x - slide(j);
    if (i < 0 || j < 0 || i >= w || j >= h) return undefined;
    const corner = i + (h - 1 - j); // bottom left, lifting off
    if (corner < CURL) return undefined;
    if (corner < CURL + 3) return corner === CURL ? K.P6 : K.Y1;
    if (j < 5) return j ? shade([K.Y0, K.Y1, K.Y2], 0.55, i, j, 2) : K.Y1; // gummed edge
    return shade([K.Y1, K.Y2], 1.12 - (j / h) * 0.4, i, j, 1.6);
  });
  for (const [text, i, j] of lines) {
    let x = i;
    for (const word of text.split(" ")) {
      handwrite(L, ...at(x, j), word, K.B0);
      x += scriptWidth(word) + 4;
    }
  }
  const [i, j, long] = arrow;
  for (const dx of [0, 1]) { // gone over twice
    const [x, y] = at(i + dx, j);
    L.line(x, y, x - 1, y + long, K.O1);
    L.line(x - 6, y + long - 6, x - 1, y + long, K.O1);
    L.line(x + 5, y + long - 6, x - 1, y + long, K.O1);
  }
  return L;
}
