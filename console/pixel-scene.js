// The landing page: one pixel-art machine.
import { Layer, K, NONE, palette, shade, threshold, lighter, darker, labelWidth } from "./pixel-kit.js";
import * as part from "./pixel-parts.js";
import * as tube from "./pixel-tubes.js";
import { planets, lightMinutes, ABOUT } from "./sky.js";
import * as sfx from "./sound.js";
import { drawNote } from "./pixel-note.js";

const $ = id => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = (area, key, value) => {
  try { return value === undefined ? window[area].getItem(key) : window[area].setItem(key, value); } catch { return null; }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ==========================================
// LAYOUT, in art pixels
// ==========================================

const WIDE = {
  w: 468, h: 467,
  head: [8, 7, 452, 30], monitor: [8, 42, 261, 140], deck: [274, 42, 186, 140], rack: [8, 187, 452, 88],
  moon: [8, 280, 186, 108], orbit: [199, 280, 140, 108], planet: [344, 280, 116, 57], weather: [344, 342, 116, 46],
  card: [8, 393, 300, 66], comms: [313, 393, 147, 66]
};
const TALL = {
  w: 194, h: 1010, tall: true,
  head: [4, 5, 186, 50], monitor: [4, 59, 186, 160], rack: [4, 223, 186, 168], deck: [4, 395, 186, 140],
  moon: [4, 539, 186, 108], orbit: [4, 651, 186, 108], planet: [4, 763, 186, 57], weather: [4, 825, 186, 46],
  card: [4, 875, 186, 58], comms: [4, 937, 186, 66]
};
for (const l of [WIDE, TALL]) {
  for (const [name, v] of Object.entries(l)) if (Array.isArray(v)) l[name] = { x: v[0], y: v[1], w: v[2], h: v[3] };
}

let at = WIDE;       // current layout
let spots = {};      // where the moving parts are in it

function measure() {
  const { head, monitor, deck, rack, moon, orbit, planet, weather, comms, tall } = at;
  spots = {
    vfd: tall ? { x: head.x + 9, y: head.y + 29, w: 168, h: 13 } : { x: head.x + 162, y: head.y + 8, w: 216, h: 13 },
    spkr: { x: head.x + head.w - 57, y: head.y + 11 },
    power: { x: head.x + head.w - 38, y: head.y + 3 },
    screen: tall ? { x: monitor.x + 13, y: monitor.y + 13, w: 160, h: 108 } : { x: monitor.x + 14, y: monitor.y + 13, w: 192, h: 114 },
    bright: tall ? { x: monitor.x + 34, y: monitor.y + 138 } : { x: monitor.x + 235, y: monitor.y + 24 },
    lines: tall ? { x: monitor.x + 82, y: monitor.y + 138 } : { x: monitor.x + 235, y: monitor.y + 61 },
    degauss: tall ? { x: monitor.x + 132, y: monitor.y + 138 } : { x: monitor.x + 235, y: monitor.y + 98 },
    tally: tall ? { x: monitor.x + 165, y: monitor.y + 138 } : { x: monitor.x + 235, y: monitor.y + 125 },
    seat: { x: deck.x + 15, y: deck.y + 13 },
    door: { x: deck.x + 11, y: deck.y + 9, w: 124, h: 82 },
    counter: { x: deck.x + 144, y: deck.y + 15 },
    loaded: { x: deck.x + 160, y: deck.y + 44 },
    ready: { x: deck.x + 160, y: deck.y + 68 },
    keys: ["rew", "play", "ff", "eject"].map((id, i) => ({ id, x: deck.x + 11 + i * 41, y: deck.y + 101, w: 40, h: 31 })),
    bays: Array.from({ length: SHELF }, (_, i) => tall
      ? { x: rack.x + 10, y: rack.y + 7 + i * 27, lamp: [rack.x + 164, rack.y + 17 + i * 27], tag: [rack.x + 136, rack.y + 12 + i * 27] }
      : { x: rack.x + 6 + i * 108, y: rack.y + 5, lamp: [rack.x + 6 + i * 108 + 95, rack.y + 80], tag: [rack.x + 6 + i * 108 + 5, rack.y + 75] }),
    moon: { x: moon.x + 13, y: moon.y + 12, w: 160, h: 76 },
    phosphor: ["green", "amber", "white"].map((id, i) => ({ id, x: moon.x + 124 + i * 15, y: moon.y + 97 })),
    orbit: { x: orbit.x + 13, y: orbit.y + 12, w: orbit.w - 26, h: 76 },
    meters: [0, 1].map(i => {
      const w = tall ? 76 : 47;
      return { x: weather.x + 9 + i * (weather.w - 18 - w), y: weather.y + 6, w, h: 26 };
    }),
    facts: { x: planet.x + 7, y: planet.y + 5, w: planet.w - 14, h: 33 },
    pick: [{ id: "planet-back", x: planet.x + 7 }, { id: "planet-on", x: planet.x + planet.w - 25 }].map(k => ({ ...k, y: planet.y + 41, w: 18, h: 13 })),
    banks: at.banks.map(k => ({ ...k, x: rack.x + k.x, y: rack.y + k.y })),
    scroller: at.scroller && { x: rack.x + at.scroller.x, y: rack.y + at.scroller.y },
    // hangs off the monitor's bottom edge, or fills the gap beside the tapes
    note: tall ? { x: rack.x + 128, y: rack.y + 107 } : { x: monitor.x + 118, y: monitor.y + 122 },
    comms: [0, 1, 2, 3].map(i => ({ x: comms.x + 11 + (i % 2) * ((comms.w - 22) / 2 | 0), y: comms.y + 11 + (i >> 1) * 23, w: ((comms.w - 22) / 2 | 0) - 2, h: 21 }))
  };
}

// ==========================================
// THE UNMOVING PARTS
// ==========================================

function drawMachine() {
  const L = new Layer(at.w, at.h);
  const { head, monitor, deck, rack, moon, orbit, planet, weather, card, comms, tall } = at;
  part.resetWear();
  part.plate(L, 1, 1, at.w - 2, at.h - 2, "P", { screws: false, r: tall ? 4 : 9 });

  // ident strip
  part.plate(L, head.x, head.y, head.w, head.h, "C", { screws: !tall });
  const nx = head.x + 13;
  const ny = head.y + (tall ? 8 : 6);
  L.big(nx, ny, "1101", (i, j) => (j > 11 ? K.P4 : K.P6));
  L.text(nx + 49, ny + 7, "2", K.O3);
  if (!tall) L.label(nx + 62, ny + 5, "PROFESSIONAL IDIOT", K.P4, K.C0);
  part.recess(L, spots.vfd.x, spots.vfd.y, spots.vfd.w, spots.vfd.h, K.C4);
  part.centred(L, spots.spkr.x, head.y + 19, "SPKR", K.P4, K.C0);
  part.centred(L, spots.power.x + 11, head.y + 19, "POWER", K.P4, K.C0);
  [K.O2, K.Y1, K.N1].forEach((c, i) => L.rect(head.x + 2, head.y + head.h - 5 + i, head.w - 4, 1, c));

  // monitor
  part.plate(L, monitor.x, monitor.y, monitor.w, monitor.h, "C");
  part.tubeFrame(L, spots.screen.x, spots.screen.y, spots.screen.w, spots.screen.h);
  for (const [id, name] of [["bright", "BRIGHT"], ["lines", "LINES"], ["degauss", "DEGAUSS"]]) {
    part.centred(L, spots[id].x, spots[id].y + 14, name, K.P4, K.C0);
  }

  // tape deck
  part.plate(L, deck.x, deck.y, deck.w, deck.h, "P", { screws: false });
  part.screw(L, deck.x + deck.w - 7, deck.y + 6, true);
  part.screw(L, deck.x + deck.w - 7, deck.y + 91, false);
  part.plate(L, spots.door.x - 5, spots.door.y - 5, spots.door.w + 10, spots.door.h + 10, "C", { screws: false, r: 5 });
  part.recess(L, spots.door.x, spots.door.y, spots.door.w, spots.door.h, K.C4);
  part.spindles(L, spots.seat.x, spots.seat.y);
  part.centred(L, spots.seat.x + 58, spots.seat.y + 60, "INSERT TAPE", K.C4);
  part.recess(L, spots.counter.x, spots.counter.y, 32, 13, K.P6);
  part.centred(L, spots.loaded.x, spots.loaded.y + 8, "LOADED", K.P0, K.P6);
  part.centred(L, spots.ready.x, spots.ready.y + 8, "READY", K.P0, K.P6);
  part.recess(L, spots.keys[0].x - 2, spots.keys[0].y - 2, 168, 34, K.P6);

  // rack
  part.plate(L, rack.x, rack.y, rack.w, rack.h, "C", { screws: false });
  if (tall) part.recess(L, rack.x + 7, rack.y + 5, 122, 158, K.C4);
  else part.recess(L, rack.x + 4, rack.y + 4, rack.w - 8, 70, K.C4);
  for (const y of new Set(spots.banks.map(k => k.y))) {
    const row = spots.banks.filter(k => k.y === y);
    const end = row.at(-1);
    part.recess(L, row[0].x - 2, y - 2, end.x + end.w + 4 - row[0].x, end.h + 3, K.C4);
  }
  if (spots.scroller) {
    const { x, y } = spots.scroller;
    part.recess(L, x - 2, y - 2, 21, SCROLLER.h + 3, K.C4);
    part.recess(L, x + SCROLLER.w - 19, y - 2, 21, SCROLLER.h + 3, K.C4);
    part.recess(L, x + 22, y + 6, SCROLLER.groove, 4, K.C4);
  }
  if (spots.banks.length && !tall) L.label(rack.x + 10, spots.banks[0].y + 5, "BANK", K.P4, K.C0);

  // sky
  part.plate(L, moon.x, moon.y, moon.w, moon.h, "P");
  part.tubeFrame(L, spots.moon.x, spots.moon.y, spots.moon.w, spots.moon.h);
  L.label(moon.x + 16, moon.y + 97, "LUNAR PHASE", K.P0, K.P6);
  part.plate(L, orbit.x, orbit.y, orbit.w, orbit.h, "P");
  part.tubeFrame(L, spots.orbit.x, spots.orbit.y, spots.orbit.w, spots.orbit.h);
  part.centred(L, orbit.x + (orbit.w >> 1), orbit.y + 97, "PLANETS NOW", K.P0, K.P6);

  // planet picker
  part.plate(L, planet.x, planet.y, planet.w, planet.h, "P", { screws: false });
  part.recess(L, spots.facts.x, spots.facts.y, spots.facts.w, spots.facts.h, K.P6);
  part.centred(L, planet.x + (planet.w >> 1), planet.y + 45, "PLANET", K.P0, K.P6);

  // space weather
  part.plate(L, weather.x, weather.y, weather.w, weather.h, "P", { screws: false });
  const [wind, kp] = spots.meters;
  part.meterFace(L, wind.x, wind.y, wind.w, wind.h, { steps: 8, red: 0.625, low: "200", high: "1000" });
  part.meterFace(L, kp.x, kp.y, kp.w, kp.h, { steps: 9, red: 5 / 9, low: "0", high: "9" });
  part.centred(L, wind.x + (wind.w >> 1), wind.y + wind.h + 5, "SOLAR WIND", K.P0, K.P6);
  part.centred(L, kp.x + (kp.w >> 1), kp.y + kp.h + 5, "KP INDEX", K.P0, K.P6);

  // a blank card, waiting for words
  part.plate(L, card.x, card.y, card.w, card.h, "C");
  const cx = card.x + 14;
  const cy = card.y + 7;
  const cw = card.w - 28;
  const ch = card.h - 14;
  L.rect(cx + 2, cy + 2, cw, ch, K.C0);
  L.each(cx, cy, cw, ch, (i, j) => shade([K.P4, K.P5, K.P6], 1.1 - ((j - cy) / ch) * 0.4 - ((i - cx) / cw) * 0.15, i, j, 3));
  for (let y = cy + 12; y < cy + ch - 3; y += 8) L.rect(cx + 1, y, cw - 2, 1, K.B2);
  L.rect(cx + 16, cy, 1, ch, K.O3);
  for (const y of [cy + 8, cy + ch - 9]) { L.disc(cx + 8, y, 2.4, K.C1); L.rect(cx + 6, y + 3, 5, 1, K.P6); }

  // comms
  part.plate(L, comms.x, comms.y, comms.w, comms.h, "P");
  part.recess(L, spots.comms[0].x - 2, spots.comms[0].y - 2, comms.w - 18, 46, K.P6);
  return L;
}

// ==========================================
// STATE
// ==========================================

const SHELF = 4; // tapes on show at once

const tapes = [...document.querySelectorAll(".tape")].map(el => ({
  el,
  title: el.textContent,
  art: el.dataset.art,
  line: el.dataset.line,
  href: el.dataset.href ?? null,
  added: Date.parse(el.dataset.added) || 0 // undated counts as oldest
}));
// Catalogue numbers go by age, so a tape keeps its number as newer ones arrive
const byAge = [...tapes].sort((a, b) => a.added - b.added);
byAge.forEach((t, n) => {
  t.number = String(n + 1).padStart(2, "0");
  t.sprite = part.drawCassette(t);
});

const named = [...document.querySelectorAll(".bank")].map(g => ({ name: g.dataset.name.toUpperCase(), tapes: tapes.filter(t => g.contains(t.el)) }));
named.push({ name: "MORE", tapes: tapes.filter(t => !t.el.closest(".bank")) });
const banks = named.filter(b => b.tapes.length);
banks.forEach(b => b.tapes.forEach(t => { t.home = b; }));
if (banks.length > 1 || tapes.length > SHELF) banks.unshift({ name: "NEWEST", tapes: byAge.slice(-SHELF).reverse() });
banks.forEach(b => { b.from = 0; }); // how far along it's scrolled
const scrolls = banks.some(b => b.tapes.length > SHELF);

// Give the rack a row of keys, one per bank and as wide as its name, wrapping if
// they run out of room, then the scroll keys. Everything underneath moves down.
const SCROLLER = { w: 84, h: 17, groove: 40 };
for (const l of [WIDE, TALL]) {
  l.banks = [];
  if (banks.length < 2) continue;
  const { rack } = l;
  const left = l.tall ? 10 : 38;
  const right = rack.w - 9;
  let x = left;
  let y = 0;
  for (const b of banks) {
    let text = b.name;
    while (labelWidth(text) + 24 > right - left) text = text.slice(0, -1);
    const w = labelWidth(text) + 24;
    if (x > left && x + w > right) { x = left; y += 21; }
    l.banks.push({ text, x, y: rack.h + 1 + y, w, h: 17 });
    x += w + 1;
  }
  if (scrolls) {
    if (x + 8 + SCROLLER.w > right) y += 21;
    l.scroller = { x: right - SCROLLER.w, y: rack.h + 1 + y };
  }
  const extra = y + 24;
  const floor = rack.y + rack.h;
  for (const box of Object.values(l)) if (box.y >= floor && box !== l.scroller) box.y += extra;
  rack.h += extra;
  l.h += extra;
}

const reload = performance.getEntriesByType("navigation")[0]?.type === "reload";
const seen = store("sessionStorage", "pixel-booted") === "1" && !reload;
const startAt = calm ? 99 : seen ? 1.55 : 0; // coming back in the same tab skips the dots

const state = {
  on: true,
  since: 0,            // seconds since power-on
  main: startAt,       // seconds into the monitor's own warm-up
  loaded: +(store("sessionStorage", "console-tape") ?? -1),
  moving: null,        // { tape, x, y }
  hover: -1,
  down: null,
  wind: 0,
  reel: 0,
  count: 0,
  comm: -1,
  bright: 0.5,
  lines: 0,
  wobble: 0,
  phosphor: "green",
  planet: 2,           // Earth, until someone looks further
  sound: store("localStorage", "console-sound") !== "off"
};
if (!tapes[state.loaded]) state.loaded = -1;
const lookedAt = store("sessionStorage", "console-planet");
if (/^[0-7]$/.test(lookedAt ?? "")) state.planet = +lookedAt;
state.bank = +(store("sessionStorage", "console-bank") ?? 0);
if (!banks[state.bank]) state.bank = 0;
{ // coming back from a tape: scroll its shelf to where it was
  const b = banks[state.bank];
  b.from = Math.max(0, Math.min(b.tapes.indexOf(tapes[state.loaded]) - 1, b.tapes.length - SHELF));
}
const onShow = () => banks[state.bank].tapes.slice(banks[state.bank].from, banks[state.bank].from + SHELF);
const glow = store("localStorage", "console-phosphor");
if (["green", "amber", "white"].includes(glow)) state.phosphor = glow;
if (calm) state.since = 99;

const weather = { wind: null, kp: null, flare: null, at: null, tried: false };
const needles = [{ v: -0.05, s: 0 }, { v: -0.05, s: 0 }];

// ==========================================
// STATUS DISPLAY
// ==========================================

const opened = Date.now();
if (!store("sessionStorage", "console-counted")) {
  store("sessionStorage", "console-counted", "1");
  store("localStorage", "console-visits", String((+store("localStorage", "console-visits") || 0) + 1));
}
const two = n => String(n).padStart(2, "0");
const lines = [
  () => at.tall && "PROFESSIONAL IDIOT",
  d => `UTC ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`,
  d => `LOCAL ${two(d.getHours())}:${two(d.getMinutes())}`,
  () => { const s = Math.floor((Date.now() - opened) / 1000); return `ON FOR ${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; },
  () => `YOUR VISIT NO ${store("localStorage", "console-visits") ?? 1}`,
  () => (weather.wind === null ? weather.tried && "NOAA NO SIGNAL" : `SOLAR WIND ${Math.round(weather.wind)} KM/S`),
  () => weather.kp !== null && `GEOMAGNETIC KP ${weather.kp.toFixed(1)}`,
  () => weather.flare !== null && `SOLAR FLARE ${weather.flare}`,
  () => weather.at && `NOAA DATA ${weather.at.slice(11, 16)} UTC`
];
let message = null;
const announce = text => { message = { text, until: Date.now() + 3500 }; };

function vfdLine() {
  if (!state.on) return "";
  if (state.since < 0.9) return "TEST"; // every dot lit
  const now = new Date();
  if (message && now > message.until) message = null;
  const ready = lines.filter(l => l(now)); // skip readings that haven't arrived
  return message?.text ?? ready[Math.floor((now - opened) / 4000) % ready.length](now);
}
function drawVfd(L, line) {
  const { x, y, w, h } = spots.vfd;
  L.rect(x, y, w, h, K.V0);
  const chars = Math.floor((w - 6) / 6);
  const x0 = x + Math.floor((w - chars * 6 + 1) / 2);
  const test = line === "TEST";
  for (let n = 0; n < chars; n++) L.rect(x0 + n * 6, y + 3, 5, 7, test ? K.V2 : K.V1);
  if (!line || test) return;
  const glow = new Layer(chars * 6, 7);
  glow.text(0, 0, ("0b1101" + line.padStart(chars - 6)).slice(0, chars), K.V2);
  L.blit(glow, x0, y + 3);
  L.each(x0, y + 5, chars * 6, 2, (i, j, now2) => (now2 === K.V2 ? K.V3 : undefined));
}

// ==========================================
// DRAWING
// ==========================================

const canvas = $("picture");
const ctx = canvas.getContext("2d");
let machine, stage, image, out, masks, sky;
let note = null; // the sticky note
let rail = null; // front edge of the rack, hiding the foot of each cassette

function rebuild() {
  measure();
  canvas.width = at.w;
  canvas.height = at.h;
  image = ctx.createImageData(at.w, at.h);
  out = new Uint32Array(image.data.buffer);
  machine = drawMachine();
  stage = new Layer(at.w, at.h);
  still = null;
  rail = null;
  note = drawNote(at.tall ? "square" : "wide");
  if (!at.tall) {
    rail = new Layer(at.rack.w - 6, 15);
    part.plate(rail, 0, 0, rail.w, rail.h, "C", { screws: false, r: 2 });
  }
  masks = Object.fromEntries(["screen", "moon", "orbit"].map(n => [n, part.tubeMask(spots[n].w, spots[n].h)]));
  refreshSky();
  lit = Object.fromEntries(Object.keys(TUBES).map(name => [name, whereLightLands(name)]));
  placeControls();
  if (tapes.some(t => t.art === "mountain")) tube.requestPainting(spots.screen.w, spots.screen.h, () => { pictureKey = ""; drawScreen(); });
}
function refreshSky() {
  const now = new Date();
  const list = planets(now);
  sky = {
    list,
    away: lightMinutes(list),
    moon: tube.moonPicture(spots.moon.w, spots.moon.h, now),
    orbit: tube.orbitPicture(spots.orbit.w, spots.orbit.h, list, state.planet)
  };
  stillKey = ""; // the planet display has figures that have moved on
  canvas.setAttribute("aria-label", `A pixel-art console with a monitor, a tape deck and instruments. The moon now: ${sky.moon.note}.`);
}

const summary = banks.length > 2 ? `${tapes.length} TAPES - ${banks.length - 1} BANKS` : `${tapes.length} TAPES ON FILE`;
let beat = 0; // 12 a second

// Switches, keys, lamps and the rack only change when something happens, so they
// are drawn onto the machine once and kept until `stillKey` differs.
function arrowKey(L, { x, y, w, h }, dir, down, live = true) {
  part.key(L, x, y, w, h, { down, name: "" });
  const cx = x + (w >> 1);
  const cy = y + Math.floor((h - 5) / 2) + (down ? 2 : 0);
  for (let n = 0; n < 4; n++) L.rect(cx + dir * (2 - n), cy - n, 1, n * 2 + 1, live ? K.P0 : K.P3);
}
let still = null;
let stillKey = "";
function drawStill() {
  const { on } = state;
  const test = on && state.since < 0.9; // lamp test
  const lit = v => on && (test || v);
  const tape = tapes[state.loaded];
  const { bank, hover, down, wind, comm, phosphor, sound, bright, lines: rows, loaded, moving } = state;
  const now = [on, test, state.planet, hover, down, wind, comm, phosphor, sound, bright, rows, loaded, moving?.tape, bank, banks[bank].from].join();
  if (still && now === stillKey) return false;
  stillKey = now;
  still ??= new Layer(at.w, at.h);
  const L = still;
  L.px.set(machine.px);

  part.toggle(L, spots.spkr.x, spots.spkr.y, sound);
  part.rocker(L, spots.power.x, spots.power.y, on);
  part.knob(L, spots.bright.x, spots.bright.y, 10, bright);
  part.knob(L, spots.lines.x, spots.lines.y, 10, rows);
  part.push(L, spots.degauss.x, spots.degauss.y, 8, down === "degauss");
  part.lamp(L, spots.tally.x, spots.tally.y, "green", lit(true));
  for (const p of spots.phosphor) part.push(L, p.x, p.y, 4, phosphor === p.id, { green: "G", amber: "A", white: "W" }[p.id]);

  // planet picker
  const f = spots.facts;
  L.rect(f.x, f.y, f.w, f.h, K.V0);
  if (test) for (let y = 0; y < 3; y++) for (let x = f.x + 3; x < f.x + f.w - 5; x += 6) L.rect(x, f.y + 3 + y * 10, 5, 7, K.V2);
  else if (on) {
    const { name, facts } = aboutPlanet();
    const place = `${state.planet + 1}/${sky.list.length}`;
    L.text(f.x + 4, f.y + 3, name, K.V3);
    L.text(f.x + f.w - 3 - place.length * 6, f.y + 3, place, K.V2);
    facts.forEach((line, n) => L.label(f.x + 4, f.y + 13 + n * 7, line, K.V2));
  }
  spots.pick.forEach((k, n) => arrowKey(L, k, n ? 1 : -1, down === k.id));

  // deck
  part.lamp(L, spots.loaded.x, spots.loaded.y, "amber", lit(tape && !moving));
  part.lamp(L, spots.ready.x, spots.ready.y, "green", lit(tape?.href && !moving));
  for (const k of spots.keys) {
    const pressed = down === k.id || (wind === -1 && k.id === "rew") || (wind === 1 && k.id === "ff");
    part.key(L, k.x, k.y, k.w, k.h, { down: pressed, hot: k.id === "play", icon: k.id, name: k.id.toUpperCase() });
  }

  // rack
  const shelf = onShow().map((t, slot) => [t, tapes.indexOf(t), slot]);
  shelf.forEach(([t, i, slot]) => {
    if (i === loaded || moving?.tape === i) return;
    const b = spots.bays[slot];
    const up = hover === i ? 4 : 0;
    part.castShadow(L, t.sprite, b.x, b.y - up, 2);
    L.blit(t.sprite, b.x + (at.tall ? up : 0), b.y - (at.tall ? 0 : up));
  });
  if (rail) L.blit(rail, at.rack.x + 3, at.rack.y + 72);
  shelf.forEach(([t, i, slot]) => {
    const b = spots.bays[slot];
    part.dymo(L, ...b.tag, t.number);
    part.lamp(L, ...b.lamp, "amber", lit(hover === i || i === loaded));
  });

  // bank keys: the one on show stays pushed in, the one the loaded tape came from is lit
  spots.banks.forEach((k, n) => {
    part.key(L, k.x, k.y, k.w, k.h, { down: n === bank || down === `bank${n}`, hot: n === bank, name: k.text, nudge: 6 });
    part.lamp(L, k.x + 8, k.y + (n === bank || down === `bank${n}` ? 8 : 6), "amber", lit(tape && tape.home === banks[n]), false);
  });
  if (spots.scroller) {
    const { x, y } = spots.scroller;
    const b = banks[bank];
    arrowKey(L, { x, y, w: 17, h: SCROLLER.h }, -1, down === "back", b.tapes.length > SHELF);
    arrowKey(L, { x: x + SCROLLER.w - 17, y, w: 17, h: SCROLLER.h }, 1, down === "on", b.tapes.length > SHELF);
    // the pointer covers as much of the groove as the shelf does of the bank
    const all = Math.max(SHELF, b.tapes.length);
    const w = Math.max(6, Math.round((SCROLLER.groove * SHELF) / all));
    const px = x + 22 + Math.round(((SCROLLER.groove - w) * b.from) / Math.max(1, all - SHELF));
    L.rect(px, y + 5, w, 6, K.C0);
    L.rect(px, y + 5, w, 5, K.O2);
    L.rect(px, y + 5, w, 1, K.O4);
  }

  // comms
  spots.comms.forEach((c, i) => {
    part.key(L, c.x, c.y, c.w, c.h, { down: down === `comm${i}`, name: comms[i].textContent.toUpperCase(), nudge: 5 });
    part.lamp(L, c.x + 7, c.y + 6, "green", lit(comm === i), false);
  });

  part.castShadow(L, note, spots.note.x, spots.note.y, 2);
  L.blit(note, spots.note.x, spots.note.y);
  return true;
}

// Put one box of the stage on the screen
function show(x, y, w, h) {
  for (let j = y; j < y + h; j++) {
    for (let n = j * at.w + x, end = n + w; n < end; n++) out[n] = stage.px[n] === NONE ? 0 : palette[stage.px[n]];
  }
  lightUp(x, y, w, h);
  ctx.putImageData(image, 0, 0, x, y, w, h);
}
// The tubes: how long after power-on each starts, and how its beam drifts
const TUBES = { screen: { wait: 0, speed: 5, offset: 0 }, moon: { wait: 0.3, speed: 3.4, offset: 0 }, orbit: { wait: 0.8, speed: 3.4, offset: 50 } };
const beamOf = name => tube.beamAt(spots[name].h, state.since, TUBES[name].speed, TUBES[name].offset);

// Add each tube's light to whatever part of it has just been put down
let lit = null; // per tube, where light can land
function lightUp(x, y, w, h) {
  if (!state.on || calm) return;
  for (const [name, { wait }] of Object.entries(TUBES)) {
    const b = spots[name];
    if (b.x >= x + w || b.x + b.w <= x || b.y >= y + h || b.y + b.h <= y) continue;
    const rows = [Math.max(0, y - b.y), Math.min(b.h, y + h - b.y)];
    const where = [out, at.w, b, lit[name], rows];
    if (name === "screen") tube.lightMonitor(...where, { t: state.main, y: beamOf(name), gain: Math.min(1, state.since / 0.35) });
    else tube.lightMono(...where, { t: state.since - wait, y: beamOf(name), phosphor: state.phosphor });
  }
}
function whereLightLands(name) {
  const { x, y, w, h } = spots[name];
  return part.glassMap(w, h, masks[name]).map((kind, n) => {
    const i = n % w;
    const j = (n - i) / w;
    if (note.get(x + i - spots.note.x, y + j - spots.note.y) !== NONE) return 0; // stuck in front
    return [1, 0, 2, 3][kind];
  });
}

// Move the beams along: only the rows they're leaving and entering
const beams = {};
function drift() {
  if (!still || state.moving) return;
  const [above, below] = tube.BEAM_ROWS;
  for (const name of Object.keys(TUBES)) {
    const b = spots[name];
    const now = beamOf(name);
    const was = beams[name] ?? now;
    beams[name] = now;
    const bands = Math.abs(now - was) > 20 ? [[was, was], [now, now]] : [[Math.min(now, was), Math.max(now, was)]];
    for (const [a, z] of bands) {
      const top = Math.max(0, Math.floor(a) - above);
      const end = Math.min(b.h, Math.floor(z) + below);
      if (end > top) show(b.x, b.y + top, b.w, end - top);
    }
  }
}
function restore({ x, y, w, h }) {
  for (let j = y; j < y + h; j++) stage.px.set(still.px.subarray(j * at.w + x, j * at.w + x + w), j * at.w + x);
}

// What the monitor is showing. Kept between steps, since the tube itself can be
// redrawn several times for each one.
let picture = null;
let pictureKey = "";
function programme() {
  const { loaded, moving } = state;
  const { w, h } = spots.screen;
  const key = [beat, loaded, !!moving, w].join();
  if (key !== pictureKey) {
    const blink = beat % 10 < 6;
    picture = tapes[loaded] && !moving ? tube.tapePicture(w, h, tapes[loaded], beat / 12, blink) : tube.identPicture(w, h, summary, blink);
    pictureKey = key;
  }
  return picture;
}
function paintScreen() {
  const s = spots.screen;
  tube.drawMonitor(stage, s, programme(), masks.screen, {
    t: state.main, on: state.on, bright: state.bright, lines: state.lines, wobble: state.wobble
  });
  // the sticky note hangs over the bottom of the glass
  const n = spots.note;
  for (let y = Math.max(s.y, n.y); y < Math.min(s.y + s.h, n.y + note.h + 2); y++) {
    for (let x = Math.max(s.x, n.x); x < Math.min(s.x + s.w, n.x + note.w + 2); x++) {
      const c = note.get(x - n.x, y - n.y);
      if (c !== NONE) stage.set(x, y, c);
      else if (note.get(x - n.x - 2, y - n.y - 2) !== NONE) stage.set(x, y, darker[stage.get(x, y)]);
    }
  }
}
function paintSmall(name) {
  tube.drawMono(stage, spots[name], sky[name], masks[name], {
    t: state.since - TUBES[name].wait, phosphor: state.phosphor, on: state.on, blink: beat % 10 < 6
  });
}
function drawSmall() {
  if (!still || state.moving) return;
  for (const name of ["moon", "orbit"]) {
    paintSmall(name);
    const { x, y, w, h } = spots[name];
    show(x, y, w, h);
  }
}
function drawScreen() {
  if (!still || state.moving) return;
  paintScreen();
  const { x, y, w, h } = spots.screen;
  show(x, y, w, h);
}

function paintDeck() {
  const { x, y, h } = spots.door;
  if (tapes[state.loaded] && !state.moving) {
    stage.blit(tapes[state.loaded].sprite, spots.seat.x, spots.seat.y);
    part.hubs(stage, spots.seat.x, spots.seat.y, state.reel);
  }
  stage.tone(x, y, 100, h, lighter, (i, j) => { // smoked door
    const k = i - x + (j - y) * 0.7;
    return ((k > 22 && k < 42) || (k > 48 && k < 54)) && threshold(i, j) < 0.38;
  });
}
function paintCounter() {
  String(state.count).padStart(3, "0").split("").forEach((n, i) => {
    const x = spots.counter.x + 1 + i * 10;
    const y = spots.counter.y + 1;
    stage.each(x, y, 9, 11, (a, b) => shade(i === 2 ? [K.P2, K.P5, K.P6] : [K.C0, K.C2, K.C3], 1 - Math.abs(b - y - 5) / 6.5, a, b, 2));
    stage.text(x + 2, y + 2, n, i === 2 ? K.P0 : K.P6);
  });
}

// The parts that move: the box each one stays inside, how to paint it, and what it
// depends on. If that's the same as last time there's nothing to do.
function moving() {
  const { on, since, loaded, reel, count } = state;
  const line = vfdLine();
  const blink = beat % 10 < 6;
  const small = since < tube.MONO_WARM && !calm ? "still warming" : "warm";
  return [
    [spots.vfd, () => drawVfd(stage, line), line],
    [spots.screen, paintScreen, state.main < tube.BOOT_TIME ? "still warming" : beat],
    [spots.moon, () => paintSmall("moon"), small],
    [spots.orbit, () => paintSmall("orbit"), [small, blink]],
    ...spots.meters.map((m, i) => [m, () => part.meterNeedle(stage, m.x, m.y, m.w, m.h, needles[i].v, on), needles[i].v.toFixed(3)]),
    [{ ...spots.counter, w: 32, h: 13 }, paintCounter, count],
    [spots.door, paintDeck, [loaded, reel]]
  ].map(([box, paint, needs]) => ({ box, paint, needs: String(needs) }));
}
let had = []; // what each part depended on when it was last painted

function draw() {
  if (!stage) return;
  const changed = drawStill();
  const flying = state.moving;
  if (!changed && !flying) { // the usual case: only touch what moves
    moving().forEach(({ box, paint, needs }, n) => {
      if (needs === had[n]) return;
      had[n] = needs;
      restore(box);
      paint();
      show(box.x, box.y, box.w, box.h);
    });
    return;
  }
  stage.px.set(still.px);
  had = moving().map(({ paint, needs }) => { paint(); return needs; });
  if (flying) {
    const { sprite } = tapes[flying.tape];
    if (!flying.behind) part.castShadow(stage, sprite, flying.x, flying.y, 7);
    stage.blit(sprite, flying.x, flying.y);
    if (flying.behind) restore(at.rack); // going away behind the rack
  }
  show(0, 0, at.w, at.h);
}

// ==========================================
// TAPES
// ==========================================

const say = text => { $("status").textContent = text; };

async function fly(i, from, to, behind = false) {
  const frames = calm ? 1 : 8;
  for (let n = 1; n <= frames; n++) {
    const t = n / frames;
    const e = t * t * (3 - 2 * t);
    state.moving = { tape: i, x: Math.round(from.x + (to.x - from.x) * e), y: Math.round(from.y + (to.y - from.y) * e - (behind ? 0 : Math.sin(t * Math.PI) * 16)), behind };
    draw();
    await sleep(45);
  }
  state.moving = null;
}

function setLoaded(i) {
  state.loaded = i;
  store("sessionStorage", "console-tape", String(i));
  const t = tapes[i];
  const play = $("play");
  if (t?.href) play.href = t.href;
  else play.removeAttribute("href");
  play.setAttribute("aria-disabled", String(!t?.href));
  play.setAttribute("aria-label", !t ? "Play: no tape loaded" : t.href ? `Play: open ${t.title}` : `${t.title} has nothing to play yet`);
  tapes.forEach((x, k) => {
    x.el.setAttribute("aria-label", `Tape ${x.number}: ${x.title}. ${x.line.toLowerCase()}`);
    x.el.setAttribute("aria-pressed", String(k === i));
  });
}

let busy = false;
async function load(i) {
  if (busy || !state.on) return;
  busy = true;
  state.main = Math.max(state.main, tube.BOOT_TIME); // someone's in a hurry; stop warming up
  state.wind = 0;
  const previous = state.loaded;
  if (previous >= 0) {
    setLoaded(-1);
    sfx.clunk(0.7);
    // not a tape from this shelf: put it away behind the rack rather than swap shelves
    const slot = onShow().indexOf(tapes[previous]);
    if (slot >= 0) await fly(previous, spots.seat, spots.bays[slot]);
    else await fly(previous, spots.seat, { x: spots.seat.x, y: at.tall ? at.rack.y + at.rack.h - 78 : at.rack.y + 4 }, true);
  }
  if (previous !== i) {
    sfx.click();
    await fly(i, spots.bays[Math.max(0, onShow().indexOf(tapes[i]))], spots.seat);
    setLoaded(i);
    sfx.clunk(1);
    state.wobble = calm ? 0 : 0.5; // the picture kicks as it locks on
    announce(`LOAD ${tapes[i].title.toUpperCase()}`);
    say(`${tapes[i].title} loaded. ${tapes[i].href ? "Press play to open it." : "Nothing to play yet."}`);
  } else say("Tape returned to the rack.");
  busy = false;
  draw();
}

function showBank(n) {
  if (busy || n === state.bank) return;
  state.bank = n;
  state.hover = -1;
  store("sessionStorage", "console-bank", String(n));
  placeControls();
  sfx.clunk(0.6);
  announce(`BANK ${banks[n].name}`);
  say(`${banks[n].name.toLowerCase()} bank, ${banks[n].tapes.length} ${banks[n].tapes.length === 1 ? "tape" : "tapes"}`);
  draw();
}
// Along the shelf, one tape at a time
function scrollShelf(by) {
  const b = banks[state.bank];
  const to = Math.max(0, Math.min(b.tapes.length - SHELF, b.from + by));
  if (busy || to === b.from) return;
  b.from = to;
  state.hover = -1;
  placeControls();
  sfx.tick();
  announce(`${to + 1}-${Math.min(to + SHELF, b.tapes.length)} OF ${b.tapes.length}`);
  say(onShow().map(t => t.title).join(", "));
  draw();
}
const scrollKeys = !scrolls ? [] : [["back", "Earlier tapes on this shelf", -1], ["on", "More tapes on this shelf", 1]].map(([id, label, by]) => {
  const el = document.createElement("button");
  el.type = "button";
  el.id = id;
  el.setAttribute("aria-label", label);
  document.querySelector("#rew").before(el);
  el.addEventListener("click", () => scrollShelf(by));
  return el;
});
const bankKeys = banks.length < 2 ? [] : banks.map((b, n) => {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = `${b.name.toLowerCase()} bank`;
  document.querySelector(".bank, .tape").before(el);
  el.addEventListener("click", () => showBank(n));
  return el;
});

// ==========================================
// CONTROLS
// ==========================================

const comms = [...document.querySelectorAll(".comm")];

function place(el, x, y, w, h) {
  Object.assign(el.style, { left: `${x / at.w * 100}%`, top: `${y / at.h * 100}%`, width: `${w / at.w * 100}%`, height: `${h / at.h * 100}%` });
}
function placeControls() {
  const around = (id, r) => place($(id), spots[id].x - r, spots[id].y - r, r * 2 + 1, r * 2 + 1);
  around("spkr", 9);
  place($("power"), spots.power.x, spots.power.y, 21, 15);
  around("bright", 11);
  around("lines", 11);
  around("degauss", 10);
  spots.banks.forEach((k, n) => {
    place(bankKeys[n], k.x, k.y, k.w, k.h);
    bankKeys[n].setAttribute("aria-pressed", String(n === state.bank));
  });
  scrollKeys.forEach((el, n) => {
    const b = banks[state.bank];
    place(el, spots.scroller.x + n * (SCROLLER.w - 17), spots.scroller.y, 17, SCROLLER.h);
    el.setAttribute("aria-disabled", String(n ? b.from >= b.tapes.length - SHELF : b.from === 0));
  });
  const shelf = onShow();
  tapes.forEach(t => {
    const slot = shelf.indexOf(t);
    t.el.hidden = slot < 0;
    if (slot < 0) return;
    const b = spots.bays[slot];
    const last = slot === shelf.length - 1;
    place(t.el, b.x, b.y, at.tall || last ? 116 : 108, at.tall && !last ? 27 : 74);
  });
  spots.keys.forEach(k => place($(k.id), k.x, k.y, k.w, k.h));
  spots.pick.forEach(k => place($(k.id), k.x, k.y, k.w, k.h));
  spots.phosphor.forEach((p, i) => place(document.querySelectorAll(".phosphor")[i], p.x - 7, p.y - 7, 15, 15));
  spots.comms.forEach((c, i) => place(comms[i], c.x, c.y, c.w, c.h));
}

function pressable(el, id, { start, stop } = {}) {
  const press = () => {
    if (state.down === id) return;
    state.down = id;
    sfx.click();
    start?.();
    draw();
  };
  const release = () => {
    if (state.down !== id) return;
    state.down = null;
    stop?.();
    draw();
  };
  el.addEventListener("pointerdown", press);
  for (const e of ["pointerup", "pointerleave", "pointercancel", "blur", "keyup"]) el.addEventListener(e, release);
  el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") press(); });
}
function hoverable(el, set) {
  for (const e of ["pointerenter", "focus"]) el.addEventListener(e, () => { set(true); draw(); });
  for (const e of ["pointerleave", "blur"]) el.addEventListener(e, () => { set(false); draw(); });
}

tapes.forEach((t, i) => {
  t.el.addEventListener("click", () => { if (!swiped) load(i); swiped = false; });
  hoverable(t.el, on => { state.hover = on ? i : state.hover === i ? -1 : state.hover; });
});
bankKeys.forEach((el, n) => pressable(el, `bank${n}`));
let repeat;
scrollKeys.forEach((el, n) => pressable(el, el.id, { // hold to keep going
  start: () => { repeat = setTimeout(function again() { scrollShelf(n ? 1 : -1); repeat = setTimeout(again, 170); }, 420); },
  stop: () => clearTimeout(repeat)
}));

// Sideways on a trackpad, or a swipe. Up and down is left to the page.
let pushed = 0;
$("rig").addEventListener("wheel", e => {
  if (!e.target.closest(".tape") || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || banks[state.bank].tapes.length <= SHELF) return;
  e.preventDefault();
  pushed += e.deltaX;
  if (Math.abs(pushed) < 60) return;
  scrollShelf(Math.sign(pushed));
  pushed = 0;
}, { passive: false });
let swiped = false;
tapes.forEach(t => {
  let from = null;
  t.el.addEventListener("pointerdown", e => { swiped = false; from = e.pointerType === "mouse" ? null : e.clientX; });
  t.el.addEventListener("pointerup", e => {
    const by = from === null ? 0 : from - e.clientX;
    if (Math.abs(by) < 30) return;
    swiped = true; // so letting go doesn't also load the tape
    scrollShelf(Math.sign(by));
  });
});
const winding = v => ({ start: () => { if (state.loaded >= 0 && state.on) state.wind = v; }, stop: () => { state.wind = 0; } });
pressable($("rew"), "rew", winding(-1));
pressable($("ff"), "ff", winding(1));
pressable($("play"), "play");
pressable($("eject"), "eject");
$("eject").addEventListener("click", () => { if (state.loaded >= 0) load(state.loaded); });
$("play").addEventListener("click", e => { if (!state.on) e.preventDefault(); });

pressable($("degauss"), "degauss");
$("degauss").addEventListener("click", () => {
  if (!state.on) return;
  sfx.degauss();
  if (!calm) state.wobble = 1;
});

comms.forEach((el, i) => {
  pressable(el, `comm${i}`);
  hoverable(el, on => { state.comm = on ? i : state.comm === i ? -1 : state.comm; });
});

// Real figures: where it is now, not a textbook average
function aboutPlanet() {
  const p = sky.list[state.planet];
  const [year, day] = ABOUT[p.name];
  return {
    name: p.name,
    facts: [
      p.name === "EARTH" ? "YOU ARE HERE" : `${Math.round(sky.away[state.planet])} LIGHT MIN AWAY`,
      `${p.distance.toFixed(2)} AU FROM SUN`,
      `YEAR ${year}  DAY ${day}`
    ]
  };
}
["planet-back", "planet-on"].forEach((id, n) => {
  pressable($(id), id);
  $(id).addEventListener("click", () => {
    if (!state.on) return;
    state.planet = (state.planet + (n ? 1 : -1) + sky.list.length) % sky.list.length;
    store("sessionStorage", "console-planet", String(state.planet));
    refreshSky();
    const { name, facts } = aboutPlanet();
    say(`${name}. ${facts.join(". ")}`.toLowerCase());
    draw();
  });
});

function setPhosphor(name) {
  state.phosphor = name;
  store("localStorage", "console-phosphor", name);
  document.querySelectorAll(".phosphor").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.phosphor === name)));
}
document.querySelectorAll(".phosphor").forEach(b => b.addEventListener("click", () => {
  setPhosphor(b.dataset.phosphor);
  sfx.click();
  draw();
}));

function setSound(on) {
  state.sound = on;
  sfx.enable(on);
  $("spkr").setAttribute("aria-checked", String(on));
  store("localStorage", "console-sound", on ? "on" : "off");
}
$("spkr").addEventListener("click", () => { setSound(!state.sound); sfx.click(); draw(); });

$("power").addEventListener("click", () => {
  state.on = !state.on;
  $("power").setAttribute("aria-checked", String(state.on));
  sfx.clunk(1.2);
  state.wind = 0;
  if (state.on) {
    state.since = calm ? 99 : 0;
    state.main = calm ? 99 : 0;
    animate();
  }
  draw();
});

function dial(id) {
  const el = $(id);
  let grab = null;
  const set = v => {
    v = Math.max(0, Math.min(100, Math.round(v)));
    if (Math.floor(v / 8) !== Math.floor(state[id] * 100 / 8)) sfx.tick();
    state[id] = v / 100;
    el.setAttribute("aria-valuenow", v);
    draw();
  };
  el.addEventListener("pointerdown", e => { el.setPointerCapture(e.pointerId); grab = { x: e.clientX, y: e.clientY, v: state[id] * 100 }; });
  el.addEventListener("pointermove", e => { if (grab) set(grab.v + (grab.y - e.clientY + e.clientX - grab.x) * 0.7); });
  for (const end of ["pointerup", "pointercancel"]) el.addEventListener(end, () => { grab = null; });
  el.addEventListener("keydown", e => {
    const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20, Home: -100, End: 100 }[e.key];
    if (!by) return;
    e.preventDefault();
    set(state[id] * 100 + by);
  });
}
dial("bright");
dial("lines");

// ==========================================
// SPACE WEATHER (NOAA SWPC: public, no key)
// ==========================================

async function getJSON(path) {
  const res = await fetch(`https://services.swpc.noaa.gov/${path}`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}
const number = v => (v == null || v === "" || !Number.isFinite(+v) ? null : +v);

async function readWeather() {
  const [w, k, f] = await Promise.allSettled([
    getJSON("products/summary/solar-wind-speed.json"),
    getJSON("json/planetary_k_index_1m.json"),
    getJSON("json/goes/primary/xray-flares-latest.json")
  ]);
  const last = r => (r.status === "fulfilled" && Array.isArray(r.value) ? r.value.at(-1) : null);
  weather.wind = number(last(w)?.proton_speed);
  weather.kp = number(last(k)?.estimated_kp);
  weather.flare = /^[ABCMX]/.test(last(f)?.current_class ?? "") ? last(f).current_class : null;
  weather.at = (last(w) ?? last(f))?.time_tag ?? null;
  weather.tried = true;
}

// ==========================================
// RUNNING
// ==========================================

function fit(again = true) {
  const dpr = window.devicePixelRatio || 1;
  const wide = document.documentElement.clientWidth;
  // stack the panels when side by side would be too small to read
  const next = Math.floor((wide * dpr) / WIDE.w) / dpr < 1.5 ? TALL : WIDE;
  if (next !== at || !stage) {
    at = next;
    rebuild();
  }
  // whole device pixels only, or the grid goes uneven
  const k = Math.max(1, Math.min(Math.floor((wide * dpr) / at.w), at.tall ? Math.round(3 * dpr) : Math.floor((innerHeight * dpr) / 200)));
  $("rig").style.width = `${(at.w * k) / dpr}px`;
  $("rig").style.height = `${(at.h * k) / dpr}px`;
  // the page may just have grown a scrollbar, leaving less room than we measured
  if (again && document.documentElement.clientWidth !== wide) fit(false);
}
addEventListener("resize", () => { fit(); draw(); });

setSound(state.sound);
setPhosphor(state.phosphor);
setLoaded(state.loaded);
fit();
draw();
readWeather().then(draw);
setInterval(readWeather, 5 * 60000);
setInterval(refreshSky, 10 * 60000);

// Tubes run at the screen's own refresh rate, on a real clock: anything that grows
// or crosses the picture shows up every uneven frame.
let clock = performance.now();
function pass(now) { // both loops keep the same time
  const dt = Math.max(0, Math.min(0.1, (now - clock) / 1000));
  clock = now;
  state.since += dt;
  return dt;
}
let animating = false;
function animate() {
  if (animating || calm) return;
  animating = true;
  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    if (!state.on) {
      animating = false;
      return;
    }
    if (now - last > 12) { // no need to go past 80 or so a second
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      pass(now);
      const picture = state.main < tube.BOOT_TIME;
      const small = state.since < tube.MONO_WARM;
      if (picture) {
        state.main += dt;
        if (state.main >= tube.BOOT_TIME) store("sessionStorage", "pixel-booted", "1");
        drawScreen();
      }
      if (small) drawSmall();
      if (!picture || !small) drift();
    }
    requestAnimationFrame(frame);
  });
}

// Everything else moves in 12 steps a second, or 24 while the picture is shaking
if (!calm) {
  let half = false;
  animate();
  setInterval(() => {
    pass(performance.now());
    half = !half;
    if (state.wobble) state.wobble = state.wobble < 0.04 ? 0 : state.wobble * 0.9;
    if (!half) {
      if (state.wobble) drawScreen();
      return;
    }
    beat++;
    [weather.wind === null ? null : (weather.wind - 200) / 800, weather.kp === null ? null : weather.kp / 9].forEach((goal, i) => {
      const n = needles[i];
      n.s = (n.s + ((state.on && state.since > 1 && goal !== null ? goal : -0.05) - n.v) * 0.3) * 0.68;
      n.v += n.s;
    });
    if (state.loaded >= 0 && state.on) {
      if (state.wind) {
        state.reel = (state.reel + (state.wind === 1 ? 3 : 1)) % 4;
        state.count = (state.count + state.wind * 3 + 1000) % 1000;
      } else if (beat % 2 === 0) {
        state.reel = (state.reel + 1) % 4;
        if (beat % 12 === 0) state.count = (state.count + 1) % 1000;
      }
    }
    if (!state.moving) draw();
  }, 1000 / 24);
} else {
  setInterval(() => {
    needles[0].v = state.on && weather.wind !== null ? (weather.wind - 200) / 800 : -0.05;
    needles[1].v = state.on && weather.kp !== null ? weather.kp / 9 : -0.05;
    draw();
  }, 1000);
}
