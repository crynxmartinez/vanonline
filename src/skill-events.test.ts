import { expect, it } from "vitest";
import { apply, legal, practice, ready, type State } from "./game";

const pick = (s: State) => apply(s, legal(s).find((m) => m.kind === "pick")!);

it("announces a paid ACT once even when it also grants power", () => {
  const board = practice(4, 8);
  const use = legal(board).find(
    (m) => m.kind === "skill" && m.effect === "ignite",
  )!;
  const result = apply(board, use);
  expect(result.skillCues).toEqual([
    { kind: "ACT", slot: 1, key: 4, seat: 0, seq: 1 },
  ]);
  expect(board.skillCues).toBeUndefined();
});

it("lights the actual copy placed and does not repeat when choosing the top card", () => {
  const board = practice(7, 8);
  board.players[0].field[0] = ready({ key: 7, id: "other-copy" });
  const placed = apply(board, { kind: "deploy", id: "lab-sample", slot: 5 });
  expect(placed.skillCues).toEqual([
    { kind: "AUTO", slot: 5, key: 7, seat: 0, seq: 1 },
  ]);
  expect(pick(placed).skillCues).toEqual(placed.skillCues);
});

it("waits for acceptance and skips the second payment and target pick", () => {
  const board = practice(39, 8);
  const offered = apply(board, { kind: "deploy", id: "lab-sample", slot: 0 });
  expect(offered.skillCues).toBeUndefined();
  expect(apply(offered, { kind: "skip" }).skillCues).toBeUndefined();
  const paid = pick(offered);
  expect(paid.skillCues).toEqual([
    { kind: "AUTO", slot: 0, key: 39, seat: 0, seq: 1 },
  ]);
  expect(pick(pick(paid)).skillCues).toEqual(paid.skillCues);
});

it("distinguishes a booster skill from an ordinary boost", () => {
  const board = practice(42, 1);
  board.phase = "battle";
  const field = board.players[0].field;
  field[1] = ready({ key: 2, id: "attacker" });
  field[4] = ready({ key: 42, id: "booster" });
  const strike = { kind: "strike", from: 1, to: 1, boost: true } as const;
  expect(apply(board, strike).skillCues).toBeUndefined();
  field[4].key = 44;
  expect(apply(board, strike).skillCues).toEqual([
    { kind: "AUTO", slot: 4, key: 44, seat: 0, seq: 1 },
  ]);
});
