// Where everything is: one island, made from a seed, and the holes in it.
import { dice, hash, path, DIRS } from "./kit.js";
import { SITES, THEMES } from "./data.js";

export const W = 88;
export const H = 72;
export const HOME = { x: 44, y: 36 };
export const REACH = 9; // how far from the fire the village can spread

const WALK = { grass: 1, forest: 1.3, stump: 1, hills: 2, sand: 1.2, swamp: 2, path: 1, bridge: 1 };
export const canWalk = land => land in WALK;
export const far = (x, y) => Math.hypot(x - HOME.x, y - HOME.y);

function noise(seed, size) {
  const at = (i, j) => hash(seed, i * 7919, j * 104729) / 4294967296;
  return (x, y) => {
    x /= size; y /= size;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const s = t => t * t * (3 - 2 * t);
    const [u, v] = [s(x - i), s(y - j)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

export function makeWorld(seed) {
  const r = dice(hash(seed, 1));
  const [a, b, c, d] = [noise(seed + 1, 13), noise(seed + 2, 6), noise(seed + 3, 9), noise(seed + 4, 5)];
  const land = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2));
    const high = a(x, y) * 0.62 + b(x, y) * 0.38 + 0.2 - Math.max(0, edge - 0.55) * 1.15;
    const wet = c(x, y) * 0.6 + d(x, y) * 0.4;
    land.push(high < 0.36 ? "sea" : high < 0.41 ? "sand" : high > 0.86 ? "rock" : high > 0.77 ? "hills" : wet > 0.6 ? "forest" : wet < 0.26 && high < 0.56 ? "swamp" : "grass");
  }
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? "sea" : land[y * W + x]);
  const set = (x, y, v) => { land[y * W + x] = v; };

  // a clearing for the village, with something to chop round the edge
  for (let y = HOME.y - 13; y <= HOME.y + 13; y++) for (let x = HOME.x - 13; x <= HOME.x + 13; x++) {
    const q = far(x, y) + b(x * 2, y * 2) * 3;
    if (q < 9.5) set(x, y, r.chance(q > 7.5 ? 0.35 : 0.03) ? "forest" : "grass");
    else if (q < 13 && !["grass", "forest", "hills"].includes(get(x, y))) set(x, y, "grass");
  }
  set(HOME.x, HOME.y, "path");
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [0, 2]]) set(HOME.x + dx, HOME.y + dy, "path");

  // dungeons, each further out than the last, and always a way to walk there
  const turn = r() * Math.PI * 2;
  const sites = SITES.map((plan, n) => {
    let best = null;
    for (let t = 0; t < 400; t++) {
      const angle = turn + n * 2.4 + (r() - 0.5) * (0.4 + t / 60);
      const reach = plan.far + (r() - 0.5) * 3;
      const x = Math.round(HOME.x + Math.cos(angle) * reach);
      const y = Math.round(HOME.y + Math.sin(angle) * reach);
      if (x < 3 || y < 3 || x > W - 4 || y > H - 4) continue;
      const fits = ["grass", "forest", "hills", "sand"].includes(get(x, y)) ? 1 : get(x, y) === "sea" ? -1 : 0;
      if (!best || fits > best.fits) best = { x, y, fits };
      if (fits === 1) break;
    }
    return { ...plan, n, x: best.x, y: best.y };
  });
  for (const s of sites) {
    carve(get, set, s, s.n === 0);
    set(s.x, s.y, "grass");
    if (!canWalk(get(s.x, s.y + 1))) set(s.x, s.y + 1, "grass");
  }
  return { get, set, land, sites };
}

// Cheapest route home; whatever blocks it becomes a pass or a bridge
function carve(get, set, from, paved) {
  const cost = (x, y) => WALK[get(x, y)] ?? (get(x, y) === "sea" ? 9 : 7);
  const best = new Map([[from.y * W + from.x, 0]]);
  const came = new Map();
  const open = [[0, from.x, from.y]];
  while (open.length) {
    let m = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [d, x, y] = open[m];
    open[m] = open[open.length - 1];
    open.pop();
    if (x === HOME.x && y === HOME.y + 1) break;
    if (d > best.get(y * W + x)) continue;
    for (const [dx, dy] of Object.values(DIRS)) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
      const nd = d + cost(nx, ny);
      if (nd < (best.get(ny * W + nx) ?? Infinity)) { best.set(ny * W + nx, nd); came.set(ny * W + nx, y * W + x); open.push([nd, nx, ny]); }
    }
  }
  for (let c = (HOME.y + 1) * W + HOME.x; c !== undefined; c = came.get(c)) {
    const [x, y] = [c % W, (c / W) | 0];
    const now = get(x, y);
    if (now === "sea") set(x, y, "bridge");
    else if (now === "rock") set(x, y, "hills");
    else if (paved && now !== "path") set(x, y, "path");
  }
}

// How rough it is out there
export const wildLevel = (x, y) => Math.max(1, Math.round((far(x, y) - 8) * 0.8));

// ==========================================
// DUNGEONS
// ==========================================

export const DW = 38;
export const DH = 30;

export function makeFloor(site, floor) {
  for (let go = 0; ; go++) {
    const made = tryFloor(site, floor, dice(hash(site.seed, floor * 977, go)));
    if (made) return made;
  }
}

function tryFloor(site, floor, r) {
  const open = new Uint8Array(DW * DH);
  const is = (x, y) => x >= 0 && y >= 0 && x < DW && y < DH && open[y * DW + x] === 1;
  const dig = (x, y) => { open[y * DW + x] = 1; };
  const rooms = [];
  for (let t = 0; t < 90 && rooms.length < 8; t++) {
    const w = r.int(4, 8);
    const h = r.int(3, 6);
    const x = r.int(2, DW - w - 3);
    const y = r.int(3, DH - h - 3);
    if (rooms.some(o => x < o.x + o.w + 2 && o.x < x + w + 2 && y < o.y + o.h + 3 && o.y < y + h + 3)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  if (rooms.length < 5) return null;
  for (const o of rooms) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) dig(x, y);
  const tunnel = (p, q) => {
    let { cx: x, cy: y } = p;
    const across = r.chance(0.5);
    const goX = () => { while (x !== q.cx) { dig(x, y); x += Math.sign(q.cx - x); } };
    const goY = () => { while (y !== q.cy) { dig(x, y); y += Math.sign(q.cy - y); } };
    if (across) { goX(); goY(); } else { goY(); goX(); }
    dig(x, y);
  };
  for (let i = 1; i < rooms.length; i++) { // join each room to the nearest one before it
    const near = rooms.slice(0, i).sort((p, q) => Math.hypot(p.cx - rooms[i].cx, p.cy - rooms[i].cy) - Math.hypot(q.cx - rooms[i].cx, q.cy - rooms[i].cy))[0];
    tunnel(rooms[i], near);
  }
  for (let n = 0; n < 2; n++) tunnel(r.pick(rooms), r.pick(rooms)); // loops, so you can be chased properly

  const things = [];
  const thingAt = (x, y) => things.find(t => t.x === x && t.y === y);
  const flood = (sx, sy) => {
    const seen = new Set([sy * DW + sx]);
    const todo = [[sx, sy]];
    while (todo.length) {
      const [x, y] = todo.pop();
      for (const [dx, dy] of Object.values(DIRS)) {
        const c = (y + dy) * DW + x + dx;
        if (!is(x + dx, y + dy) || seen.has(c) || thingAt(x + dx, y + dy)?.solid) continue;
        seen.add(c);
        todo.push([x + dx, y + dy]);
      }
    }
    return seen;
  };
  const cells = open.reduce((n, v) => n + v, 0);
  const start = rooms[0];
  const up = { kind: "up", x: start.cx, y: start.cy };
  things.push(up);
  // put something down without blocking the way anywhere
  const put = (thing, room, corner = true) => {
    for (let t = 0; t < 30; t++) {
      const x = corner ? r.pick([room.x, room.x + room.w - 1]) : r.int(room.x, room.x + room.w - 1);
      const y = corner ? r.pick([room.y, room.y + room.h - 1]) : r.int(room.y, room.y + room.h - 1);
      if (thingAt(x, y) || Math.abs(x - up.x) + Math.abs(y - up.y) < 2) continue;
      const it = { ...thing, x, y, solid: true }; // stairs too: nobody should have to take them to get past
      things.push(it);
      const clear = flood(up.x, up.y).size === cells - things.filter(q => q.solid).length;
      it.solid = !!thing.solid;
      if (clear) return it;
      things.pop();
    }
    return null;
  };

  const byFar = rooms.slice(1).sort((p, q) => Math.hypot(q.cx - up.x, q.cy - up.y) - Math.hypot(p.cx - up.x, p.cy - up.y));
  const last = floor === site.floors;
  if (last) {
    const den = byFar[0];
    if (den.w < 5 || den.h < 4) return null;
    things.push({ kind: "boss", x: den.cx, y: den.cy, solid: true });
    if (flood(up.x, up.y).size !== cells - 1) return null;
  } else if (!put({ kind: "down" }, byFar[0], false)) return null;
  for (let n = r.int(2, 4), i = 0; i < n; i++) put({ kind: "chest", solid: true, mimic: r.chance(site.theme === "library" ? 0.25 : 0.1) }, r.pick(rooms.slice(1)));
  if (floor > 1 || last) put({ kind: "chest", solid: true, rich: true }, byFar[Math.min(1, byFar.length - 1)]);
  if (r.chance(0.45)) put({ kind: "fountain", solid: true }, r.pick(rooms), true);
  const faces = [];
  for (let y = 1; y < DH - 1; y++) for (let x = 1; x < DW - 1; x++) if (!is(x, y) && is(x, y + 1) && !thingAt(x, y + 1)) faces.push([x, y]);
  for (const [x, y] of r.shuffle(faces).slice(0, r.int(3, 5))) things.push({ kind: "vein", x, y, solid: true });
  things.forEach((t, i) => { t.id = i; });
  return { is, things, thingAt, rooms, up, last, families: THEMES[site.theme].families, level: site.level + floor - 1 };
}
export const wayTo = (floor, from, to, blocked) => path(DW, DH, from, (x, y) => x === to.x && y === to.y, (x, y) => floor.is(x, y) && !floor.thingAt(x, y)?.solid && !blocked?.(x, y), 900);
