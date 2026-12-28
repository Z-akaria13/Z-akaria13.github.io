// What the screens show, and how a tube lights up.
import { K, NONE, ramp, palette, lighter, darker, shade, threshold, quantise, Layer, labelWidth } from "./pixel-kit.js";
import * as part from "./pixel-parts.js";
import { moonLight } from "./instruments.js";
import { moon } from "./sky.js";
import { renderMtnWindThumb } from "../MTNWIND_Postcard.js";
import { critter, monster } from "../slime/sprites.js";
import { FAMILIES } from "../slime/data.js";

const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ==========================================
// MONO TUBES (drawn in green, recoloured by phosphor)
// ==========================================

const tint = { green: "G", amber: "A", white: "W" };
const recolour = Object.fromEntries(Object.entries(tint).map(([name, r]) => {
  const map = new Uint8Array(256).map((_, i) => i);
  ramp.G.forEach((id, i) => { map[id] = ramp[r][i]; });
  return [name, map];
}));

function backdrop(w, h) {
  const L = new Layer(w, h);
  L.each(0, 0, w, h, (i, j) => shade([K.G0, K.G1], 0.62 - Math.hypot((i / w - 0.5) * 1.5, j / h - 0.5) * 0.9, i, j, 1.4));
  return L;
}

export function moonPicture(w, h, now) {
  const L = backdrop(w, h);
  const m = moon(now);
  const N = 66;
  const light = moonLight(N, m.elongation);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const v = light[j * N + i];
      if (v >= 0) L.set(i + 7, j + 5, shade(ramp.G, 0.12 + v * 0.95, i, j));
    }
  }
  const days = d => `${Math.max(0, Math.round((d - now) / 86400000))}D`;
  const x = 82;
  m.name.split(" ").forEach((word, i) => L.text(x, 7 + i * 9, word, K.G4));
  [["LIT", `${Math.round(m.lit * 100)}%`], ["AGE", `${m.age.toFixed(1)}D`], ["FULL", days(m.nextFull)], ["NEW", days(m.nextNew)]]
    .forEach(([name, value], i) => {
      L.text(x, 31 + i * 10, name, K.G2);
      L.text(w - 11 - value.length * 6, 31 + i * 10, value, K.G3);
    });
  L.note = `${m.name.toLowerCase()}, ${Math.round(m.lit * 100)}% lit`;
  return L;
}

// Rings evenly spaced so the inner planets don't vanish; the angles are true.
export function orbitPicture(w, h, list, chosen) {
  const L = backdrop(w, h);
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const gap = (Math.min(w / 2, 86) - 5) / list.length;
  const tilt = Math.min(0.72, (h / 2 - 4) / (gap * 8));
  const at = (i, deg, r = gap * (i + 1)) => [Math.round(cx + r * Math.cos(deg * Math.PI / 180)), Math.round(cy - r * tilt * Math.sin(deg * Math.PI / 180))];
  list.forEach((p, i) => {
    const steps = 60 + i * 34;
    for (let n = 0; n < steps; n++) L.set(...at(i, n * 360 / steps), i === chosen ? K.G2 : K.G1);
  });
  L.disc(cx, cy, 2, K.G4);
  L.chosen = chosen;
  L.dots = list.map((p, i) => ({ name: p.name, at: at(i, p.longitude, gap * (i + 1) * p.distance / p.a) }));
  for (const { name, at: [x, y] } of L.dots) {
    const big = /JUPITER|SATURN/.test(name);
    L.each(x - 2, y - 2, 5, 5, () => K.G0);
    big ? L.disc(x, y, 1.5, K.G3) : L.rect(x, y, 2, 2, K.G3);
    if (name === "SATURN") L.rect(x - 4, y, 9, 1, K.G4);
    if (big) L.set(x - 1, y - 1, K.G4);
  }
  return L;
}

// The picture opens out from the middle. Its glow, the dot and line before it, and
// the beam that drifts up afterwards are light: see below.
export function drawMono(stage, box, picture, inside, { t, phosphor, on, blink }) {
  const { x: X, y: Y, w, h } = box;
  const map = recolour[phosphor];
  const open = smooth(...MONO.opens, t);
  const { px, w: W } = stage;
  for (let j = 0; j < h; j++) {
    const lit = open === 1 || Math.abs(j + 0.5 - h / 2) < (h / 2) * open;
    for (let i = 0, d = (Y + j) * W + X; i < w; i++, d++) px[d] = on ? map[lit ? picture.px[j * w + i] : K.G0] : K.C1;
  }
  if (on && blink && open === 1 && picture.dots) { // the chosen planet
    const [ex, ey] = picture.dots[picture.chosen].at;
    stage.frame(X + ex - 3, Y + ey - 3, 8, 8, map[K.G4]);
  }
  part.glass(stage, X, Y, w, h, inside);
}

// ==========================================
// LIGHT
// ==========================================
// The dot, the line, the rising glow and the drifting beam are light, not paint.
// They're worked out on the finished pixels in true colour, so they can fade and
// move by less than a pixel, but they still fill whole pixels like everything else.
//
// `lit` marks where light may land: 0 is bezel or something in front of the glass,
// 1 is picture, 2 a reflection on the glass, 3 the bright rim. `rows` limits the
// work to a band of the tube, so the beam can move without redrawing all of it.

// Power-on, in seconds: the dot comes up, stretches into a line, the line opens into
// the picture, and the picture reaches full brightness.
const MONO = { spreads: [1, 1.8], opens: [1.75, 2.8], glows: [1.9, 4.2] };
const COLOUR = { meets: [0.95, 1.55], spreads: [1.7, 2.35], opens: [2.3, 3.3], glows: [2.4, 5] };
export const BOOT_TIME = 5;
export const MONO_WARM = 5; // counted from power-on; the last one starts at 0.8

function add(out, n, [r, g, b], k) {
  const v = out[n];
  const R = Math.min(255, (v & 255) + r * k);
  const G = Math.min(255, (v >> 8 & 255) + g * k);
  const B = Math.min(255, (v >> 16 & 255) + b * k);
  out[n] = (255 << 24 | B << 16 | G << 8 | R) >>> 0;
}

// A soft bar of light: a dot when `reach` is 0, a line with tapering ends when not.
function bar(out, W, { x: X, y: Y, w }, lit, [top, end], { x, y, reach, thick, power, rgb }) {
  if (power < 0.004) return;
  const taper = thick * 1.6 + reach * 0.22; // the ends are still filling in
  const tall = Math.ceil(thick * 3 + 5);
  for (let j = Math.max(top, Math.floor(y) - tall); j < Math.min(end, Math.floor(y) + tall + 1); j++) {
    const dy = j + 0.5 - y;
    const core = Math.exp(-(dy * dy) / (2 * thick * thick));
    const halo = 0.16 * Math.exp(-(dy * dy) / 14);
    for (let i = Math.max(0, Math.floor(x - reach - taper * 3)); i <= Math.min(w - 1, Math.ceil(x + reach + taper * 3)); i++) {
      if (!lit[j * w + i]) continue;
      const past = Math.max(0, Math.abs(i + 0.5 - x) - reach) / taper;
      const k = power * (core * Math.exp(-past * past) + halo * Math.exp(-past * past * 0.35));
      if (k > 0.004) add(out, (Y + j) * W + X + i, rgb, k);
    }
  }
}

// The line parts, and its halves ride the edges of the opening picture
function opening(out, W, box, lit, rows, line, power, open) {
  if (open === 0) return bar(out, W, box, lit, rows, { ...line, power });
  for (const side of [-1, 1]) {
    bar(out, W, box, lit, rows, { ...line, y: box.h / 2 + side * Math.max(0.5, (box.h / 2) * open), power: power * 0.8 * (1 - open) ** 1.5 });
  }
}

// How far it has to go, off the bottom to off the top, trail and all
const lap = h => h + 19;
export const beamAt = (h, seconds, speed, offset = 0) => h + 16 - ((seconds * speed + offset) % lap(h));
export const BEAM_ROWS = [15, 4]; // above and below it

// The beam that's always drifting up, with a little afterglow ahead of it
function beam(out, W, { x: X, y: Y, w }, lit, [top, end], y, rgb, power) {
  if (power <= 0) return;
  for (let j = Math.max(top, Math.floor(y) - BEAM_ROWS[0]); j < Math.min(end, Math.floor(y) + BEAM_ROWS[1]); j++) {
    const d = j + 0.5 - y;
    const k = power * (Math.exp(-(d * d) / 0.98) + (d < 0 ? 0.26 * Math.exp(d / 4.5) : 0));
    if (k < 0.003) continue;
    for (let i = 0; i < w; i++) if (lit[j * w + i]) add(out, (Y + j) * W + X + i, rgb, k);
  }
}

// Hold the picture back while it warms up. A reflection never drops below what
// the glass shows with nothing behind it.
function dim(out, W, { x: X, y: Y, w }, lit, [top, end], up, [dr, dg, db], floor) {
  if (up >= 1) return;
  const [fr, fg, fb] = rgbOf(floor);
  for (let j = top; j < end; j++) {
    for (let i = 0, n = (Y + j) * W + X; i < w; i++, n++) {
      const kind = lit[j * w + i];
      if (kind !== 1 && kind !== 2) continue;
      const v = out[n];
      let r = dr + ((v & 255) - dr) * up;
      let g = dg + ((v >> 8 & 255) - dg) * up;
      let b = db + ((v >> 16 & 255) - db) * up;
      if (kind === 2) { r = Math.max(r, fr); g = Math.max(g, fg); b = Math.max(b, fb); }
      out[n] = (255 << 24 | b << 16 | g << 8 | r) >>> 0;
    }
  }
}
const rgbOf = id => [palette[id] & 255, palette[id] >> 8 & 255, palette[id] >> 16 & 255];

const RED = [255, 58, 34];
const GREEN = [64, 235, 96];
const BLUE = [84, 122, 255];
const WHITE = [230, 239, 235];

// The colour monitor: three guns warm up one after another, drift together, add up
// to white, and the white dot is drawn out into a line that opens into the picture.
export function lightMonitor(out, W, box, lit, rows, { t, y, gain }) {
  const mid = { x: Math.floor(box.w / 2) + 0.5, y: Math.floor(box.h / 2) + 0.5 };
  dim(out, W, box, lit, rows, 0.08 + 0.92 * smooth(...COLOUR.glows, t), rgbOf(K.C0), K.C1);
  const open = smooth(...COLOUR.opens, t);
  if (open < 1) {
    const merge = smooth(...COLOUR.meets, t);
    const spread = smooth(...COLOUR.spreads, t);
    if (merge < 1) {
      [RED, GREEN, BLUE].forEach((rgb, i) => {
        const waver = 1 - 0.09 * (1 + Math.sin(t * 23 + i * 2.1) * Math.sin(t * 9.7 + i));
        const power = smooth(0.03 + i * 0.18, 0.55 + i * 0.18, t) * waver * gain;
        bar(out, W, box, lit, rows, { x: mid.x + (i - 1) * 6.5 * (1 - merge), y: mid.y, reach: 0, thick: 1, power, rgb });
      });
    } else {
      const swell = smooth(1.55, 1.75, t) * (1 - spread); // a flare as they meet
      opening(out, W, box, lit, rows, { ...mid, reach: spread * box.w * 0.55, thick: 1 + swell * 0.7 - spread * 0.6, rgb: WHITE }, gain, open);
    }
  }
  beam(out, W, box, lit, rows, y, [190, 214, 255], 0.13 * smooth(3.3, 4.6, t));
}

export function lightMono(out, W, box, lit, rows, { t, y, phosphor }) {
  const ids = ramp[tint[phosphor]];
  dim(out, W, box, lit, rows, 0.1 + 0.9 * smooth(...MONO.glows, t), rgbOf(ids[0]), ids[1]);
  const open = smooth(...MONO.opens, t);
  if (open < 1) {
    const spread = smooth(...MONO.spreads, t);
    const line = { x: box.w / 2, y: Math.floor(box.h / 2) + 0.5, reach: spread * box.w * 0.55, thick: 1.15 - spread * 0.7, rgb: rgbOf(ids[4]) };
    opening(out, W, box, lit, rows, line, smooth(0.1, 0.95, t), open);
  }
  beam(out, W, box, lit, rows, y, rgbOf(ids[3]), 0.42 * smooth(2.8, 4, t));
}

// ==========================================
// COLOUR MONITOR: programmes
// ==========================================

const CAPTION = 27;

function captioned(L, tape, blink) {
  const y = L.h - CAPTION;
  L.rect(0, y, L.w, CAPTION, K.C0);
  L.each(0, y - 3, L.w, 3, (i, j) => (threshold(i, j) < (j - y + 4) / 4 ? K.C0 : undefined));
  L.text(9, y + 4, tape.title.toUpperCase(), K.Y2);
  L.label(9, y + 16, tape.line, K.C6);
  const prompt = tape.href ? "PRESS PLAY" : "NOTHING YET";
  const x = L.w - 9 - labelWidth(prompt);
  if (blink || !tape.href) L.label(x, y + 6, prompt, tape.href ? K.O3 : K.C5);
  return L;
}

const idents = new Map();
export function identPicture(w, h, summary, blink) {
  const key = `${w} ${h} ${summary} ${blink}`;
  if (idents.has(key)) return idents.get(key);
  const L = new Layer(w, h);
  idents.set(key, L);
  L.each(0, 0, w, h, (i, j) => shade([K.C0, K.C1, K.B0], 0.5 - Math.hypot((i / w - 0.5) * 1.2, j / h - 0.45) * 0.8, i, j, 1.5));
  const x = Math.floor(w / 2) - 56;
  const y = Math.floor(h / 2) - 34;
  // convergence is never quite perfect: a little red one side, blue the other
  L.big(x - 1, y, "1101", K.O1, 2);
  L.big(x + 1, y, "1101", K.B1, 2);
  L.big(x, y, "1101", (i, j) => (j > 20 && threshold(i, j) < (j - 18) / 12 ? K.P5 : K.P6), 2);
  L.big(x + 98, y + 19, "2", K.O3, 1);
  const say = (string, yy, c) => L.text(Math.floor((w - string.length * 6 + 1) / 2), yy, string, c);
  say(summary, y + 43, K.C6);
  say("PICK ONE TO LOAD", y + 55, K.Y1);
  if (blink) L.rect(Math.floor((w + 98) / 2), y + 55, 5, 7, K.Y1);
  return L;
}

let painting = null;
export function requestPainting(w, h, done) {
  const full = document.createElement("canvas");
  full.width = w * 4;
  full.height = (h - CAPTION) * 4;
  renderMtnWindThumb(full, (Math.random() * 2 ** 32) >>> 0).then(() => {
    const small = document.createElement("canvas");
    small.width = w;
    small.height = h - CAPTION;
    const c = small.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(full, 0, 0, small.width, small.height);
    painting = quantise(c.getImageData(0, 0, small.width, small.height), ["P", "C", "B", "L", "O", "U", "T"], 34);
    done();
  });
}

const tri = t => 1 - Math.abs((t % 2) - 1); // 0..1..0

const SHOWS = {
  mountain(L) {
    if (painting) L.blit(painting, 0, 0);
    else L.each(0, 0, L.w, L.h, () => (Math.random() < 0.3 ? K.C3 : K.C1)); // still tuning in
  },
  // attract mode: a rally that never ends
  arcade(L, t) {
    const h = L.h - CAPTION;
    L.rect(0, 0, L.w, L.h, K.C0);
    for (let y = 2; y < h; y += 6) L.rect(Math.floor(L.w / 2), y, 1, 3, K.C4);
    const at = s => [12 + tri(s * 0.62) * (L.w - 27), 5 + tri(s * 0.47 + 0.3) * (h - 14)];
    const [bx, by] = at(t);
    for (let n = 4; n > 0; n--) { const [x, y] = at(t - n * 0.05); L.rect(Math.round(x), Math.round(y), 3, 3, n > 2 ? K.C2 : K.C4); }
    L.rect(Math.round(bx), Math.round(by), 3, 3, K.P6);
    const near = [bx < L.w / 2, bx >= L.w / 2];
    [[8, K.T2], [L.w - 11, K.O3]].forEach(([x, c], i) => {
      const want = near[i] ? by - 7 : h / 2 - 9 + Math.sin(t * 1.3 + i * 2) * 9;
      L.rect(x, Math.round(Math.max(2, Math.min(h - 20, want))), 3, 18, c);
    });
    L.big(Math.floor(L.w / 2) - 27, 6, String(Math.floor(t / 7) % 10), K.C4);
    L.big(Math.floor(L.w / 2) + 18, 6, String(Math.floor(t / 11) % 10), K.C4);
  },
  // something draws near, in every colour it comes in
  slime(L, t) {
    const h = L.h - CAPTION;
    const ground = h - 17;
    L.rect(0, 0, L.w, h, K.C0);
    for (let n = 0; n < 34; n++) L.set((n * 67 + 13) % L.w, (n * 41) % ground, (Math.floor(t * 2) + n) % 7 ? K.C4 : K.P6);
    L.rect(0, ground, L.w, h - ground, K.G1);
    L.rect(0, ground, L.w, 1, K.G3);
    const names = Object.keys(FAMILIES);
    const turn = Math.floor(t / 2.4);
    const family = names[Math.floor(turn / 3) % names.length];
    const [name, ink] = FAMILIES[family].tiers[turn % 3];
    const pic = monster(family, ink);
    const into = Math.min(1, (t % 2.4) / 0.4);
    const x = Math.round(L.w / 2 - 24);
    const y = ground - 44 + (t % 1 < 0.5 ? 0 : 1);
    L.each(x, y, 48, 48, (i, j) => { const p = pic.get(i - x, j - y); return p === NONE || threshold(i, j) > into ? undefined : p; });
    names.forEach((f, i) => { // the rest of them, clocking on
      const walk = ((i * 22 + t * 14) % (names.length * 22)) - 20;
      L.blit(critter(f, FAMILIES[f].tiers[(turn + i) % 6][1]), Math.round(walk), ground + (Math.floor(t * 4) + i) % 2);
    });
    const w = name.length * 6 + 13;
    L.round((L.w - w) >> 1, 4, w, 15, 2, K.P6);
    L.round(((L.w - w) >> 1) + 1, 5, w - 2, 13, 1, K.C0);
    L.text(((L.w - w) >> 1) + 7, 8, name.toUpperCase(), K.P6);
  },
  data(L, t) {
    L.rect(0, 0, L.w, L.h, K.T0);
    const h = L.h - CAPTION;
    for (let r = 0; r < 13; r++) { // a surface as stacked profiles, front ones hiding the back
      const base = 26 + r * ((h - 28) / 12);
      for (let i = 0; i < L.w - 20; i++) {
        const u = i / (L.w - 20);
        const bump = Math.exp(-(((u - 0.5) * 3.1) ** 2)) * (Math.sin(u * 14 + r * 0.7 + t * 0.6) + Math.sin(u * 23 - r + t * 0.35) * 0.6 + 1.3);
        const y = Math.round(base - bump * 9);
        L.rect(i + 10, y, 1, h - y, K.T0);
        L.set(i + 10, y, bump > 1.6 ? K.T3 : r > 6 ? K.T2 : K.T1);
      }
    }
  },
  sound(L, t) {
    L.rect(0, 0, L.w, L.h, K.C0);
    const h = L.h - CAPTION;
    for (let x = 10, n = 0; x < L.w - 12; x += 7, n++) {
      const v = Math.abs(Math.sin(n * 0.7 + t * 2.1) * 0.5 + Math.sin(n * 0.31 - t * 3.3) * 0.5);
      const lit = 1 + Math.round(v * (h - 16) / 4);
      for (let k = 0; k * 4 < h - 12; k++) L.rect(x, h - 6 - k * 4, 5, 3, k >= lit ? K.C1 : k > (h / 4) * 0.62 ? K.O2 : k > (h / 4) * 0.4 ? K.Y1 : K.G2);
    }
  }
};

// A panel assembling itself on a blueprint, one part at a time
const JOBS = [
  L => part.plate(L, 38, 9, 116, 74, "P", { screws: false }),
  L => [[45, 16], [146, 16], [45, 75], [146, 75]].forEach(([x, y], i) => part.screw(L, x, y, i % 3 === 0)),
  L => part.meterFace(L, 56, 18, 47, 30, { steps: 8, red: 0.7, low: "0", high: "9" }),
  L => part.meterNeedle(L, 56, 18, 47, 30, 0.62, true),
  L => part.knob(L, 126, 33, 10, 0.7),
  L => part.key(L, 56, 58, 34, 18, { hot: true, name: "GO" }),
  L => part.toggle(L, 106, 67, true),
  L => part.lamp(L, 128, 66, "green", true)
];
const built = new Map();
SHOWS.shop = (L, t) => {
  const step = Math.min(JOBS.length, Math.floor((t * 1.6) % (JOBS.length + 7)));
  const key = `${L.w} ${step}`;
  if (!built.has(key)) {
    const M = new Layer(L.w, L.h, K.B0);
    for (let x = 5; x < L.w; x += 8) M.rect(x, 0, 1, L.h, K.B1);
    for (let y = 5; y < L.h; y += 8) M.rect(0, y, L.w, 1, K.B1);
    const panel = new Layer(192, 114);
    part.resetWear();
    JOBS.slice(0, step).forEach(job => job(panel));
    const dx = Math.floor((L.w - 192) / 2); // it's laid out for the wide monitor
    const dy = Math.floor((L.h - 114) / 2);
    if (step) M.tone(41 + dx, 12 + dy, 116, 74, darker);
    else M.frame(38 + dx, 9 + dy, 116, 74, K.P6);
    M.blit(panel, dx, dy);
    built.set(key, M);
  }
  L.blit(built.get(key), 0, 0);
};

export function tapePicture(w, h, tape, t, blink) {
  const L = new Layer(w, h);
  (SHOWS[tape.art] ?? SHOWS.data)(L, t);
  return captioned(L, tape, blink);
}

// ==========================================
// COLOUR MONITOR: the tube itself
// ==========================================

export function drawMonitor(stage, box, picture, inside, { t, on, bright, lines, wobble }) {
  const { x: X, y: Y, w, h } = box;
  const { px, w: W } = stage;
  const open = smooth(...COLOUR.opens, t);
  for (let j = 0; j < h; j++) {
    const lit = open === 1 || Math.abs(j + 0.5 - h / 2) < (h / 2) * open;
    const shift = wobble ? Math.round(Math.sin(j * 0.16 + wobble * 9) * wobble * 9) : 0;
    for (let i = 0, at = (Y + j) * W + X; i < w; i++, at++) {
      if (!on || !lit) { px[at] = on ? K.C0 : K.C1; continue; }
      let c = picture.px[j * w + Math.max(0, Math.min(w - 1, i + shift))];
      if (c === NONE) c = K.C0;
      const d = threshold(i, j);
      if (bright < d * 0.9 - 0.02) c = darker[c];
      else if (bright > 0.62 + d * 0.5) c = lighter[c];
      if (j % 2 && lines > d) c = darker[c];
      if (wobble && Math.abs(wobble) > d) c = i + j & 1 ? lighter[c] : c; // purity goes too
      px[at] = c;
    }
  }
  part.glass(stage, X, Y, w, h, inside);
}
