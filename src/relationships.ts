import { cards } from "./cards";
import { akaneTarget, hasTag } from "./eligibility";
import { rideLines } from "./ride-lines";
type Unit = (typeof cards)[number];
type Group =
  | "Required pieces"
  | "Direct support"
  | "Useful combinations"
  | "Alternatives";
export type Link = { key: number; why: string; group: Group };
type Branch = { label: string; accept: (c: Unit) => boolean };
const branches: Record<number, Branch[]> = {
  1: [
    {
      label: "Flip 2 · Deck → Ally · Grade 2 or lower",
      accept: (c) => c.grade <= 2,
    },
    {
      label: "Flip 1 · Deck → Ally · Blaster Blade +3,000",
      accept: (c) => c.key === 2,
    },
  ],
  2029: [
    {
      label: "Flip 2 · Deck → Ally · High Beast",
      accept: (c) => akaneTarget(c, false),
    },
    {
      label: "Flip 1 · Deck → Ally · Pongal +3,000",
      accept: (c) => akaneTarget(c, true),
    },
    {
      label: "Flip 1 with Garmore · Deck → Ally · alternate hounds +3,000",
      accept: (c) => akaneTarget(c, true, true) && !akaneTarget(c, true),
    },
  ],
  5003: [
    {
      label: "Flip 2 · Deck → Ally · Grade ≤2 Blaster",
      accept: (c) => c.grade <= 2 && c.name.includes("Blaster"),
    },
    {
      label: "Flip 1 & Vent 1 · Drop → Hand · Blaster",
      accept: (c) => c.name.includes("Blaster"),
    },
  ],
  3052: [
    {
      label: "Boost · Chimera called from hand",
      accept: (c) => hasTag(c, "Chimera"),
    },
  ],
  4042: [
    {
      label: "Discard 1 · Deck → Ally",
      accept: (c) => [4081, 4082].includes(c.key),
    },
  ],
  4020: [
    {
      label: "Discard 1 · Deck → open Allies · up to one each",
      accept: (c) => [4081, 4082].includes(c.key),
    },
  ],
  10: [
    { label: "Discard 1 · Deck → open front row", accept: (c) => c.key === 2 },
  ],
};
export function eligibleBranches(key: number) {
  return (branches[key] ?? []).map((b) => ({
    label: b.label,
    units: Object.values(cards).filter(
      (c) =>
        c.playable &&
        !c.gUnit &&
        c.mechanic !== "order" &&
        c.mechanic !== "blitz" &&
        c.nation === cards[key].nation &&
        b.accept(c),
    ),
  }));
}
const index = new Map<number, Link[]>();
function register(source: number, key: number, group: Group, why: string) {
  if (source === key || cards[source].nation !== cards[key].nation) return;
  const links = index.get(source) ?? [];
  if (!links.some((l) => l.key === key && l.why === why))
    links.push({ key, group, why });
  index.set(source, links);
}
function build() {
  const all = Object.values(cards);
  for (const c of all) {
    for (const b of eligibleBranches(c.key))
      for (const target of b.units)
        register(target.key, c.key, "Direct support", b.label);
    for (const skill of c.skills) {
      for (const match of skill.text.matchAll(/[“"]([^”"]+)[”"]/g)) {
        const name = match[1];
        const partial =
          (c.key === 4012 && name === "Enigman") ||
          /in (?:its|their|the) (?:card )?names?/i.test(
            skill.text
              .slice(match.index! + match[0].length)
              .trim()
              .slice(0, 26),
          );
        for (const target of all) {
          if (
            target.nation !== c.nation ||
            !(partial ? target.name.includes(name) : target.name === name)
          )
            continue;
          const why = skill.zone + " · " + skill.text;
          register(
            c.key,
            target.key,
            partial ? "Useful combinations" : "Required pieces",
            why,
          );
          register(target.key, c.key, "Direct support", why);
        }
      }
    }
  }
  for (const line of rideLines)
    for (const k of line)
      for (const p of line)
        register(
          k,
          p,
          "Useful combinations",
          "Grade " +
            cards[p].grade +
            " in the " +
            cards[line[3]].name +
            " ride chain.",
        );
  for (const [source, target] of [
    [5002, 4001],
    [2, 21],
    [4024, 21],
    [5003, 1],
    [5016, 3],
  ])
    register(
      source,
      target,
      "Alternatives",
      cards[target].skills[0]?.text ??
        "Same-grade column option. Does not replace a named requirement.",
    );
}
export function relations(key: number) {
  if (!index.size) build();
  return index.get(key) ?? [];
}
export function supports(source: number, target: number) {
  return relations(target).some(
    (l) => l.key === source && l.group !== "Alternatives",
  );
}
