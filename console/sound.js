// Mechanical noises, synthesised. Nothing plays until the visitor presses something.

let ctx = null;
let on = true;

export function enable(v) { on = v; }

function audio() {
  if (!on) return null;
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function noise(at, length, freq, q, level) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = freq;
  band.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = level;
  src.connect(band).connect(gain).connect(ctx.destination);
  src.start(at);
}

function tone(at, length, from, to, level, type = "sine") {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length);
}

export function tick() {
  if (!audio()) return;
  noise(ctx.currentTime, 0.012, 3800, 2, 0.12);
}
export function click() {
  if (!audio()) return;
  noise(ctx.currentTime, 0.02, 2600, 1.2, 0.35);
  noise(ctx.currentTime + 0.055, 0.016, 3400, 1.4, 0.16);
}
export function clunk(size = 1) {
  if (!audio()) return;
  const t = ctx.currentTime;
  noise(t, 0.05, 900, 0.8, 0.5 * size);
  tone(t, 0.11, 150, 58, 0.28 * size);
  noise(t + 0.07, 0.03, 2200, 1, 0.22 * size);
}
export function degauss() {
  if (!audio()) return;
  const t = ctx.currentTime;
  tone(t, 1.1, 62, 48, 0.3, "sawtooth");
  tone(t, 0.12, 190, 60, 0.35);
}
// Plain square-wave blips for the arcade.
export function beep(from, length = 0.07, to = from, level = 0.06, delay = 0) {
  if (!audio()) return;
  tone(ctx.currentTime + delay, length, from, to, level, "square");
}
