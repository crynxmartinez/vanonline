// No production environment, database, cookies, device profiles or test recovery codes are reused.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { createTransport } from "../server/transport";
import { handle } from "../server/store";
import { privatePolicy } from "../server/ranked";
import { isolated } from "../server/isolated";
import { duel, strike, play } from "../src/test-support/battle-scene";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_PATH ||
    process.env.USERPROFILE +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const dest = "qa-temp/nine/ranked";
await mkdir(dest, { recursive: true });
const db = await isolated();
const { server, io } = createTransport((input) =>
  handle(input, db, privatePolicy),
);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const addr = server.address();
if (!addr || typeof addr === "string") throw Error("Local host not available");
const web = await createServer({
  envFile: false,
  configFile: false,
  cacheDir: dest + "/cache",
  define: { "import.meta.env.VITE_PRIVATE_RANKED": JSON.stringify("1") },
  server: {
    host: "127.0.0.1",
    port: 5239,
    strictPort: true,
    watch: null,
    hmr: false,
    proxy: { "/api/": { target: "http://127.0.0.1:" + addr.port, ws: true } },
  },
});
let browser;
try {
  await web.listen();
  browser = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
    timeout: 35000,
  });
  const errors: string[] = [];
  const pages = await Promise.all(
    [0, 1].map(async (i) => {
      const p = await browser.newPage({
        viewport: i ? { width: 844, height: 390 } : { width: 667, height: 375 },
        hasTouch: true,
      });
      p.setDefaultTimeout(18000);
      p.on("pageerror", (e: Error) => {
        errors.push(e.message);
        console.error(e.message);
      });
      p.tapKey = (name: string, key: string) =>
        p
          .locator("[data-" + name + '="' + key + '"]:visible')
          .first()
          .tap();
      for (const name of ["ui", "command", "net", "action"])
        p[name] = (key: string) => p.tapKey(name, key);
      p.photo = (name: string) =>
        p.screenshot({ path: dest + "/" + name + "-" + i + ".png" });
      await p.goto("http://127.0.0.1:5239");
      await p.waitForSelector('[data-ui="Home"]', { timeout: 60000 });
      await p.ui("Home");
      await p.ui("Settings");
      await p
        .locator('select[data-filter="speed"]')
        .selectOption(i ? "2" : "1");
      await p.ui("Home");
      await p.ui("Fight");
      await p.ui("ranked");
      await p.waitForSelector('[data-command="create"]');
      await p.photo("onboard");
      await p.command("create");
      await p.command("register");
      await p.command("play");
      await p.waitForSelector('[data-net="find"]');
      return p;
    }),
  );
  const both = (fn: (p: any) => Promise<unknown>) => Promise.all(pages.map(fn));
  console.log("Both accounts registered");
  await pages[0].net("find");
  await pages[0].photo("queue");
  await pages[0].net("cancel");
  await both((p) => p.net("find"));
  await both((p) => p.net("accept"));
  await both((p) => p.waitForSelector(".arena"));
  const id = await pages[0].evaluate(() =>
    localStorage.getItem("vanonline.browser.match.v1"),
  );
  const t = await db.read(id);
  assert.ok(t.season);
  t.state = play(duel(), strike());
  t.revision++;
  t.at = Date.now();
  await db.replace(id, t);
  await both((p) => p.getByText("ATK 18K", { exact: true }).first().waitFor());
  const defender = (await pages[0]
    .locator('[data-action="hand:private-0"]')
    .count())
    ? pages[0]
    : pages[1];
  await defender.reload();
  await defender.ui("Home");
  await defender.ui("online");
  await defender.waitForSelector('[data-action="hand:private-0"]');
  assert.equal((await db.read(id)).at, t.at);
  await defender.action("hand:private-0");
  await defender
    .getByText(/Confirm guard/i)
    .first()
    .waitFor();
  await defender.action("advance");
  await both((p) => p.waitForSelector('[data-beat="result"]'));
  await both((p) => p.photo("block"));
  const u = await db.read(id);
  assert.equal(u.progress?.[0].blocks, 1);
  console.log("Both seats guarded, reconnect retained the clock");
  u.at = Date.now() - 999999;
  await db.replace(id, u);
  await both((p) => p.waitForSelector('[data-action="onlineHome"]'));
  await both((p) => p.photo("result"));
  await both((p) => p.action("onlineHome"));
  await both((p) => p.ui("Fight"));
  await both((p) => p.ui("ranked"));
  await both((p) => p.waitForSelector(".rankedHub .mine"));
  await both((p) => p.photo("ladder"));
  const leaders = await both((p) => p.locator(".rankedHub ol").innerText());
  assert.equal(leaders[0], leaders[1]);
  assert.match(String(leaders[0]), /1016/);
  assert.match(String(leaders[0]), /984/);
  await both((p) => p.command("back"));
  await both((p) => p.ui("Player"));
  await both((p) => p.ui("progress"));
  await both((p) =>
    p
      .locator(".onlineGoals")
      .filter({ hasText: /[25][05] XP · resets/ })
      .waitFor(),
  );
  const progress = await both((p) => p.locator(".onlineGoals").innerText());
  assert.ok(progress.some((q) => String(q).includes("50 XP")));
  assert.ok(progress.some((q) => String(q).includes("25 XP")));
  await both((p) => p.photo("progress"));
  assert.equal((await db.exec("SELECT * FROM vo_changes"))[0].rows.length, 2);
  assert.equal((await db.exec("SELECT * FROM vo_results"))[0].rows.length, 1);
  assert.equal((await db.exec("SELECT * FROM vo_grants"))[0].rows.length, 3);
  assert.deepEqual(errors, []);
  const log =
    "Isolated Opera GX • " +
    new Date().toISOString() +
    " • 667×375 1× + 844×390 2× • cancel, accept, guard reconnect, block, timeout, ladder, progress • 1 result / 2 rating changes / 3 grants";
  await writeFile(dest + "/run.txt", log + "\n");
  console.log(log);
} finally {
  await browser?.close();
  await web.close();
  await io.close();
  await db.close();
}
