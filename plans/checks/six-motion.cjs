const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
  });
  try {
    const p = await b.newPage({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
    });
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    await p.route(/\/src\/main.ts(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const body =
        (await res.text()) +
        '\nwindow.qa={rend:(s,previous,m)=>{game=undefined;data.prefs.speed=m==="fast"?2:1;data.prefs.reduced=false;root.className="";if(previous)burst=journal.commit(previous,s,window.command);render(s,previous);},clear:()=>resetMatch()};';
      await route.fulfill({ response: res, body });
    });
    await p.goto("http://127.0.0.1:5697/");
    await p.waitForFunction(() => window.qa !== undefined, null, {
      timeout: 10000,
    });
    const test = async (mode) => {
      await p.emulateMedia({
        reducedMotion: mode === "reduced" ? "reduce" : "no-preference",
      });
      const result = await p.evaluate(async (mode) => {
        const { routePosition } = await import("/src/routes.ts"),
          { apply } = await import("/src/game.ts");
        window.qa.clear();
        let s = routePosition(2);
        window.qa.rend(s, null, mode);
        const attacks = [],
          log = [];
        for (const move of [
          { kind: "strike", from: 1, to: 1, boost: true },
          { kind: "pass" },
          ...[1, 2].flatMap(() => [{ kind: "reveal" }, { kind: "collect" }]),
          ...[1, 0, 0, 0].map((value) => ({ kind: "pick", value })),
          { kind: "reveal" },
          { kind: "collect" },
          { kind: "strike", from: 1, to: 1, boost: true },
        ]) {
          const before = s;
          window.command = move;
          s = apply(before, move);
          const snap = JSON.stringify(s);
          window.qa.rend(s, before, mode);
          await new Promise((r) => setTimeout(r, 50));
          if (snap !== JSON.stringify(s)) throw Error("Motion changed state");
          if (move.kind === "strike")
            attacks.push(document.querySelector(".battleScore")?.innerText);
          const text = document.querySelector(".eventReceipt")?.innerText;
          if (text) log.push(text);
        }
        return { s: JSON.stringify(s), attacks, log };
      }, mode);
      console.log(mode, result.attacks, result.log);
      return result.s;
    };
    const baseline = await test("normal");
    assert.equal(await test("fast"), baseline);
    assert.equal(await test("reduced"), baseline);
    const count = await p.evaluate(async () => {
      const { routePosition } = await import("/src/routes.ts");
      const s = routePosition(2);
      const me = s.players[0];
      me.hand.push(...me.deck.splice(0, 16));
      while (me.damage.length < 6)
        me.damage.push({ ...me.deck.pop(), up: me.damage.length % 2 === 0 });
      window.qa.rend(s, null, "reduced");
      return [
        document.querySelectorAll(".handCard").length,
        document.querySelectorAll(".damage.side0 .damageItem").length,
      ];
    });
    console.log(count);
    assert.deepEqual(count, [19, 6]);
    await p.screenshot({ path: "qa-temp/six-review/844/dense.png" });
    const width = await p
      .locator(".wideHand")
      .evaluate((el) => ({ width: el.scrollWidth, visible: el.clientWidth }));
    assert(width.width > width.visible);
    await p.locator(".wideHand .handCard").last().scrollIntoViewIfNeeded();
    assert(await p.locator(".wideHand").evaluate((el) => el.scrollLeft > 0));
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 530));
  process.exitCode = 1;
});
