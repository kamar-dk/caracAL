// One-off: loads dashboard-drops.json into the database.
// Run from the caracAL folder, with caracAL stopped: node src/import-drops.js
const fs = require("node:fs");
const path = require("node:path");
const store = require("./dashboard_store.js");

const FILE = path.join(__dirname, "..", "dashboard-drops.json");

(async () => {
  const pool = store.createPool();
  if (!pool) {
    console.log("No database: set database.url in config.js (and run npm install pg)");
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const day = String(data.since || new Date().toISOString()).slice(0, 10);

  const existing = await pool.query("select count(*)::int as n from drop_kills where day = $1", [day]);
  if (existing.rows[0].n > 0) {
    console.log(`There are already rows for ${day}, so the import was probably done. Nothing changed.`);
    await pool.end();
    return;
  }

  const client = await pool.connect();
  let kills = 0;
  let itemRows = 0;
  try {
    await client.query("begin");
    for (const [monster, m] of Object.entries(data.monsters || {})) {
      for (const [luck, bucket] of Object.entries(m.luck || {})) {
        await client.query(
          "insert into drop_kills (day, monster, luck, kills) values ($1, $2, $3::numeric, $4)",
          [day, monster, luck, bucket.kills || 0],
        );
        kills += bucket.kills || 0;

        for (const [key, entry] of Object.entries(bucket.items || {})) {
          const i = key.indexOf(":");
          const item = i === -1 ? key : key.slice(0, i);
          const p = i === -1 ? "" : key.slice(i + 1);
          await client.query(
            "insert into drop_items (day, monster, luck, item, p, count, qty) values ($1, $2, $3::numeric, $4, $5, $6, $7)",
            [day, monster, luck, item, p, entry.count || 0, entry.qty || 0],
          );
          itemRows++;
        }
      }
    }
    await client.query("commit");
    console.log(`Imported ${kills} kills and ${itemRows} item rows on ${day}.`);
  } catch (e) {
    await client.query("rollback").catch(() => { });
    console.log("Import failed, nothing was saved:", e.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();