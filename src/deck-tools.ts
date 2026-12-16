import { cards, isOrder, rules } from "./cards";
import { checkEntry } from "./legacy";
import { builtins, editCard, problem, type Deck } from "./workshop";
import type { Data } from "./records";

export function keys(d: Deck) {
  return [...new Set([...d.ride, ...d.units.map(([k]) => k), ...d.g])].filter(
    (k) => !!cards[k],
  );
}
export function cover(d: Deck) {
  const options = keys(d);
  return d.cover && options.includes(d.cover)
    ? d.cover
    : cards[d.ride[3]]
      ? d.ride[3]
      : (options[0] ?? 0);
}
// The lobby follows the ride line even when the player sets a custom deck cover.
export function showcase(d: Deck) {
  return [2, 3, 1].map((grade) => {
    const key = d.ride[grade];
    return cards[key]?.grade === grade ? key : builtins[0].ride[grade];
  });
}
export function quantity(d: Deck, slot: string, k: number) {
  if (slot === "Main") return d.units.find(([id]) => id === k)?.[1] ?? 0;
  if (slot === "G") return d.g.filter((id) => id === k).length;
  return Number(d.ride[+slot.slice(4)] === k);
}
export function eligible(d: Deck, slot: string, k: number) {
  const c = cards[k];
  if (!c?.playable || !Number.isFinite(c.power)) return false;
  const ride = slot.startsWith("Ride");
  if (ride && (isOrder({ key: k, id: "" }) || c.grade !== +slot.slice(4)))
    return false;
  try {
    checkEntry(d.nation, c, ride ? "Ride" : slot);
    return true;
  } catch {
    return false;
  }
}
export function totals(d: Deck) {
  const grades = new Map<number, number>(),
    types = new Map<string, number>(),
    names = new Map<string, number>(),
    gNames = new Map<string, number>();
  let main = 0,
    triggers = 0,
    sentinels = 0,
    shield = 0,
    gb8 = 0;
  const inc = <T>(map: Map<T, number>, k: T, n: number) =>
    map.set(k, (map.get(k) ?? 0) + n);
  function count(key: number, n: number, ride = false) {
    const c = cards[key];
    if (!c) return;
    inc(names, c.name, n);
    if (!ride) {
      inc(grades, c.grade, n);
      shield += c.guard * n;
    }
    if (c.trigger) {
      inc(types, c.trigger, n);
      triggers += n;
    }
    if (c.sentinel) sentinels += n;
  }
  for (const [k, n] of d.units) {
    main += n;
    count(k, n);
  }
  for (const k of d.ride) count(k, 1, true);
  for (const k of d.g)
    if (cards[k]) {
      inc(gNames, cards[k].name, 1);
      if (cards[k].gb === 8) gb8++;
    }
  return {
    main,
    triggers,
    sentinels,
    shield,
    grades,
    types,
    names,
    gNames,
    gb8,
    heals: types.get("Heal") ?? 0,
  };
}
type Issue = {
  focus?: number;
  slot: string;
  message: string;
  filter?: string;
  excess: number;
  id: string;
};
export function review(d: Deck, t = totals(d)) {
  const issues: Issue[] = [];
  function add(
    slot: string,
    message: string,
    filter?: string,
    excess = 0,
    id = message,
  ) {
    issues.push({ slot, message, filter, excess, id });
  }
  const check = (slot: string, k: number) => {
    if (!eligible(d, slot, k)) {
      add(
        slot,
        slot +
          " · " +
          (cards[k]?.name ?? "Unknown card " + k) +
          " is unavailable for this slot",
        undefined,
        quantity(d, slot, k),
        slot + ":unavailable:" + k,
      );
      issues[issues.length - 1].focus = k;
    }
  };
  d.ride.forEach((k, i) =>
    k
      ? check("Ride" + i, k)
      : add("Ride" + i, "Choose a Grade " + i + " Ride unit"),
  );
  d.units.forEach(([k]) => check("Main", k));
  new Set(d.g).forEach((k) => check("G", k));
  for (const [slot, names] of [
    ["Main", t.names],
    ["G", t.gNames],
  ] as const)
    for (const [name, n] of names)
      if (n > rules.limit)
        add(
          slot,
          name + " · " + n + " copies, maximum " + rules.limit,
          undefined,
          n - rules.limit,
          slot + name,
        );
  if (t.main !== rules.main)
    add(
      "Main",
      t.main < rules.main
        ? "Add " + (rules.main - t.main) + " to Main"
        : "Main is full · remove " + (t.main - rules.main),
      undefined,
      t.main - rules.main,
      "main",
    );
  if (t.triggers !== rules.triggers)
    add(
      "Main",
      t.triggers < rules.triggers
        ? "Add " +
            (rules.triggers - t.triggers) +
            (t.triggers === rules.triggers - 1
              ? " more trigger"
              : " more triggers")
        : "Maximum " + rules.triggers + " triggers",
      "Trigger",
      t.triggers - rules.triggers,
      "trigger",
    );
  if (t.heals > rules.heals)
    add(
      "Main",
      "Maximum " + rules.heals + " Heals",
      "Heal",
      t.heals - rules.heals,
    );
  if (t.sentinels > rules.sentinels)
    add(
      "Main",
      "Maximum " + rules.sentinels + " Sentinels",
      "Sentinel",
      t.sentinels - rules.sentinels,
    );
  if (d.g.length > rules.gMax)
    add(
      "G",
      "Maximum " + rules.gMax + " G units",
      undefined,
      d.g.length - rules.gMax,
    );
  if (t.gb8 > rules.gb8Max)
    add("G", "Only one GB8 allowed", undefined, t.gb8 - rules.gb8Max);
  const why = problem(d);
  if (why && !issues.length) add("Main", why);
  for (const issue of issues) {
    if (issue.focus !== undefined || issue.slot.startsWith("Ride")) continue;
    const pool = issue.slot === "G" ? d.g : d.units.map(([k]) => k);
    issue.focus = pool.find((k) => {
      const c = cards[k];
      if (!c) return false;
      if (issue.filter === "Sentinel") return c.sentinel;
      if (issue.filter === "Heal") return c.trigger === "Heal";
      if (issue.filter === "Trigger" && issue.excess > 0) return !!c.trigger;
      if (issue.id.startsWith("Only one GB8")) return c.gb === 8;
      return (
        issue.id === issue.slot + c.name ||
        issue.message.includes(" · " + c.name + " is unavailable")
      );
    });
  }
  return issues;
}
export function improvesIssue(next: Deck, issue: Issue) {
  const remaining = review(next).find((i) => i.id === issue.id);
  return !remaining || Math.abs(remaining.excess) < Math.abs(issue.excess);
}
// Compare the resulting list, including the released Ride slot or outgoing copy.
export function propose(
  d: Deck,
  slot: string,
  k: number,
  out?: number,
  existing = review(d),
) {
  if (!eligible(d, slot, k)) return { reason: "Incompatible card" };
  const next = structuredClone(d);
  if (out !== undefined) {
    if (out === k || !quantity(d, slot, out) || slot.startsWith("Ride"))
      return { reason: "Choose a different card" };
    editCard(next, slot, out, -1);
  }
  editCard(next, slot, k, 1);
  const violation = review(next).find(
    (issue) =>
      issue.excess > 0 &&
      issue.excess > (existing.find((i) => i.id === issue.id)?.excess ?? 0),
  );
  if (violation) return { reason: violation.message };
  return { next };
}
export class History {
  past: Deck[] = [];
  future: Deck[] = [];
  push(d: Deck) {
    this.past.push(d);
    this.future = [];
  }
  move(d: Deck, redo = false) {
    const [from, to] = redo
      ? [this.future, this.past]
      : [this.past, this.future];
    const next = from.pop();
    if (!next) return d;
    to.push(d);
    return next;
  }
}

type Library = Pick<Data, "decks" | "equipped" | "draft">;
export function updateLists(
  data: Library,
  changes: Partial<Library>,
  persist: () => boolean,
) {
  const before = {
    decks: data.decks,
    equipped: data.equipped,
    draft: data.draft,
  };
  Object.assign(data, changes);
  let ok = false;
  try {
    ok = persist();
    return ok;
  } finally {
    if (!ok) Object.assign(data, before);
  }
}
export function removal(
  data: Library,
  id: string,
  fight: string,
  replacement?: string,
) {
  const index = data.decks.findIndex((d) => d.id === id);
  if (index < 0 || builtins.some((d) => d.id === id))
    throw Error("Only saved custom decks can be deleted.");
  const decks = data.decks.filter((d) => d.id !== id);
  const original = data.decks[index];
  const equipped = data.equipped === id ? replacement : data.equipped;
  if (
    !equipped ||
    ![...builtins, ...decks].some((d) => d.id === equipped && !problem(d))
  )
    throw Error("Choose a ready replacement.");
  const old = data.equipped;
  return {
    changes: {
      decks,
      equipped,
      draft: data.draft?.id === id ? undefined : data.draft,
    },
    fight: fight === id ? equipped : fight,
    restore(current: Library, selected: string) {
      if (current.decks.some((d) => d.id === id))
        throw Error("This deck already exists.");
      const restored = current.decks.slice();
      restored.splice(index, 0, original);
      return {
        changes: {
          decks: restored,
          equipped:
            old === id && current.equipped === equipped ? id : current.equipped,
        },
        fight: fight === id && selected === equipped ? id : selected,
      };
    },
  };
}
