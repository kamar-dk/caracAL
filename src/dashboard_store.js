const fs = require("node:fs");
const path = require("node:path");

const DATA_DIR = path.join(__dirname, "..", "data");
const FLUSH_MS = 30 * 1000;
const MAX_RETRY_MS = 5 * 60 * 1000;

let pg = null;
try {
  pg = require("pg");
} catch (_) { }

function databaseUrl() {
  try {
    const config = require("../config.js");
    if (config.database && config.database.url) return config.database.url;
  } catch (_) { }
  return process.env.SUPABASE_DB_URL;
}

/** A connection pool, or null when there is no database url (or the pg package is missing). */
function createPool() {
  const url = databaseUrl();
  if (!url || !pg) return null;
  const pool = new pg.Pool({
    connectionString: url,
    max: 2,
    // Supabase's certificate is not in Node's trust store. Point SUPABASE_CA at the CA file
    // from the project's database settings to verify it; without it the connection is
    // encrypted but the server is not verified.
    ssl: process.env.SUPABASE_CA
      ? { ca: fs.readFileSync(process.env.SUPABASE_CA) }
      : { rejectUnauthorized: false },
  });
  pool.on("error", (e) => console.log("dashboard store: database connection error:", e.message));
  return pool;
}

let pool = null;

// Deltas, one entry per day + monster + luck (+ item):
//   { kind: "kill", day, monster, luck, kills }
//   { kind: "item", day, monster, luck, item, p, count, qty }
const pending = new Map(); // not written to disk yet
const unsent = new Map(); // on disk, not in the database yet

let flushing = false;
let failures = 0;
let retryAt = 0;

const today = () => new Date().toISOString().slice(0, 10); // UTC, the same on every machine

function add(map, key, delta) {
  const existing = map.get(key);
  if (!existing) return map.set(key, { ...delta });
  if (delta.kind === "kill") {
    existing.kills += delta.kills;
  } else {
    existing.count += delta.count;
    existing.qty += delta.qty;
  }
}

function recordKill(monster, luck) {
  const day = today();
  add(pending, `kill|${day}|${monster}|${luck}`, { kind: "kill", day, monster, luck, kills: 1 });
}

function recordItem(monster, luck, item, p, qty) {
  const day = today();
  add(pending, `item|${day}|${monster}|${luck}|${item}|${p}`, {
    kind: "item", day, monster, luck, item, p, count: 1, qty,
  });
}

/** Moves pending deltas to the JSONL file and to the upload queue. */
function writePendingToDisk() {
  if (pending.size === 0) return;
  const now = new Date().toISOString();
  const lines = [];
  for (const [key, delta] of pending) {
    lines.push(JSON.stringify({ t: now, ...delta }));
    add(unsent, key, delta);
  }
  pending.clear();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(path.join(DATA_DIR, `drops-${today()}.jsonl`), lines.join("\n") + "\n");
  } catch (e) {
    console.log("dashboard store: could not write the local file:", e.message);
  }
}

async function upload() {
  if (!pool) return unsent.clear(); // no database: the local file is all there is
  if (unsent.size === 0 || Date.now() < retryAt) return;

  const batch = [...unsent.entries()];
  const client = await pool.connect();
  try {
    await client.query("begin");
    for (const [, d] of batch) {
      if (d.kind === "kill") {
        await client.query(
          `insert into drop_kills (day, monster, luck, kills) values ($1, $2, $3::numeric, $4)
           on conflict (day, monster, luck) do update set kills = drop_kills.kills + excluded.kills`,
          [d.day, d.monster, d.luck, d.kills],
        );
      } else {
        await client.query(
          `insert into drop_items (day, monster, luck, item, p, count, qty) values ($1, $2, $3::numeric, $4, $5, $6, $7)
           on conflict (day, monster, luck, item, p) do update
           set count = drop_items.count + excluded.count, qty = drop_items.qty + excluded.qty`,
          [d.day, d.monster, d.luck, d.item, d.p, d.count, d.qty],
        );
      }
    }
    await client.query("commit");
    for (const [key] of batch) unsent.delete(key);
    if (failures > 0) console.log("dashboard store: database upload works again");
    failures = 0;
  } catch (e) {
    await client.query("rollback").catch(() => { });
    failures++;
    retryAt = Date.now() + Math.min(MAX_RETRY_MS, FLUSH_MS * 2 ** (failures - 1));
    if (failures === 1 || failures % 10 === 0) {
      console.log(`dashboard store: upload failed (${failures}x), keeping ${unsent.size} entries and retrying:`, e.message);
    }
  } finally {
    client.release();
  }
}

async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    writePendingToDisk();
    await upload();
  } finally {
    flushing = false;
  }
}

/** Totals from the database in the shape of dashboard-drops.json, or null when there are none. */
async function loadTotals() {
  if (!pool) return null;
  try {
    const kills = await pool.query(
      "select monster, luck::text as luck, sum(kills)::int as kills, min(day)::text as since from drop_kills group by monster, luck",
    );
    if (kills.rows.length === 0) return null;
    const items = await pool.query(
      `select monster, luck::text as luck, item, p, sum(count)::int as count, sum(qty)::float8 as qty
       from drop_items group by monster, luck, item, p`,
    );

    const monsters = {};
    let since = null;
    const bucket = (monster, luck) => {
      const m = (monsters[monster] ??= { luck: {} });
      return (m.luck[luck] ??= { kills: 0, items: {} });
    };
    for (const r of kills.rows) {
      bucket(r.monster, r.luck).kills = r.kills;
      if (!since || r.since < since) since = r.since;
    }
    for (const r of items.rows) {
      const key = r.p ? `${r.item}:${r.p}` : r.item;
      bucket(r.monster, r.luck).items[key] = { count: r.count, qty: r.qty };
    }
    return { version: 1, since: `${since}T00:00:00.000Z`, monsters };
  } catch (e) {
    console.log("dashboard store: could not read the totals:", e.message);
    return null;
  }
}

function init() {
  pool = createPool();
  console.log(
    pool
      ? "dashboard store: uploading drop stats to the database"
      : "dashboard store: no database (set database.url in config.js), writing local files only",
  );
  setInterval(flush, FLUSH_MS).unref();
  process.on("exit", writePendingToDisk);
}

module.exports = { init, createPool, recordKill, recordItem, loadTotals };