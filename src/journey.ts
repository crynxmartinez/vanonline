import type { Data, Run } from "./records";
import type { State } from "./game";

export type Career = Record<string,string>;
export type Recap = { rivalDamage:number; blocks:number; shield:number; checks:number; finish?:string };

export function summarize(r:Run, s:State): Recap {
  const battles = s.battles ?? [];
  const last = battles.at(-1);
  const finish = s.reason==="Six damage." && last?.outcome==="Hit" &&
    last.seat===s.winner && s.players[last.seat?0:1].damage.length>=6 ?
    last.attacker + " · " + last.attack + "K vs " + last.defense + "K" : undefined;
  return {
    rivalDamage:s.players[1].damage.length,
    blocks:battles.filter(x=>x.seat===1 && (x.outcome==="Blocked" || x.outcome==="Perfect guard")).length,
    shield:battles.reduce((n,x)=>n+(x.seat===1?x.shield:0),0),
    checks:r.events.filter(x=>x.seat===0 && x.move.kind==="reveal").length,
    finish,
  };
}

export function recapText(r:Run) {
  const m=r.recap;
  if (!m) return "";
  return `Rival ${m.rivalDamage}/6 · You · ${m.blocks} block${m.blocks===1?"":"s"} · ${m.shield}K shield · ${m.checks} checks` +
    (m.finish ? " · Deciding hit · " + m.finish : "");
}

// Backfill only local non-practice results. Deleting a replay does not erase lifetime progress.
export function remember(data:Data,r:Run) {
  if (r.test || r.imported || !r.result || !r.setup?.id || !r.setup.lists?.[0]?.nation) return;
  (data.career ??= {})["match-"+r.setup.id] ??= r.setup.lists[0].nation;
}
export function career(data:Data) {
  const totals = new Map<string,number>();
  const results = Object.values(data.career ?? {});
  for (const name of results) totals.set(name,(totals.get(name)??0)+1);
  const favorite = [...totals].sort((a,b)=>b[1]-a[1])[0]?.[0];
  return {matches:results.length, favorite, level:1+Math.floor(results.length/5), next:5-results.length%5};
}

type Clock = {now:number; daily:{day:string;matches:number;calls:number;blocks:number}};
export const goals=["Finish a match","Call three Allies","Block one attack"];
export const targets=[1,3,1];

export function dailyProgress(account:Clock|null, elapsed:number) {
  const now=(account?.now??0)+Math.max(0,elapsed);
  const reset=Math.floor(now/86400000)*86400000+86400000;
  const d=account?.daily;
  const values = d && new Date(now).toISOString().slice(0,10)===d.day ?
    [d.matches,d.calls,d.blocks].map((v,i)=>Math.min(targets[i],v)) : [0,0,0];
  return {values,done:values.filter((v,i)=>v===targets[i]).length,reset,left:Math.ceil((reset-now)/1000)};
}
