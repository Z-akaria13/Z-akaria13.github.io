// What people say. Nothing here is a script: each line is offered up by something
// true right now (an empty stomach, a dead king, a pal who's off adventuring), the
// loudest one wins, and the speaker's temperament does the rest.
import { BUILDINGS, FAMILIES, JOBS, THEMES } from "./data.js";
import * as v from "./village.js";
import { stats } from "./loot.js";
import { far } from "./world.js";

const cap = t => t[0].toUpperCase() + t.slice(1);

const OPEN = {
  grumpy: ["What now.", "Oh. You.", "Hmph.", "If you must know,"],
  cheerful: ["Hello hello!", "Lovely to see you!", "Ooh, it's you!", "Guess what!"],
  nervous: ["Oh! Er.", "Don't shout, but", "You didn't hear this from me.", "Eep. Hello."],
  poetic: ["O traveller,", "As the moon is my witness,", "Hark.", "Soft! Who comes?"],
  boastful: ["You're welcome, by the way.", "Ah, a fan.", "Between us professionals,", "Not to brag, but"],
  punny: ["Wait for it.", "Stop me if you've heard this.", "Ahem.", "I've been working on this one."]
};
const CLOSE = {
  grumpy: ["Typical.", "Not that anyone asked.", "Go away.", "Bah."],
  cheerful: ["Isn't life grand?", "Mind how you go!", "Ta-ta!", "Hugs!"],
  nervous: ["Is that normal?", "Please don't quote me.", "Did you hear that?", "Oh dear, oh dear."],
  poetic: ["Such is dust.", "And yet, the turnip grows.", "So turns the wheel.", "Alas. Alack. A sock."],
  boastful: ["I'd have done it faster.", "They'll write songs about me.", "It's a gift.", "Autographs later."],
  punny: ["I'm here all week.", "No? Nothing?", "Tough crowd.", "I'll see myself out."]
};
const PUNS = {
  farmer: ["I tried to grow a beard. Wrong seeds.", "Lettuce take a moment. Romaine calm.", "My carrots are outstanding in their field."],
  lumberer: ["I wood tell you a joke, but it's knot good.", "Trees. They're always leaving.", "I got the axe at my last job. Still have it."],
  digger: ["I dig my job. It has its ups and downs. Mostly downs.", "I take a lot for granite.", "Mine is a hole-some trade."],
  smith: ["I had a joke about steel but it's not very ironic.", "I make swords. I'm quite the edge case.", "Forge ahead, that's my motto."],
  trader: ["Business is slow, but it makes cents.", "I sell maps to the lost. They never find me.", "Buy one, get one."],
  barkeep: ["Beer with me.", "I'd tell you about our soup but it's a bisque.", "Raising the bar is heavy work."],
  vicar: ["I'm nun the wiser.", "Let us spray. The roses have greenfly.", "Thou shalt not covet thy neighbour's hut."],
  guard: ["I stand up for myself. Nine hours a day.", "Watch it. That's not a threat, it's my job.", "Halt! Who goes there? Is it knock knock?"],
  none: ["I'm between jobs. And between trees. And between meals.", "I used to be indecisive. Now I'm not sure.", "I'm reading a book on glue. Can't put it down."]
};

// How a fact comes out after being passed around: each retelling triples it
const blown = (n, hops) => n * 3 ** hops;
function tell(item, hops, from) {
  const via = hops ? `${from} says ` : "";
  const wow = hops > 1;
  switch (item.kind) {
    case "boss": return `${via}you flattened ${item.name}${wow ? ` with ${["one hand", "a spoon", "a stern look"][item.id % 3]}` : ""}. ${wow ? `All ${blown(2, hops)} of them!` : "Nice work!"}`;
    case "deep": return `${via}you got to floor ${blown(item.floor, hops)} of ${item.place}.${wow ? " I didn't think it had that many!" : ""}`;
    case "fell": return `${via}you got knocked out by ${wow ? `${blown(1, hops)} ` : "a "}${item.name}. ${wow ? "Twice." : "Are you all right?"}`;
    case "raided": return `${via}those raiders took ${blown(item.n, hops)} ${item.what}. ${wow ? "And a horse. We had a horse?" : "We need a guard."}`;
    case "guarded": return `${via}${item.who} saw off ${hops ? blown(1, hops) + " raiders" : "a raider"} last night${wow ? ", asleep" : ""}!`;
    case "routed": return `${via}you chased off the raiders${wow ? ` and ${blown(3, hops)} of their cousins` : ""}. We owe you one.`;
    case "built": return `${via}the new ${BUILDINGS[item.what].name.toLowerCase()} is up.${wow ? ` ${blown(1, hops)} storeys!` : item.n > 1 ? " Bigger than before!" : " Smells of paint."}`;
    case "arrived": return `${via}${item.who} moved in${wow ? `, with ${blown(1, hops)} cats` : ""}. ${wow ? "I can't see any cats." : "Seems nice."}`;
    case "left": return `${via}${item.who} has gone${wow ? ". Joined a circus, apparently" : ""}. It's quieter now.`;
    case "legend": return `${via}you found the ${item.name}${wow ? `. It ${["talks", "glows", "does taxes"][item.id % 3]}, I heard` : "! Can I hold it?"}`;
    case "tip": return `${via}there's a proper good chest on floor ${item.floor} of ${item.place}. ${hops ? "Might be nonsense." : "I'd go myself, but, you know. Monsters."}`;
    case "wed": return `${via}${item.who} and ${item.with} are inseparable these days${wow ? ". Literally. Glue accident" : ""}.`;
    default: return null;
  }
}
const SMALL = {
  grumpy: ["The grass is too green.", "Somebody's been whistling. Find them.", "I had a dream I was happy. Woke up livid.", "Weather's nice. I don't trust it."],
  cheerful: ["I waved at a cow today. It nodded!", "Have you ever really looked at a turnip? Gorgeous.", "I've learned a new song! It's mostly one note.", "Today's my favourite day. Yesterday was too."],
  nervous: ["Something rustled. It was me. I rustled.", "What if the fire goes out? What if it doesn't?", "I counted the trees again. There's one more.", "Do chests ever look at you?"],
  poetic: ["The hills are but the bones of older hills.", "I've written an ode to mud. It runs to nine pages.", "What is a hut, but a hat for a room?", "The evening wears its purple like a bruise."],
  boastful: ["I once wrestled a bear. The bear cried.", "I could have been the hero, you know. Scheduling.", "My sneeze put a wolf off its lunch.", "I taught that fire everything it knows."],
  punny: ["I'd make a slime joke, but it might not stick.", "I used to be a baker. Couldn't make enough dough.", "The skeleton didn't fight me. He hadn't the guts.", "I told the well a joke. It's deep, it'll get it."]
};

function topics(me, g) {
  const { s, r } = g;
  const n = me.needs;
  const hero = s.hero;
  const list = [];
  const say = (key, weight, ...lines) => list.push({ key, w: weight, text: r.pick(lines) });
  const has = type => v.standing(s, type).length > 0;
  const planned = type => s.built.some(b => b.type === type && b.done < 1);

  // ---- needs, and what would fix them ----
  if (n.food < 40) {
    if (s.food > 0) say("food", 60 - n.food, "I'm off to find something to eat.", "My stomach thinks my throat's been cut.");
    else if (!has("patch")) say("food", 110, "There's nothing to eat. A veg patch would sort that out.", planned("patch") ? "That patch can't come soon enough. I ate a belt." : "I had grass for lunch. Second helping of grass for tea.");
    else if (!s.folk.some(f => f.job === "farmer")) say("food", 110, "We've got a veg patch and nobody weeding it. The weeds are winning.");
    else say("food", 100, "The larder's bare. One farmer isn't enough for this lot.", "Dinner was the smell of someone else's dinner.");
  }
  if (!me.home) say("bed", 55, "I slept in a hedge. The hedge complained.", "Any chance of another hut? I'm sharing a log with a badger.", "I've no bed. I've named my favourite puddle, though.");
  else if (n.rest < 30) say("rest", 50 - n.rest / 2, "I'm so tired I said good morning to a bucket.", "Bed. Bed bed bed.");
  if (n.fun < 35) {
    if (!has("pub")) say("fun", 60 - n.fun, "There's nothing to do here. We stared at the fire. It stared back.", "What this place wants is a pub.", "I've started naming the stones. That one's Keith.");
    else say("fun", 45 - n.fun / 2, "I could murder a pint. And a pie. The pie first.");
  }
  if (n.safe < 45) {
    if (!has("tower")) say("safe", 70 - n.safe, "I heard howling. A watchtower would help me sleep.", "Those raiders will be back. We need a tower.");
    else if (!s.folk.some(f => f.job === "guard")) say("safe", 70 - n.safe, "Lovely tower. Shame there's nobody in it.");
    else say("safe", 50 - n.safe, "I jumped at my own shadow. It jumped too.");
  }

  // ---- work ----
  if (me.job) {
    const good = me.knack === me.job;
    say("job", 22, `Can't stop. ${cap(JOBS[me.job].verb)}.`, good ? `${cap(JOBS[me.job].verb)}, all day! I was born for it.` : `I'm a ${JOBS[me.job].name.toLowerCase()} now, but I've always fancied being a ${v.knackOf(me)}.`);
    if (me.trait === "punny" || r.chance(0.3)) say("pun", 24, ...PUNS[me.job]);
  } else {
    say("idle", 34, "I've got two hands and nothing in them. Give me a job?", `I was a ${v.knackOf(me)} back home, you know.`, `If you ever need a ${v.knackOf(me)}, I'm right here. Hint.`);
    if (me.trait === "punny") say("pun", 24, ...PUNS.none);
  }

  // ---- other people ----
  const pals = Object.entries(me.pals).map(([id, k]) => [+id === 0 ? hero : v.folkById(s, +id), k]).filter(([p]) => p && p !== hero).sort((a, b) => b[1] - a[1]);
  const [pal, bond] = pals[0] ?? [];
  if (pal?.state === "party" && bond > 1) say("away", 48, `Is ${pal.name} eating properly out there?`, `Keep ${pal.name} in one piece. I've got nobody to moan at.`);
  else if (pal && bond > 3) say("pal", 26, `${pal.name} and I put the world to rights last night. It's wrong again now.`, `${pal.name} is good company. Smells of ${{ farmer: "turnips", lumberer: "sap", digger: "gravel", smith: "soot", barkeep: "gravy" }[pal.job] ?? "nothing in particular"}, but good company.`);
  else if (pal && bond) say("pal", 16, `I was talking to ${pal.name} earlier. Well. ${pal.name} was talking.`);
  const down = v.villagers(s).find(f => f !== me && v.mood(f) < 35);
  if (down) say("down", 32, `${down.name} looks a bit ${down.needs.food < 30 ? "thin" : down.needs.rest < 30 ? "wobbly" : "glum"}. Go and have a word?`);

  // ---- things they've heard ----
  for (const k of me.knows) {
    const item = s.news.find(q => q.id === k.id);
    const text = item && tell(item, k.hops, k.from);
    if (!text) continue;
    list.push({ key: `news${k.id}`, w: (item.kind === "tip" ? 46 : 38) - (v.dayOf(s) - item.day) * 5, text, tip: item.kind === "tip" ? item : null });
  }

  // ---- you ----
  const t = stats(hero);
  if (hero.hp < t.hp * 0.35) say("hurt", 62, "You look dreadful. Sit by the fire a minute.", "Is that your blood? Is ANY of that your blood?");
  const fancy = Object.values(hero.gear).find(i => i?.rarity >= 3);
  if (fancy) say("gear", 24, `Is that ${fancy.rarity === 4 ? "THE" : "a"} ${fancy.name}? ${fancy.rarity === 4 ? "I thought it was a myth!" : "Very swish."}`);
  if (s.party.length === 1) say("alone", 13, "You go down there on your own? Take someone. Not me. Someone.");
  if (me.like > 65) say("like", 26, "You've done right by this place. By me and all.", "I told my mum about you.");
  if (me.like < 12) say("cold", 26, "We're not on speaking terms. That was me not speaking.");
  const [much] = Object.entries(s.kills).sort((a, b) => b[1] - a[1]);
  if (much && much[1] > 12) say("kills", 18, `${much[1]} ${v.FAMILY_PLURAL[much[0].split(":")[0]]}, they reckon. What did they ever do to you?`, `You've got a bit of ${FAMILIES[much[0].split(":")[0]].drop.toLowerCase()} in your hair.`);
  if (s.soups.length) say("soup", 17, `Is that ${s.soups[0].name} I can smell? Or is it you?`);
  if (me.wish && !me.wish.told) say("ask", 30, "I was going to ask you for something. It's gone. No, it's back.", "Don't suppose you do favours?");
  say("small", 19, ...SMALL[me.trait]);
  if (v.isEvening(s)) say("evening", 21, "Tools down, feet up.", has("pub") ? "First pint's always the best. The ninth is a close second." : "This is the bit of the day where a pub would go.");
  if (s.gold > 400) say("rich", 14, "You jingle when you walk. Just saying.");

  // ---- the world ----
  if (v.isNight(s)) say("night", 24, "Bad things walk about at night. Good things too, but quieter.", "Skeletons come out after nine. Union rules.");
  else say("day", 10, "Nice day for it.", "Looks like weather.", "I found a good stick today.");
  const next = g.world.sites.find((q, i) => !s.sites[i].clears);
  if (next) {
    const [fam] = THEMES[next.theme].families;
    const way = [Math.abs(next.y - 36) > 5 ? (next.y < 36 ? "north" : "south") : "", Math.abs(next.x - 44) > 5 ? (next.x < 44 ? "west" : "east") : ""].join("");
    say("hint", 17, `${s.sites[next.n].name}? Off to the ${way || "side"}. Full of ${v.FAMILY_PLURAL[fam]}.`, `${cap(v.FAMILY_PLURAL[fam])} can't stand ${{ fir: "fire", ice: "the cold", zap: "a good zap" }[FAMILIES[fam].weak]}. Everyone knows that.`);
  }
  if (far(me.x, me.y) > 10) say("out", 12, "Bit far from the fire, this.");
  return list;
}

// One reply, as a list of pages. Also what came of it: a tip, or a favour to ask.
export function speak(me, g) {
  const { r } = g;
  const list = topics(me, g).filter(t => !me.said.includes(t.key));
  const top = list.map(t => [t, t.w * (0.75 + r() * 0.5)]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? { key: "", text: "That's all I've got, honestly." };
  me.said = [...me.said, top.key].slice(-3);
  let text = cap(top.text);
  if (r.chance(0.42)) {
    const open = r.pick(OPEN[me.trait]);
    // running on from a comma, unless it starts with a name or an "I"
    if (open.endsWith(",") && !/^(I\b|[A-Z][a-z]+ (and|says|is|moved|saw|looks|has|was|kind)\b)/.test(text)) text = text[0].toLowerCase() + text.slice(1);
    text = `${open} ${text}`;
  }
  else if (r.chance(0.4)) text += ` ${r.pick(CLOSE[me.trait])}`;
  if (top.tip) { const site = g.s.sites[top.tip.site]; site.tips ??= []; if (!site.tips.includes(top.tip.floor)) site.tips.push(top.tip.floor); }
  return text;
}

export function askFavour(me) {
  const w = me.wish;
  const want = v.wishText(w);
  const why = {
    bits: ["Don't ask why.", "It's for a stew. Or a hat. We'll see.", "My gran swore by them.", "For science."],
    hunt: ["One of them bit my hat.", "They've been at the turnips.", "It's personal.", "They sing at night. Badly."],
    snack: ["I'm sick of raw turnip.", "Something with a proper smell to it."],
    build: ["It'd make this feel like a real place.", "I drew a plan. It's mostly arrows."]
  }[w.kind];
  return `I could do with ${want}. ${why[(me.id + w.n) % why.length]}`;
}
export const thanks = me => ({
  grumpy: "Took you long enough. Thanks.", cheerful: "Oh, you star! Here!", nervous: "For me? Really? Is it a trick?", poetic: "Thy kindness ripples outward.", boastful: "Knew you'd manage it, with my guidance.", punny: "That's sew kind. I'm in stitches."
}[me.trait]);
export const joining = me => ({
  grumpy: "Fine. But I'm not carrying anything.", cheerful: "Adventure! I'll get my good socks!", nervous: "Out there? With the teeth? All right. All right.", poetic: "Then let us be verse-mates.", boastful: "Wise choice. Try to keep up.", punny: "I'm game. Get it? You'll get it."
}[me.trait]);
export const refusing = me => ({
  grumpy: "With you? No.", cheerful: "Aw, not today. Ask me when we're better friends!", nervous: "Absolutely not. Maybe if I knew you better.", poetic: "My heart says stay. My knees agree.", boastful: "You couldn't afford me. Yet.", punny: "I'd come, but I'm not that way in-climbed."
}[me.trait]);
export const greetNew = f => `${f.name} here. ${v.callingOf(f)} by calling, ${v.knackOf(f)} by trade. I heard you had a spare bed.`;
