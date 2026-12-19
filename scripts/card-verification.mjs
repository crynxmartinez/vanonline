import { readFile, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

// Only report observations from this run. A legal play and a scripted decision
// are smoke checks. They cannot establish the full meaning of printed text.
export async function verify(server) {
  const { cards } = await server.ssrLoadModule("/src/cards.ts");
  const { practice, apply, legal } = await server.ssrLoadModule("/src/game.ts");
  const { challenges } = await server.ssrLoadModule("/src/challenges.ts");
  const { payment, preparePayment } =
    await server.ssrLoadModule("/src/payment.ts");
  const { code } = await server.ssrLoadModule("/src/workshop.ts");
  const { policy } = await server.ssrLoadModule("/src/ai.ts");
  const { frameForClan, tile } = await server.ssrLoadModule("/src/visuals.ts");
  const columns = [
    "Data",
    "Timing",
    "Activation",
    "Cost",
    "Target",
    "Resolution",
    "Expiry",
    "Interactions",
    "AI",
    "Visual",
  ];
  const lines = [],
    failures = [];
  const counts = columns.map(() => 0);
  for (const c of Object.values(cards)) {
    const row = columns.map(() => "—");
    const mark = (i, yes, pass = "OK") => {
      row[i] = yes ? pass : "FAIL";
      if (!yes) failures.push(code(c.key) + " · " + columns[i]);
    };
    try {
      mark(
        0,
        Number.isInteger(c.key) &&
          c.name &&
          c.nation &&
          c.grade >= 0 &&
          Number.isFinite(c.power) &&
          Number.isFinite(c.guard) &&
          (c.grade !== 3 || c.power === 11) &&
          c.skills.every((a) => a.id && a.text && a.timing),
      );
      const sample = practice(c.key, 23),
        me = sample.players[0],
        hand = me.hand.find((t) => t.key === c.key);
      const options = legal(sample);
      const m =
        options.find((x) => x.kind === "handRide" && x.id === hand?.id) ??
        options.find(
          (x) => x.kind === "deploy" && x.id === hand?.id && x.slot === 2,
        ) ??
        options.find(
          (x) => x.kind === "skill" && me.field[x.slot]?.key === c.key,
        );
      let s = sample;
      if (m) {
        s = apply(s, m);
        const match =
          m.kind === "skill"
            ? s.players[0].field[m.slot]?.key === c.key
            : s.players[0].field[m.kind === "handRide" ? 1 : m.slot]?.id ===
              hand.id;
        mark(2, match, m.kind);
        if (m.kind === "skill" && m.payment.length)
          mark(
            3,
            m.payment.every(
              (i) => me.damage[i].up && !s.players[0].damage[i].up,
            ),
            "Flip",
          );
        const triggered = s.steps.some(
          (t) =>
            (t.kind === "effect" && t.key === c.key) ||
            (t.kind === "priority" &&
              t.options.some((x) => x.kind === "effect" && x.key === c.key)),
        );
        if (triggered) mark(1, true, "queued");
        if (s.steps[0]?.kind === "effect" && s.steps[0].key === c.key) {
          const choice = legal(s).find((x) => x.kind === "pick");
          if (choice) {
            const after = apply(s, choice);
            if (
              ["enemy", "circle", "grant", "freeze", "stand"].includes(
                s.steps[0].mode,
              )
            )
              mark(4, true, "pick");
            mark(5, isDeepStrictEqual(after, apply(s, choice)), "step");
            if (
              after.steps[0]?.kind === "effect" &&
              after.steps[0].key !== c.key
            )
              mark(7, true, "queued next");
          }
        }
      }
      // Probe a paid ACT if the featured card is on the field and can activate now.
      const focus = c.key === 10 ? challenges[0].setup() : s;
      if (focus.phase === "main" && !focus.steps.length) {
        const flip = legal(focus).find(
          (a) =>
            a.kind === "skill" &&
            a.payment.length &&
            focus.players[0].field[a.slot]?.key === c.key,
        );
        if (flip) {
          const paid = apply(focus, flip);
          mark(
            3,
            flip.payment.every(
              (i) =>
                focus.players[0].damage[i].up && !paid.players[0].damage[i].up,
            ),
            "Flip",
          );
          const unit = paid.players[0].field[flip.slot];
          if (
            unit &&
            unit.bonus > focus.players[0].field[flip.slot].bonus &&
            !paid.steps.length &&
            paid.turn > 1
          ) {
            const battle = apply(paid, { kind: "battle" });
            if (legal(battle).some((m) => m.kind === "end")) {
              const end = apply(battle, { kind: "end" });
              const after = end.players[0].field[flip.slot];
              if (after?.id === unit.id && end.turn > focus.turn)
                mark(
                  6,
                  !after.bonus &&
                    !after.effects?.length &&
                    after.critical === 1,
                  "turn",
                );
            }
          }
          if (flip.effect === "focus")
            mark(
              7,
              unit.critical === 2 &&
                unit.bonus === 5 &&
                paid.players[0].soul.some((c) => c.key === 2),
              "Blade in Soul",
            );
        }
      }
      if (c.key === 5003) {
        const pos = challenges[2].setup();
        const call = legal(pos).find(
          (m) =>
            m.kind === "deploy" &&
            m.slot === 4 &&
            m.id === pos.players[0].hand[0].id,
        );
        const entered = apply(pos, call);
        const paid = preparePayment(entered, payment(entered).choices).state;
        mark(
          3,
          paid.players[0].damage.length === 2 &&
            paid.players[0].damage.every((d) => !d.up),
          "Flip 2",
        );
        const index = paid.players[0].deck.findIndex((d) => d.key === 4024);
        const follow = apply(apply(paid, { kind: "pick", value: index }), {
          kind: "pick",
          value: 2,
        });
        mark(7, follow.players[0].field[2]?.key === 4024, "nested call");
      }
      if (s.phase !== "over") {
        const a = policy(s, 1);
        apply(s, a);
        mark(8, true, "move");
      }
      const files = await Promise.all(
        ["art", "thumbs"].map((d) =>
          readFile("src/" + d + "/card-" + c.key + ".webp"),
        ),
      );
      mark(
        9,
        files.every((f) => f.toString("ascii", 8, 12) === "WEBP") &&
          frameForClan(c.clan, c.grade, c.trigger) &&
          tile({ key: c.key, id: "test" }, "library").includes("artLayer"),
        "asset",
      );
    } catch (e) {
      failures.push(code(c.key) + " · " + e.message);
      row.push("FAIL " + e.message);
    }
    row.forEach((status, i) => {
      if (status !== "—" && status !== "FAIL") counts[i]++;
    });
    lines.push(
      "| " + [code(c.key), c.name, ...row.slice(0, 10)].join(" | ") + " |",
    );
  }
  const summary = columns.map((c, i) => c + " " + counts[i]).join(" · ");
  if (lines.length !== 476) failures.push("Catalog size " + lines.length);
  await writeFile(
    "docs/CARD-VERIFICATION.md",
    [
      "# Verification matrix · Legacy Prem 1.5",
      "",
      "Seed 23 · " +
        lines.length +
        " base prints · " +
        failures.length +
        " failures",
      "",
      summary,
      "",
      "Each row uses one practice position. Closing Strike and Twin Blasters supply extra checks for Gancelot and Star Call Trumpeter. A dash means untested by this script. FAIL means a failed check. See the failure list for exceptions. Counts include only the observations below.",
      "",
      "- **Data** checks key, name, nation, stats, grade 3 base Power and required skill fields. **Timing** records a matching queued effect on the observed play.",
      "- **Activation** identifies the legal play exercised. A ride or call does not prove its skill activated. **Cost** checks selected Flip transitions on direct skills, including follow-up activations and the staged Flip 2. **Target** records a legal field selection.",
      "- **Resolution** checks deterministic replay of one selected step. **Interactions** observes a different pending source, the Blaster Blade condition or a nested call. **Expiry** checks the reset of gained Power and Critical on the same physical unit after ending the turn.",
      "- **AI** checks one legal policy decision in the resulting state. **Visual** checks both WebP headers, frame resolution and thumbnail markup. Visual quality, card-specific strategy, full timing, expiry and errata require separate review.",
      "- See [focused tests and remaining work](IMPROVEMENTS-STATUS.md) and [roster results](ROSTER-RESULTS.md).",
      "",
      "## Failures",
      "",
      ...(failures.length ? failures : ["None observed."]),
      "",
      "| Print | Card | " + columns.join(" | ") + " |",
      "|" + "---|".repeat(12),
      ...lines,
      "",
    ].join("\n"),
  );
  console.log(summary, failures);
  if (failures.length) process.exitCode = 1;
}
