import { initCRT } from "../crt/crt.js";
import { renderMtnWindThumb } from "../MTNWIND_Postcard.js";
import { moon, planets } from "./sky.js";
import { PHOSPHOR, Vfd, drawMoon, drawOrbits, makeGauge } from "./instruments.js";
import { cassetteSVG, drawPicture } from "./cassette.js";
import * as sfx from "./sound.js";

const $ = id => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = (area, key, value) => {
  try { return value === undefined ? window[area].getItem(key) : window[area].setItem(key, value); } catch { return null; }
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const lamp = (el, on) => el.classList.toggle("on", !!on);

// ==========================================
// TAPES
// ==========================================

const tapes = [...document.querySelectorAll(".bay")].map((bay, i) => {
  const tape = {
    bay,
    number: String(i + 1).padStart(2, "0"),
    title: bay.querySelector("b").textContent,
    text: bay.querySelector("span").textContent,
    tags: bay.dataset.tags,
    art: bay.dataset.art,
    href: bay.dataset.href ?? null
  };
  bay.setAttribute("aria-label", `Tape ${tape.number}: ${tape.title}. ${tape.text}`);
  bay.setAttribute("aria-pressed", "false");
  bay.insertAdjacentHTML("afterbegin", cassetteSVG(tape));
  bay.closest("li").insertAdjacentHTML("beforeend", `<span class="dymo" aria-hidden="true">${tape.number}</span><i class="lamp amber"></i>`);
  return tape;
});

let loaded = -1;
let busy = false;
let crt = null;
let powered = true;

function esc(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function showIdent() {
  $("screen").innerHTML = `<div class="ident">
    <strong>1101<sub>2</sub></strong>
    <p>${tapes.length} TAPES ON FILE</p>
    <p>PICK ONE TO LOAD<i class="cursor"></i></p>
  </div>`;
}

async function showTape(t) {
  const screen = $("screen");
  screen.innerHTML = `<div class="programme">
    <canvas class="picture"></canvas>
    <div>
      <h2>${esc(t.title)}</h2>
      <p>${esc(t.text)}</p>
      <p class="tags">${t.tags.split(",").map(s => `<span>${esc(s.trim())}</span>`).join(" ")}</p>
      <p class="prompt">${t.href ? "&gt; PRESS PLAY<i class='cursor'></i>" : "NOTHING TO PLAY YET"}</p>
    </div>
  </div>`;
  const canvas = screen.querySelector("canvas");
  if (t.art !== "mountain") return drawPicture(canvas, t.art);
  canvas.width = canvas.height = 420;
  await renderMtnWindThumb(canvas, (Math.random() * 2 ** 32) >>> 0);
}

// Carry a cassette between its bay and the deck.
function carry(tape, from, to) {
  if (calm) return Promise.resolve();
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = document.createElement("div");
  ghost.className = "ghost";
  ghost.innerHTML = cassetteSVG(tape);
  Object.assign(ghost.style, { left: b.left + "px", top: b.top + "px", width: b.width + "px" });
  document.body.appendChild(ghost);
  const start = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
  const mid = `translate(${(a.left - b.left) * 0.45}px, ${(a.top - b.top) * 0.45 - 46}px) scale(${(a.width / b.width + 1) / 2 + 0.08}) rotate(-2deg)`;
  const move = ghost.animate([{ transform: start }, { transform: mid, offset: 0.55 }, { transform: "none" }], { duration: 430, easing: "cubic-bezier(.45,.05,.3,1)" });
  return move.finished.catch(() => {}).then(() => ghost.remove());
}

function setDeck(i) {
  loaded = i;
  const t = tapes[i];
  tapes.forEach((x, k) => {
    x.bay.classList.toggle("out", k === i);
    x.bay.setAttribute("aria-pressed", String(k === i));
    lamp(x.bay.closest("li").querySelector(".lamp"), powered && k === i);
  });
  $("seat").innerHTML = t ? cassetteSVG(t) : "";
  $("well").classList.toggle("full", !!t);
  lamp($("loaded-lamp"), powered && t);
  lamp($("ready-lamp"), powered && t?.href);
  const play = $("play");
  if (t?.href) {
    play.href = t.href;
    play.removeAttribute("aria-disabled");
    play.setAttribute("aria-label", `Play: open ${t.title}`);
  } else {
    play.removeAttribute("href");
    play.setAttribute("aria-disabled", "true");
    play.setAttribute("aria-label", t ? `${t.title} has nothing to play yet` : "Play: no tape loaded");
  }
  store("sessionStorage", "console-tape", String(i));
}

const slotOf = t => t.bay.querySelector(".cassette");

async function eject() {
  if (loaded < 0) return;
  const t = tapes[loaded];
  const from = $("seat").querySelector(".cassette");
  sfx.clunk(0.7);
  from.style.visibility = "hidden";
  await carry(t, from, slotOf(t));
  setDeck(-1);
}

async function load(i) {
  if (busy || !powered) return;
  busy = true;
  try {
    const t = tapes[i];
    crt?.skip(); // someone's in a hurry; stop warming up
    if (loaded === i) {
      await eject();
      showIdent();
      return;
    }
    await eject();
    sfx.click();
    t.bay.classList.add("out");
    await carry(t, slotOf(t), $("seat"));
    setDeck(i);
    sfx.clunk(1);
    announce(`LOAD ${t.title}`);
    $("screen").classList.add("retune");
    await wait(calm ? 0 : 180);
    $("screen").classList.remove("retune");
    showTape(t);
  } finally {
    busy = false;
  }
}

tapes.forEach((t, i) => t.bay.addEventListener("click", () => load(i)));
$("next").addEventListener("click", () => { sfx.click(); load((loaded + 1) % tapes.length); });
$("prev").addEventListener("click", () => { sfx.click(); load((Math.max(loaded, 0) + tapes.length - 1) % tapes.length); });
$("eject").addEventListener("click", () => {
  sfx.click();
  if (loaded >= 0) load(loaded);
});
$("play").addEventListener("click", () => sfx.clunk(1));

// ==========================================
// STATUS DISPLAY
// ==========================================

const vfd = new Vfd($("vfd"));
const weather = { wind: null, kp: null, flare: null, at: null, tried: false };
const opened = Date.now();
if (!store("sessionStorage", "console-counted")) {
  store("sessionStorage", "console-counted", "1");
  store("localStorage", "console-visits", String((+store("localStorage", "console-visits") || 0) + 1));
}
const two = n => String(n).padStart(2, "0");
const lines = [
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
let lampTestUntil = 0;

function announce(text, ms = 3500) {
  message = { text, until: Date.now() + ms };
  tick();
}
function tick(force = false) {
  if (!powered) return vfd.show("", "", { force });
  if (Date.now() < lampTestUntil) return vfd.show("", "", { lampTest: true, force });
  if (message && Date.now() > message.until) message = null;
  const now = new Date();
  const ready = lines.filter(l => l(now)); // skip readings that haven't arrived
  const line = message?.text ?? ready[Math.floor((now - opened) / 4000) % ready.length](now);
  vfd.show("0b1101", line, { force });
}
setInterval(tick, 250);

let frames = 0; // tape counter turns while a tape is in
setInterval(() => {
  if (loaded < 0 || !powered) return;
  frames = (frames + 1) % 1000;
  String(frames).padStart(3, "0").split("").forEach((n, i) => { $("counter").children[i].textContent = n; });
}, 900);

// ==========================================
// SKY
// ==========================================

function drawSky() {
  const now = new Date();
  const rgb = PHOSPHOR[document.body.dataset.phosphor];
  const m = moon(now);
  const days = d => Math.max(0, Math.round((d - now) / 86400000));
  drawMoon($("moon"), m.elongation, rgb);
  $("moon").setAttribute("aria-label", `The moon now: ${m.name.toLowerCase()}, ${Math.round(m.lit * 100)}% lit`);
  $("moon-data").innerHTML = `<div class="phase">${m.name.replace(" ", "<br>")}</div>
    <div><dt>LIT</dt><dd>${Math.round(m.lit * 100)}%</dd></div>
    <div><dt>AGE</dt><dd>${m.age.toFixed(1)} D</dd></div>
    <div><dt>FULL IN</dt><dd>${days(m.nextFull)} D</dd></div>
    <div><dt>NEW IN</dt><dd>${days(m.nextNew)} D</dd></div>`;
  drawOrbits($("orbits"), planets(now), rgb);
}

document.querySelectorAll("input[name=phosphor]").forEach(r => r.addEventListener("change", () => {
  setPhosphor(r.value);
  sfx.click();
}));
function setPhosphor(name) {
  document.body.dataset.phosphor = name;
  document.body.style.setProperty("--ph", PHOSPHOR[name].join(","));
  store("localStorage", "console-phosphor", name);
  drawSky();
}

// ==========================================
// SPACE WEATHER (NOAA SWPC: public, no key)
// ==========================================

const wind = makeGauge($("wind"), { min: 200, max: 1000, step: 400, label: "Solar wind speed", unit: "KM/S", warn: 700 });
const kp = makeGauge($("kp"), { min: 0, max: 9, step: 2, label: "Planetary K index", unit: "KP", warn: 5 });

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
  showWeather();
}

function showWeather() {
  wind.set(powered ? weather.wind : null);
  kp.set(powered ? weather.kp : null);
  const level = powered && weather.flare ? "ABCMX".indexOf(weather.flare[0]) : -1;
  [...$("flare").children].forEach((li, i) => lamp(li.querySelector(".lamp"), i <= level));
  $("flare").setAttribute("aria-label", `Solar flare class ${weather.flare ?? "unknown"}`);
  const got = [weather.wind, weather.kp, weather.flare].filter(v => v !== null).length;
  const el = $("feed-lamp");
  el.className = `lamp ${got === 3 ? "green" : got ? "amber" : "red"}`;
  lamp(el, powered && weather.tried);
  el.setAttribute("aria-label", !weather.tried ? "Waiting for data" : got === 3 ? "Receiving" : got ? "Partly receiving" : "No signal");
}

// ==========================================
// CONTROLS
// ==========================================

function knob(el, apply) {
  const set = v => {
    v = Math.max(0, Math.min(100, Math.round(v)));
    if (Math.floor(v / 10) !== Math.floor(value / 10)) sfx.tick();
    value = v;
    el.setAttribute("aria-valuenow", v);
    el.style.setProperty("--turn", `${-135 + v * 2.7}deg`);
    apply(v / 100);
  };
  let value = +el.getAttribute("aria-valuenow");
  let grab = null;
  el.addEventListener("pointerdown", e => {
    el.setPointerCapture(e.pointerId);
    grab = { x: e.clientX, y: e.clientY, value };
  });
  el.addEventListener("pointermove", e => {
    if (grab) set(grab.value + (grab.y - e.clientY + e.clientX - grab.x) * 0.7);
  });
  for (const end of ["pointerup", "pointercancel"]) el.addEventListener(end, () => { grab = null; });
  el.addEventListener("keydown", e => {
    const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20, Home: -100, End: 100 }[e.key];
    if (!by) return;
    e.preventDefault();
    set(value + by);
  });
  set(value);
}
const tube = $("monitor");
knob($("bright"), v => tube.style.setProperty("--bright", (0.4 + v).toFixed(2)));
knob($("lines"), v => tube.style.setProperty("--lines", v.toFixed(2)));

$("degauss").addEventListener("click", () => {
  if (!powered) return;
  sfx.degauss();
  if (calm) return;
  const map = document.querySelector("#wobble feDisplacementMap");
  const screen = $("screen");
  const t0 = performance.now();
  screen.classList.add("degauss");
  (function frame(now) {
    const t = (now - t0) / 1300;
    if (t >= 1) {
      map.setAttribute("scale", 0);
      screen.classList.remove("degauss");
      return;
    }
    const swing = Math.pow(1 - Math.max(0, t), 2) * Math.cos(t * 42);
    map.setAttribute("scale", (swing * 90).toFixed(1));
    screen.style.setProperty("--hue", `${(swing * 80).toFixed(0)}deg`);
    requestAnimationFrame(frame);
  })(t0);
});

function setSound(on) {
  sfx.enable(on);
  $("spkr").setAttribute("aria-checked", String(on));
  store("localStorage", "console-sound", on ? "on" : "off");
}
$("spkr").addEventListener("click", () => {
  setSound($("spkr").getAttribute("aria-checked") !== "true");
  sfx.click();
});

// ==========================================
// POWER
// ==========================================

function powerUp() {
  powered = true;
  document.body.classList.remove("off");
  $("power").setAttribute("aria-checked", "true");

  // lamp test, then settle to the real state
  if (!calm) {
    lampTestUntil = Date.now() + 900;
    document.body.classList.add("lamp-test");
    setTimeout(() => document.body.classList.remove("lamp-test"), 900);
  }
  lamp($("monitor-lamp"), true);
  setDeck(loaded);
  loaded < 0 ? showIdent() : showTape(tapes[loaded]);
  tick();
  setTimeout(showWeather, calm ? 0 : 900);
  crt = initCRT({ container: tube, target: $("screen") });
}

function powerDown() {
  powered = false;
  crt?.destroy();
  crt = null;
  document.body.classList.add("off");
  $("power").setAttribute("aria-checked", "false");
  document.querySelectorAll(".lamp").forEach(l => lamp(l, false));
  tick();
  showWeather();
}

$("power").addEventListener("click", () => {
  sfx.clunk(1.2);
  if (powered) powerDown();
  else powerUp();
});

// ==========================================

setSound(store("localStorage", "console-sound") !== "off");
const saved = store("localStorage", "console-phosphor");
const phosphor = PHOSPHOR[saved] ? saved : "green";
document.querySelector(`input[name=phosphor][value=${phosphor}]`).checked = true;
setPhosphor(phosphor);

// a tape left in the deck is still there when you come back from it
const left = +(store("sessionStorage", "console-tape") ?? -1);
loaded = tapes[left] ? left : -1;

powerUp();
readWeather();
setInterval(readWeather, 5 * 60000);
setInterval(drawSky, 10 * 60000);
document.fonts.ready.then(drawSky);

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { drawSky(); vfd.measure(); tick(true); }, 150);
});
