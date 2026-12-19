import { roster } from "../../roster";
import { menu } from "../state";
import { problem, builtins, type Deck } from "../../workshop";
import { beginRun, type Run, opponents, clock } from "../../records";
import { seed, decks, difficulties, byId, titleLogo, btn, nameBar, nav, view, deckArt, badge } from "../layout";
import { mountRecommendations } from "../../recommendations-ui";
import { escapeText as esc, crest, face, horizon, ico, artwork, sample } from "../../visuals";
import { aiProfiles } from "../../ai-plans";
import { showcase } from "../../deck-tools";
import { hasOnlineMatch } from "../../online";
import { rules, info } from "../../cards";
import { rankedEnabled } from "../../ranked";
import { recapText, career } from "../../journey";
import { campaignTitle } from "../../campaign";
import { data, root, go, studio, issue, pop } from "../../hub";
import { kickoff } from "../handle";

export function rival() {
  const strategy = roster.find((x) => x.deck.id === menu.rivalId);
  const deck =
    strategy?.deck ??
    data.decks.find((d) => d.id === menu.rivalId && !problem(d)) ??
    builtins[opponent().deck];
  return {
    deck,
    style:
      strategy?.style ?? (deck.id === menu.rivalId ? "Saved deck" : opponent().bio),
    difficulty: menu.rank < 0 ? (strategy?.difficulty ?? menu.selection) : menu.rank,
    anchor: strategy?.anchor ?? deck.ride[3],
  };
}
export function vs(d: Deck) {
  const x = rival();
  return {
    ...beginRun(d, x.deck, menu.selection, seed(), data.profile),
    aiProfile:menu.personality, difficulty: x.difficulty,
    anchor: x.anchor,
  };
}
export function libraryTool(origin:string,initial=2){
 menu.toolOpen=true;
 mountRecommendations(root,{
   saved:data.decks.filter(d=>!problem(d)),
   exit:()=>{menu.toolOpen=false;go(origin)},
   copy:deck=>{menu.toolOpen=false;studio.copyRecommendation(deck);go("Decks")},
   tryAI:deck=>{menu.toolOpen=false;go(origin==="Decks"?"Fight":origin);requestMatch(vs(deck))},
   practice:index=>{void sandboxTool(()=>libraryTool(origin,index),index)}
 },initial);
}
export async function sandboxTool(exit:()=>void,index=2){
 menu.toolOpen=true;
 try{
   const {mountSandbox}=await import("../../sandbox");
   mountSandbox(root,()=>{menu.toolOpen=false;exit()},index,decks().filter(d=>!problem(d)));
 }catch(error){menu.toolOpen=false;go("Practice");issue(error)}
}
export function requestMatch(r: Run) {
  if (data.active) {
    menu.replacing = r;
    return pop("Replace saved match?");
  }
  return kickoff(r);
}
export function opponentOptions() {
  const x = rival();
  const list = [
    ...roster.map((r) => r.deck),
    ...data.decks.filter((d) => !problem(d)),
  ];
  return (
    '<label>Strategy<select id="rival"><option value="">Default · ' +
    esc(builtins[opponent().deck].name) +
    "</option>" +
    list
      .map(
        (d) =>
          '<option value="' +
          esc(d.id) +
          '" ' +
          (x.deck.id === d.id ? "selected" : "") +
          ">" +
          esc(d.name) +
          "</option>",
      )
      .join("") +
    '</select></label><label>Style<select id="aiStyle">'+aiProfiles.map(p=>'<option '+(p===menu.personality?'selected':'')+'>'+p+'</option>').join('')+'</select></label><label>Level<select id="difficulty">' +
    ["Auto", ...difficulties]
      .map(
        (n, i) =>
          '<option value="' +
          (i - 1) +
          '" ' +
          (menu.rank === i - 1 ? "selected" : "") +
          ">" +
          n +
          "</option>",
      )
      .join("") +
    "</select></label><p><strong>" +
    esc(x.deck.name) +
    "</strong><br>" +
    difficulties[x.difficulty] +
    " · " +
    esc(x.style) +
    "</p>"
  );
}
export const equipped = () => byId(data.equipped);
export const defaultDeck = () => byId(studio.fight);
export const opponent = () => opponents[menu.selection];
export const style = (k: number) =>
  k === 4 ? "fire" : k === 9 ? "void" : k === 42 ? "leaf" : "";
export function hero(deck: Deck, tag: string) {
  const line = showcase(deck);
  return `<div class="hero ${style(line[1])}">${crest(line[1], tag)}<div class="fan">${line.map(key => face(key)).join("")}</div></div>`;
}
export function lobby() {
  const d = equipped();
  if (menu.page === "Title")
    return (
      horizon() +
      hero(d, "title") +
      `<div class="welcome">${titleLogo}${btn("Home", "▷ &nbsp; Tap to Start", "cta")}<small>Online PvP &nbsp; / &nbsp; Offline play &nbsp; / &nbsp; v1.5</small></div>`
    );
  return (
    horizon() +
    hero(d, "home") +
    nameBar() +
    `<div class="welcome homePanel" style="--nation:${({ "Dragon Empire": "#ff8056", "Keter Sanctuary": "#ffda78", "Dark States": "#c796ff", Stoicheia: "#77ffbd", "Lyrical Monasterio": "#ffaadd" } as Record<string, string>)[d.nation] ?? "#5cecff"}">${titleLogo}<small>${esc(d.nation)} · ${esc(d.name)}</small>
 ${hasOnlineMatch()?btn("online","Resume online match","cta"):""}
 ${data.active ? btn("resume", "Resume · " + esc(opponents[data.active.level]?.name || "Match"), "cta") : ""}
 <div class="fastActions">${btn("quick", "Quick match", "cta")}${btn("Fight", ico("swords") + " Fight")}</div>
 ${btn("Decks", ico("layers") + " My decks <small>" + esc(d.name) + "</small>")}
 ${btn("Learn", ico("book-open") + " Learn to play")}</div>` +
    nav()
  );
}
export function poster(
  id: string,
  key: number,
  name: string,
  caption: string,
  selected = false,
  asset = "mode-" + key,
) {
  return btn(
    id,
    crest(key, asset) +
      `<span><strong>${esc(name)}</strong><small>${esc(caption)}</small></span>`,
    "poster " + style(key) + (selected ? " current" : ""),
  );
}
export function fight() {
  if (menu.page === "Fight")
    return view(
      "Fight",
      rules.version + " · " + rules.eras.join(" / "),
      `<div class="modes"><div class="posters">${poster("setup", 1, "VS AI", "Play a full offline match") + poster("Practice", 9, "Practice", "Repeat a specific decision") + poster("Learn", 42, "Learn to play", "Play through four guided lessons")}</div>
 <div class="locks">${btn("online", ico("users") + " Find Match", "cta") + btn("combos","Combo decks") + btn("Challenges", "Challenges") + btn("Campaign", "Campaign") + (rankedEnabled ? btn("ranked","Ranked") : btn("", ico("lock") + " Rank · Locked", "", true))}</div></div>`,
      "Fight",
      btn("format", "Rules"),
    );
  const ai = opponent(),
    d = defaultDeck();
  return view(
    "VS AI",
    "Choose opponent · " + rules.version,
    `<div class="posters">${opponents.map((a, i) => poster("ai:" + i, a.art, a.name, "Opponent", menu.selection === i, "ai-" + i)).join("")}</div>
 <div class="summary" aria-label="${esc(ai.name)}">${opponentOptions()}
 <h3>Your deck · ${esc(d.name)}</h3><div class="startActions">${btn("change", "Change deck")}${btn("start", "Start fight", "cta")}</div></div>`,
    "Fight",
  );
}
export function matchup(r: Run, done: boolean) {
  const ai = opponents[r.level],
    res = r.result;
  const d = r.setup.lists[0];
  if (done && res)
    return `<div class="versus outcome">${horizon()}<div class="resultArt">${artwork("card-"+d.ride[3],crest(deckArt(d),"outcome-"+d.id))}<b>${esc(info(sample(d.ride[3])).name)}</b></div><div><strong class="${res.won ? "good" : "bad"}">${res.won ? "Victory" : "Defeat"}</strong><h3>${esc(d.name)} / ${esc(r.profile.name)}</h3><p>${esc(res.reason)} · vs ${ai.name}</p><p>Turn ${res.turn} &nbsp; · &nbsp; ${res.damage}/6 damage &nbsp; · &nbsp; ${clock(r.elapsed)}</p><p class="finishStats">${esc(recapText(r))}</p>${r.test?"":`<small>Local level ${career(data).level} · ${career(data).next} matches to next level</small><br>`}${r.test ? btn("returnEditor", "Return to editor", "cta") + btn("Home", "Home") : btn("Home", "Home") + btn("analysisRun:0", "Match report") + btn("editResult", "Edit deck") + (r.campaign !== undefined ? btn("Campaign", "Campaign") : "") + btn("again", "Rematch", "cta")}</div></div>`;
  const still = data.prefs.reduced || data.prefs.presentation==="Reduced Motion" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  return `<div class="versus${still?" staticIntro":""}">${[r.profile,ai].map((a,i)=>{
    const list=r.setup.lists[i], boss=list.ride[3];
    return `<div class="entrant"><span aria-hidden="true" class="introBackdrop">${artwork("card-"+boss,"")}</span>
      <span class="ridePortrait">${artwork("card-"+boss,crest(a.art))}</span>
      <span class="versusAvatar">${crest(a.art,"card-"+a.art)}</span>
      <div>${badge(i?difficulties[r.difficulty??r.level]:campaignTitle(d.id)??"Player 01")}
      <h2>${esc(a.name)}</h2>${esc(list.name)}<br><small>${esc(list.nation)}</small></div></div>`;
  }).join("")}<strong>VS</strong>${btn("skipIntro","Skip intro ›","flat")}</div>`;
}
