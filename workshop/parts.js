// The parts catalogue. One entry per part: what you can change about it, how big
// it is, and how to draw it. The parts bin and the builder both work from this.
import { K, ramp, lighter, threshold, shade, Layer, labelWidth } from "../console/pixel-kit.js";
import * as part from "../console/pixel-parts.js";
import { moonLight } from "../console/instruments.js";
import { elongation } from "../console/sky.js";
import * as sfx from "../console/sound.js";

const COLOURS = { orange: "O", amber: "A", green: "G", white: "W", teal: "T" };
const SHELLS = { charcoal: "C", putty: "P", orange: "O", teal: "T" };
const LEGAL = /[^A-Za-z0-9 .,!?'&/%:+-]/g;

const tapes = new Map();
function tapeSprite({ title, art, shell }) {
  const key = `${title}|${art}|${shell}`;
  if (!tapes.has(key)) {
    if (tapes.size > 60) tapes.clear(); // someone's been typing
    let short = title;
    while (part.scriptWidth(short) > (art === "mountain" ? 78 : 84)) short = short.slice(0, -1);
    tapes.set(key, part.drawCassette({ title: short, art, shell: SHELLS[shell], number: "A" }));
  }
  return tapes.get(key);
}

let tonight = null;
const SCOPES = {
  wave(L, x, y, w, h, s) {
    for (let i = 0; i < w; i++) {
      const v = Math.sin(i * (0.1 + s.value * 0.35) + s.t * 5) * Math.sin(i * 0.06 + 0.3);
      const j = Math.round(h / 2 + v * h * 0.36);
      L.set(x + i, y + j, K.G3);
      if (threshold(i, j) < 0.5) L.set(x + i, y + j + 1, K.G2);
    }
  },
  moon(L, x, y, w, h) {
    tonight ??= moonLight(32, elongation(new Date()));
    tonight.forEach((v, n) => { if (v >= 0) L.set(x + (w - 32) / 2 + n % 32, y + 2 + (n / 32 | 0), shade(ramp.G, 0.12 + v * 0.95, n % 32, n / 32 | 0)); });
  },
  bars(L, x, y, w, h, s) {
    for (let n = 0; n < 9; n++) {
      const v = Math.abs(Math.sin(n * 0.9 + s.t * (1 + s.value * 5)) * Math.cos(n * 0.4 - s.t));
      for (let k = 0; k < 2 + v * 8; k++) L.rect(x + 4 + n * 5, y + h - 4 - k * 3, 4, 2, k > 7 ? K.G4 : k > 4 ? K.G3 : K.G2);
    }
  }
};
const screens = part.tubeMask(52, 36);

export const PARTS = {
  key: {
    name: "Key", start: { text: "GO", tone: "putty" }, text: 9, options: { tone: ["putty", "orange"] },
    size: p => [Math.max(26, labelWidth(p.text) + 13), 22],
    draw(L, x, y, p, s) { part.key(L, x, y, ...this.size(p), { down: s.down, hot: p.tone === "orange", name: p.text.toUpperCase() }); },
    code: 'key(L, x, y, w, h, { name: "GO", down })'
  },
  knob: {
    name: "Knob", start: { size: "small" }, options: { size: ["small", "large"] },
    size: p => (p.size === "large" ? [33, 34] : [23, 24]),
    draw(L, x, y, p, s) { const r = p.size === "large" ? 15 : 10; part.knob(L, x + r, y + r, r, s.value); },
    code: "knob(L, x, y, radius, value)"
  },
  lamp: {
    name: "Lamp", start: { colour: "amber" }, options: { colour: ["red", "amber", "green", "white"] },
    size: () => [9, 9],
    draw(L, x, y, p, s) { part.lamp(L, x + 4, y + 4, p.colour, s.on); },
    code: 'lamp(L, x, y, "amber", on)'
  },
  push: {
    name: "Button", start: { colour: "orange" }, options: { colour: Object.keys(COLOURS) },
    size: () => [21, 21],
    draw(L, x, y, p, s) { part.push(L, x + 10, y + 10, 8, s.down, COLOURS[p.colour]); },
    code: "push(L, x, y, radius, down)"
  },
  toggle: {
    name: "Toggle", start: {}, options: {}, size: () => [13, 19],
    draw(L, x, y, p, s) { part.toggle(L, x + 6, y + 9, s.on); },
    code: "toggle(L, x, y, on)"
  },
  rocker: {
    name: "Rocker", start: {}, options: {}, size: () => [21, 16],
    draw(L, x, y, p, s) { part.rocker(L, x, y, s.on); },
    code: "rocker(L, x, y, on)"
  },
  meter: {
    name: "Meter", start: {}, options: {}, size: () => [51, 39],
    draw(L, x, y, p, s) {
      part.meterFace(L, x + 2, y + 2, 47, 34, { steps: 8, red: 0.7, low: "0", high: "10" });
      part.meterNeedle(L, x + 2, y + 2, 47, 34, s.needle, true);
    },
    code: "meterNeedle(L, x, y, w, h, value)"
  },
  scope: {
    name: "Screen", start: { shows: "wave" }, options: { shows: Object.keys(SCOPES) }, size: () => [62, 46],
    draw(L, x, y, p, s) {
      part.tubeFrame(L, x + 5, y + 5, 52, 36);
      L.each(x + 5, y + 5, 52, 36, (i, j) => shade([K.G0, K.G1], 0.62 - Math.hypot((i - x - 31) / 52, (j - y - 23) / 36) * 0.9, i, j, 1.4));
      if (s.on) SCOPES[p.shows](L, x + 5, y + 5, 52, 36, s);
      part.glass(L, x + 5, y + 5, 52, 36, screens);
    },
    code: "tubeFrame(L, x, y, w, h)"
  },
  tape: {
    name: "Cassette", start: { title: "Mix Tape", art: "stripe", shell: "putty" }, title: 16,
    options: { art: part.TAPE_ART, shell: Object.keys(SHELLS) }, size: () => [116, 74],
    draw(L, x, y, p, s) {
      const sprite = tapeSprite(p);
      part.castShadow(L, sprite, x, y, 2);
      L.blit(sprite, x, y);
      part.hubs(L, x, y, s.on ? Math.floor(s.t * 6) % 4 : 0);
    },
    code: 'drawCassette({ title, art, shell })'
  },
  label: {
    name: "Label", start: { text: "LEVEL", ink: "dark" }, text: 18, options: { ink: ["dark", "light"] },
    size: p => [Math.max(4, labelWidth(p.text)), 6],
    draw(L, x, y, p) { p.ink === "dark" ? L.label(x, y, p.text.toUpperCase(), K.P0, K.P6) : L.label(x, y, p.text.toUpperCase(), K.P5, K.C0); },
    code: 'L.label(x, y, "LEVEL", ink, edge)'
  },
  dymo: {
    name: "Tape label", start: { text: "TOP SECRET" }, text: 18, options: {},
    size: p => [Math.max(1, p.text.length) * 6 + 6, 12],
    draw(L, x, y, p) { part.dymo(L, x, y, p.text.toUpperCase()); },
    code: 'dymo(L, x, y, "TOP SECRET")'
  },
  grille: {
    name: "Grille", start: { pattern: "holes" }, options: { pattern: ["holes", "slots"] }, size: () => [33, 33],
    draw(L, x, y, p) {
      const hole = (a, b, w) => { L.rect(a, b, w, 2, K.C0); L.tone(a, b + 2, w, 1, lighter); };
      if (p.pattern === "slots") for (let n = 0; n < 7; n++) hole(x + 1, y + 2 + n * 4, 31);
      else for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j < 13) hole(x + 15 + i * 4, y + 15 + j * 4, 2);
    },
    code: "L.rect(x, y, 2, 2, K.C0) // x 37"
  },
  stripe: {
    name: "Stripes", start: { length: "short", colour: "sunset" }, options: { length: ["short", "long"], colour: ["sunset", "sea"] },
    size: p => [p.length === "long" ? 120 : 50, 9],
    draw(L, x, y, p) { (p.colour === "sea" ? [K.T1, K.T2, K.B2] : [K.O2, K.O3, K.Y1]).forEach((c, i) => L.rect(x, y + i * 3, this.size(p)[0], 2, c)); },
    code: "L.rect(x, y, w, 2, K.O2) // x 3"
  },
  screw: {
    name: "Screw", start: { turn: "left" }, options: { turn: ["left", "right"] }, size: () => [7, 7],
    draw(L, x, y, p) { part.screw(L, x + 3, y + 3, p.turn === "right"); },
    code: "screw(L, x, y, turn)"
  }
};

// Make a part from anything, including a stranger's link: unknown types vanish,
// options must be ones we offer, text keeps only characters we can draw.
export function clean(raw) {
  const def = PARTS[Object.hasOwn(PARTS, raw?.type) ? raw.type : ""];
  if (!def) return null;
  const p = { type: raw.type, x: Math.round(+raw.x) || 0, y: Math.round(+raw.y) || 0 };
  for (const [k, choices] of Object.entries(def.options)) p[k] = choices.includes(raw[k]) ? raw[k] : def.start[k];
  if (def.text) p.text = String(raw.text ?? def.start.text).replace(LEGAL, "").slice(0, def.text);
  if (def.title) p.title = String(raw.title ?? def.start.title).replace(LEGAL, "").slice(0, def.title);
  return p;
}
export const newLive = () => ({ on: true, value: 0.5, down: false, t: 0, needle: 0, speed: 0 });

const SWITCH = new Set(["rocker", "toggle"]);
const PRESS = new Set(["push", "key"]);

function nearest(items, me, types) {
  const mid = p => { const [w, h] = PARTS[p.type].size(p); return [p.x + w / 2, p.y + h / 2]; };
  const [x, y] = mid(me.part);
  let best = null;
  let near = Infinity;
  for (const it of items) {
    if (!types.has(it.part.type)) continue;
    const [a, b] = mid(it.part);
    const d = Math.hypot(a - x, b - y);
    if (d < near) { near = d; best = it; }
  }
  return best;
}

// No wires to draw: each part listens to whichever control is closest.
const KNOB = new Set(["knob"]);
export function run(items, dt) {
  for (const it of items) {
    const { type } = it.part;
    const s = it.live;
    s.t += dt;
    if (type === "lamp" || type === "tape" || type === "scope") {
      const sw = nearest(items, it, SWITCH) ?? (type === "lamp" ? nearest(items, it, PRESS) : null);
      if (sw) s.on = SWITCH.has(sw.part.type) ? sw.live.on : sw.live.down;
    }
    if (type === "meter" || type === "scope") {
      const k = nearest(items, it, KNOB);
      s.value = k ? k.live.value : 0.45 + 0.3 * Math.sin(s.t * 1.1) + 0.1 * Math.sin(s.t * 3.7);
    }
    if (type === "meter") {
      s.speed = (s.speed + (s.value - s.needle) * 0.3) * 0.68;
      s.needle += s.speed;
    }
  }
}

export const hit = (items, x, y) => items.findLastIndex(({ part: p }) => {
  const [w, h] = PARTS[p.type].size(p);
  return x >= p.x - 1 && y >= p.y - 1 && x < p.x + w + 1 && y < p.y + h + 1;
});

export function press(it) {
  const { type } = it.part;
  if (type === "knob") return;
  if (PRESS.has(type)) it.live.down = true;
  else if (["rocker", "toggle", "lamp", "tape", "scope"].includes(type)) it.live.on = !it.live.on;
  else return;
  sfx.click();
}
export function turn(it, by) {
  if (it.part.type !== "knob") return;
  const was = it.live.value;
  it.live.value = Math.max(0, Math.min(1, was + by));
  if (Math.floor(was * 12) !== Math.floor(it.live.value * 12)) sfx.tick();
}

// Let people work the parts on a stage. `items` is a function, so it can change;
// `active` lets the builder switch this off while editing.
export function operate(stage, items, active = () => true) {
  const c = stage.canvas;
  let held = null;
  c.addEventListener("pointerdown", e => {
    if (!active()) return;
    const n = hit(items(), ...stage.at(e));
    if (n < 0) return;
    held = { it: items()[n], x: e.clientX, y: e.clientY };
    c.setPointerCapture(e.pointerId);
    press(held.it);
    stage.redraw();
  });
  c.addEventListener("pointermove", e => {
    if (!active()) return;
    if (held) {
      turn(held.it, (held.y - e.clientY + e.clientX - held.x) / 150);
      held.x = e.clientX;
      held.y = e.clientY;
      stage.redraw();
    } else c.style.cursor = hit(items(), ...stage.at(e)) >= 0 ? "pointer" : "";
  });
  for (const end of ["pointerup", "pointercancel"]) {
    c.addEventListener(end, () => {
      if (held) held.it.live.down = false;
      held = null;
      stage.redraw();
    });
  }
}

export function drawItems(L, items) {
  for (const { part: p, live } of items) PARTS[p.type].draw(L, p.x, p.y, p, live);
}
