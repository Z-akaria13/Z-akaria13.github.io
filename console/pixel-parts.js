// Hardware, drawn in pixels: faceplates, lamps, keys, knobs, meters, cassettes.
import { K, NONE, ramp, lighter, darker, shade, threshold, Layer, labelWidth } from "./pixel-kit.js";

let seed = 1101;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // same wear every visit
export const resetWear = () => { seed = 1101; };

export function screw(L, x, y, turn) {
  L.disc(x, y, 3, K.P0);
  L.disc(x, y, 2, K.C6);
  L.set(x + 1, y + 1, K.C4);
  L.set(x, y + 2, K.C4);
  L.set(x + 2, y, K.C4);
  L.set(x - 1, y - 1, K.P6);
  turn ? L.line(x - 1, y + 1, x + 1, y - 1, K.C1) : L.line(x - 1, y - 1, x + 1, y + 1, K.C1);
}

// A faceplate: seam, lit top-left edge, shaded bottom-right edge, a little wear.
// `upTo` stops part way, which the workshop page uses to show the order.
export function plate(L, x, y, w, h, name, { screws = true, r = 3, upTo = 5 } = {}) {
  const c = ramp[name];
  const n = c.length;
  const [seam, low, high, top] = { P: [c[0], c[2], c[5], c[6]], C: [c[0], c[1], c[4], c[5]] }[name] ?? [K.C0, c[0], c[n - 2], c[n - 1]];
  const body = { P: c.slice(3, 6), C: c.slice(1, 4) }[name] ?? c.slice(n - 4, n - 1);
  if (upTo < 2) return L.rect(x, y, w, h, body[1]);
  L.round(x, y, w, h, r, seam);
  L.round(x + 1, y + 1, w - 2, h - 2, r - 1, upTo < 3 ? body[1] : (i, j) => shade(body, 0.82 - 0.62 * ((j - y) / h) - 0.12 * ((i - x) / w), i, j, 5));
  if (upTo < 4) return;
  L.rect(x + r, y + 1, w - r * 2, 1, top);
  L.rect(x + 1, y + r, 1, h - r * 2, high);
  L.rect(x + r, y + h - 2, w - r * 2, 1, low);
  L.rect(x + w - 2, y + r, 1, h - r * 2, low);
  if (upTo < 5) return;
  for (let n = (w * h) / 420; n > 0; n--) { // moulded grain
    const i = x + 4 + Math.floor(rnd() * (w - 8));
    const j = y + 4 + Math.floor(rnd() * (h - 8));
    L.tone(i, j, 1, 1, rnd() < 0.5 ? darker : lighter);
  }
  for (let n = 0; n < w / 26; n++) { // scuffed edges
    const i = x + 6 + Math.floor(rnd() * (w - 14));
    L.rect(i, y + h - 2, 1 + Math.floor(rnd() * 3), 1, body[1]);
  }
  if (!screws) return;
  screw(L, x + 6, y + 6, false);
  screw(L, x + w - 7, y + 6, true);
  screw(L, x + 6, y + h - 7, true);
  screw(L, x + w - 7, y + h - 7, false);
}

export function recess(L, x, y, w, h, lip) {
  L.round(x - 1, y - 1, w + 2, h + 2, 3, K.C0);
  L.rect(x + 2, y + h + 1, w - 4, 1, lip);
  L.rect(x + w + 1, y + 2, 1, h - 4, lip);
  L.round(x, y, w, h, 2, (i, j) => shade([K.C0, K.C1, K.C2], ((j - y) / h) * 0.62, i, j, 2));
}

const LAMPS = { green: ["G1", "G3", "G4"], amber: ["Y0", "Y1", "Y2"], red: ["O0", "O2", "O4"], white: ["C4", "W3", "W4"] };
export function lamp(L, x, y, name, on, glow = true) {
  const c = LAMPS[name].map(k => K[k]);
  L.disc(x, y, 4, K.C0);
  L.disc(x, y, 3, on ? c[1] : darker[c[0]]);
  if (!on) {
    L.set(x - 1, y - 1, c[0]);
    return;
  }
  L.disc(x, y, 1, c[2]);
  L.set(x - 1, y - 1, K.P6);
  // glow: brighten a dithered ring of whatever surrounds it
  if (glow) {
    L.tone(x - 7, y - 7, 15, 15, lighter, (i, j) => {
      const d = Math.hypot(i - x, j - y);
      return d > 4.4 && d < 7.2 && threshold(i, j) < (7.4 - d) / 4;
    });
  }
}

export const centred = (L, x, y, string, c, edge) => L.label(x - Math.floor(labelWidth(string) / 2), y, string, c, edge);

// Embossed label tape
export function dymo(L, x, y, string) {
  const w = string.length * 6 + 5;
  L.rect(x + 1, y + 1, w, 11, K.C0);
  L.rect(x, y, w, 11, K.O1);
  L.rect(x, y, w, 1, K.O2);
  L.text(x + 3, y + 2, string, K.P6);
}

// ---------- controls ----------

export function key(L, x, y, w, h, { down, hot, icon, name, nudge = 0 }) {
  const face = hot ? [K.O1, K.O2, K.O3] : [K.P3, K.P4, K.P5];
  const [edge, front, frontLow, ink] = hot ? [K.O4, K.O1, K.O0, K.P6] : [K.P6, K.P2, K.P1, K.P0];
  const travel = Math.max(2, Math.round(h * 0.12));
  y += down ? travel : 0;
  const lip = down ? 2 : 2 + travel; // how much of the front you can see
  const top = h - 2 - travel;
  L.round(x, y, w, top + lip, 3, K.C0);
  L.round(x + 1, y + 1, w - 2, top + lip - 2, 2, (i, j) => (j > y + top + lip - 4 ? frontLow : front));
  L.round(x + 1, y + 1, w - 2, top - 2, 2, (i, j) => shade(face, (down ? 0.55 : 0.95) - 0.7 * ((j - y) / top), i, j, 3));
  L.rect(x + 3, y + 1, w - 6, 1, edge);
  L.rect(x + 1, y + 3, 1, top - 6, edge);
  L.rect(x + 3, y + top - 2, w - 6, 1, face[0]);

  const cx = x + Math.floor(w / 2);
  const n = icon ? 5 : 0;
  const cy = y + 3 + n;
  const arrow = (ax, dir) => { for (let i = 0; i < n; i++) L.rect(ax + i * dir, cy - n + 1 + i, 1, n * 2 - 1 - i * 2, ink); };
  if (icon === "play") arrow(cx - 2, 1);
  if (icon === "ff") { arrow(cx - 5, 1); arrow(cx, 1); }
  if (icon === "rew") { arrow(cx + 5, -1); arrow(cx, -1); }
  if (icon === "eject") {
    for (let i = 0; i < n; i++) L.rect(cx - i, cy - n + 1 + i, i * 2 + 1, 1, ink);
    L.rect(cx - n + 1, cy + 2, n * 2 - 1, 2, ink);
  }
  centred(L, cx + nudge, icon ? y + top - 9 : y + Math.floor((top - 5) / 2), name, ink, hot ? undefined : K.P6);
}

export function knob(L, x, y, r, value) {
  L.disc(x + 2, y + 3, r, (i, j, now) => darker[now]);
  L.disc(x, y, r, K.C0);
  for (let a = 0; a < 360; a += 24) { // knurled edge
    const t = (a + value * 270) * Math.PI / 180;
    L.set(Math.round(x + Math.cos(t) * (r - 0.6)), Math.round(y + Math.sin(t) * (r - 0.6)), K.C4);
  }
  L.disc(x, y, r - 2, (i, j) => shade([K.C3, K.C4, K.C5, K.C6], 0.5 - (i - x + j - y) / (r * 3.2), i, j, 2));
  const a = (-225 + value * 270) * Math.PI / 180;
  L.line(Math.round(x + Math.cos(a) * 2), Math.round(y + Math.sin(a) * 2), Math.round(x + Math.cos(a) * (r - 2)), Math.round(y + Math.sin(a) * (r - 2)), K.O2);
}

export function push(L, x, y, r, down, name = "O") {
  const c = ramp[name];
  L.disc(x, y, r + 2, K.C0);
  L.disc(x, y, r, down ? c[0] : c[1]);
  const lift = down ? 0 : 1;
  L.disc(x, y - lift, r - 1, (i, j) => shade(c.slice(1, 4), (down ? 0.35 : 0.72) - (i - x + j - y) / (r * 3.4), i, j, 2));
  L.set(x - Math.round(r / 2.5), y - lift - Math.round(r / 2.5), c[c.length - 1]);
}

export function rocker(L, x, y, on) {
  L.round(x, y, 21, 15, 2, K.C0);
  L.rect(x + 1, y + 15, 19, 1, K.C4);
  const [a, b] = on ? [K.O3, K.O2] : [K.O0, K.O1];
  L.rect(x + 2, y + 2, 8, 11, a);
  L.rect(x + 11, y + 2, 8, 11, b);
  L.rect(x + 2, y + 2, 17, 1, on ? K.O4 : K.O1);
  L.rect(on ? x + 17 : x + 2, y + 3, 2, 10, on ? K.O1 : darker[K.O0]);
  if (on) L.rect(x + 4, y + 5, 1, 5, K.P6);
}

export function toggle(L, x, y, on) {
  L.disc(x, y, 6, K.C0);
  L.disc(x, y, 5, K.C5);
  L.disc(x, y, 3, K.C1);
  const d = on ? -1 : 1;
  for (let n = 0; n < 8; n++) L.rect(x - 1, y + n * d, 3, 1, K.C5);
  for (let n = 0; n < 8; n++) L.set(x - 1, y + n * d, K.P6);
  L.rect(x - 2, y + 8 * d - (on ? 1 : 1), 5, 3, K.C6);
  L.rect(x - 2, y + 8 * d - 1, 4, 1, K.P6);
}

// ---------- moving-coil meter ----------

const swing = (v, r, cx, cy) => {
  const a = (-52 + Math.max(-0.05, Math.min(1.04, v)) * 104) * Math.PI / 180;
  return [Math.round(cx + Math.sin(a) * r), Math.round(cy - Math.cos(a) * r)];
};
// centre and radius of the arc, small enough that its ends stay inside the frame
const pivot = (x, y, w, h) => [x + Math.floor(w / 2), y + h + 5, Math.min(h - 1, Math.floor((w / 2 - 2) / 0.8))];

export function meterFace(L, x, y, w, h, { steps, red, low, high }) {
  L.round(x - 2, y - 2, w + 4, h + 4, 3, K.C0);
  L.rect(x, y + h + 2, w, 1, K.P6);
  L.round(x, y, w, h, 1, (i, j) => shade([K.P4, K.P5, K.P6], 0.25 + ((j - y) / h) * 0.9, i, j, 2));
  L.rect(x, y, w, 2, K.P3);
  const [cx, cy, r] = pivot(x, y, w, h);
  for (let n = 0; n <= 60; n++) {
    const v = n / 60;
    const c = v >= red ? K.O2 : K.P1;
    L.set(...swing(v, r, cx, cy), c);
    if (v >= red) L.set(...swing(v, r - 1, cx, cy), c);
  }
  for (let n = 0; n <= steps; n++) {
    const v = n / steps;
    L.line(...swing(v, r, cx, cy), ...swing(v, r - 3, cx, cy), v >= red ? K.O1 : K.P0);
  }
  L.label(x + 2, y + h - 7, low, K.P0);
  L.label(x + w - 2 - labelWidth(high), y + h - 7, high, K.O1);
}

export function meterNeedle(L, x, y, w, h, value, lit) {
  if (!lit) L.tone(x, y, w, h, darker);
  const [cx, cy, r] = pivot(x, y, w, h);
  const inside = new Layer(w, h);
  const [tx, ty] = swing(value, r - 2, cx - x, cy - y);
  const [mx, my] = swing(value, r - 7, cx - x, cy - y);
  inside.line(cx - x, cy - y, tx, ty, K.P0);
  inside.line(mx, my, tx, ty, K.O2);
  L.blit(inside, x, y);
  L.each(x, y + h - 3, w, 3, i => (Math.abs(i - cx) < 6 ? K.C1 : undefined));
  L.tone(x, y, w, h, lighter, (i, j) => { // glass
    const k = i - x + (j - y);
    return k > 8 && k < 17 && threshold(i, j) < 0.35;
  });
}

// ---------- cassettes, 116 x 74 ----------

export const TAPE = { w: 116, h: 74 };
const HUBS = [[33, 35], [82, 35]];

// Hand-lettered titles, on a slightly wandering baseline
const SCRIPT = {
  M: ["#.....#", "##...##", "##...##", "#.#.#.#", "#.#.#.#", "#..#..#", "#.....#", "#.....#"],
  W: ["#.....#", "#.....#", "#..#..#", "#..#..#", "#.#.#.#", "#.#.#.#", "##...##", ".#...#."],
  A: ["..##.", "..##.", ".#..#", ".#..#", ".####", "#...#", "#...#", "#...#"],
  C: [".###.", "#...#", "#....", "#....", "#....", "#....", "#...#", ".###."],
  D: ["###..", "#..#.", "#...#", "#...#", "#...#", "#...#", "#..#.", "###.."],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#....", "#...."],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "....#", "####."],
  a: ["", "", "", ".###", "#..#", "#..#", "#.##", ".#.#"],
  c: ["", "", "", ".##", "#..", "#..", "#..", ".##"],
  d: ["...#", "...#", "...#", ".###", "#..#", "#..#", "#..#", ".###"],
  e: ["", "", "", ".##.", "#..#", "####", "#...", ".###"],
  i: ["", "#", "", "#", "#", "#", "#", "#"],
  m: ["", "", "", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
  n: ["", "", "", "#.#.", "##.#", "#..#", "#..#", "#..#"],
  o: ["", "", "", ".##.", "#..#", "#..#", "#..#", ".##."],
  r: ["", "", "", "#.##", "##..", "#...", "#...", "#..."],
  s: ["", "", "", ".###", "#...", ".##.", "...#", "###."],
  t: ["", ".#.", ".#.", "###", ".#.", ".#.", ".#.", "..#"],
  u: ["", "", "", "#..#", "#..#", "#..#", "#.##", ".#.#"],
  v: ["", "", "", "#..#", "#..#", "#..#", ".##.", ".#.."],
  B: ["###..", "#..#.", "#..#.", "###..", "#..#.", "#...#", "#...#", "####."],
  E: ["####", "#...", "#...", "###.", "#...", "#...", "#...", "####"],
  G: [".###.", "#...#", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#", "#...#"],
  I: ["###", ".#.", ".#.", ".#.", ".#.", ".#.", ".#.", "###"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#", "#...#"],
  L: ["#...", "#...", "#...", "#...", "#...", "#...", "#...", "####"],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#.#.#", "#..##", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#", "#...#"],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", ".#.#.", "..#.."],
  X: ["#...#", "#...#", ".#.#.", "..#..", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", "..#..", ".#...", "#....", "#####"],
  b: ["#...", "#...", "#...", "###.", "#..#", "#..#", "#..#", "###."],
  f: [".##", "#..", "#..", "###", "#..", "#..", "#..", "#.."],
  g: ["", "", "", ".###", "#..#", "#..#", ".###", "...#", "...#", ".##."],
  h: ["#...", "#...", "#...", "#.#.", "##.#", "#..#", "#..#", "#..#"],
  j: ["", ".#", "", ".#", ".#", ".#", ".#", ".#", "#."],
  k: ["#...", "#...", "#...", "#..#", "#.#.", "##..", "#.#.", "#..#"],
  l: ["#", "#", "#", "#", "#", "#", "#", "#"],
  p: ["", "", "", "###.", "#..#", "#..#", "#..#", "###.", "#...", "#..."],
  q: ["", "", "", ".###", "#..#", "#..#", "#..#", ".###", "...#", "...#"],
  w: ["", "", "", "#...#", "#...#", "#.#.#", "#.#.#", ".#.#."],
  x: ["", "", "", "#..#", "#..#", ".##.", "#..#", "#..#"],
  y: ["", "", "", "#..#", "#..#", "#..#", ".###", "...#", "...#", ".##."],
  z: ["", "", "", "####", "..#.", ".#..", "#...", "####"],
  0: [".##.", "#..#", "#..#", "#..#", "#..#", "#..#", "#..#", ".##."],
  1: [".#", "##", ".#", ".#", ".#", ".#", ".#", ".#"],
  2: [".##.", "#..#", "...#", "...#", "..#.", ".#..", "#...", "####"],
  3: ["###.", "...#", "...#", ".##.", "...#", "...#", "...#", "###."],
  4: ["..#.", ".##.", ".##.", "#.#.", "#.#.", "####", "..#.", "..#."],
  5: ["####", "#...", "#...", "###.", "...#", "...#", "...#", "###."],
  6: [".##.", "#...", "#...", "###.", "#..#", "#..#", "#..#", ".##."],
  7: ["####", "...#", "...#", "..#.", "..#.", ".#..", ".#..", ".#.."],
  8: [".##.", "#..#", "#..#", ".##.", "#..#", "#..#", "#..#", ".##."],
  9: [".##.", "#..#", "#..#", "#..#", ".###", "...#", "...#", ".##."],
  "!": ["#", "#", "#", "#", "#", "#", "", "#"],
  "?": [".##.", "#..#", "...#", "..#.", ".#..", ".#..", "", ".#.."],
  "'": ["#", "#"],
  ".": ["", "", "", "", "", "", "", "#"],
  ",": ["", "", "", "", "", "", ".#", ".#", "#."],
  "-": ["", "", "", "", "", "###"],
  "&": [".#..", "#.#.", "#.#.", ".#..", "#.#.", "#..#", "#.#.", ".#.#"]
};
// How wide a title comes out, so long ones can be refused before they overflow
export const scriptWidth = string => [...string].reduce((n, ch) => n + (ch === " " ? 4 : SCRIPT[ch] ? Math.max(...SCRIPT[ch].map(r => r.length)) + 1 : 0), 0);
export function handwrite(L, x, y, string, c) {
  const wander = [0, 1, 0, 0, 1, 0, 1, 0];
  [...string].forEach((ch, n) => {
    if (ch === " ") { x += 4; return; }
    const rows = SCRIPT[ch];
    if (!rows) return;
    L.art(x, y + wander[n % 8], rows, { "#": c });
    x += Math.max(...rows.map(r => r.length)) + 1;
  });
}

const LABELS = {
  mountain: {
    shell: "C", paper: [K.P5, K.P6], ink: K.B0, rule: K.P3, number: [97, 24],
    art(L) {
      L.disc(97, 14, 6, K.O2);
      L.disc(96, 13, 4, (i, j) => (threshold(i, j) < 0.6 ? K.O3 : K.O2));
      L.each(92, 18, 12, 3, (i, j, now) => (now === K.O2 && threshold(i, j) < 0.5 ? K.O1 : undefined));
      hills(L, [[14, 33, 0.7], [40, 30, 0.8], [66, 32, 0.75], [101, 29, 0.7]], [K.B2, K.P5, K.P6], 16);
      hills(L, [[24, 39, 0.55], [58, 41, 0.5], [90, 37, 0.5], [112, 41, 0.6]], [K.B1, K.B2, K.B0], 15);
    }
  },
  arcade: {
    shell: "P", paper: [K.C1, K.C2], ink: K.Y2, rule: K.C4, number: [97, 9],
    art(L) {
      const block = (x, y, c) => { // one bevelled block
        L.rect(x, y, 5, 5, c[1]);
        L.rect(x, y, 5, 1, c[2]);
        L.rect(x, y, 1, 5, c[2]);
        L.rect(x + 1, y + 4, 4, 1, c[0]);
        L.rect(x + 4, y + 1, 1, 4, c[0]);
      };
      const O = [K.O1, K.O2, K.O4], T = [K.T1, K.T2, K.T3], Y = [K.Y0, K.Y1, K.Y2], U = ramp.U, B = ramp.B;
      const wall = ["OO.TT....YYYY...U...", "OOTT.B..........UUUU", "BBB.BB.OOYY...TTU.BB"];
      wall.forEach((row, j) => [...row].forEach((ch, i) => {
        const c = { O, T, Y, U, B }[ch];
        if (c) block(8 + i * 5, 35 + j * 5, c);
      }));
      L.rect(8, 22, 14, 3, K.G3); // a snake, on its way to an apple
      L.rect(19, 22, 3, 10, K.G3);
      L.rect(19, 29, 1, 3, K.G2);
      L.rect(8, 24, 11, 1, K.G2);
      L.rect(96, 22, 3, 3, K.O2);
      L.set(97, 21, K.G3);
    }
  },
  slime: { // a slime, a sword, and somewhere to go
    shell: "G", paper: [K.B0, K.B0], ink: K.P6, rule: K.B1, number: [97, 24],
    art(L) {
      for (const [x, y] of [[14, 24], [27, 22], [44, 23], [63, 22], [79, 24], [90, 31], [104, 33]]) L.set(x, y, K.P6);
      hills(L, [[34, 36, 0.35], [84, 34, 0.35]], [K.G0, K.B1, K.G1], 15);
      L.each(7, 43, 102, 7, (i, j) => (threshold(i, j) < (j - 42) / 5 ? K.G2 : K.G1));
      L.each(7, 28, 18, 20, (i, j) => { // the slime
        const u = (i - 15) / 8.5;
        const v = (j - 46) / (i > 15 ? 15 : 13);
        return u * u + v * v <= 1 && j < 48 ? shade([K.G1, K.G2, K.G3, K.G4], 0.62 - u * 0.25 - (j - 38) / 26, i, j, 2.4) : undefined;
      });
      for (const x of [12, 17]) { L.rect(x, 38, 2, 4, K.P6); L.rect(x + (x < 15 ? 1 : 0), 39, 1, 2, K.C0); }
      L.rect(13, 44, 5, 1, K.C0);
      for (let y = 29; y < 40; y++) { L.set(101, y, K.C6); L.set(102, y, K.P6); } // the sword, stuck in a hill
      L.rect(98, 39, 8, 1, K.Y1);
      L.rect(101, 40, 2, 4, K.N1);
      L.rect(101, 43, 2, 1, K.Y2);
    }
  },
  data: {
    shell: "C", paper: [K.T0, K.T1], ink: K.P6, rule: K.T2, number: [97, 9],
    art(L) {
      for (let x = 9; x < 108; x += 4) {
        const v = Math.sin(x * 0.09) * 0.5 + Math.sin(x * 0.23 + 1) * 0.3 + 0.8;
        for (let n = 0; n < v * 7; n++) L.rect(x, 47 - n * 3, 2, 2, n > v * 5 ? K.T3 : K.T2);
      }
    }
  },
  sound: {
    shell: "O", paper: [K.C1, K.C2], ink: K.Y2, rule: K.C4, number: [97, 9],
    art(L) {
      for (let x = 10; x < 107; x += 3) {
        const v = 1 + Math.round(9 * Math.abs(Math.sin(x * 0.21) * Math.cos(x * 0.083)));
        L.rect(x, 36 - v, 2, v * 2, K.Y1);
        L.rect(x, 36 - v, 2, 1, K.Y2);
      }
    }
  },
  shop: { // a blueprint
    shell: "T", paper: [K.B0, K.B0], ink: K.P6, rule: K.B1, number: [97, 9],
    art(L) {
      for (let x = 11; x < 109; x += 6) L.rect(x, 21, 1, 29, K.B1);
      for (let y = 24; y < 50; y += 6) L.rect(7, y, 102, 1, K.B1);
      const ring = (x, y, r) => { for (let a = 0; a < 40; a++) L.set(Math.round(x + r * Math.cos(a / 6.37)), Math.round(y + r * Math.sin(a / 6.37)), K.P6); };
      ring(15, 32, 6);
      L.line(15, 32, 18, 28, K.O3);
      L.frame(9, 42, 13, 6, K.P6);
      L.rect(9, 45, 13, 1, K.B2);
      ring(101, 28, 3);
      L.set(101, 28, K.O3);
      L.frame(95, 36, 13, 9, K.P6);
      L.line(101, 44, 104, 39, K.O3);
      L.rect(95, 48, 13, 1, K.B2); // dimension line
      L.rect(95, 47, 1, 3, K.B2);
      L.rect(107, 47, 1, 3, K.B2);
    }
  },
  stripe: {
    shell: "P", paper: [K.P5, K.P6], ink: K.N0, rule: K.P3, number: [97, 9],
    art(L) { [K.O2, K.O3, K.Y1, K.N1].forEach((c, i) => L.rect(7, 30 + i * 4, 102, 4, c)); }
  },
  plain: { shell: "C", paper: [K.P5, K.P6], ink: K.C1, rule: K.B2, number: [97, 9], art(L) { for (let y = 25; y < 50; y += 6) L.rect(9, y, 98, 1, K.B2); } }
};
export const TAPE_ART = Object.keys(LABELS);

// a range of hills lit from the left, with mist at its foot
function hills(L, peaks, colours, floor) {
  for (let x = 7; x < 109; x++) {
    let top = 50;
    let peak = peaks[0];
    for (const p of peaks) {
      const y = p[1] + Math.abs(x - p[0]) * p[2] + (x * 7 % 5 === 0 ? 1 : 0);
      if (y < top) { top = y; peak = p; }
    }
    for (let y = Math.round(top); y < 50; y++) {
      const depth = (y - top) / floor;
      // the lit face narrows downhill and its edge zigzags like a ridge
      const fall = y - peak[1];
      const ridge = peak[0] - fall * 0.25 + [0, 1, 2, 1, -1, -2][Math.abs(Math.round(fall)) % 6];
      L.set(x, y, x < ridge && x > peak[0] - 3 - fall * 0.9 && depth < 0.75 ? colours[1] : threshold(x, y) < depth - 0.35 ? colours[2] : colours[0]);
    }
  }
}

export function drawCassette({ art, title, number, shell }) {
  const a = LABELS[art] ?? LABELS.data;
  const c = ramp[shell ?? a.shell];
  const n = c.length;
  const [low, mid, high, top, side] = { C: [c[2], c[3], c[4], c[5], c[4]], P: [c[2], c[3], c[4], c[6], c[5]] }[shell ?? a.shell] ?? [c[n - 4], c[n - 3], c[n - 3], c[n - 1], c[n - 2]];
  const L = new Layer(TAPE.w, TAPE.h);
  L.round(0, 0, 116, 74, 4, K.C0);
  L.round(1, 1, 114, 72, 3, (i, j) => shade([low, mid, high], 0.75 - j / 105, i, j, 4));
  L.rect(4, 1, 108, 1, top);
  L.rect(1, 4, 1, 64, side);
  L.rect(4, 72, 108, 1, darker[low]);

  // paper label
  L.round(6, 5, 104, 46, 2, darker[low]);
  L.round(7, 6, 102, 44, 2, (i, j) => shade(a.paper, 1.15 - j / 62, i, j, 3));
  L.each(11, 19, 74, 1, i => (i % 9 === 8 ? undefined : a.rule));
  a.art(L);
  handwrite(L, 11, 8, title, a.ink);
  L.label(...a.number, number, a.ink);

  // window with the tape packs showing
  L.round(23, 25, 70, 21, 10, K.C0);
  L.round(24, 26, 68, 19, 9, K.C1);
  L.rect(33, 45, 50, 1, K.C4);
  L.rect(43, 28, 30, 15, K.C0);
  L.each(44, 29, 28, 13, (i, j) => {
    const p = Math.hypot(i - HUBS[0][0], j - 35);
    const q = Math.hypot(i - HUBS[1][0], j - 35);
    if (p < 20) return p > 18.6 ? K.N1 : K.N0;
    if (q < 14) return q > 12.6 ? K.N1 : K.N0;
    return threshold(i, j) < 0.3 ? K.C4 : K.C3;
  });
  L.line(46, 40, 55, 31, K.C5); // glint
  L.line(47, 41, 57, 31, K.C4);

  // tape opening
  L.each(27, 58, 62, 14, (i, j, now) => (threshold(i, j) < 0.25 ? darker[now] : undefined));
  L.line(24, 72, 28, 56, darker[low]);
  L.line(91, 72, 87, 56, darker[low]);
  L.rect(28, 56, 60, 1, darker[low]);
  L.rect(29, 57, 58, 1, top);
  for (const x of [38, 77]) L.disc(x, 66, 2, K.C0);
  for (const x of [49, 64]) L.rect(x, 65, 3, 3, K.C0);
  for (const [x, y] of [[4, 69], [111, 69], [57, 61]]) {
    L.disc(x, y, 1, K.C6);
    L.set(x, y, K.C1);
  }
  hubs(L, 0, 0, 0);
  return L;
}

// Six teeth, so four frames of 15 degrees make a full step round
export function hub(L, x, y, frame) {
  L.disc(x, y, 7, K.C0);
  L.disc(x, y, 6, K.P5);
  L.each(x - 6, y - 6, 13, 13, (i, j, now) => (now === K.P5 && i + j < x + y - 5 ? K.P6 : now === K.P5 && i + j > x + y + 5 ? K.P3 : undefined));
  L.disc(x, y, 4, K.C0);
  for (let k = 0; k < 6; k++) {
    const a = ((k * 60 + frame * 15 + 8) * Math.PI) / 180;
    L.set(Math.round(x + Math.cos(a) * 3.2), Math.round(y + Math.sin(a) * 3.2), K.P5);
  }
}
export const hubs = (L, ox, oy, frame) => HUBS.forEach(([x, y]) => hub(L, ox + x, oy + y, frame));
export function spindles(L, ox, oy) {
  for (const [hx, hy] of HUBS) {
    const x = ox + hx;
    const y = oy + hy;
    L.disc(x, y, 5, K.C0);
    L.disc(x, y, 4, K.C4);
    L.disc(x, y, 2, K.C6);
    L.set(x - 1, y - 1, K.P6);
    L.set(x, y, K.C1);
  }
}
export function castShadow(L, sprite, x, y, drop) {
  L.tone(x + drop, y + drop, sprite.w, sprite.h, darker, (i, j) => sprite.get(i - x - drop, j - y - drop) !== NONE);
}

// ---------- glass ----------

// Bulging rectangle: true inside the visible part of a w x h tube. A higher
// `flat` squares off the corners.
export function tubeMask(w, h, flat = 8) {
  const seen = new Uint8Array(w * h).map((_, n) =>
    Math.abs((n % w + 0.5) / w * 2 - 1) ** (flat + 1) + Math.abs(((n / w | 0) + 0.5) / h * 2 - 1) ** (flat - 1) < 1);
  return (i, j) => i >= 0 && j >= 0 && i < w && j < h && seen[j * w + i] === 1;
}

export function tubeFrame(L, x, y, w, h) {
  plate(L, x - 5, y - 5, w + 10, h + 10, "C", { screws: false, r: 7 });
  L.rect(x - 1, y - 1, w + 2, h + 2, K.C0);
}
// What the glass does to each pixel is always the same, so it's worked out once
// per tube: 1 hides it behind the bezel, 2 is the reflection, 3 the bright rim.
export const glassMap = (w, h, inside) => inside.glass ??= new Uint8Array(w * h).map((_, n) => {
  const i = n % w;
  const j = (n - i) / w;
  if (!inside(i, j)) return 1;
  const k = i + j * 0.8;
  if (k > 14 && k < 30 && j > 3 && threshold(i, j) < 0.3) return 2;
  return !inside(i - 2, j - 2) && i + j < 60 && threshold(i, j) < 0.6 ? 3 : 0;
});
export function glass(L, x, y, w, h, inside) {
  const does = glassMap(w, h, inside);
  for (let j = 0, n = 0; j < h; j++) {
    for (let i = 0, d = (y + j) * L.w + x; i < w; i++, n++, d++) {
      if (does[n] === 0) continue;
      L.px[d] = does[n] === 1 ? K.C0 : does[n] === 2 ? lighter[L.px[d]] : K.C3;
    }
  }
}
