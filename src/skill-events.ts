import type { Move, Seat, State } from "./game";
import type { Step } from "./abilities";
import { boostSkillLines } from "./battle";

// Only public field positions or a generic hand cue go to the other player. The sequence number
// lets a client skip old cues on reconnect and catch up after a batched move.
export type SkillCue = {
  seq: number;
  seat: Seat;
  slot: number;
  kind: "ACT" | "AUTO";
  key: number | null;
  departed?: true;
};

const identity = (step?: Step) =>
  step && "identity" in step ? step.identity : undefined;

// Synchronous AUTO effects with no pending choice or modifier still have a
// public field source. Keep these facts local to the current transition.
const immediateField = new WeakMap<State, Set<string>>();
export function fieldActivation(state:State,id:string) {
  const ids = immediateField.get(state) ?? new Set<string>();
  ids.add(id);
  immediateField.set(state,ids);
}

export function recordSkills(
  before: State,
  s: State,
  move: Move,
  immediate: Set<string>,
) {
  const pending = before.steps[0],
    next = s.steps[0];
  const previous = identity(pending),
    current = identity(next);
  const active = before.players[before.active];
  const sources = new Map<string, SkillCue["kind"]>();
  const mark = (id?: string, kind: SkillCue["kind"] = "AUTO") => {
    if (id && !sources.has(id)) sources.set(id, kind);
  };

  if (move.kind === "skill") {
    if (move.slot === -2) mark(active.drop[move.target]?.id, "ACT");
    else mark(active.field[move.slot]?.id, pending ? "AUTO" : "ACT");
  } else if (["limit", "generation", "divine", "legion"].includes(move.kind)) {
    mark(active.field[1]?.id, "ACT");
  } else if (move.kind === "strike") {
    if (s.attack?.attackBonus) mark(active.field[move.from]?.id);
    if (move.boost)
      for (const line of boostSkillLines(s, move.from)) mark(line.unitId);
  }

  // Optional costs light up only once accepted. Subsequent payments and target
  // picks keep the original identity, including choices made by the other seat.
  if (
    move.kind === "pick" &&
    pending?.kind === "effect" &&
    pending.optional &&
    !pending.announced
  )
    mark(previous?.card.id);
  if (
    next?.kind === "effect" &&
    !next.optional &&
    current &&
    current.id !== previous?.id
  )
    mark(current.card.id);
  if (move.kind === "pick" && pending?.kind === "inspire")
    mark(active.field[1]?.id);
  if (move.kind === "pick" && pending?.kind === "starter") mark(pending.id);
  if (
    before.attack &&
    s.battles?.length !== before.battles?.length &&
    s.battles?.at(-1)?.stood
  )
    mark(active.field[before.attack.from]?.id);
  if (
    before.phase !== "main" &&
    s.phase === "main" &&
    active.deck.length &&
    (active.roundTwo ? [28] : [6, 28]).includes(s.players[s.active].field[1]!.key)
  )
    mark(s.players[s.active].field[1]?.id);
  for (const id of immediate) if (id !== previous?.card.id) mark(id);
  for (const id of immediateField.get(s) ?? []) mark(id);
  immediateField.delete(s);

  // Power grants can resolve instantly without a choice window. Use the
  // granting card's physical id, never the recipient or a matching copy.
  for (const side of [0, 1] as const) {
    const old = before.players[side].field;
    for (const unit of s.players[side].field) {
      if (!unit?.effects?.length) continue;
      const count = old.find((c) => c?.id === unit.id)?.effects?.length ?? 0;
      for (let i = count; i < unit.effects.length; i++) {
        const id = unit.effects[i].sourceId;
        if (id !== previous?.card.id) mark(id);
      }
    }
  }

  if (
    next?.kind === "effect" &&
    current &&
    (sources.has(current.card.id) ||
      (previous?.id === current.id &&
        pending?.kind === "effect" &&
        pending.announced))
  )
    next.announced = true;
  const cues = s.skillCues ?? [];
  // Never transmit a hand index, physical ID or card identity with this cue.
  if (move.kind === "skill" && move.slot === -1)
    cues.push({
      seq: (cues.at(-1)?.seq ?? 0) + 1,
      seat: before.active,
      slot: -1,
      key: null,
      kind: "ACT",
    });
  for (const [id, kind] of sources) {
    for (const seat of [0, 1] as const) {
      const find = (board: State) =>
        board.players[seat].field.findIndex((c) => c?.id === id);
      const here = find(s),
        slot = here >= 0 ? here : find(before);
      if (slot < 0) continue;
      const unit = (here >= 0 ? s : before).players[seat].field[slot]!;
      cues.push({
        seq: (cues.at(-1)?.seq ?? 0) + 1,
        seat,
        slot,
        key: unit.key,
        kind,
        ...(here < 0 ? { departed: true as const } : {}),
      });
      break;
    }
  }
  if (cues.length > 8) cues.splice(0, cues.length - 8);
  if (cues.length) s.skillCues = cues;
}
