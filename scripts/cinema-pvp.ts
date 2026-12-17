import { createTransport } from "../server/transport";
import { handle } from "../server/store";
import { isolated } from "../server/isolated";
import { ready } from "../src/game";
import { duel, strike, play } from "../src/test-support/battle-scene";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_PATH ||
    process.env.USERPROFILE +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const db = await isolated();
const { server } = createTransport((input) => handle(input, db));
await new Promise((resolve) => server.listen(5218, "127.0.0.1", resolve));
const web = await createServer({
  envFile: false,
  configFile: false,
  cacheDir: "qa-temp/cinema/vite-pvp",
  server: {
    host: "127.0.0.1",
    port: 5219,
    hmr:false, watch:null,
    strictPort: true,
    proxy: { "/api/": { target: "http://127.0.0.1:5218", ws: true } },
  },
});
await web.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
    timeout: 35000,
  });
  const errors = [];
  const pages = await Promise.all(
    [0, 1].map(async (i) => {
      const p = await browser.newPage({
        viewport: { width: 844, height: 390 },
        hasTouch: true,
      });
      p.setDefaultTimeout(25000);
      p.on("pageerror", (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      p.n = (k) =>
        p
          .locator('[data-net="' + k + '"]')
          .first()
          .tap();
      p.ui = (k) =>
        p
          .locator('[data-ui="' + k + '"]')
          .first()
          .tap();
      p.act = (k) =>
        p
          .locator('[data-action="' + k + '"]:visible')
          .first()
          .tap();
      await p.goto("http://127.0.0.1:5219");
      await p.waitForSelector('[data-ui="Home"]', { timeout: 60000 });
      await p.ui("Home");
      await p.ui("Settings");
      await p
        .locator('select[data-filter="speed"]')
        .selectOption(i ? "2" : "1");
      await p.ui("Home");
      await p.ui("Player");
      await p.ui("profile");
      await p.fill("#name", i ? "Mika" : "Oli");
      await p.ui("profileSave");
      await p.ui("Fight");
      await p.ui("online");
      return p;
    }),
  );
  const both = async (fn) => Promise.all(pages.map(fn));
  try {
    await both((p) => p.n("find"));
    await both((p) => p.n("accept"));
    await both((p) => p.waitForSelector(".arena"));
    const id = await pages[0].evaluate(() =>
      localStorage.getItem("vanonline.browser.match.v1"),
    );
    const t = await db.read(id);
    t.state = play(duel(), strike());
    t.revision++;
    t.at = Date.now();
    await db.replace(id, t);
    await both((p) =>
      p.getByText("ATK 18K", { exact: true }).first().waitFor(),
    );
    const defender = (await pages[0]
      .locator('[data-action="hand:private-0"]')
      .count())
      ? pages[0]
      : pages[1];
    await defender.reload();
    await defender.ui("Home");
    await defender.ui("online");
    await defender.waitForSelector('[data-action="hand:private-0"]');
    assert.equal(await defender.locator("[data-beat]").count(), 0);
    await both((p) =>
      p.evaluate(() => {
        window.beats = [];
        window.clock = performance.now();
        new MutationObserver(() => {
          const el = document.querySelector("[data-beat]");
          if (el && el.dataset.beat !== window.beats.at(-1)?.[0])
            window.beats.push([
              el.dataset.beat,
              el.querySelector(".middle").innerText,
              el.querySelectorAll(".guardFace").length,
              Math.round(performance.now() - window.clock),
              el
                .querySelector(".guardBarrier.formed")
                ?.checkVisibility({
                  visibilityProperty: true,
                  opacityProperty: true,
                }) ?? false,
            ]);
        }).observe(document.querySelector("#app"), {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["data-beat"],
        });
      }),
    );
    await defender.act("hand:private-0");
    await defender
      .getByText(/Confirm guard/i)
      .first()
      .waitFor();
    await defender.act("advance");
    await both((p) =>
      p.waitForFunction(() => window.beats.some((b) => b[0] === "cleanup")),
    );
    await defender.waitForTimeout(1200);
    const traces = await both((p) => p.evaluate(() => window.beats));
    console.log(JSON.stringify(traces));
    for (const events of traces) {
      assert.deepEqual(
        events.map((x) => x[0]),
        [
          "lock",
          "shield",
          "count",
          "prepare",
          "strike",
          "contact",
          "reaction",
          "result",
          "cleanup",
        ],
      );
      assert.equal(events[7][2], 1);
      for (const beat of events.slice(1, 8))
        assert.equal(beat[4], true, beat[0] + " shield hidden");
      assert.equal(events[8][4], false);
      assert.match(events[7][1], /BLOCKED/i);
      assert.match(events[7][1], /5,000 SHORT/i);
      assert.ok(events[8][3] - events[7][3] >= 350);
    }
    assert.ok(
      traces[0][8][3] - traces[0][0][3] > traces[1][8][3] - traces[1][0][3],
    );
    let u = await db.read(id);
    assert.equal(u.revision, t.revision + 1);
    assert.equal(
      u.state.players[0].drop.filter((c) => c.id === "private-0").length,
      1,
    );
    // The same profiles receive one public activation. No draft goes on the wire.
    const rival = pages.find(p=>p!==defender)!;
    const phantom = duel();
    phantom.phase="main";
    phantom.active=0;
    const owner=phantom.players[0];
    owner.approvedSet=owner.roundTwo=owner.chainSet=owner.personaSet=owner.supportSet=true;
    owner.field[1]=ready({id:"paid-boss",key:4001});
    owner.hand=[{id:"private-copy",key:4001},{id:"private-extra",key:42}];
    for(const i of [0,2,3])owner.field[i]=ready({id:"ally"+i,key:42});
    owner.damage=[0,1].map(i=>({id:"cost"+i,up:true,key:42}));
    u.state=phantom;u.revision++;u.at=Date.now();
    await db.replace(id,u);
    await defender.waitForSelector('[data-action="hand:private-copy"]');
    await defender.act("unit:0:1");await defender.act("skill");await defender.act("phantom:flip");
    await defender.act("pay:0");
    await defender.reload();await defender.ui("Home");await defender.ui("online");
    await defender.waitForSelector('[data-action="hand:private-copy"]');
    assert.equal((await db.read(id)).revision,u.revision);
    assert.equal(await defender.locator("[data-beat]").count(),0);
    await defender.act("unit:0:1");await defender.act("skill");await defender.act("phantom:copy");
    await defender.act("hand:private-copy");
    for(const i of [0,2,3])await defender.act("unit:0:"+i);
    assert.equal((await db.read(id)).revision,u.revision);
    assert.ok(!(await rival.content()).includes("private-copy"));
    await defender.act("phantom:confirm");
    await rival.waitForSelector(".unit.target.side0");
    const paid = await db.read(id);
    assert.equal(paid.revision,u.revision+1);
    assert.equal(paid.state.players[0].drop.length,4);
    assert.ok(!(await rival.content()).includes("private-extra"));
    await rival.act("unit:0:0");
    await rival.act("clearTarget");
    assert.equal((await db.read(id)).revision,paid.revision);
    await rival.act("unit:0:0");await rival.act("applyTarget");
    await defender.waitForFunction(()=>!document.querySelector("[data-beat]"));
    await rival.waitForFunction(()=>!document.querySelector("[data-beat]")&&!document.querySelector('[data-action="unit:0:0"] .physical'));
    u=await db.read(id);
    assert.equal(u.state.players[1].drop.length,1);
    assert.equal(u.state.players[0].hand.length,2);
    console.log("Phantom payment, reconnect, public follow-up and draw passed");
    // Resume a real decision with a face-down cost on the defender's side.
    // Both profiles must see the single confirmed Heal, even with masked ids.
    const saving = duel();
    const player = saving.players[0];
    player.damage = player.deck
      .splice(0, 5)
      .map((c, i) => ({ ...c, up: i !== 0 }));
    player.deck.push({ id: "saving", key: 53 });
    u.state = play(
      saving,
      strike(),
      { kind: "pass" },
      { kind: "reveal" },
      { kind: "power", slot: 1 },
    );
    u.revision++;
    u.at = Date.now();
    await db.replace(id, u);
    await defender.waitForSelector('[data-action="heal:0"]');
    await defender.reload();
    await defender.ui("Home");
    await defender.ui("online");
    await defender.waitForSelector('[data-action="heal:0"]');
    await both((p) =>
      p.waitForSelector(".arena:not(.moving):not([data-beat]) .reveal.Heal"),
    );
    await both((p) =>
      p.evaluate(() => {
        window.repairs = [];
        const seen = new Set();
        new MutationObserver(() => {
          for (const note of document.querySelectorAll(".healNote")) {
            if (!seen.has(note))
              window.repairs.push(note.querySelector("b").innerText);
            seen.add(note);
          }
        }).observe(document.querySelector("#app"), {
          subtree: true,
          childList: true,
        });
      }),
    );
    await defender.act("heal:0");
    await both((p) =>
      p.waitForFunction(
        () =>
          window.repairs.length && !document.querySelector(".healNote,.moving"),
      ),
    );
    for (const trace of await both((p) => p.evaluate(() => window.repairs))) {
      console.log("Heal after reconnect", trace);
      assert.equal(trace.length, 1);
      assert.match(trace[0], /miracle heal.*5\/6/i);
    }
    u = await db.read(id);
    assert.equal(u.state.players[0].damage.length, 5);
    assert.equal(
      u.state.players[0].drop.filter((c) => c.id === player.damage[0].id)
        .length,
      1,
    );
    assert.equal(
      u.state.players[0].damage.filter((c) => c.id === "saving").length,
      1,
    );
    // Server collection occurs 1250 ms after a reveal. At 1× it can
    // overtake the hit, one-second pause and flip on the connected client.
    const last = duel();
    last.players[0].damage = last.players[0].deck
      .splice(0, 5)
      .map((card) => ({ ...card, up: true }));
    last.players[0].deck.push({ id: "last", key: 42 });
    u.state = play(last, strike());
    u.revision++;
    u.at = Date.now();
    await db.replace(id, u);
    await both((p) =>
      p.getByText("ATK 18K", { exact: true }).first().waitFor(),
    );
    await defender.waitForSelector('[data-action="hand:private-0"]');
    await both((p) =>
      p.evaluate(() => {
        window.finalSequence = [];
        new MutationObserver(() => {
          const verdict = document.querySelector(
            '[data-beat="final"] .forecastText b',
          );
          if (verdict) window.verdict = verdict.innerText;
          const stage = document.querySelector(".arena.sixthPending")
            ? "hold"
            : document.querySelector(".arena.moving .revealCard")
              ? "flip"
              : document.querySelector('[data-beat="final"]')
                ? "final"
                : document.querySelector('[data-beat="sixth"]')
                  ? "collected"
                  : document.querySelector(".unit.contact .fracturedGlass")
                    ? "glass"
                    : "";
          if (stage && window.finalSequence.at(-1) !== stage)
            window.finalSequence.push(stage);
        }).observe(document.querySelector("#app"), {
          subtree: true,
          attributes: true,
          childList: true,
        });
      }),
    );
    await defender.act("advance");
    const confirm = defender
      .locator(".dialog button")
      .filter({ hasText: /^confirm$/i });
    if (await confirm.count()) await confirm.first().tap();
    await both((p) => p.waitForSelector('[data-action="onlineHome"]'));
    for (const page of pages) {
      const message = await page.evaluate(() => window.verdict);
      console.log("Final score", message);
      assert.match(message, page === defender ? /defeat/i : /victory/i);
    }
    for (const trace of await both((p) =>
      p.evaluate(() => window.finalSequence),
    )) {
      console.log("Sixth damage", trace);
      assert.deepEqual(trace, ["glass", "hold", "flip", "collected", "final"]);
    }
    assert.deepEqual(errors, []);
    console.log("TWO CLIENTS PASSED");
  } catch (e) {
    console.log(
      await both((p) =>
        p
          .locator("body")
          .innerText()
          .then((x) => x.slice(-360)),
      ),
    );
    throw e;
  }
} finally {
  await browser?.close();
  await web.close();
  server.close();
  await db.close();
}
