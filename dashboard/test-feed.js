const { io } = require("socket.io-client");

const socket = io("http://localhost:1925");

socket.on("connect", () => console.log("connected to the feed"));
socket.on("connect_error", (e) => console.log("can't connect:", e.message));

socket.on("achievements", (a) => {
  console.log("achievement defs:", Object.keys(a.defs).length, "monsters with achievements");
  for (const [name, c] of Object.entries(a.characters)) {
    console.log(" ", name, "- goo:", c.monsters.goo, "- monster types:", Object.keys(c.monsters).length);
  }
});
