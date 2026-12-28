// The handheld: buttons, screen and casing. The game itself starts in game.js.
import { Layer, K, NONE, palette, shade } from "../console/pixel-kit.js";
import * as part from "../console/pixel-parts.js";
import * as sound from "./music.js";
import { VIEW, create } from "./game.js";

const $ = id => document.getElementById(id);
const store = (key, value) => {
  try { return value === undefined ? localStorage.getItem(key) : localStorage.setItem(key, value); } catch { return null; }
};
const desktop = matchMedia("(hover: hover) and (pointer: fine)").matches;

// ==========================================
// INPUT
// ==========================================

const BUTTONS = ["up", "down", "left", "right", "a", "b"];
const MAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Enter: "a", KeyZ: "a", Space: "a", KeyX: "b", Escape: "b", Backspace: "b"
};
const down = Object.fromEntries(BUTTONS.map(b => [b, false]));
const input = { held: Object.fromEntries(BUTTONS.map(b => [b, 0])), pressed: { ...down } }; // held counts frames
const set = (b, on) => {
  if (on && !down[b]) { input.pressed[b] = true; sound.unlock(); }
  down[b] = on;
};
const letGo = () => BUTTONS.forEach(b => { down[b] = false; });

addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(Enter|Space)$/.test(e.code) && document.activeElement?.closest("button, a")) return;
  if (e.code === "KeyM" && !e.repeat) setSound(!soundOn);
  if (!MAP[e.code]) return;
  e.preventDefault();
  if (!e.repeat) set(MAP[e.code], true);
});
addEventListener("keyup", e => { if (MAP[e.code]) set(MAP[e.code], false); });

let soundOn = store("console-sound") !== "off";
function setSound(on) {
  soundOn = on;
  sound.enable(on);
  $("sound").setAttribute("aria-checked", String(on));
  store("console-sound", on ? "on" : "off");
}
sound.tuneful(store("slime-tunes") !== "off");

// ==========================================
// THE CASING: wide with a grip each side, or tall with the buttons below
// ==========================================

const WIDE = {
  w: 372, h: 188, screen: [66, 6], pad: [33, 100], a: [352, 86], b: [326, 104], exit: [12, 151, 42, 20], sound: [318, 151, 42, 20], tape: [12, 18], grille: [320, 20]
};
const TALL = {
  w: 246, h: 352, screen: [3, 10], pad: [56, 262], a: [212, 246], b: [174, 266], exit: [74, 326, 46, 20], sound: [126, 326, 46, 20], tape: [102, 198], grille: [186, 200]
};
let at, casing, stage, inside, image, out;
const canvas = $("picture");
const ctx = canvas.getContext("2d");

function makeCasing() {
  const L = new Layer(at.w, at.h);
  part.resetWear();
  part.plate(L, 0, 0, at.w, at.h, "T", { screws: false, r: at === WIDE ? 14 : 10 });
  const [sx, sy] = at.screen;
  part.tubeFrame(L, sx, sy, VIEW.w, VIEW.h);
  const stripe = (x, y, w, h) => [K.O2, K.O3, K.Y1].forEach((c, i) => (w > h ? L.rect(x, y + i, w, 1, c) : L.rect(x + i, y, 1, h, c)));
  if (at === TALL) stripe(0, 192, at.w, 3);

  // where the pad sits
  const [px, py] = at.pad;
  L.disc(px, py, 27, K.T0);
  L.disc(px, py, 26, (x, y) => shade([K.T0, K.T1, K.T2], 0.25 + (x - px + y - py) / 90, x, y, 2));
  // a tape in a little window, so it doesn't feel left out
  const [tx, ty] = at.tape;
  part.recess(L, tx, ty, 42, 20, K.T2);
  // speaker
  const [gx, gy] = at.grille;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9 - (j & 1); i++) { L.set(gx + i * 4 + (j & 1) * 2, gy + j * 4, K.C0); L.set(gx + i * 4 + (j & 1) * 2 + 1, gy + j * 4 + 1, K.T3); }
  const brand = at === WIDE ? [33, 46] : [123, 224];
  part.centred(L, ...brand, "1101 POCKET", K.P6, K.T0);
  for (const [p, name] of [[at.a, desktop ? "Z" : "A"], [at.b, desktop ? "X" : "B"]]) part.centred(L, p[0], p[1] + 15, name, K.P6, K.T0);
  return L;
}

function resizeTo(layout) {
  if (at === layout) return;
  at = layout;
  canvas.width = at.w;
  canvas.height = at.h;
  image = ctx.createImageData(at.w, at.h);
  out = new Uint32Array(image.data.buffer);
  stage = new Layer(at.w, at.h);
  casing = makeCasing();
  const [px, py] = at.pad;
  place("stick", px - 30, py - 30, 61, 61);
  place("a", at.a[0] - 14, at.a[1] - 14, 29, 29);
  place("b", at.b[0] - 14, at.b[1] - 14, 29, 29);
  place("exit", ...at.exit);
  place("sound", ...at.sound);
}
function place(id, x, y, w, h) {
  Object.assign($(id).style, { left: `${x / at.w * 100}%`, top: `${y / at.h * 100}%`, width: `${w / at.w * 100}%`, height: `${h / at.h * 100}%` });
}

const view = new Layer(VIEW.w, VIEW.h);
let keyDown = null;
let ticks = 0;

function draw() {
  game.draw(view);
  stage.px.set(casing.px);
  stage.blit(view, ...at.screen);
  part.glass(stage, ...at.screen, VIEW.w, VIEW.h, inside);

  // the pad rocks towards whatever's pressed
  const [px, py] = at.pad;
  const [dx, dy] = [(down.right ? 1 : 0) - (down.left ? 1 : 0), (down.down ? 1 : 0) - (down.up ? 1 : 0)];
  const arm = (x, y, w, h, c) => stage.round(x, y, w, h, 2, c);
  arm(px - 21, py - 7, 43, 17, K.C0); arm(px - 7, py - 21, 15, 45, K.C0);
  const face = (x, y) => shade([K.C1, K.C2, K.C3, K.C4], 0.6 - (x - px + y - py) / 90 - (dx * (x - px) + dy * (y - py)) / 60, x, y, 2);
  arm(px - 20, py - 7 + (dx || dy ? 1 : 0), 41, 14, face); arm(px - 6, py - 20 + (dx || dy ? 1 : 0), 13, 42, face);
  for (const [i, j] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) for (let n = 0; n < 4; n++) for (let q = -n; q <= n; q++) stage.set(px + i * (17 - n) + (i ? 0 : q), py + j * (17 - n) + (j ? 0 : q), (i === dx && i) || (j === dy && j) ? K.Y2 : K.C0);

  part.push(stage, ...at.a, 10, down.a, "O");
  part.push(stage, ...at.b, 10, down.b, "A");
  part.key(stage, ...at.exit, { down: keyDown === "exit", name: "EJECT" });
  part.key(stage, ...at.sound, { down: keyDown === "sound" || !soundOn, name: "SOUND" });
  const [tx, ty] = at.tape;
  stage.rect(tx + 10, ty + 5, 22, 10, K.N0);
  part.hub(stage, tx + 10, ty + 10, (ticks >> 3) % 4);
  part.hub(stage, tx + 31, ty + 10, (ticks >> 3) % 4);
  for (let n = 0; n < out.length; n++) out[n] = stage.px[n] === NONE ? 0 : palette[stage.px[n]];
  ctx.putImageData(image, 0, 0);
}

// ==========================================
// TOUCH, AND THE KEYS
// ==========================================

const stick = $("stick");
const steer = e => {
  const r = stick.getBoundingClientRect();
  const dx = (e.clientX - r.left) / r.width - 0.5;
  const dy = (e.clientY - r.top) / r.height - 0.5;
  const pushed = Math.max(Math.abs(dx), Math.abs(dy)) > 0.1;
  const across = Math.abs(dx) > Math.abs(dy);
  set("left", pushed && across && dx < 0);
  set("right", pushed && across && dx > 0);
  set("up", pushed && !across && dy < 0);
  set("down", pushed && !across && dy > 0);
};
stick.addEventListener("pointerdown", e => { stick.setPointerCapture(e.pointerId); steer(e); });
stick.addEventListener("pointermove", e => { if (stick.hasPointerCapture(e.pointerId)) steer(e); });
for (const end of ["pointerup", "pointercancel"]) stick.addEventListener(end, () => ["up", "down", "left", "right"].forEach(d => set(d, false)));
for (const id of ["a", "b"]) {
  const el = $(id);
  el.addEventListener("pointerdown", e => { e.preventDefault(); set(id, true); });
  for (const end of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(end, () => set(id, false));
  el.addEventListener("click", e => { if (e.detail === 0) { input.pressed[id] = true; sound.unlock(); } }); // from the keyboard
}
for (const id of ["exit", "sound"]) {
  $(id).addEventListener("pointerdown", () => { keyDown = id; });
  for (const end of ["pointerup", "pointerleave", "pointercancel"]) $(id).addEventListener(end, () => { keyDown = null; });
}
$("sound").addEventListener("click", e => { setSound(!soundOn); sound.unlock(); e.currentTarget.blur(); });

// ==========================================
// GO
// ==========================================

const speaker = { ...sound, tuneful(v) { if (v !== undefined) store("slime-tunes", v ? "on" : "off"); return sound.tuneful(v); } };
const game = create({ sound: speaker, store });
game.desktop = desktop;
setSound(soundOn);

addEventListener("blur", letGo);
addEventListener("pagehide", () => game.save());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { letGo(); game.save(); }
  sound.enable(soundOn && !document.hidden);
});

function fit() {
  const dpr = window.devicePixelRatio || 1;
  const w = document.documentElement.clientWidth * dpr;
  const h = innerHeight * dpr;
  resizeTo(w > h * 1.05 ? WIDE : TALL);
  const k = Math.max(1, Math.floor(Math.min(w / at.w, h / at.h)));
  $("rig").style.width = `${at.w * k / dpr}px`;
  $("rig").style.height = `${at.h * k / dpr}px`;
}
inside = part.tubeMask(VIEW.w, VIEW.h, 60);
addEventListener("resize", fit);
fit();
game.home();

let spoken = null;
let last = performance.now();
let owed = 0;
requestAnimationFrame(function frame(now) {
  owed += Math.min(100, now - last);
  last = now;
  let moved = false;
  for (; owed >= 1000 / 60; owed -= 1000 / 60) {
    ticks++;
    for (const b of BUTTONS) input.held[b] = down[b] ? input.held[b] + 1 : 0;
    game.update(input);
    for (const b of BUTTONS) input.pressed[b] = false;
    moved = true;
  }
  if (moved) draw();
  if (game.task !== spoken) { // read speech out to anyone listening rather than looking
    spoken = game.task;
    if (spoken?.pages) $("status").textContent = `${spoken.who ? `${spoken.who}: ` : ""}${spoken.pages.flat().join(" ")}`;
  }
  requestAnimationFrame(frame);
});
