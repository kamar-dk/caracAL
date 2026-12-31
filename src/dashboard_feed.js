const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Server } = require("socket.io");
const settingsStore = require("./dashboard_settings.js");
const store = require("./dashboard_store.js");

let io = null; // created in start(), only when the dashboard is enabled
const latest = new Map();
const achievements = { defs: null, characters: {} };
const minimaps = new Map();
let monsterData = null;
let itemData = null; // item definitions + titles, sent by the first character that logs in
let conditionData = null;

// Commands from the dashboard are only accepted when this environment variable is set.
// Start caracAL like:  $env:DASHBOARD_TOKEN = "a-long-random-string"; node main.js
const COMMAND_TOKEN = process.env.DASHBOARD_TOKEN || "";
const COMMANDS_PER_MINUTE = 30;

function tokenMatches(given) {
    if (!COMMAND_TOKEN || typeof given !== "string") return false;
    const a = crypto.createHash("sha256").update(given).digest();
    const b = crypto.createHash("sha256").update(COMMAND_TOKEN).digest();
    return crypto.timingSafeEqual(a, b);
}

const BANK_FILE = path.join(__dirname, "..", "dashboard-bank.json");
let bank = null;
try {
    bank = JSON.parse(fs.readFileSync(BANK_FILE, "utf8"));
} catch (_) { }

const ATLAS_FILE = path.join(__dirname, "..", "dashboard-atlas.json");
let atlas = null;
try {
    atlas = JSON.parse(fs.readFileSync(ATLAS_FILE, "utf8"));
} catch (_) { }

// Drop statistics. Shape:
// { version, since, monsters: { mtype: { luck: { "1.00": { kills, items: { name: { count, qty } } } } } } }
// Drop chance of an item = count / kills, within one luck bucket.
const DROPS_FILE = path.join(__dirname, "..", "dashboard-drops.json");
let drops = { version: 1, since: new Date().toISOString(), monsters: {} };
try {
    const loaded = JSON.parse(fs.readFileSync(DROPS_FILE, "utf8"));
    if (loaded && loaded.monsters) drops = loaded;
} catch (_) { }

let dropsDirty = false;
let dropsEmitTimer = null;

// Several characters can see the same kill or chest, so remember what is already counted
const seenKills = new Map();
const countedChests = new Map();
const chestOrigin = new Map(); // chest id -> { mtype, luck }
const pendingLoot = new Map(); // chest id -> items, waiting for the chest to be linked to a monster

/** true the first time a key is seen; the oldest keys are forgotten after a while */
function firstTime(seen, key, limit = 5000) {
    if (seen.has(key)) return false;
    seen.set(key, Date.now());
    if (seen.size > limit) seen.delete(seen.keys().next().value);
    return true;
}

function dropBucket(mtype, luck) {
    const monster = (drops.monsters[mtype] ??= { luck: {} });
    return (monster.luck[luck] ??= { kills: 0, items: {} });
}

function touchDrops() {
    dropsDirty = true;
    if (io && !dropsEmitTimer) {
        dropsEmitTimer = setTimeout(() => {
            dropsEmitTimer = null;
            io.emit("drops", drops);
        }, 5000);
    }
}

function saveDrops() {
    if (!dropsDirty) return;
    dropsDirty = false;
    // write to a temp file first, so a crash mid-write can't leave a broken file
    const tmp = DROPS_FILE + ".tmp";
    fs.writeFile(tmp, JSON.stringify(drops), (err) => {
        if (!err) fs.rename(tmp, DROPS_FILE, () => { });
    });
}

process.on("exit", () => {
    if (!dropsDirty) return;
    try {
        fs.writeFileSync(DROPS_FILE, JSON.stringify(drops));
    } catch (_) { }
});

function applyLoot(chestId, origin, items) {
    if (!firstTime(countedChests, chestId)) return;
    const bucket = dropBucket(origin.mtype, origin.luck);
    for (const item of items) {
        const key = item.p ? `${item.name}:${item.p}` : item.name; // shiny/glitched etc. counted separately
        const entry = (bucket.items[key] ??= { count: 0, qty: 0 });
        entry.count += 1;
        entry.qty += item.q || 1;
        store.recordItem(origin.mtype, origin.luck, item.name, item.p || "", item.q || 1);
    }
    touchDrops();
}

function handleDropMessage(m) {
    if (m.type === "drop_kill") {
        if (!firstTime(seenKills, m.kid)) return;
        dropBucket(m.mtype, m.luck).kills += 1;
        store.recordKill(m.mtype, m.luck);
        touchDrops();
    } else if (m.type === "drop_chest") {
        if (chestOrigin.has(m.chest)) return;
        const origin = { mtype: m.mtype, luck: m.luck };
        firstTime(chestOrigin, m.chest); // keeps the map size bounded
        chestOrigin.set(m.chest, origin);
        const waiting = pendingLoot.get(m.chest);
        if (waiting) {
            pendingLoot.delete(m.chest);
            applyLoot(m.chest, origin, waiting);
        }
    } else if (m.type === "drop_loot") {
        if (countedChests.has(m.chest)) return;
        const origin = chestOrigin.get(m.chest);
        if (origin && origin.mtype) {
            applyLoot(m.chest, origin, m.items);
        } else {
            // opened before we knew which monster it came from; wait for the link
            pendingLoot.set(m.chest, m.items);
            if (pendingLoot.size > 200) pendingLoot.delete(pendingLoot.keys().next().value);
        }
    }
}

const RATE_WINDOW_MS = 10 * 60 * 1000; // how far back the averages look
const MIN_SPAN_MS = 30 * 1000;         // show nothing until we have this much history

/** Rolling XP/h, gold/h and time to level for one character. */
function createRateTracker() {
    let samples = [];

    return function update(m, now) {
        if (typeof m.xp !== "number" || typeof m.gold !== "number") return null;

        samples.push({ t: now, xp: m.xp, level: m.level, gold: m.gold });
        samples = samples.filter((s) => now - s.t <= RATE_WINDOW_MS);

        // XP: only use samples from the current level, because xp starts over on a level up
        const sameLevel = samples.filter((s) => s.level === m.level);
        const xpSpan = now - sameLevel[0].t;
        let xpPerHour = null;
        let ttlu = null; // ms until the next level
        if (xpSpan >= MIN_SPAN_MS) {
            xpPerHour = ((m.xp - sameLevel[0].xp) / xpSpan) * 3600000;
            if (xpPerHour > 0) ttlu = ((m.max_xp - m.xp) / xpPerHour) * 3600000;
        }

        // Gold: only count increases, so buying potions or upgrades doesn't pull the rate down
        const goldSpan = now - samples[0].t;
        let goldPerHour = null;
        if (goldSpan >= MIN_SPAN_MS) {
            let earned = 0;
            for (let i = 1; i < samples.length; i++) {
                const d = samples[i].gold - samples[i - 1].gold;
                if (d > 0) earned += d;
            }
            goldPerHour = (earned / goldSpan) * 3600000;
        }

        return { xpPerHour, goldPerHour, ttlu };
    };
}

const SAMPLE_MS = 5 * 60 * 1000;

// Every few minutes: write down each connected character's gold, level and xp
function startSampling() {
    const sample = () => {
        for (const [name, beat] of latest) {
            if (typeof beat.gold === "number") store.recordSample(name, beat.gold, beat.level, beat.xp);
        }
    };
    setTimeout(sample, 30 * 1000).unref(); // the first one soon after the characters are up
    setInterval(sample, SAMPLE_MS).unref();
}

function start(port = 1925, origin = "http://localhost:4200") {
    io = new Server({ cors: { origin } }); // origin can also be an array of allowed origins
    io.on("connection", (socket) => {
        for (const [name, beat] of latest) socket.emit("beat", { name, ...beat });
        for (const [name, mmap] of minimaps) socket.emit("minimap", { name, ...mmap });
        if (bank) socket.emit("bank", bank);
        if (atlas) socket.emit("atlas", atlas);
        if (achievements.defs) socket.emit("achievements", achievements);
        if (monsterData) socket.emit("monster_data", monsterData);
        if (itemData) socket.emit("item_data", itemData);
        if (conditionData) socket.emit("condition_data", conditionData);
        socket.emit("drops", drops);
        socket.emit("capabilities", { commands: !!COMMAND_TOKEN });
        socket.emit("settings", settingsStore.load());

        const sent = []; // timestamps of this connection's recent commands
        socket.on("command", (cmd, reply) => {
            const answer = typeof reply === "function" ? reply : () => { };

            const now = Date.now();
            while (sent.length && now - sent[0] > 60000) sent.shift();
            if (sent.length >= COMMANDS_PER_MINUTE) return answer({ ok: false, error: "too many commands" });
            sent.push(now);

            if (!COMMAND_TOKEN) return answer({ ok: false, error: "commands are disabled (DASHBOARD_TOKEN is not set)" });
            if (!cmd || !tokenMatches(cmd.token)) return answer({ ok: false, error: "wrong token" });
            if (cmd.type !== "set" && cmd.type !== "unset") return answer({ ok: false, error: "unknown command" });

            const result = settingsStore.applyChange(
                { character: cmd.character, path: cmd.path, value: cmd.value, unset: cmd.type === "unset" },
                {
                    monsters: monsterData && monsterData.monsters,
                    items: itemData && itemData.items,
                    characters: [...latest.keys()],
                },
            );
            if (!result.ok) return answer(result);

            console.log(`dashboard command: ${cmd.type} ${cmd.path} for ${cmd.character}`);
            io.emit("settings", result.settings);
            answer({ ok: true });
        });
        const asked = []; // timestamps of this connection's recent history requests
        socket.on("history", async (req, reply) => {
            const answer = typeof reply === "function" ? reply : () => { };

            const now = Date.now();
            while (asked.length && now - asked[0] > 60000) asked.shift();
            if (asked.length >= 20) return answer({ ok: false, error: "too many requests" });
            asked.push(now);

            const days = Math.min(90, Math.max(1, Math.floor(Number(req && req.days)) || 1));
            const bucketSeconds = days <= 1 ? 300 : days <= 7 ? 1800 : 7200;
            try {
                const rows = await store.loadSamples(now - days * 86400000, bucketSeconds);
                if (!rows) return answer({ ok: false, error: "no database configured" });
                answer({ ok: true, days, bucketSeconds, rows });
            } catch (e) {
                console.log("dashboard history: could not read the samples:", e.message);
                answer({ ok: false, error: "could not read the history" });
            }
        });
    });
    io.listen(port);
    setInterval(saveDrops, 10 * 1000).unref(); // unref: the timer alone won't keep the process alive

    // Also catches changes made from the terminal command or by hand
    fs.watchFile(settingsStore.FILE, { interval: 2000 }, () => io.emit("settings", settingsStore.load()));

    // Drop stats: collect into local files and the database, and start from the database's totals
    store.init();
    store.loadTotals().then((totals) => {
        if (!totals) return;
        drops = totals;
        console.log("dashboard drops: loaded the totals from the database");
        touchDrops();
    });
    startSampling();
}

function attach(char_name, char_block) {
    if (!io) return;
    const proc = char_block.instance;
    let lastSent = 0;
    const trackRates = createRateTracker();

    proc.on("message", (m) => {
        if (m.type === "bank_snapshot") {
            // merge, so visiting another bank map doesn't drop the packs we already know
            bank = {
                gold: m.gold,
                packs: { ...(bank?.packs ?? {}), ...m.packs },
                at: Date.now(),
                by: char_name,
            };
            io.emit("bank", bank);
            fs.writeFile(BANK_FILE, JSON.stringify(bank), () => { });
            return;
        }
        if (m.type === "achievements") {
            if (m.defs) achievements.defs = m.defs;
            achievements.characters[char_name] = { monsters: m.monsters, max: m.max, at: Date.now() };
            io.emit("achievements", achievements);
            return;
        }
        if (m.type === "monster_data") {
            monsterData = { monsters: m.monsters, spawns: m.spawns };
            io.emit("monster_data", monsterData);
            return;
        }
        // every character sends this, but the data is the same, so keep the first one only
        if (m.type === "item_data") {
            if (!itemData) {
                itemData = { items: m.items, titles: m.titles, doublehand: m.doublehand };
                io.emit("item_data", itemData);
            }
            return;
        }
        if (m.type === "condition_data") {
            if (!conditionData) {
                conditionData = m.conditions;
                io.emit("condition_data", conditionData);
            }
            return;
        }
        if (m.type === "drop_kill" || m.type === "drop_chest" || m.type === "drop_loot") {
            handleDropMessage(m);
            return;
        }

        if (m.type !== "stat_beat" || m.keepalive) return;

        // The atlas arrives on one beat only, so catch it before the throttle can drop it.
        if (m.atlas) {
            atlas = m.atlas;
            io.emit("atlas", atlas);
            fs.writeFile(ATLAS_FILE, JSON.stringify(atlas), () => { });
        }

        // The minimap goes out on every beat (500 ms), before the throttle, so it moves smoothly
        if (m.mmap) {
            minimaps.set(char_name, m.mmap);
            io.emit("minimap", { name: char_name, ...m.mmap });
        }

        const now = Date.now();
        if (now - lastSent < 1000) return; // the rest of the beat only needs once a second
        lastSent = now;

        const { atlas: _atlas, mmap: _mmap, ...slim } = m; // the minimap is its own event
        slim.rates = trackRates(m, now);
        latest.set(char_name, slim);
        io.emit("beat", { name: char_name, ...slim });
    });

    proc.on("exit", () => {
        if (char_block.instance === proc || !char_block.instance) {
            latest.delete(char_name);
            minimaps.delete(char_name);
            io.emit("gone", char_name);
        }
    });
}

module.exports = { start, attach };