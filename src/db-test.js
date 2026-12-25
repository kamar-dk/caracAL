// Checks that the database connection works and that the tables exist.
// Run from the caracAL folder: node src/db-test.js
const fs = require("node:fs");
const { Client } = require("pg");

function databaseUrl() {
  try {
    const config = require("../config.js");
    if (config.database && config.database.url) return config.database.url;
  } catch (_) { }
  return process.env.SUPABASE_DB_URL;
}

const url = databaseUrl();
if (!url) {
  console.log("No database url: set database.url in config.js or the SUPABASE_DB_URL environment variable");
  process.exit(1);
}

const client = new Client({
  connectionString: url,
  // Supabase's certificate is not in Node's trust store. Point SUPABASE_CA at the CA file
  // from the project's database settings to verify it; without it the connection is
  // encrypted but the server is not verified.
  ssl: process.env.SUPABASE_CA
    ? { ca: fs.readFileSync(process.env.SUPABASE_CA) }
    : { rejectUnauthorized: false },
});

(async () => {
  try {
    await client.connect();
    const tables = await client.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_name in ('drop_kills', 'drop_items') order by table_name"
    );
    console.log("Connected. Tables found:", tables.rows.map((r) => r.table_name).join(", ") || "none");
    const kills = await client.query("select count(*) as n from drop_kills");
    console.log("Rows in drop_kills:", kills.rows[0].n);
  } catch (e) {
    console.log("Failed:", e.message);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => { });
  }
})();