import {approvedLabel} from "./approved";
import {
  actor,
  legal,
  offense,
  power,
  type State,
  type Move,
  type Seat,
} from "./game";
import { escapeText as esc, tile, short } from "./visuals";
import { info, type Card } from "./cards";
import { stepTitle } from "./abilities";
import { compareBattle, interceptShield, unitCritical } from "./battle";
import { piles, type Setup } from "./sandbox-model";
import type { Deck } from "./workshop";
import { importList } from "./lab-lists";

export const button = (key: string, label: string, disabled = false) =>
  '<button type="button" data-sb="' +
  esc(key) +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  esc(label) +
  "</button>";
export const option = (key: unknown, label: string, selected = false) =>
  '<option value="' +
  esc(key) +
  '" ' +
  (selected ? "selected" : "") +
  ">" +
  esc(label) +
  "</option>";
const slots = [
  "Left",
  "Persona",
  "Right",
  "Back left",
  "Back center",
  "Back right",
];
const seatName = (seat: number) => "P" + (seat + 1);
const name = (c?: Card | null) => (c ? short(c) : "Open");
function field(s: State, side: Seat) {
  const p = s.players[side],
    a = s.attack;
  return (
    '<div class="sb-field" aria-label="' +
    seatName(side) +
    ' field">' +
    (side ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5])
      .map((i) => {
        const u = p.field[i];
        const role =
          side === s.active
            ? a?.from === i
              ? "Attack"
              : a?.boost && a.from + 3 === i
                ? "Boost"
                : ""
            : a?.to === i
              ? "Target"
              : "";
        const label =
          seatName(side) +
          " " +
          slots[i] +
          " · " +
          name(u) +
          (u?.rest ? " · Rested" : "");
        return (
          '<button type="button" class="unit ' +
          (i === 1 ? "lead" : "") +
          '" aria-label="' +
          esc(label) +
          '" title="' +
          esc(label) +
          '" ' +
          (u
            ? 'data-sb="card:' + u.key + '" data-copy="' + esc(u.id) + '"'
            : "disabled") +
          ">" +
          (u
            ? '<span class="physical ' +
              (u.rest ? "rest" : "") +
              '">' +
              tile(u, "field", { power: power(s, side, i), critical: unitCritical(s, side, i) }) +
              "</span>"
            : "A") +
          (role ? "<small>" + role + "</small>" : "") +
          "</button>"
        );
      })
      .join("") +
    "</div>"
  );
}

export function board(s: State) {
  return (
    '<div class="sb-table">' +
    ([1, 0] as const)
      .map((side) => {
        const p = s.players[side];
        return (
          '<section class="sb-player sb-p' +
          side +
          '"><div class="sb-cards"><b>' +
          seatName(side) +
          " · Hand " +
          p.hand.length +
          "</b><div>" +
          p.hand
            .map(
              (c, i) =>
                '<button data-sb="card:' +
                c.key +
                '" data-copy="' +
                esc(c.id) +
                '" aria-label="' +
                esc(info(c).name) +
                '">' +
                tile(c) +
                "<span>" +
                (i + 1) +
                "</span></button>",
            )
            .join("") +
          "</div></div>" +
          field(s, side) +
          '<div class="sb-piles">' +
          button(
            "inspect:" + side,
            "Deck " + p.deck.length + " · Drop " + p.drop.length,
          ) +
          button(
            "inspect:" + side,
            "Ride " + p.ride.length + " · Soul " + p.soul.length,
          ) +
          '<div class="sb-damage" aria-label="Damage">' +
          p.damage
            .map(
              (c, i) =>
                '<button data-sb="card:' +
                c.key +
                '" data-copy="' +
                esc(c.id) +
                '" aria-label="Damage ' +
                (i + 1) +
                (c.up ? " up" : " down") +
                '">' +
                (c.up ? "▲" : "▼") +
                " " +
                (i + 1) +
                "</button>",
            )
            .join("") +
          "</div></div></section>"
        );
      })
      .join("") +
    "</div>"
  );
}

export function describe(s: State, m: Move): string {
  const seat = actor(s),
    p = s.players[seat],
    q = s.players[1 - seat],
    step = s.steps[0];
  const hand = (id: string) =>
    "H" +
    (p.hand.findIndex((c) => c.id === id) + 1) +
    " " +
    name(p.hand.find((c) => c.id === id));
  const own = (i: number) => slots[i] + " · " + name(p.field[i]);
  const enemy = (i: number) => slots[i] + " · " + name(q.field[i]);
  switch (m.kind) {
    case "strike":
      return (
        "Attack " +
        (m.boost ? "• Boost " : "") +
        offense(s, m.from, m.boost, m.to) +
        "K · " +
        name(p.field[m.from]) +
        " → " +
        enemy(m.to)
      );
    case "pick": {
      const i = m.value;
      if (step.kind === "priority") return stepTitle(step.options[i]);
      if (step.kind === "legion") return name(p.drop[i]);
      if (step.kind === "soul") return name(p.soul[i]);
      if (step.kind === "find") return info({ key: i }).name;
      if (step.kind === "retire" || step.kind === "vortex") return enemy(i);
      if (step.kind === "effect") {
        switch (step.mode) {
          case "counter":
          case "flip":
            return "Damage " + (i + 1) + " · " + name(p.damage[i]);
          case "handCall":
          case "handSoul":
          case "return":
          case "discard":
            return hand(p.hand[i].id);
          case "library":
            return name(p.deck[i]) + " · " + (p.deck.length - i) + " from top";
          case "vent":
          case "soulPick":
            return "Soul " + (i + 1) + " · " + name(p.soul[i]);
          case "search02":
          case "drop02":
          case "shieldon":
            return info({ key: i }).name + (m.copy ? " · " + m.copy : "");
          case "look":
          case "draw":
            return i + " card" + (i === 1 ? "" : "s");
          case "peek":
            return i ? "Bottom" : "Keep on top";
          case "enemy":
          case "freeze":
            return enemy(i);
          case "option":
            if (step.approved) return approvedLabel(step,i,p);
            return "Confirm";
          case "dive":
          case "mill02":
          case "revealTop":
          case "essence":
            return "Confirm";
        }
      }
      return own(i);
    }
    case "guard":
      return (
        "Guard +" +
        info(p.hand.find((c) => c.id === m.id)!).guard +
        "K · " +
        hand(m.id)
      );
    case "sentinel":
      return "Perfect guard · " + hand(m.id) + " · Discard " + hand(m.discard);
    case "intercept":
      return (
        "Intercept +" +
        interceptShield(p, p.field[m.slot]!) +
        "K · " +
        own(m.slot)
      );
    case "pass":
      return s.attack?.guards.length ? "Confirm guard" : "No guard";
    case "skip":
      return "Decline / finish";
    case "reveal":
      return "Reveal " + s.phase + " check";
    case "collect":
      return "Collect " + name(s.check);
    case "battle":
      return "Enter battle";
    case "end":
      return "End turn";
    case "ride":
      return "Ride from Ride Deck · Discard " + hand(m.id);
    case "handRide":
      return "Ride " + hand(m.id);
    case "deploy":
    case "dress":
      return "Call " + hand(m.id) + " → " + own(m.slot);
    case "skill":
      return (
        "Use " +
        m.effect +
        " · " +
        (m.slot >= 0
          ? own(m.slot)
          : name((m.slot === -1 ? p.hand : p.drop)[m.target])) +
        (m.payment.length
          ? " · Flip " + m.payment.map((i) => i + 1).join(", ")
          : "") +
        (m.target >= 0 && m.slot >= 0 ? " · Target " + (m.target + 1) : "")
      );
    case "swap":
      return "Swap " + own(m.slot) + " ↔ " + own(m.slot + 3);
    case "power":
    case "stand":
    case "critical":
      return m.kind + " · " + own(m.slot);
    case "heal":
      return "Heal damage " + (m.slot + 1) + " · " + name(p.damage[m.slot]);
    case "drawTrigger":
      return "Draw one";
    case "stride":
      return "Stride · Discard " + m.discard.map(hand).join(", ");
    case "main":
      return "Enter main phase";
    default:
      return m.kind + ("id" in m ? " · " + m.id : "");
  }
}

export function choices(s: State) {
  const pending = s.steps[0],
    moves = legal(s);
  const priority = (m: Move) =>
    ["pass", "skip", "battle", "main"].includes(m.kind)
      ? -1
      : m.kind === "strike" && m.to === 1 && m.boost
        ? -1
        : 0;
  const list = moves
    .map((m, i) => ({ m, i }))
    .sort((a, b) => priority(a.m) - priority(b.m));
  const score = s.attack ? compareBattle(s) : null;
  const heading =
    s.winner !== undefined
      ? seatName(s.winner) + " wins · " + s.reason
      : seatName(actor(s)) + " · " + (pending ? stepTitle(pending) : s.phase);
  return (
    '<h2 aria-live="polite">' +
    esc(heading) +
    "</h2>" +
    (score
      ? '<div class="sb-score">' +
        score.attack +
        "K vs " +
        score.defense +
        "K · ★" +
        score.critical +
        " · " +
        s.attack!.drive +
        " checks" +
        (score.blocked ? " · Perfect guard" : "") +
        "</div>"
      : "") +
    (s.check ? "<p>" + esc(info(s.check).name) + "</p>" : "") +
    '<div class="sb-choices">' +
    list.map(({ m, i }) => button("move:" + i, describe(s, m))).join("") +
    "</div>"
  );
}

export function editor(setup: Setup, s: State, seat: Seat, decks: Deck[]) {
  const p = s.players[seat];
  const select = (id: string, label: string, opts: string) =>
    "<label>" +
    label +
    '<select data-edit="' +
    id +
    '">' +
    opts +
    "</select></label>";
  const locations = piles.flatMap((z) =>
    p[z]
      .map((c, i) => ({
        c,
        label: z === "deck" ? "Top " + (p.deck.length - i) : z + " " + (i + 1),
      }))
      .reverse(),
  );
  const fieldCards = p.field.flatMap((u, i) =>
    u ? [{ c: u, label: slots[i] + (u.rest ? " · Rest" : "") }] : [],
  );
  const current = importList(setup.players[seat].list, "editor");
  return (
    '<div class="sb-scroll"><h2>Edit starting position</h2><p>Tap a card or choose a copy below. Play clears the practice timeline. Cancel retains your last decision.</p>' +
    '<div class="sb-form"><label>Turn<input data-edit="turn" type="number" min="1" max="999" value="' +
    s.turn +
    '"></label>' +
    select(
      "active",
      "Active",
      [0, 1].map((i) => option(i, seatName(i), s.active === i)).join(""),
    ) +
    select(
      "phase",
      "Phase",
      ["ride", "main", "battle"]
        .map((v) => option(v, v, v === s.phase))
        .join(""),
    ) +
    "</div>" +
    '<div class="sb-tools">' +
    button("seat:0", "Edit P1", seat === 0) +
    button("seat:1", "Edit P2", seat === 1) +
    "</div>" +
    select(
      "deck",
      "Replace " + seatName(seat) + " deck",
      option(-1, current.name + " · current") +
        decks.map((d, i) => option(i, d.name)).join(""),
    ) +
    select(
      "source",
      "Physical copy",
      [...fieldCards, ...locations]
        .map(({ c, label }) => option(c.id, label + " · " + info(c).name))
        .join(""),
    ) +
    select(
      "destination",
      "Move to",
      [
        ...slots.map((slot, i) => option("field" + i, slot)),
        ...piles.map((z) => option(z, z === "deck" ? "Deck top" : z)),
      ].join(""),
    ) +
    '<div class="sb-tools">' +
    button("move-card", "Move") +
    button("toggle", "Rest / Stand or Flip") +
    "</div>" +
    "<p>Choose a field unit or damage card to toggle it. Replacing a Persona sends it to Soul. A replaced Ally returns to hand. Move cards to the top in reverse check order.</p></div>" +
    '<div class="sb-tools">' +
    button("apply", "Play setup") +
    button("close", "Cancel") +
    "</div>"
  );
}
