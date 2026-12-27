// The cabinet: menu, input, scores and the hardware around the screen.
// To add a game, write a file like the ones in games/ and list it here. A game
// gets update(input) sixty times a second and draw(layer) after that.
import { Layer, K, NONE, palette, shade, threshold, darker } from "../console/pixel-kit.js";
import * as part from "../console/pixel-parts.js";
import * as sound from "../console/sound.js";
import snake from "./games/snake.js";
import quadris from "./games/quadris.js";
import pong from "./games/pong.js";

const GAMES = [snake, quadris, pong];

const W = 194;
const H = 264;
const SCREEN = { x: 17, y: 41, w: 160, h: 128 };
const STICK = { x: 44, y: 219 };
const A = { x: 157, y: 203 };
const B = { x: 129, y: 213 };
const KEYS = [["menu", "MENU"], ["sound", "SOUND"], ["exit", "EXIT"]].map(([id, name], i) => ({ id, name, x: 65 + i * 36, y: 239, w: 34, h: 14 }));

// With a mouse there's a keyboard: name its keys, and offer the full window
const desktop = matchMedia("(hover: hover) and (pointer: fine)").matches;
const GO = desktop ? "ENTER" : "A";
if (desktop) KEYS.push({ id: "full", name: "FULL", x: 76, y: 189, w: 34, h: 14 });

const $ = id => document.getElementById(id);
const store = (key, value) => {
  try { return value === undefined ? localStorage.getItem(key) : localStorage.setItem(key, value); } catch { return null; }
};
const say = text => { $("status").textContent = text; };

// ==========================================
// INPUT
// ==========================================

const BUTTONS = ["up", "down", "left", "right", "a", "b"];
const MAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Enter: "a", KeyZ: "a", Space: "b", KeyX: "b"
};
const held = Object.fromEntries(BUTTONS.map(b => [b, false]));
const pressed = { ...held };
const set = (b, on) => {
  if (on && !held[b]) pressed[b] = true;
  held[b] = on;
};
const letGo = () => BUTTONS.forEach(b => { held[b] = false; });

addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // let Enter and Space work normally on a focused control
  if (/^(Enter|Space)$/.test(e.code) && document.activeElement?.closest("button, a")) return;
  const b = MAP[e.code];
  if (b) {
    e.preventDefault();
    if (!e.repeat) set(b, true);
  } else if (e.repeat) return;
  else if (e.code === "Escape") game || !big ? toMenu() : setBig(false); // one step back
  else if (e.code === "Backspace") toMenu();
  else if (e.code === "KeyF" && desktop) setBig(!big);
  else if (e.code === "KeyP") pause(!paused);
  else if (e.code === "KeyM") setSound(!soundOn);
});
addEventListener("keyup", e => { if (MAP[e.code]) set(MAP[e.code], false); });

// ==========================================
// THE SCREEN
// ==========================================

let playing = null;   // the game definition
let game = null;      // the running game
let choice = 0;
let paused = false;
let big = false;      // filling the window, no cabinet
let ticks = 0;
let ended = 0;
let record = false;
const view = new Layer(SCREEN.w, SCREEN.h);
const best = g => +(store(`arcade-${g.id}`) ?? 0);

function start(g) {
  playing = g;
  game = g.create({ w: SCREEN.w, h: SCREEN.h, rand: Math.random, sound });
  paused = false;
  ended = 0;
  record = false;
  sound.beep(330, 0.07);
  sound.beep(495, 0.1, 495, 0.06, 0.08);
  say(`${g.name.toLowerCase()} started`);
}
function toMenu() {
  if (playing) sound.beep(300, 0.08, 180);
  playing = game = null;
  paused = false;
}
function pause(on) {
  if (game && !game.over) paused = on;
}

function update() {
  ticks++;
  if (!game) {
    const d = (pressed.down ? 1 : 0) - (pressed.up ? 1 : 0);
    if (d) {
      choice = (choice + d + GAMES.length) % GAMES.length;
      sound.beep(260, 0.03);
      say(GAMES[choice].name.toLowerCase());
    }
    if (pressed.a || pressed.b) start(GAMES[choice]);
  } else if (paused) {
    if (pressed.a || pressed.b) pause(false);
  } else if (game.over) {
    if (!ended++) {
      record = game.score > best(playing);
      if (record) store(`arcade-${playing.id}`, String(game.score));
      if (!game.won) sound.beep(300, 0.5, 60);
      say(`${game.won ? "You win" : "Game over"}. ${game.score}${record ? ", a new best" : ""}. Press ${GO} to play again.`);
    }
    if (ended > 40 && (pressed.a || pressed.b)) start(playing); // a beat, so mashing doesn't skip it
  } else game.update({ held, pressed });
  BUTTONS.forEach(b => { pressed[b] = false; });
}

const middle = (string, y, c) => view.text(Math.floor((SCREEN.w - string.length * 6 + 1) / 2), y, string, c);
const small = (string, y, c) => part.centred(view, SCREEN.w >> 1, y, string, c);

function drawMenu() {
  view.each(0, 0, view.w, view.h, (x, y) => (big ? K.C0 : shade([K.C0, K.C1, K.B0], y / view.h * 0.62, x, y, 1.6)));
  for (let n = 0; n < 26; n++) { // slow stars
    const x = (n * 67 + 13) % view.w;
    const y = (n * 41 + Math.floor(ticks / (6 + n % 5 * 5))) % view.h;
    view.set(x, y, n % 3 ? K.C4 : K.C6);
  }
  small("CHOOSE A GAME", 9, K.C6);
  GAMES.forEach((g, i) => {
    const y = 22 + i * 28;
    const on = i === choice;
    if (on) {
      view.round(6, y, view.w - 12, 25, 3, K.O2);
      view.round(7, y + 1, view.w - 14, 23, 2, (a, b) => shade([K.C2, K.C3], 1 - (b - y) / 26, a, b, 2));
    }
    g.icon(view, 15, y + 6);
    view.text(48, y + 5, g.name, on ? K.P6 : K.C5);
    view.label(48, y + 15, (desktop && g.keysHint) || g.hint, on ? K.Y1 : K.C4);
    const s = String(best(g));
    if (best(g)) view.text(view.w - 13 - s.length * 6, y + 5, s, on ? K.G3 : K.C4);
  });
  const tip = desktop && ticks % 360 > 180;
  if (ticks % 60 < 40) small(tip ? (big ? "F FOR THE CABINET" : "F FOR FULL WINDOW") : `PRESS ${GO} TO START`, 113, tip ? K.T2 : K.O3);
}

function drawEnd() {
  view.tone(0, 0, view.w, view.h, darker, (x, y) => threshold(x, y) < Math.min(0.8, ended / 30));
  if (ended < 12) return;
  view.round(22, 34, 116, 60, 3, K.O2);
  view.round(23, 35, 114, 58, 2, K.C1);
  middle(game.won ? "YOU WIN" : "GAME OVER", 41, game.won ? K.G3 : K.O3);
  small(playing.bestLabel ? "LONGEST RALLY" : "SCORE", 54, K.C5);
  middle(String(game.score), 62, K.P6);
  small(record ? "NEW BEST" : `BEST ${best(playing)}`, 73, record ? K.Y2 : K.C5);
  if (ended > 40 && ticks % 60 < 40) small(`${GO} TO PLAY AGAIN`, 84, K.Y1);
}

// ==========================================
// THE CABINET
// ==========================================

const canvas = $("picture");
const ctx = canvas.getContext("2d");
let image, out;
function resizeTo(w, h) {
  canvas.width = w;
  canvas.height = h;
  image = ctx.createImageData(w, h);
  out = new Uint32Array(image.data.buffer);
}
resizeTo(W, H);
const stage = new Layer(W, H);
const inside = part.tubeMask(SCREEN.w, SCREEN.h, 60);

const cabinet = (() => {
  const L = new Layer(W, H);
  part.plate(L, 1, 1, W - 2, H - 2, "C", { screws: false, r: 8 });
  // side stripes
  for (const x of [5, W - 8]) [K.O2, K.Y1, K.N1].forEach((c, i) => L.rect(x + i, 34, 1, H - 48, c));

  // lit sign
  L.round(10, 6, W - 20, 25, 3, K.C0);
  L.round(12, 8, W - 24, 21, 2, (x, y) => shade([K.O1, K.O2, K.O3, K.Y1], 1 - Math.abs(y - 18) / 15 - Math.abs(x - W / 2) / 260, x, y, 1.6));
  L.big(62, 13, "ARCADE", K.O0);
  L.big(61, 12, "ARCADE", (x, y) => (y < 7 ? K.P6 : K.Y2));
  for (const x of [22, W - 41]) for (let i = 0; i < 4; i++) L.rect(x + i * 5, 17, 3, 3, i % 2 ? K.Y2 : K.P6);

  part.tubeFrame(L, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);

  // control deck
  part.plate(L, 10, 180, W - 20, 78, "P", { r: 4 });
  L.disc(STICK.x, STICK.y, 20, K.C0);
  L.disc(STICK.x, STICK.y, 19, (x, y) => shade([K.C1, K.C2, K.C3], 0.5 + (x - STICK.x + y - STICK.y) / 60, x, y, 2));
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { // worn arrows round the gate
    for (let n = 0; n < 3; n++) for (let k = -n; k <= n; k++) L.set(STICK.x + dx * (17 - n) + (dx ? 0 : k), STICK.y + dy * (17 - n) + (dy ? 0 : k), K.C5);
  }
  for (const [p, name] of [[A, "A"], [B, "B"]]) part.centred(L, p.x, p.y + 14, name, K.P0, K.P6);
  return L;
})();

let soundOn = store("console-sound") !== "off";
function setSound(on) {
  soundOn = on;
  sound.enable(on);
  $("sound").setAttribute("aria-checked", String(on));
  store("console-sound", on ? "on" : "off");
}
setSound(soundOn);

let keyDown = null;
let lean = [0, 0];

function draw() {
  if (game) game.draw(view);
  else drawMenu();
  if (game?.over) drawEnd();
  if (paused) {
    view.tone(0, 0, view.w, view.h, darker, (x, y) => (x + y) & 1);
    const w = desktop ? 104 : 64;
    const h = desktop ? 32 : 22;
    view.rect(80 - w / 2, 50, w, h, K.C0);
    view.frame(80 - w / 2, 50, w, h, K.Y1);
    middle("PAUSED", 58, K.Y2);
    if (desktop) small("ESC FOR MENU", 70, K.C6);
  }
  if (big) return show(view);

  stage.px.set(cabinet.px);
  stage.blit(view, SCREEN.x, SCREEN.y);
  part.glass(stage, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, inside);

  // the stick eases over, a pixel or two at a time
  const want = [(held.right ? 1 : 0) - (held.left ? 1 : 0), (held.down ? 1 : 0) - (held.up ? 1 : 0)];
  lean = lean.map((v, i) => v + Math.sign(want[i] * 8 - v) * Math.min(3, Math.abs(want[i] * 8 - v)));
  const bx = Math.round(STICK.x + lean[0]);
  const by = Math.round(STICK.y - 6 + lean[1]);
  stage.tone(bx - 5, by + 6, 17, 13, darker, (x, y) => (x - bx - 3) ** 2 + (y - by - 12) ** 2 < 40);
  for (let n = -1; n <= 1; n++) stage.line(STICK.x + n, STICK.y + 2, bx + n, by, n < 0 ? K.C6 : K.C4);
  stage.disc(bx, by, 9, K.C0);
  stage.disc(bx, by, 8, (x, y) => shade([K.O0, K.O1, K.O2, K.O3], 0.62 - (x - bx + y - by) / 26, x, y, 1.8));
  stage.rect(bx - 4, by - 5, 3, 2, K.O4);

  part.push(stage, A.x, A.y, 9, held.a, "O");
  part.push(stage, B.x, B.y, 9, held.b, "A");
  for (const k of KEYS) part.key(stage, k.x, k.y, k.w, k.h, { down: keyDown === k.id || (k.id === "sound" && !soundOn), name: k.name });

  show(stage);
}

function show(layer) {
  for (let n = 0; n < out.length; n++) out[n] = layer.px[n] === NONE ? 0 : palette[layer.px[n]];
  ctx.putImageData(image, 0, 0);
}

// Just the game, as large as whole pixels allow. It fills the page and leaves the
// browser's own tabs and bar alone.
function setBig(on) {
  if (on === big) return;
  big = on;
  document.body.classList.toggle("big", on);
  resizeTo(on ? SCREEN.w : W, on ? SCREEN.h : H);
  letGo();
  fit();
  draw();
}

// ==========================================
// TOUCH, AND THE SMALL KEYS
// ==========================================

function place(id, x, y, w, h) {
  const el = $(id);
  Object.assign(el.style, { left: `${x / W * 100}%`, top: `${y / H * 100}%`, width: `${w / W * 100}%`, height: `${h / H * 100}%` });
  return el;
}

const stick = place("stick", 12, 186, 64, 66);
const steer = e => {
  const r = stick.getBoundingClientRect();
  const dx = (e.clientX - r.left) / r.width - 0.5;
  const dy = (e.clientY - r.top) / r.height - 0.5;
  const far = Math.max(Math.abs(dx), Math.abs(dy)) > 0.1;
  const across = Math.abs(dx) > Math.abs(dy);
  set("left", far && across && dx < 0);
  set("right", far && across && dx > 0);
  set("up", far && !across && dy < 0);
  set("down", far && !across && dy > 0);
};
stick.addEventListener("pointerdown", e => { stick.setPointerCapture(e.pointerId); steer(e); });
stick.addEventListener("pointermove", e => { if (stick.hasPointerCapture(e.pointerId)) steer(e); });
for (const end of ["pointerup", "pointercancel"]) stick.addEventListener(end, () => ["up", "down", "left", "right"].forEach(d => set(d, false)));

for (const [id, p] of [["a", A], ["b", B]]) {
  const el = place(id, p.x - 13, p.y - 13, 27, 27);
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", e => { e.preventDefault(); set(id, true); });
  for (const end of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(end, () => set(id, false));
  el.addEventListener("click", e => { if (e.detail === 0) pressed[id] = true; }); // keyboard on the button itself
}
for (const k of KEYS) {
  const el = place(k.id, k.x, k.y, k.w, k.h);
  el.addEventListener("pointerdown", () => { keyDown = k.id; sound.click(); });
  for (const end of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(end, () => { keyDown = null; });
}
$("menu").addEventListener("click", e => { toMenu(); e.currentTarget.blur(); });
if (!desktop) $("full").remove();
$("full")?.addEventListener("click", e => { e.currentTarget.blur(); setBig(true); });
$("leave").addEventListener("click", e => { e.currentTarget.blur(); setBig(false); });
$("sound").addEventListener("click", e => { setSound(!soundOn); e.currentTarget.blur(); });

addEventListener("blur", () => { letGo(); pause(true); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { letGo(); pause(true); } });

function fit() {
  const dpr = window.devicePixelRatio || 1;
  const { width: w, height: h } = canvas;
  const k = Math.max(1, Math.floor(Math.min(document.documentElement.clientWidth * dpr / w, innerHeight * dpr / h)));
  $("rig").style.width = `${w * k / dpr}px`;
  $("rig").style.height = `${h * k / dpr}px`;
}
addEventListener("resize", fit);
fit();

let last = performance.now();
let owed = 0;
requestAnimationFrame(function frame(now) {
  owed += Math.min(100, now - last);
  last = now;
  let moved = false;
  for (; owed >= 1000 / 60; owed -= 1000 / 60) { update(); moved = true; }
  if (moved) draw();
  requestAnimationFrame(frame);
});
