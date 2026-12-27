// Build your own: drag parts onto a faceplate, then switch it on.
import { K, Layer, NONE, palette } from "../console/pixel-kit.js";
import * as part from "../console/pixel-parts.js";
import { Stage, FULL, calm } from "./stage.js";
import { PARTS, clean, newLive, run, hit, press, turn, operate, drawItems } from "./parts.js";
import * as sfx from "../console/sound.js";

const W = FULL;
const H = 124;
const MOST = 60;
const PLATES = { putty: "P", charcoal: "C", orange: "O", teal: "T" };
const $ = id => document.getElementById(id);

const EXAMPLE = {
  plate: "putty",
  parts: [
    { type: "dymo", x: 14, y: 13, text: "WEATHER MACHINE" }, { type: "rocker", x: 152, y: 12 }, { type: "lamp", x: 136, y: 15, colour: "green" },
    { type: "scope", x: 13, y: 33, shows: "wave" }, { type: "meter", x: 82, y: 36 }, { type: "knob", x: 142, y: 34, size: "large" },
    { type: "label", x: 91, y: 80, text: "DRIZZLE" }, { type: "label", x: 147, y: 73, text: "GUSTS" },
    { type: "key", x: 14, y: 90, text: "RAIN" }, { type: "key", x: 49, y: 90, text: "SUN", tone: "orange" }, { type: "stripe", x: 84, y: 98, length: "short" }, { type: "push", x: 148, y: 88 }
  ]
};

let plate = "putty";
let items = [];     // [{ part, live }]
let chosen = -1;
let using = false;
let guides = [];
let past = [];      // for undo

const snapshot = () => JSON.stringify({ plate, parts: items.map(i => i.part) });
function adopt(data) {
  plate = Object.hasOwn(PLATES, data?.plate) ? data.plate : "putty";
  items = (Array.isArray(data?.parts) ? data.parts : []).slice(0, MOST).map(clean).filter(Boolean).map(p => ({ part: keepIn(p), live: newLive() }));
  chosen = -1;
}
function keepIn(p) {
  const [w, h] = PARTS[p.type].size(p);
  p.x = Math.max(2, Math.min(W - w - 2, p.x));
  p.y = Math.max(2, Math.min(H - h - 2, p.y));
  return p;
}

// ---------- drawing ----------

let base = null; // the bare plate, kept so its scuffs don't shimmer
function bare() {
  if (base?.name === plate) return base;
  base = new Layer(W, H);
  base.name = plate;
  part.resetWear();
  part.plate(base, 0, 0, W, H, PLATES[plate]);
  return base;
}

const stage = new Stage($("panel"), W, H, L => {
  L.blit(bare(), 0, 0);
  run(items, 1 / 12);
  drawItems(L, items);
  if (using) return;
  const it = items[chosen];
  if (it) {
    const [w, h] = PARTS[it.part.type].size(it.part);
    const [x, y] = [it.part.x - 2, it.part.y - 2];
    const dash = (i, j) => ((i + j) % 4 < 2 ? K.P6 : K.C0);
    L.each(x, y, w + 4, 1, dash);
    L.each(x, y + h + 3, w + 4, 1, dash);
    L.each(x, y, 1, h + 4, dash);
    L.each(x + w + 3, y, 1, h + 4, dash);
  }
  for (const g of guides) g.x !== undefined ? L.each(g.x, 0, 1, H, (i, j) => (j % 3 ? K.O3 : undefined)) : L.each(0, g.y, W, 1, i => (i % 3 ? K.O3 : undefined));
}, 12);

// ---------- changing things ----------

function changed() {
  try { localStorage.setItem("workshop-panel", snapshot()); } catch { /* not saved */ }
  $("undo").disabled = !past.length;
  $("count").textContent = `${items.length} of ${MOST} parts`;
  stage.redraw();
}
function edit(fn) {
  past.push(snapshot());
  if (past.length > 80) past.shift();
  fn();
  changed();
}
function choose(n) {
  chosen = n;
  inspect();
  stage.redraw();
}

function add(type) {
  if (items.length >= MOST) return;
  setUsing(false);
  const p = clean({ type, ...PARTS[type].start });
  const [w, h] = PARTS[type].size(p);
  // nearest clear spot to the middle, or the middle if it's full
  const free = (x, y) => items.every(({ part: q }) => {
    const [a, b] = PARTS[q.type].size(q);
    return x + w + 2 < q.x || q.x + a + 2 < x || y + h + 2 < q.y || q.y + b + 2 < y;
  });
  let best = null;
  for (let y = 10; y + h <= H - 10; y += 3) {
    for (let x = 12; x + w <= W - 12; x += 3) {
      const d = Math.hypot(x + w / 2 - W / 2, y + h / 2 - H / 2);
      if ((!best || d < best.d) && free(x, y)) best = { x, y, d };
    }
  }
  Object.assign(p, best ? { x: best.x, y: best.y } : { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2) });
  edit(() => items.push({ part: p, live: newLive() }));
  sfx.click();
  choose(items.length - 1);
}
function remove() {
  if (chosen < 0) return;
  edit(() => items.splice(chosen, 1));
  sfx.click();
  choose(-1);
}

// Settings for the chosen part, built from its catalogue entry
function inspect() {
  const box = $("inspector");
  const it = items[chosen];
  box.replaceChildren();
  if (!it || using) {
    box.innerHTML = `<p class="hint">${using ? "It's live. Every lamp, screen and meter answers to the nearest switch or knob." : "Pick a part on the panel to change it, or add one from the list."}</p>`;
    return;
  }
  const def = PARTS[it.part.type];
  const title = document.createElement("strong");
  title.textContent = def.name;
  box.append(title);
  const field = (name, control) => {
    const label = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = name;
    label.append(span, control);
    box.append(label);
  };
  for (const k of ["text", "title"]) {
    if (!def[k]) continue;
    const input = document.createElement("input");
    input.value = it.part[k];
    input.maxLength = def[k];
    input.spellcheck = false;
    let before = null;
    input.addEventListener("focus", () => { before = snapshot(); });
    input.addEventListener("input", () => {
      Object.assign(it.part, keepIn(clean({ ...it.part, [k]: input.value })));
      if (before) { past.push(before); before = null; } // one undo step per visit
      changed();
    });
    field(k, input);
  }
  for (const [k, choices] of Object.entries(def.options)) {
    const select = document.createElement("select");
    choices.forEach(c => select.add(new Option(c, c, false, it.part[k] === c)));
    select.addEventListener("change", () => edit(() => Object.assign(it.part, keepIn({ ...it.part, [k]: select.value }))));
    field(k, select);
  }
  const row = document.createElement("div");
  row.className = "row";
  const act = (name, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    b.addEventListener("click", fn);
    row.append(b);
  };
  act("Copy", () => {
    if (items.length >= MOST) return;
    edit(() => items.push({ part: keepIn({ ...it.part, x: it.part.x + 6, y: it.part.y + 6 }), live: newLive() }));
    choose(items.length - 1);
  });
  act("To front", () => { edit(() => items.push(...items.splice(chosen, 1))); choose(items.length - 1); });
  act("Remove", remove);
  box.append(row);
}

// ---------- dragging ----------

// Line up with other parts' edges and middles, and the middle of the panel
function snap(p, w, h) {
  guides = [];
  for (const [axis, size, full] of [["x", w, W], ["y", h, H]]) {
    const lines = [Math.floor(full / 2)];
    for (const { part: q } of items) {
      if (q === p) continue;
      const s = PARTS[q.type].size(q)[axis === "x" ? 0 : 1];
      lines.push(q[axis], q[axis] + Math.floor(s / 2), q[axis] + s);
    }
    let best = null;
    for (const line of lines) {
      for (const own of [0, Math.floor(size / 2), size]) {
        const off = line - (p[axis] + own);
        if (Math.abs(off) <= 2 && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, line };
      }
    }
    if (best) {
      p[axis] += best.off;
      guides.push({ [axis]: best.line });
    }
  }
}

let drag = null;
const canvas = stage.canvas;
canvas.addEventListener("pointerdown", e => {
  if (using) return;
  const [x, y] = stage.at(e);
  const n = hit(items, x, y);
  choose(n);
  if (n < 0) return;
  const p = items[n].part;
  drag = { p, dx: x - p.x, dy: y - p.y, before: snapshot(), moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", e => {
  if (using) return;
  const [x, y] = stage.at(e);
  if (!drag) {
    canvas.style.cursor = hit(items, x, y) >= 0 ? "grab" : "";
    return;
  }
  canvas.style.cursor = "grabbing";
  const { p } = drag;
  const [w, h] = PARTS[p.type].size(p);
  p.x = Math.round(x - drag.dx);
  p.y = Math.round(y - drag.dy);
  if (!e.altKey) snap(p, w, h);
  keepIn(p);
  drag.moved = true;
  stage.redraw();
});
for (const end of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(end, () => {
    if (drag?.moved) { past.push(drag.before); sfx.tick(); changed(); }
    drag = null;
    guides = [];
    stage.redraw();
  });
}
canvas.addEventListener("keydown", e => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const it = items[chosen];
  if (e.key === "[" || e.key === "]") {
    if (items.length) choose((chosen + (e.key === "]" ? 1 : -1) + items.length) % items.length);
  } else if (using && it) {
    if (step) turn(it, (step[0] - step[1]) * 0.05);
    else if ((e.key === "Enter" || e.key === " ") && !e.repeat) press(it);
    else return;
  } else if (step && it) {
    const far = e.shiftKey ? 8 : 1;
    edit(() => { it.part.x += step[0] * far; it.part.y += step[1] * far; keepIn(it.part); });
  } else if (e.key === "Delete" || e.key === "Backspace") remove();
  else return;
  e.preventDefault();
  stage.redraw();
});
canvas.addEventListener("keyup", () => { if (items[chosen]) items[chosen].live.down = false; });
operate(stage, () => items, () => using);

// ---------- buttons ----------

function setUsing(on) {
  if (using === on) return;
  using = on;
  $("power").setAttribute("aria-pressed", String(on));
  $("power").textContent = on ? "Back to editing" : "Switch it on";
  sfx.clunk(1);
  inspect();
  stage.redraw();
}
$("power").addEventListener("click", () => setUsing(!using));

$("undo").addEventListener("click", () => {
  if (!past.length) return;
  adopt(JSON.parse(past.pop()));
  $("plate").value = plate;
  choose(-1);
  changed();
});
$("clear").addEventListener("click", () => { edit(() => { items = []; }); choose(-1); });
$("plate").addEventListener("change", () => edit(() => { plate = $("plate").value; }));
Object.keys(PLATES).forEach(p => $("plate").add(new Option(p, p)));

// Pack shelves of random parts, each one centred, so it always comes out usable
const WORDS = ["GAIN", "DRIFT", "PULSE", "ECHO", "FLUX", "TILT", "WARP", "HUM", "TIDE", "ORBIT", "STATIC", "BLOOM"];
const NAMES = ["CLOUD ENGINE", "MOON TUNER", "NOISE FARM", "TIDE CLOCK", "DREAM MIXER", "GHOST RADIO", "RUST ORGAN", "STAR COUNTER"];
const any = list => list[Math.floor(Math.random() * list.length)];
function surprise() {
  const pick = type => {
    const def = PARTS[type];
    const raw = { type, ...def.start };
    for (const [k, v] of Object.entries(def.options)) raw[k] = any(v);
    if (def.text) raw.text = any(WORDS);
    return clean(raw);
  };
  const next = Object.keys(PLATES)[Math.floor(Math.random() * 4)];
  const shelves = [[clean({ type: "dymo", text: any(NAMES) }), pick("lamp"), pick("lamp"), pick("rocker")]];
  shelves.push([any(["scope", "meter"]), any(["meter", "scope", "grille"]), "knob", any(["grille", "knob"])].map(pick));
  shelves.push([..."....."].map(() => pick(any(["key", "key", "push", "toggle", "knob", "lamp", "label"]))));
  const parts = [];
  let y = 11;
  for (const shelf of shelves) {
    let wide = 0;
    const kept = shelf.filter(p => { const w = PARTS[p.type].size(p)[0] + 7; if (wide + w > W - 22) return false; wide += w; return true; });
    const tall = Math.max(...kept.map(p => PARTS[p.type].size(p)[1]));
    if (y + tall > H - 9) break;
    const gap = Math.min(18, Math.floor((W - 24 - wide + 7 * kept.length) / kept.length));
    let x = Math.floor((W - (wide - 7 * kept.length + gap * (kept.length - 1))) / 2);
    for (const p of kept) {
      const [w, h] = PARTS[p.type].size(p);
      if (p.type === "label") p.ink = next === "putty" ? "dark" : "light";
      parts.push({ ...p, x, y: y + Math.floor((tall - h) / 2) });
      x += w + gap;
    }
    y += tall + 9;
  }
  edit(() => adopt({ plate: next, parts }));
  $("plate").value = plate;
  choose(-1);
  sfx.clunk(0.8);
}
$("surprise").addEventListener("click", surprise);

for (const [type, def] of Object.entries(PARTS)) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = def.name;
  b.addEventListener("click", () => add(type));
  $("tray").append(b);
}

$("save").addEventListener("click", () => {
  const L = new Layer(W, H);
  L.blit(bare(), 0, 0);
  drawItems(L, items);
  const by = 6; // big enough to post, still whole pixels
  const c = document.createElement("canvas");
  c.width = W * by;
  c.height = H * by;
  const x = c.getContext("2d");
  const image = x.createImageData(c.width, c.height);
  const out = new Uint32Array(image.data.buffer);
  for (let n = 0; n < out.length; n++) {
    const v = L.px[Math.floor(n / c.width / by) * W + Math.floor((n % c.width) / by)];
    out[n] = v === NONE ? 0 : palette[v];
  }
  x.putImageData(image, 0, 0);
  const a = document.createElement("a");
  a.download = "my-machine.png";
  a.href = c.toDataURL("image/png");
  a.click();
  tell("Saved as my-machine.png");
});

// The whole panel travels in the link itself; nothing is stored anywhere.
const pack = s => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unpack = s => atob(s.replace(/-/g, "+").replace(/_/g, "/"));
$("share").addEventListener("click", async () => {
  const url = `${location.href.split("#")[0]}#panel=${pack(snapshot())}`;
  try {
    await navigator.clipboard.writeText(url);
    tell("Link copied. It holds the whole panel.");
  } catch {
    $("link").hidden = false;
    $("link").value = url;
    $("link").select();
    tell("Copy the link from the box.");
  }
});
let quiet;
function tell(text) {
  $("told").textContent = text;
  clearTimeout(quiet);
  quiet = setTimeout(() => { $("told").textContent = ""; }, 5000);
}

function open() {
  const linked = location.hash.match(/^#panel=([\w-]+)$/)?.[1];
  for (const read of [() => linked && JSON.parse(unpack(linked)), () => JSON.parse(localStorage.getItem("workshop-panel")), () => EXAMPLE]) {
    try {
      const data = read();
      if (data?.parts) return adopt(data);
    } catch { /* broken link or no storage: try the next */ }
  }
}
open();
$("plate").value = plate;
if (location.hash.startsWith("#panel=")) $("build").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
addEventListener("hashchange", () => { if (location.hash.startsWith("#panel=")) { open(); choose(-1); changed(); } });
inspect();
changed();
