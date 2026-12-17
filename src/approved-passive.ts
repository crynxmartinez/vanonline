import { approvedHook } from "./approved";
import { handChimera } from "./approved-passive-power";
import { grant, power } from "./battle";
import { canFlip, type Effect, type Mode } from "./bt01";
import { info, isOrder, type Card } from "./cards";
import { named, occupied } from "./expansion-power";
import {
  shuffle,
  type Move,
  type Player,
  type Seat,
  type State,
  type Unit,
} from "./game";

export function protectedAlly(p: Player, slot: number) {
  return !!p.field[slot]?.approvedData?.mandalaProtected;
}
export function retirementTarget(p: Player, slot: number) {
  return (
    !!p.field[slot] &&
    (!p.personaSet ||
      (!protectedAlly(p, slot) &&
        (p.field[slot]!.key !== 6011 || p.hand.length < 4)))
  );
}
const opponent = (id: Seat): Seat => (id === 0 ? 1 : 0);
const plain = (c: Card): Card => ({ key: c.key, id: c.id });
const alsoMandala = (u: Unit) => u.key === 5001 || !!u.approvedData?.mandala;
const shareName = (u: Unit, v: Unit) =>
  info(u).name === info(v).name || (alsoMandala(u) && alsoMandala(v));
const sameName = (p: Player) =>
  p.field.some(
    (u, i) => u && p.field.some((v, j) => v && j > i && shareName(u, v)),
  );
// Tachikaze also contains human warriors and non-dinosaur beasts.
const dinosaurs = new Set([
  33, 34, 66, 67, 2034, 2035, 2069, 2070, 3004, 3017, 3033, 3034, 3059, 3060,
  3061,
]);
export function dinosaur(c: Card) {
  return dinosaurs.has(c.key);
}

export function approvedIntercept(s: State, slot: number) {
  const a = s.attack!,
    p = s.players[1 - s.active],
    q = s.players[s.active],
    u = p.field[slot];
  if (
    !u ||
    slot === 1 ||
    slot === a.to ||
    (info(u).grade !== 2 &&
      !(
        slot >= 3 &&
        p.supportSet &&
        u.key === 5057 &&
        u.approvedData?.guardianBonus
      )) ||
    q.field[1]?.key === 2006 ||
    q.field[a.from]?.key === 6008 ||
    a.approvedData?.noIntercept
  )
    return false;
  if (slot < 3) return true;
  switch (u.key) {
    case 2056:
      return p.field[slot - 3]?.key === 2;
    case 4023:
      return occupied(p).length >= 4;
    case 5044:
      return (
        sameName(p) ||
        (!!p.supportSet &&
          new Set(
            occupied(p).flatMap((j) => {
              const card = info(p.field[j]!);
              return card.grade === 0 ? [card.name] : [];
            }),
          ).size >= 2)
      );
    case 5057:
      return !!p.supportSet && !!u.approvedData?.guardianBonus;
    default:
      return false;
  }
}
// A hand-guard payment must leave a legal completion for MUSASHI.
// Interceptors and Soul / G guards never count toward this hand-only minimum.
export function approvedGuardLegal(s: State, c: Card, discard?: Card) {
  const a = s.attack!,
    data = a.approvedData,
    q = s.players[s.active],
    p = s.players[1 - s.active];
  const legal = (g: Card) =>
    !isOrder(g) &&
    !(q.field[a.from]?.key === 2017 && info(g).grade === 0) &&
    !((data?.blockG2 || data?.noHighGuard) && info(g).grade >= 2);
  return (
    legal(c) &&
    (!data?.pairGuard ||
      !!data.handGuards ||
      p.hand.some((g) => g.id !== c.id && g.id !== discard?.id && legal(g)))
  );
}
export function approvedPassLegal(s: State) {
  const data = s.attack!.approvedData;
  return !data?.pairGuard || data.handGuards !== 1;
}

export function interceptBonus(p: Player, c: Card, boosted?: boolean) {
  switch (c.key) {
    case 21:
      return p.supportSet &&
        occupied(p).filter((i) => p.field[i]?.id !== c.id).length >= 4
        ? 5
        : 0;
    case 5057:
      return p.supportSet && (c as Unit).approvedData?.guardianBonus ? 5 : 0;
    case 2041:
    case 2049:
    case 2056:
    case 2065:
    case 5044:
    case 7020:
      return 5;
    case 2060:
      return boosted === false ? 10 : 5;
    case 2071:
      return p.field[1]?.rest ? 10 : 5;
    case 4023:
      return occupied(p).filter((i) => p.field[i]?.id !== c.id).length >= 3
        ? 5
        : 0;
    case 4044:
      return named(p.field[1], "Blaster") ? 10 : 5;
    default:
      return 0;
  }
}

function shieldBonus(s: State, c: Card, n: number) {
  const a = s.attack!;
  if (!n) return;
  a.shield += n;
  const table = (a.shieldBonuses ??= {});
  table[c.id] = (table[c.id] ?? 0) + n;
}

// Only deterministic shield values belong to the editable draft.
// Costs, deck inspection and field movement wait until the player commits.
export function approvedGuard(s: State, c: Card, intercept: boolean) {
  const a = s.attack!,
    seat = opponent(s.active),
    p = s.players[seat],
    q = s.players[s.active];
  const data = (a.approvedData ??= {});
  if (!intercept) data.handGuards = (data.handGuards ?? 0) + 1;
  a.shield += info(c).guard;
  if (intercept) shieldBonus(s, c, interceptBonus(p, c, a.boost));
  const allies = occupied(p);
  if (
    p.supportSet &&
    intercept &&
    (([2065, 4044].includes(c.key) && !allies.length) ||
      c.key === 2071 ||
      (c.key === 2060 && p.damage.length === 5))
  ) {
    (data.mayEnterSoul ??= []).push(c.id);
  }
  let boosted = false;
  switch (c.key) {
    case 47:
      boosted = a.to === 1 && allies.length >= 4;
      break;
    case 67:
      boosted = dinosaur(p.field[1]!);
      break;
    case 2047:
      boosted = !p.field[0] || !p.field[2];
      break;
    case 3074:
      boosted = p.soul.length >= 6;
      break;
    case 4053:
      boosted = allies.length <= 1;
      break;
    case 4061:
      boosted = a.to === 1 && power(s, seat, 1) >= 14;
      break;
    case 5054:
      boosted = sameName(p);
      break;
    case 5061:
      boosted = allies.some((i) => shareName(p.field[i]!, p.field[1]!));
      break;
    case 5078:
      boosted = p.soul.length + p.damage.length >= 10;
      break;
    case 6007:
      if (a.from === 1 && info(q.field[1]!).grade <= 2) a.blocked = true;
      break;
    case 6018:
      boosted = p.field.some((u) => u?.rest && named(u, "Raizer"));
      break;
    case 7031:
      boosted = allies.some((i) => p.field[i]!.key === 7032);
      break;
  }
  if (boosted) shieldBonus(s, c, 5);
}

function decision(
  seat: Seat,
  c: Card,
  op: string,
  label: string,
  mode: Mode,
  optional = false,
  remaining = 1,
): Effect {
  return {
    kind: "effect",
    seat,
    key: c.key,
    source: plain(c),
    mode,
    remaining,
    optional,
    approved: { op: "guard." + op, label },
  };
}

export function approvedDeclare(s: State) {
  const p = s.players[s.active],
    a = s.attack!,
    source = p.field[a.from]!;
  const booster = a.boost && p.field[a.from + 3];
  if (p.supportSet && booster && booster.key === 3052 && handChimera(source))
    s.steps.push(
      decision(
        s.active,
        booster,
        "bicorn",
        "Power +5,000 for boosting a Chimera called from hand",
        "option",
        true,
      ),
    );
  if (source.key === 3021 && !source.approvedData?.personaChosen)
    s.steps.push(
      decision(s.active, source, "saraqael", "Vent 1 to attack", "vent"),
    );
}
export function approvedGuardStart(s: State) {
  const seat = opponent(s.active),
    p = s.players[seat];
  const boss = p.field[1]!;
  if (p.personaSet && s.attack!.to === 1) {
    if (
      boss.key === 6006 &&
      !occupied(p).length &&
      p.soul.length >= 2 &&
      !p.usedSkills?.includes(boss.id + "/6006.AUTO.2")
    )
      s.steps.push(
        decision(
          seat,
          boss,
          "imperial",
          "Vent for Persona defense",
          "vent",
          true,
          2,
        ),
      );
    if (
      boss.key === 5001 &&
      canFlip(p, 1) &&
      !p.usedSkills?.includes(boss.id + "/5001.AUTO.1") &&
      (p.hand.some((c) => c.key === 5001) ||
        occupied(p).some((i) => alsoMandala(p.field[i]!)))
    )
      s.steps.push(
        decision(
          seat,
          boss,
          "mandala",
          "Reduce attacking Power by 10,000",
          "flip",
          true,
        ),
      );
  }
  if (p.hand.length > 1) return;
  for (const c of p.soul) {
    if (c.key !== 6025) continue;
    if (p.hand.length === 0)
      s.steps.push(
        decision(seat, c, "pigeon", "Call to Guardian circle", "option", true),
      );
    else if (canFlip(p, 1))
      s.steps.push(
        decision(seat, c, "pigeon", "Flip 1 to guard from Soul", "flip", true),
      );
  }
}
const elfToken = (c: Card) => c.id + "/2057.AUTO.0";
const restingTargets = (p: Player, key: number) =>
  occupied(p).filter(
    (i) => i >= 3 && (key !== 4069 || info(p.field[i]!).grade <= 1),
  );

export function approvedBeforePass(s: State) {
  const a = s.attack!,
    seat = opponent(s.active),
    p = s.players[seat],
    q = s.players[s.active];
  const booster = a.boost ? q.field[a.from + 3] : null;
  const elfVent = q.supportSet && a.to !== 1 && q.soul.length > 0;
  if (
    booster?.key === 2057 &&
    a.guards.some((c) => info(c).sentinel) &&
    (canFlip(q, 1) || elfVent) &&
    !q.usedSkills?.includes(elfToken(booster))
  )
    s.steps.push(
      elfVent && canFlip(q, 1)
        ? decision(
            s.active,
            booster,
            "elfCost",
            "Choose a cost to draw a card",
            "option",
            true,
          )
        : decision(
            s.active,
            booster,
            "elf",
            elfVent ? "Vent 1 to draw a card" : "Flip 1 to draw a card",
            elfVent ? "vent" : "flip",
            true,
          ),
    );
  for (const c of a.guards) {
    const intercept = a.intercepts?.includes(c.id);
    const ask = (op: string, label: string, mode: Mode, optional = false) =>
      s.steps.push(decision(seat, c, op, label, mode, optional));
    switch (c.key) {
      case 53:
        if (p.damage.length && !canFlip(p, 1) && p.soul.length)
          ask("genjo", "Vent 1 to Counter Flip 1", "vent", true);
        break;
      case 58:
      case 2065:
        if ((c.key === 58 || intercept) && p.deck.length)
          ask("look", "Put the top card on the top or bottom", "peek");
        break;
      case 70:
        if (p.hand.length < q.hand.length && canFlip(p, 1))
          ask("hagakure", "Flip 1 for an opposing discard", "flip", true);
        break;
      case 2026:
        ask(
          "chappie",
          "Send up to one unit to Drop, then shuffle",
          "library",
          true,
        );
        break;
      case 2049:
        if (intercept && p.deck.length >= 2)
          ask("skeleton", "Send the top two cards to Drop", "mill02", true);
        break;
      case 4035:
      case 4069:
        if (restingTargets(q, c.key).length)
          ask("rest", "Rest an opposing back row Ally", "enemy");
        break;
      case 6007:
        if (a.from === 1 && info(q.field[1]!).grade >= 3 && p.hand.length)
          ask("mist", "Discard for Shield +10,000", "discard", true);
        break;
      case 6013:
        if (canFlip(p, 1))
          ask("griffin", "Flip 1 for Shield +5,000", "flip", true);
        break;
      case 7020:
        if (
          intercept &&
          occupied(p).length >= 3 &&
          occupied(p).some((i) => p.field[i]!.rest)
        )
          ask("izumi", "Return a Rested Ally to hand", "bounce", true);
        break;
    }
  }
}

function soul(s: State, seat: Seat, c: Card) {
  s.players[seat].soul.push(plain(c));
  approvedHook(s, "soul", seat, -1, c);
}
function essence(s: State, seat: Seat, n: number) {
  const gained: Card[] = [];
  const p = s.players[seat];
  for (let i = 0; i < n && p.deck.length; i++) {
    const c = p.deck.pop()!;
    gained.push(c);
    p.soul.push(c);
    approvedHook(s, "essence", seat, -1, c);
  }
  if (gained.length) s.log.push("Essence " + gained.length + ".");
  return gained;
}
function returnable(p: Player, key: number) {
  return p.drop.flatMap((c, i) =>
    (key === 3062 ? dinosaur(c) : info(c).grade === (key === 76 ? 3 : 0))
      ? [i]
      : [],
  );
}

export function approvedClose(s: State) {
  const a = s.attack!,
    seat = opponent(s.active),
    p = s.players[seat],
    q = s.players[s.active];
  for (const c of a.guards) {
    if (info(c).mechanic === "guardian") {
      p.g.push({ ...plain(c), up: true });
      continue;
    }
    if (
      [73, 76, 2078, 3048].includes(c.key) ||
      (c.key === 2041 && a.intercepts?.includes(c.id))
    ) {
      soul(s, seat, c);
      if (
        p.supportSet &&
        c.key === 2041 &&
        p.soul.length === 6 &&
        p.deck.length
      )
        s.steps.push(
          decision(
            seat,
            c,
            "look",
            "Put the top card on the top or bottom",
            "peek",
          ),
        );
      s.log.push(info(c).name + " moved to Soul.");
    } else p.drop.push(plain(c));
  }
  for (const c of a.guards) {
    const ask = (
      op: string,
      label: string,
      mode: Mode,
      optional = true,
      n = 1,
    ) => s.steps.push(decision(seat, c, op, label, mode, optional, n));
    if (a.approvedData?.mayEnterSoul?.includes(c.id))
      ask("clara", "Move this Guardian to Soul", "option");
    switch (c.key) {
      case 65:
        ask("clara", "Move this Guardian to Soul", "option");
        break;
      case 73:
        if (p.soul.length >= 6) essence(s, seat, 1);
        break;
      case 76:
      case 2054:
      case 3062:
        if (returnable(p, c.key).length)
          ask(
            "bottom",
            "Put a card from Drop on the bottom of your deck",
            "drop02",
            true,
            c.key === 76 ? 1 : 2,
          );
        break;
      case 2078:
        if (restingTargets(q, c.key).length)
          ask("rest", "Rest an opposing back row Ally", "enemy", false);
        break;
      case 3048:
        if (p.damage.length === 5) essence(s, seat, 1);
        break;
      case 3055:
        if (p.hand.length)
          ask("candy", "Put a hand card into Soul", "handSoul");
        break;
      case 5078:
      case 5080:
        if (p.deck.length)
          ask(
            "essence",
            p.supportSet ? "Choose how to fill your Soul" : "Essence 2",
            "option",
          );
        break;
    }
  }
}

export function choices(s: State, e: Effect): Move[] {
  const p = s.players[e.seat],
    q = s.players[1 - e.seat];
  const op = e.approved!.op;
  if (op === "guard.bottom") {
    const seen = new Set<number>();
    const cards: Move[] = returnable(p, e.key).map((i) => {
      const c = p.drop[i];
      const copy = seen.has(c.key);
      seen.add(c.key);
      return { kind: "pick", value: c.key, ...(copy ? { copy: c.id } : {}) };
    });
    return [...cards, { kind: "skip" }];
  }
  let values: number[] = [];
  switch (e.mode) {
    case "flip":
    case "counter":
      if (op === "guard.hagakure" && p.hand.length >= q.hand.length) break;
      if (op === "guard.pigeon" && !p.soul.some((c) => c.id === e.source?.id))
        break;
      values = p.damage.flatMap((c, i) =>
        c.up === (e.mode === "flip") ? [i] : [],
      );
      break;
    case "vent":
      if (op !== "guard.genjo" || !canFlip(p, 1))
        values = p.soul.map((_, i) => i);
      break;
    case "discard":
    case "handSoul":
      values = p.hand.flatMap((c, i) =>
        op !== "guard.mandalaDiscard" || c.key === 5001 ? [i] : [],
      );
      break;
    case "material02":
      values = occupied(p).filter((i) => alsoMandala(p.field[i]!));
      break;
    case "library":
      values = p.deck.flatMap((c, i) => (isOrder(c) ? [] : [i]));
      break;
    case "soulPick":
      values = p.soul.flatMap((c, i) =>
        !info(c).trigger && !isOrder(c) && c.id !== e.approved!.exclude
          ? [i]
          : [],
      );
      break;
    case "bounce":
      values = occupied(p).filter((i) => p.field[i]!.rest);
      break;
    case "enemy":
      values = restingTargets(q, e.key).filter((i) => !protectedAlly(q, i));
      break;
    case "peek":
      if (p.deck.length) values = [0, 1];
      break;
    case "mill02":
      if (p.deck.length >= 2) values = [1];
      break;
    case "grant":
      if (op === "guard.silence")
        values = occupied(p).filter((i) => p.field[i]!.key === 5057);
      break;
    case "option":
      if (op === "guard.elfCost" || op === "guard.griffinCost") {
        values = op === "guard.griffinCost" && !p.hand.length ? [1] : [0, 1];
        break;
      }
      if (op === "guard.essence" && p.supportSet) {
        if (p.deck.length) values.push(0);
        if (p.deck.length >= 2) values.push(1);
        break;
      }
      if (op === "guard.bearLook") {
        if (p.deck.length >= 2) values = [0, 1];
        break;
      }
      if (op === "guard.mandalaPay") {
        if (p.hand.some((c) => c.key === 5001)) values.push(0);
        if (occupied(p).some((i) => alsoMandala(p.field[i]!))) values.push(1);
        break;
      }
      if (op !== "guard.pigeon" || p.soul.some((c) => c.id === e.source?.id))
        values = [0];
      break;
  }
  const moves: Move[] = values.map((value) => ({ kind: "pick", value }));
  if (e.optional || !moves.length) moves.push({ kind: "skip" });
  return moves;
}

export function label(e: Effect, value: number, _p: Player) {
  if (e.approved?.op === "guard.elfCost") return value ? "Vent 1" : "Flip 1";
  if (e.approved?.op === "guard.griffinCost")
    return value ? "Vent 2" : "Discard a card";
  if (e.approved?.op === "guard.essence" && _p.supportSet)
    return !value
      ? "Essence 2"
      : e.key === 5078
        ? "Essence 1, then look at the top card"
        : "Look at two, put one into Soul";
  if (e.approved?.op === "guard.bearLook")
    return (
      "Soul · " +
      info(_p.deck.at(-1 - value)!).name +
      " · " +
      (value ? "Second" : "Top")
    );
  if (e.approved?.op === "guard.bottom")
    return "Bottom · " + info({ key: value }).name;
  if (e.approved?.op === "guard.mandalaPay")
    return value ? "Put a Mandala Lord Ally into Soul" : "Discard Mandala Lord";
  if (e.mode === "option") return e.approved?.label;
  return undefined;
}

export function resolve(s: State, e: Effect, value?: number, copy?: string) {
  const seat = e.seat,
    p = s.players[seat],
    q = s.players[1 - seat],
    c = e.source!;
  const op = e.approved!.op;
  if (op === "guard.chappie") {
    if (value !== undefined) p.drop.push(...p.deck.splice(value, 1));
    s.seed = shuffle(p.deck, s.seed);
    if (p.drop.length >= 10) shieldBonus(s, c, 5);
    return;
  }
  if (value === undefined) return;
  if (e.mode === "flip") {
    p.damage[value].up = false;
    s.log.push(info(c).name + " · Flip 1.");
  }
  if (e.mode === "vent") {
    p.drop.push(...p.soul.splice(value, 1));
    s.log.push(info(c).name + " · Vent 1.");
    // Vanilla's shield is continuous. A defensive Vent can switch it off
    // after the initial guard was already counted.
    if (seat !== s.active && s.attack && p.soul.length === 5) {
      for (const g of s.attack.guards) {
        if (g.key === 3074 && s.attack.shieldBonuses?.[g.id] === 5)
          shieldBonus(s, g, -5);
      }
    }
  }
  const next = (
    op: string,
    label: string,
    mode: Mode,
    optional = false,
    id = seat,
  ) => s.steps.unshift(decision(id, c, op, label, mode, optional));
  switch (op) {
    case "guard.imperial":
      if (e.remaining === 2) next("imperial", "Complete Vent", "vent");
      else {
        (p.usedSkills ??= []).push(c.id + "/6006.AUTO.2");
        (s.attack!.approvedData ??= {}).imperial =
          5 * Math.floor(occupied(q).length / 2);
      }
      break;
    case "guard.mandala":
      next("mandalaPay", "Choose Mandala Lord cost", "option");
      break;
    case "guard.mandalaPay":
      if (value)
        next("mandalaAlly", "Put Mandala Lord into Soul", "material02");
      else next("mandalaDiscard", "Discard Mandala Lord", "discard");
      break;
    case "guard.mandalaAlly":
    case "guard.mandalaDiscard":
      if (op === "guard.mandalaAlly") {
        const ally = p.field[value]!;
        p.field[value] = null;
        p.drop.push(...(ally.under ?? []));
        for (const i of occupied(p))
          if (shareName(ally, p.field[i]!))
            (p.field[i]!.approvedData ??= {}).mandalaProtected = true;
        soul(s, seat, plain(ally));
        if (p.supportSet) {
          const token = info({ key: 5057 }).name + "/name.AUTO.1";
          const eligible = occupied(p).filter((i) => p.field[i]!.key === 5057);
          if (eligible.length && !p.usedSkills?.includes(token)) {
            if (eligible.length > 1)
              next(
                "silence",
                "Choose Shijimamaru to gain Shield and Intercept",
                "grant",
              );
            else {
              (p.field[eligible[0]]!.approvedData ??= {}).guardianBonus = true;
              (p.usedSkills ??= []).push(token);
            }
          }
        }
      } else {
        p.drop.push(...p.hand.splice(value, 1));
        approvedHook(s, "discard", seat, -1, p.drop.at(-1)!, c);
      }
      (p.usedSkills ??= []).push(c.id + "/5001.AUTO.1");
      s.attack!.attackBonus = (s.attack!.attackBonus ?? 0) - 10;
      break;
    case "guard.silence":
      (p.field[value]!.approvedData ??= {}).guardianBonus = true;
      (p.usedSkills ??= []).push(info({ key: 5057 }).name + "/name.AUTO.1");
      break;
    case "guard.saraqael":
      break;
    case "guard.bicorn":
      (s.attack!.approvedData ??= {}).bicorn = true;
      break;
    case "guard.pigeon": {
      const a = s.attack!,
        i = p.soul.findIndex((v) => v.id === c.id);
      if (i === -1) break;
      const g = p.soul.splice(i, 1)[0];
      a.guards.push(g);
      a.shield += info(g).guard;
      a.fixedGuards = a.guards.length;
      s.log.push(info(g).name + " guards from Soul.");
      break;
    }
    case "guard.elfCost":
      next(
        "elf",
        value ? "Vent 1 to draw a card" : "Flip 1 to draw a card",
        value ? "vent" : "flip",
      );
      break;
    case "guard.elf":
      (p.usedSkills ??= []).push(elfToken(c));
      if (p.deck.length) p.hand.push(p.deck.pop()!);
      break;
    case "guard.genjo":
      next("counter", "Counter Flip 1", "counter");
      break;
    case "guard.counter":
      p.damage[value].up = true;
      s.log.push("Counter Flip 1.");
      break;
    case "guard.look":
      approvedHook(s, "look", seat, -1, c);
      if (value) p.deck.unshift(p.deck.pop()!);
      break;
    case "guard.hagakure":
      if (q.hand.length)
        next(
          "discard",
          "Choose a card to discard",
          "discard",
          false,
          opponent(seat),
        );
      break;
    case "guard.discard":
    case "guard.mist":
    case "guard.griffinDiscard": {
      const paid = p.hand.splice(value, 1)[0];
      p.drop.push(paid);
      s.log.push(info(c).name + " · Discarded " + info(paid).name + ".");
      if (op !== "guard.discard") shieldBonus(s, c, 10);
      break;
    }
    case "guard.griffin":
      shieldBonus(s, c, 5);
      if (p.supportSet && p.damage.length === 5 && p.soul.length >= 2)
        next("griffinCost", "Pay for Shield +10,000", "option", true);
      else if (p.hand.length)
        next("griffinDiscard", "Discard for Shield +10,000", "discard", true);
      break;
    case "guard.griffinCost":
      if (value)
        s.steps.unshift(
          decision(
            seat,
            c,
            "griffinVent",
            "Vent for Shield +10,000",
            "vent",
            false,
            2,
          ),
        );
      else next("griffinDiscard", "Discard for Shield +10,000", "discard");
      break;
    case "guard.griffinVent":
      if (e.remaining === 2) next("griffinVent", "Complete Vent", "vent");
      else shieldBonus(s, c, 10);
      break;
    case "guard.skeleton":
      if (
        p.supportSet &&
        p.deck.slice(-2).some((x) => x.key === 2050 || x.key === 2052)
      )
        shieldBonus(s, c, 5);
      p.drop.push(p.deck.pop()!, p.deck.pop()!);
      break;
    case "guard.rest": {
      const u = q.field[value]!;
      if (!u.rest) {
        u.rest = true;
        approvedHook(s, "rest", opponent(seat), value, u);
        if (c.key === 4035 && p.supportSet)
          (s.attack!.approvedData!.mayEnterSoul ??= []).push(c.id);
      }
      break;
    }
    case "guard.izumi": {
      const u = p.field[value]!;
      if (p.supportSet && named(u, "Riviere")) shieldBonus(s, c, 5);
      p.field[value] = null;
      p.hand.push(plain(u));
      p.drop.push(...(u.under ?? []));
      approvedHook(s, "bounce", seat, value, u);
      break;
    }
    case "guard.clara": {
      const i = p.drop.findIndex((v) => v.id === c.id);
      if (i >= 0) soul(s, seat, p.drop.splice(i, 1)[0]);
      break;
    }
    case "guard.bottom": {
      const index = p.drop.findIndex(
        (v) => v.key === value && (!copy || copy === v.id),
      );
      if (index < 0) throw Error("Missing selected card in Drop");
      p.deck.unshift(...p.drop.splice(index, 1));
      if (e.remaining > 1 && returnable(p, c.key).length)
        s.steps.unshift({ ...e, remaining: e.remaining - 1 });
      break;
    }
    case "guard.candy": {
      const paid = p.hand.splice(value, 1)[0];
      soul(s, seat, paid);
      const choice = decision(
        seat,
        c,
        "take",
        "Put a different normal unit in your hand",
        "soulPick",
      );
      choice.approved!.exclude = paid.id;
      if (choices(s, choice).some((m) => m.kind === "pick"))
        s.steps.unshift(choice);
      break;
    }
    case "guard.take":
      p.hand.push(...p.soul.splice(value, 1));
      break;
    case "guard.essence": {
      if (value && c.key === 5078) {
        essence(s, seat, 1);
        if (p.deck.length)
          next("look", "Put the top card on the top or bottom", "peek");
        break;
      }
      if (value && c.key === 5080) {
        approvedHook(s, "look", seat, -1, c, undefined, 2);
        next("bearLook", "Choose one of the top two cards for Soul", "option");
        break;
      }
      const gained = essence(s, seat, 2);
      if (c.key === 5080 && gained.some((v) => named(v, "Beast Tamer")))
        grant(p.field[1]!, 3, c, "Essence · Beast Tamer");
      break;
    }
    case "guard.bearLook":
      soul(s, seat, p.deck.splice(-1 - value, 1)[0]);
      break;
    default:
      throw Error("Unknown guard choice");
  }
}
