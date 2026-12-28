// The contents of the world. Most of the jokes live here; change them freely.

// ---------- monsters ----------

// One drawing per family. Going up a tier swaps the inks and the name, and the
// numbers come from the level, so a family never runs out.
// hp, atk, def, spd and pay are multipliers on what a monster of that level gets.
export const FAMILIES = {
  slime: {
    hp: 1, atk: 0.9, def: 0.8, spd: 0.7, pay: 0.9, trick: "split", drop: "Goo", essence: "reg", weak: "fir",
    tiers: [["Slimon", "green"], ["Subslime", "blue"], ["Limelight", "yellow"], ["Crime Slime", "red"], ["Slime Minister", "violet"], ["Slime Immemorial", "ice"]]
  },
  rat: {
    hp: 0.85, atk: 1, def: 0.8, spd: 1.3, pay: 1, trick: "steal", drop: "Tail", essence: "spd", weak: "ice",
    tiers: [["Brat", "brown"], ["Pi-Rat", "grey"], ["Bureauc-Rat", "blue"], ["Aristoc-Rat", "violet"], ["Autoc-Rat", "red"], ["Rat Race", "yellow"]]
  },
  bat: {
    hp: 0.7, atk: 0.95, def: 0.7, spd: 1.6, pay: 0.9, trick: "drain", drop: "Wing", essence: "lif", weak: "zap",
    tiers: [["Batty", "violet"], ["Acrobat", "teal"], ["Combat", "red"], ["Bat Debt", "green"], ["Batastrophe", "dark"], ["Bat Out Of Heck", "orange"]]
  },
  shroom: {
    hp: 1.2, atk: 0.8, def: 0.9, spd: 0.5, pay: 1, trick: "sleep", drop: "Spore", essence: "hp", weak: "fir",
    tiers: [["Fun Guy", "red"], ["Morel Support", "brown"], ["Shiitalker", "violet"], ["Truffle Maker", "dark"], ["Champ Ignon", "yellow"], ["Spore Loser", "teal"]]
  },
  snake: {
    hp: 0.9, atk: 1.15, def: 0.75, spd: 1.2, pay: 1.05, trick: "poison", drop: "Fang", essence: "ice", weak: "ice",
    tiers: [["Hissy Fit", "green"], ["Adder Upper", "yellow"], ["Fang You", "orange"], ["Boa Constructor", "blue"], ["Hiss Majesty", "violet"], ["Venom Mouse", "dark"]]
  },
  crab: {
    hp: 0.9, atk: 1, def: 1.7, spd: 0.6, pay: 1.1, trick: "guard", drop: "Claw", essence: "grd", weak: "zap",
    tiers: [["Shellfish", "orange"], ["Crabby", "red"], ["Clawsuit", "blue"], ["Pincer Movement", "teal"], ["Crustacean Of Duty", "dark"], ["Claustrophobe", "ice"]]
  },
  skeleton: {
    hp: 1, atk: 1.2, def: 1, spd: 0.9, pay: 1.15, trick: "bash", drop: "Bone", essence: "pow", weak: "fir",
    tiers: [["Bone Idle", "bone"], ["Numbskull", "ice"], ["Tibia Honest", "yellow"], ["Skullduggery", "teal"], ["Marrow Escape", "red"], ["Skele-Ton", "dark"]]
  },
  ghost: {
    hp: 0.8, atk: 1.05, def: 1.1, spd: 1.2, pay: 1.2, trick: "curse", drop: "Sheet", essence: "mp", weak: "zap",
    tiers: [["Boo Hoo", "ice"], ["Polterguest", "green"], ["Ghoulfriend", "violet"], ["Ghost Writer", "blue"], ["Dead Ringer", "orange"], ["Phantom Menopause", "red"]]
  },
  eye: {
    hp: 0.85, atk: 1.1, def: 0.9, spd: 1, pay: 1.2, trick: "stare", drop: "Lens", essence: "crt", weak: "ice",
    tiers: [["Eyesore", "red"], ["Private Eye", "blue"], ["Eye Witless", "teal"], ["Evil Eyedea", "violet"], ["I Of The Storm", "yellow"], ["Seeing Red", "dark"]]
  },
  golem: {
    hp: 1.6, atk: 1.25, def: 1.5, spd: 0.4, pay: 1.5, trick: "bash", drop: "Gravel", essence: "thn", weak: "ice",
    tiers: [["Rocky Start", "grey"], ["Gneiss Guy", "brown"], ["Taken For Granite", "blue"], ["Igneoramus", "red"], ["Shale Shocked", "teal"], ["Rock Concert", "violet"]]
  },
  wizard: {
    hp: 0.8, atk: 0.8, def: 0.8, spd: 1, pay: 1.4, trick: "hex", drop: "Dust", essence: "xp", weak: "zap",
    tiers: [["Wiz Kid", "blue"], ["Spell Chequer", "green"], ["Hex Boyfriend", "red"], ["Warlocksmith", "yellow"], ["Sorcerer's Appendix", "dark"], ["Wand Hit Wonder", "violet"]]
  },
  knight: {
    hp: 1.3, atk: 1.25, def: 1.5, spd: 0.8, pay: 1.5, trick: "guard", drop: "Rivet", essence: "zap", weak: "zap",
    tiers: [["Knight Shift", "grey"], ["Knight Mare", "dark"], ["Knight Owl", "brown"], ["Silent Knight", "ice"], ["Knight Knight", "violet"], ["Good Knight", "yellow"]]
  },
  mimic: {
    hp: 1.3, atk: 1.4, def: 1.2, spd: 0.8, pay: 3, trick: "steal", drop: "Hinge", essence: "lck", weak: "fir",
    tiers: [["Chest Pain", "brown"], ["Treasure Hurter", "red"], ["Box Office", "blue"], ["Think Inside", "violet"], ["Crate Expectations", "teal"], ["Lid Zeppelin", "dark"]]
  },
  dragon: {
    hp: 2.2, atk: 1.4, def: 1.4, spd: 1.1, pay: 3, trick: "breath", drop: "Scale", essence: "fir", weak: "ice",
    tiers: [["Scale Model", "green"], ["Dragonfruit", "red"], ["Wyrm Welcome", "blue"], ["Drag Race", "orange"], ["Drag Out", "violet"], ["Claws And Effect", "dark"]]
  }
};
export const TIER = 5; // levels per tier

// Now and then one turns up with a personality
export const ELITES = {
  Burly: { hp: 1.7, atk: 1.15, pay: 2.2, accent: "red" },
  Gilded: { hp: 1.2, def: 1.2, pay: 2, gold: 4, accent: "yellow" },
  Caffeinated: { hp: 1.1, spd: 2.2, pay: 1.9, accent: "orange" },
  Armoured: { hp: 1.2, def: 1.8, pay: 2, accent: "grey" },
  Overqualified: { hp: 1.4, atk: 1.25, def: 1.2, pay: 3, loot: 1, accent: "violet" }
};

// ---------- what things can do for you ----------

// Each affix: the word that goes in front, the phrase that goes behind, what the
// numbers mean, and how big it is on a level 1 item plus how much each level adds.
export const AFFIXES = {
  pow: { pre: "Hefty", post: "of Lifting With Your Knees", says: "attack", base: 1.5, per: 0.55 },
  grd: { pre: "Stout", post: "of Stodge", says: "defence", base: 1.5, per: 0.5 },
  hp: { pre: "Hearty", post: "of Second Helpings", says: "max HP", base: 4, per: 1.6 },
  mp: { pre: "Brainy", post: "of Big Ideas", says: "max MP", base: 2, per: 0.7 },
  spd: { pre: "Nippy", post: "of Being Late", says: "speed", base: 1, per: 0.35 },
  crt: { pre: "Keen", post: "of Lucky Guesses", says: "% crit", base: 3, per: 0.22, cap: 30 },
  lif: { pre: "Thirsty", post: "of Sipping", says: "% drain", base: 4, per: 0.25, cap: 25 },
  reg: { pre: "Mossy", post: "of Naps", says: "HP a turn", base: 1, per: 0.32 },
  thn: { pre: "Prickly", post: "of Personal Space", says: "thorns", base: 1.5, per: 0.5 },
  fir: { pre: "Spicy", post: "of Indigestion", says: "fire hit", base: 2, per: 0.6 },
  ice: { pre: "Frosty", post: "of Cold Shoulders", says: "ice hit", base: 2, per: 0.6 },
  zap: { pre: "Shocking", post: "of Static", says: "zap hit", base: 2, per: 0.6 },
  xp: { pre: "Studious", post: "of Overtime", says: "% exp", base: 5, per: 0.5, cap: 60 },
  gld: { pre: "Greedy", post: "of Petty Cash", says: "% gold", base: 10, per: 0.9, cap: 100 },
  lck: { pre: "Jammy", post: "of Finders Keepers", says: "% loot luck", base: 8, per: 0.7, cap: 80 }
};

export const RARITY = [
  { name: "Plain", weight: 62, ink: "bone" },
  { name: "Fine", weight: 25, ink: "green" },
  { name: "Rare", weight: 9, ink: "blue" },
  { name: "Epic", weight: 3, ink: "violet" },
  { name: "Legendary", weight: 0.7, ink: "orange" }
];

// Metals, by level. `ink` recolours the icon.
export const METALS = [
  { from: 1, name: "Wooden", ore: "Kindling", ink: "brown" },
  { from: 4, name: "Coppery", ore: "Copper Bits", ink: "orange" },
  { from: 9, name: "Ironic", ore: "Irony", ink: "grey" },
  { from: 14, name: "Stainless", ore: "Stain Remover", ink: "ice" },
  { from: 20, name: "Goldish", ore: "Goldish Flakes", ink: "yellow" },
  { from: 27, name: "Unobtainable", ore: "Unobtainium", ink: "violet" }
];

export const SLOTS = { hand: "Weapon", body: "Armour", off: "Shield", head: "Hat", charm: "Charm" };

// kind of thing: slot, numbers, and the names the legendary ones go by
export const GEAR = {
  dagger: { slot: "hand", atk: 0.75, spd: 1, crt: 6, legends: ["Stab In The Dark", "Cutlery Edge", "Shiv Of The Moment"] },
  sword: { slot: "hand", atk: 1, crt: 2, legends: ["Excaliburp", "The Edgelord", "Sword Of Mouth"] },
  axe: { slot: "hand", atk: 1.25, spd: -1, legends: ["Axe Of Kindness", "Axe Me Anything", "Tax Axe"] },
  mace: { slot: "hand", atk: 1.1, def: 0.15, legends: ["Mace To Mace", "Club Sandwich", "Blunt Remark"] },
  staff: { slot: "hand", atk: 0.6, mp: 1, legends: ["Staff Meeting", "Staff Infection", "Skeleton Staff"] },
  mail: { slot: "body", def: 1, legends: ["Chain Mail (Forward To Ten Friends)", "Express Mail", "Plate Of The Day"] },
  robe: { slot: "body", def: 0.65, mp: 1.2, legends: ["Wardrobe Malfunction", "Robe Warrior", "Dressing Gown Of Doom"] },
  shield: { slot: "off", def: 0.6, legends: ["Buckler Up", "Shield Be Right", "Lid Of Destiny"] },
  hat: { slot: "head", def: 0.4, legends: ["Hat Trick", "Helm's Cheap", "Cap Of Good Hope"] },
  charm: { slot: "charm", hp: 0.8, legends: ["Charm Offensive", "Ring Tone", "Third Time's The"] }
};

// ---------- magic ----------

export const SPELLS = {
  mend: { name: "Mend", mp: 3, says: "Heals a friend", kind: "heal", power: 1 },
  singe: { name: "Singe", mp: 3, says: "Fire, one foe", kind: "hit", element: "fir", power: 1.25 },
  chill: { name: "Chill Out", mp: 4, says: "Ice, one foe, slows", kind: "hit", element: "ice", power: 1.15 },
  snooze: { name: "Snooze", mp: 4, says: "Sends a foe to sleep", kind: "sleep" },
  leave: { name: "Exit Stage", mp: 6, says: "Out of the dungeon", kind: "leave", field: true },
  zapp: { name: "Zap", mp: 6, says: "Lightning, all foes", kind: "hit", element: "zap", power: 0.95, all: true },
  mendall: { name: "Group Hug", mp: 9, says: "Heals everyone", kind: "heal", power: 0.8, all: true },
  roast: { name: "Sunday Roast", mp: 12, says: "Big fire, all foes", kind: "hit", element: "fir", power: 1.5, all: true }
};

// What people are when they come adventuring, and what they pick up on the way
export const CALLINGS = {
  hero: { name: "Hero", hp: 1, mp: 0.7, atk: 1, def: 1, spd: 1, likes: ["sword", "mail"], learns: { 2: "mend", 4: "singe", 6: "leave", 9: "snooze", 12: "zapp", 18: "mendall", 24: "roast" } },
  bruiser: { name: "Bruiser", hp: 1.25, mp: 0.1, atk: 1.2, def: 1.1, spd: 0.8, likes: ["axe", "mace", "mail"], learns: {} },
  medic: { name: "Medic", hp: 0.9, mp: 1.3, atk: 0.75, def: 0.9, spd: 0.9, likes: ["staff", "robe"], learns: { 1: "mend", 8: "snooze", 13: "mendall" } },
  hexer: { name: "Hexer", hp: 0.75, mp: 1.6, atk: 0.6, def: 0.75, spd: 1.1, likes: ["staff", "robe"], learns: { 1: "singe", 5: "chill", 10: "zapp", 17: "roast" } },
  sneak: { name: "Sneak", hp: 0.85, mp: 0.4, atk: 0.95, def: 0.8, spd: 1.6, likes: ["dagger", "robe"], learns: { 7: "snooze" } }
};

// ---------- the village ----------

// cost is for level 1; each upgrade costs that again times the level.
// job: the work it offers. Buildings are two squares each way unless `small`.
export const BUILDINGS = {
  camp: { name: "Campfire", small: true, fixed: true, says: "Somewhere to rest, and to boil things." },
  hut: { name: "Hut", wood: 10, stone: 0, says: "Beds for two.", beds: 2, roof: "orange" },
  patch: { name: "Veg Patch", wood: 6, stone: 0, says: "Grows dinner.", job: "farmer" },
  yard: { name: "Lumber Yard", wood: 8, stone: 2, says: "Wood, from the woods.", job: "lumberer", roof: "green" },
  quarry: { name: "Quarry", wood: 10, stone: 2, says: "Stone, and a bit of ore.", job: "digger", roof: "grey" },
  smithy: { name: "Smithy", wood: 14, stone: 12, says: "Forge gear from ore and monster bits.", job: "smith", roof: "red" },
  shop: { name: "Shop", wood: 14, stone: 6, says: "Buy and sell.", job: "trader", roof: "yellow" },
  pub: { name: "The Pun & Pint", wood: 16, stone: 8, says: "Fun, food and new faces.", job: "barkeep", roof: "violet" },
  shrine: { name: "Shrine", wood: 8, stone: 16, says: "Calms nerves. Blesses heroes.", job: "vicar", roof: "ice" },
  tower: { name: "Watchtower", wood: 12, stone: 14, says: "Keeps raiders off.", job: "guard", roof: "blue" },
  flowers: { name: "Flower Bed", wood: 2, stone: 0, small: true, says: "Does nothing. People love it." }
};

export const JOBS = {
  farmer: { name: "Farmer", verb: "weeding" },
  lumberer: { name: "Lumberer", verb: "chopping" },
  digger: { name: "Digger", verb: "digging" },
  smith: { name: "Smith", verb: "hammering" },
  trader: { name: "Trader", verb: "haggling" },
  barkeep: { name: "Barkeep", verb: "pouring" },
  vicar: { name: "Vicar", verb: "blessing" },
  guard: { name: "Guard", verb: "glaring" }
};

export const NAMES = ["Mabel", "Otto", "Crumb", "Dot", "Barnaby", "Pip", "Ursula", "Wendel", "Olive", "Gus", "Hettie", "Norbert", "Fig", "Agnes", "Clive", "Tansy", "Bruno", "Maud", "Rollo", "Ivy", "Humphrey", "Posy", "Stan", "Nettie", "Ezra", "Bea", "Cuthbert", "Lottie", "Percy", "Winnie", "Alf", "Greta", "Moss", "Edie", "Rufus", "Peg"];

// ---------- dungeons ----------

export const THEMES = {
  cellar: { wall: "putty", floor: "brown", families: ["rat", "slime", "bat", "shroom"], boss: ["Rat King Cole", "rat"], names: ["The Damp Cellar", "The Cellar Dweller Cellar", "The Best Cellar"] },
  crypt: { wall: "violet", floor: "dark", families: ["skeleton", "ghost", "bat", "slime"], boss: ["The Grim Weeper", "ghost"], names: ["The Crypt Of Grave Concern", "The Crypt Keeper's Flat", "The Tomb It May Concern"] },
  grotto: { wall: "teal", floor: "blue", families: ["crab", "snake", "slime", "eye"], boss: ["Crab Bag", "crab"], names: ["The Grotto Of Shellfish Reasons", "The Cave Of Wet Socks", "The Grotty Grotto"] },
  library: { wall: "brown", floor: "red", families: ["wizard", "eye", "mimic", "ghost"], boss: ["Hex Libris", "wizard"], names: ["The Library Of Overdue Doom", "The Quiet Please", "The Shelf Life"] },
  forge: { wall: "red", floor: "dark", families: ["golem", "knight", "skeleton", "snake"], boss: ["Rock Bottom", "golem"], names: ["The Forge Of Ironic Fate", "The Slag Heap", "The Hot Mess"] },
  lair: { wall: "dark", floor: "violet", families: ["dragon", "knight", "wizard", "golem"], boss: ["The Drag-On", "dragon"], names: ["The Lair Of The Drag-On"] }
};

// Which theme, how far out, what level, how deep
export const SITES = [
  { theme: "cellar", far: 9, level: 1, floors: 3 },
  { theme: "crypt", far: 15, level: 5, floors: 3 },
  { theme: "grotto", far: 20, level: 9, floors: 4 },
  { theme: "library", far: 25, level: 14, floors: 4 },
  { theme: "forge", far: 30, level: 19, floors: 5 },
  { theme: "lair", far: 38, level: 25, floors: 5 }
];

// Who you meet outdoors
export const WILDS = {
  grass: ["slime", "rat", "snake"],
  forest: ["shroom", "bat", "snake", "slime"],
  hills: ["golem", "bat", "eye", "rat"],
  sand: ["crab", "snake", "crab"],
  swamp: ["slime", "ghost", "shroom"],
  night: ["ghost", "skeleton", "bat"]
};
