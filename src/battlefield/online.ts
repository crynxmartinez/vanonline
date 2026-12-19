import { Journal } from "../events";
import { action, presentation, redraw } from "./markup";
import { ui } from "./state";
import { highlights, sameDecision } from "../interaction";
import { root, data, save, dismissMatchSettings, exitBoard } from "../hub";
import { escapeText as esc, crest } from "../visuals";
import { type Deck } from "../workshop";
import { resetMatch, resetUI, identity } from "./lifecycle";
import { matchmaking } from "../online";
import { versionOf } from "../deck-version";
import { recordOnlineResult } from "../player";
import { names } from "../game";
import { recap } from "./commit";
import { render } from "./render";


export const journal = new Journal();
export const gear=()=>action("options",'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7" stroke-width="4" stroke-dasharray="3 2.5"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.2"/></svg>'+(ui.online?'<i data-connection="'+ui.online.connection+'"></i>':""),"matchGear","","Match options");
export function receipt(){
 const skills = ui.burst.filter(e => e.seat === 1 && e.kind === "skill").map(e => "Opponent · " + e.text);
 const notes=[...skills, ...highlights(ui.burst)];
 ui.burst=[];
 if(ui.staleDraft){notes.unshift("Decision changed · selection cleared");ui.staleDraft=false}
 if(!notes.length)return;
 const arena=root.querySelector(".arena");
 if(!arena)return;
 const node=document.createElement("div");
 node.className="eventReceipt";node.setAttribute("role","status");
 const unique=[...new Set(notes)];
 node.innerHTML="<strong>"+(unique.length>3?"Fight log · "+unique.length+" changes":"Resolution")+"</strong>"+unique.slice(0,3).map(x=>"<div>"+esc(x)+"</div>").join("");
 arena.append(node);
 if(presentation()!=="Reduced Motion")
 Array.from(node.children).forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(4px)"},{opacity:1,transform:"none"}],{duration:145,delay:i*85,fill:"both"}));
 window.setTimeout(()=>node.remove(),2200/data.prefs.speed);
}
export function findMatch(decks: Deck[], selectedDeck: string, ranked = false) {
  if (ui.online) return;
  resetMatch();
  ui.online = matchmaking(decks, selectedDeck, data.profile, (state, rival, matchId, submitted) => {
    if(submitted&&data.queuedVersion?.match!==matchId&&state.phase!=="over"){
      const {roundTwo,approvedSet,personaSet,supportSet,chainSet,eligibilitySet}=state.players[0];
      const key=versionOf(submitted,{roundTwo,approvedSet,personaSet,supportSet,chainSet,eligibilitySet,timing:state.legacyQueue?undefined:2});
      data.queuedVersion={match:matchId,key};
      save();
    }
    if (recordOnlineResult(data, matchId, state, rival.name)) {
      const row=data.onlineResults![0];
      if(data.queuedVersion?.match===matchId){row.deckVersion=data.queuedVersion.key;delete data.queuedVersion;}
      row.rivalPersona=state.players[1].field[1]?.key;
      save();
    }
    const previous = ui.game;
    const base=ui.guardDraft?.base??previous;
    const seq=ui.online?.events.at(-1)?.seq??0;
    const sameMatch=ui.matchKey===matchId;
    if(!sameMatch){ui.matchKey=matchId;ui.lastSequence=0}
    const recent=(ui.online?.events??[]).filter(e=>e.seq>ui.lastSequence);
    const recover=!!ui.online?.recovered||!sameMatch||!!(recent.length&&recent[0].seq!==ui.lastSequence+1);
    ui.burst=previous&&!recover ? recent : [];
    ui.lastSequence=Math.max(seq,ui.lastSequence);
    if(sameMatch&&base&&sameDecision(base,state)){
      if(!ui.inSettings&&ui.zone==="Fight log")render(previous!);
      return;
    }
    ui.staleDraft=!!(ui.guardDraft||ui.phantom||ui.discard||ui.selected||ui.paymentIds.length)&&!!previous&&!ui.online?.busy;
    resetUI();
    ui.guardDraft = undefined;
    redraw.clear();
    if(state.phase==="over") ui.options = ui.confirmLeave = false;
    names[0] = esc(data.profile.name);
    names[1] = esc(rival.name);
    ui.rivalArt = rival.art;
    ui.game = state;
    if(ui.inSettings){
      ui.burst=[];
      if(state.phase!=="over")return;
      dismissMatchSettings();
      ui.inSettings=false;
    }
    root.className = "";
    render(state, recover?undefined:base, !recover&&!!state.check && !previous?.check,recover);
    if (!sameMatch && state.phase==="opening") {
      const intro=document.createElement("div");
      intro.className="openingNames";
      intro.setAttribute("role","status");
      intro.innerHTML=crest(data.profile.art,"card-"+data.profile.art)+names[0]+" · VS · "+names[1]+
        crest(rival.art,"card-"+rival.art)+'<button type="button">Skip</button>';
      intro.querySelector("button")!.onclick=e=>{e.stopPropagation();intro.remove()};
      root.querySelector(".arena")?.append(intro);
      window.setTimeout(()=>intro.remove(),1750);
    }
    if(previous&&sameMatch&&recover)recap(recent.filter(e=>e.combat?.outcome).at(-1)?.combat);
  }, () => {
    ui.online = undefined;
    resetMatch();
    identity();
    exitBoard("Fight");
  }, ranked);
}
