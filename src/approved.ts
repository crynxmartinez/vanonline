import { lookBonus } from "./review-effects";
import type { State, Seat, SkillMove, Move, Player, Unit } from "./game";
import { info, type Card } from "./cards";
import type { Effect } from "./bt01";
import * as early from "./approved-early";
import * as middle from "./approved-middle";
import * as late from "./approved-late";
import * as guard from "./approved-passive";
import * as links from "./chain-support";

const moduleFor = (key: number) =>
  key < 3000 ? early : key < 5000 ? middle : late;
const owner = (e: Effect) =>
  e.approved?.op.startsWith("link.")
    ? links
    : e.approved?.op.startsWith("guard.")
      ? guard
      : moduleFor(e.key);

// The resolving source is transient. Only public turn conditions needed by
// subsequent actions are stored on players and units.
const resolving = new WeakMap<State, Player>();
export function beginSupportAction(s: State, p: Player, m: Move) {
  if (!p.supportSet) return;
  const step = s.steps[0];
  if (m.kind === "skill" && m.slot === 1) resolving.set(s, p);
  if (
    m.kind === "skip" &&
    step?.kind === "effect" &&
    step.review === "rescue" &&
    step.retiredByPersona
  )
    resolving.set(s, s.players[1 - step.seat]);
  if (m.kind !== "pick") return;
  if (step?.kind === "effect") {
    const owner = step.source
      ? s.players.find((player) => player.field[1]?.id === step.source!.id)
      : step.key === p.field[1]?.key
        ? p
        : undefined;
    if (owner) {
      resolving.set(s, owner);
      // A circle choice selects a destination, never the Ally it replaces.
      if (owner === p) {
        const other = s.players[p === s.players[0] ? 1 : 0];
        const chosen = ["enemy", "freeze"].includes(step.mode)
          ? other
          : ["grant", "stand", "retire", "sacrifice"].includes(step.mode)
            ? p
            : undefined;
        const target = chosen?.field[m.value];
        if (target) {
          const data = (target.approvedData ??= {});
          if (chosen === p) data.personaChosen = true;
          else data.enemyPersonaChosen = true;
        }
      }
    }
  } else if (step?.kind === "call" && (step.alfred || step.gancelot)) {
    resolving.set(s, p);
  }
}

export function endSupportAction(s: State, old: State, seat: Seat, m: Move) {
  const p = s.players[seat],
    prior = old.players[seat],
    step = old.steps[0];
  if (!p.supportSet) return;
  const owner = resolving.get(s);
  resolving.delete(s);
  if (owner) {
    const actor: Seat = owner === s.players[0] ? 0 : 1;
    for (const pending of s.steps)
      if (
        pending.kind === "effect" &&
        pending.review === "rescue" &&
        pending.seat !== actor &&
        !old.steps.some(
          (x) =>
            x.kind === "effect" &&
            x.review === "rescue" &&
            x.copy === pending.copy,
        )
      )
        pending.retiredByPersona = true;
    const boss = owner.field[1]!;
    const before = old.players[actor].field;
    const stood =
      (owner.supportTurn?.personaStood?.length ?? 0) -
      (old.players[actor].supportTurn?.personaStood?.length ?? 0);
    if (stood >= 2) approvedHook(s, "personaStandPair", actor, stood, boss);
    for (const [i, u] of owner.field.entries()) {
      if (!u || i === 1) continue;
      const was = before.find((x) => x?.id === u.id);
      if (
        u.effects
          ?.slice(was?.effects?.length ?? 0)
          .some((x) => x.sourceId === boss.id && x.amount > 0)
      ) {
        (u.approvedData ??= {}).personaChosen = true;
        const turn = (owner.supportTurn ??= {});
        turn.powerColumns = (turn.powerColumns ?? 0) | (1 << i % 3);
      }
    }
  }
  if (m.kind !== "pick" || step?.kind !== "effect") return;
  if (
    old.phase === "drive" &&
    step.mode === "counter" &&
    prior.damage.some(
      (card, i) => !card.up && p.damage[i]?.up && p.damage[i].id === card.id,
    )
  )
    approvedHook(s, "counterDrive", seat, -1, step.source ?? p.field[1]!);
  if (step.mode !== "vent") return;
  const paid = prior.soul.filter((c) =>
    p.drop.some((x) => x.id === c.id),
  ).length;
  if (!paid) return;
  const turn = (p.supportTurn ??= {});
  turn.vented = (turn.vented ?? 0) + paid;
  const flags = (p.approvedData ??= {});
  flags.ventBatch = (flags.ventBatch ?? 0) + paid;
  if (step.remaining <= paid) {
    const n = flags.ventBatch;
    delete flags.ventBatch;
    if (n >= 3) approvedHook(s, "vent", seat, n, p.field[1]!);
  }
}

export function supportPlacement(
  s: State,
  p: Player,
  slot: number,
  origin: string,
) {
  if (!p.supportSet) return;
  const u = p.field[slot]!,
    turn = (p.supportTurn ??= {});
  if (origin === "drop") turn.dropCalls = (turn.dropCalls ?? 0) + 1;
  if (
    resolving.get(s) !== p &&
    !(
      s.phase === "drive" &&
      s.attack?.driveCall === slot &&
      p.field[1]?.key === 2009
    )
  )
    return;
  (u.approvedData ??= {}).personaCall = true;
  if (origin === "drop") turn.personaDropCall = true;
  if (info(u).grade === 0) turn.personaZeroCall = true;
}
export function approvedMoves(s: State, moves: Move[]) {
  early.mainMoves(s, moves);
  middle.mainMoves(s, moves);
  late.mainMoves(s, moves);
}
export function approvedActivate(s: State, m: SkillMove, c: Card) {
  moduleFor(c.key).activate(s, m, c);
}
export function approvedHook(
  s: State,
  kind: string,
  seat: Seat,
  slot: number,
  c: Card,
  prev?: Card,
  count = 1,
) {
  const p = s.players[seat];
  if (!p.approvedSet) return;
  const source = resolving.get(s);
  const byPersona = p.supportSet && source === p;
  if (p.supportSet && kind === "look") {
    const turn = (p.supportTurn ??= {});
    turn.looked = Math.max(turn.looked ?? 0, count);
    if (count === 2) turn.lookedTwo = true;
  }
  if (p.supportSet && kind === "retire") {
    const selected = (c as Unit).approvedData;
    if (selected?.personaChosen)
      (p.approvedData ??= {}).personaTargetRetired = true;
    if (selected?.enemyPersonaChosen)
      (s.players[1 - seat].approvedData ??= {}).personaTargetRetired = true;
  }
  if (p.supportSet && kind === "retire" && source) {
    if (source !== p && s.phase === "main") {
      const turn = (source.supportTurn ??= {});
      turn.personaRetires = (turn.personaRetires ?? 0) + 1;
    }
    if (byPersona && prev?.key === 4001) {
      const flags = (p.approvedData ??= {});
      flags.phantomCost = (flags.phantomCost ?? 0) + 1;
      if (flags.phantomCost === 3) (p.supportTurn ??= {}).tripleCost = true;
    }
  }
  const related =
    byPersona && (kind === "stand" || kind === "soul" || kind === "rest");
  if (related) prev ??= p.field[1]!;
  if (kind === "look") lookBonus(p);
  const u = p.field[slot];
  if (kind === "stand" && u) (u.approvedData ??= {}).stood = true;
  // Reactions to this action belong to the reacting card, not its initiator.
  if (source) resolving.delete(s);
  try {
    early.hook(s, kind, seat, slot, c, prev);
    middle.hook(s, kind, seat, slot, c, prev);
    late.hook(s, kind, seat, slot, c, prev);
    if (p.chainSet && kind === "placement" && slot === 1 && prev)
      links.onRide(s, seat, prev, c);
    if (related && slot >= 0) {
      if (kind === "stand" && slot !== 1)
        ((p.supportTurn ??= {}).personaStood ??= []).push(c.id);
      const event =
        kind === "stand"
          ? "personaStand"
          : kind === "rest"
            ? "personaRest"
            : "personaSoul";
      approvedHook(s, event, seat, slot, c, prev);
    }
  } finally {
    if (source) resolving.set(s, source);
  }
}
export function approvedChoices(s: State, e: Effect) {
  const result = owner(e).choices(s, e);
  return result.length ? result : [{ kind: "skip" } as const];
}
export function approvedResolve(
  s: State,
  e: Effect,
  value?: number,
  copy?: string,
) {
  owner(e).resolve(s, e, value, copy);
}
export function approvedLabel(e: Effect, value: number, p: Player) {
  return (
    e.approved?.labels?.[value] ?? owner(e).label(e, value, p) ?? String(value)
  );
}
