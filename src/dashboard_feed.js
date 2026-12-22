const fs = require("node:fs");
const path = require("node:path");
const { Server } = require("socket.io");

let io = null; // created in start(), only when the dashboard is enabled
const latest = new Map();
const achievements = { defs: null, characters: {} };
const minimaps = new Map();
let monsterData = null;
let itemData = null; // item definitions + titles, sent by the first character that logs in
let conditionData = null;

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
    });
    io.listen(port);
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