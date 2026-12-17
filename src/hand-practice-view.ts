import { stepTitle } from "./abilities";
import { compareBattle } from "./battle";
import { info, type Card } from "./cards";
import { power, type Move, type Seat, type State } from "./game";
import type { HandPractice } from "./hand-practice";
import { describe } from "./sandbox-view";
import { escapeText as esc, short } from "./visuals";

function action(i: number, label: string) {
  return `<button type="button" class="key" data-ui="handPractice:${i}">${esc(label)}</button>`;
}

function label(s: State, m: Move) {
  const step = s.steps[0], p = s.players[0];
  if (m.kind === "pick" && step.kind === "effect") {
    // A normal deck search offers names, never distance from the top.
    if (step.mode === "library") return info(p.deck[m.value]).name;
    if (step.mode === "peek" && p.deck.length)
      return describe(s, m) + " · " + info(p.deck.at(-1)!).name;
    if (step.mode === "search02" || step.mode === "drop02")
      return info({ key: m.value }).name;
  }
  if (m.kind === "gGuard")
    return "G guard · " + short(p.g.find(c => c.id === m.guardian)!) +
      " · Discard " + short(p.hand.find(c => c.id === m.id)!);
  if (m.kind === "generation" || m.kind === "limit" || m.kind === "divine" ||
      m.kind === "blitz" || m.kind === "order") {
    const pile = m.kind === "generation" ? p.g : m.kind === "limit" ? p.damage :
      m.kind === "divine" ? p.drop : p.hand;
    return m.kind + " · " + short(pile.find(c => c.id === m.id)!);
  }
  return describe(s, m);
}

function actions(s: State, moves: Move[]) {
  const primary: string[] = [], other: string[] = [];
  const groups = new Map<string, string[]>();
  const search = s.steps[0]?.kind === "effect" && s.steps[0].mode === "library";
  const choices = moves.map((move, i) => ({ move, i, text: label(s, move) }));
  if (search) choices.sort((a, b) => a.text.localeCompare(b.text));
  for (const { move, i, text } of choices) {
    const button = action(i, text);
    if (["main", "battle", "end", "pass", "skip"].includes(move.kind)) primary.push(button);
    else if (move.kind === "deploy" || move.kind === "sentinel") {
      const index = s.players[0].hand.findIndex(c => c.id === move.id);
      const title = (move.kind === "deploy" ? "Call" : "Perfect guard") +
        " · H" + (index + 1) + " " + short(s.players[0].hand[index]);
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title)!.push(button);
    } else other.push(button);
  }
  return `<div class="labActions">${primary.join("")}${other.join("")}</div>` +
    [...groups].map(([title, buttons]) =>
      `<details class="labRelations"><summary>${esc(title)}</summary><div class="labActions">${buttons.join("")}</div></details>`
    ).join("");
}

const positions = ["Left", "Persona", "Right", "Rear left", "Rear center", "Rear right"];
function field(s: State, seat: Seat) {
  const p = s.players[seat];
  const units = p.field.map((u, i) => u &&
    positions[i] + " · " + short(u) + " " + power(s, seat, i) + "K" + (u.rest ? " (Rest)" : "")
  ).filter(Boolean).join(" / ");
  return `<b>${seat ? "Opponent" : "You"} · Damage ${p.damage.length}/6 · Hand ${p.hand.length}</b>
    <small>${esc(units)}</small>`;
}

function status(s: State) {
  const a = s.attack;
  if (!a) return "";
  const hit = s.players[s.active].field[a.from] && s.players[1 - s.active].field[a.to];
  if (!hit) return "";
  const battle = compareBattle(s);
  return `<p>${positions[a.from]} → ${positions[a.to]} · ${battle.attack}K vs ${battle.defense}K ·
    Critical ${battle.critical} · ${battle.blocked ? "Perfect guard" : a.drive + " drive checks left"}</p>`;
}

export function practiceView(game: HandPractice, seed: number) {
  const s = game.state, p = s.players[0], step = s.steps[0];
  const cards = (pile: Card[]) => pile.map(c => esc(info(c).name)).join(" · ") || "Empty";
  const heading = s.phase === "over" ? (s.winner === 0 ? "Victory" : "Defeat") + " · " + s.reason
    : game.checkpoint ? "Three turns complete"
    : (s.active ? "Opponent’s turn " : "Your turn ") + Math.ceil(s.turn / 2) + " · " +
      (step ? stepTitle(step) : s.phase);
  return `<div class="labHand">
    <div class="labActions"><strong role="status">${esc(heading)}</strong>
      ${game.canUndo ? action(-2, "Undo") : ""}
      <button class="key" data-ui="resetHand">Reset</button><button class="key" data-ui="newHand">New hand</button></div>
    <small>Practice only · Seed ${seed} · Adaptive AI · No saved results</small>
    <div class="labReport">${field(s, 1)}${field(s, 0)}
      <small>Flip available ${p.damage.filter(c => c.up).length} · Soul ${p.soul.length} · Deck ${p.deck.length}</small>
      ${status(s)}${s.check ? "<b>Check · " + esc(info(s.check).name) + "</b>" : ""}
    </div>
    ${game.checkpoint ? action(-3, "Continue full practice match") : ""}
    <details class="labRelations"><summary>Your hand, Ride Deck, Soul and Drop</summary>
      <small>Hand · ${p.hand.map((c, i) => "H" + (i + 1) + " " + esc(info(c).name)).join(" · ") || "Empty"}</small>
      <small>Ride · ${cards(p.ride)}</small><small>Soul · ${cards(p.soul)}</small><small>Drop · ${cards(p.drop)}</small></details>
    ${actions(s, game.moves)}
  </div>`;
}
