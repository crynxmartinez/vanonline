import { expect, it } from "vitest";
import { beginRun, fresh, finish } from "./records";
import { builtins } from "./workshop";
import { scene } from "./test-support/battle-scene";
import { career, recapText, dailyProgress } from "./journey";

it("credits one local result across retries, protected from imported games and deleted history", () => {
  const data = fresh(), r = beginRun(builtins[0],builtins[1],0,88);
  const [,s] = scene("block");
  s.phase="over"; s.winner=0; s.reason="Surrender";
  finish(data,r,s);
  expect(recapText(r)).toMatch(/1 block/);
  expect(recapText(r)).not.toMatch(/deciding/i);
  data.history=[];
  finish(data,r,s);
  finish(data,{...r,setup:{...r.setup,id:"import"},imported:true},s);
  expect(career(data).matches).toBe(1);
  expect(career(data).favorite).toBe(builtins[0].nation);
});

it("shows only verified daily counters and resets the clock at server midnight", () => {
  const now = Date.UTC(2026,11,17,23,59,59);
  const account={now,daily:{day:"2026-12-17",matches:2,calls:5,blocks:0}};
  expect(dailyProgress(account,0)).toMatchObject({done:2,left:1,values:[1,3,0]});
  expect(dailyProgress(account,1001).done).toBe(0);
  expect(dailyProgress(null,0).done).toBe(0);
});
