const { Server } = require("socket.io");

const io = new Server({ cors: { origin: "http://localhost:4200" } }); // the Angular dev server
const latest = new Map();

function start(port = 1925) {
    io.on("connection", (socket) => {
        for (const [name, beat] of latest) socket.emit("beat", { name, ...beat });
    });
    io.listen(port);
}

function attach(char_name, char_block) {
    let lastSent = 0;
    char_block.instance.on("message", (m) => {
        if (m.type !== "stat_beat" || m.keepalive) return;
        const now = Date.now();
        if (now - lastSent < 1000) return; // 500 ms beats are more than a dashboard needs
        lastSent = now;

        const { atlas, mmap, ...slim } = m; // leave out the big payloads
        latest.set(char_name, slim);
        io.emit("beat", { name: char_name, ...slim });
    });
}

module.exports = { start, attach };