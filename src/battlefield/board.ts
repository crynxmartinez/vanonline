import { type State, type Seat, type Move, actor, names, power, offense } from "../game";
import { type Slide } from "../zones";
import { action, icon, pos, shieldBadge, slots } from "./markup";
import { ui } from "./state";
import { payment } from "../payment";
import { tile, escapeText as esc, short } from "../visuals";
import { stepTitle } from "../abilities";
import { info, number, type Card } from "../cards";
import { battleFocus, slotX, slotY, roleFor, criticalBadge, roleTag } from "../combat-ui";
import { fieldChoice, DiscardDraft, StrideDraft, handGuardLabel, guardLabel } from "../match";
import { interceptShield, unitCritical, unitLines } from "../battle";
import { restrained } from "../expansion-power";
import { badge as mechanic } from "../skill-ui";
import { stepTarget, reviewFieldPick, paymentBadges } from "./dialogs";


export function zoneButtons(s: State) {
  const p = s.players[0];
  const items: [Slide, string, string, number][] = [
    ["G Zone", "gem", "#ffdc87", p.g.length],
    ["Order", "book-open", "#c6a6ff", p.orders.length],
    ["Bind", "link-2", "#ff95ca", p.bound.length + (p.hiddenBind?.length ?? 0)],
    ["Ride Deck", "square-arrow-up", "#43edff", p.ride.length],
    ["Soul", "layers-2", "#58fbd1", p.soul.length],
  ];
  return items
    .map(([name, img, color, count], i) =>
      action(
        "zone:" + name,
        icon(img) +
          `<strong>${name}</strong><em>${count}</em>` +
          icon(i < 3 ? "chevron-right" : "chevron-left"),
        "edge " + (i < 3 ? "left" : "right") + (ui.zone === name ? " open" : ""),
        pos(i < 3 ? 28 : 1980, i < 3 ? 179 + 158 * i : 230 + 190 * (i - 3)) +
          ";--tone:" +
          color,
        name,
      ),
    )
    .join("");
}
export function resources(s: State, id: Seat, moves: Move[]) {
  const p = s.players[id],
    n = p.damage.length;
  const heal = !id && moves.some((m) => m.kind === "heal");
  const paying =
    !id && (ui.phantom?.route === 'flip' || (ui.skillDraft && !ui.skillDraft.needsTarget && ui.skillDraft.cost > 0));
  const step = s.steps[0];
  const effectPay =
    !id &&
    !actor(s) &&
    step?.kind === "effect" &&
    (step.mode === "flip" || step.mode === "counter");
  const batch = effectPay && !ui.train && payment(s);
  const dmg = Array.from({ length: 6 }, (_, i) => {
    const d = p.damage[i];
    if (d && effectPay && moves.some((m) => m.kind === "pick" && m.value === i))
      return action(
        (batch ? "stageDamage:" : "pick:") + i,
        d.up ? tile(d) : "",
        "damageItem payable " +
          (d.up ? (ui.paymentIds.includes(d.id) ? "paid" : "") : "back"),
        "",
        stepTitle(step) + " · damage " + (i + 1),
      );
    if (d && (heal || (paying && d.up))) {
      const on = ui.phantom?.resources.includes(d.id) || ui.skillDraft?.paid.includes(i);
      return action(
        (heal ? "heal:" : "pay:") + i,
        d.up ? tile(d) : "",
        "damageItem payable " + (!d.up ? "back " : "") + (on ? "paid" : ""),
        "",
        (heal ? "Heal" : on ? "Deselect" : "Pay") +
          " damage " +
          (i + 1) +
          (d.up ? " " + info(d).name : " face down"),
      );
    }
    return `<span class="damageItem ${!d ? "empty" : d.up ? "" : "back"}">${d?.up ? tile(d) : ""}</span>`;
  }).join("");
  const summary = `<strong>DMG &nbsp;${n}/6 &nbsp; <span>↑ ${p.damage.filter((c) => c.up).length}</span></strong>`;
  const position = pos(292, id ? 12 : 428);
  return (
    (heal || paying || effectPay
      ? `<div class="damage side0" style="${position}">${summary + dmg}</div>`
      : action(
          "zone:Damage",
          summary + dmg,
          "damage side" + id,
          position,
          names[id] + " damage",
          id,
        )) +
    ["Deck", "Drop"]
      .map((z, j) => {
        const drop = p.drop.at(-1);
        return action(
          "zone:" + z,
          `<div class="stack ${j ? (drop ? "" : "empty") : "back"}">${j && drop ? tile(drop) : ""}<em>${j ? p.drop.length : p.deck.length}</em></div>${z}`,
          "pile side" + id,
          pos(1688, id ? 255 - j * 160 : 435 + j * 165),
          names[id] + " " + z,
          id,
        );
      })
      .join("")
  );
}
export function formation(
  s: State,
  id: Seat,
  moves: Move[],
  focus: ReturnType<typeof battleFocus>,
) {
  const p = s.players[id];
  return p.field
    .map((u, i) => {
      const x = slotX(i),
        y = slotY(id, i);
      const pick = ui.selected === "unit:" + id + ":" + i;
      const direct = fieldChoice(moves, id, i);
      const intercept =
        u && direct?.kind === "intercept"
          ? "+" + number(interceptShield(p, u))
          : undefined;
      const pendingTarget = stepTarget(s, moves, id, i);
      const target = ui.phantom ? !id && ui.phantom.eligible('ally', i) : ui.skillDraft
        ? ui.skillDraft.accepts(id, i)
        : !!pendingTarget ||
          !!direct ||
          moves.some(
            (m) =>
              (m.kind === "deploy" &&
                !id &&
                m.slot === i &&
                ui.selected === "hand:" + m.id) ||
              (m.kind === "strike" &&
                id === 1 &&
                ui.selected === "unit:0:" + m.from &&
                m.to === i),
          );
      const combat = roleFor(focus, id === s.active, i);
      const candidate = target && id !== s.active && focus?.preview && !combat;
      const label = u ? info(u).name : "empty";
      const role = i === 1 ? "Persona" : "Ally";
      const focused = (pick && reviewFieldPick(s) && pendingTarget) || (ui.skillDraft?.side === id && ui.skillDraft.target === i) || (!id && u && ui.phantom?.allies.includes(u.id));
      const current = s.steps[0];
      const operation = current?.kind === "effect" ? current.approved?.op : undefined;
      const specific = current?.kind==="effect" && operation==="enemy"
        ? current.key===3013 ? "Soul" : [3010,3026].includes(current.key) ? "Choose" : "Retire"
        : operation ? ({
        rest: "Rest", restEnemy: "Rest", forceRide: "Ride", allySoul: "Soul",
        relocate: "Move", moveFront: "Move", moveBack: "Move", shift: "Move",
      } as Record<string,string>)[operation] : undefined;
      const hint = target
        ? ui.phantom ? 'Retire' : pendingTarget
          ? s.steps[0].kind === "effect"
            ? specific ?? ((
                {
                  circle: u ? "Replace" : "Call",
                  material02: "Soul",
                  grant: "Power",
                  enemy: "Retire",
                  dive: "Soul",
                  sacrifice: "Retire",
                  bounce: "Return",
                } as Record<string, string>
              )[s.steps[0].mode] ?? s.steps[0].mode)
            : s.steps[0].kind === "vortex"
              ? "Retire"
              : s.steps[0].kind === "material"
                ? "Soul"
                : s.steps[0].kind === "inspire"
                  ? "+2K"
                  : u
                    ? "Replace"
                    : "Call"
          : direct
            ? (
                {
                  power: "+5K",
                  critical: "+1 ★",
                  stand: i === 1 ? "No stand" : "Stand",
                  intercept: "Intercept",
                } as Record<string, string>
              )[direct.kind]
            : ui.skillDraft
              ? id
                ? "Retire"
                : "Call"
              : ""
        : "";
      const critical = unitCritical(s, id, i);
      const active =
        u &&
        (u.blaze
            ? "BLAZE"
            : u.under?.length
              ? "DRESS"
              : i === 1 && p.mate && !p.heart
                ? "LEGION"
                : "");
      const livePower = u ? power(s, id, i) : 0;
      const area = action(
        `unit:${id}:${i}`,
        (u
          ? `<span class="physical ${u.rest ? "rest" : ""}">${intercept ? tile(u, "guard") : tile(u, "field", { power: livePower, critical })}</span>${intercept ? "<strong>" + shieldBadge(intercept) + "</strong>" : ""}${active ? "<small>" + active + "</small>" : ""}<em>${i === 1 ? "P" : "A"}</em>`
          : i === 1
            ? "P"
            : "A") +
          criticalBadge(critical) +
          roleTag(combat, focus?.possible) +
          (hint
            ? `<b class="targetLabel">${focused ? "✓ " : ""}${hint}</b>`
            : ""),
        `unit side${id} ${i === 1 ? "lead" : ""} ${pick || focused ? "pick" : ""} ${target ? "target" : ""} ${combat} ${candidate ? "candidate" : ""}`,
        pos(x, y),
        `${names[id]} ${role} ${i >= 3 ? "back" : "front"} ${(i % 3) + 1} ${label}${u && !intercept ? " " + number(livePower) + " Power" : ""}${critical >= 2 ? " Critical " + critical : ""} ${combat} ${focused ? "Selected " : ""}${hint}${intercept ? " " + intercept + " shield" : ""}`,
      );
      return (
        area +
        (u && (unitLines(s, id, i).length > 1 || critical >= 2 || u.frozen || restrained(p, i))
          ? action("buff:" + id + ":" + i, u.frozen || restrained(p, i) ? "⛓" : "Σ",
              "buffInfo", pos(x - 111, y + 44), "Inspect " + info(u).name + " modifiers")
          : "") +
        (i === 1
          ? action(
              "zone:Soul",
              icon("layers-2") + p.soul.length,
              "soul side" + id,
              pos(x + 67, y + 30),
              names[id] + " Soul",
              id,
            )
          : "")
      );
    })
    .join("");
}
export function discardHand(hand: Card[], draft: DiscardDraft | StrideDraft) {
  return `<div class="handStrip discardHand" role="group" aria-label="Choose one card to discard">${hand
    .map((c) => {
      const pick =
        draft instanceof StrideDraft
          ? draft.selected.has(c.id)
          : draft.selected === c.id;
      return `<button data-action="hand:${c.id}" class="handCard ${pick ? "chosen" : ""}" aria-pressed="${pick}" aria-label="${info(c).name} in hand" ${draft.accepts(c.id) ? "" : "disabled"}>${tile(c)}</button>`;
    })
    .join("")}</div>`;
}
export function hand(s: State, moves: Move[]) {
  if (ui.strideDraft) return discardHand(s.players[0].hand, ui.strideDraft);
  if (ui.discard) return discardHand(s.players[0].hand, ui.discard.draft);
  const h = s.players[0].hand;
  if (ui.phantom?.route === "copy") {
    const draft = ui.phantom;
    return '<div class="handStrip discardHand">' + h.map((c,i) =>
      draft.eligible("copy",i)
        ? action("hand:" + c.id, tile(c),
          "handCard" + (draft.resources.includes(c.id) ? " pick" : ""))
        : '<button disabled class="handCard">' + tile(c) + "</button>").join("") + "</div>";
  }
  const step = s.steps[0];
  if (
    !actor(s) &&
    step?.kind === "effect" &&
    ["discard", "return", "handSoul", "handCall"].includes(step.mode)
  )
    return (
      '<div class="handStrip discardHand">' +
      h
        .map((c, i) =>
          moves.some((m) => m.kind === "pick" && m.value === i)
            ? action(
                "pick:" + i,
                tile(c),
                "handCard",
                "",
                esc(info(c).name),
              )
            : '<button disabled class="handCard">' + tile(c) + "</button>",
        )
        .join("") +
      "</div>"
    );
  if (s.phase === "guard" && actor(s) === 0) {
    return `<div class="handStrip guardHand" role="group" aria-label="Guard from hand">${h
      .map((c) => {
        const value = handGuardLabel(c, moves);
        const description = value ? value + " shield" : "Cannot guard";
        return `<button class="handCard" data-action="hand:${c.id}" aria-label="${info(c).name} in hand · ${description}" ${value ? "" : "disabled"}>${tile(c, "guard")}${shieldBadge(value ?? "—")}</button>`;
      })
      .join("")}</div>`;
  }
  // A large fan leaves only a few pixels of each card exposed on a phone.
  if (h.length > 7) {
    const cards = h.map((c) => action(
      "hand:" + c.id,
      tile(c),
      "handCard" + (ui.selected === "hand:" + c.id ? " pick" : ""),
      "",
      info(c).name + " in hand",
    ));
    return '<div class="handStrip wideHand" role="group" aria-label="Hand · scroll for more cards">' + cards.join("") + "</div>";
  }
  const gap = Math.min(162, 830 / Math.max(h.length - 1, 1));
  return h
    .map((c, i) => {
      const a = i - (h.length - 1) / 2;
      return action(
        "hand:" + c.id,
        tile(c),
        "handCard " + (ui.selected === "hand:" + c.id ? "pick" : ""),
        `left:${(976 + a * gap) / 21.6}%;--fan-top:${80.75 + Math.abs(a) * 0.14}%;--fan-angle:${a * 1.12}deg`,
        info(c).name + " in hand",
      );
    })
    .join("");
}
export function label(s: State, m: Move) {
  const [p, q] = s.players;
  const hand = (id: string) => info(p.hand.find((c) => c.id === id)!).name;
  const piece = (i: number) => slots[i] + " · " + short(p.field[i]!);
  switch (m.kind) {
    case "dress":
      return "overDress · " + hand(m.id) + " on " + piece(m.slot);
    case "divine":
      return (
        "Divine · bind " +
        short(p.drop.find((c) => c.id === m.id)!) +
        " for +5K"
      );
    case "gGuard":
      return (
        "G Guardian #" +
        (p.g.findIndex((g) => g.id === m.guardian) + 1) +
        " " +
        guardLabel(p.g.find((g) => g.id === m.guardian)!) +
        " · discard " +
        hand(m.id)
      );
    case "blitz":
      return (
        "Blitz · " +
        hand(m.id) +
        " " +
        guardLabel(p.hand.find((c) => c.id === m.id)!)
      );
    case "order":
      return "Set Order · " + hand(m.id);
    case "legion":
      return "Legion · return 4 from Drop";
    case "limit":
      return (
        "LB · " +
        mechanic("Flip", 1) +
        " · Damage card " +
        (p.damage.findIndex((c) => c.id === m.id) + 1) +
        " for +2K"
      );
    case "generation":
      return (
        "GB8 · Turn face up · G card " +
        (p.g.findIndex((g) => g.id === m.id) + 1) +
        " for +5K"
      );
    case "handRide":
      return "Ride " + hand(m.id);
    case "guard":
      return (
        hand(m.id) +
        " · " +
        guardLabel(p.hand.find((c) => c.id === m.id)!) +
        " shield"
      );
    case "intercept":
      return (
        "Intercept · " +
        piece(m.slot) +
        " +" +
        number(interceptShield(p, p.field[m.slot]!, s.attack?.boost))
      );
    case "sentinel":
      return hand(m.id) + " · Perfect guard";
    case "deploy":
      return (
        "Call · " +
        slots[m.slot] +
        (p.field[m.slot] ? " replacing " + short(p.field[m.slot]!) : "")
      );
    case "swap":
      return "Swap front and back · " + slots[m.slot];
    case "skill":
      if (m.effect==="approved" && m.slot===1 && p.field[1]?.key===3013) return m.target===-2?"Move opposing Allies to Soul":"Look at deck";
      if (m.effect === "approved" || m.effect === "activate")
        return (
          "Use " +
          short(
            m.slot === -2
              ? p.drop[m.target]
              : m.slot === -1
                ? p.hand[m.target]
                : p.field[m.slot]!,
          ) +
          " skill"
        );
      return (
        (
          {
            mill: "Move Guiding Zombie to Soul · Send three to Drop",
            rally: mechanic("Flip", 1) + " · Power +3,000 this turn",
            restore:
              paymentBadges(m) +
              " · Soul slots " +
              m.soul
                ?.map((id) => p.soul.findIndex((c) => c.id === id) + 1)
                .join(", ") +
              " · " +
              mechanic("Counter Flip", "all"),
            exchange: "Return Gancelot · search for Blaster Blade",
            scout: mechanic("Rest") + " Barcgal · Search for Llew or Flogal",
            insight: "Essence 1 · Inspect, draw and gain +3,000",
            supply: "Move to Soul · Draw 1",
            ignite: p.roundTwo ? "Vent 1 · Power +5,000" : "Ignite",
            bladeCall: "Call Blaster Blade · +3,000",
            recruit: "Call grade 2 or lower",
          } as Record<string, string>
        )[m.effect] ?? m.effect
      );
    case "strike":
      return (
        (m.boost ? "Boost" : "Solo") +
        " · " +
        offense(s, m.from, m.boost, m.to) +
        "K → " +
        short(q.field[m.to]!)
      );
    default:
      return m.kind;
  }
}
export function promptBar(prompt: string, detail: string, buttons = "") {
  return `<div class="controls">${action("zone:Fight log", icon("scroll-text") + " Log", "logButton")}<div class="actionBox resolving" role="status"><small>${detail}</small><strong>${prompt}</strong>${buttons}</div></div>`;
}
