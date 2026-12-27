// A tiny indexed-colour paint box. Everything is drawn into layers of palette
// indices, so nothing can ever land between pixels or between colours.
import { FONT } from "./instruments.js";

// Each ramp runs dark to light. Shadows lean violet and highlights lean yellow,
// which is what stops the greys and beiges looking dead.
export const RAMPS = {
  P: ["#2a2230", "#5b4e4f", "#857662", "#a99b7c", "#c8bc9a", "#e2d9b8", "#f7f1d8"], // putty plastic
  C: ["#0e0c14", "#1b1924", "#2a2833", "#3d3b47", "#575562", "#7d7b86", "#a9a8ad"], // charcoal
  O: ["#4d1626", "#8e2a22", "#cf4a1c", "#f07c35", "#ffb777"],                        // orange
  Y: ["#8c5420", "#d99a2b", "#f7d567"],                                              // mustard
  G: ["#07131a", "#0c3328", "#1b7a45", "#4fdb72", "#c9ffc4"],                        // green phosphor
  B: ["#2d3a5c", "#56739a", "#9db7c9"],                                              // label blue
  N: ["#3a1d1e", "#6b3a2a"],                                                         // tape brown
  T: ["#143540", "#2a6a6b", "#57a690", "#a9dcb8"],                                   // teal
  U: ["#4a2a5c", "#8a4f9e", "#cf8fd0"],                                              // violet
  L: ["#16202b", "#24414a", "#41695f"],                                              // pine and ink
  V: ["#0a1a1f", "#0f272b", "#3fc9b0", "#c4fff0"],                                   // vacuum fluorescent
  A: ["#140c0a", "#3a1c0c", "#8f4a12", "#f5a52c", "#ffe9a8"],                        // amber phosphor
  W: ["#0b0d18", "#1f2638", "#566684", "#b4c8e2", "#f4fbff"]                         // white phosphor
};

export const NONE = 255;
export const K = {};                       // K.P0, K.P1 ... -> palette index
export const ramp = {};                    // ramp.P -> [indices]
export const palette = [];                 // index -> 0xAABBGGRR
export const lighter = new Uint8Array(256).fill(NONE);
export const darker = new Uint8Array(256).fill(NONE);

for (const [name, colours] of Object.entries(RAMPS)) {
  ramp[name] = colours.map((hex, i) => {
    const id = palette.length;
    const n = parseInt(hex.slice(1), 16);
    palette.push((255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0);
    K[name + i] = id;
    return id;
  });
  ramp[name].forEach((id, i, all) => {
    lighter[id] = all[Math.min(all.length - 1, i + 1)];
    darker[id] = all[Math.max(0, i - 1)];
  });
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const threshold = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

// Pick a ramp colour for t in 0..1. `crisp` above 1 keeps areas flat and dithers
// only near the boundary between two colours, the way you would by hand.
export function shade(colours, t, x, y, crisp = 1) {
  const v = Math.max(0, Math.min(0.9999, t)) * (colours.length - 1);
  const i = Math.floor(v);
  const f = (v - i - 0.5) * crisp + 0.5;
  return colours[i + (f > threshold(x, y) ? 1 : 0)];
}

// Small caps for printed labels, 5 rows of 4 bits; wide letters spelled out.
const SMALL = {
  A: "69F99", B: "E9E9E", C: "78887", D: "E999E", E: "F8E8F", F: "F8E88", G: "78B97", H: "99F99", I: "E444E", J: "31196",
  K: "9ACA9", L: "8888F", N: "9DB99", O: "69996", P: "E9E88", Q: "699A5", R: "E9EA9", S: "7861E", T: "E4444", U: "99996",
  V: "99966", X: "99699", Y: "AA444", Z: "F248F", 0: "69996", 1: "4C44E", 2: "E168F", 3: "E161E", 4: "99F11", 5: "F8E1E",
  6: "68E96", 7: "F1244", 8: "69696", 9: "69716", "-": "00E00", ".": "00004", ">": "84248", "/": "11244", "!": "44404", "?": "E1604", "'": "44000", ",": "00048", ":": "04040", "&": "4A4AD", "+": "04E40", "%": "91249"
};
const WIDE = { M: ["10001", "11011", "10101", "10001", "10001"], W: ["10001", "10001", "10101", "11011", "10001"] };
const THIN = new Set("ITY1-!',:+");

const smallRows = ch => WIDE[ch] ?? [...(SMALL[ch] ?? "00000")].map(n => parseInt(n, 16).toString(2).padStart(4, "0"));
const smallStep = ch => (WIDE[ch] ? 6 : ch === " " ? 3 : THIN.has(ch) ? 4 : 5);
export const labelWidth = string => [...string].reduce((n, ch) => n + smallStep(ch), -1);

// Nearest palette colours for a photo-like image, with ordered dithering.
export function quantise(image, names, spread = 46) {
  const L = new Layer(image.width, image.height);
  const pick = names.flatMap(n => ramp[n]).map(id => [id, palette[id] & 255, palette[id] >> 8 & 255, palette[id] >> 16 & 255]);
  for (let n = 0; n < L.px.length; n++) {
    const x = n % L.w;
    const nudge = (threshold(x, (n / L.w) | 0) - 0.5) * spread;
    const r = image.data[n * 4] + nudge;
    const g = image.data[n * 4 + 1] + nudge;
    const b = image.data[n * 4 + 2] + nudge;
    let best = Infinity;
    for (const [id, pr, pg, pb] of pick) {
      const d = 3 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 2 * (b - pb) ** 2;
      if (d < best) { best = d; L.px[n] = id; }
    }
  }
  return L;
}

export class Layer {
  constructor(w, h, fill = NONE) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h).fill(fill);
  }
  set(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }
  get(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : NONE;
  }
  // Call fn(x, y, current colour) for a box; whatever it returns is painted.
  each(x, y, w, h, fn) {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const c = fn(i, j, this.get(i, j));
        if (c !== undefined) this.set(i, j, c);
      }
    }
  }
  rect(x, y, w, h, c) { this.each(x, y, w, h, () => c); }
  frame(x, y, w, h, c) {
    this.rect(x, y, w, 1, c);
    this.rect(x, y + h - 1, w, 1, c);
    this.rect(x, y, 1, h, c);
    this.rect(x + w - 1, y, 1, h, c);
  }
  // Rounded box with stepped corners. `fn` paints like each().
  round(x, y, w, h, r, fn) {
    const paint = typeof fn === "function" ? fn : () => fn;
    this.each(x, y, w, h, (i, j, now) => {
      const dx = Math.max(x + r - i - 0.5, i + 0.5 - (x + w - r), 0);
      const dy = Math.max(y + r - j - 0.5, j + 0.5 - (y + h - r), 0);
      return dx * dx + dy * dy <= r * r ? paint(i, j, now) : undefined;
    });
  }
  disc(cx, cy, r, c) {
    const paint = typeof c === "function" ? c : () => c;
    const R = Math.ceil(r);
    this.each(cx - R, cy - R, R * 2 + 1, R * 2 + 1, (i, j, now) =>
      (i - cx) ** 2 + (j - cy) ** 2 <= r * r + 0.4 ? paint(i, j, now) : undefined);
  }
  line(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    let e = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += Math.sign(x1 - x0); }
      if (e2 <= dx) { e += dx; y0 += Math.sign(y1 - y0); }
    }
  }
  // rows of text art; `key` maps characters to colours
  art(x, y, rows, key) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch] !== undefined) this.set(x + i, y + j, key[ch]); }));
  }
  // 5x7, for screens and counters
  text(x, y, string, c) {
    for (const ch of string) {
      const bits = FONT[ch] ?? FONT[" "];
      for (let i = 0; i < 5; i++) {
        const col = parseInt(bits.slice(i * 2, i * 2 + 2), 16);
        for (let j = 0; j < 7; j++) if (col >> j & 1) this.set(x + i, y + j, c);
      }
      x += 6;
    }
    return x;
  }
  // printed labels, with an optional engraved edge below
  label(x, y, string, c, edge) {
    for (const ch of string) {
      const rows = smallRows(ch);
      if (edge !== undefined) this.art(x, y + 1, rows, { 1: edge });
      this.art(x, y, rows, { 1: c });
      x += smallStep(ch);
    }
    return x;
  }
  // Large lettering: the 5x7 font doubled `times` times with Scale2x, which
  // rounds the corners off instead of leaving fat square pixels.
  big(x, y, string, c, times = 1) {
    let src = new Layer(string.length * 6, 7);
    src.text(0, 0, string, 1);
    for (let n = 0; n < times; n++) {
      const up = new Layer(src.w * 2, src.h * 2);
      src.each(0, 0, src.w, src.h, (i, j, p) => {
        const [a, b, d, e] = [src.get(i, j - 1), src.get(i + 1, j), src.get(i - 1, j), src.get(i, j + 1)];
        up.set(i * 2, j * 2, d === a && d !== e && a !== b ? a : p);
        up.set(i * 2 + 1, j * 2, a === b && a !== d && b !== e ? b : p);
        up.set(i * 2, j * 2 + 1, e === d && e !== b && d !== a ? d : p);
        up.set(i * 2 + 1, j * 2 + 1, b === e && b !== a && e !== d ? e : p);
        return undefined;
      });
      src = up;
    }
    const paint = typeof c === "function" ? c : () => c;
    src.each(0, 0, src.w, src.h, (i, j, p) => { if (p === 1) this.set(x + i, y + j, paint(i, j)); });
    return x + src.w;
  }
  blit(src, x, y) {
    const from = Math.max(0, -x);
    const to = Math.min(src.w, this.w - x);
    for (let j = Math.max(0, -y); j < Math.min(src.h, this.h - y); j++) {
      const s = j * src.w;
      const d = (j + y) * this.w + x;
      for (let i = from; i < to; i++) if (src.px[s + i] !== NONE) this.px[d + i] = src.px[s + i];
    }
  }
  // shift what's already there one step along its ramp: glass, shadows, glow
  tone(x, y, w, h, map, where = () => true) {
    this.each(x, y, w, h, (i, j, now) => (now !== NONE && where(i, j) ? map[now] : undefined));
  }
}
