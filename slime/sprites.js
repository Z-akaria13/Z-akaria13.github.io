// Every picture in the game. Each is drawn once in "inks" (four shades, dark to
// light) and then dipped in different ones, which is how six Slimes cost one.
import { Layer, K, NONE, shade, threshold } from "../console/pixel-kit.js";
import { dice, hash } from "./kit.js";

const k = (...names) => names.map(n => K[n]);
export const INKS = {
  green: k("G1", "G2", "G3", "G4"), blue: k("B0", "B1", "B2", "P6"), yellow: k("Y0", "Y1", "Y2", "P6"),
  red: k("O0", "O1", "O2", "O4"), orange: k("O1", "O2", "O3", "O4"), violet: k("U0", "U1", "U2", "P6"),
  ice: k("W1", "W2", "W3", "W4"), brown: k("N0", "N1", "Y0", "Y1"), grey: k("C3", "C4", "C5", "C6"),
  dark: k("C1", "C2", "C3", "C5"), teal: k("T0", "T1", "T2", "T3"), bone: k("P1", "P3", "P5", "P6"), putty: k("P0", "P1", "P2", "P3")
};
// a second colour that always argues nicely with the first
const RIVAL = { green: "orange", blue: "orange", yellow: "violet", red: "yellow", orange: "teal", violet: "yellow", ice: "violet", brown: "red", grey: "red", dark: "green", teal: "red", bone: "red", putty: "red" };
export const rival = ink => RIVAL[ink];

const memo = new Map();
const once = (key, make) => {
  let L = memo.get(key);
  if (!L) memo.set(key, L = make());
  return L;
};

// ---------- brushes ----------

// a lit lump
function ball(L, cx, cy, rx, ry, c, lift = 0) {
  L.each(Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(rx * 2) + 2, Math.ceil(ry * 2) + 2, (i, j) => {
    const u = (i - cx) / rx;
    const v = (j - cy) / ry;
    return u * u + v * v <= 1 ? shade(c, 0.6 + lift - u * 0.28 - v * 0.42, i, j, 2.6) : undefined;
  });
}
// a filled shape from its corners
function poly(L, points, paint) {
  const ys = points.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const cuts = [];
    points.forEach(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length];
      if ((y0 <= y) !== (y1 <= y)) cuts.push(x0 + (y - y0) / (y1 - y0) * (x1 - x0));
    });
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      for (let x = Math.round(cuts[i]); x <= Math.round(cuts[i + 1]); x++) L.set(x, y, typeof paint === "function" ? paint(x, y) : paint);
    }
  }
}
const slope = (c, top, bottom, lift = 0) => (x, y) => shade(c, 0.95 + lift - (y - top) / (bottom - top) * 0.8, x, y, 2.4);
// draw the left half, get the right for free
function mirror(L) {
  L.each(L.w >> 1, 0, L.w >> 1, L.h, (i, j) => L.get(L.w - 1 - i, j));
}
function outline(L, c = K.C0) {
  const src = new Layer(L.w, L.h);
  src.px.set(L.px);
  L.each(0, 0, L.w, L.h, (i, j, now) => (now === NONE && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => src.get(i + a, j + b) !== NONE) ? c : undefined));
  return L;
}
export function flipped(L) {
  const out = new Layer(L.w, L.h);
  out.each(0, 0, L.w, L.h, (i, j) => L.get(L.w - 1 - i, j));
  return out;
}
const eyes = (L, x, y, gap, r = 3, look = K.C0) => { // pair, looking at you
  for (const s of [-1, 1]) {
    L.disc(24 + s * gap - (s > 0 ? 1 : 0), y, r, K.P6);
    L.disc(24 + s * gap - (s > 0 ? 1 : 0) - s, y + 1, Math.max(0.6, r - 2), look);
  }
};

// ---------- monsters, up close: 48 x 48, feet at the bottom ----------

const BIG = {
  slime(L, c) {
    ball(L, 24, 36, 21, 10, c);
    ball(L, 23, 29, 15, 14, c, 0.05);
    ball(L, 33, 20, 5, 5, c, 0.1);
    L.each(3, 45, 42, 3, () => NONE);
    for (const [x, y] of [[9, 45], [16, 46], [30, 46], [38, 45]]) L.rect(x, y, 4, 1, c[1]);
    L.disc(17, 22, 2, c[3]);
    L.set(21, 19, c[3]);
    for (const [x, y] of [[35, 34], [38, 38], [12, 39]]) { L.disc(x, y, 1, c[3]); L.set(x, y, c[2]); }
    eyes(L, 24, 28, 6, 4);
    L.line(18, 37, 21, 39, K.C0); L.line(21, 39, 28, 39, K.C0); L.line(28, 39, 31, 36, K.C0);
    L.rect(22, 40, 3, 2, K.P6);
  },
  rat(L, c, a) {
    for (let n = 0; n < 34; n++) L.rect(36 + Math.round(Math.sin(n / 5) * 5), 45 - n, 2, 2, n % 4 < 2 ? a[2] : a[1]); // tail
    ball(L, 24, 35, 13, 12, c);
    ball(L, 24, 38, 7, 8, c, 0.35);
    ball(L, 12, 11, 8, 8, c); ball(L, 12, 12, 5, 5, a, 0.1);
    ball(L, 35, 11, 8, 8, c); ball(L, 35, 12, 5, 5, a, 0.1);
    ball(L, 24, 19, 11, 9, c, 0.05);
    eyes(L, 24, 17, 5, 3);
    ball(L, 24, 24, 5, 4, c, 0.3);
    L.disc(24, 22, 1.5, a[2]);
    L.rect(22, 27, 2, 4, K.P6); L.rect(25, 27, 2, 4, K.P6);
    for (const s of [-1, 1]) for (const d of [-1, 1, 3]) L.line(24 + s * 6, 24, 24 + s * 15, 23 + d * 2, c[3]);
    for (const x of [13, 30]) { ball(L, x + 2, 45, 5, 2.4, a); }
    ball(L, 14, 32, 3, 5, c, 0.1); ball(L, 34, 32, 3, 5, c, 0.1);
  },
  bat(L, c, a) {
    poly(L, [[22, 16], [10, 4], [1, 10], [0, 28], [6, 23], [10, 31], [15, 25], [20, 32]], (x, y) => shade(c, 0.75 - y / 48 - Math.abs(x - 10) / 60, x, y, 2));
    L.line(21, 18, 10, 5, c[3]); L.line(12, 8, 6, 23, c[0]); L.line(14, 10, 11, 29, c[0]); L.line(17, 13, 15, 25, c[0]);
    mirror(L);
    poly(L, [[15, 16], [15, 4], [22, 12]], c[1]); poly(L, [[33, 16], [33, 4], [26, 12]], c[1]);
    poly(L, [[17, 14], [17, 8], [21, 12]], a[2]); poly(L, [[31, 14], [31, 8], [27, 12]], a[2]);
    ball(L, 24, 23, 10, 11, c, 0.1);
    ball(L, 24, 30, 5, 5, c, 0.4);
    eyes(L, 24, 20, 4, 3, a[1]);
    L.rect(20, 27, 9, 2, K.C0); L.rect(21, 27, 1, 3, K.P6); L.rect(27, 27, 1, 3, K.P6);
    L.rect(20, 34, 2, 3, a[1]); L.rect(27, 34, 2, 3, a[1]);
  },
  shroom(L, c, a) {
    ball(L, 24, 35, 9, 12, INKS.bone, 0.05);
    L.each(4, 4, 41, 24, (i, j) => {
      const u = (i - 24) / 20;
      const v = (j - 25) / 20;
      if (u * u + v * v > 1 || j > 25 + 2 * Math.cos(u * 1.5)) return undefined;
      return shade(c, 0.62 - u * 0.3 - v * 0.5 - 0.35, i, j, 2.4);
    });
    for (const [x, y, r] of [[15, 14, 4], [28, 10, 3], [36, 19, 3], [24, 20, 2], [9, 22, 2]]) { L.disc(x, y, r, K.P6); L.disc(x + 1, y + 1, Math.max(0, r - 2), K.P5); }
    L.each(9, 26, 31, 2, (i, j) => (i % 3 ? K.P3 : K.P1));
    eyes(L, 24, 34, 4, 2.5);
    L.rect(16, 30, 6, 1, K.C0); L.rect(27, 30, 6, 1, K.C0);
    L.rect(21, 40, 7, 3, K.C0); L.rect(22, 40, 5, 1, K.P6); L.rect(23, 42, 3, 1, a[2]);
    ball(L, 13, 38, 3, 3, INKS.bone); ball(L, 35, 38, 3, 3, INKS.bone);
    ball(L, 19, 46, 5, 1.6, c); ball(L, 30, 46, 5, 1.6, c);
  },
  snake(L, c, a) {
    ball(L, 24, 42, 21, 5.5, c, -0.15);
    ball(L, 25, 37, 16, 5, c);
    ball(L, 24, 32, 11, 5, c, 0.05);
    poly(L, [[24, 2], [12, 7], [8, 16], [14, 26], [20, 33], [28, 33], [34, 26], [40, 16], [36, 7]], (x, y) => shade(c, 0.72 - y / 60 - (x - 24) / 60, x, y, 2.4));
    poly(L, [[20, 16], [18, 26], [21, 33], [27, 33], [30, 26], [28, 16]], (x, y) => (y % 4 === 0 ? a[1] : a[2]));
    for (const s of [-1, 1]) { ball(L, 24 + s * 11, 15, 2.6, 4, a); }
    ball(L, 24, 11, 8, 7, c, 0.15);
    eyes(L, 24, 10, 4, 2.6);
    L.line(17, 6, 22, 9, K.C0); L.line(31, 6, 26, 9, K.C0);
    L.rect(20, 16, 9, 1, K.C0); L.rect(20, 17, 2, 3, K.P6); L.rect(27, 17, 2, 3, K.P6);
    L.rect(24, 17, 1, 6, K.O2); L.set(23, 23, K.O2); L.set(25, 23, K.O2);
    for (let x = 8; x < 42; x += 6) L.rect(x, 41, 3, 1, a[2]);
  },
  crab(L, c, a) {
    for (const [y, x] of [[33, 3], [37, 4], [41, 7]]) { L.line(14, y - 3, x, y, c[1]); L.line(14, y - 2, x, y + 1, c[2]); L.line(x, y, x + 1, y + 4, c[1]); L.line(x + 1, y, x + 2, y + 4, c[0]); }
    ball(L, 8, 20, 3, 6, c); // arm
    ball(L, 9, 10, 8, 9, c, 0.05);
    poly(L, [[9, 0], [7, 11], [14, 2]], NONE);
    mirror(L);
    ball(L, 24, 33, 17, 11, c, 0.05);
    for (const [x, y] of [[14, 28], [20, 25], [30, 25], [35, 29], [25, 29]]) L.disc(x, y, 1, c[3]);
    L.rect(18, 15, 2, 9, c[2]); L.rect(28, 15, 2, 9, c[2]);
    eyes(L, 24, 14, 5, 3.4, a[0]);
    L.rect(17, 36, 15, 4, K.C0); for (let x = 18; x < 31; x += 3) L.rect(x, 36, 2, 2, K.P6);
    L.line(15, 34, 17, 36, K.C0); L.line(33, 34, 31, 36, K.C0);
  },
  skeleton(L, c, a) {
    ball(L, 24, 12, 10, 10, c, 0.15);
    L.rect(18, 18, 13, 6, c[2]); L.rect(18, 23, 13, 1, c[1]);
    for (const s of [-1, 1]) { L.disc(24 + s * 4, 13, 3, K.C0); L.set(24 + s * 4, 13, a[2]); L.set(24 + s * 4, 14, a[2]); }
    L.rect(24, 17, 1, 2, K.C0);
    for (let x = 19; x < 31; x += 2) L.rect(x, 20, 1, 3, K.C0);
    L.rect(23, 24, 3, 14, c[2]);
    for (let n = 0; n < 4; n++) { const w = 8 - n; L.rect(24 - w, 26 + n * 3, w * 2 + 1, 2, n ? c[2] : c[3]); L.rect(24 - w, 27 + n * 3, w * 2 + 1, 1, c[1]); L.rect(24, 26 + n * 3, 1, 2, c[0]); }
    poly(L, [[17, 37], [32, 37], [28, 41], [20, 41]], c[2]);
    for (const s of [-1, 1]) { L.rect(24 + s * 5, 40, 2, 7, c[2]); L.rect(24 + s * 5 - 1, 46, 4, 1, c[3]); }
    L.line(16, 27, 11, 33, c[2]); L.line(15, 27, 10, 33, c[1]); L.line(11, 33, 13, 38, c[3]);
    L.line(32, 27, 38, 32, c[2]); L.line(33, 27, 39, 32, c[1]);
    L.rect(39, 8, 3, 27, K.C5); L.rect(39, 8, 1, 27, K.C6); L.rect(36, 32, 9, 2, a[2]); L.rect(40, 34, 2, 4, K.N1); // sword
    L.disc(10, 36, 6, a[1]); L.disc(10, 36, 4, a[2]); L.disc(10, 36, 1, K.P6);
  },
  ghost(L, c, a) {
    L.each(6, 3, 37, 44, (i, j) => {
      const u = (i - 24) / (j < 20 ? 14 : 14 + (j - 20) * 0.12);
      const hem = 40 + Math.sin(i * 0.7) * 5;
      if (j < 18 ? u * u + ((j - 18) / 15) ** 2 > 1 : Math.abs(u) > 1 || j > hem) return undefined;
      const t = 0.88 - u * 0.25 - j / 62;
      if (j > 34 && threshold(i, j) > (hem - j) / 9 + 0.3) return undefined; // thins out below
      return shade(c, t, i, j, 2);
    });
    ball(L, 7, 25, 5, 3.4, c, 0.1); ball(L, 41, 25, 5, 3.4, c, 0.1);
    for (const s of [-1, 1]) { ball(L, 24 + s * 5, 16, 3.2, 4.6, [K.C0, K.C0, K.C0, K.C0]); L.set(24 + s * 5 - 1, 14, a[3]); L.set(24 + s * 5, 15, a[2]); }
    ball(L, 24, 26, 4, 5, [K.C0, K.C0, K.C0, K.C0]);
    L.disc(24, 29, 2, a[1]);
  },
  eye(L, c, a) {
    for (let n = 0; n < 6; n++) { // dangling nerves
      const x = 10 + n * 5.5;
      for (let j = 0; j < 12; j++) L.rect(Math.round(x + Math.sin(j / 2 + n * 2) * 2), 35 + j, 2, 1, j % 3 ? c[1] : c[2]);
    }
    ball(L, 24, 21, 20, 19, c);
    ball(L, 24, 22, 16, 14, INKS.bone, 0.15);
    for (const [x, y, u, v] of [[9, 20, 15, 18], [11, 29, 16, 27], [39, 18, 33, 20], [36, 30, 31, 27], [22, 35, 23, 32]]) L.line(x, y, u, v, K.O2);
    ball(L, 24, 23, 9, 9, a);
    L.disc(24, 23, 4, K.C0);
    L.disc(21, 20, 1.6, K.P6);
    L.each(4, 2, 41, 14, (i, j) => { // heavy lid
      const u = (i - 24) / 20;
      const v = (j - 21) / 19;
      return u * u + v * v <= 1 && j < 13 + Math.abs(u) * 4 ? shade(c, 0.9 - j / 26, i, j, 2.4) : undefined;
    });
    L.each(6, 13, 37, 5, (i, j, now) => (j === Math.round(13 + Math.abs((i - 24) / 20) * 4) && now !== NONE ? c[0] : undefined));
  },
  golem(L, c, a) {
    const slab = (x, y, w, h, lift = 0) => {
      L.round(x, y, w, h, 3, (i, j) => shade(c, 0.85 + lift - (j - y) / h * 0.6 - (i - x) / w * 0.25, i, j, 2.4));
      L.line(x + 2, y + 1, x + w - 4, y + 1, c[3]);
    };
    slab(12, 34, 10, 13); slab(27, 34, 10, 13);
    slab(1, 15, 10, 12); slab(38, 15, 10, 12, -0.1);
    slab(0, 25, 12, 14, 0.1); slab(37, 25, 11, 14);
    slab(9, 13, 31, 23, 0.05);
    slab(16, 2, 17, 13, 0.1);
    L.rect(18, 7, 13, 4, K.C0);
    L.rect(20, 8, 3, 2, a[3]); L.rect(27, 8, 3, 2, a[3]); L.rect(20, 9, 3, 1, a[2]); L.rect(27, 9, 3, 1, a[2]);
    for (const p of [[17, 18, 20, 23], [20, 23, 18, 28], [32, 16, 30, 20], [30, 20, 33, 25], [5, 30, 8, 34], [41, 18, 43, 22]]) L.line(...p, c[0]);
    L.disc(24, 25, 4, K.C0); L.disc(24, 25, 3, a[1]); L.disc(24, 25, 1.5, a[3]);
    for (const [x, y] of [[13, 14], [35, 33], [28, 3]]) L.rect(x, y, 4, 2, K.G2);
  },
  wizard(L, c, a) {
    poly(L, [[24, 22], [9, 47], [40, 47]], (x, y) => shade(c, 0.85 - (x - 9) / 45 - (y - 22) / 70, x, y, 2.2));
    L.rect(10, 45, 30, 2, a[2]);
    ball(L, 13, 33, 6, 5, c, 0.1); ball(L, 36, 32, 6, 5, c);
    L.disc(9, 35, 2, INKS.orange[3]); L.disc(40, 31, 2, INKS.orange[3]);
    ball(L, 24, 21, 8, 7, INKS.orange, 0.2);
    poly(L, [[16, 23], [33, 23], [29, 38], [24, 43], [20, 37]], (x, y) => ((x + (y >> 1)) % 4 ? K.P6 : K.P4));
    L.disc(24, 23, 2, INKS.orange[2]);
    eyes(L, 24, 19, 4, 2.2);
    poly(L, [[8, 17], [40, 17], [36, 13], [13, 13]], (x, y) => c[y > 15 ? 0 : 1]);
    poly(L, [[14, 14], [35, 14], [30, 6], [35, 0], [24, 1]], (x, y) => shade(c, 0.95 - (x - 14) / 30, x, y, 2.2));
    L.rect(15, 12, 19, 2, a[2]);
    L.disc(22, 7, 1, K.Y2); L.disc(28, 4, 0.6, K.Y2);
    L.rect(41, 10, 2, 37, K.Y0); L.rect(41, 10, 1, 37, K.Y1);
    ball(L, 42, 8, 4, 4, a, 0.2);
    L.set(40, 6, K.P6);
  },
  knight(L, c, a) {
    for (const x of [15, 26]) { L.round(x, 34, 8, 13, 2, (i, j) => shade(c, 0.8 - (j - 34) / 20 - (i - x) / 20, i, j, 2.2)); L.rect(x - 1, 45, 10, 2, c[1]); }
    poly(L, [[12, 17], [37, 17], [34, 36], [15, 36]], (x, y) => shade(c, 0.95 - (x - 12) / 40 - (y - 17) / 40, x, y, 2.4));
    L.rect(14, 33, 22, 3, a[1]); L.rect(23, 33, 4, 3, K.Y2);
    ball(L, 11, 20, 6, 5, c, 0.15); ball(L, 38, 20, 6, 5, c);
    L.round(15, 4, 19, 16, 5, (i, j) => shade(c, 0.98 - (i - 15) / 26 - (j - 4) / 40, i, j, 2.4));
    L.rect(16, 10, 17, 3, K.C0); L.rect(19, 11, 3, 1, a[3]); L.rect(27, 11, 3, 1, a[3]);
    for (let x = 20; x < 30; x += 3) L.rect(x, 15, 1, 3, K.C0);
    for (let n = 0; n < 12; n++) L.rect(22 - (n >> 1) + n * 2, 1 + Math.round((n - 4) ** 2 / 9), 3, 4, n % 2 ? a[1] : a[2]); // plume
    L.round(1, 22, 15, 19, 5, a[1]); L.round(2, 23, 13, 17, 4, (i, j) => shade(a, 0.8 - (j - 23) / 24, i, j, 2)); L.rect(7, 24, 2, 15, K.P6); L.rect(3, 29, 11, 2, K.P6);
    L.rect(41, 6, 4, 24, K.C6); L.rect(41, 6, 1, 24, K.P6); L.rect(38, 30, 10, 2, K.Y1); L.rect(42, 32, 2, 5, K.N1);
  },
  mimic(L, c, a) {
    const y0 = 27;
    L.round(5, y0, 39, 20, 2, (i, j) => shade(c, 0.8 - (j - y0) / 30 - (i - 5) / 90, i, j, 2.2));
    L.rect(6, 19, 37, 11, K.C0);
    poly(L, [[4, 19], [44, 15], [42, 5], [36, 1], [12, 3], [6, 8]], (x, y) => shade(c, 0.95 - (y - 1) / 26, x, y, 2.2));
    for (const x of [9, 36]) { L.rect(x, y0 + 1, 4, 18, a[2]); L.rect(x, y0 + 1, 1, 18, a[3]); poly(L, [[x, 19], [x + 4, 19], [x + 4, 3], [x, 4]], a[2]); }
    for (let n = 0; n < 7; n++) { poly(L, [[7 + n * 5, 19 - (n >> 1)], [11 + n * 5, 18 - (n >> 1)], [9 + n * 5, 24 - (n >> 1)]], K.P6); poly(L, [[7 + n * 5, 29], [11 + n * 5, 29], [9 + n * 5, 23]], K.P6); }
    L.disc(17, 12, 4, K.P6); L.disc(18, 13, 2, K.C0); L.disc(30, 11, 4, K.P6); L.disc(29, 12, 2, K.C0);
    poly(L, [[20, 28], [29, 28], [33, 39], [27, 43], [23, 38]], (x, y) => (x === 27 ? K.O1 : K.O2)); // tongue
    L.rect(6, y0 + 9, 38, 1, c[0]); L.rect(6, y0 + 15, 38, 1, c[0]);
  },
  dragon(L, c, a) {
    poly(L, [[19, 20], [9, 3], [0, 8], [0, 30], [5, 25], [9, 32], [14, 27], [18, 33]], (x, y) => shade(a, 0.7 - y / 50, x, y, 2));
    L.line(19, 20, 9, 4, c[3]); L.line(9, 5, 5, 25, a[0]); L.line(10, 6, 14, 27, a[0]);
    mirror(L);
    for (let n = 0; n < 20; n++) L.disc(36 + Math.round(Math.sin(n / 5) * 7), 45 - Math.round(n * 0.2), 3 - n / 9, c[n % 2 + 1]);
    ball(L, 24, 35, 14, 12, c);
    ball(L, 24, 36, 8, 11, INKS.yellow, -0.05);
    for (let y = 28; y < 46; y += 3) L.rect(18, y, 13, 1, K.Y0);
    ball(L, 13, 43, 6, 4, c, 0.1); ball(L, 35, 43, 6, 4, c, 0.05);
    for (const x of [8, 12, 16, 31, 35, 39]) L.rect(x, 46, 2, 1, K.P6);
    poly(L, [[14, 9], [9, 0], [19, 6]], K.P5); poly(L, [[35, 9], [40, 0], [30, 6]], K.P5);
    ball(L, 24, 14, 12, 9, c, 0.1);
    ball(L, 24, 20, 9, 6, c, 0.2);
    L.disc(20, 18, 1, K.C0); L.disc(28, 18, 1, K.C0);
    eyes(L, 24, 11, 6, 3, a[1]);
    L.line(13, 6, 21, 9, c[0]); L.line(35, 6, 27, 9, c[0]);
    L.rect(16, 23, 17, 2, K.C0); for (let x = 17; x < 32; x += 3) L.rect(x, 23, 2, x % 2 ? 3 : 2, K.P6);
  }
};
const crown = L => {
  L.art(16, 0, ["#...#...#...#...#", "##.###.#.#.###.##", "#################", "##o###o###o###o##", "#################"], { "#": K.Y2, o: K.O2 });
};

// The big picture for one monster. Bosses come double size, in a crown.
export function monster(family, ink, accent, boss) {
  return once(`big ${family} ${ink} ${accent} ${boss}`, () => {
    const L = new Layer(48, 48);
    BIG[family](L, INKS[ink], INKS[accent ?? rival(ink)]);
    outline(L);
    if (!boss) return L;
    const up = new Layer(76, 78);
    up.each(0, 6, 76, 72, (x, y) => L.get(Math.floor(x * 48 / 76), Math.floor((y - 6) * 48 / 72)));
    const hat = new Layer(18, 6);
    crown(Object.assign(new Layer(1, 1), { art: (x, y, rows, key) => hat.art(0, 0, rows, key) }));
    const dy = { rat: 12, ghost: 2, crab: 28, wizard: 0, golem: 3, dragon: 2 }[family] ?? 2;
    for (let j = 0; j < 12; j++) for (let i = 0; i < 36; i++) { const p = hat.get(i >> 1, j >> 1); if (p !== NONE) up.set(20 + i, dy + j, p); }
    return up;
  });
}

// ---------- monsters, walking about: the left half of 16 x 16 ----------

const SMALL = {
  slime: "......../......../......../......33/....3343/...34433/..344333/..33ww33/.333wk33/.333wk33/.3333333/.33333kk/.2333333/.2222233/..222222",
  rat: "......../..33..../.3bb3.../.3bb33../..333333/...33333/...3kw33/...33333/....3333/..3..33c/.....333/...33332/..333344/..233344/..22.334/.cc..22.",
  bat: "......../......../3......./33....3./333...33/3333.333/33333333/33233w33/32.23k33/2..22333/...2.3wk/.....233/......22",
  shroom: "......../....3333/..333433/.33ww433/.3www333/3333333w/333333ww/23333333/.2222222/...PPPPP/...PkPPP/...PkPPP/...PPPPk/...ppPPP/....pppp",
  snake: "......../.....333/...33333/..333333/..33wk33/..333333/..223333/...22ccc/....2ccc/....33cc/...333cc/..333333/.3333222/.3322333/.2233333/..222222",
  crab: "......../......../.33...../333.3.../3.333.w./33.33.k./.333..3./..33.333/...33333/..333433/.3.33333/.333kkkk/2.322333/.2.22222/2..2....",
  skeleton: "......../....4444/...44444/...4kk44/...4kk44/...4444k/....4444/....4k4k/.....444/..444.44/.4..4444/.4...344/.4..4444/.c....44/....444./...44...",
  ghost: "......../.....444/...44444/..444444/..44kk44/..44kk44/..444444/4.44444k/4444444k/.4444444/..334444/..333444/...33344/...33334/....2.33",
  eye: "......../....3333/..33wwww/.33wwwww/.3wwwwww/33wwwccc/3wwwcckk/3wwwcckk/3wwwcckk/33wwwccc/.3wwwwww/.33wwwww/..333www/...23333/..2..2../.2..2...",
  golem: "......../....3333/....3443/....3dd3/....3333/.3333333/33433333/33343333/33.23333/33.2233c/33.22222/333.3333/233.3333/....333./...3333./...2222.",
  wizard: ".......3/......33/......33/.....343/.....333/....3333/..333333/....kkkk/....kwkk/....kkkk/...3PPPP/..333PPP/.3333.PP/.s333333/..333333/..222222",
  knight: "......c./.....ccc/....4444/...33333/...3kkdk/...33333/...33k3k/....3333/..443333/.4443333/.33.3333/.33.2333/.22.3333/....333./....222./...333..",
  mimic: "......../......../..333333/.3333333/.3333333/.ccccccc/.wkwkwkw/.kkkkkkk/.kkkwwkk/.kkkkkkk/.wkwkwkw/.cccccdd/.33333dd/.2222222/.3333333",
  dragon: "......../.4....4./.44..44./..433333/..333333/cc.3wk33/ccc.3333/cccc.333/ccccc3dk/cccc.333/.ccc4444/..cc4444/..333444/...33444/..333333/..33.33."
};
const keyFor = (c, a) => ({ 1: c[0], 2: c[1], 3: c[2], 4: c[3], a: a[0], b: a[1], c: a[2], d: a[3], w: K.P6, k: K.C0, P: K.P5, p: K.P3, s: K.O4 });

export function critter(family, ink, accent) {
  return once(`small ${family} ${ink} ${accent}`, () => {
    const L = new Layer(16, 16);
    L.art(0, 0, SMALL[family].split("/"), keyFor(INKS[ink], INKS[accent ?? rival(ink)]));
    mirror(L);
    return outline(L);
  });
}

// ---------- people ----------

const LEGS = {
  front: [["....tttttttt....", "....bbb..ttt....", "....bbb........."], ["....tttttttt....", "....ttt..bbb....", ".........bbb...."]],
  side: [[".....tttttt.....", "......tttt......", "......bbbb......"], [".....tttttt.....", "....ttt..ttt....", "....bb....bb...."]]
};
const BODY = {
  down: ["................", ".....hhhhhh.....", "....hhhhhhhh....", "....hhhhhhHh....", "....hssssssH....", "....sskssksS....", "....sskssksS....", "....ssssssSS....", ".....sssSSS.....", "....33333322....", "...3333333222...", "...s33333322s...", "...s33333322s..."],
  up: ["................", ".....hhhhhh.....", "....hhhhhhhh....", "....hhhhhhHh....", "....hhhhhhHH....", "....hhhhhhHH....", "....hhhhhhHH....", "....shhhhHHS....", ".....HHHHHH.....", "....33333322....", "...3333333222...", "...s33333322s...", "...s33333322s..."],
  left: ["................", ".....hhhhhh.....", "....hhhhhhhh....", "....hhhhhhhH....", "....sshhhhhH....", "....skssshHH....", "....skssshHH....", "....sssssSHH....", ".....ssssSS.....", ".....3333322....", ".....3333322....", ".....33ss322....", ".....33ss322...."]
};
// what's on top. Rows start at the top of the sprite; `down` stands in where a side isn't given
const HEADS = {
  short: {},
  long: { down: ["", "", "", "...hhhhhhhhHH...", "...hh......HH...", "...hh......HH...", "...hh......HH...", "...hh......HH...", "....h......H...."], up: ["", "", "", "...hhhhhhhhHH...", "...hhhhhhhhHH...", "...hhhhhhhhHH...", "...hhhhhhhhHH...", "...hhhhhhhhHH...", "....hhhhhhHH...."], left: ["", "", "", "........hhhHH...", "........hhhHH...", ".........hhHH...", ".........hhHH...", ".........hhHH...", "..........HH...."] },
  bun: { down: ["......hhhH......"], up: ["......hhhH......"], left: [".........hhH....", "..........hHH..."] },
  beard: { down: ["", "", "", "", "", "", "....h......H....", "....hhhhhhhH....", ".....hhhhhH.....", "......hhhH......"], up: [], left: ["", "", "", "", "", "", ".....h..........", "....hhhhhH......", "....hhhhH.......", ".....hhH........"] },
  hat: { down: [".....cccccb.....", ".....cccccb.....", ".....aaaaaa.....", "..ccccccccccbb.."], up: [".....cccccb.....", ".....cccccb.....", ".....aaaaaa.....", "..ccccccccccbb.."], left: [".....cccccb.....", ".....cccccb.....", ".....aaaaaa.....", "..ccccccccccbb.."] },
  hood: { down: ["......cccb......", "....ccccccbb....", "...cccccccccb...", "...ccc....ccb...", "...cc......cb...", "...cc......cb...", "...cc......cb...", "....cc....cb...."], up: ["......cccb......", "....ccccccbb....", "...cccccccccb...", "...cccccccccb...", "...ccccccccbb...", "...ccccccccbb...", "...ccccccccbb...", "....ccccccbb...."], left: ["......cccb......", "....ccccccbb....", "...cccccccccb...", "....cccccccbb...", "......cccccbb...", ".......ccccbb...", ".......ccccbb...", "......ccccbb...."] },
  helm: { down: [".......cc.......", ".....dddddd.....", "....ddddddcc....", "...cdddccddcc...", "...bcc.cb.ccb...", "...b...cb...b..."], up: [".......cc.......", ".....dddddd.....", "....ddddddcc....", "...cddddddccc...", "...bccccccccb...", "....bbbbbbbb...."], left: [".......cc.......", ".....dddddd.....", "....ddddddcc....", "....dddddccc....", "....cc.ccccb....", "........bbbb...."] }
};
export const HAIR = [[K.N1, K.N0], [K.Y1, K.Y0], [K.C2, K.C1], [K.O2, K.O1], [K.P5, K.P3], [K.Y0, K.N1], [K.U1, K.U0]];
export const SKIN = [[K.O4, K.O3], [K.P5, K.P3], [K.Y1, K.Y0], [K.Y0, K.N1], [K.N1, K.N0]];

// look: { head, hair, skin, ink, hatInk }
export function person(look, dir = "down", frame = 0) {
  const side = dir === "left" || dir === "right";
  return once(`person ${JSON.stringify(look)} ${dir} ${frame}`, () => {
    if (dir === "right") return flipped(person(look, "left", frame));
    const L = new Layer(16, 16);
    const c = INKS[look.ink];
    const hat = INKS[look.hatInk ?? rival(look.ink)];
    const [h, H] = HAIR[look.hair];
    const [s, S] = SKIN[look.skin];
    const key = { h, H, s, S, 2: c[1], 3: c[2], k: K.C0, t: K.C3, b: K.N0, a: hat[0], c: hat[2], d: hat[3] };
    key.b = hat[1];
    L.art(0, 0, BODY[dir], key);
    L.art(0, 13, LEGS[side ? "side" : "front"][frame], { t: K.C3, b: K.N1 });
    const top = HEADS[look.head] ?? {};
    L.art(0, 0, top[dir] ?? top.down ?? [], key);
    return outline(L);
  });
}

// ---------- the land: 16 x 16 ----------

const tile = (key, paint) => once(`tile ${key}`, () => { const L = new Layer(16, 16); paint(L, dice(hash(...[...key].map(ch => ch.charCodeAt(0))))); return L; });
const blades = (L, r, n, c) => { for (let i = 0; i < n; i++) { const x = r.int(0, 14); const y = r.int(1, 14); L.set(x, y, c); L.set(x + 1, y - 1, c); } };
const lawn = (L, r) => { L.rect(0, 0, 16, 16, K.G2); blades(L, r, 3, K.G3); blades(L, r, 3, K.G1); };

export const LAND = {
  grass: v => tile(`grass${v}`, (L, r) => {
    lawn(L, r);
    if (v === 3) for (const [x, y] of [[4, 5], [10, 10]]) { L.set(x, y, K.Y2); L.set(x - 1, y, K.P6); L.set(x + 1, y, K.P6); L.set(x, y - 1, K.P6); L.set(x, y + 1, K.P6); }
  }),
  forest: v => tile(`forest${v}`, (L, r) => {
    lawn(L, r);
    L.each(2, 12, 13, 4, (i, j) => (threshold(i, j) < 0.6 ? K.G1 : undefined));
    L.rect(7, 11, 3, 4, K.N1); L.rect(7, 11, 1, 4, K.Y0);
    ball(L, 8, 6.5, 6.6, 6.6, [K.G0, K.G1, K.G2, K.G3], v ? 0.02 : -0.08);
    L.each(1, 0, 15, 14, (i, j, now) => ((i - 8) ** 2 + (j - 6.5) ** 2 > 36 && (i - 8) ** 2 + (j - 6.5) ** 2 < 50 && now !== K.N1 && now !== K.Y0 ? K.G0 : undefined));
    L.set(5, 4, K.G4); L.set(6, 3, K.G3);
  }),
  stump: () => tile("stump", (L, r) => { lawn(L, r); L.disc(8, 10, 3, K.N1); L.disc(8, 9, 2, K.Y1); L.set(8, 9, K.Y0); }),
  hills: v => tile(`hills${v}`, (L, r) => {
    lawn(L, r);
    for (const [x, y, w] of [[5, 9, 5], [11, 12, 4.6]]) { ball(L, x, y + 2, w, 7, [K.N1, K.Y0, K.Y0, K.G3], 0.06); }
    L.each(0, 14, 16, 2, () => K.G2);
  }),
  rock: v => tile(`rock${v}`, L => {
    L.rect(0, 0, 16, 16, K.G1);
    const peak = (x, y, w, h) => poly(L, [[x, y], [x - w, y + h], [x + w, y + h]], (i, j) => {
      const ridge = x + [0, 1, 0, -1][j & 3] + (j - y) * 0.15;
      const snow = j < y + 4 + (i & 1);
      return i < ridge ? (snow ? K.P6 : threshold(i, j) < 0.4 ? K.C6 : K.C5) : snow ? K.C6 : threshold(i, j) < 0.5 ? K.C4 : K.C3;
    });
    if (v) { peak(11, 4, 7, 12); peak(5, 1, 7, 14); } else { peak(4, 5, 6, 10); peak(9, 0, 8, 15); }
  }),
  sea: f => tile(`sea${f}`, L => {
    L.rect(0, 0, 16, 16, K.B0);
    for (const [x, y] of [[1, 3], [9, 7], [3, 12]]) { const o = (x + f * 4) % 16; for (const [i, j] of [[0, 1], [1, 0], [2, 0], [3, 1], [4, 1]]) L.set((o + i) % 16, y + j, K.B1); }
  }),
  sand: v => tile(`sand${v}`, (L, r) => { L.rect(0, 0, 16, 16, K.P4); for (let n = 0; n < 9; n++) L.set(r.int(0, 15), r.int(0, 15), n % 2 ? K.P3 : K.P5); }),
  swamp: v => tile(`swamp${v}`, (L, r) => {
    L.rect(0, 0, 16, 16, K.L2); for (let n = 0; n < 3; n++) { const x = r.int(2, 11); const y = r.int(2, 12); L.rect(x, y, 5, 2, K.L1); L.set(x + 1, y, K.T2); }
    blades(L, r, 3, K.G2);
  }),
  bridge: () => tile("bridge", L => { L.rect(0, 0, 16, 16, K.B0); L.rect(0, 1, 16, 14, K.N1); for (let x = 0; x < 16; x += 4) L.rect(x, 2, 3, 12, K.Y0); L.rect(0, 1, 16, 1, K.Y1); L.rect(0, 14, 16, 1, K.N0); }),
  path: v => tile(`path${v}`, (L, r) => { lawn(L, r); L.round(1, 1, 14, 14, 5, (i, j) => (threshold(i, j) < 0.25 ? K.P3 : K.P2)); for (let n = 0; n < 5; n++) L.set(r.int(3, 12), r.int(3, 12), K.P1); })
};
export function entrance(theme, ink, done) {
  return once(`door ${theme} ${ink} ${done}`, () => {
    const L = new Layer(16, 16);
    const c = INKS[ink];
    ball(L, 8, 10, 8, 9, [K.C2, c[1], c[2], c[3]], 0);
    L.rect(0, 15, 16, 1, K.G1);
    L.round(4, 5, 8, 11, 4, K.C0);
    L.each(5, 11, 6, 5, (i, j) => ((j & 1) ? K.C3 : K.C1));
    if (theme === "lair") { L.art(1, 0, ["#...", "##..", ".##."], { "#": K.P5 }); L.art(11, 0, ["...#", "..##", ".##."], { "#": K.P5 }); L.set(6, 7, K.O3); L.set(9, 7, K.O3); }
    if (done) { L.rect(12, 1, 1, 8, K.P5); L.rect(13, 1, 3, 3, K.Y2); }
    return outline(L);
  });
}

// ---------- underground ----------

export const DUNGEON = {
  floor: (ink, v) => tile(`floor${ink}${v}`, (L, r) => {
    const c = INKS[ink];
    L.rect(0, 0, 16, 16, c[1]);
    L.rect(0, 15, 16, 1, c[0]); L.rect(15, 0, 1, 16, c[0]);
    if (v === 1) { L.line(3, 4, 7, 8, c[0]); L.line(7, 8, 6, 12, c[0]); }
    if (v === 2) { L.disc(11, 10, 1, c[2]); L.set(4, 5, c[2]); }
    for (let n = 0; n < 5; n++) L.set(r.int(1, 13), r.int(1, 13), n % 2 ? c[0] : c[2]);
  }),
  wall: (ink, v) => tile(`wall${ink}${v}`, L => { // front face, seen from below
    const c = INKS[ink];
    L.rect(0, 0, 16, 16, c[0]);
    for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) {
      const x = i * 8 + (j % 2) * 4;
      L.each(x, j * 4, 7, 3, (a, b) => shade([c[1], c[2], c[3]], 0.65 - j * 0.13 - (b - j * 4) * 0.12, a, b, 2));
    }
    if (v === 1) { L.rect(5, 5, 2, 6, K.N1); ball(L, 6, 3, 2, 3, INKS.yellow, 0.3); L.set(6, 1, K.O3); }
  }),
  roof: ink => tile(`roof${ink}`, L => { // the solid stuff between rooms
    const c = INKS[ink];
    L.each(0, 0, 16, 16, (i, j) => (threshold(i, j) < 0.3 ? c[0] : K.C1));
  }),
  down: ink => tile(`down${ink}`, L => { const c = INKS[ink]; L.rect(0, 0, 16, 16, c[1]); L.rect(1, 1, 14, 14, K.C0); for (let n = 0; n < 4; n++) L.rect(2 + n * 3, 2 + n, 3, 12 - n * 2, [K.P5, K.P3, K.P1, K.C2][n]); }),
  up: ink => tile(`up${ink}`, L => { const c = INKS[ink]; L.rect(0, 0, 16, 16, c[1]); for (let n = 0; n < 5; n++) { L.rect(2, 12 - n * 3, 12, 3, [K.P3, K.P4, K.P5, K.P6, K.P6][n]); L.rect(2, 14 - n * 3, 12, 1, K.P1); } L.frame(1, 0, 14, 16, K.C0); }),
  chest: (ink, open) => tile(`chest${ink}${open}`, L => {
    const c = INKS[ink];
    const y = open ? 6 : 4;
    L.round(1, y, 14, 15 - y, 2, K.C0);
    L.rect(2, 9, 12, 5, c[1]); L.rect(2, 9, 12, 1, c[2]);
    if (open) { L.rect(2, 7, 12, 2, K.C1); L.round(1, 2, 14, 5, 2, K.C0); L.rect(2, 3, 12, 3, c[1]); } else { L.rect(2, 5, 12, 4, c[2]); L.rect(3, 5, 10, 1, c[3]); L.rect(7, 8, 3, 3, K.Y2); L.set(8, 9, K.C0); }
    for (const x of [3, 12]) L.rect(x, open ? 9 : 5, 1, open ? 5 : 9, K.Y1);
  }),
  vein: ink => tile(`vein${ink}`, L => { ball(L, 8, 9, 7, 6.5, INKS.grey, -0.1); for (const [x, y] of [[5, 7], [10, 6], [8, 11], [12, 11], [3, 11]]) { L.rect(x, y, 2, 2, INKS[ink][2]); L.set(x, y, INKS[ink][3]); } outline(L); }),
  fountain: f => tile(`fountain${f}`, L => { ball(L, 8, 11, 8, 5, INKS.grey, 0.1); ball(L, 8, 10, 6, 3.2, INKS.ice, f ? 0.15 : 0); L.rect(7, 3 + f, 2, 7 - f, K.W3); L.set(6, 5 + f, K.W4); L.set(9, 4 + f, K.W4); L.set(5, 8 - f, K.W4); L.set(11, 8 - f, K.W4); outline(L); })
};

// ---------- buildings: 32 x 32, or 16 x 16 for the little ones ----------

function house(L, roof, { door = 13, walls = INKS.bone, top = 3 } = {}) {
  L.rect(3, 15, 26, 16, K.C0);
  L.each(4, 15, 24, 15, (i, j) => (j % 5 === 0 ? walls[1] : shade([walls[1], walls[2]], 0.9 - (i - 4) / 40, i, j, 2)));
  poly(L, [[16, top - 1], [0, 17], [31, 17]], K.C0);
  poly(L, [[16, top], [2, 16], [30, 16]], (x, y) => (y % 4 === 3 ? roof[0] : x < 16 - (y % 3) ? shade([roof[2], roof[3]], 0.35, x, y, 1.4) : roof[1]));
  L.round(door, 20, 7, 11, 3, K.C0); L.rect(door + 1, 22, 5, 9, K.N1); L.rect(door + 1, 22, 1, 9, K.Y0); L.set(door + 4, 26, K.Y2);
  for (const x of [6, 23]) if (Math.abs(x - door) > 5) { L.rect(x, 20, 5, 5, K.C0); L.rect(x + 1, 21, 3, 3, K.Y2); L.rect(x + 2, 21, 1, 3, K.Y0); }
}
const sign = (L, x, y, rows, key) => { L.rect(x, y, 10, 9, K.N0); L.rect(x + 1, y + 1, 8, 7, K.P5); L.art(x + 1, y + 1, rows, key); };
const DRAW = {
  hut: (L, c) => house(L, c),
  patch: (L, c, level) => {
    L.round(0, 2, 32, 29, 2, K.N0);
    for (let r = 0; r < 4; r++) {
      L.rect(2, 5 + r * 7, 28, 4, K.N1); L.rect(2, 5 + r * 7, 28, 1, K.Y0);
      for (let n = 0; n < 5; n++) { const x = 3 + n * 6; const y = 2 + r * 7; L.art(x, y, [".#.#", "#.#.", ".##."], { "#": n + r & 1 ? K.G3 : K.G2 }); L.rect(x + 1, y + 3, 2, 2, level > 1 && (n + r) % 3 === 0 ? K.O2 : K.O3); }
    }
  },
  yard: (L, c) => {
    house(L, c, { door: 7, walls: INKS.brown });
    for (const [x, y] of [[19, 26], [25, 26], [22, 21]]) { L.disc(x + 2, y + 1, 3, K.C0); L.disc(x + 2, y + 1, 2, K.Y1); L.set(x + 2, y + 1, K.Y0); }
  },
  quarry: L => {
    ball(L, 16, 18, 16, 13, INKS.grey, 0);
    ball(L, 17, 20, 11, 8, [K.C0, K.C1, K.C2, K.C3], -0.1);
    for (const [x, y, r] of [[6, 26, 4], [25, 27, 4], [12, 28, 3], [15, 21, 2]]) ball(L, x, y, r, r, INKS.grey, 0.15);
    L.line(20, 8, 27, 18, K.Y0); L.line(21, 8, 28, 18, K.N1); L.line(16, 11, 25, 7, K.C6); L.line(17, 12, 26, 8, K.C5);
  },
  smithy: (L, c) => {
    L.rect(23, 0, 6, 14, K.C0); L.rect(24, 1, 4, 12, K.C4); L.rect(24, 1, 4, 2, K.C6);
    house(L, c, { door: 6, walls: INKS.grey });
    L.rect(17, 20, 10, 10, K.C0); ball(L, 22, 26, 4, 4, INKS.orange, 0.2);
    L.art(17, 27, ["#######", "..###..", ".#####."], { "#": K.C6 });
  },
  shop: (L, c) => {
    house(L, c);
    L.rect(2, 15, 28, 6, K.C0); for (let x = 3; x < 29; x++) L.rect(x, 15, 1, 4 + (Math.floor((x - 3) / 4) % 2), Math.floor((x - 3) / 4) % 2 ? K.P6 : c[1]);
    L.rect(21, 25, 9, 6, K.N0); for (const [x, a] of [[22, K.O2], [25, K.G3], [28, K.Y2]]) L.rect(x, 24, 2, 2, a);
  },
  pub: (L, c) => { house(L, c); sign(L, 1, 14, ["........", ".wwww...", ".yyyyyy.", ".yyyy.y.", ".yyyyyy.", ".yyyy..."], { w: K.P3, y: K.Y1 }); },
  shrine: (L, c) => {
    L.rect(5, 12, 22, 19, K.C0); L.rect(6, 12, 20, 18, K.P5);
    for (const x of [8, 13, 18, 23]) { L.rect(x, 14, 2, 15, K.P6); L.rect(x + 1, 14, 1, 15, K.P3); }
    poly(L, [[16, 1], [2, 13], [30, 13]], K.C0); poly(L, [[16, 2], [4, 12], [28, 12]], (x, y) => shade([c[1], c[2], c[3]], 0.9 - (x - 4) / 34, x, y, 2));
    L.disc(16, 8, 2, K.Y2); L.rect(3, 29, 26, 2, K.P3); L.round(13, 19, 7, 11, 3, K.C0); L.disc(16, 26, 2, K.Y1);
  },
  tower: (L, c) => {
    L.rect(8, 8, 16, 23, K.C0);
    L.each(9, 9, 14, 21, (i, j) => (j % 4 === 0 || (i + (j >> 2) * 3) % 6 === 0 ? K.C3 : shade([K.C4, K.C5, K.C6], 0.9 - (i - 9) / 16, i, j, 2)));
    L.rect(5, 5, 22, 6, K.C0); for (let x = 6; x < 26; x += 5) L.rect(x, 4, 3, 6, K.C5); L.rect(6, 7, 20, 3, K.C5); L.rect(6, 7, 20, 1, K.C6);
    L.rect(16, 0, 1, 5, K.P5); L.rect(17, 0, 7, 4, c[2]); L.rect(17, 3, 7, 1, c[1]);
    L.rect(14, 14, 3, 5, K.C0); L.round(13, 23, 6, 8, 3, K.C0);
  }
};
export function building(type, ink, level = 1) {
  return once(`house ${type} ${ink} ${level}`, () => {
    if (type === "flowers") return tile("flowers", (L, r) => { lawn(L, r); for (const [x, y, c] of [[3, 4, K.O2], [8, 3, K.Y2], [12, 5, K.U2], [5, 9, K.P6], [10, 9, K.O3], [3, 13, K.Y2], [8, 13, K.U2], [13, 12, K.O2]]) { L.rect(x, y + 1, 1, 2, K.G1); L.art(x - 1, y - 1, [".#.", "#o#", ".#."], { "#": c, o: K.Y1 }); } });
    const L = new Layer(32, 32);
    DRAW[type](L, INKS[ink ?? "orange"], level);
    for (let n = 1; n < level; n++) L.art(30 - n * 4, 28, [".#.", "###", ".#."], { "#": K.Y2 }); // one star per upgrade
    return L;
  });
}
export const campfire = f => tile(`camp${f}`, L => {
  for (const [x, y] of [[1, 12], [4, 14], [10, 14], [13, 12], [2, 9], [12, 9]]) { L.rect(x, y, 3, 2, K.C5); L.rect(x, y, 3, 1, K.C6); }
  L.line(4, 13, 11, 10, K.N1); L.line(4, 10, 11, 13, K.Y0);
  ball(L, 7.5, 7.5, 4, 5.4, INKS.orange, 0.1); ball(L, 7 + f, 9, 2.4, 3.4, INKS.yellow, 0.3);
  L.rect(6 + f * 2, 0 + f, 2, 3, K.O2); L.set(5 - f, 3, K.O3);
});
export const siteWork = small => once(`site ${small}`, () => {
  const n = small ? 16 : 32;
  const L = new Layer(n, n);
  L.round(0, 0, n, n, 2, (i, j) => (threshold(i, j) < 0.7 ? K.P2 : K.P1));
  for (const x of [2, n - 4]) { L.rect(x, 2, 2, n - 4, K.Y0); L.rect(x, 2, 1, n - 4, K.Y1); }
  L.rect(1, 5, n - 2, 2, K.Y1); L.rect(1, n - 7, n - 2, 2, K.Y1);
  if (!small) { L.line(4, 26, 27, 7, K.Y0); L.line(5, 26, 28, 7, K.N1); }
  return L;
});

// ---------- things ----------

const ICONS = {
  dagger: ["........4.", ".......43.", "......43..", ".....43...", "....43....", "yy.43.....", ".yy3......", "..yy......", ".n.yy.....", "n........."],
  sword: [".......444", "......4433", ".....4433.", "....4433..", "...4433...", "y.4433....", "yy433.....", ".yy3......", ".nyyy.....", "n..yy....."],
  axe: ["...33.....", "..3443n...", ".34443n33.", ".34443n443", ".34443n443", "..3443n33.", "...33.n...", "......n...", "......n...", "......n..."],
  mace: ["....2332..", "...344432.", "..34444332", "..34443332", "..23333322", "...333322.", "...n2222..", "..n.......", ".n........", "n........."],
  staff: ["......33..", ".....3443.", ".....3443.", "......33..", ".....n....", "....nn....", "...nn.....", "..nn......", ".nn.......", "nn........"],
  mail: [".33....33.", "3344334433", "3344444433", "3334444333", "..344443..", "..344443..", "..233332..", "..344443..", "..334433..", "...3333..."],
  robe: ["...3333...", "..344443..", ".33344333.", "3333443333", "3.33yy33.3", "..33yy33..", "..334433..", ".33344333.", ".33344333.", "2222222222"],
  shield: ["3333333333", "3444yy4433", "3444yy4433", "34yyyyyy33", "34yyyyyy33", "3444yy4433", ".344yy433.", ".344yy433.", "..344433..", "....33...."],
  hat: ["....33....", "..334433..", ".33444433.", ".34444433.", ".34444433.", ".yyyyyyyy.", ".22222222.", "3333333333", "3222222223", ".........."],
  charm: ["..yyyyyy..", ".y......y.", "y........y", "y........y", ".y......y.", "..yy..yy..", "...3333...", "..344433..", "..344333..", "...3333..."],
  soup: ["...w..w...", "..w..w....", "...w..w...", "..........", "2222222222", "2344433332", "2223332222", ".pppppppp.", "..pppppp..", "...pppp..."],
  scone: ["..........", "...4444...", "..444344..", ".44434443.", ".33333333.", "wwwwwwwwww", ".oooooooo.", ".44444443.", ".33333333.", ".........."],
  salts: ["....nn....", "....nn....", "...wwww...", "....ww....", "...wwww...", "..w4444w..", ".w443344w.", ".w433334w.", ".w333333w.", "..wwwwww.."],
  herb: ["......33..", "..33.344..", ".3443344..", ".34433443.", "..334.3443", "....3..333", "....2.....", "...22.....", "...2......", "..2......."],
  torch: ["....o.....", "...oyo....", "..oyyo....", "..oywyo...", "..oywyo...", "...oyo....", "....nn....", "....nn....", "....nn....", "....nn...."],
  bit: ["..........", "...3333...", "..344433..", ".34443333.", ".34433333.", ".33333332.", ".33333322.", "..333222..", "...2222...", ".........."],
  ore: ["..........", "....44....", "...4433...", "..443332..", ".34333322.", "33443.3222", "3443324322", ".33222332.", "...22.22..", ".........."],
  gold: ["...yyyy...", "..yYYYyy..", ".yYYyyYyy.", ".yYyyyyYy.", ".yYyyyyyy.", ".yYyyyyyy.", ".yyYyyyyo.", ".yyyyyyoo.", "..yyyooo..", "...oooo..."],
  wood: ["..........", ".......nn.", ".....nnnn.", "...nnnnYn.", ".nnnnnYyYn", "nYYnnnnYn.", "YyyYnnnn..", "YyyYnnn...", ".YYnn.....", ".........."],
  stone: ["..........", "...CCCC...", "..CwwCCc..", ".CwCCCCcc.", ".CCCCCccc.", "CCCCCCcccc", "CCCCcccccc", "cccccccccc", ".cccccccc.", ".........."],
  food: ["....gg.g..", "...g.gg...", "....ggg...", "...oOOo...", "..oOOooo..", "..oOoooo..", "..ooooor..", "...ooor...", "....or....", ".....r...."],
  heart: ["..........", ".rr...rr..", "rOOr.rrrr.", "rOrrrrrrr.", "rrrrrrrrr.", ".rrrrrrr..", "..rrrrr...", "...rrr....", "....r.....", ".........."],
  bed: ["..........", "n.........", "n.........", "nww.......", "nwwbbbbbbb", "nbbbbbbbbn", "nnnnnnnnnn", "n........n", "n........n", ".........."],
  note: ["....rrrrr.", "....rrrrr.", "....r...r.", "....r...r.", "....r...r.", "....r...r.", "..rrr.rrr.", ".rrrrrrrr.", ".rrr..rr..", ".........."],
  alarm: ["....rr....", "....rr....", "....rr....", "....rr....", "....rr....", "....rr....", "..........", "....rr....", "....rr....", ".........."],
  hammer: ["..ccccc...", ".cCCCCCc..", ".cCCCCCc..", "..ccncc...", "....n.....", "....n.....", "....n.....", "....n.....", "....n.....", ".........."],
  what: ["...bbbb...", "..bb..bb..", "......bb..", ".....bb...", "....bb....", "....bb....", "..........", "....bb....", "....bb....", ".........."],
  talk: ["..........", "..........", "..........", ".kk.kk.kk.", ".kk.kk.kk.", "..........", "..........", "..........", "..........", ".........."],
  zzz: ["..........", "bbbbb.....", "...b......", "..b.......", ".b........", "bbbbb.....", "......bbbb", "........b.", ".......b..", "......bbbb"]
};
const FIXED = { y: K.Y1, Y: K.Y2, n: K.N1, w: K.P6, p: K.P3, o: K.O2, O: K.O4, r: K.O1, g: K.G2, b: K.B1, c: K.C4, C: K.C6, k: K.C3 };
export function icon(name, ink = "grey") {
  return once(`icon ${name} ${ink}`, () => {
    const L = new Layer(10, 10);
    const c = INKS[ink];
    L.art(0, 0, ICONS[name], { ...FIXED, 1: c[0], 2: c[1], 3: c[2], 4: c[3] });
    return L;
  });
}
// a thought, floating over someone's head
export const bubble = name => once(`bubble ${name}`, () => {
  const L = new Layer(16, 17);
  L.round(0, 0, 16, 14, 4, K.C0); L.round(1, 1, 14, 12, 3, K.P6);
  L.rect(6, 13, 3, 1, K.P6); L.set(7, 14, K.P6); L.set(5, 14, K.C0); L.set(6, 14, K.C0); L.set(8, 14, K.C0); L.set(7, 15, K.C0);
  L.blit(icon(name), 3, 2);
  return L;
});
