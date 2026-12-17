import { cards, teams, packs, rules } from "./cards";
import { bossKeys } from "./eligibility";
import { eligible, propose, totals } from "./deck-tools";
import { relations } from "./relationships";
import { rideLines } from "./ride-lines";
import { problem, type Deck } from "./workshop";
type Print = (typeof cards)[number];
export const chainFor = (key: number) =>
  rideLines.find((line) => line[3] === key);
export function startBoss(key: number, id: string): Deck {
  if (!bossKeys.has(key)) throw Error("Choose a Grade 3 boss.");
  const { nation, name } = cards[key];
  return {
    id,
    nation,
    name: name.slice(0, 36),
    team: teams.find((t) => packs[t].nation === nation) ?? teams[0],
    ride: [0, 0, 0, key],
    units: [],
    g: [],
  };
}
export const textOf = (c: Print) => c.skills.map((s) => s.text).join(" ");
export function partners(d: Deck) {
  const key = d.ride[3],
    boss = cards[key];
  if (!bossKeys.has(key)) return [];
  const effects = textOf(boss),
    lines = chainFor(key),
    links = relations(key);
  const needFlip = /COST \[[^\]]*\bFlip /i.test(effects),
    needSoul = /Vent |in your Soul/i.test(effects);
  return Object.values(cards)
    .flatMap((c) => {
      if (c.key === key || c.nation !== d.nation || !eligible(d, "Main", c.key))
        return [];
      const printed = textOf(c);
      const direct = links.find(
        (r) => r.key === c.key && r.group !== "Alternatives",
      );
      const piece = lines?.some((k) => k === c.key);
      const copies = d.units.find(([k]) => k === c.key)?.[1] ?? 0;
      function partner(group: string, reason: string, score: number) {
        return [{ key: c.key, group, reason, score: score - copies * 4 }];
      }
      if (piece) return partner("Ride chain", printed, 110);
      if (direct) return partner(direct.group, direct.why, 95);
      if (bossKeys.has(c.key)) return [];
      if (needFlip && /Counter Flip/.test(printed))
        return partner("Resource · Counter Flip", printed, 74);
      if (needSoul && /Essence |into your Soul/.test(printed))
        return partner("Resource · Soul", printed, 72);
      if (
        /retir/i.test(effects) &&
        /retir(?:e|ed|ing)/i.test(printed) &&
        /opponent/i.test(printed)
      )
        return partner("Retirement", printed, 80);
      if (c.sentinel) return partner("Defense", printed, 70);
      if (
        c.skills.some(
          (a) =>
            ["Field", "Ally"].includes(a.zone) &&
            /when this unit (?:attacks|boosts)/i.test(a.text),
        )
      )
        return partner("Offense", printed, 50);
      if (
        c.grade === 3 &&
        c.skills.some((a) => ["Field", "Ally"].includes(a.zone))
      )
        return partner("Alternative · nation support", printed, 45);
      return [];
    })
    .sort((a, b) => b.score - a.score || a.key - b.key);
}
export function resources(d: Deck) {
  const races = new Map<string, number>();
  const demand: string[] = [],
    supply: string[] = [];
  for (const [k, count] of d.units)
    races.set(cards[k].race, (races.get(cards[k].race) ?? 0) + count);
  for (const k of new Set([...d.ride, ...d.units.map(([k]) => k)])) {
    const c = cards[k];
    if (!c) continue;
    for (const a of c.skills) {
      const label =
        c.name +
        " · " +
        a.timing +
        " " +
        a.zone +
        (a.limit === "copy-turn" ? " 1/turn" : "");
      if (/Flip|Vent/i.test(a.cost)) demand.push(label + " · " + a.cost);
      if (/Counter Flip|Essence/.test(a.text))
        supply.push(label + " · " + a.text);
    }
  }
  return {
    races: [...races].map(([r, n]) => r + " ×" + n).join(" · "),
    demand,
    supply,
  };
}
// Fill only unused capacity. All proposed edits go through the same workshop limits.
export function fillPackage(d: Deck) {
  let next = structuredClone(d);
  const b = d.ride[3];
  if (!bossKeys.has(b)) throw Error("Choose a boss first.");
  const pool = Object.values(cards).filter(
    (c) => c.nation === d.nation && eligible(d, "Main", c.key),
  );
  const ranked = partners(d).map((r) => r.key);
  const sorted = [
    ...new Set([
      b,
      ...ranked,
      ...pool.filter((c) => !bossKeys.has(c.key)).map((c) => c.key),
      ...pool.map((c) => c.key),
    ]),
  ];
  const add = (k: number, slot = "Main") => {
    const n = propose(next, slot, k).next;
    if (!n) return false;
    next = n;
    return true;
  };
  for (let g = 0; g < 3; g++)
    if (!next.ride[g]) {
      const preferred = chainFor(b)?.[g];
      for (const k of [...new Set([preferred, ...sorted])])
        if (
          k &&
          cards[k].grade === g &&
          !cards[k].trigger &&
          add(k, "Ride" + g)
        )
          break;
    }
  const fill = (filter: (c: Print) => boolean, goal: () => boolean) => {
    for (const k of sorted) {
      if (!filter(cards[k])) continue;
      while (!goal() && add(k)) {}
      if (goal()) return;
    }
  };
  const count = (grade: number) => totals(next).grades.get(grade) ?? 0;
  const full = () => totals(next).main >= rules.main;
  fill(
    (c) => c.trigger === "Heal",
    () => totals(next).triggers >= rules.triggers || full(),
  );
  fill(
    (c) => !!c.trigger,
    () => totals(next).triggers >= rules.triggers || full(),
  );
  fill(
    (c) => !!c.sentinel,
    () => full() || totals(next).sentinels >= 4,
  );
  for (const [g, target] of [
    [3, 7],
    [2, 12],
    [1, 15],
  ])
    fill(
      (c) => c.grade === g && !c.trigger,
      () => full() || count(g) >= target,
    );
  fill((c) => !c.trigger, full);
  return { next, warning: problem(next) };
}

export function chainPreview(d:Deck,replace=false){
 const line=chainFor(d.ride[3]);if(!line)throw Error("No approved chain for this Grade 3.");
 const next=structuredClone(d);
 const steps=line.map((key,i)=>{
  const current=d.ride[i];
  const keep=current===key;
  if(keep || (current&&!replace))return {key,current,status:keep?"Matched":"Keep current",reason:""};
  const check=propose(next,"Ride"+i,key);
  if(check.next)next.ride[i]=key;
  return {key,current,status:current?"Replace":"Fill",reason:check.reason??""};
 });
 const copy=d.units.some(([k,n])=>cards[k].name===cards[line[3]].name&&n>0);
 return {next,steps,copy,change:steps.some(({key},i)=>d.ride[i]!==next.ride[i]),blocked:steps.some(s=>!!s.reason)};
}
