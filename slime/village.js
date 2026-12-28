// The settlement: what's standing, who sleeps where, what the days bring.
import { BUILDINGS, CALLINGS, JOBS, NAMES, FAMILIES, ELITES, TIER } from "./data.js";
import { H, HOME, REACH, W, canWalk, far } from "./world.js";
import { give, metalFor, nextLevel, stats } from "./loot.js";
import { clamp, path } from "./kit.js";
import { HAIR, SKIN } from "./sprites.js";

export const HOUR = 600; // frames
export const DAY = HOUR * 24;
export const hourOf = s => (s.clock % DAY) / HOUR;
export const dayOf = s => Math.floor(s.clock / DAY) + 1;
export const isEvening = s => hourOf(s) >= 18 && hourOf(s) < 21;
export const isNight = s => hourOf(s) >= 21 || hourOf(s) < 6;

// ---------- buildings ----------

export const sizeOf = type => (BUILDINGS[type].small ? 1 : 2);
export const covers = (b, x, y) => x >= b.x && y >= b.y && x < b.x + sizeOf(b.type) && y < b.y + sizeOf(b.type);
export const buildingAt = (s, x, y) => s.built.find(b => covers(b, x, y));
export const standing = (s, type) => s.built.filter(b => b.type === type && b.done >= 1);
export const solid = b => b.type !== "flowers" && b.type !== "patch";
export const isFront = (b, x, y) => (sizeOf(b.type) === 1 || b.type === "patch" ? Math.abs(b.x - x) + Math.abs(b.y - y) === 1 || (b.type === "patch" && covers(b, x, y)) : y === b.y + 2 && x >= b.x && x <= b.x + 1);
export const priceOf = (type, level = 1) => ({ wood: BUILDINGS[type].wood * level, stone: (BUILDINGS[type].stone + (level > 1 ? 6 : 0)) * level });
export const canPay = (s, cost) => Object.entries(cost).every(([k, v]) => s[k] >= v);
export const pay = (s, cost) => { for (const [k, v] of Object.entries(cost)) s[k] -= v; };
export const MAX_LEVEL = 3;
export const beds = s => standing(s, "hut").reduce((n, b) => n + BUILDINGS.hut.beds + (b.level - 1), 0);
export const inVillage = (x, y) => far(x, y) <= REACH + 1;

export function canPlace(g, type, x, y) {
  const n = sizeOf(type);
  for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) {
    if (far(i, j) > REACH || !["grass", "sand", "stump", "path"].includes(g.world.get(i, j)) || buildingAt(g.s, i, j)) return false;
    if (i === g.s.at.x && j === g.s.at.y) return false;
    if (g.s.folk.some(f => f.x === i && f.y === j && f.state !== "party")) return false;
  }
  // keep doorsteps clear, this one's and everyone else's
  if (n === 2 && [0, 1].every(i => !canWalk(g.world.get(x + i, y + 2)) || (buildingAt(g.s, x + i, y + 2) && solid(buildingAt(g.s, x + i, y + 2))))) return false;
  return !(type !== "flowers" && type !== "patch" && g.s.built.some(b => sizeOf(b.type) === 2 && b.type !== "patch" && b.y + 2 >= y && b.y + 2 < y + n && b.x < x + n && b.x + 2 > x));
}
export function place(g, type, x, y) {
  const b = { id: ++g.s.serial, type, x, y, level: 1, done: 0 };
  g.s.built.push(b);
  return b;
}
// one swing of a hammer
export function hammer(g, b, much) {
  const before = b.done;
  b.done = Math.min(1, b.done + much / (sizeOf(b.type) === 1 ? 4 : 8 + b.level * 4));
  if (before < 1 && b.done >= 1) {
    settle(g.s);
    news(g, "built", { what: b.type, n: b.level });
    g.toast(`${BUILDINGS[b.type].name} finished!`, "hammer");
    g.sound.fanfare("small");
  }
}

// ---------- people ----------

export const TRAITS = ["grumpy", "cheerful", "nervous", "poetic", "boastful", "punny"];
export function newFolk(g, { calling, trait, x = HOME.x, y = HOME.y } = {}) {
  const { r, s } = g;
  const taken = new Set([...s.folk.map(f => f.name), s.hero.name]);
  const free = NAMES.filter(n => !taken.has(n));
  const id = ++s.serial;
  calling ??= r.pick(["bruiser", "medic", "hexer", "sneak"]);
  const who = {
    id, name: free.length ? r.pick(free) : `${r.pick(NAMES)} The ${["Second", "Third", "Other", "Spare"][id % 4]}`, calling, trait: trait ?? r.pick(TRAITS), knack: r.pick(Object.keys(JOBS)),
    look: { head: r.pick(calling === "medic" ? ["hood", "bun", "long"] : calling === "hexer" ? ["hat", "beard", "long"] : ["short", "beard", "bun", "long", "short"]), hair: r.int(0, HAIR.length - 1), skin: r.int(0, SKIN.length - 1), ink: r.pick(["green", "red", "violet", "teal", "yellow", "brown", "ice"]) },
    level: Math.max(1, s.hero.level - r.int(0, 2)), exp: 0, gear: { hand: null, body: null, off: null, head: null, charm: null },
    job: null, x, y, ox: 0, oy: 0, dir: "down", state: "idle", since: 0,
    needs: { food: r.int(60, 95), rest: r.int(60, 95), fun: r.int(50, 85), safe: 70 },
    like: r.int(15, 30), pals: {}, knows: [], said: [], wish: null, home: null, low: 0
  };
  const t = stats(who);
  who.hp = t.hp;
  who.mp = t.mp;
  s.folk.push(who);
  settle(s);
  return who;
}
export const folkById = (s, id) => s.folk.find(f => f.id === id);
export const party = s => s.party.map(id => (id === 0 ? s.hero : folkById(s, id))).filter(Boolean);
export const villagers = s => s.folk.filter(f => f.state !== "party");
// Nobody is cheerful on an empty stomach, however good the beds are
export const mood = f => Math.round((f.needs.food * 0.35 + f.needs.rest * 0.25 + f.needs.fun * 0.2 + f.needs.safe * 0.2) * (f.needs.food < 8 ? 0.45 : 1));
export const jobPlaces = s => s.built.filter(b => b.done >= 1 && BUILDINGS[b.type].job).map(b => ({ job: BUILDINGS[b.type].job, b }));
export const workplace = (s, f) => s.built.find(b => b.id === f.post && b.done >= 1);
export const knackOf = f => JOBS[f.knack].name.toLowerCase();

// One post per building, two for a level 3
export const postsAt = b => (b.level >= 3 ? 2 : 1);
export const workersAt = (s, b) => s.folk.filter(f => f.post === b.id);
export function employ(s, f, b) {
  f.post = b?.id ?? null;
  f.job = b ? BUILDINGS[b.type].job : null;
}
export function dismiss(g, f) { // out of the village for good
  g.s.folk.splice(g.s.folk.indexOf(f), 1);
  g.s.party = g.s.party.filter(id => id !== f.id);
  settle(g.s);
}
// hand out beds, first come first served
export function settle(s) {
  const huts = standing(s, "hut").map(b => ({ id: b.id, left: BUILDINGS.hut.beds + b.level - 1 }));
  for (const f of s.folk) { const h = huts.find(q => q.id === f.home && q.left > 0); if (h) h.left--; else f.home = null; }
  for (const f of s.folk) if (!f.home) { const h = huts.find(q => q.left > 0); if (h) { f.home = h.id; h.left--; } }
  for (const f of s.folk) if (f.post && !s.built.some(b => b.id === f.post)) employ(s, f, null);
}

// ---------- news ----------

// Things that happened. People remember a few each, and pass them on, and every
// time one is passed on it grows a bit.
export function news(g, kind, data = {}, witnesses) {
  const item = { id: ++g.s.serial, kind, day: dayOf(g.s), ...data };
  g.s.news.push(item);
  if (g.s.news.length > 24) g.s.news.shift();
  const saw = witnesses ?? g.r.shuffle(villagers(g.s)).slice(0, 2);
  for (const f of saw) if (f.id) hear(g.s, f, { id: item.id, hops: 0 });
  return item;
}
export function hear(s, f, fact) {
  const old = f.knows.find(k => k.id === fact.id);
  if (old) return false;
  f.knows.push(fact);
  f.knows = f.knows.filter(k => s.news.some(n => n.id === k.id)).slice(-6);
  return true;
}
export function gossip(g, a, b) {
  const fresh = a.knows.filter(k => k.hops < 4 && !b.knows.some(q => q.id === k.id));
  if (!fresh.length) return false;
  const k = g.r.pick(fresh);
  return hear(g.s, b, { id: k.id, hops: k.hops + 1, from: a.name });
}

// ---------- what people want ----------

export function makeWish(g, f) {
  const { r, s } = g;
  const level = s.hero.level;
  const missing = ["pub", "shop", "smithy", "patch", "shrine", "tower", "flowers"].filter(t => !s.built.some(b => b.type === t));
  const met = Object.keys(s.kills).map(k => k.split(":")[0]);
  const family = r.pick(met.length ? met : ["slime", "rat"]);
  const kinds = [["bits", 4], ["hunt", 4], ["snack", 2]];
  if (missing.length) kinds.push(["build", 3]);
  const kind = r.weighted(kinds);
  const pays = r.weighted([["gold", 5], ["gear", 3], ["ore", 2]]);
  const n = kind === "hunt" ? r.int(4, 7) : r.int(2, 4);
  f.wish = { kind, pays, n, told: false, level };
  if (kind === "bits") f.wish.family = family;
  if (kind === "hunt") { f.wish.family = family; f.wish.from = huntCount(s, family); }
  if (kind === "build") f.wish.what = r.pick(missing);
}
export const huntCount = (s, family) => Object.entries(s.kills).reduce((n, [k, v]) => n + (k.startsWith(family + ":") ? v : 0), 0);
const bitsOf = (s, family) => Object.entries(s.bits).filter(([k]) => k.startsWith(family + ":"));
export function wishState(s, f) { // [have, need]
  const w = f.wish;
  if (w.kind === "bits") return [Math.min(w.n, bitsOf(s, w.family).reduce((n, [, v]) => n + v, 0)), w.n];
  if (w.kind === "hunt") return [clamp(huntCount(s, w.family) - w.from, 0, w.n), w.n];
  if (w.kind === "snack") return [s.soups.some(p => p.n > 0) ? 1 : 0, 1];
  return [standing(s, w.what).length ? 1 : 0, 1];
}
export function takeWish(s, f) { // hand over what they asked for
  const w = f.wish;
  if (w.kind === "bits") {
    let left = w.n;
    for (const [k, v] of bitsOf(s, w.family).sort()) { const n = Math.min(left, v); give(s.bits, k, -n); left -= n; }
  }
  if (w.kind === "snack") { const p = s.soups.find(q => q.n > 0); p.n--; s.soups = s.soups.filter(q => q.n > 0); f.needs.food = 100; }
}
export const wishText = w => ({
  bits: `${w.n} ${FAMILIES[w.family]?.drop}${w.n > 1 && !["Goo", "Dust", "Gravel"].includes(FAMILIES[w.family]?.drop) ? "s" : ""}`,
  hunt: `${w.n} ${FAMILY_PLURAL[w.family]} dealt with`, snack: "a hot soup", build: `a ${BUILDINGS[w.what]?.name.toLowerCase().replace("the ", "")}`
}[w.kind]);
export const FAMILY_PLURAL = { slime: "slimes", rat: "rats", bat: "bats", shroom: "mushrooms", snake: "snakes", crab: "crabs", skeleton: "skeletons", ghost: "ghosts", eye: "eyeballs", golem: "golems", wizard: "wizards", knight: "knights", mimic: "mimics", dragon: "dragons" };

// ---------- the passing of time ----------

export function tickVillage(g) {
  const { s, r } = g;
  const was = s.clock++;
  if (Math.floor(was / HOUR) === Math.floor(s.clock / HOUR)) return;
  const hour = Math.floor(hourOf(s));
  if (hour === 6) dawn(g);
  // word gets round about spare beds
  if (hour > 6 && hour < 20 && beds(s) > s.folk.length && s.food >= 3 && r.chance(standing(s, "pub").length ? 0.6 : 0.4)) arrival(g);
  if (hour === 21 && dayOf(s) >= s.nextRaid) startRaid(g);
}
function arrival(g) {
  const { r, world } = g;
  for (let t = 0; t < 60; t++) {
    const a = r() * 6.3;
    const [x, y] = [Math.round(HOME.x + Math.cos(a) * 11), Math.round(HOME.y + Math.sin(a) * 11)];
    if (!canWalk(world.get(x, y)) || !route(g, { x, y }, (i, j) => i === HOME.x && j === HOME.y + 1)) continue;
    const f = newFolk(g, { x, y });
    f.state = "arrive";
    f.path = null;
    news(g, "arrived", { who: f.name });
    g.toast(`${f.name} has come to stay`, "heart");
    return f;
  }
}
function dawn(g) {
  const { s, r } = g;
  settle(s);
  s.stock = null; // the shop gets a delivery
  s.dug = {};     // and the hills can be dug again
  s.blessed = false;
  let walkouts = 0; // one a morning, and never the last two
  for (const f of [...s.folk]) {
    if (f.state === "party") continue;
    f.low = mood(f) < 25 ? f.low + 1 : 0;
    if (f.low >= 2 && s.folk.length > 2 && !walkouts++) { f.state = "leave"; f.path = null; g.toast(`${f.name} has had enough`, "alarm"); news(g, "left", { who: f.name }); continue; }
    if (!f.wish && r.chance(0.45)) makeWish(g, f);
  }
  g.save();
}

function startRaid(g) {
  const { s, r, world } = g;
  s.nextRaid = dayOf(s) + r.int(2, 4);
  const guards = standing(s, "tower").reduce((n, b) => n + b.level, 0);
  if (s.folk.length < 4 || r.chance(guards * 0.2)) return;
  const level = Math.max(1, s.hero.level - 1);
  const family = r.pick(["rat", "bat", "skeleton", "slime"]);
  const a = r() * 6.3;
  let n = 0;
  for (let t = 0; t < 40 && n < Math.min(4, 1 + (s.folk.length >> 2)); t++) {
    const b = a + (r() - 0.5);
    const [x, y] = [Math.round(HOME.x + Math.cos(b) * 13), Math.round(HOME.y + Math.sin(b) * 13)];
    if (!canWalk(world.get(x, y)) || g.raiders.some(q => q.x === x && q.y === y)) continue;
    g.raiders.push(newRoamer(r, { family, level, x, y, state: "raid" }));
    n++;
  }
  if (n) { g.toast("Raiders! To the village!", "alarm"); g.sound.alarm(); }
}

export function newRoamer(r, { family, level, x, y, state = "roam", elite }) {
  const tier = Math.floor((level - 1) / TIER);
  elite ??= r.chance(0.07) ? r.pick(Object.keys(ELITES)) : null;
  return { family, level, tier, elite, x, y, ox: 0, oy: 0, dir: "down", state, since: 0, nerve: r(), hp: 3 };
}
export const kindOf = (family, level) => {
  const f = FAMILIES[family];
  const tier = Math.floor((level - 1) / TIER);
  const [name, ink] = f.tiers[tier % f.tiers.length];
  const lap = Math.floor(tier / f.tiers.length);
  return { name: lap ? `${name} ${"+".repeat(lap)}` : name, ink, key: `${family}:${tier}`, tier };
};

export const freeOutside = g => (x, y) => {
  if (!canWalk(g.world.get(x, y)) || g.world.sites.some(t => t.x === x && t.y === y)) return false;
  const b = buildingAt(g.s, x, y);
  return !b || !solid(b);
};
export const route = (g, from, there) => { // somewhere that fits, and that you can stand on
  const free = freeOutside(g);
  return path(W, H, from, (x, y) => there(x, y) && free(x, y), free, 1500);
};

// What a day's work comes to
export function produce(g, f, b) {
  const { s, r } = g;
  const good = (f.knack === f.job ? 1.5 : 1) * (0.6 + mood(f) / 125) * (0.6 + b.level * 0.4);
  const n = base => Math.floor(base * good + r());
  if (f.job === "farmer") s.food += n(1.15);
  if (f.job === "lumberer") s.wood += n(2.5);
  if (f.job === "digger") { s.stone += n(1.8); if (r.chance(0.22 * good)) give(s.ore, metalFor(s.hero.level)); }
  if (f.job === "smith" && s.stone > 2 && r.chance(0.5 * good)) { s.stone--; give(s.ore, metalFor(s.hero.level)); }
  if (f.job === "trader") s.gold += n(1.5 + s.folk.length * 0.5 + s.hero.level * 0.4);
  if (f.job === "barkeep") for (const o of villagers(s)) if (Math.hypot(o.x - b.x, o.y - b.y) < 5) o.needs.fun = Math.min(100, o.needs.fun + 14 * good);
  if (f.job === "vicar") for (const o of villagers(s)) o.needs.safe = Math.min(100, o.needs.safe + 5 * good);
}
export function gainExp(who, n) { // returns levels gained
  let up = 0;
  who.exp += n;
  while (who.exp >= nextLevel(who.level) && who.level < 60) {
    const before = stats(who);
    who.exp -= nextLevel(who.level);
    who.level++;
    up++;
    const now = stats(who);
    who.hp += now.hp - before.hp;
    who.mp += now.mp - before.mp;
  }
  return up;
}
export const callingOf = who => CALLINGS[who.calling].name;
