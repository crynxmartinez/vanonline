import { publicReveals } from "./reveals";
import { power } from "./battle";
import { actor, type Move, type Seat, type State } from "./game";
import { info, type Card } from "./cards";
import { combatFrame, type Combat, type GuardFace } from "./battle-scene";

export type PublicEvent = {
  turn: number;
  phase: string;
  seat: Seat;
  kind: string;
  text: string;
  key?: number;
  slot?: number;
  target?: number;
  combat?: Combat;
  origin?: GuardFace["source"];
  // Public damage position only. Its face becomes public in Drop.
  healSlot?: number;
  // Public locations only. Never serialize a hidden card's position in its pile.
  arrival?: "deck" | "ride" | "g" | "hand";
  transfer?: {
    from: "hand" | "deck" | "check";
    to: "hand" | "soul" | "drop";
    count: number;
  };
};
export type Row = PublicEvent & { seq: number };

// This reducer is deliberately outside apply(). Previews, AI evaluation and seeks
// can call apply freely. Only a committed transition reaches this projection.
export function publicEvents(
  before: State,
  after: State,
  move: Move,
): PublicEvent[] {
  const rows: PublicEvent[] = [];
  const add = (
    seat: Seat,
    kind: string,
    text: string,
    key?: number,
    slot?: number,
    target?: number,
  ) => {
    rows.push({
      turn: before.turn,
      phase: before.phase,
      seat,
      kind,
      text,
      ...(key ? { key } : {}),
      ...(slot !== undefined ? { slot } : {}),
      ...(target !== undefined ? { target } : {}),
    });
  };
  const who = actor(before);
  if(move.kind==="heal"){
    const paid=before.players[who].damage[move.slot];
    if(paid && after.players[who].drop.some(c=>c.id===paid.id)){
      add(who,"move","Heal · Damage → Drop");
      rows.at(-1)!.healSlot=move.slot;
    }
  }
  const cues =
    after.skillCues?.filter(
      (c) => c.seq > (before.skillCues?.at(-1)?.seq ?? 0),
    ) ?? [];
  for (const c of cues) {
    const unit =
      c.slot < 0
        ? null
        : [before, after]
            .map((s) => s.players[c.seat].field[c.slot])
            .find((u) => u?.key === c.key);
    add(
      c.seat,
      "skill",
      c.kind + " · " + (unit ? info(unit).name : "Hand skill"),
      unit?.key,
      unit ? c.slot : undefined,
    );
  }
  if (move.kind === "strike") {
    const u = before.players[before.active].field[move.from],
      v = before.players[1 - before.active].field[move.to];
    if (u && v)
      add(
        who,
        "strike",
        info(u).name +
          " attacks " +
          info(v).name +
          (move.boost ? " · boosted" : ""),
        u.key,
        move.from,
        move.to,
      );
  }
  if (move.kind === "skip" && before.steps.length)
    add(who, "choice", "Skipped optional effect");
  for (const reveal of publicReveals.get(after) ?? [])
    add(
      reveal.seat,
      "reveal",
      info({ key: reveal.source }).name +
        " revealed " +
        info({ key: reveal.key }).name,
      reveal.key,
    );
  if (after.check && after.check.id !== before.check?.id) {
    const c = after.check;
    add(
      who,
      "reveal",
      (before.phase === "drive" ? "Drive" : "Damage") +
        " check · " +
        info(c).name,
      c.key,
    );
  }
  for (const seat of [0, 1] as const) {
    const a = before.players[seat],
      b = after.players[seat];
    const count = (arr: Card[], others: Card[]) =>
      arr.filter((c) => others.some((o) => o.id === c.id)).length;
    const flips = b.damage.filter((c) =>
      a.damage.some((d) => d.id === c.id && c.up !== d.up),
    );
    for (const up of [false, true]) {
      const n = flips.filter((c) => c.up === up).length;
      if (n) add(seat, "cost", (up ? "Counter Flip " : "Flip ") + n);
    }
    const discarded = count(a.hand, b.drop);
    if (discarded) {
      add(
        seat,
        move.kind === "blitz" ? "move" : "cost",
        move.kind === "blitz" ? "Blitz → Drop" : "Discard " + discarded,
      );
      rows.at(-1)!.transfer = { from: "hand", to: "drop", count: discarded };
    }
    const vent = count(a.soul, b.drop);
    if (vent) add(seat, "cost", "Vent " + vent);
    const essence = count(a.deck, b.soul);
    if (essence) {
      add(seat, "move", "Essence " + essence);
      rows.at(-1)!.transfer = { from: "deck", to: "soul", count: essence };
    }
    if (a.hand.length < b.hand.length) {
      add(seat, "move", "Hand +" + (b.hand.length - a.hand.length));
      const draws = count(a.deck, b.hand);
      if (draws)
        rows.at(-1)!.transfer = { from: "deck", to: "hand", count: draws };
      else if (before.check && b.hand.some((c) => c.id === before.check?.id))
        rows.at(-1)!.transfer = { from: "check", to: "hand", count: 1 };
    }
    if (b.damage.length !== a.damage.length)
      add(seat, "status", "Damage " + b.damage.length + "/6");
    for (const [slot, u] of b.field.entries()) {
      const old = a.field[slot];
      if (old && !b.field.some((c) => c?.id === old.id))
        add(
          seat,
          "move",
          info(old).name +
            (b.drop.some((c) => c.id === old.id)
              ? " retired"
              : " left the field"),
          old.key,
          slot,
        );
      if (!u) continue;
      const prev = a.field.find((v) => v?.id === u.id);
      const name = info(u).name;
      if (u.id !== old?.id) {
        add(
          seat,
          "move",
          (prev ? "Reposition · " : slot === 1 ? "Ride · " : "Call · ") + name,
          u.key,
          slot,
        );
        const origin = (["deck", "ride", "g", "hand"] as const).find((z) =>
          a[z].some((c) => c.id === u.id),
        );
        if (origin) rows.at(-1)!.arrival = origin;
      }
      if (prev && u.rest !== prev.rest)
        add(
          seat,
          "status",
          (u.rest ? "Rest" : "Stand") + " · " + name,
          u.key,
          slot,
        );
      const delta = u.bonus - (prev?.bonus ?? 0);
      if (delta)
        add(
          seat,
          "power",
          name +
            " " +
            (delta > 0 ? "+" : "") +
            delta +
            "K" +
            (before.turn !== after.turn ? " · expired" : " · this turn"),
          u.key,
          slot,
        );
      // Re-evaluate live bonuses separately from turn grants. Only publish the
      // change in visible power. Never copy arbitrary effect labels into the log.
      if (prev) {
        const oldSlot = a.field.indexOf(prev);
        const live =
          power(after, seat, slot) - power(before, seat, oldSlot) - delta;
        const expiry =
          before.turn !== after.turn || (before.attack && !after.attack);
        if (live)
          add(
            seat,
            "power",
            name +
              " " +
              (live > 0 ? "+" : "") +
              live +
              "K" +
              (expiry && live < 0 ? " · expired" : " · live effect"),
            u.key,
            slot,
          );
      }
      const crit = u.critical - (prev?.critical ?? 1);
      if (crit)
        add(seat, "power", name + " · Critical " + u.critical, u.key, slot);
    }
  }
  if (after.attack) {
    for (const card of after.attack.guards)
      if (!before.attack?.guards.some((c) => c.id === card.id)) {
        add(who, "guard", "Guard · " + info(card).name, card.key);
        rows.at(-1)!.origin =
          move.kind === "intercept"
            ? move.slot
            : move.kind === "gGuard"
              ? "g"
              : "hand";
      }
  }
  const lock = move.kind === "pass" && before.phase === "guard";
  if (before.attack && lock && after.attack && after.phase !== "damage") {
    add(
      before.active,
      "guard",
      before.attack.guards.length || before.attack.blitz
        ? "Guard confirmed"
        : "No guard",
    );
    rows.at(-1)!.combat = combatFrame(before, after, true);
  }
  if (
    before.attack &&
    before.phase === "damage" &&
    !after.attack &&
    before.attack.guards.length
  ) {
    add(before.active, "move", "Guardians leave");
    rows.at(-1)!.combat = combatFrame(before, after, false);
  }
  for (const b of after.battles?.slice(before.battles?.length ?? 0) ?? []) {
    add(
      b.seat,
      "battle",
      b.outcome + " · " + b.attack + "K vs " + b.defense + "K · ★" + b.critical,
    );
    if (before.attack)
      rows.at(-1)!.combat = combatFrame(before, after, lock, b);
  }
  if (after.turn !== before.turn)
    rows.push({
      seat: after.active,
      phase: after.phase,
      turn: after.turn,
      kind: "turn",
      text: "Turn " + after.turn,
    });
  if (after.winner !== undefined && before.winner === undefined)
    add(after.winner, "status", "Match won");
  return rows;
}
export class Journal {
  rows: Row[] = [];
  reset() {
    this.rows = [];
  }
  commit(s: State, next: State, m: Move) {
    let seq = this.rows.at(-1)?.seq ?? 0;
    const batch = publicEvents(s, next, m).map((e) => ({ ...e, seq: ++seq }));
    this.rows = [...this.rows, ...batch].slice(-240);
    return batch;
  }
}
