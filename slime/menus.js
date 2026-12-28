// Everything you do through a black box with an arrow in it.
import { K } from "../console/pixel-kit.js";
import { AFFIXES, BUILDINGS, CALLINGS, FAMILIES, GEAR, JOBS, METALS, RARITY, SLOTS, SPELLS } from "./data.js";
import * as loot from "./loot.js";
import * as v from "./village.js";
import { HOME, REACH, DW, DH, H, W } from "./world.js";
import { HAIR, INKS, SKIN, building as picture, critter, icon, monster, person, siteWork } from "./sprites.js";
import { Menu, Say, bar, box, card, centre, dim, grand, panel, right, wait, wrap, write } from "./ui.js";
import { MASTERY, masteryOf } from "./battle.js";
import { askFavour, greetNew, joining, refusing, speak, thanks } from "./talk.js";

const say = function* (text, who) { yield new Say(text, { who }); };
export function* ask(g, text, options, who) {
  const s = g.show(new Say(text, { who }));
  yield s;
  s.t = 30;
  const m = new Menu(options.map((t, i) => ({ text: t, value: i })), { x: 0, y: 0 });
  m.x = 230 - m.w;
  m.y = 120 - m.h;
  const pick = yield m;
  g.hide(s);
  return pick;
}

// ---------- describing things ----------

const SAYS = { atk: "Attack", def: "Defence", hp: "Max HP", mp: "Max MP", spd: "Speed", ...Object.fromEntries(Object.entries(AFFIXES).filter(([k]) => !["pow", "grd", "hp", "mp", "spd"].includes(k)).map(([k, a]) => [k, a.says])) };
const nice = t => t[0].toUpperCase() + t.slice(1);
const figure = (k, n) => (SAYS[k][0] === "%" ? [nice(SAYS[k].slice(2)), `${n}%`] : [nice(SAYS[k]), `${n}`]);
const inkOf = item => K[{ bone: "P6", green: "G3", blue: "B2", violet: "U2", orange: "O3" }[RARITY[item.rarity].ink]];
const clip = (t, n) => (t.length > n ? `${t.slice(0, n - 2).trim()}..` : t);
const rowFor = (item, extra) => ({ text: clip(loot.fullName(item), 29), icon: icon(item.type, loot.gearInk(item)), colour: inkOf(item), value: item, right: extra });

// The bottom half of the screen: what a thing is, next to what you've got
function sheet() {
  return {
    item: null, than: null,
    draw(L) {
      box(L, 4, 106, 232, 68);
      const { item, than } = this;
      if (!item?.type) { if (this.text) wrap(this.text, 36).slice(0, 5).forEach((t, i) => write(L, 12, 114 + i * 11, t, K.C6)); return; }
      const now = loot.gearStats(item);
      const was = than ? loot.gearStats(than) : {};
      L.blit(icon(item.type, loot.gearInk(item)), 12, 111);
      write(L, 26, 113, `${RARITY[item.rarity].name} ${item.type}, level ${item.level}`, inkOf(item));
      const keys = [...new Set([...Object.keys(now), ...Object.keys(was)])].filter(k => now[k] || was[k]);
      keys.slice(0, 8).forEach((k, i) => {
        const x = 12 + (i % 2) * 112;
        const y = 125 + (i >> 1) * 11;
        const [label, n] = figure(k, now[k] ?? 0);
        const by = (now[k] ?? 0) - (was[k] ?? 0);
        write(L, x, y, label, K.C6);
        right(L, x + 82, y, n);
        if (this.compare && by) right(L, x + 106, y, (by > 0 ? "+" : "") + by, by > 0 ? K.G3 : K.O3);
      });
      if (item.maker) right(L, 229, 113, `by ${item.maker}`.slice(0, 13), K.C5);
    }
  };
}
const needsBar = (L, x, y, n, name) => { write(L, x, y, name, K.C6); bar(L, x + 30, y + 2, 50, n / 100, n < 30 ? [K.O0, K.O2, K.O3] : n < 60 ? [K.Y0, K.Y1, K.Y2] : [K.G1, K.G2, K.G3]); };
const FACE = f => { const m = v.mood(f); return m > 75 ? ["glowing", K.G3] : m > 55 ? ["content", K.G3] : m > 38 ? ["so-so", K.Y2] : m > 22 ? ["fed up", K.O3] : ["miserable", K.O2]; };
const DOING = { idle: "having a think", wander: "out for a wander", loiter: "standing about", toWork: "off to work", haul: "carrying logs", drop: "stacking logs", toSite: "off to help build", build: "hammering", toEat: "off to eat", eat: "eating", toFun: "looking for fun", fun: "having fun", chat: "gossiping", toBed: "off to bed", sleep: "asleep", flee: "running for it", hide: "hiding", patrol: "on patrol", defend: "seeing off raiders", arrive: "just arriving", leave: "leaving for good", party: "with you" };

function profile(f, g, y = 6) { // everything you can tell by looking
  return {
    draw(L) {
      box(L, 4, y, 232, 82, f.name);
      L.blit(person(f.look, "down", (g.t >> 4) & 1), 12, y + 10);
      write(L, 34, y + 9, `${nice(f.trait)} ${v.callingOf(f).toLowerCase()}, level ${f.level}`);
      write(L, 34, y + 20, `Good at being a ${v.knackOf(f)}`, K.C6);
      const doing = f.state === "work" ? JOBS[f.job]?.verb ?? "working" : DOING[f.state];
      write(L, 34, y + 31, nice(doing ?? "busy"), K.Y2);
      const [word, c] = FACE(f);
      right(L, 228, y + 31, word, c);
      [["food", "Food"], ["rest", "Rest"], ["fun", "Fun"], ["safe", "Safe"]].forEach(([k, n], i) => needsBar(L, 12 + (i % 2) * 90, y + 44 + (i >> 1) * 10, f.needs[k], n));
      for (let i = 0; i < 5; i++) L.blit(icon("heart", "red"), 190 + i * 8, y + 42 + (f.like > i * 20 ? 0 : 200));
      const [id, n] = Object.entries(f.pals).sort((a, b) => b[1] - a[1])[0] ?? [];
      const pal = +id === 0 ? g.s.hero : v.folkById(g.s, +id);
      write(L, 12, y + 67, f.wish?.told ? `Wants ${v.wishText(f.wish)} (${v.wishState(g.s, f).join("/")})` : pal && n > 1 ? `Pals with ${pal.name}` : f.home ? "Has a bed" : "Sleeps in a hedge", K.C6);
    }
  };
}

// ==========================================
// THE TITLE, AND WHO YOU ARE
// ==========================================

const NAMES = ["Sir Loin", "Al Dente", "Sue Nami", "Eve Hill", "Ty Coon", "Dame Ede", "Rex Ham", "Ida Down", "Bea Ware", "Art Ful"];

function* title(g, music) {
  g.onTitle = true;
  g.s = null;
  g.windows = [];
  g.sound.music("title");
  const parade = Object.keys(FAMILIES);
  const art = g.show({
    draw(L) {
      const t = g.t;
      L.rect(0, 0, 240, 176, K.C0);
      for (let n = 0; n < 40; n++) L.set((n * 67 + 13) % 240, (n * 41) % 100, (t >> 5) + n & 7 ? K.C4 : K.P6);
      const word = (x, y, text, low, paint) => { grand(L, x + 1, y + 1, text, low); grand(L, x, y, text, paint); };
      word(50, 12, "SLIME", K.G1, (x, y) => (y < 6 ? K.G4 : y < 10 ? K.G3 : K.G2));
      word(117, 12, "&", K.C3, K.P6);
      word(61, 32, "PUNISHMENT", K.O0, (x, y) => (y < 6 ? K.Y2 : y < 10 ? K.O3 : K.O2));
      L.blit(monster("slime", "green"), 146, -16 + (t % 60 < 30 ? 0 : 1));
      centre(L, 120, 54, "A small quest with a lot of grinding", K.C6);
      L.rect(0, 160, 240, 16, K.G2); L.rect(0, 160, 240, 1, K.G3);
      for (let i = 0; i < parade.length; i++) { // the regulars, on their way to work
        const x = ((i * 24 + t / 3) % (parade.length * 24)) - 24;
        const tiers = FAMILIES[parade[i]].tiers;
        L.blit(critter(parade[i], tiers[Math.floor(t / 900 + i) % tiers.length][1]), Math.round(x), 145 - ((t >> 4) + i & 1));
      }
    }
  });
  for (;;) {
    const has = g.hasSave();
    const m = new Menu([...(has ? [{ text: "Carry on", value: "load" }] : []), { text: "New game", value: "new" }, { text: "How to play", value: "help" }], { x: 78, y: 70, w: 92, cancel: false });
    const pick = yield m;
    if (pick === "help") {
      yield card(L => {
        box(L, 4, 4, 232, 168, "How to play");
        const [a, b] = g.desktop ? ["Z", "X"] : ["A", "B"];
        wrap(`Arrows or WASD to walk. ${a} talks, chops, opens and hits. ${b} is the menu, and backs out.\n \nFight things for bits and gold. Boil the bits into soup or hammer them into swords.\n \nBuild huts and people will come. Listen to them: they tell you what's wrong and where the good chests are. Take two along and they'll fight as they see fit.\n \nWalk up behind a monster to catch it napping.`.replace("Arrows or WASD", g.desktop ? "Arrows or WASD" : "The pad"), 36).forEach((l, i) => write(L, 12, 14 + i * 10, l));
      });
      continue;
    }
    if (pick === "load") { if (g.load()) break; yield* say("That save has gone mouldy. Sorry."); continue; }
    if (has && (yield* ask(g, "There's already a village out there. Start again and it's gone.", ["Keep it", "Start again"])) !== 1) continue;
    const who = yield* makeHero(g);
    if (!who) continue;
    g.hide(art);
    yield* prologue(g, who.name);
    g.begin(who.look, who.name);
    break;
  }
  g.windows = [];
  g.onTitle = false;
  music();
  if (g.s.steps === 0) {
    const medic = g.s.folk[0];
    yield* say(`Oh! Er. Hello. Are you the hero? You're... shorter. I'm ${medic.name}. We've got a fire, a hut and eleven opinions.`, medic.name);
    yield* say(`There's a cellar just along the path, full of rats. If you're going in, take me with you. I can do bandages. Talk to me when you're ready.`, medic.name);
  }
}
export { title };

function* makeHero(g) {
  let n = g.r.int(0, NAMES.length - 1);
  const look = { head: "helm", hair: g.r.int(0, HAIR.length - 1), skin: g.r.int(0, SKIN.length - 1), ink: "blue", hatInk: "yellow" };
  const heads = ["helm", "hat", "hood", "short", "long", "bun", "beard"];
  const inks = ["blue", "red", "green", "violet", "teal", "orange", "brown", "ice", "dark"];
  const next = (list, now) => list[(list.indexOf(now) + 1) % list.length];
  const big = g.show({ draw(L) {
    dim(L, 0.9); dim(L, 0.9);
    box(L, 128, 34, 84, 100, "You");
    const pic = person(look, ["down", "left", "up", "right"][(g.t >> 6) & 3], (g.t >> 4) & 1);
    L.each(138, 48, 64, 64, (x, y) => { const p = pic.get((x - 138) >> 2, (y - 48) >> 2); return p === 255 ? undefined : p; });
    centre(L, 170, 118, NAMES[n], K.Y2);
  } });
  const m = new Menu([{ text: "Name" }, { text: "Hat" }, { text: "Hair" }, { text: "Skin" }, { text: "Tunic" }, { text: "Trim" }, { text: "Off we go" }], { x: 28, y: 34, w: 94, title: "Who are you?" });
  g.show(m);
  for (;;) {
    const i = yield m;
    if (i === null) { g.hide(big, m); return null; }
    if (i === 0) n = (n + 1) % NAMES.length;
    if (i === 1) look.head = next(heads, look.head);
    if (i === 2) look.hair = (look.hair + 1) % HAIR.length;
    if (i === 3) look.skin = (look.skin + 1) % SKIN.length;
    if (i === 4) look.ink = next(inks, look.ink);
    if (i === 5) look.hatInk = next(inks, look.hatInk);
    if (i === 6) { g.hide(big, m); return { name: NAMES[n], look: { ...look } }; }
  }
}
function* prologue(g, name) {
  const pages = [
    `The king looked at ${name} for a long time. "There is a Drag-On," said the king. "It goes on, and on, and on. Somebody has to stop it talking."`,
    `"We can offer you forty gold and a wooden sword. The gold is a loan. So is the sword." The king patted ${name} on the helmet, roughly where a head would be.`,
    "So you walked until the road gave up, and found a campfire with two people arguing next to it. It looked like a start."
  ];
  for (const text of pages) yield card((L, t) => { L.rect(0, 0, 240, 176, K.C0); let left = t * 1.4; wrap(text, 34).forEach((l, i) => { write(L, 18, 50 + i * 12, l.slice(0, Math.max(0, left))); left -= l.length; }); if (t > 120 && t % 40 < 26) centre(L, 120, 156, "^", K.C5); });
}

// ==========================================
// THE MENU BUTTON
// ==========================================

export function* main(g) {
  const { s } = g;
  s.tipped = true;
  const near = !s.at.where && v.inVillage(s.at.x, s.at.y);
  const m = g.show(new Menu([
    { text: "Items", value: items }, { text: "Gear", value: gear }, { text: "Party", value: team }, { text: "Build", value: build, off: !near }, { text: "Folk", value: folk },
    { text: "Map", value: map }, { text: "Monsters", value: book }, { text: "System", value: system }
  ], { x: 6, y: 6, w: 84, index: g.lastMenu ?? 0 }));
  g.show(panel(94, 6, 140, 101, null, (L, x, y) => {
    v.party(s).forEach((p, i) => {
      const t = loot.stats(p);
      const Y = y + i * 23;
      L.blit(person(p.look, "down", (g.t >> 4) & 1), x - 2, Y - 2);
      write(L, x + 18, Y, p.name.slice(0, 9)); right(L, 228, Y, `Lv ${p.level}`, K.C6);
      write(L, x + 18, Y + 10, `HP ${p.hp}/${t.hp}`, p.hp < t.hp * 0.3 ? K.O3 : K.C6); if (t.mp > 3) right(L, 228, Y + 10, `MP ${p.mp}`, K.B2);
    });
    const left = loot.nextLevel(s.hero.level) - s.hero.exp;
    write(L, x, y + 70, `Next level in ${left} exp`, K.Y2);
    write(L, x, y + 81, `${s.gold} gold`, K.Y1);
  }));
  g.show(panel(6, 110, 228, 30, null, (L, x, y) => {
    [["wood", s.wood], ["stone", s.stone], ["food", s.food], ["heart", `${s.folk.length}/${v.beds(s)}`]].forEach(([k, n], i) => { L.blit(icon(k), x + i * 54, y - 1); write(L, x + 13 + i * 54, y + 1, n); });
  }));
  const extra = Object.entries(s.buffs).map(([k, n]) => `${{ might: "Attack", guard: "Defence", haste: "Speed", luck: "Luck" }[k]} up, ${n} fights`);
  if (s.torch > 0) extra.push("Torch lit");
  if (extra.length) g.show(panel(6, 143, 228, 14 + Math.min(2, extra.length) * 10, null, (L, x, y) => extra.slice(0, 2).forEach((t, i) => write(L, x, y + i * 10, t, K.T3))));
  const shown = [...g.windows];
  for (;;) {
    const go = yield m;
    g.lastMenu = m.index;
    if (!go) return;
    g.windows = [];
    const stop = yield* go(g);
    if (stop) return;
    g.windows = [...shown];
  }
}

// ---------- items ----------

function* who(g, title = "Who?", test = () => true) {
  const list = v.party(g.s).filter(test);
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  const m = new Menu(list.map(p => ({ text: p.name, right: `${p.hp}/${loot.stats(p).hp}`, value: p })), { x: 100, y: 40, w: 130, title });
  return yield m;
}
export function drinkSoup(g, soup) {
  const { s } = g;
  soup.n--;
  s.soups = s.soups.filter(q => q.n > 0);
  for (const e of soup.effects) {
    for (const p of v.party(s)) {
      const t = loot.stats(p);
      p.needs.food = 100;
      if (p.hp <= 0) continue;
      if (e.k === "heal") p.hp = Math.min(t.hp, p.hp + e.v);
      if (e.k === "mind") p.mp = Math.min(t.mp, p.mp + e.v);
    }
    if (["might", "guard", "haste", "luck"].includes(e.k)) s.buffs[e.k] = Math.max(s.buffs[e.k] ?? 0, e.v);
  }
  g.sound.heal();
}
function* items(g) {
  const { s } = g;
  const info = g.show(sheet());
  let index = 0;
  for (;;) {
    const list = [
      ...Object.keys(loot.GOODS).filter(k => s.goods[k]).map(k => ({ text: loot.GOODS[k].name, right: s.goods[k], value: k, icon: icon(loot.GOODS[k].icon, loot.GOODS[k].ink), about: loot.GOODS[k].says + "." })),
      ...s.soups.map(p => ({ text: p.name, right: p.n, value: p, icon: icon("soup", loot.isBomb(p) ? "red" : "yellow"), about: `Soup: ${loot.tastes(p)}.${loot.isBomb(p) ? " Best thrown, in a fight." : ""}` })),
      ...loot.bitsIn(s).map(b => ({ text: b.name, right: s.bits[b.key], value: b, icon: icon("bit", b.ink), about: `A monster bit. Forged, it gives ${AFFIXES[b.essence].says.replace("% ", "")}. Boiled, who knows.` })),
      ...Object.keys(s.ore).map(k => ({ text: METALS[k].ore, right: s.ore[k], value: null, icon: icon("ore", METALS[k].ink), about: `For ${METALS[k].name.toLowerCase()} things. The smithy wants ${loot.ORE} at a time.` }))
    ];
    const m = new Menu(list, { x: 4, y: 4, w: 232, rows: 8, title: "Items", index, onMove: i => { info.text = i?.about ?? "Your bag is empty. It echoes."; } });
    const pick = yield m;
    index = m.index;
    if (pick === null || pick === index) return;
    if (typeof pick === "string") {
      if (pick === "torch") { loot.give(s.goods, "torch", -1); s.torch = v.HOUR * 14; g.sound.fir(); g.toast("You light the torch", "torch"); continue; }
      if (pick === "scone") {
        if (!s.at.where && v.inVillage(s.at.x, s.at.y)) { yield* say("You're already home. You'd just be eating a scone."); continue; }
        loot.give(s.goods, "scone", -1);
        g.windows = [];
        g.sound.warp();
        yield* g.leave(true);
        return true;
      }
      const p = yield* who(g, "Who?", q => (pick === "salts" ? q.hp <= 0 : q.hp > 0 && q.hp < loot.stats(q).hp));
      if (!p) { g.sound.nope(); continue; }
      loot.give(s.goods, pick, -1);
      const t = loot.stats(p);
      p.hp = pick === "salts" ? Math.round(t.hp / 2) : Math.min(t.hp, p.hp + Math.round(12 + t.hp * 0.3));
      g.sound.heal();
    } else if (pick.effects) {
      if (loot.isBomb(pick)) { yield* say("It's bubbling. Save it for somebody you don't like."); continue; }
      drinkSoup(g, pick);
      yield* say(`Everyone has some ${pick.name}. ${nice(loot.tastes(pick))}.`);
    }
  }
}

// ---------- gear ----------

function* gear(g) {
  const { s } = g;
  for (;;) {
    const p = yield* who(g, "Whose?");
    if (!p) return;
    yield* wardrobe(g, p);
    if (s.party.length === 1) return;
  }
}
function* wardrobe(g, p) {
  const { s } = g;
  const info = g.show(sheet());
  let index = 0;
  for (;;) {
    const t = loot.stats(p);
    const m = new Menu([
      ...Object.entries(SLOTS).map(([k, n]) => (p.gear[k] ? rowFor(p.gear[k]) : { text: `${n}: none`, colour: K.C5, value: null })).map((r, i) => ({ ...r, value: Object.keys(SLOTS)[i], item: p.gear[Object.keys(SLOTS)[i]] })),
      { text: "Wear the best of everything", value: "best", colour: K.Y2 }
    ], { x: 4, y: 4, w: 232, title: p.name, index, onMove: i => { info.item = i?.item ?? null; info.compare = false; info.text = `Attack ${t.atk}   Defence ${t.def}\nSpeed ${t.spd}   HP ${t.hp}   MP ${t.mp}`; } });
    const slot = yield m;
    index = m.index;
    if (!slot) { g.hide(info); return; }
    if (slot === "best") {
      const got = loot.wearBest(p, s.gear);
      g.sound[got.length ? "equip" : "nope"]();
      if (got.length) yield* say(`${p.name} puts on ${got.map(i => i.name).join(", ")}.`);
      continue;
    }
    const list = s.gear.filter(i => i.slot === slot).sort((a, b) => loot.score(b, p) - loot.score(a, p));
    const rows = list.map(i => { const by = loot.score(i, p) - loot.score(p.gear[slot], p); return { ...rowFor(i, by > 0.5 ? "^" : ""), rightColour: K.G3 }; });
    if (p.gear[slot]) rows.push({ text: "Take it off", value: "off", colour: K.C6 });
    const pick = yield new Menu(rows, { x: 4, y: 4, w: 232, rows: 8, title: SLOTS[slot], onMove: i => { info.item = i?.value?.type ? i.value : null; info.than = p.gear[slot]; info.compare = true; info.text = ""; } });
    if (pick === "off") loot.takeOff(p, slot, s.gear);
    else if (pick?.type) loot.wear(p, pick, s.gear);
    if (pick) g.sound.equip();
  }
}

// ---------- party ----------

const TACTICS = { bold: "Go all out: spells first, sense later.", steady: "Use your heads.", thrifty: "Save the magic. Hit things." };
function* team(g) {
  const { s } = g;
  for (;;) {
    const m = new Menu([...v.party(s).map(p => ({ text: p.name, right: v.callingOf(p), value: p })), { text: "Tactics", right: nice(s.tactic), value: "tactics", colour: K.Y2 }], { x: 4, y: 4, w: 232, title: "Party" });
    const pick = yield m;
    if (!pick) return;
    if (pick === "tactics") {
      const note = g.show(sheet());
      const t = yield new Menu(Object.keys(TACTICS).map(k => ({ text: nice(k), value: k })), { x: 4, y: 50, title: "Tactics", index: Object.keys(TACTICS).indexOf(s.tactic), onMove: i => { note.text = `${TACTICS[i.value]}\n \nThey'll still panic, show off and lose their tempers. You're a leader, not a magician.`; } });
      if (t) s.tactic = t;
      g.hide(note);
      continue;
    }
    const p = pick;
    const t = loot.stats(p);
    const spells = loot.spellsOf(p);
    const w = g.show(panel(4, 4, 232, 98, p.name, (L, x, y) => {
      L.blit(person(p.look, "down", (g.t >> 4) & 1), x, y);
      write(L, x + 22, y, `${v.callingOf(p)}, level ${p.level}`);
      write(L, x + 22, y + 11, `${p.exp}/${loot.nextLevel(p.level)} exp`, K.C6);
      const rows = [["HP", `${p.hp}/${t.hp}`], ["MP", `${p.mp}/${t.mp}`], ["Attack", t.atk], ["Defence", t.def], ["Speed", t.spd], ["Crit", `${t.crt}%`]];
      for (const k of ["lif", "reg", "thn", "fir", "ice", "zap", "xp", "gld", "lck"]) if (t[k]) rows.push(figure(k, t[k]));
      rows.slice(0, 12).forEach(([a, b], i) => { const X = x + (i % 2) * 112; const Y = y + 25 + (i >> 1) * 11; write(L, X, Y, a, K.C6); right(L, X + 100, Y, b); });
    }));
    const act = yield new Menu([
      ...spells.map(k => ({ text: SPELLS[k].name, right: `${SPELLS[k].mp} MP`, value: k, off: !(SPELLS[k].kind === "heal" || SPELLS[k].field) || SPELLS[k].mp > p.mp || p.hp <= 0 || (k === "leave" && !s.at.where) })),
      ...(p.id ? [{ text: "Send home", value: "home", off: !!s.at.where }] : []), { text: "Fine", value: null }
    ], { x: 4, y: 104, w: 232, rows: 5, cols: 2 });
    g.hide(w);
    if (act === "home") {
      p.state = "arrive";
      Object.assign(p, { x: s.at.x, y: s.at.y, ox: 0, oy: 0, path: null });
      s.party = s.party.filter(i => i !== p.id);
      g.trail = [];
      g.sound.back();
      yield* say(v.party(s).length > 1 ? "Right. Back to the fire, then. Call if you need me." : "You'll be all right on your own? Course you will. Shout if you're not.", p.name);
    } else if (typeof act === "string") {
      const spell = SPELLS[act];
      if (act === "leave") { p.mp -= spell.mp; g.windows = []; g.sound.warp(); yield* g.leave(false); return true; }
      const on = spell.all ? v.party(s) : [yield* who(g, "Who?", q => q.hp > 0)];
      if (!on[0]) continue;
      p.mp -= spell.mp;
      for (const q of on) if (q.hp > 0) q.hp = Math.min(loot.stats(q).hp, q.hp + Math.round((8 + 2.6 * p.level + t.mp * 0.08) * spell.power));
      g.sound.heal();
    }
  }
}

// ---------- the village ----------

function* folk(g) {
  const { s } = g;
  let index = 0;
  for (;;) {
    if (!s.folk.length) { yield* say("Nobody lives here. Build a hut."); return; }
    const m = new Menu(s.folk.map(f => ({ text: f.name.slice(0, 12), right: `${f.state === "party" ? "with you" : f.job ? JOBS[f.job].name : "no job"}   ${FACE(f)[0].padStart(9)}`, rightColour: FACE(f)[1], value: f })), { x: 4, y: 92, w: 232, rows: 6, title: "Folk", index });
    const info = { f: s.folk[0], draw(L) { if (this.f) profile(this.f, g).draw(L); } };
    m.onMove = i => { info.f = i?.value; };
    m.fix();
    g.show(info);
    const f = yield m;
    index = m.index;
    if (f && f.state !== "party") yield* jobFor(g, f);
    g.hide(info);
    if (!f) return;
  }
}
function* jobFor(g, f) {
  const { s } = g;
  const places = v.jobPlaces(s);
  if (!places.length) { yield* say("There's nowhere to work yet. Put up a veg patch or a lumber yard."); return; }
  const rows = places.map(({ job, b }) => {
    const now = v.workersAt(s, b);
    return { text: `${JOBS[job].name}${b.level > 1 ? ` (${BUILDINGS[b.type].name} ${b.level})` : ""}`, right: now.includes(f) ? "now" : now.length >= v.postsAt(b) ? now[0].name : "free", rightColour: now.length >= v.postsAt(b) ? K.C5 : K.G3, colour: f.knack === job ? K.Y2 : K.P6, value: b };
  });
  const pick = yield new Menu([...rows, { text: "Nothing", value: "none" }], { x: 30, y: 60, w: 180, rows: 8, title: `${f.name}'s job`.slice(0, 20) });
  if (!pick) return;
  if (pick === "none") v.employ(s, f, null);
  else {
    const there = v.workersAt(s, pick).filter(o => o !== f);
    if (there.length >= v.postsAt(pick)) v.employ(s, there[0], null); // swap out whoever had it
    v.employ(s, f, pick);
  }
  g.sound.equip();
}

function* build(g) {
  const { s } = g;
  let index = 0;
  for (;;) {
    const info = g.show(sheet());
    const types = Object.keys(BUILDINGS).filter(t => !BUILDINGS[t].fixed);
    const m = new Menu(types.map(t => { const c = v.priceOf(t); return { text: BUILDINGS[t].name, right: `${c.wood} wood ${c.stone ? `${String(c.stone).padStart(2)} stone` : "        "}`, value: t, off: !v.canPay(s, c) }; }), { x: 4, y: 4, w: 232, rows: 8, title: "Build", index, onMove: i => { const b = BUILDINGS[i.value]; const n = s.built.filter(q => q.type === i.value).length; info.text = `${b.says}${b.job ? ` Needs a ${JOBS[b.job].name.toLowerCase()}.` : ""}\n \nYou have ${s.wood} wood, ${s.stone} stone${n ? `, and ${n} of these` : ""}.`; } });
    const type = yield m;
    index = m.index;
    g.hide(info);
    if (!type) return;
    if (yield* placing(g, type)) return true;
  }
}
function* placing(g, type) {
  const { s } = g;
  const n = v.sizeOf(type);
  const spot = { x: s.at.x + 1, y: s.at.y - n, ox: 0, oy: 0 };
  const T = {
    update(input) {
      for (const [d, dx, dy] of [["up", 0, -1], ["down", 0, 1], ["left", -1, 0], ["right", 1, 0]]) {
        if (input.pressed[d] || (input.held[d] > 14 && input.held[d] % 5 === 0)) {
          spot.x = Math.max(HOME.x - REACH - 1, Math.min(HOME.x + REACH + 1, spot.x + dx));
          spot.y = Math.max(HOME.y - REACH - 1, Math.min(HOME.y + REACH + 1, spot.y + dy));
          g.sound.move();
        }
      }
      if (input.pressed.b) return { value: false };
      if (input.pressed.a) { if (v.canPlace(g, type, spot.x, spot.y)) return { value: true }; g.sound.nope(); }
      return null;
    },
    draw(L) {
      const ok = v.canPlace(g, type, spot.x, spot.y);
      if (g.t % 30 < 22) L.blit(type === "flowers" ? picture("flowers") : g.t % 60 < 30 ? siteWork(n === 1) : picture(type, BUILDINGS[type].roof), 112, 80);
      L.frame(111, 79, n * 16 + 2, n * 16 + 2, ok ? K.G3 : K.O2);
      L.frame(110, 78, n * 16 + 4, n * 16 + 4, K.C0);
      box(L, 20, 152, 200, 22);
      centre(L, 120, 160, ok ? `${BUILDINGS[type].name}: here?` : "Won't fit there", ok ? K.P6 : K.O3);
    }
  };
  g.eye = spot;
  const yes = yield T;
  g.eye = null;
  if (!yes) return false;
  v.pay(s, v.priceOf(type));
  const b = v.place(g, type, spot.x, spot.y);
  g.sound.thud();
  g.toast(v.villagers(s).length ? "Someone will be along to build it" : "Hit it with A to build it", "hammer");
  g.save();
  return !!b;
}

// ---------- maps and books ----------

const LANDS = { sea: K.B0, sand: K.P4, grass: K.G2, stump: K.G2, forest: K.G1, hills: K.Y0, rock: K.C5, swamp: K.L2, path: K.P2, bridge: K.Y1 };
function* map(g) {
  const { s } = g;
  yield card((L, t) => {
    box(L, 0, 0, 240, 176);
    if (s.at.where) {
      const { floor, seen } = g;
      const [ox, oy] = [(240 - DW * 6) >> 1, 6];
      for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) {
        const q = floor.thingAt(x, y);
        const tip = q?.rich && !q.open && s.sites[s.at.where.site].tips?.includes(s.at.where.floor);
        if (!seen[y * DW + x] && !tip) continue;
        if (seen[y * DW + x]) L.rect(ox + x * 6, oy + y * 5, 6, 5, floor.is(x, y) ? K.C3 : K.C2);
        const c = q && { up: K.P6, down: K.Y2, chest: q.open ? null : q.rich ? K.U2 : K.O3, vein: K.C6, fountain: K.B2, boss: K.O2 }[q.kind];
        if (c) L.rect(ox + x * 6 + 1, oy + y * 5 + 1, 4, 3, c);
        if (tip && t % 30 < 15) L.frame(ox + x * 6 - 1, oy + y * 5 - 1, 8, 7, K.U2);
      }
      if (t % 24 < 16) L.rect(ox + s.at.x * 6 + 1, oy + s.at.y * 5 + 1, 4, 4, K.G4);
      write(L, 8, 163, g.siteNow(s.at.where.site).name.slice(0, 28), K.C6); right(L, 232, 163, `Floor ${s.at.where.floor}`, K.C6);
      return;
    }
    const [ox, oy] = [32, 5];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) L.rect(ox + x * 2, oy + y * 2, 2, 2, LANDS[g.world.get(x, y)]);
    for (const b of s.built) L.rect(ox + b.x * 2, oy + b.y * 2, 3, 3, K.O2);
    let lines = 0;
    for (const site of g.world.sites) {
      const mine = g.siteNow(site.n);
      const near = site.n === 0 || s.sites[site.n - 1].clears || s.sites[site.n].day || s.sites[site.n - 1].beaten;
      if (!near) continue;
      L.rect(ox + site.x * 2 - 2, oy + site.y * 2 - 2, 6, 6, K.C0); L.rect(ox + site.x * 2 - 1, oy + site.y * 2 - 1, 4, 4, mine.clears ? K.G3 : K.Y2);
      write(L, ox + site.x * 2 + 5, oy + site.y * 2 - 3, site.n + 1, K.P6);
      if (site.n === (s.sites.findIndex(q => !q.clears) + 6) % 6) { write(L, 8, 154, `${site.n + 1}: ${mine.name}`.slice(0, 37), K.Y2); write(L, 8, 164, `Level ${mine.level} and up, ${mine.floors} floors`, K.C6); lines++; }
    }
    if (!lines) write(L, 8, 158, "You've been everywhere. Twice.", K.C6);
    if (t % 24 < 16) L.rect(ox + s.at.x * 2 - 1, oy + s.at.y * 2 - 1, 4, 4, K.P6);
  });
}
function* book(g) {
  const { s } = g;
  const kinds = Object.keys(s.kills).map(k => { const [family, tier] = k.split(":"); return { k, ...v.kindOf(family, +tier * 5 + 1), family }; }).sort((a, b) => a.tier - b.tier || a.family.localeCompare(b.family));
  if (!kinds.length) { yield* say("An empty notebook, titled MONSTERS I HAVE BEATEN. Best get on with it."); return; }
  const info = g.show({ k: kinds[0], draw(L) {
    box(L, 130, 4, 106, 168);
    const { k, name, family, ink, tier } = this.k;
    const f = FAMILIES[family];
    const n = s.kills[k];
    L.blit(monster(family, ink), 159, 12 + (g.t % 60 < 30 ? 0 : 1));
    wrap(name, 15).forEach((t, i) => centre(L, 183, 66 + i * 10, t, K.Y2));
    write(L, 138, 90, `Beaten ${n}`);
    for (let i = 0; i < MASTERY.length; i++) L.art(138 + i * 10, 101, [".#.", "###", ".#."], { "#": i < masteryOf(s, k) ? K.Y2 : K.C3 });
    write(L, 138, 110, masteryOf(s, k) ? `+${masteryOf(s, k) * 5}% damage` : "", K.G3);
    const next = MASTERY.find(q => q > n);
    write(L, 138, 120, next ? `${next - n} to next` : "Mastered", K.C6);
    write(L, 138, 134, "Drops", K.C5); write(L, 138, 144, f.drop); L.blit(icon("bit", ink), 222, 142);
    write(L, 138, 156, `Hates ${{ fir: "fire", ice: "ice", zap: "zap" }[f.weak]}`, K.O3);
    void tier;
  } });
  const m = new Menu(kinds.map(k => ({ text: k.name.slice(0, 17), value: k })), { x: 4, y: 4, w: 126, rows: 14, title: "Monsters", onMove: i => { info.k = i.value; } });
  while (yield m); // nothing to choose, just browse
}
function* system(g) {
  const { s } = g;
  let index = 0;
  for (;;) {
    const m = new Menu([
      { text: "Fight speed", right: ["Normal", "Quick", "Silly"][s.speed ?? 0] }, { text: "Music", right: g.sound.tuneful() ? "On" : "Off" }, { text: "Save" }, { text: "Save and quit to title" }
    ], { x: 30, y: 40, w: 180, title: "System", index });
    const i = yield m;
    if (i === null) return;
    index = i;
    if (i === 0) s.speed = ((s.speed ?? 0) + 1) % 3;
    if (i === 1) g.sound.tuneful(!g.sound.tuneful());
    if (i === 2) { g.save(); yield* say("Saved. It also saves itself, at dawn and whenever you come up for air."); }
    if (i === 3) { g.save(); yield* title(g, g.music); return true; }
  }
}

// ==========================================
// TALKING
// ==========================================

export function* askParty(g) {
  const pals = v.party(g.s).filter(p => p.id && p.hp > 0);
  if (!pals.length) { g.toast(g.r.pick(["Nothing there.", "You poke it. It's nothing.", "You have a good look. Nope."])); return; }
  const p = g.r.pick(pals);
  yield* say(speak(p, g), p.name);
}

export function* talk(g, f) {
  const { s, r } = g;
  if (f.state === "sleep") { yield* say("Zzz... no, the big turnip... zzz...", f.name); return; }
  if (!f.met) { f.met = true; if (s.steps > 40) yield* say(greetNew(f), f.name); }
  const today = v.dayOf(s);
  if (f.spoke !== today) { f.spoke = today; f.like = Math.min(100, f.like + 2); f.needs.fun = Math.min(100, f.needs.fun + 6); }

  if (f.wish?.told) {
    const [have, need] = v.wishState(s, f);
    if (have >= need) {
      const give = ["bits", "snack"].includes(f.wish.kind);
      if (!give || (yield* ask(g, `Is that ${v.wishText(f.wish)}? For me?`, ["Hand it over", "Not yet"], f.name)) === 0) { yield* reward(g, f); return; }
    }
  }
  const w = g.show(profile(f, g, 4));
  yield* say(speak(f, g), f.name);
  for (;;) {
    const options = [{ text: "Chat", value: "chat" }];
    if (f.wish) options.push({ text: f.wish.told ? "Favour?" : "Need anything?", value: "wish" });
    if (s.party.length < 3) options.push({ text: "Come along", value: "join" });
    options.push({ text: "Job", value: "job" }, { text: "Bye", value: null });
    const m = new Menu(options, { x: 4, y: 92, w: 110, rows: 6 });
    const pick = yield m;
    if (!pick) break;
    if (pick === "chat") { f.like = Math.min(100, f.like + 0.3); yield* say(speak(f, g), f.name); }
    if (pick === "wish") { f.wish.told = true; const [a, b] = v.wishState(s, f); yield* say(a >= b && f.wish.kind !== "build" ? `${askFavour(f)} Oh! You've got it on you!` : askFavour(f), f.name); if (a >= b) { yield* reward(g, f); break; } }
    if (pick === "job") { if (f.state === "leave") yield* say("Too late for that.", f.name); else yield* jobFor(g, f); }
    if (pick === "join") {
      if (f.like < (f.trait === "nervous" ? 40 : 14) || v.mood(f) < 25) { yield* say(refusing(f), f.name); continue; }
      yield* say(joining(f), f.name);
      v.employ(s, f, null);
      Object.assign(f, { state: "party", road: "follow", pace: 0, path: null, ox: 0, oy: 0, inside: false });
      s.party.push(f.id);
      g.trail = [];
      g.sound.fanfare("small");
      const got = loot.wearBest(f, s.gear);
      if (got.length) yield* say(`(${f.name} helped themself to ${got.map(i => i.name).join(" and ")}.)`);
      break;
    }
  }
  g.hide(w);
  void r;
}
function* reward(g, f) {
  const { s, r } = g;
  const { pays, level } = f.wish;
  v.takeWish(s, f);
  f.like = Math.min(100, f.like + 18);
  f.needs.fun = Math.min(100, f.needs.fun + 30);
  f.wish = null;
  g.sound.fanfare("small");
  yield* say(thanks(f), f.name);
  const L = Math.max(level, s.hero.level);
  if (pays === "gear") {
    const item = loot.makeGear(r, L, { rarity: loot.rollRarity(r, 40, 1) });
    s.gear.push(item);
    yield* say(`${f.name} gives you: ${item.name}.`);
  } else if (pays === "ore") {
    const m = loot.metalFor(L);
    loot.give(s.ore, m, 4);
    yield* say(`${f.name} gives you 4 ${METALS[m].ore}.`);
  } else {
    const n = Math.round(r.near(18 + L * 11, 0.2));
    s.gold += n;
    yield* say(`${f.name} gives you ${n} gold. In very small coins.`);
  }
}

// ==========================================
// BUILDINGS
// ==========================================

export function* building(g, b) {
  const { s } = g;
  const B = BUILDINGS[b.type];
  if (b.done < 1) { // lend a hand
    g.sound.hammer();
    v.hammer(g, b, 1);
    yield wait(9);
    return;
  }
  const crew = v.workersAt(s, b);
  const uses = { camp: [["Rest", rest], ["Cook", cook]], smithy: [["Forge", forge], ["Temper", temper], ["Melt down", melt]], shop: [["Buy", buy], ["Sell", sell]], pub: [["Buy a round", round], ["Hear a rumour", rumour]], shrine: [["Ask a blessing", bless]] }[b.type] ?? [];
  const cost = v.priceOf(b.type, b.level + 1);
  const worker = B.job && (crew.length ? `${crew.map(f => f.name).join(" and ")} ${crew.length > 1 ? "work" : "works"} here.` : `Needs a ${JOBS[B.job].name.toLowerCase()}.`);
  const info = g.show(sheet());
  let index = 0;
  for (;;) {
    info.item = null;
    info.text = `${B.says} ${worker ?? ""}${b.type === "hut" ? ` ${s.folk.filter(f => f.home === b.id).map(f => f.name).join(" and ") || "Nobody"} sleep${s.folk.filter(f => f.home === b.id).length === 1 ? "s" : ""} here.` : ""}`;
    const m = new Menu([
      ...uses.map(([text, value]) => ({ text, value })),
      ...(B.job ? [{ text: crew.length ? "Change worker" : "Find a worker", value: hire }] : []),
      ...(!B.fixed && !B.small && b.level < v.MAX_LEVEL ? [{ text: "Make it bigger", right: `${cost.wood}w ${cost.stone}s`, value: "up", off: !v.canPay(s, cost) }] : []),
      ...(!B.fixed ? [{ text: "Knock it down", value: "down" }] : [])
    ], { x: 4, y: 4, w: 164, title: B.name + (b.level > 1 ? ` ${b.level}` : ""), index });
    const act = yield m;
    index = m.index;
    if (!act) return;
    if (act === "up") {
      v.pay(s, cost);
      b.level++;
      b.done = 0.05;
      g.sound.thud();
      g.toast("Scaffolding's up", "hammer");
      return;
    }
    if (act === "down") {
      if ((yield* ask(g, `Pull down the ${B.name.toLowerCase().replace("the ", "")}? You'll get half back.`, ["Leave it", "Pull it down"])) !== 1) continue;
      s.wood += B.wood >> 1;
      s.stone += B.stone >> 1;
      s.built.splice(s.built.indexOf(b), 1);
      v.settle(s);
      g.sound.thud();
      return;
    }
    g.hide(info);
    if (yield* act(g, b)) return;
    g.show(info);
  }
}
function* hire(g, b) {
  const { s } = g;
  const { job } = BUILDINGS[b.type];
  const list = v.villagers(s).filter(f => f.state !== "leave").sort((p, q) => (q.knack === job) - (p.knack === job) || !!p.job - !!q.job);
  const f = yield new Menu(list.map(q => ({ text: q.name, right: q.post === b.id ? "here now" : q.job ? JOBS[q.job].name : "free", colour: q.knack === job ? K.Y2 : K.P6, value: q })), { x: 40, y: 30, w: 170, rows: 8, title: JOBS[job].name });
  if (!f) return false;
  const there = v.workersAt(s, b).filter(o => o !== f);
  if (there.length >= v.postsAt(b)) v.employ(s, there[0], null);
  v.employ(s, f, b);
  g.sound.equip();
  yield* say(f.knack === job ? "Oh, now you're talking. I was made for this." : `A ${JOBS[job].name.toLowerCase()}? How hard can it be.`, f.name);
  return true;
}

// ---------- the fire ----------

function* rest(g) {
  const { s } = g;
  const hour = v.hourOf(s);
  const till = hour >= 6 && hour < 14 ? hour + 6 : 30.5; // a nap, or until morning
  const frames = Math.round((((till - hour) % 24) + 24) % 24 * v.HOUR);
  g.windows = [];
  let slept = 0;
  yield* g.fade(() => { slept = g.fastForward(frames); });
  for (const p of v.party(s)) {
    const t = loot.stats(p);
    p.hp = Math.max(p.hp, 0) + Math.round(t.hp * Math.min(1, slept / v.HOUR / 5));
    p.mp += Math.round(t.mp * Math.min(1, slept / v.HOUR / 5));
    p.hp = Math.max(1, Math.min(t.hp, p.hp));
    p.mp = Math.min(t.mp, p.mp);
    if (p.id) { p.needs.rest = 100; p.needs.food = Math.min(100, p.needs.food + 40); p.needs.fun = Math.min(100, p.needs.fun + 20); }
  }
  g.music();
  g.save();
  if (slept < frames) { g.sound.alarm(); yield* say("Shouting! Something's in the village!"); return true; }
  g.sound.fanfare("small");
  yield* say(till > 24 ? `Morning, day ${v.dayOf(s)}. You smell of smoke, but you feel wonderful.` : "You doze off by the fire and wake up feeling like a person again.");
  return true;
}
function* pickBit(g, title, left = {}, last) { // choose a monster bit, minus any already in hand
  const { s } = g;
  const list = loot.bitsIn(s).filter(b => s.bits[b.key] - (left[b.key] ?? 0) > 0);
  const info = g.show(sheet());
  const m = new Menu([...(last ? [{ text: last, value: "enough", colour: K.Y2 }] : []), ...list.map(b => ({ text: b.name, right: s.bits[b.key] - (left[b.key] ?? 0), icon: icon("bit", b.ink), value: b }))], { x: 4, y: 4, w: 232, rows: 8, title, onMove: i => { const b = i?.value; info.text = b?.essence ? (last === undefined ? `Boils into something like: ${loot.tastes(loot.cook(b, b))}.` : `Adds ${AFFIXES[b.essence].says.replace("% ", "")}, around ${loot.affixRange(b.essence, b.level).join(" to ")}.`) : list.length ? "" : "No monster bits. Go and hit something."; } });
  const pick = yield m;
  g.hide(info);
  return pick;
}
function* cook(g) {
  const { s } = g;
  if (s.food < 1) { yield* say("There's no food to put in it. Hot water isn't soup."); return; }
  for (;;) {
    const a = yield* pickBit(g, "Into the pot");
    if (!a) return;
    const b = yield* pickBit(g, `${a.name} and...`.slice(0, 30), { [a.key]: 1 });
    if (!b) continue;
    const soup = loot.cook(a, b);
    if ((yield* ask(g, `${soup.name}, two bowls: ${loot.tastes(soup)}. Costs a turnip.`, ["Cook it", "Tip it out"])) !== 0) continue;
    loot.give(s.bits, a.key, -1);
    loot.give(s.bits, b.key, -1);
    s.food--;
    loot.addSoup(s.soups, soup);
    g.sound.cook();
    yield* say(`${soup.name}! ${g.r.pick(["It's looking back at you.", "It smells brave.", "You decide not to taste it yet.", "It's the right colour, for something."])}`);
    if (s.food < 1) return;
  }
}

// ---------- the smithy ----------

function* forge(g, b) {
  const { s, r } = g;
  const ores = Object.keys(s.ore).filter(k => s.ore[k] >= loot.ORE);
  if (!ores.length) { yield* say(`You need ${loot.ORE} of the same ore. Look for shiny lumps in dungeon walls, or put a digger in a quarry.`); return; }
  const info = g.show(sheet());
  const about = t => { const q = GEAR[t]; return `${nice(SLOTS[q.slot].toLowerCase())}. ${[q.atk && `Attack x${q.atk}`, q.def && `Defence x${q.def}`, q.mp && "good for magic", q.crt && "crits more", q.spd > 0 && "quick", q.spd < 0 && "slow", q.hp && "adds health"].filter(Boolean).join(", ")}. Suits a ${Object.values(CALLINGS).filter(c => c.likes.includes(t)).map(c => c.name.toLowerCase()).join(" or ") || "anyone"}.`; };
  const type = yield new Menu(Object.keys(GEAR).map(t => ({ text: nice(t), value: t, icon: icon(t, "grey") })), { x: 4, y: 4, w: 232, rows: 5, cols: 2, title: "Make a...", onMove: i => { info.text = about(i.value); } });
  if (!type) { g.hide(info); return; }
  const metal = yield new Menu(ores.map(k => ({ text: METALS[k].name, right: `${s.ore[k]} ${METALS[k].ore}`, icon: icon(type, METALS[k].ink), value: k })), { x: 4, y: 4, w: 232, title: "Out of...", index: ores.length - 1, onMove: i => { info.text = `Uses ${loot.ORE} ${METALS[i.value].ore} and ${loot.forgeCost(+i.value)} gold. Makes things from about level ${METALS[i.value].from}.`; } });
  g.hide(info);
  if (metal === null) return;
  const bits = [];
  const used = {};
  while (bits.length < b.level) {
    const pick = yield* pickBit(g, `Mix in (${bits.length + 1} of ${b.level})`, used, "That'll do");
    if (pick === null) return;
    if (pick === "enough") break;
    bits.push(pick);
    used[pick.key] = (used[pick.key] ?? 0) + 1;
  }
  const smith = v.workersAt(s, b)[0];
  const plan = loot.forgePlan(type, +metal, bits, b.level - 1 + (smith ? 1 : 0));
  const cost = loot.forgeCost(+metal);
  const facts = g.show(panel(4, 4, 232, 100, "The plan", (L, x, y) => {
    L.blit(icon(type, METALS[metal].ink), x, y);
    write(L, x + 14, y + 1, `${METALS[metal].name} ${type}`, K.Y2);
    write(L, x, y + 15, plan.lo === plan.hi ? `Level ${plan.lo}` : `Level ${plan.lo} to ${plan.hi}`);
    bits.forEach((q, i) => { const [lo, hi] = loot.affixRange(q.essence, plan.lo + Math.round(q.level / 6)); const [name] = figure({ pow: "atk", grd: "def" }[q.essence] ?? q.essence, 0); write(L, x, y + 27 + i * 11, `${name} ${lo} to ${hi}`, K.G3); right(L, 228, y + 27 + i * 11, q.name, K.C5); });
    write(L, x, y + 64, smith ? `${smith.name} is on the hammer${smith.knack === "smith" ? ". Good hands!" : ""}` : "No smith. You'll have to do it.", K.C6);
    write(L, x, y + 76, `${loot.ORE} ${METALS[metal].ore}, ${cost} gold`, s.gold < cost ? K.O3 : K.Y1);
  }));
  const yes = yield* ask(g, s.gold < cost ? `That's ${cost} gold, and you've got ${s.gold}. The fire goes out, disappointed.` : "Looks good on paper. Strike while it's hot?", s.gold < cost ? ["Right"] : ["Forge it", "Think again"]);
  g.hide(facts);
  if (yes !== 0 || s.gold < cost) return;
  s.gold -= cost;
  loot.give(s.ore, metal, -loot.ORE);
  for (const q of bits) loot.give(s.bits, q.key, -1);
  g.windows = [];
  for (let i = 0; i < 4; i++) { g.sound.hammer(); g.windows = [{ draw(L) { dim(L, 0.8); L.disc(120, 90, 18 - i * 2, K.O2); L.disc(120, 90, 12 - i, K.O3); L.disc(120, 90, 6, K.Y2); for (let n = 0; n < 12; n++) L.set(120 + Math.round(Math.cos(n) * (14 + g.t % 14)), 90 + Math.round(Math.sin(n) * (14 + g.t % 14)), K.Y2); } }]; yield wait(14); }
  g.windows = [];
  const { item, triumph } = loot.forge(r, plan, { knack: smith?.knack === "smith" ? 3 : smith ? 1 : 0, luck: Math.max(...v.party(s).map(p => loot.stats(p).lck)), maker: smith?.name ?? s.hero.name });
  s.gear.push(item);
  if (smith) smith.like = Math.min(100, smith.like + 1);
  yield* reveal(g, item, triumph ? "A masterpiece!" : "Still warm.");
  return true;
}
function* reveal(g, item, words) {
  g.sound.fanfare(item.rarity >= 3 ? "level" : "small");
  const w = g.show(sheet());
  w.item = item;
  const top = g.show({ draw(L) {
    box(L, 4, 60, 232, 42);
    wrap(item.name, 34).slice(0, 2).forEach((t, i) => centre(L, 120, 68 + i * 11, t, inkOf(item)));
    centre(L, 120, 90, words, K.C6);
  } });
  yield card(() => {});
  g.hide(w, top);
}
const everything = s => [...v.party(s).flatMap(p => Object.values(p.gear).filter(Boolean).map(i => ({ i, by: p.name }))), ...s.gear.map(i => ({ i }))];
function* temper(g) {
  const { s } = g;
  let index = 0;
  for (;;) {
    const info = g.show(sheet());
    const m = new Menu(everything(s).filter(({ i }) => i.plus < loot.MAX_PLUS).sort((a, b) => !!b.by - !!a.by || b.i.level - a.i.level).map(({ i, by }) => { const c = loot.temperCost(i); return { ...rowFor(i, by ? "worn" : ""), text: clip(loot.fullName(i), 28), off: (s.ore[i.metal] ?? 0) < c.ore || s.gold < c.gold }; }), { x: 4, y: 4, w: 232, rows: 8, title: "Temper", index, onMove: i => { info.item = i?.value; } });
    const item = yield m;
    index = m.index;
    g.hide(info);
    if (!item) return;
    const c = loot.temperCost(item);
    if ((yield* ask(g, `Take ${item.name} to +${item.plus + 1}? ${c.ore} ${METALS[item.metal].ore} and ${c.gold} gold.`, ["Do it", "Leave it"])) !== 0) continue;
    s.gold -= c.gold;
    loot.give(s.ore, item.metal, -c.ore);
    item.plus++;
    g.sound.hammer();
    yield wait(16);
    yield* reveal(g, item, `Now +${item.plus}`);
  }
}
function* melt(g) {
  const { s, r } = g;
  for (;;) {
    const info = g.show(sheet());
    const plain = s.gear.filter(i => i.rarity === 0);
    const pick = yield new Menu([...(plain.length > 1 ? [{ text: `Every plain thing (${plain.length})`, value: "plain", colour: K.Y2 }] : []), ...[...s.gear].sort((a, b) => a.rarity - b.rarity || a.level - b.level).map(i => rowFor(i))], { x: 4, y: 4, w: 232, rows: 8, title: "Melt down", onMove: i => { info.item = i?.value?.type ? i.value : null; info.text = i ? "Turns your spare gear back into ore." : "Nothing in your bag to melt."; } });
    g.hide(info);
    if (!pick) return;
    const got = {};
    for (const i of pick === "plain" ? plain : [pick]) { const m = loot.melt(r, i); got[m.metal] = (got[m.metal] ?? 0) + m.n; s.gear.splice(s.gear.indexOf(i), 1); }
    for (const [k, n] of Object.entries(got)) loot.give(s.ore, k, n);
    g.sound.fir();
    yield* say(`You get ${Object.entries(got).map(([k, n]) => `${n} ${METALS[k].ore}`).join(", ")}.`);
  }
}

// ---------- the shop ----------

const cut = (g, b) => (v.workersAt(g.s, b).length ? 0.42 + b.level * 0.05 : 0.3);
function* buy(g, b) {
  const { s, r } = g;
  const staffed = v.workersAt(s, b).length > 0;
  s.stock ??= Array.from({ length: 3 + b.level }, () => { const i = loot.makeGear(r, Math.max(1, s.hero.level + r.int(-1, b.level)), { rarity: loot.rollRarity(r, b.level * 12) }); return { item: i, price: Math.round(loot.worth(i) * (staffed ? 1.5 : 1.8)) }; });
  let index = 0;
  for (;;) {
    const info = g.show(sheet());
    const rows = [...Object.entries(loot.GOODS).map(([k, q]) => ({ text: q.name, right: q.price, icon: icon(q.icon, q.ink), value: k, off: s.gold < q.price, about: `${q.says}. You have ${s.goods[k] ?? 0}.` })), ...s.stock.map(q => ({ ...rowFor(q.item, q.price), text: clip(q.item.name, 26), value: q, off: s.gold < q.price }))];
    const m = new Menu(rows, { x: 4, y: 4, w: 232, rows: 8, title: `Buy (${s.gold} gold)`, index, onMove: i => { const it = i?.value?.item; info.item = it ?? null; info.than = it ? s.hero.gear[it.slot] : null; info.compare = !!it; info.text = i?.about; } });
    const pick = yield m;
    index = m.index;
    g.hide(info);
    if (!pick) return;
    if (typeof pick === "string") { s.gold -= loot.GOODS[pick].price; loot.give(s.goods, pick); } else { s.gold -= pick.price; s.gear.push(pick.item); s.stock.splice(s.stock.indexOf(pick), 1); }
    g.sound.coins();
  }
}
function* sell(g, b) {
  const { s } = g;
  const rate = cut(g, b);
  let index = 0;
  for (;;) {
    const info = g.show(sheet());
    const plain = s.gear.filter(i => i.rarity === 0);
    const worthOf = i => Math.max(1, Math.round(loot.worth(i) * rate));
    const rows = [
      ...(plain.length > 1 ? [{ text: "Every plain thing", right: plain.reduce((n, i) => n + worthOf(i), 0), value: "plain", colour: K.Y2 }] : []),
      ...[...s.gear].sort((p, q) => loot.worth(q) - loot.worth(p)).map(i => rowFor(i, worthOf(i))).map(q => ({ ...q, text: clip(q.text, 26) })),
      ...loot.bitsIn(s).map(q => ({ text: `${q.name} x${s.bits[q.key]}`, right: 2 + q.grade * 3, icon: icon("bit", q.ink), value: q, about: `Sell one. Forged it gives ${AFFIXES[q.essence].says.replace("% ", "")}, so think about it.` }))
    ];
    const m = new Menu(rows, { x: 4, y: 4, w: 232, rows: 8, title: `Sell (${s.gold} gold)`, index, onMove: i => { const it = i?.value?.type ? i.value : null; info.item = it; info.than = it && s.hero.gear[it.slot]; info.compare = !!it; info.text = i?.about ?? (i ? "Clear out the ordinary stuff." : "You've nothing to sell but your dignity."); } });
    const pick = yield m;
    index = m.index;
    g.hide(info);
    if (!pick) return;
    if (pick === "plain") for (const i of plain) { s.gold += worthOf(i); s.gear.splice(s.gear.indexOf(i), 1); }
    else if (pick.type) { s.gold += worthOf(pick); s.gear.splice(s.gear.indexOf(pick), 1); } else { s.gold += 2 + pick.grade * 3; loot.give(s.bits, pick.key, -1); }
    g.sound.coins();
  }
}

// ---------- pub and shrine ----------

function* round(g) {
  const { s } = g;
  const cost = 3 * s.folk.length;
  if (s.gold < cost) { yield* say(`A round is ${cost} gold. You make do with the smell.`); return; }
  if ((yield* ask(g, `A round for everyone is ${cost} gold.`, ["Drinks!", "Some other time"])) !== 0) return;
  s.gold -= cost;
  for (const f of s.folk) { f.needs.fun = 100; f.like = Math.min(100, f.like + (s.rounds === v.dayOf(s) ? 0 : 5)); }
  s.rounds = v.dayOf(s);
  g.sound.fanfare("small");
  yield* say("A cheer goes up. Someone starts a song about you. It doesn't scan, but it's loud.");
}
function* rumour(g) {
  const { s, r } = g;
  const known = g.world.sites.filter(q => q.n === 0 || s.sites[q.n - 1].clears || s.sites[q.n].day);
  const site = r.pick(known);
  const { floors, name } = g.siteNow(site.n);
  if (s.gold < 10) { yield* say("Rumours are 10 gold. The one about you is free, but you won't like it."); return; }
  s.gold -= 10;
  g.sound.coins();
  const floor = r.int(2, floors);
  const mine = s.sites[site.n];
  mine.tips ??= [];
  if (!mine.tips.includes(floor)) mine.tips.push(floor);
  v.news(g, "tip", { site: site.n, floor, place: name });
  yield* say(`"${name}, floor ${floor}. Big purple chest. Something large sleeps next to it." It's on your map now.`);
}
function* bless(g, b) {
  const { s } = g;
  const vicar = v.workersAt(s, b)[0];
  if (!vicar) { yield* say("It's very quiet. A vicar would help."); return; }
  if (s.blessed) { yield* say("One a day. They're not made of blessings.", vicar.name); return; }
  s.blessed = true;
  s.buffs.luck = Math.max(s.buffs.luck ?? 0, 4 + b.level * 2);
  if (b.level > 1) s.buffs.guard = Math.max(s.buffs.guard ?? 0, 2 + b.level);
  for (const p of v.party(s)) { const t = loot.stats(p); p.hp = t.hp; p.mp = t.mp; }
  g.sound.heal();
  yield* say("May your blows land, may your socks stay dry, and may all your chests be just chests.", vicar.name);
}
