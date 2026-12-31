const fs = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "dashboard-settings.json");

// ---- What can be changed, and what a valid value looks like -------------------
// Anything not listed in SCHEMA is rejected, so the dashboard can never write arbitrary data.
// A check returns an error text, or null when the value is fine.

const MAP_NAME = /^[A-Za-z0-9_]{1,32}$/;

const MONSTER = (v, ctx) => {
  if (typeof v !== "string" || !/^[A-Za-z0-9_]{1,40}$/.test(v)) return "must be a monster type";
  if (ctx.monsters && !ctx.monsters[v]) return `unknown monster "${v}"`;
  return null;
};

const PLACE = (v) => {
  if (typeof v === "string") return MAP_NAME.test(v) ? null : "bad map name";
  const ok =
    v && typeof v === "object" && MAP_NAME.test(v.map ?? "") &&
    Number.isFinite(v.x) && Number.isFinite(v.y) &&
    Math.abs(v.x) <= 20000 && Math.abs(v.y) <= 20000;
  return ok ? null : "must be a map name or { map, x, y }";
};

const ITEM = (v, ctx) => {
  if (typeof v !== "string" || !/^[A-Za-z0-9_]{1,40}$/.test(v)) return "must be an item id";
  if (ctx.items && !ctx.items[v]) return `unknown item "${v}"`;
  return null;
};

const NUMBER = (min, max) => (v) =>
  Number.isFinite(v) && v >= min && v <= max ? null : `must be a number from ${min} to ${max}`;

const ENUM = (...allowed) => (v) =>
  allowed.includes(v) ? null : `must be one of: ${allowed.join(", ")}`;

const LIST = (item, min, max) => {
  const check = (v, ctx) => {
    if (!Array.isArray(v) || v.length < min || v.length > max) return `needs ${min}-${max} entries`;
    for (const x of v) {
      const err = item(x, ctx);
      if (err) return err;
    }
    return null;
  };
  check.list = true;
  return check;
};

const SCHEMA = {
  // what the character does: monster hunts, or farming with autoCombat
  "mode": ENUM("hunt", "combat"),
  // priest: heal below this share of max HP (0 = never)
  "heal.selfBelow": NUMBER(0, 1),
  "heal.partyBelow": NUMBER(0, 1),
  // join fights on monsters a party member is already fighting (on), or only take free ones (off)
  "party.joinFights": ENUM("on", "off"),
  // the only items this character sells (everything else is kept)
  "sell.items": LIST(ITEM, 0, 200),
  "sell.merchantItems": LIST(ITEM, 0, 200),
  // characters that farm with autoCombat directly
  "combat.monsters": LIST(MONSTER, 1, 5), // priority order, the last one is the farm spot
  "combat.places": LIST(PLACE, 0, 10), // positions to rotate between, none = nearest spawn
  "combat.switchMinutes": NUMBER(1, 240),
  "combat.minXp": NUMBER(0, 1e9),
  // characters that run huntLoop
  "hunt.maxMonsterAttack": NUMBER(0, 100000),
  "hunt.skipMonsters": LIST(MONSTER, 0, 20),
  "hunt.fallbackMonsters": LIST(MONSTER, 1, 5),
  "hunt.fallbackPlaces": LIST(PLACE, 0, 10), // none = nearest spawn
  "hunt.switchMinutes": NUMBER(1, 240),
  "hunt.minXp": NUMBER(0, 1e9),

};
// ---- File access --------------------------------------------------------------

function load() {
  try {
    const v = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (v && typeof v === "object") return v;
  } catch (_) { }
  return { version: 1, global: {}, characters: {} };
}

function save(settings) {
  const tmp = FILE + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
    fs.renameSync(tmp, FILE);
  } catch (_) {
    // a bot may have the file open for a moment (Windows); write straight into it instead
    fs.writeFileSync(FILE, JSON.stringify(settings, null, 2));
  }
}

function setIn(obj, dotted, value) {
  const keys = dotted.split(".");
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys[keys.length - 1]] = value;
}

function unsetIn(obj, dotted) {
  const keys = dotted.split(".");
  const chain = [obj];
  for (const k of keys.slice(0, -1)) {
    if (!chain[chain.length - 1][k]) return;
    chain.push(chain[chain.length - 1][k]);
  }
  delete chain[chain.length - 1][keys[keys.length - 1]];
  // tidy up sections that became empty
  for (let i = chain.length - 1; i > 0; i--) {
    if (Object.keys(chain[i]).length === 0) delete chain[i - 1][keys[i - 1]];
  }
}

const FORBIDDEN_NAMES = new Set(["__proto__", "constructor", "prototype"]);

/**
 * change = { character: "Name" | "*", path: "combat.monsters", value } or { ..., unset: true }
 * ctx    = { monsters?: G monsters (to check types), characters?: known character names }
 * Returns { ok: true, settings } or { ok: false, error }.
 */
function applyChange(change, ctx = {}) {
  const { character, path: dotted } = change || {};
  if (character !== "*" && (typeof character !== "string" || !MAP_NAME.test(character) || FORBIDDEN_NAMES.has(character))) {
    return { ok: false, error: "bad character name" };
  }
  if (character !== "*" && ctx.characters && !ctx.characters.includes(character)) {
    return { ok: false, error: `unknown character "${character}"` };
  }
  const check = Object.hasOwn(SCHEMA, dotted) ? SCHEMA[dotted] : null;
  if (!check) return { ok: false, error: `unknown setting "${dotted}"` };

  if (!change.unset) {
    const err = check(change.value, ctx);
    if (err) return { ok: false, error: `${dotted}: ${err}` };
  }

  const settings = load();
  settings.version = 1;
  settings.global ??= {};
  settings.characters ??= {};
  const target = character === "*" ? settings.global : (settings.characters[character] ??= {});
  if (change.unset) unsetIn(target, dotted);
  else setIn(target, dotted, change.value);
  save(settings);
  return { ok: true, settings };
}

// ---- Inside each bot process ----------------------------------------------------

function deepMerge(base, over) {
  const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
  if (!isObj(base) || !isObj(over)) return over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = k in base ? deepMerge(base[k], v) : v;
  return out;
}

/** Keeps game_context.caracAL.settings up to date; the scripts read it with setting() */
function register(game_context) {
  let lastMtime = -1;
  let lastName = null;

  const tick = () => {
    const name = game_context.character && game_context.character.name;
    if (!name) return;

    let mtime = 0;
    try {
      mtime = fs.statSync(FILE).mtimeMs;
    } catch (_) { }
    if (mtime === lastMtime && name === lastName) return;
    lastMtime = mtime;
    lastName = name;

    const all = load();
    const values = deepMerge(all.global || {}, (all.characters || {})[name] || {});
    game_context.caracAL.settings = { version: mtime, values };
  };

  tick();
  setInterval(tick, 2000).unref();
}

module.exports = { FILE, SCHEMA, load, applyChange, register };