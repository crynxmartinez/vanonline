import { expect, it } from "vitest";
import { duel, strike, guard, play } from "./test-support/battle-scene";
import { availability, forecast } from "./inspection";
import { cards } from "./cards";

it("explains public constraints, never the contents of a search", () => {
  const s = duel();
  s.active = 0;
  s.phase = "main";
  const p = s.players[0], c = p.field[1]!;
  const act = cards[c.key].skills.find(x => x.timing === "ACT")!;
  const before = structuredClone(s);
  expect(availability(s,c,act)).toContain("face-up damage");
  expect(s).toEqual(before);
  const message = availability(s,c,act);
  p.deck = [];
  expect(availability(s,c,act)).toBe(message);
  p.usedSkills = [c.id + "/" + act.id];
  expect(availability(s,c,{...act,limit:"copy-turn"})).toMatch(/Already used/);
  expect(availability(s,s.players[1].field[1]!,act)).toMatch(/Opponent/);
});

it("forecast preserves an editable guard and separates shield from power", () => {
  const s = play(duel(), strike(), guard);
  const before = structuredClone(s);
  expect(forecast(s)).toMatch(/18,000.*23,000.*10,000/);
  expect(s).toEqual(before);
});

it("counts the Persona-only search option as available without examining the deck",()=>{
  const s=duel();
  s.phase="main";
  s.active=0;
  const p=s.players[0], c=p.field[1]!;
  p.roundTwo=true;
  p.damage=[{key:42,id:"one",up:true}];
  const skill=cards[c.key].skills.find(x=>x.timing==="ACT")!;
  expect(availability(s,c,skill)).toBe("Available now");
});
