// Usage (from the caracAL folder):
//   node src/set-setting.js <character|*> <setting> <value>
//   node src/set-setting.js <character|*> <setting> --unset
//   node src/set-setting.js --show
// Values: JSON, or a shorthand that survives PowerShell quoting:
//   spider              -> "spider"
//   goo,bee             -> ["goo","bee"]  (for list settings)
//   halloween:241:-1190 -> { map: "halloween", x: 241, y: -1190 }
const { applyChange, load, SCHEMA } = require("./dashboard_settings.js");

function parseItem(s) {
  const place = /^([A-Za-z0-9_]+):(-?\d+(?:\.\d+)?):(-?\d+(?:\.\d+)?)$/.exec(s);
  if (place) return { map: place[1], x: Number(place[2]), y: Number(place[3]) };
  return s;
}

function parseValue(key, raw) {
  try {
    return JSON.parse(raw);
  } catch (_) { }
  const items = raw.split(",").map((s) => parseItem(s.trim()));
  const wantsList = SCHEMA[key] && SCHEMA[key].list;
  return wantsList ? items : items[0];
}

const [character, key, raw] = process.argv.slice(2);

if (character === "--show") {
  console.log(JSON.stringify(load(), null, 2));
  process.exit(0);
}

if (!character || !key || raw === undefined) {
  console.log("Usage: node src/set-setting.js <character|*> <setting> <value | --unset>");
  console.log("Settings:", Object.keys(SCHEMA).join(", "));
  process.exit(1);
}

const change = { character, path: key };
if (raw === "--unset") change.unset = true;
else change.value = parseValue(key, raw);

const result = applyChange(change);
if (!result.ok) {
  console.log("Rejected:", result.error);
  process.exit(1);
}
console.log("Saved. The bots pick it up within a couple of seconds.");