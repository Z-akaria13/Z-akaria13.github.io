// Stuff: what it's worth, where it comes from, and what happens when you hit it
// with a hammer or boil it.
import { AFFIXES, CALLINGS, FAMILIES, GEAR, METALS, RARITY, SLOTS, SPELLS, TIER } from "./data.js";
import { clamp, roman } from "./kit.js";

export const metalFor = level => METALS.reduce((n, m, i) => (level >= m.from ? i : n), 0);
const TYPES = Object.keys(GEAR);
const NOUN = { dagger: "Dagger", sword: "Sword", axe: "Axe", mace: "Mace", staff: "Staff", mail: "Mail", robe: "Robe", shield: "Shield", hat: "Hat", charm: "Charm" };

// ---------- gear ----------

const size = (key, level, roll) => {
  const a = AFFIXES[key];
  return Math.max(1, Math.round(Math.min(a.cap ?? 999, a.base + a.per * level) * roll));
};
export const affixRange = (key, level) => [size(key, level, 0.8), size(key, level, 1.25)];

export function rollRarity(r, luck = 0, floor = 0) {
  const n = r.weighted(RARITY.map((q, i) => [i, q.weight * (i ? 1 + luck / 60 * i : 1)]));
  return Math.max(floor, n);
}

// Everything is optional: leave it all out and you get whatever turns up.
export function makeGear(r, level, { type = r.pick(TYPES), rarity = 0, metal = metalFor(level), essences = [], maker } = {}) {
  const base = GEAR[type];
  const keys = [...new Set(essences)];
  while (keys.length < Math.min(4, rarity)) {
    const k = r.pick(Object.keys(AFFIXES));
    if (!keys.includes(k)) keys.push(k);
  }
  const affixes = keys.map(k => ({ k, v: size(k, level, r.near(1, 0.2) + rarity * 0.03) }));
  const item = { id: Math.floor(r() * 1e9), type, slot: base.slot, level, rarity, metal, affixes, plus: 0 };
  if (maker) item.maker = maker;
  item.name = nameGear(r, item);
  return item;
}
function nameGear(r, { type, rarity, metal, affixes }) {
  if (rarity === 4) return r.pick(GEAR[type].legends);
  const noun = `${METALS[metal].name} ${NOUN[type]}`;
  const [a, b] = affixes;
  if (!a) return noun;
  if (!b) return r.chance(0.5) ? `${AFFIXES[a.k].pre} ${noun}` : `${noun} ${AFFIXES[a.k].post}`;
  return `${AFFIXES[a.k].pre} ${noun} ${AFFIXES[b.k].post}`;
}
export const fullName = item => item.name + (item.plus ? ` +${item.plus}` : "");
export const gearInk = item => (item.rarity === 4 ? "orange" : METALS[item.metal].ink);

// What wearing it adds, as { atk, def, hp, ... }
export function gearStats(item) {
  const base = GEAR[item.type];
  const heft = (2 + 1.5 * item.level) * (1 + item.rarity * 0.06) * (1 + item.plus * 0.1);
  const out = {};
  const add = (k, v) => { if (v) out[k] = (out[k] ?? 0) + Math.round(v); };
  add("atk", (base.atk ?? 0) * heft);
  add("def", (base.def ?? 0) * heft * 0.62);
  add("hp", (base.hp ?? 0) * (4 + item.level * 1.6));
  add("mp", (base.mp ?? 0) * (2 + item.level * 0.8));
  add("spd", base.spd ?? 0);
  add("crt", base.crt ?? 0);
  for (const { k, v } of item.affixes) add({ pow: "atk", grd: "def" }[k] ?? k, v);
  return out;
}
export const worth = item => Math.round((5 + 3.2 * item.level ** 1.3) * (1 + item.rarity * 0.9) * (1 + item.plus * 0.3));

// ---------- people wearing it ----------

export const nextLevel = level => Math.floor(14 * level ** 1.75 + 8);
export function stats(who) {
  const c = CALLINGS[who.calling];
  const L = who.level;
  const s = {
    hp: (16 + 5.2 * L) * c.hp, mp: (4 + 2 * L) * c.mp, atk: (4 + 1.3 * L) * c.atk, def: (2 + 0.8 * L) * c.def, spd: (5 + 0.5 * L) * c.spd,
    crt: 4, lif: 0, reg: 0, thn: 0, fir: 0, ice: 0, zap: 0, xp: 0, gld: 0, lck: 0
  };
  for (const item of Object.values(who.gear)) if (item) for (const [k, v] of Object.entries(gearStats(item))) s[k] += v;
  for (const k of ["hp", "mp", "atk", "def", "spd"]) s[k] = Math.round(s[k]);
  return s;
}
export const spellsOf = who => Object.entries(CALLINGS[who.calling].learns).filter(([l]) => who.level >= +l).map(([, k]) => k);
export const learnsAt = (who, level) => SPELLS[CALLINGS[who.calling].learns[level]];

// One number for "is this better?", leaning towards what that person is good with
export function score(item, who) {
  if (!item) return 0;
  const s = gearStats(item);
  const c = CALLINGS[who.calling];
  const caster = c.mp > 1;
  const w = { atk: caster ? 0.7 : 1.5, def: 1.6, hp: 0.35, mp: caster ? 0.9 : 0.25, spd: 0.9, crt: 0.4, lif: 0.35, reg: 1, thn: 0.4, fir: 1, ice: 1.05, zap: 1, xp: 0.18, gld: 0.08, lck: 0.12 };
  const total = Object.entries(s).reduce((n, [k, v]) => n + v * w[k], 0);
  return total * (c.likes.includes(item.type) ? 1.15 : 1);
}
export function wearBest(who, bag) {
  const changed = [];
  for (const slot of Object.keys(SLOTS)) {
    const best = bag.filter(i => i.slot === slot).sort((a, b) => score(b, who) - score(a, who))[0];
    if (best && score(best, who) > score(who.gear[slot], who) + 0.01) { wear(who, best, bag); changed.push(best); }
  }
  return changed;
}
export function wear(who, item, bag) {
  bag.splice(bag.indexOf(item), 1);
  if (who.gear[item.slot]) bag.push(who.gear[item.slot]);
  who.gear[item.slot] = item;
  const s = stats(who);
  who.hp = Math.min(who.hp, s.hp);
  who.mp = Math.min(who.mp, s.mp);
}
export function takeOff(who, slot, bag) {
  if (!who.gear[slot]) return;
  bag.push(who.gear[slot]);
  who.gear[slot] = null;
  const s = stats(who);
  who.hp = Math.min(who.hp, s.hp);
  who.mp = Math.min(who.mp, s.mp);
}

// ---------- monster bits ----------

// Kept as "family:grade". Grades follow monster tiers, so deeper bits are stronger.
const GRADES = ["Cheap", "Decent", "Proper", "Posh", "Regal", "Mythic"];
export const gradeOf = level => Math.max(1, Math.floor((level - 1) / TIER) + 1);
export function bit(key) {
  const [family, g] = key.split(":");
  const grade = +g;
  const f = FAMILIES[family];
  const n = Math.min(GRADES.length, grade) - 1;
  return {
    key, family, grade, essence: f.essence,
    name: `${GRADES[n]} ${f.drop}${grade > GRADES.length ? roman(grade - GRADES.length + 1) : ""}`,
    ink: f.tiers[(grade - 1) % f.tiers.length][1], level: (grade - 1) * TIER + 3
  };
}
export const give = (bag, key, n = 1) => { bag[key] = (bag[key] ?? 0) + n; if (bag[key] <= 0) delete bag[key]; };
export const bitsIn = s => Object.keys(s.bits).map(bit).sort((a, b) => b.grade - a.grade || a.family.localeCompare(b.family));

// ---------- the forge ----------

// ORE pieces of metal, plus a monster bit for every slot the smithy allows. The
// metal decides how strong it is and the bits decide what it's like.
export const ORE = 3;
export const forgeCost = metal => 6 + METALS[metal].from * 5;
export function forgePlan(type, metal, bits, bonus = 0) {
  const top = (METALS[metal + 1]?.from ?? 34) - 1;
  const lo = clamp(METALS[metal].from + bonus, 1, top);
  const hi = Math.max(lo, Math.min(top, lo + 2));
  return { type, metal, bits, lo, hi };
}
export function forge(r, plan, { knack = 0, luck = 0, maker } = {}) {
  const triumph = r.chance(0.12 + knack * 0.04 + luck / 500);
  const rarity = Math.min(4, plan.bits.length + (triumph ? 1 : 0));
  // better bits lift the level a touch, so a fancy bone is never wasted on wood
  const lift = plan.bits.length ? Math.round(plan.bits.reduce((n, b) => n + b.level, 0) / plan.bits.length / 6) : 0;
  const item = makeGear(r, r.int(plan.lo, plan.hi) + lift, { type: plan.type, metal: plan.metal, rarity, essences: plan.bits.map(b => b.essence), maker });
  return { item, triumph };
}
export const temperCost = item => ({ ore: item.plus + 1, gold: Math.round(worth(item) * 0.4 * (item.plus + 1)) });
export const MAX_PLUS = 5;
export function melt(r, item) {
  return { metal: item.metal, n: 1 + (r.chance(0.4) ? 1 : 0) + (item.rarity > 1 ? 1 : 0) };
}

// ---------- the pot ----------

// Two bits and a vegetable. What a soup does comes from what's in it, so every
// pair is a recipe and nobody has to write them down.
const KITCHEN = {
  reg: "heal", hp: "heal", lif: "heal", mp: "mind", xp: "mind", pow: "might", crt: "might", grd: "guard", thn: "guard",
  spd: "haste", lck: "luck", gld: "luck", fir: "fir", ice: "ice", zap: "zap"
};
const DISH = { heal: "Broth", mind: "Bisque", might: "Stew", guard: "Chowder", haste: "Espresso", luck: "Alphabet Soup", fir: "Vindaloo", ice: "Gazpacho", zap: "Fizz" };
export const BOMBS = ["fir", "ice", "zap"];
export function cook(a, b) {
  const [x, y] = [a, b].sort((p, q) => p.key.localeCompare(q.key));
  const [p, q] = [KITCHEN[a.essence], KITCHEN[b.essence]];
  const grade = (a.grade + b.grade) / 2;
  const make = (kind, much) => {
    if (kind === "heal") return { k: kind, v: Math.round((14 + 17 * grade) * much) };
    if (kind === "mind") return { k: kind, v: Math.round((5 + 8 * grade) * much) };
    if (BOMBS.includes(kind)) return { k: kind, v: Math.round((10 + 13 * grade) * much) };
    return { k: kind, v: Math.round(3 * much) }; // battles it lasts
  };
  const effects = p === q ? [make(p, 1.8)] : [make(p, 1), make(q, 1)];
  const first = effects.find(e => BOMBS.includes(e.k)) ?? effects[0];
  const [da, db] = [FAMILIES[x.family].drop, FAMILIES[y.family].drop];
  const name = da === db ? `Cream Of ${da}` : `${da} & ${db} ${DISH[first.k]}`;
  return { name: name + (Math.round(grade) > 1 ? roman(Math.round(grade)) : ""), effects, n: 2 };
}
const TASTES = { heal: v => `heals ${v}`, mind: v => `${v} MP`, might: v => `attack up, ${v} fights`, guard: v => `defence up, ${v} fights`, haste: v => `speed up, ${v} fights`, luck: v => `loot up, ${v} fights`, fir: v => `${v} fire to all foes`, ice: v => `${v} ice to all foes`, zap: v => `${v} zap to all foes` };
export const tastes = soup => soup.effects.map(e => TASTES[e.k](e.v)).join(", ");
export const isBomb = soup => soup.effects.some(e => BOMBS.includes(e.k));
export function addSoup(soups, soup) {
  const same = soups.find(o => o.name === soup.name);
  if (same) same.n += soup.n;
  else soups.push(soup);
}

// The things you can always buy
export const GOODS = {
  herb: { name: "Medicinal Kale", says: "Heals about a third", price: 8, icon: "herb", ink: "green" },
  salts: { name: "Smelling Salts", says: "Wakes the fallen", price: 45, icon: "salts", ink: "teal" },
  scone: { name: "Homeward Scone", says: "Straight back to the fire", price: 20, icon: "scone", ink: "orange" },
  torch: { name: "Torch", says: "See further underground", price: 10, icon: "torch", ink: "grey" }
};
