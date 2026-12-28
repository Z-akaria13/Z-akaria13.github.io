// Odds and ends everything else leans on: seeded dice, state machines, path finding.

// ---------- dice ----------

export function dice(seed) {
  let a = seed >>> 0;
  const roll = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return extend(roll);
}
// Any 0..1 source, with the handy ways of asking it questions
export function extend(roll) {
  const r = () => roll();
  r.int = (lo, hi) => lo + Math.floor(roll() * (hi - lo + 1));
  r.pick = list => list[Math.floor(roll() * list.length)];
  r.chance = p => roll() < p;
  r.near = (n, spread = 0.15) => n * (1 - spread + roll() * spread * 2);
  r.weighted = pairs => { // [[thing, weight], ...]
    let left = roll() * pairs.reduce((n, p) => n + p[1], 0);
    for (const [thing, w] of pairs) if ((left -= w) < 0) return thing;
    return pairs[pairs.length - 1][0];
  };
  r.shuffle = list => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  return r;
}
export const hash = (...n) => n.reduce((h, v) => Math.imul(h ^ (v | 0), 0x01000193) ^ (h >>> 13), 0x811c9dc5) >>> 0;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const facing = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");
export const roman = n => ["", "", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"][n] ?? ` ${n}`;

// ---------- state machines ----------

// Everything with a mind in this game is one of these. A machine is a table:
//   state: { enter(me, env), tick(me, env), next: [[state, test(me, env)], ...] }
// Each step tries `next` in order, so the list reads as the creature's priorities.
// tick() may also return a state name to go there directly.
// `slot` and `clock` name the fields it keeps its place in, so one creature can run
// two machines at once.
export function machine(states, slot = "state", clock = "since") {
  const go = (me, to, env) => {
    states[me[slot]]?.leave?.(me, env);
    me[slot] = to;
    me[clock] = 0;
    states[to].enter?.(me, env);
    return to;
  };
  const step = (me, env) => {
    if (!states[me[slot]]) go(me, Object.keys(states)[0], env);
    me[clock] = (me[clock] ?? 0) + 1;
    const now = states[me[slot]];
    for (const [to, test] of now.next ?? []) if (to !== me[slot] && test(me, env)) return go(me, to, env);
    const to = now.tick?.(me, env);
    if (to && to !== me[slot]) go(me, to, env);
    return me[slot];
  };
  return { step, go, states };
}

// ---------- finding the way ----------

// Shortest walk on a w x h grid. `free(x, y)` says where feet can go; `there`
// is a test, so you can ask for "next to the farm" as easily as one square.
export function path(w, h, from, there, free, limit = 2600) {
  const at = (x, y) => y * w + x;
  const came = new Map([[at(from.x, from.y), -1]]);
  const queue = [at(from.x, from.y)];
  for (let n = 0; n < queue.length && n < limit; n++) {
    const here = queue[n];
    const x = here % w;
    const y = (here / w) | 0;
    if (there(x, y)) {
      const steps = [];
      for (let c = here; came.get(c) !== -1; c = came.get(c)) steps.push([c % w, (c / w) | 0]);
      return steps.reverse();
    }
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx;
      const ny = y + dy;
      const next = at(nx, ny);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || came.has(next)) continue;
      if (!free(nx, ny) && !there(nx, ny)) continue;
      came.set(next, here);
      queue.push(next);
    }
  }
  return null;
}
