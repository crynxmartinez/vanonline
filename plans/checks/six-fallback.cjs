const pw = require(process.env.PLAYWRIGHT_PATH);
const url = "http://127.0.0.1:5697";
(async () => {
  const b = await pw.chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
  });
  const pages = [];
  let errors = 0;
  const click = (p, k, t = "action") =>
    p
      .locator("[data-" + t + '="' + k + '"]')
      .first()
      .click({ timeout: 16000 });
  const net = (p, k) => click(p, k, "net");
  const enter = async (p) => {
    await p.goto(url);
    for (const k of ["Home", "Fight", "online"]) await click(p, k, "ui");
  };
  try {
    for (let i = 0; i < 2; i++) {
      const p = await b.newPage({
        viewport: { width: 915, height: 412 },
        reducedMotion: "reduce",
      });
      pages.push(p);
      p.on("pageerror", (e) => {
        errors++;
        console.log("js", e.stack?.slice(0, 420));
      });
      p.on("websocket", (s) => {
        if (s.url().includes("api/fight"))
          s.on("framereceived", (data) => {
            let msg = data.payload.toString().match(/"status":"(\w+)"/);
            if (msg && msg[1] !== "same") console.log("ws", i, msg[1]);
          });
      });
      p.on("response", (r) => {
        if (r.url().includes("/api/sync"))
          console.log("loopback HTTP", i, r.status());
      });
    }
    await Promise.all(pages.map(enter));
    await pages[0].screenshot({ path: "qa-temp/six-review/pvp-find.png" });
    await Promise.all(pages.map((p) => net(p, "find")));
    await Promise.all(pages.map((p) => net(p, "accept")));
    const first = await Promise.any(
      pages.map(async (p) => {
        await p.locator('[data-action="first:0"]').waitFor({ timeout: 20000 });
        return p;
      }),
    );
    await click(first, "first:0");
    await Promise.all(pages.map((p) => click(p, "keepAll")));
    console.log("mulligans done");
    await Promise.all(
      pages.map((p) =>
        p.locator('[data-clock="0"]').first().waitFor({ timeout: 15000 }),
      ),
    );
    await first.screenshot({ path: "qa-temp/six-review/pvp-board.png" });
    const second = pages.find((p) => p !== first);
    const advance = async (p, txt) => {
      await p
        .locator("[data-action=advance]")
        .filter({ hasText: txt })
        .first()
        .click({ timeout: 15000 });
      await p.waitForTimeout(150);
      if (await p.locator("[data-action=acceptMove]").isVisible())
        await click(p, "acceptMove");
    };
    await second.locator(".matchGear").click();
    await click(second, "preferences");
    await advance(first, /skip ride/i);
    await advance(first, /end turn/i);
    await second.waitForTimeout(1800);
    await click(second, "back", "ui");
    await click(second, "resumePlay");
    console.log("settings restored after turn changed");
    await advance(second, /skip ride/i);
    await advance(second, /battle phase/i);
    await second
      .locator("[data-action=advance]")
      .filter({ hasText: /end turn/i })
      .waitFor({ timeout: 13000 });
    console.log("turn 2 battle");
    await click(second, "unit:0:1");
    await click(second, "unit:1:1");
    await click(second, "do:0");
    if (await second.locator("[data-action=strikeNow]").isVisible())
      await click(second, "strikeNow");
    await first
      .locator("[data-action=advance]")
      .filter({ hasText: /no guard/i })
      .waitFor({ timeout: 12000 });

    const assert = require("node:assert/strict");
    const cap = async (n) =>
      first.screenshot({ path: "qa-temp/six-review/net-" + n + ".png" });
    const guard = async () =>
      first
        .locator("[data-action=advance]")
        .filter({ hasText: /no guard/i })
        .waitFor({ timeout: 15000 });
    await guard();
    await cap("guard");
    const turns = await first.locator(".turn").innerText();
    await first.routeWebSocket(/api\/fight/, (socket) => socket.close());
    await first.reload();
    await click(first, "Home", "ui");
    await click(first, "online", "ui");
    await guard();
    assert.equal(await first.locator(".turn").innerText(), turns);
    console.log("resumed guard");
    await first.locator(".matchGear").click();
    assert.equal(await first.locator("[data-action=saveExit]").count(), 0);
    await click(first, "readLog");
    await first.locator(".eventRow").first().waitFor({ timeout: 6000 });
    await cap("log");
    console.log("events", await first.locator(".eventRow").count());
    await click(first, "close");
    await guard();
    await first.context().setOffline(true);
    await first.waitForTimeout(3500);
    await first.context().setOffline(false);
    await first.waitForFunction(
      () => document.querySelector("[data-connection=connected]"),
      null,
      { timeout: 14000 },
    );
    await guard();
    console.log("reconnected");
    await advance(first, /no guard/i);
    await first.waitForFunction(
      () => !document.querySelector(".turn")?.innerText.includes("GUARD"),
      null,
      { timeout: 18000 },
    );
    await first.waitForTimeout(2700);
    console.log(
      "fallback after guard",
      await first.locator(".turn").innerText(),
    );
    await first.locator(".matchGear").click({ timeout: 8000 });
    await click(first, "quit");
    await click(first, "forfeit");
    await Promise.all(
      pages.map((p) =>
        p.locator("[data-action=onlineHome]").waitFor({ timeout: 18000 }),
      ),
    );
    await first.reload();
    await click(first, "Home", "ui");
    await click(first, "online", "ui");
    await first.locator("[data-action=onlineHome]").waitFor({ timeout: 18000 });
    console.log("resumed result");
    assert.equal(errors, 0);
    console.log("PASS two clients");
  } catch (e) {
    console.log(
      e.message,
      await Promise.all(
        pages.map(async (p) =>
          (await p.locator("body").innerText()).slice(-330),
        ),
      ),
    );
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
