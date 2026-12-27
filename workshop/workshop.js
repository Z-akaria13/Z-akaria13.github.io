// The live figures. Each one calls the same drawing code as the front page.
import { K, RAMPS, ramp, palette, lighter, darker, shade, threshold, quantise, Layer } from "../console/pixel-kit.js";
import * as part from "../console/pixel-parts.js";
import { renderMtnWindThumb } from "../MTNWIND_Postcard.js";
import * as sfx from "../console/sound.js";
import { Stage, FULL, letter, calm } from "./stage.js";
import { PARTS, clean, newLive, run, press, turn, operate, drawItems } from "./parts.js";
import "./builder.js";

const $ = id => document.getElementById(id);
try { sfx.enable(localStorage.getItem("console-sound") !== "off"); } catch { /* sound stays on */ }

document.querySelectorAll("[data-letter]").forEach(h => letter(h, +h.dataset.letter));

function choices(box, names, on, pick) {
  const buttons = names.map(name => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    b.addEventListener("click", () => { pick(name); sync(); sfx.click(); });
    box.append(b);
    return b;
  });
  const sync = () => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(on(names[i]))));
  sync();
}

// ==========================================
// NINE PASSES
// ==========================================

const NOTES = [
  "Block in the shape.",
  "A dark seam round the edge, with the corners knocked off.",
  "Shade it: lighter at the top, darker at the bottom.",
  "Catch the light along the top and left edges.",
  "Speckle the plastic, scuff the bottom edge, add a screw or two.",
  "Cut the window and sink it, dark at the top where the edge casts a shadow.",
  "Keys, a counter and lamps.",
  "Drop a tape in.",
  "Smoked glass: the same pixels, each moved one step up its ramp."
];
let pass = 1;
let touched = false;
const tape = part.drawCassette({ art: "shop", title: "Machine Shop", number: "03" });
const deck = new Stage($("passes"), FULL, 140, (L, t) => {
  if (!touched && !calm) {
    const auto = Math.min(9, 1 + Math.floor((t / 1.5) % 11));
    if (auto !== pass) setPass(auto);
  }
  part.resetWear();
  part.plate(L, 0, 0, FULL, 140, "P", { screws: false, upTo: pass });
  if (pass >= 5) { part.screw(L, 179, 6, true); part.screw(L, 179, 91, false); }
  if (pass >= 6) {
    part.plate(L, 6, 4, 134, 92, "C", { screws: false, r: 5 });
    part.recess(L, 11, 9, 124, 82, K.C4);
    part.spindles(L, 15, 13);
  }
  if (pass >= 7) {
    part.recess(L, 9, 99, 168, 34, K.P6);
    ["rew", "play", "ff", "eject"].forEach((id, i) => part.key(L, 11 + i * 41, 101, 40, 31, { hot: id === "play", icon: id, name: id.toUpperCase() }));
    part.recess(L, 144, 15, 32, 13, K.P6);
    L.text(148, 18, "110", K.P6);
    part.lamp(L, 160, 44, "amber", pass >= 8);
    part.lamp(L, 160, 68, "green", pass >= 8);
    part.centred(L, 160, 52, "LOADED", K.P0, K.P6);
    part.centred(L, 160, 76, "READY", K.P0, K.P6);
  }
  if (pass >= 8) { L.blit(tape, 15, 13); part.hubs(L, 15, 13, Math.floor(t * 6) % 4); }
  if (pass >= 9) {
    L.tone(11, 9, 100, 82, lighter, (i, j) => {
      const k = i - 11 + (j - 9) * 0.7;
      return ((k > 22 && k < 42) || (k > 48 && k < 54)) && threshold(i, j) < 0.38;
    });
  }
}, 12);
function setPass(n) {
  pass = n;
  $("pass").value = n;
  $("pass-note").textContent = `${n}. ${NOTES[n - 1]}`;
}
setPass(calm ? 9 : 1);
$("pass").addEventListener("input", () => { touched = true; setPass(+$("pass").value); sfx.tick(); deck.redraw(); });

// ==========================================
// COLOUR
// ==========================================

$("colours").textContent = palette.length;
const rgb = c => [c & 255, c >> 8 & 255, c >> 16 & 255];
const pack = v => { const [r, g, b] = v.map(n => Math.max(0, Math.min(255, Math.round(n)))); return (255 << 24 | b << 16 | g << 8 | r) >>> 0; };
const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;

const plain = [...palette];
for (const ids of Object.values(ramp)) { // one hue per ramp, only lighter or darker
  const mid = rgb(palette[ids[Math.floor(ids.length / 2)]]);
  for (const id of ids) plain[id] = pack(mid.map(n => (n * light(rgb(palette[id]))) / light(mid)));
}
const bright = new Set([K.G3, K.G4, K.O3, K.O4, K.Y1, K.Y2, K.A3, K.A4]); // things that glow keep glowing
const night = palette.map((c, i) => (bright.has(i) ? c : pack(rgb(c).map((n, k) => n * [0.3, 0.38, 0.68][k] + [4, 6, 18][k]))));
const greens = [[15, 40, 25], [48, 98, 48], [139, 172, 60], [205, 220, 130]];
const four = palette.map(c => pack(greens[Math.min(3, Math.floor(light(rgb(c)) / 62))]));
const PALETTES = { "As drawn": palette, "Plain shadows": plain, Night: night, "Four greens": four };

const sample = part.drawCassette({ art: "stripe", title: "Any Colour", number: "A" });
const colour = new Stage($("colour"), FULL, 148, L => {
  part.resetWear();
  part.plate(L, 0, 0, FULL, 92, "P");
  part.recess(L, 13, 7, 122, 78, K.P6);
  L.blit(sample, 16, 9);
  part.knob(L, 160, 22, 10, 0.7);
  part.lamp(L, 152, 45, "green", true);
  part.lamp(L, 168, 45, "red", true);
  part.key(L, 144, 58, 32, 22, { hot: true, name: "GO" });
  let x = 0;
  let y = 98;
  for (const name of Object.keys(RAMPS)) {
    const w = ramp[name].length * 9;
    if (x + w > FULL) { x = 0; y += 13; }
    ramp[name].forEach((id, i) => L.rect(x + i * 9, y, 9, 9, id));
    x += w + 6;
  }
});
let chosenPalette = "As drawn";
choices($("palettes"), Object.keys(PALETTES), n => n === chosenPalette, n => { chosenPalette = n; colour.palette = PALETTES[n]; colour.redraw(); });

// ==========================================
// DITHERING
// ==========================================

const dither = new Stage($("dither"), FULL, 92, L => {
  const mix = +$("mix").value / 100;
  const crisp = 2 ** (+$("crisp").value / 2) * 0.9;
  L.rect(0, 0, FULL, 92, K.C1);
  for (let j = 0; j < 4; j++) { // the grid itself, blown up
    for (let i = 0; i < 4; i++) {
      const on = threshold(i, j) < mix;
      L.rect(6 + i * 11, 6 + j * 11, 10, 10, on ? K.O3 : K.C3);
      L.rect(6 + i * 11, 6 + j * 11, 10, 1, on ? K.O4 : K.C4);
    }
  }
  L.each(6, 54, 43, 32, (i, j) => (threshold(i, j) < mix ? K.O3 : K.O1)); // and what it does
  L.each(56, 6, 124, 22, (i, j) => shade(ramp.P, (i - 56) / 124, i, j, crisp));
  L.disc(118, 60, 26, (i, j) => shade(ramp.C, 0.62 - (i - 118 + (j - 60) * 1.2) / 74, i, j, crisp));
}, 0);
["mix", "crisp"].forEach(id => $(id).addEventListener("input", () => dither.redraw()));

// ==========================================
// ONE LIGHT
// ==========================================

let sun = null; // the pointer, while it's over the figure
const lit = new Stage($("light"), FULL, 104, L => {
  part.resetWear();
  part.plate(L, 0, 0, FULL, 104, "C");
  const a = (+$("lamp-angle").value * Math.PI) / 180;
  const [sx, sy] = sun ?? [92 + Math.cos(a) * 84, 52 + Math.sin(a) * 44];
  const toward = (x, y) => { const v = [sx - x, sy - y, 42]; const m = Math.hypot(...v); return v.map(n => n / m); };

  // ball: how squarely does this point face the light?
  const [bx, by, r] = [56, 52, 29];
  const [lx, ly, lz] = toward(bx, by);
  L.disc(Math.round(bx - lx * 11), Math.round(by - ly * 11), r, (i, j, now) => (threshold(i, j) < 0.7 ? darker[now] : undefined));
  L.disc(bx, by, r, K.P0);
  L.disc(bx, by, r - 1, (i, j) => {
    const nx = (i - bx) / r;
    const ny = (j - by) / r;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    return shade(ramp.O, 0.1 + 0.95 * Math.max(0, nx * lx + ny * ly + nz * lz), i, j, 2.2);
  });

  // key: each edge is either facing the light or not
  const [kx, ky, kw, kh] = [112, 30, 56, 42];
  const [mx, my] = toward(kx + kw / 2, ky + kh / 2);
  L.tone(kx - Math.round(mx * 7), ky - Math.round(my * 7), kw, kh, darker, (i, j) => threshold(i, j) < 0.8);
  L.round(kx, ky, kw, kh, 3, K.P0);
  const face = (v, x, y) => shade([K.P2, K.P3, K.P4, K.P5, K.P6], 0.5 + v * 0.5, x, y, 3);
  L.each(kx + 1, ky + 1, kw - 2, kh - 2, (i, j) => {
    const [l, t, e, b] = [i - kx, j - ky, kx + kw - 1 - i, ky + kh - 1 - j];
    const near = Math.min(l, t, e, b);
    if (near >= 5) return shade([K.P3, K.P4, K.P5], 0.55 + (mx * (i - kx - kw / 2)) / kw * 0.8 + (my * (j - ky - kh / 2)) / kh * 0.8, i, j, 3);
    return face(near === t ? -my : near === b ? my : near === l ? -mx : mx, i, j);
  });

  L.disc(Math.round(sx), Math.round(sy), 3, K.Y1);
  L.disc(Math.round(sx), Math.round(sy), 1, K.P6);
});
lit.canvas.addEventListener("pointermove", e => { sun = lit.at(e); lit.redraw(); });
lit.canvas.addEventListener("pointerleave", () => { sun = null; lit.redraw(); });
$("lamp-angle").addEventListener("input", () => { sun = null; lit.redraw(); });

// ==========================================
// IN STEPS
// ==========================================

const steps = new Stage($("steps"), FULL, 58, (L, t) => {
  part.resetWear();
  part.plate(L, 0, 0, FULL, 58, "C", { screws: false });
  const n = Math.floor(t * +$("rate").value);
  for (let i = 0; i < 4; i++) {
    const x = 17 + i * 20;
    if (n % 4 === i && !calm) L.round(x - 9, 14, 19, 19, 3, K.O2);
    part.hub(L, x, 23, i);
    L.label(x - 1, 38, String(i + 1), n % 4 === i && !calm ? K.O3 : K.C5);
  }
  part.hub(L, 104, 23, calm ? 0 : n % 4);
  part.meterFace(L, 126, 9, 50, 36, { steps: 8, red: 0.7, low: "0", high: "10" });
  part.meterNeedle(L, 126, 9, 50, 36, 0.5 + 0.38 * Math.sin((calm ? 1 : n) / +$("rate").value * 1.8), true);
}, 24);
$("rate").addEventListener("input", () => steps.redraw());

// ==========================================
// PICTURES
// ==========================================

const RAMP_NAMES = { Putty: "P", Charcoal: "C", Blue: "B", Pine: "L", Orange: "O", Teal: "T", Violet: "U", Mustard: "Y", Green: "G" };
const use = new Set(["Putty", "Charcoal", "Blue", "Pine", "Orange", "Teal", "Violet"]);
const SIZE = [FULL, 116];
let source = null;
let result = null;
const photo = new Stage($("picture"), ...SIZE, L => {
  if (!source) return L.each(0, 0, ...SIZE, () => (Math.random() < 0.3 ? K.C3 : K.C1)); // tuning in
  result ??= quantise(source, [...use].map(n => RAMP_NAMES[n]), +$("spread").value);
  L.blit(result, 0, 0);
});
const redo = () => { result = null; photo.redraw(); };
function take(image, w, h) { // fill the frame, cropping what's over
  const c = document.createElement("canvas");
  [c.width, c.height] = SIZE;
  const x = c.getContext("2d");
  const k = Math.max(SIZE[0] / w, SIZE[1] / h);
  x.fillStyle = "#1b1924";
  x.fillRect(0, 0, ...SIZE);
  x.imageSmoothingQuality = "high";
  x.drawImage(image, (SIZE[0] - w * k) / 2, (SIZE[1] - h * k) / 2, w * k, h * k);
  source = x.getImageData(0, 0, ...SIZE);
  redo();
}
choices($("ramps"), Object.keys(RAMP_NAMES), n => use.has(n), n => {
  if (use.has(n) && use.size > 1) use.delete(n);
  else use.add(n);
  redo();
});
$("spread").addEventListener("input", redo);
$("photo").addEventListener("change", async () => {
  const [file] = $("photo").files;
  if (!file) return;
  try {
    const image = await createImageBitmap(file);
    take(image, image.width, image.height);
    $("photo-note").textContent = "That's yours. Nothing was uploaded.";
  } catch {
    $("photo-note").textContent = "Couldn't read that one. Try a JPG or PNG.";
  }
});
const full = document.createElement("canvas");
[full.width, full.height] = SIZE.map(n => n * 4);
renderMtnWindThumb(full, 7).then(() => { if (!source) take(full, full.width, full.height); });

// ==========================================
// PARTS BIN
// ==========================================

for (const [type, def] of Object.entries(PARTS)) {
  const p = clean({ type, ...def.start });
  const [w, h] = def.size(p);
  const box = [Math.max(44, w + 18), Math.max(36, h + 16)];
  p.x = Math.floor((box[0] - w) / 2);
  p.y = Math.floor((box[1] - h) / 2);
  const items = [{ part: p, live: newLive() }];
  items[0].live.on = type !== "lamp" || calm;

  const li = document.createElement("li");
  li.innerHTML = `<canvas tabindex="0" role="img" aria-label="${def.name}"></canvas><b>${def.name}</b><code></code>`;
  li.querySelector("code").textContent = def.code;
  $("bin").append(li);

  const moving = ["meter", "scope", "tape"].includes(type);
  part.resetWear();
  const bare = new Layer(...box);
  part.plate(bare, 0, 0, ...box, "P", { screws: false });
  const stage = new Stage(li.querySelector("canvas"), ...box, L => {
    L.blit(bare, 0, 0);
    run(items, 1 / 12);
    drawItems(L, items);
  }, moving ? 12 : 0);
  operate(stage, () => items);
  stage.canvas.addEventListener("keydown", e => {
    const by = { ArrowUp: 0.06, ArrowRight: 0.06, ArrowDown: -0.06, ArrowLeft: -0.06 }[e.key];
    if (by && type === "knob") turn(items[0], by);
    else if ((e.key === "Enter" || e.key === " ") && !e.repeat) press(items[0]);
    else return;
    e.preventDefault();
    stage.redraw();
  });
  stage.canvas.addEventListener("keyup", () => { items[0].live.down = false; stage.redraw(); });
}
