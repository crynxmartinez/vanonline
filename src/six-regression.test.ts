import { it, expect, vi } from "vitest";
import { recommendations } from "./recommendations";
import { routePosition } from "./routes";
import { Studio } from "./studio";
import { fresh } from "./records";
import { hasOnlineMatch } from "./online";
import { preset, nextDecision } from "./analyzer";
import { apply, practice, legal } from "./game";
import { publicEvents } from "./events";
it("keeps Decks usable if a recommended copy cannot be written", () => {
  const data = fresh();
  const studio = new Studio({} as HTMLElement, data, {
    save: () => false,
    nav: () => "",
    test: vi.fn(),
    use: vi.fn(),
    close: vi.fn(),
  });
  studio.copyRecommendation(recommendations[2]);
  expect(data.decks).toHaveLength(0);
  expect(studio.preview).toBe("");
  expect(studio.target).toBe("");
});
it("keeps Home available when web storage is unavailable", () => {
  vi.stubGlobal("localStorage", {
    getItem() {
      throw Error("Blocked");
    },
  });
  try {
    expect(hasOnlineMatch()).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("allows a second Wolf on a side circle after reserving center", () => {
  const s = routePosition(2),
    p = s.players[0],
    settings = preset(2);
  s.phase = "main";
  const [wolf] = p.deck.splice(
    p.deck.findIndex((c) => c.key === 4076),
    1,
  );
  p.hand.push(wolf);
  settings.pieces.find((x) => x.keys.includes(4076))!.count = 2;
  expect(nextDecision(s, settings)).toMatchObject({
    kind: "deploy",
    id: wolf.id,
  });
});
it("logs a public skill reveal before a failed call reshuffles it without disclosing the remaining deck", () => {
  const s = practice(5035, 5),
    p = s.players[0];
  p.deck.push({ key: 4, id: "private-copy" });
  const move = legal(s).find(
    (m) => m.kind === "deploy" && m.slot === 0 && m.id === "lab-sample",
  )!;
  const next = apply(s, move);
  expect(next.log.join(" ")).toContain("revealed");
  expect(publicEvents(s, next, move)).toContainEqual(
    expect.objectContaining({ kind: "reveal", key: 4 }),
  );
  expect(JSON.stringify(publicEvents(s, next, move))).not.toContain(
    "private-copy",
  );
});
