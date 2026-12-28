// Black boxes with white edges, and the letters that go in them.
import { K, Layer, darker, threshold } from "../console/pixel-kit.js";
import { FONT } from "../console/instruments.js";

// The console's font only has capitals. These are the rest, in the same format:
// five columns, bottom bit at the top.
const LOWER = {
  a: "2054545478", b: "7F48444438", c: "3844444420", d: "384444487F", e: "3854545418", f: "087E090102", h: "7F08040478", i: "00447D4000",
  k: "007F102844", l: "00417F4000", m: "7C04180478", n: "7C08040478", o: "3844444438", r: "7C08040408",
  s: "4854545420", t: "043F444020", u: "3C4040207C", v: "1C2040201C", w: "3C4030403C", x: "4428102844", z: "4464544C44",
  // tails hang two rows lower, so these need more bits
  g: [0x38, 0x144, 0x144, 0x144, 0xfc], j: [0, 0x100, 0x100, 0xfd, 0], p: [0x1fc, 0x44, 0x44, 0x44, 0x38], q: [0x38, 0x44, 0x44, 0x44, 0x1fc], y: [0x3c, 0x140, 0x140, 0x140, 0xfc],
  "!": "00005F0000", "?": "0201510906", "&": "3649552250", "(": "001C224100", ")": "0041221C00", "*": "14083E0814", "\"": "0007000700", ">": "007F3E1C08", "^": "080C0E0C08"
};
const glyphs = new Map();
function glyph(ch) {
  let g = glyphs.get(ch);
  if (g) return g;
  const bits = LOWER[ch] ?? FONT[ch] ?? FONT[" "];
  g = [];
  for (let i = 0; i < 5; i++) { const col = Array.isArray(bits) ? bits[i] : parseInt(bits.slice(i * 2, i * 2 + 2), 16); for (let j = 0; j < 9; j++) if (col >> j & 1) g.push([i, j]); }
  glyphs.set(ch, g);
  return g;
}
export function write(L, x, y, string, c = K.P6) {
  for (const ch of String(string)) {
    for (const [i, j] of glyph(ch)) L.set(x + i, y + j, c);
    x += 6;
  }
  return x;
}
// Double-size lettering, corners rounded off (Scale2x, as the console does it)
export function grand(L, x, y, string, paint) {
  const src = new Layer(string.length * 6, 9);
  write(src, 0, 0, string, 1);
  const put = (i, j, p) => { if (p === 1) L.set(x + i, y + j, typeof paint === "function" ? paint(i, j) : paint); };
  src.each(0, 0, src.w, src.h, (i, j, p) => {
    const [a, b, d, e] = [src.get(i, j - 1), src.get(i + 1, j), src.get(i - 1, j), src.get(i, j + 1)];
    put(i * 2, j * 2, d === a && d !== e && a !== b ? a : p);
    put(i * 2 + 1, j * 2, a === b && a !== d && b !== e ? b : p);
    put(i * 2, j * 2 + 1, e === d && e !== b && d !== a ? d : p);
    put(i * 2 + 1, j * 2 + 1, b === e && b !== a && e !== d ? e : p);
    return undefined;
  });
}
export const centre = (L, x, y, string, c) => write(L, Math.round(x - (string.length * 6 - 1) / 2), y, string, c);
export const right = (L, x, y, string, c) => write(L, x - String(string).length * 6 + 1, y, string, c);

const frames = new Map(); // each size is painted once, then stamped
export function box(L, x, y, w, h, title, edge = K.P6) {
  const key = `${w} ${h} ${edge}`;
  let pic = frames.get(key);
  if (!pic) {
    if (frames.size > 150) frames.clear();
    pic = new Layer(w, h);
    pic.round(0, 0, w, h, 3, K.C0);
    pic.round(1, 1, w - 2, h - 2, 3, edge);
    pic.round(2, 2, w - 4, h - 4, 2, K.C0);
    frames.set(key, pic);
  }
  L.blit(pic, x, y);
  if (title) {
    const n = title.length * 6 + 3;
    L.rect(x + 8, y - 3, n + 1, 8, K.C0);
    write(L, x + 10, y - 3, title, edge);
  }
}
export function wrap(text, width) {
  const lines = [];
  for (const part of String(text).split("\n")) {
    let line = "";
    for (const word of part.split(" ")) {
      if (line && (line + " " + word).length > width) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}
export function bar(L, x, y, w, part, c) {
  L.rect(x, y, w, 3, K.C2);
  const n = Math.max(part > 0 ? 1 : 0, Math.round(w * Math.min(1, part)));
  L.rect(x, y, n, 3, c[1]);
  L.rect(x, y, n, 1, c[2]);
}
export const dim = (L, how = 0.5) => { for (let n = 0; n < L.px.length; n++) if (threshold(n % L.w, (n / L.w) | 0) < how) L.px[n] = darker[L.px[n]]; };

// ==========================================
// TASKS: anything the game can stop and wait for. A flow is a generator that
// yields one, and gets its answer back when update() returns { value }.
// ==========================================

const done = value => ({ value });
export const wait = frames => ({ update: () => (frames-- <= 0 ? done() : null) });

// Hold a direction and it repeats
const tap = (input, b) => input.pressed[b] || (input.held[b] > 20 && input.held[b] % 5 === 0);

export class Say {
  constructor(text, { who, icon, w = 224, y = 122, fast } = {}) {
    Object.assign(this, { who, icon, w, y, fast });
    this.pages = [];
    const lines = wrap(text, Math.floor((w - 20) / 6));
    for (let i = 0; i < lines.length; i += 4) this.pages.push(lines.slice(i, i + 4));
    this.page = 0;
    this.shown = 0;
    this.t = 0;
  }
  update(input, g) {
    this.t++;
    const total = this.pages[this.page].join("").length;
    if (this.shown < total) {
      this.shown += input.held.a || input.held.b ? 3 : 1;
      if (this.t % 4 === 0) g.sound.blip(this.who);
      if ((input.pressed.a || input.pressed.b) && this.t > 2) this.shown = total;
      return null;
    }
    if (!input.pressed.a && !input.pressed.b) return null;
    if (++this.page >= this.pages.length) { this.page--; return done(); }
    this.shown = 0;
    this.t = 0;
    return null;
  }
  draw(L) {
    const x = (L.w - this.w) >> 1;
    box(L, x, this.y, this.w, 50, this.who);
    let left = this.shown;
    this.pages[this.page].forEach((line, i) => { write(L, x + 10, this.y + 8 + i * 10, line.slice(0, Math.max(0, left))); left -= line.length; });
    if (left >= 0 && this.t % 40 < 26) L.art(x + this.w - 14, this.y + 42, ["#####", ".###.", "..#.."], { "#": K.P6 });
  }
}

// items: { text, right, icon, ink, off, value, colour }
export class Menu {
  constructor(items, { x = 8, y = 8, w, rows = 9, title, index = 0, note, cancel = true, cols = 1, onMove } = {}) {
    Object.assign(this, { x, y, rows, title, index, note, cancel, cols, onMove });
    this.items = items;
    const wide = Math.max((title?.length ?? 0) + 2, ...items.map(i => i.text.length + (i.right !== undefined ? String(i.right).length + 2 : 0) + (i.icon ? 2 : 0)), 3);
    this.w = w ?? wide * 6 + 26;
    this.from = 0;
    this.t = 0;
    this.fix();
  }
  get now() { return this.items[this.index]; }
  get h() { return Math.max(1, Math.min(this.rows, Math.ceil(this.items.length / this.cols))) * 11 + 13; }
  fix() {
    this.index = Math.max(0, Math.min(this.items.length - 1, this.index));
    const row = Math.floor(this.index / this.cols);
    this.from = Math.max(row - this.rows + 1, Math.min(this.from, row), 0);
    this.onMove?.(this.now);
  }
  reset(items) { this.items = items; this.fix(); }
  update(input, g) {
    this.t++;
    const n = this.items.length;
    const move = (tap(input, "down") ? this.cols : 0) - (tap(input, "up") ? this.cols : 0) + (this.cols > 1 ? (tap(input, "right") ? 1 : 0) - (tap(input, "left") ? 1 : 0) : this.rows < n ? (tap(input, "right") ? this.rows : 0) - (tap(input, "left") ? this.rows : 0) : 0);
    if (move && n) {
      const to = this.index + move;
      this.index = to < 0 ? (Math.abs(move) === 1 ? n - 1 : 0) : to >= n ? (Math.abs(move) === 1 ? 0 : n - 1) : to;
      this.fix();
      g.sound.move();
    }
    if (input.pressed.b && this.cancel) { g.sound.back(); return done(null); }
    if (input.pressed.a) {
      if (!n) { g.sound.back(); return done(null); }
      if (this.now.off) { g.sound.nope(); return null; }
      g.sound.pick();
      return done(this.now.value ?? this.index);
    }
    return null;
  }
  draw(L, active) {
    box(L, this.x, this.y, this.w, this.h, this.title);
    if (!this.items.length) write(L, this.x + 14, this.y + 8, "Nothing", K.C5);
    const each = Math.floor((this.w - 10) / this.cols);
    for (let i = this.from * this.cols; i < Math.min(this.items.length, (this.from + this.rows) * this.cols); i++) {
      const it = this.items[i];
      const x = this.x + 14 + (i % this.cols) * each;
      const y = this.y + 8 + (Math.floor(i / this.cols) - this.from) * 11;
      const c = it.off ? K.C5 : it.colour ?? K.P6;
      if (it.icon) L.blit(it.icon, x - 1, y - 2);
      write(L, x + (it.icon ? 12 : 0), y, it.text, c);
      if (it.right !== undefined) right(L, x + each - 9, y, it.right, it.off ? K.C5 : it.rightColour ?? K.C6);
      if (i === this.index && (!active || this.t % 30 < 22)) L.art(x - 8, y + 1, ["#...", "##..", "###.", "##..", "#..."], { "#": active ? K.Y2 : K.C5 });
    }
    if (this.from > 0) L.art(this.x + this.w - 12, this.y + 3, ["..#..", ".###."], { "#": K.Y2 });
    if ((this.from + this.rows) * this.cols < this.items.length) L.art(this.x + this.w - 12, this.y + this.h - 5, [".###.", "..#.."], { "#": K.Y2 });
  }
}
// A box that just sits there and draws what it's told
export const panel = (x, y, w, h, title, paint) => ({ draw(L) { box(L, x, y, w, h, title); paint(L, x + 8, y + 8); } });

// The other sort of screen: held up until a button is pressed
export const card = paint => ({ t: 0, update(input) { this.t++; return this.t > 8 && (input.pressed.a || input.pressed.b) ? done(input.pressed.a ? "a" : "b") : null; }, draw(L) { paint(L, this.t); } });
export { Layer };
