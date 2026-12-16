const fs = require("node:fs");
const path = require("node:path");
const { Server } = require("socket.io");

const io = new Server({ cors: { origin: "http://localhost:4200" } }); // the Angular dev server
const latest = new Map();
const achievements = { defs: null, characters: {} };
const minimaps = new Map();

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

function start(port = 1925) {
    io.on("connection", (socket) => {
        for (const [name, beat] of latest) socket.emit("beat", { name, ...beat });
        for (const [name, mmap] of minimaps) socket.emit("minimap", { name, ...mmap });
        if (bank) socket.emit("bank", bank);
        if (atlas) socket.emit("atlas", atlas);
        if (achievements.defs) socket.emit("achievements", achievements);
    });
    io.listen(port);
}

function attach(char_name, char_block) {
    const proc = char_block.instance;
    let lastSent = 0;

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

        if (m.type !== "stat_beat" || m.keepalive) return;

        // The atlas arrives on one beat only, so catch it before the throttle can drop it.
        if (m.atlas) {
            atlas = m.atlas;
            io.emit("atlas", atlas);
            fs.writeFile(ATLAS_FILE, JSON.stringify(atlas), () => { });
        }

        const now = Date.now();
        if (now - lastSent < 1000) return; // 500 ms beats are more than a dashboard needs
        lastSent = now;

        const { atlas: _atlas, mmap, ...slim } = m; // the minimap goes out as its own event
        latest.set(char_name, slim);
        io.emit("beat", { name: char_name, ...slim });

        if (mmap) {
            minimaps.set(char_name, mmap);
            io.emit("minimap", { name: char_name, ...mmap });
        }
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