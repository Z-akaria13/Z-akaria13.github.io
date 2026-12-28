// Square waves and a triangle, like the good old days. Nothing here is a recording.
let ctx = null;
let out = null;
let on = true;     // everything
let tunes = true;  // just the music

function audio() {
  if (!on) return null;
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    ctx = new Audio();
    out = ctx.createGain();
    out.gain.value = 0.8;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
function note(at, hz, length, { type = "square", level = 0.05, to = hz, bus = out } = {}) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  if (to !== hz) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(level, at);
  gain.gain.setValueAtTime(level * 0.8, at + length * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(bus);
  osc.start(at);
  osc.stop(at + length + 0.01);
}
let hiss = null;
function noise(at, length, hz, level) {
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = hiss;
  band.type = "bandpass";
  band.frequency.value = hz;
  band.Q.value = 0.8;
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(band).connect(gain).connect(out);
  src.start(at, Math.random() * 0.5, length + 0.02);
}

// ---------- tunes ----------

// One token per half beat: a note, "." to hold the last one, "-" for quiet.
const TUNES = {
  title: { bpm: 104, lead: "G4 . C5 . E5 . D5 C5 | D5 . G4 . . . - G4 | A4 . C5 . F5 . E5 D5 | E5 . . . D5 . . . | G4 . C5 . E5 . G5 E5 | F5 . E5 D5 A4 . . B4 | C5 . B4 . D5 . B4 . | C5 . . . . . - -", bass: "C3 . G3 . C3 . G3 . | G2 . D3 . G2 . D3 . | F2 . C3 . F2 . C3 . | C3 . G3 . G2 . D3 . | C3 . G3 . C3 . G3 . | F2 . C3 . D3 . A3 . | G2 . D3 . G2 . D3 . | C3 . G3 . C3 . - -" },
  village: { bpm: 92, lead: "E5 . D5 C5 G4 . A4 . | C5 . D5 . E5 . . - | F5 . E5 D5 A4 . B4 . | D5 . . C5 D5 . . - | E5 . D5 C5 G4 . A4 . | C5 . E5 . G5 . E5 . | F5 E5 D5 C5 B4 . D5 . | C5 . . . . . - -", bass: "C3 . G3 E3 C3 . G3 . | A2 . E3 C3 A2 . E3 . | F2 . C3 A2 F2 . C3 . | G2 . D3 B2 G2 . D3 . | C3 . G3 E3 C3 . G3 . | A2 . E3 C3 E3 . B2 . | F2 . A2 . G2 . B2 . | C3 . G2 . C3 . - -" },
  wild: { bpm: 112, lead: "A4 . . B4 C5 . E5 . | D5 . . C5 B4 . G4 . | A4 . . B4 C5 . A4 . | E5 . . . . . D5 C5 | F5 . . E5 D5 . C5 . | E5 . . D5 C5 . B4 . | A4 . C5 . B4 . G#4 . | A4 . . . . . - -", bass: "A2 . E3 . A2 . E3 . | G2 . D3 . G2 . D3 . | F2 . C3 . F2 . C3 . | E2 . B2 . E3 . B2 . | D3 . A3 . D3 . A3 . | C3 . G3 . C3 . G3 . | F2 . A2 . E2 . G#2 . | A2 . E3 . A2 . - -" },
  night: { bpm: 74, lead: "- - E5 . . . D5 . | C5 . . . . . - - | - - D5 . . . C5 . | A4 . . . . . - - | - - C5 . . . B4 . | G4 . . . A4 . . . | - - B4 . . . G#4 . | A4 . . . . . - -", bass: "A2 . . E3 . . A3 . | A2 . . E3 . . C3 . | F2 . . C3 . . A2 . | D3 . . A2 . . F2 . | F2 . . C3 . . F3 . | C3 . . G2 . . E3 . | E2 . . B2 . . E3 . | A2 . . E3 . . - -" },
  dungeon: { bpm: 80, lead: "E4 . . F4 . . E4 . | - - - - B3 . C4 . | E4 . . F4 . . A4 . | G#4 . . . . . - - | E4 . . F4 . . E4 . | - - D4 . C4 . B3 . | A3 . . . C4 . B3 . | - - - - - - - -", bass: "E2 . - . E2 . - . | E2 . - . F2 . - . | E2 . - . E2 . - . | D2 . - . B1 . - . | E2 . - . E2 . - . | F2 . - . D2 . - . | A1 . - . B1 . - . | E2 . - . . . - -", soft: true },
  lair: { bpm: 96, lead: "D4 . D#4 . D4 . A4 . | G#4 . . . - - F4 E4 | D4 . D#4 . D4 . C5 . | B4 . A#4 . A4 . . . | F4 . E4 . D#4 . D4 . | C#4 . . . E4 . G4 . | A#4 . A4 . G4 . E4 . | D4 . . . - - - -", bass: "D2 D2 - D2 - D2 A1 . | D2 D2 - D2 - D2 F2 . | D2 D2 - D2 - D2 A1 . | G2 . F2 . E2 . A1 . | D2 D2 - D2 - D2 A1 . | A1 A1 - A1 - A1 C#2 . | G2 . F2 . E2 . C#2 . | D2 . - . A1 . - ." },
  battle: { bpm: 152, lead: "A4 A4 C5 A4 E5 . D5 C5 | B4 . G4 . B4 . D5 . | A4 A4 C5 A4 F5 . E5 D5 | E5 . . . G#4 . B4 . | C5 . E5 C5 A5 . G5 F5 | E5 . D5 . C5 . B4 . | A4 . C5 . B4 . D5 . | C5 B4 A4 G#4 A4 . - -", bass: "A2 A3 A2 A3 A2 A3 A2 A3 | G2 G3 G2 G3 G2 G3 G2 G3 | F2 F3 F2 F3 D3 D3 D2 D3 | E2 E3 E2 E3 E2 E3 E2 E3 | A2 A3 A2 A3 F2 F3 F2 F3 | C3 C3 G2 G3 A2 A3 E2 E3 | F2 F3 F2 F3 E2 E3 E2 E3 | A2 E3 A2 E3 A2 . - -", drum: true },
  boss: { bpm: 164, lead: "E4 . E5 . D#5 . E5 . | F5 . E5 . B4 . - - | E4 . E5 . D#5 . E5 . | G5 . F#5 . F5 . E5 . | A5 . G5 F5 E5 . D5 . | C5 . B4 . A4 . C5 . | B4 . D#5 . F#5 . A5 . | G5 F#5 F5 E5 D#5 . B4 .", bass: "E2 E2 E3 E2 E2 E3 E2 E3 | F2 F2 F3 F2 F2 F3 F2 F3 | E2 E2 E3 E2 E2 E3 E2 E3 | C3 C3 B2 B2 A#2 A#2 A2 A2 | A2 A2 A3 A2 A2 A3 A2 A3 | F2 F2 F3 F2 F2 F3 F2 F3 | B2 B2 B3 B2 B2 B3 B2 B3 | E2 E3 E2 E3 B2 B3 B2 B3", drum: true }
};
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = name => { const [, l, s, o] = /^([A-G])(#?)(\d)$/.exec(name); return 440 * 2 ** ((STEP[l] + (s ? 1 : 0) + (+o - 4) * 12 - 9) / 12); };
const parse = line => { // [[start, length, hz], ...] in half beats
  const list = [];
  line.replaceAll("|", " ").trim().split(/\s+/).forEach((t, i) => { if (t === ".") { if (list.length) list[list.length - 1][1]++; } else if (t !== "-") list.push([i, 1, hz(t)]); else list.push([i, 1, 0]); });
  return { notes: new Map(list.filter(n => n[2]).map(n => [n[0], n])), length: line.replaceAll("|", " ").trim().split(/\s+/).length };
};
const ready = {};
let playing = null; // { name, tune, step, next }

export function music(name, boss) {
  if (name === "battle" && boss) name = "boss";
  if (playing?.name === name) return;
  playing = name ? { name, step: 0, next: 0 } : null;
  if (name && !ready[name]) ready[name] = { ...TUNES[name], top: parse(TUNES[name].lead), low: parse(TUNES[name].bass) };
}
// Called every frame; keeps a little ahead of itself so a slow frame doesn't trip it
export function tick() {
  if (!playing || !tunes || !on || !ctx || ctx.state !== "running") return;
  const t = ready[playing.name];
  const beat = 30 / t.bpm;
  if (playing.next < ctx.currentTime) playing.next = ctx.currentTime + 0.05;
  while (playing.next < ctx.currentTime + 0.14) {
    const i = playing.step % t.top.length;
    const a = t.top.notes.get(i);
    const b = t.low.notes.get(i);
    if (a) { note(playing.next, a[2], a[1] * beat * 0.92, { level: t.soft ? 0.018 : 0.026 }); if (!t.drum) note(playing.next + beat * 0.5, a[2], a[1] * beat * 0.7, { level: 0.006 }); }
    if (b) note(playing.next, b[2], b[1] * beat * 0.9, { type: "triangle", level: 0.085 });
    if (t.drum) noise(playing.next, i % 4 === 2 ? 0.09 : 0.03, i % 4 === 2 ? 1800 : 6000, i % 4 === 2 ? 0.05 : 0.018);
    playing.step++;
    playing.next += beat;
  }
}
export const enable = v => { on = v; if (!v && ctx) ctx.suspend(); else if (v && ctx) ctx.resume(); };
export const tuneful = v => { if (v !== undefined) tunes = v; return tunes; };
export const unlock = () => { audio(); };

// ---------- noises ----------

const play = fn => (...a) => { if (audio()) fn(ctx.currentTime, ...a); };
const run = (t, notes, gap, level = 0.045, type = "square") => notes.forEach((n, i) => note(t + i * gap, hz(n), gap * 1.5, { level, type }));
let lastBlip = 0;
export const blip = play((t, who) => { // everyone talks at their own pitch
  if (t - lastBlip < 0.045) return;
  lastBlip = t;
  const pitch = who ? 260 + [...who].reduce((n, c) => n + c.charCodeAt(0) * 7, 0) % 340 : 420;
  note(t, pitch * (0.94 + Math.random() * 0.12), 0.035, { level: 0.022 });
});
export const move = play(t => note(t, 520, 0.025, { level: 0.025 }));
export const pick = play(t => { note(t, 660, 0.05, { level: 0.035 }); note(t + 0.05, 880, 0.07, { level: 0.035 }); });
export const back = play(t => note(t, 440, 0.08, { to: 300, level: 0.035 }));
export const nope = play(t => { note(t, 160, 0.09, { level: 0.05 }); note(t + 0.1, 130, 0.12, { level: 0.05 }); });
export const hit = play(t => { noise(t, 0.09, 1400, 0.22); note(t, 240, 0.09, { to: 70, level: 0.07 }); });
export const crit = play(t => { noise(t, 0.2, 900, 0.3); note(t, 700, 0.22, { to: 60, level: 0.09 }); });
export const ouch = play(t => { noise(t, 0.12, 500, 0.3); note(t, 150, 0.16, { to: 60, level: 0.09, type: "sawtooth" }); });
export const miss = play(t => noise(t, 0.12, 4200, 0.07));
export const poof = play(t => { note(t, 420, 0.28, { to: 50, level: 0.05 }); noise(t + 0.05, 0.25, 700, 0.12); });
export const heal = play(t => run(t, ["C5", "E5", "G5", "C6"], 0.06, 0.035));
export const fir = play(t => { noise(t, 0.45, 500, 0.3); noise(t + 0.1, 0.4, 1200, 0.15); });
export const ice = play(t => run(t, ["E6", "B5", "G6", "D6", "B6"], 0.045, 0.028));
export const zap = play(t => { for (let i = 0; i < 6; i++) note(t + i * 0.035, 1600 - i * 130 + Math.random() * 500, 0.03, { level: 0.05, type: "sawtooth" }); });
export const down = play(t => { note(t, 330, 0.5, { to: 70, level: 0.07 }); });
export const runaway = play(t => { for (let i = 0; i < 6; i++) noise(t + i * 0.06, 0.03, 2600, 0.12); });
export { runaway as run };
export const lose = play(t => { run(t, ["A4", "G#4", "G4", "F#4", "F4", "E4"], 0.2, 0.05); run(t, ["A2", "G#2", "G2", "F#2", "F2", "E2"], 0.2, 0.1, "triangle"); });
export const alarm = play(t => { for (let i = 0; i < 4; i++) { note(t + i * 0.22, 880, 0.1, { level: 0.05 }); note(t + 0.11 + i * 0.22, 660, 0.1, { level: 0.05 }); } });
export const fanfare = play((t, kind) => {
  if (kind === "small") return run(t, ["G5", "C6"], 0.08, 0.04);
  if (kind === "level") { run(t, ["C5", "E5", "G5", "C6", "G5", "C6", "E6"], 0.09, 0.045); return run(t, ["C3", "C3", "G3", "C4"], 0.16, 0.09, "triangle"); }
  run(t, ["C5", "C5", "C5", "E5", "G5"], 0.085, 0.045);
});
export const swirl = play(t => { for (let i = 0; i < 9; i++) note(t + i * 0.035, 300 + i * 90, 0.04, { level: 0.04 }); for (let i = 0; i < 6; i++) note(t + 0.32 + i * 0.03, 1000 - i * 120, 0.04, { level: 0.03 }); });
export const stairs = play(t => { for (let i = 0; i < 4; i++) noise(t + i * 0.09, 0.04, 700 - i * 90, 0.25); });
export const chop = play(t => { noise(t, 0.05, 1100, 0.3); note(t, 190, 0.05, { to: 90, level: 0.06 }); });
export const dig = play(t => { noise(t, 0.05, 3200, 0.2); note(t, 900, 0.05, { to: 500, level: 0.03 }); });
export const hammer = play(t => { note(t, 1250, 0.09, { to: 1100, level: 0.04 }); noise(t, 0.03, 5000, 0.16); });
export const thud = play(t => { noise(t, 0.14, 220, 0.45); note(t, 110, 0.14, { to: 45, level: 0.12, type: "triangle" }); });
export const chest = play(t => { noise(t, 0.08, 400, 0.2); run(t + 0.1, ["E5", "G5", "B5", "E6"], 0.06, 0.035); });
export const equip = play(t => { noise(t, 0.03, 2400, 0.18); noise(t + 0.07, 0.04, 1500, 0.2); });
export const coins = play(t => { note(t, 990, 0.05, { level: 0.04 }); note(t + 0.05, 1320, 0.12, { level: 0.04 }); });
export const cook = play(t => { for (let i = 0; i < 7; i++) note(t + i * 0.07, 180 + Math.random() * 240, 0.05, { to: 420, level: 0.04, type: "triangle" }); run(t + 0.55, ["E5", "G5"], 0.09, 0.035); });
export const warp = play(t => { for (let i = 0; i < 12; i++) note(t + i * 0.035, 220 * 2 ** (i / 6), 0.05, { level: 0.03 }); });
export const spotted = play(t => { note(t, 1175, 0.06, { level: 0.05 }); note(t + 0.07, 1568, 0.1, { level: 0.05 }); });
