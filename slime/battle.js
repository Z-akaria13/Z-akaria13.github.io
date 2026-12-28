// The fights. battle() is a generator: it runs a turn at a time, stopping whenever
// it needs a decision or a moment for something to land.
import { K, NONE, Layer, darker, shade, threshold } from "../console/pixel-kit.js";
import { ELITES, FAMILIES, METALS, SPELLS, THEMES } from "./data.js";
import { BOMBS, GOODS, bit, fullName, give, gradeOf, isBomb, learnsAt, makeGear, metalFor, rollRarity, spellsOf, stats, tastes } from "./loot.js";
import { INKS, icon, monster } from "./sprites.js";
import { chooseMove, fighter, foeMind, foeMove } from "./minds.js";
import { gainExp, kindOf, news, party } from "./village.js";
import { Menu, bar, box, centre, wrap, write, right } from "./ui.js";
import { clamp } from "./kit.js";

const GROUND = 113;

// ---------- who's fighting ----------

function friend(who, buffs) {
  const t = stats(who);
  const spellPower = 3 + 1.35 * who.level + t.mp * 0.1;
  return {
    side: "us", ref: who, name: who.name, level: who.level, hp: who.hp, max: t.hp, mp: who.mp, maxmp: t.mp, spells: spellsOf(who),
    atk: t.atk * (buffs.might ? 1.25 : 1), def: t.def * (buffs.guard ? 1.35 : 1), spd: t.spd * (buffs.haste ? 1.6 : 1), t, spellPower, state: "steady", since: 0
  };
}
export function foe(r, { family, level, elite, boss, name }) {
  const f = FAMILIES[family];
  const kind = kindOf(family, level);
  const e = ELITES[elite] ?? {};
  const max = Math.round((5.5 + 3.8 * level) * (boss ? 6 + f.hp * 5 : f.hp) * (e.hp ?? 1) * r.near(1, 0.1));
  return {
    side: "them", family, level, elite, boss, kind, name: name ?? (elite ? `${elite} ${kind.name}` : kind.name), ink: kind.ink, accent: e.accent,
    hp: max, max, atk: (4.2 + 2.45 * level) * (boss ? Math.max(1.15, f.atk) * 1.25 : f.atk) * (e.atk ?? 1), def: (2 + 1.3 * level) * f.def * (e.def ?? 1), spd: (5 + 0.55 * level) * f.spd * (e.spd ?? 1),
    weak: f.weak, trick: f.trick, state: "keen", since: 0, nerve: r(), spells: [], mp: 0,
    exp: Math.round((4 + 1.8 * level + 0.12 * level * level) * f.pay * (e.pay ?? 1) * (boss ? 7 : 1)), gold: Math.round((2 + 0.8 * level) * f.pay * (e.gold ?? 1) * (boss ? 8 : 1) * r.near(1, 0.3))
  };
}

// Kill enough of something and you get a feel for it
export const MASTERY = [10, 30, 75, 150, 300];
export const masteryOf = (s, key) => MASTERY.filter(n => (s.kills[key] ?? 0) >= n).length;

// ==========================================
// THE FLOW
// ==========================================

export function* battle(g, foes, { first = null, scene = "grass" } = {}) {
  const { s, r } = g;
  const b = g.battle = {
    r, scene, us: party(s).filter(p => p).map(p => friend(p, s.buffs)), them: foes.map(f => foe(r, f)), tactic: s.tactic, auto: s.auto ?? false,
    log: [], t: 0, shake: 0, sparks: [], herbs: () => s.goods.herb ?? 0, strength: Math.round(party(s).reduce((n, p) => n + p.level, 0) / s.party.length), pointer: null, stolen: 0
  };
  b.them.forEach(u => { u.packed = b.them.length > 1; u.seen = 0; });
  const alive = side => b[side].filter(u => u.hp > 0);
  const hero = b.us[0];

  // say a line and give it time to be read. Holding A hurries it, B stops AUTO.
  function* line(text, beats = 1) {
    b.last = text;
    b.log.push(...wrap(text, 37));
    b.log = b.log.slice(-4);
    yield* pause((b.auto ? 15 : 27) * beats);
  }
  function* pause(n) {
    n = n / [1, 1.6, 2.6][s.speed ?? 0];
    for (let i = 0; i < n; i += g.input.held.a ? 3 : 1) { if (g.input.pressed.b) b.auto = false; yield TICK; }
  }
  const the = u => (u.side === "us" ? u.name : u.boss ? u.name : `the ${u.name}`);
  const The = u => (u.side === "us" || u.boss ? u.name : `The ${u.name}`);

  function* hurt(u, n, by, { crit } = {}) {
    n = Math.max(1, Math.round(n));
    if (u.guard) n = Math.max(1, Math.round(n * 0.5));
    u.hp = Math.max(0, u.hp - n);
    u.flash = 14;
    u.asleep = u.asleep && !r.chance(0.6) ? u.asleep : 0;
    b.sparks.push({ kind: "number", on: u, text: String(n), c: crit ? K.Y2 : u.side === "us" ? K.O3 : K.P6, t: 0 });
    if (u.side === "us") b.shake = crit ? 14 : 8;
    g.sound[crit ? "crit" : u.side === "us" ? "ouch" : "hit"]();
    return n;
  }
  function* fall(u) {
    if (u.side === "us") { g.sound.down(); return yield* line(`${u.name} is down!`, 1.4); }
    u.dying = 1;
    g.sound.poof();
    yield* line(r.chance(0.25) ? r.pick([`${The(u)} has left the chat.`, `${The(u)} is no more. It has ceased to be.`, `${The(u)} regrets everything.`]) : `${The(u)} is done for!`, 0.9);
  }
  function* strike(u, t, power = 1, { sure } = {}) {
    if (!sure && r.chance(clamp(0.04 + (t.spd - u.spd) * 0.004, 0.02, 0.18))) { g.sound.miss(); return yield* line(`${The(t)} ${r.pick(["sidesteps", "ducks", "was looking the other way, luckily"])}. Miss!`); }
    const crit = r.chance((u.t?.crt ?? 4) / 100);
    const know = u.side === "us" && t.kind ? 1 + masteryOf(s, t.kind.key) * 0.05 : 1;
    let n = Math.max(1, (u.atk * (u.cursed ? 0.75 : 1) - t.def * (t.shell ? 1 : 0.5) * (crit ? 0.4 : 1)) * 0.5) * r.near(1, 0.18) * power * know * (crit ? 1.7 : 1);
    if (u.t) for (const el of BOMBS) if (u.t[el]) { n += u.t[el] * (t.weak === el ? 1.6 : 1); b.sparks.push({ kind: el, on: t, t: 0 }); }
    if (crit) yield* line(u.side === "us" ? r.pick(["A smashing blow!", "Right in the punchline!", "That'll leave a mark!"]) : "Ooh, that one hurt!", 0.6);
    n = yield* hurt(t, n, u, { crit });
    yield* line(`${The(t)} takes ${n}.`, 0.8);
    if (u.t?.lif) { const back = Math.max(1, Math.round(n * u.t.lif / 100)); u.hp = Math.min(u.max, u.hp + back); }
    if (t.t?.thn && t.hp > 0) { u.hp = Math.max(0, u.hp - t.t.thn); b.sparks.push({ kind: "number", on: u, text: String(t.t.thn), c: K.G3, t: 0 }); }
    if (t.hp <= 0) yield* fall(t);
    if (u.hp <= 0) yield* fall(u);
  }
  function* cast(u, key, on) {
    const spell = SPELLS[key];
    u.mp -= spell.mp;
    yield* line(`${u.name} casts ${spell.name}!`, 0.8);
    if (spell.kind === "heal") {
      g.sound.heal();
      for (const t of spell.all ? alive("us") : [on?.hp > 0 ? on : alive("us")[0]]) {
        const n = Math.min(t.max - t.hp, Math.round((8 + 2.6 * u.level + u.maxmp * 0.08) * spell.power * r.near(1, 0.1)));
        t.hp += n;
        b.sparks.push({ kind: "number", on: t, text: `+${n}`, c: K.G3, t: 0 });
        if (!spell.all) yield* line(`${t.name} feels ${n} better.`);
      }
      if (spell.all) yield* line("Everyone feels better.");
    } else if (spell.kind === "sleep") {
      b.sparks.push({ kind: "zzz", on, t: 0 });
      if (r.chance(on.boss ? 0.15 : 0.7)) { on.asleep = r.int(2, 3); yield* line(`${The(on)} nods off.`); } else yield* line(`${The(on)} stifles a yawn.`);
    } else {
      for (const t of spell.all ? alive("them") : [on?.hp > 0 ? on : alive("them")[0]]) {
        if (!t) break;
        const weak = t.weak === spell.element;
        b.sparks.push({ kind: spell.element, on: t, t: 0, big: true });
        g.sound[spell.element]();
        yield* pause(12);
        const n = yield* hurt(t, (u.spellPower * spell.power - t.def * 0.15) * (weak ? 1.6 : 1) * r.near(1, 0.15), u);
        yield* line(`${The(t)} takes ${n}${weak ? ". It hated that!" : "."}`, 0.7);
        if (spell.element === "ice" && t.hp > 0) t.spd *= 0.7;
        if (t.hp <= 0) yield* fall(t);
      }
    }
  }
  function* herb(u, on) {
    give(s.goods, "herb", -1);
    const n = Math.min(on.max - on.hp, Math.round(12 + on.max * 0.3));
    on.hp += n;
    g.sound.heal();
    yield* line(`${u.name} ${on === u ? "eats" : `feeds ${on.name}`} some kale. ${n} HP back.`);
  }
  function* soupUp(u, soup) {
    soup.n--;
    s.soups = s.soups.filter(q => q.n > 0);
    yield* line(isBomb(soup) ? `${u.name} hurls the ${soup.name}!` : `${u.name} passes round the ${soup.name}.`);
    for (const e of soup.effects) {
      if (e.k === "heal") { g.sound.heal(); for (const t of alive("us")) t.hp = Math.min(t.max, t.hp + e.v); yield* line(`Everyone gets ${e.v} HP back.`); }
      if (e.k === "mind") { g.sound.heal(); for (const t of alive("us")) t.mp = Math.min(t.maxmp, t.mp + e.v); yield* line(`Everyone gets ${e.v} MP back.`); }
      if (["might", "guard", "haste", "luck"].includes(e.k)) {
        const fresh = !s.buffs[e.k];
        s.buffs[e.k] = Math.max(s.buffs[e.k] ?? 0, e.v);
        if (fresh) for (const t of b.us) { if (e.k === "might") t.atk *= 1.25; if (e.k === "guard") t.def *= 1.35; if (e.k === "haste") t.spd *= 1.6; }
        yield* line({ might: "Arms feel bigger!", guard: "Skin feels thicker!", haste: "Everything feels slower!", luck: "Four-leaf croutons!" }[e.k]);
      }
      if (BOMBS.includes(e.k)) {
        g.sound[e.k]();
        for (const t of alive("them")) { b.sparks.push({ kind: e.k, on: t, t: 0, big: true }); yield* hurt(t, e.v * (t.weak === e.k ? 1.6 : 1) * r.near(1, 0.1), u); }
        yield* line("Soup everywhere!");
        for (const t of b.them) if (t.hp <= 0 && !t.dying) yield* fall(t);
      }
    }
  }

  // ---- asking the player ----
  function* command(u) {
    const menu = new Menu([
      { text: "Fight", value: "hit" }, { text: "Spell", value: "cast", off: !u.spells.some(k => SPELLS[k].mp <= u.mp && !SPELLS[k].field) },
      { text: "Item", value: "item", off: !b.herbs() && !s.goods.salts && !s.soups.length }, { text: "Guard", value: "guard" }, { text: "Auto", value: "auto" }, { text: "Run", value: "run" }
    ], { x: 4, y: 119, w: 104, rows: 3, cols: 2, cancel: false, title: u.name, index: b.lastPick ?? 0 });
    for (;;) {
      b.menu = menu;
      const what = yield menu;
      b.lastPick = what === "hit" || what === "cast" ? menu.index : 0;
      if (what === "guard" || what === "run") { b.menu = null; return { do: what }; }
      if (what === "auto") { b.auto = true; b.menu = null; return null; }
      if (what === "hit") { const on = yield* pickFoe(); if (on) { b.menu = null; return { do: "hit", on }; } }
      if (what === "cast") {
        const list = new Menu(u.spells.filter(k => !SPELLS[k].field).map(k => ({ text: SPELLS[k].name, right: SPELLS[k].mp, value: k, off: SPELLS[k].mp > u.mp })), { x: 110, y: 119, w: 126, rows: 3, title: "Spell" });
        b.menus = [list];
        const spell = yield list;
        b.menus = [];
        if (!spell) continue;
        const kind = SPELLS[spell];
        const on = kind.all ? null : kind.kind === "heal" ? yield* pickFriend() : yield* pickFoe();
        if (kind.all || on) { b.menu = null; return { do: "cast", spell, on }; }
      }
      if (what === "item") {
        const list = new Menu([
          ...["herb", "salts"].filter(k => s.goods[k]).map(k => ({ text: GOODS[k].name, right: s.goods[k], value: k, icon: icon(GOODS[k].icon, GOODS[k].ink) })),
          ...s.soups.map(p => ({ text: p.name.slice(0, 22), right: p.n, value: p, icon: icon("soup", isBomb(p) ? "red" : "yellow") }))
        ], { x: 56, y: 119, w: 180, rows: 3, title: "Item", onMove: i => { if (i && typeof i.value === "object") b.last = tastes(i.value); } });
        b.menus = [list];
        const pick = yield list;
        b.menus = [];
        if (!pick) continue;
        if (typeof pick === "object") { b.menu = null; return { do: "soup", soup: pick }; }
        const on = yield* pickFriend(pick === "salts");
        if (on) { b.menu = null; return { do: pick, on }; }
      }
    }
  }
  function* pickFoe() {
    const list = alive("them");
    if (list.length === 1) return list[0];
    let i = Math.max(0, list.indexOf(b.lastFoe));
    for (;;) {
      b.pointer = list[i];
      yield TICK;
      const { pressed } = g.input;
      if (pressed.left || pressed.up) { i = (i + list.length - 1) % list.length; g.sound.move(); }
      if (pressed.right || pressed.down) { i = (i + 1) % list.length; g.sound.move(); }
      if (pressed.b) { b.pointer = null; g.sound.back(); return null; }
      if (pressed.a) { b.pointer = null; b.lastFoe = list[i]; g.sound.pick(); return list[i]; }
    }
  }
  function* pickFriend(fallen) {
    const list = b.us.filter(o => (o.hp <= 0) === !!fallen);
    if (!list.length) { g.sound.nope(); return null; }
    if (list.length === 1) return list[0];
    const m = new Menu(list.map(o => ({ text: o.name, right: `${o.hp}/${o.max}`, value: o })), { x: 110, y: 119, w: 126, rows: 3, title: "Who?" });
    b.menus = [m];
    const on = yield m;
    b.menus = [];
    return on;
  }

  // ---- the monsters' party pieces ----
  function* trick(u, on) {
    switch (u.trick) {
      case "split": {
        if (alive("them").length >= 5 || u.hp < u.max * 0.2 || u.boss) return yield* strike(u, on);
        const half = Math.ceil(u.hp / 2);
        u.hp = half;
        b.them.push({ ...u, hp: half, max: u.max, state: "keen", since: 0, exp: Math.ceil(u.exp / 2), gold: Math.ceil(u.gold / 2), seen: 0, elite: null, small: true });
        g.sound.poof();
        return yield* line(`${The(u)} splits! It's of two minds.`);
      }
      case "steal": {
        const n = Math.min(s.gold, r.int(1, 2 + u.level * 2));
        if (!n) return yield* strike(u, on);
        s.gold -= n; b.stolen += n; u.loot = (u.loot ?? 0) + n;
        g.sound.nope();
        return yield* line(`${The(u)} picks your pocket! ${n} gold gone.`);
      }
      case "drain": {
        yield* line(`${The(u)} goes for the neck!`, 0.7);
        const n = yield* hurt(on, Math.max(1, (u.atk - on.def * 0.5) * 0.45), u);
        u.hp = Math.min(u.max, u.hp + n);
        yield* line(`${on.name} is ${n} HP lighter.`);
        if (on.hp <= 0) yield* fall(on);
        return;
      }
      case "sleep":
        b.sparks.push({ kind: "zzz", on, t: 0 });
        yield* line(`${The(u)} puffs out spores.`, 0.8);
        if (r.chance(0.5)) { on.asleep = 2; return yield* line(`${on.name} is out like a light.`); }
        return yield* line(`${on.name} sneezes and carries on.`);
      case "poison":
        yield* strike(u, on, 0.7);
        if (on.hp > 0 && !on.poison && r.chance(0.6)) { on.poison = 4; yield* line(`${on.name} has gone a funny colour.`); }
        return;
      case "guard":
        u.shell = 2; u.guard = true;
        return yield* line(`${The(u)} ${u.family === "crab" ? "pulls its legs in" : "raises its shield"}.`);
      case "bash":
        yield* line(`${The(u)} winds up...`, 0.8);
        if (r.chance(0.3)) { g.sound.miss(); return yield* line("...and falls over."); }
        return yield* strike(u, on, 1.55, { sure: true });
      case "curse":
        on.cursed = true;
        return yield* line(`${The(u)} says something hurtful. ${on.name}'s arms feel weak.`);
      case "stare":
        yield* line(`${The(u)} stares at ${on.name}.`, 0.8);
        if (r.chance(0.55)) { on.asleep = 1; return yield* line(`${on.name} feels judged and loses a turn.`); }
        return yield* line(`${on.name} stares back. Awkward.`);
      case "hex": {
        const el = r.pick(BOMBS);
        yield* line(`${The(u)} mutters something with too many consonants.`, 0.8);
        b.sparks.push({ kind: el, on, t: 0 });
        g.sound[el]();
        const n = yield* hurt(on, (2 + u.level * 1.15) * r.near(1, 0.2), u);
        yield* line(`${on.name} takes ${n}.`);
        if (on.hp <= 0) yield* fall(on);
        return;
      }
      case "breath":
        yield* line(`${The(u)} breathes in...`, 1);
        g.sound.fir();
        for (const t of alive("us")) { b.sparks.push({ kind: "fir", on: t, t: 0 }); yield* hurt(t, Math.max(2, (u.atk - t.def * 0.4) * 0.34) * r.near(1, 0.15), u); }
        yield* line("...and out. Toasty!");
        for (const t of b.us) if (t.hp <= 0 && !t.told) { t.told = true; yield* fall(t); }
        return;
    }
  }

  // ---- one turn each ----
  function* act(u) {
    if (u.hp <= 0 || u.gone) return;
    u.guard = false;
    if (u.shell) u.shell--;
    if (u.poison) {
      u.poison--;
      const n = Math.max(1, Math.round(u.max * 0.05));
      u.hp = Math.max(1, u.hp - n);
      b.sparks.push({ kind: "number", on: u, text: String(n), c: K.U2, t: 0 });
    }
    if (u.t?.reg && u.hp < u.max) { u.hp = Math.min(u.max, u.hp + u.t.reg); b.sparks.push({ kind: "number", on: u, text: `+${u.t.reg}`, c: K.G3, t: 0 }); }
    if (u.asleep) { u.asleep--; return yield* line(`${The(u)} ${u.asleep ? "snores" : "stirs"}.`, 0.6); }

    let move;
    if (u.side === "them") { foeMind.step(u, b); move = foeMove(u, b); } else {
      fighter.step(u, b);
      move = u === hero && !b.auto ? yield* command(u) : null;
      move ??= chooseMove(u, b);
    }
    if (move.on && move.on.hp <= 0 && !["salts"].includes(move.do)) move.on = alive(move.on.side)[0];
    if (!move.on && ["hit", "trick"].includes(move.do)) return;
    u.lunge = 10;
    switch (move.do) {
      case "hit":
        yield* line(u.side === "us" && move.rage ? `${u.name} sees red!` : `${The(u)} ${verb(u, r)} ${the(move.on)}.`, 0.6);
        return yield* strike(u, move.on, move.rage ? 1.3 : 1);
      case "cast": return yield* cast(u, move.spell, move.on);
      case "herb": return yield* herb(u, move.on);
      case "salts": {
        give(s.goods, "salts", -1);
        move.on.hp = Math.round(move.on.max / 2);
        move.on.told = false;
        g.sound.heal();
        return yield* line(`${move.on.name} sits up and says something unprintable.`);
      }
      case "soup": return yield* soupUp(u, move.soup);
      case "guard": u.guard = true; return yield* line(`${The(u)} ${u.side === "us" ? "braces" : "hunkers down"}.`, 0.8);
      case "cower": return yield* line(`${u.name} hides behind ${hero === u ? "a leaf" : hero.name}.`);
      case "pose": u.guard = false; return yield* line(`${u.name} ${r.pick(["flexes at", "waves to", "winks at"])} the crowd. There's no crowd.`);
      case "trick": return yield* trick(u, move.on);
      case "call": {
        const again = foe(r, { family: u.family, level: u.level });
        again.seen = 0;
        b.them.push(again);
        return yield* line(`${The(u)} is lonely and calls a friend.`);
      }
      case "run":
        if (u.side === "them") { u.gone = true; u.hp = 0; u.dying = 24; u.ran = true; g.sound.run(); return yield* line(`${The(u)} remembers an appointment.`); }
        g.sound.run();
        if (r.chance(clamp(0.5 + (hero.spd - Math.max(...alive("them").map(o => o.spd))) * 0.02 + (b.tries ?? 0) * 0.25, 0.25, 0.95)) && !b.them.some(o => o.boss)) { b.fled = true; return yield* line("You leg it!"); }
        b.tries = (b.tries ?? 0) + 1;
        return yield* line(b.them.some(o => o.boss) ? "There's no running from this one." : "You run on the spot for a bit.");
    }
  }

  // ---- and round it goes ----
  g.sound.music("battle", b.them.some(u => u.boss));
  const many = b.them.length;
  yield* line(many === 1 ? `${The(b.them[0])} ${b.them[0].boss ? "looks up." : r.pick(["draws near", "wants a word", "is in the way"]) + "."}` : `${The(b.them[0])} and ${many === 2 ? "a friend" : `${many - 1} friends`} ${r.pick(["draw near", "want a word", "are in the way"])}.`, 1.2);
  if (first === "us") yield* line("You caught them napping!");
  if (first === "them") yield* line("They got the jump on you!");
  for (let round = 0; ; round++) {
    const order = [...b.us, ...b.them].filter(u => u.hp > 0).map(u => [u, u.spd * r.near(1, 0.25)]).sort((a, c) => c[1] - a[1]).map(([u]) => u);
    for (const u of order) {
      if (round === 0 && first && u.side !== first) continue;
      yield* act(u);
      if (u.boss && b.us.length > 1 && u.hp > 0 && alive("us").length) yield* act(u); // big ones keep up with a crowd
      if (b.fled || !alive("them").length || !alive("us").length) break;
    }
    if (b.fled || !alive("them").length || !alive("us").length) break;
  }
  // put the bumps and bruises back on the real people
  s.auto = b.auto;
  for (const u of b.us) { u.ref.hp = u.hp; u.ref.mp = u.mp; }
  const won = !alive("them").length && alive("us").length > 0;
  yield* pause(16);
  if (won) yield* spoils(g, b, line, pause);
  else if (!b.fled) { g.sound.music(null); g.sound.lose(); yield* line(s.party.length > 1 ? "Everyone is face down in the dirt." : "Thou art rather dead.", 4); }
  for (const k of Object.keys(s.buffs)) if (--s.buffs[k] <= 0) delete s.buffs[k];
  const out = { won, fled: !!b.fled, killer: b.them.find(u => u.hp > 0)?.name, them: b.them };
  g.battle = null;
  return out;
}
const TICK = { update: () => ({ value: undefined }) };
const VERBS = { slime: ["wobbles at", "flops on"], rat: ["nibbles", "bites"], bat: ["swoops at", "flaps at"], shroom: ["headbutts", "barges"], snake: ["snaps at", "bites"], crab: ["pinches", "nips"], skeleton: ["rattles at", "swipes at"], ghost: ["passes through", "wails at"], eye: ["glares at", "blinks at"], golem: ["thumps", "leans on"], wizard: ["pokes", "whacks"], knight: ["jousts", "clouts"], mimic: ["chomps", "slams on"], dragon: ["claws", "chews"] };
const verb = (u, r) => (u.side === "them" ? r.pick(VERBS[u.family]) : r.pick({ dagger: ["stabs", "pokes"], sword: ["slashes", "swings at"], axe: ["chops", "hacks at"], mace: ["bonks", "clobbers"], staff: ["prods", "whacks"] }[u.ref.gear.hand?.type] ?? ["punches", "slaps"]));

// ---------- what you get for it ----------

function* spoils(g, b, line, pause) {
  const { s, r } = g;
  const beaten = b.them.filter(u => !u.ran);
  const team = party(s);
  const bonus = k => Math.max(0, ...b.us.map(u => u.t[k])) / 100 + (k === "lck" && s.buffs.luck ? 0.5 : 0);
  const exp = Math.round(beaten.reduce((n, u) => n + u.exp, 0) * (1 + bonus("xp")));
  const gold = Math.round(beaten.reduce((n, u) => n + u.gold + (u.loot ?? 0), 0) * (1 + bonus("gld")));
  const luck = bonus("lck") * 100;
  g.sound.music(null);
  g.sound.fanfare("win");
  s.gold += gold;
  s.wins = (s.wins ?? 0) + 1;
  yield* line(`${exp} exp and ${gold} gold.`, 1.2);

  // learn your enemy
  for (const u of beaten) {
    const before = masteryOf(s, u.kind.key);
    s.kills[u.kind.key] = (s.kills[u.kind.key] ?? 0) + 1;
    if (masteryOf(s, u.kind.key) > before) { g.sound.fanfare("small"); yield* line(`You've got the measure of ${u.kind.name}s. +5% damage to them!`, 1.6); }
  }
  // drops
  const found = {};
  for (const u of beaten) {
    if (r.chance(u.boss || u.elite ? 1 : 0.5 + luck / 400)) { const key = `${u.family}:${gradeOf(u.level)}`; found[key] = (found[key] ?? 0) + (u.boss ? 4 : u.elite ? 2 : 1); }
  }
  for (const [key, n] of Object.entries(found)) { give(s.bits, key, n); yield* line(`Got ${n > 1 ? `${n} ` : ""}${bit(key).name}.`, 0.8); }
  for (const u of beaten) {
    if (r.chance(u.boss ? 1 : 0.09)) { const m = metalFor(u.level); give(s.ore, m, u.boss ? 5 : 1); yield* line(`Got ${u.boss ? "5 " : ""}${METALS[m].ore}.`, 0.7); }
    if (r.chance(0.05)) { give(s.goods, "herb"); yield* line("Got some Medicinal Kale.", 0.7); }
    const drops = u.boss ? 2 : r.chance((u.elite ? 0.6 : 0.075) * (1 + luck / 100)) ? 1 : 0;
    for (let n = 0; n < drops; n++) yield* findGear(g, makeGear(r, Math.max(1, u.level + r.int(-1, 1)), { rarity: rollRarity(r, luck + (u.elite ? 60 : 0), u.boss ? 2 : u.elite ? 1 : 0) }), line);
  }
  // and now you're better at it
  for (const p of team) {
    if (p.hp <= 0) { p.hp = 1; continue; }
    const was = p.level;
    if (!gainExp(p, exp)) continue;
    g.sound.fanfare("level");
    b.sparks.push({ kind: "level", on: b.us.find(u => u.ref === p), t: 0 });
    const t = stats(p);
    Object.assign(b.us.find(u => u.ref === p), { hp: p.hp, max: t.hp, mp: p.mp, maxmp: t.mp });
    yield* line(`${p.name} is now level ${p.level}! HP ${t.hp}, attack ${t.atk}, defence ${t.def}.`, 2.4);
    for (let l = was + 1; l <= p.level; l++) if (learnsAt(p, l)) yield* line(`${p.name} learned ${learnsAt(p, l).name}. ${learnsAt(p, l).says}.`, 2.2);
  }
  yield* pause(b.auto ? 10 : 24);
}
export function* findGear(g, item, line) {
  g.s.gear.push(item);
  g.sound.fanfare(item.rarity >= 3 ? "level" : "small");
  if (item.rarity === 4) news(g, "legend", { name: item.name });
  yield* line(`Found ${/^(The|Third)/.test(item.name) ? "" : /^[AEIOU]/.test(item.name) ? "an " : "a "}${fullName(item)}!${item.rarity >= 2 ? ` ${["", "", "Rare.", "Epic!", "LEGENDARY!"][item.rarity]}` : ""}`, 1 + item.rarity * 0.5);
}

// ==========================================
// THE PICTURE
// ==========================================

const scenes = new Map();
function backdrop(name) {
  if (scenes.has(name)) return scenes.get(name);
  const L = new Layer(240, 84);
  const theme = THEMES[name];
  if (theme) {
    const w = INKS[theme.wall];
    const f = INKS[theme.floor];
    L.each(0, 0, 240, 52, (x, y) => {
      const row = Math.floor(y / 8);
      if (y % 8 === 7 || (x + (row % 2) * 9) % 18 === 17) return K.C0;
      const glow = Math.max(0, 1 - Math.hypot(x - 40, (y - 20) * 1.3) / 52, 1 - Math.hypot(x - 200, (y - 20) * 1.3) / 52);
      return shade([K.C0, w[0], w[1], w[2]], 0.2 + glow * 0.75, x, y, 1.6);
    });
    for (const x of [40, 200]) { L.rect(x - 1, 20, 3, 10, K.N1); L.disc(x, 16, 3, K.O3); L.disc(x, 16, 1.6, K.Y2); L.set(x, 11, K.O2); }
    L.each(0, 52, 240, 32, (x, y) => ((y - 52) % 9 === 0 || Math.abs((x - 120) / (y - 30)) % 1 < 0.05 ? f[0] : shade([K.C0, f[0], f[1]], 0.85 - (84 - y) / 60, x, y, 1.6)));
    L.rect(0, 51, 240, 2, K.C0);
  } else {
    const night = name.endsWith("-night");
    const land = name.replace("-night", "");
    const sky = night ? [K.B0, K.W1, K.W0] : [K.P6, K.B2, K.B1];
    L.each(0, 0, 240, 56, (x, y) => shade(sky, 1 - y / 60, x, y, 1.5));
    if (night) { for (let n = 0; n < 40; n++) L.set((n * 71 + 9) % 240, (n * 29) % 40, n % 3 ? K.B2 : K.P6); L.disc(196, 14, 7, K.P5); L.disc(199, 12, 6, K.W0); } else { L.disc(196, 14, 7, K.Y2); L.disc(195, 13, 5, K.P6); for (const [x, y] of [[40, 12], [120, 8], [150, 20]]) { L.round(x, y, 26, 5, 2, K.P6); L.round(x + 6, y - 3, 12, 6, 3, K.P6); } }
    const near = { grass: [K.G1, K.G2, K.G3], forest: [K.G0, K.G1, K.G2], hills: [K.N1, K.Y0, K.G2], sand: [K.P2, K.P3, K.P4], swamp: [K.L0, K.L1, K.L2] }[land] ?? [K.G1, K.G2, K.G3];
    const hill = (base, high, k, c) => { for (let x = 0; x < 240; x++) { const top = Math.round(base - Math.abs(Math.sin(x * k + base)) * high - Math.sin(x * k * 2.7) * high * 0.2); for (let y = top; y < 58; y++) L.set(x, y, y < top + 2 ? c[1] : threshold(x, y) < 0.3 ? c[1] : c[0]); } };
    hill(54, 24, 0.017, land === "sand" ? [K.B1, K.B2] : [K.B1, K.B2]);
    hill(57, land === "hills" ? 24 : 10, 0.03, [near[0], near[1]]);
    if (land === "forest") for (let n = 0; n < 17; n++) { const x = n * 15 + (n * 7) % 6; L.rect(x + 6, 40, 3, 18, K.N0); L.disc(x + 7, 34 + (n % 3) * 3, 10, (i, j) => shade([K.G0, K.G1, K.G2], 0.8 - (j - 24) / 26 - (i - x) / 50, i, j, 2)); }
    if (land === "swamp") for (let n = 0; n < 9; n++) { const x = 8 + n * 27; L.line(x, 58, x + 3, 38, K.L0); L.line(x + 3, 44, x + 9, 38, K.L0); L.line(x + 2, 48, x - 4, 42, K.L0); }
    L.each(0, 56, 240, 28, (x, y) => shade(near, 0.9 - (y - 56) / 40, x, y, 1.8));
    for (let n = 0; n < 60; n++) { const x = (n * 83) % 238; const y = 60 + (n * 37) % 23; L.set(x, y, near[2]); L.set(x + 1, y - 1, near[2]); }
    if (night) for (let n = 0; n < L.px.length; n++) if (n > 240 * 40 && threshold(n % 240, (n / 240) | 0) < 0.6) L.px[n] = darker[L.px[n]];
  }
  scenes.set(name, L);
  return L;
}

const lay = b => { // where each monster stands
  const list = b.them;
  const gap = Math.min(56, 218 / Math.max(1, list.length));
  list.forEach((u, i) => { const x = 120 + (i - (list.length - 1) / 2) * gap; u.x = u.x === undefined ? x : u.x + (x - u.x) * 0.2; });
};

export function drawBattle(L, g, active) {
  const b = g.battle;
  b.t++;
  lay(b);
  const dx = b.shake > 0 ? [2, -2, 1, -1][b.shake-- % 4] : 0;
  L.rect(0, 0, L.w, L.h, K.C0);
  L.blit(backdrop(b.scene), dx, 34);
  L.rect(0, 33, L.w, 1, K.P6);
  L.rect(0, 118, L.w, 1, K.P6);

  for (const u of b.them) {
    if (u.dying > 40) continue;
    const pic = monster(u.family, u.ink, u.accent, u.boss);
    u.seen = Math.min(30, u.seen + 1);
    const hop = u.lunge > 0 ? Math.round(Math.sin(u.lunge-- / 10 * Math.PI) * 6) : 0;
    const float = ["bat", "ghost", "eye"].includes(u.family) ? Math.round(Math.sin(b.t / 18 + u.x) * 3) - 5 : 0;
    const squash = u.hp > 0 && b.t % 60 < 30 && !u.asleep ? 0 : 1;
    const x = Math.round(u.x - pic.w / 2) + dx;
    const y = GROUND - pic.h + hop + float + squash;
    L.each(Math.round(u.x) - (pic.w * 0.36 | 0), GROUND - 3, Math.round(pic.w * 0.72), 5, (i, j, now) => (threshold(i, j) < 0.6 ? darker[now] : undefined));
    const white = u.flash > 0 && u.flash-- % 4 < 2;
    if (u.dying) u.dying++;
    const fade = u.dying ? u.dying / 34 : u.seen < 14 ? 1 - u.seen / 14 : 0;
    for (let j = 0; j < pic.h - squash; j++) for (let i = 0; i < pic.w; i++) {
      const p = pic.px[j * pic.w + i];
      if (p === NONE || (fade && threshold(i, j) < fade)) continue;
      const X = x + i;
      const Y = y + j;
      if (X >= 0 && X < L.w && Y > 33 && Y < 118) L.px[Y * L.w + X] = white ? K.P6 : p;
    }
    if (u.hp > 0 && u.hp < u.max) { const w = u.boss ? 60 : 26; L.rect(Math.round(u.x) - w / 2 - 1, GROUND + 1, w + 2, 4, K.C0); bar(L, Math.round(u.x) - w / 2, GROUND + 2, w, u.hp / u.max, u.hp < u.max * 0.3 ? [K.O0, K.O2, K.O3] : [K.G1, K.G2, K.G3]); }
    if (u.asleep && u.hp > 0) L.blit(icon("zzz"), Math.round(u.x) + 12, y - 2 - (b.t >> 4) % 3);
    if (u.state !== "keen" && u.hp > 0) L.label(Math.round(u.x) - 9, Math.max(36, y - 6), { cross: "CROSS", scared: "SCARED", lonely: "LONELY" }[u.state] ?? "", K.Y2, K.C0);
  }
  if (b.pointer) { const pic = monster(b.pointer.family, b.pointer.ink, b.pointer.accent, b.pointer.boss); L.art(Math.round(b.pointer.x) - 4, Math.max(36, GROUND - pic.h - 8 + (b.t % 20 < 10 ? 0 : 1)), ["#########", ".#######.", "..#####..", "...###...", "....#...."], { "#": K.Y2 }); }

  const w = 78;
  const x0 = Math.round((240 - b.us.length * (w + 2) + 2) / 2);
  b.us.forEach((u, i) => {
    u.bx = x0 + i * (w + 2) + 39;
    const x = x0 + i * (w + 2) + (u.flash > 0 ? (u.flash-- % 4 < 2 ? 1 : -1) : 0);
    const low = u.hp < u.max * 0.28;
    box(L, x, 0, w, 32, null, u.hp <= 0 ? K.O1 : low ? K.O3 : K.P6);
    write(L, x + 6, 4, u.name.slice(0, 8), u.hp <= 0 ? K.C5 : K.P6);
    right(L, x + w - 6, 4, u.level, K.C6);
    bar(L, x + 6, 13, 34, u.hp / u.max, low ? [K.O0, K.O2, K.O3] : [K.G1, K.G2, K.G3]);
    right(L, x + w - 6, 12, Math.max(0, Math.ceil(u.hp)), low ? K.O3 : K.P6);
    if (u.maxmp > 3) { bar(L, x + 6, 18, 34, u.mp / u.maxmp, [K.B0, K.B1, K.B2]); }
    const tag = u.hp <= 0 ? "DOWN" : u.asleep ? "ASLEEP" : u === b.us[0] && !b.auto ? "" : u.state.toUpperCase();
    L.label(x + 6, 23, tag, { furious: K.O3, shaky: K.Y2, caring: K.T3, cocky: K.U2 }[u.state] ?? K.C5);
    let sx = x + w - 10;
    for (const [on, c] of [[u.poison, K.U2], [u.cursed, K.O2], [u.guard, K.B2]]) if (on) { L.rect(sx, 24, 3, 3, c); sx -= 5; }
  });

  box(L, 0, 120, 240, 56);
  if (b.menu) { b.menu.draw(L, active === b.menu); if (!b.menus?.length) wrap(b.last ?? "", 19).slice(0, 4).forEach((t, i) => write(L, 114, 127 + i * 11, t, K.C6)); } else b.log.forEach((t, i) => write(L, 9, 127 + i * 11, t, i === b.log.length - 1 ? K.P6 : K.C6));
  if (b.menu) for (const m of b.menus ?? []) m.draw(L, active === m);
  if (b.auto && !b.menu && b.t % 60 < 40) L.label(196, 169, "B STOPS", K.Y1, K.C0);
  if (b.auto && !b.menu) L.label(174, 169, "AUTO", K.G3, K.C0);
  sparks(L, b);
}

function sparks(L, b) {
  for (const p of b.sparks) {
    p.t++;
    const u = p.on;
    if (!u) continue;
    const us = u.side === "us";
    const x = Math.round(us ? u.bx ?? 120 : u.x);
    const y = us ? 20 : GROUND - 26;
    if (p.kind === "number") {
      const up = Math.round(Math.sin(Math.min(1, p.t / 18) * Math.PI / 2) * 14);
      const at = us ? y + 18 - up / 2 : y - 6 - up;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) centre(L, x + i, at + j | 0, p.text, K.C0);
      centre(L, x, at | 0, p.text, p.c);
    } else if (p.kind === "fir") {
      for (let n = 0; n < (p.big ? 16 : 6); n++) { const a = n * 2.4; const k = (p.t + n * 3) % 20; const r = Math.max(0, 4 - k / 5); L.disc(Math.round(x + Math.cos(a) * (6 + n)), Math.round(y + 16 - k * 1.8), r, [K.Y2, K.O3, K.O2][Math.min(2, (k / 7) | 0)]); }
    } else if (p.kind === "ice") {
      for (let n = 0; n < (p.big ? 9 : 4); n++) { const a = n * 0.7 + p.t / 14; const d = Math.max(2, 26 - p.t); const [i, j] = [Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d)]; L.art(i - 2, j - 2, ["..#..", ".#o#.", "#ooo#", ".#o#.", "..#.."], { "#": K.B2, o: K.P6 }); }
    } else if (p.kind === "zap") {
      if (p.t % 6 < 4) { let px = x + ((p.t * 7) % 13) - 6; let py = us ? 2 : 36; while (py < (us ? 30 : GROUND - 6)) { const nx = x + ((py * 13 + p.t * 5) % 17) - 8; L.line(px, py, nx, py + 9, K.Y2); L.line(px + 1, py, nx + 1, py + 9, K.P6); px = nx; py += 9; } }
    } else if (p.kind === "zzz") { for (let n = 0; n < 3; n++) L.blit(icon("zzz"), x - 14 + n * 10, y - ((p.t + n * 8) >> 1) % 20); } else if (p.kind === "level") {
      for (let n = 0; n < 10; n++) { const k = (p.t * 0.7 + n * 5) % 34; L.set(Math.round(x - 34 + n * 7.5), Math.round(32 - k), n % 2 ? K.Y2 : K.P6); L.set(Math.round(x - 34 + n * 7.5), Math.round(33 - k), K.Y1); }
    }
  }
  b.sparks = b.sparks.filter(p => p.t < (p.kind === "level" ? 90 : p.kind === "number" ? 34 : 26));
}
