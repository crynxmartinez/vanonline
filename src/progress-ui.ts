import { collection, deckReward } from "./campaign";
import { getAccount, rankedEnabled } from "./ranked";
import { career, dailyProgress, goals, targets } from "./journey";
import type { Data } from "./records";
import type { Deck } from "./workshop";
import { escapeText as esc } from "./visuals";
import "./progress.css";

let account: Awaited<ReturnType<typeof getAccount>> = null, sampled=0, timer=0, revision=0;
let scope=false, preview=0;

const action = (key:string,label:string,active=false,disabled=false) =>
  `<button class="key ${active?"current":""}" data-ui="${key}" ${disabled?"disabled":""}>${label}</button>`;
const current = ()=>dailyProgress(account,performance.now()-sampled);
export function progressChip(data:Data) {
  return `<button class="key progressChip" data-ui="progress">Lv. ${career(data).level} · <span data-goals>${account?.rewards?current().done+"/3 daily":"Progress"}</span></button>`;
}

function verified() {
  const {values,reset,left}=current();
  const live=account?.rewards;
  const time = [Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,"0")).join(":");
  return `<h3>Daily missions · ${live?"Private test":"Preview"}</h3>
    <small>${live ? "Online · "+account!.wins+"W / "+account!.losses+"L · "+account!.xp+" XP · resets "+new Date(reset).toLocaleTimeString()+" ("+time+")" : "Online awards are disabled. No XP is paid."}</small>
    ${(account?.daily.order ?? [0,1,2]).map(i=>`<div class="dailyRow"><span>${goals[i]}</span><progress max="${targets[i]}" value="${values[i]}" aria-label="${goals[i]}"></progress>${values[i]}/${targets[i]} · 25 XP</div>`).join("")}
    <small>PvP · Reach turn 4 or finish by damage or deck exhaustion. Automatic cosmetic progress only.</small>
    <h3>Online achievements</h3>
    ${[["miracle","Survive a sixth check with Heal"],["nations","Win with different nations"]].map(([k,label])=>`<p>${account?.achievements.includes(k)?"✓":"○"} ${label}</p>`).join("")}`;
}

export function syncProgress(root:HTMLElement) {
  clearInterval(timer);
  const id=++revision;
  if(!rankedEnabled || !root.querySelector("[data-goals],.onlineGoals")) return;
  void getAccount().then(a=>{
    if(id!==revision)return;
    account=a;
    sampled=performance.now();
    const refresh=()=>{
      const chip=root.querySelector("[data-goals]"), panel=root.querySelector(".onlineGoals");
      if(!chip&&!panel){clearInterval(timer);return;}
      if(chip)chip.textContent=account?.rewards?current().done+"/3 daily":"Progress";
      if(panel)panel.innerHTML=verified();
      if(account && current().reset>dailyProgress(account,0).reset)syncProgress(root);
    };
    refresh();
    if(a && id===revision) timer=window.setInterval(refresh,1000);
  });
}

export function progressPage(data:Data, deck:Deck) {
  const stats=career(data), c=collection(scope?deck.id:undefined);
  const next=c.rewards.filter(r=>r.unlock>c.cleared).sort((a,b)=>a.unlock-b.unlock)[0];
  const item=c.rewards[preview], locked=c.cleared<item.unlock;
  return `<div class="journey">
    <div><h3>Level ${stats.level} · Local</h3>
    <p>${stats.matches} offline finishes · ${stats.next} to level up</p>
    <small>Favorite nation · ${esc(stats.favorite??"Play a match")}</small>
    <h3>Campaign · ${c.cleared}/10</h3>
    <small>${next?"Next · "+next.name+" at "+next.unlock+" clears":"All cosmetics unlocked"}</small>
    <div>${action("scope:0","Profile",!scope)}${action("scope:1","Deck",scope)}</div>
    <small>${scope?esc(deck.name)+" · Inherits profile unless changed":"Default for all decks"}</small>
    <div class="items">${c.rewards.map((r,i)=>action("sampleReward:"+i,
       (c.equipped.includes(i)?"✓ ":"")+r.name+(r.unlock>c.cleared?" · Locked":""),preview===i)).join("")}</div>
    <div class="previewItem reward-${item.style}"><i class="seal"></i>${item.kind} · ${item.name}</div>
    ${action("equipReward",locked?"Clear stage "+item.unlock:c.equipped.includes(preview)?"Remove":"Equip",false,locked)}
    ${action("defaultRewards",scope?"Use profile":"Reset gear")}</div>
    <div class="onlineGoals">${verified()}</div></div>`;
}

export function progressAction(op:string,i:number,deck:Deck) {
  if (op==="progress") {scope=false;preview=0;}
  else if (op==="scope") scope=i===1;
  else if (op==="sampleReward") preview=i;
  else if (op==="equipReward") deckReward(scope?deck.id:undefined,preview);
  else if (op==="defaultRewards") deckReward(scope?deck.id:undefined);
  else return false;
  return true;
}
