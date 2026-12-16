module.exports = async (page, dir, assert) => {
  const start = async (name, mode = "Cinematic", play = true) =>
    page.evaluate(
      ([n, m, play]) => {
        qaMode(m);
        qaStart(n);
        if (play) qaPlay();
      },
      [name, mode, play],
    );
  // Count scheduled oscillators in the disposable profile without producing sound.
  await page.evaluate(() => {
    window.starts = [];
    const param = {
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
    };
    window.AudioContext = class {
      state = "running";
      currentTime = 0;
      createGain() {
        return { gain: param, connect() {} };
      }
      createOscillator() {
        let first;
        return {
          frequency: {
            ...param,
            setValueAtTime(hz) {
              first ??= hz;
            },
          },
          start() {
            window.starts.push(first);
          },
          stop() {},
          disconnect() {},
          connect(gain) {
            return gain;
          },
        };
      }
    };
  });
  await start("finish");
  assert.deepEqual(await page.evaluate(() => window.starts), []);
  await page.waitForFunction(()=>!document.querySelector(".moving,.sixthPending"));
  await page.evaluate(() => {
    qaStart("survive");
    qaEnableCues();
    qaPlay();
  });
  await page.waitForFunction(
    () => !document.querySelector(".moving,.sixthPending"),
  );
  assert.deepEqual(await page.evaluate(() => window.starts), [92, 620]);
  console.log("Muted check silent, one heartbeat followed by one trigger");
  // Measure live time with a DOM observer, separately from the paused frames.
  for (const n of ["miracle", "final"]) {
    const trace = await page.evaluate(
      (name) =>
        new Promise((resolve) => {
          qaMode("Cinematic");
          qaStart(name);
          window.starts = [];
          qaEnableCues();
          const t = performance.now(),
            events = [],
            flights = new Set();
          const watcher = new MutationObserver(() => {
            for (const flight of document.querySelectorAll(".cardFlight"))
              flights.add(flight);
            const beat =
              document.querySelector(".arena")?.dataset.beat || "land";
            if (beat === "land" && !events.length) return;
            if (events.at(-1)?.[0] !== beat)
              events.push([beat, Math.round(performance.now() - t)]);
            if (beat === "land" && events.length > 1) {
              watcher.disconnect();
              resolve({
                events,
                routes: Array.from(flights, (f) => f.dataset.route),
              });
            }
          });
          watcher.observe(document.querySelector("#app"), {
            subtree: true,
            attributes: true,
            childList: true,
          });
          qaPlay();
        }),
      n,
    );
    console.log(n, JSON.stringify(trace));
    assert.deepEqual(await page.evaluate(() => window.starts), [
      n === "miracle" ? 410 : 290,
    ]);
    assert.equal(trace.routes.filter((x) => x === "check-damage").length, 1);
    assert.equal(
      trace.routes.filter((x) => x === "damage-drop").length,
      Number(n === "miracle"),
    );
    assert.deepEqual(
      trace.events.map((e) => e[0]),
      n === "miracle" ? ["repair", "land"] : ["sixth", "final", "land"],
    );
  }
  await start("denied");
  assert.equal(await page.locator(".healNote,.finalPieces").count(), 0);
  await start("final", "Reduced Motion");
  await page.waitForSelector('[data-beat="final"]');
  assert.equal(await page.locator(".glassFacet").count(), 0);
  await start("miracle", "Reduced Motion");
  assert.equal(await page.locator(".glassSpray,.mintSweep").count(), 0);
  await start("danger", "Cinematic", false);
  assert.equal(await page.locator(".unit.lastStand").count(), 2);
  const epoch = new Date("2026-12-17T10:00:00Z");
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(new Date(+epoch + 5000));
  for (const [width, height] of [
    [667, 375],
    [844, 390],
    [1440, 810],
  ]) {
    await page.setViewportSize({ width, height });
    for (const [name, ms, selector, offset] of [
      ["miracle", 330, ".restoring .glassSpray", 330],
      ["miracle", 920, ".healNote", 920],
      ["critical", 1800, ".criticalNote", 350],
      ["tie", 470, ".guardBarrier.strained", 470],
      ["danger", 0, ".unit.lastStand", 0],
      ["perfect", 1590, ".guardBarrier.perfect .aegis", 100],
      ["final", 1040, ".finalPieces .glassFacet", 620],
    ]) {
      await start(name, "Cinematic", false);
      await page.waitForTimeout(95);
      if (ms) {
        await page.evaluate(() => qaPlay());
        await page.clock.runFor(ms);
      }
      await page.evaluate((t) => {
        for (const a of document.getAnimations()) {
          if (
            a.effect?.target.matches(
              ".glassSpray i,.mintSweep,.glassFacet,.physical>.picture,.fracturedGlass,.guardRipple,.guardBarrier svg,.guardBarrier,.cardFlight",
            )
          ) {
            a.currentTime = a.effect.target.matches(".cardFlight")
              ? a.effect.getTiming().duration
              : t;
            a.pause();
          }
        }
      }, offset);
      const shot = await page.evaluate(
        (sel) => ({
          beat: document.querySelector(".arena")?.dataset.beat,
          label: document
            .querySelector(".middle")
            ?.innerText.replaceAll("\n", " "),
          present: !!document.querySelector(sel),
          banner: document.querySelector(".beatBanner")?.innerText,
        }),
        selector,
      );
      console.log(width, name, ms, JSON.stringify(shot));
      await page.screenshot({
        path: dir + "/persona-" + width + "-" + name + "-" + ms + "ms.png",
      });
      assert.ok(shot.present, selector);
      if (name === "tie") assert.match(shot.label, /equal power/i);
      if (name === "perfect")
        assert.equal(
          await page.locator(".fracturedGlass,.nextDamage").count(),
          0,
        );
      if (name === "final")
        assert.match(await page.locator(".damage.side0").innerText(), /6\/6/);
    }
  }
};
