const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs").promises;
const os = require("os");
const path = require("path");
const {
  follows_latest_client,
  get_game_files,
  get_runner_files,
  get_game_files_fallback,
  get_runner_files_fallback,
  writeFileAtomic,
} = require("./game_files");

describe("follows_latest_client", () => {
  it("treats missing and 0 as live latest", () => {
    assert.equal(follows_latest_client(undefined), true);
    assert.equal(follows_latest_client(null), true);
    assert.equal(follows_latest_client(0), true);
    assert.equal(follows_latest_client("0"), true);
    assert.equal(follows_latest_client(""), true);
  });

  it("treats numeric and named folders as pinned", () => {
    assert.equal(follows_latest_client(5158), false);
    assert.equal(follows_latest_client("5158"), false);
    assert.equal(follows_latest_client("halflife3"), false);
  });
});

describe("official client script lists", () => {
  it("fallback loads phrases.js before game.js", () => {
    const files = get_game_files_fallback();
    const phrases = files.indexOf("/js/phrases.js");
    const game = files.indexOf("/js/game.js");
    assert.ok(phrases >= 0, "phrases.js required");
    assert.ok(game >= 0, "game.js required");
    assert.ok(phrases < game, "phrases.js must load before game.js");
  });

  it("fallback loads merrit_stand_notice after html.js", () => {
    const files = get_game_files_fallback();
    const html = files.indexOf("/js/html.js");
    const merrit = files.indexOf("/js/merrit_stand_notice.js");
    assert.ok(html >= 0, "html.js required");
    assert.ok(merrit >= 0, "merrit_stand_notice.js required");
    assert.ok(merrit > html, "merrit_stand_notice.js must load after html.js");
  });

  it("fallback runner scripts match /runner", () => {
    assert.deepEqual(get_runner_files_fallback(), [
      "/js/old_common_functions.js",
      "/js/common_functions.js",
      "/js/runner_functions.js",
      "/js/runner_compat.js",
    ]);
  });

  it("get_game_files without version uses fallback", () => {
    assert.deepEqual(get_game_files(), get_game_files_fallback());
    assert.deepEqual(get_runner_files(), get_runner_files_fallback());
  });
});

describe("writeFileAtomic", () => {
  it("leaves a complete file readable after write", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "caracal-atomic-"));
    const target = path.join(dir, "client_scripts.json");
    const payload = JSON.stringify({ game: ["/js/phrases.js"], runner: ["/js/runner_functions.js"] }, null, 2);
    await writeFileAtomic(target, payload + "\n");
    const raw = await fs.readFile(target, "utf8");
    assert.deepEqual(JSON.parse(raw).game, ["/js/phrases.js"]);
    await fs.rm(dir, { recursive: true, force: true });
  });
});
