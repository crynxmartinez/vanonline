import { roster } from "./roster";
import { rankedEnabled, openRanked, getAccount } from "./ranked";
import { progressAction, progressChip, progressPage, syncProgress } from "./progress-ui";
import { career, recapText } from "./journey";
import { openReport } from "./report";
import {
  campaignPage,
  campaignStage,
  chooseReward,
  applyRewards,
  campaignTitle,
  stars,
} from "./campaign";
import "./campaign.css";
import { challenges } from "./challenges";
import {matchReport} from "./match-report";
import { statistics, importReplay, exportReplay } from "./review";
import { downloadReplay } from "./replay-download";
import {
  relatedCards,
  advancedControls,
  readAdvanced,
  filterAdvanced,
  favoriteButton,
  toggleFavorite,
} from "./lab";
import { explainRule, skillList } from "./skill-ui";
import { info, number, rules } from "./cards";
import {
  builtins,
  problem,
  libraryFilters,
  findInLibrary,
  libraryCards,
  nation,
  typeOf,
  code,
  type Deck,
} from "./workshop";
import {
  beginRun,
  clock,
  defaults,
  loadData,
  saveData,
  fresh,
  opponents,
  type Run,
} from "./records";
import {
  artwork,
  crest,
  horizon,
  ico,
  face,
  triggerIcon,
  portrait,
  sample,
  escapeText as esc,
  unitIdentity,
} from "./visuals";
import "./skyline.css";
import "./studio.css";
import {bossButton} from "./boss-ui";
import "./player.css";
import { playerStats, recordModes, validPlayerName, type RecordMode } from "./player";
import { Studio } from "./studio";
import { cover, showcase } from "./deck-tools";

export const root = document.querySelector<HTMLElement>("#app")!;
let readFailed = false;
export const data = (() => {
  try {
    return loadData();
  } catch {
    readFailed = true;
    return fresh();
  }
})();
export function save() {
  try {
    if (readFailed) throw Error("Existing local data could not be read");
    saveData(data);
    document.querySelector("#storageWarning")?.remove();
    return true;
  } catch (e) {
    if (e instanceof Error && e.message.includes("newer")) readFailed = true;
    if (!document.querySelector("#storageWarning"))
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div id="storageWarning" role="alert">Temporary play · Save unavailable. Free storage or allow site data. <button id="retrySave">Retry</button></div>',
      );
    if (readFailed)
      document.querySelector("#storageWarning")!.innerHTML =
        'Storage changed or incompatible. Your previous save is protected. <button id="retrySave">Reload</button>';
    document.querySelector<HTMLElement>("#retrySave")!.onclick = () => {
      if (readFailed) location.reload();
      else save();
    };
    return false;
  }
}
if (readFailed) save();
import { chooseMode, presentations } from "./cinema";
export function motionPrefs() {
  const still=chooseMode(data.prefs,matchMedia("(prefers-reduced-motion: reduce)").matches)==="Reduced Motion";
  document.documentElement.classList.toggle("still", still);
  document.documentElement.classList.toggle(
    "shake",
    data.prefs.shake && !still,
  );
  document.documentElement.classList.toggle("brief", !data.prefs.hints);
  document.documentElement.style.setProperty(
    "--speed",
    String(data.prefs.speed),
  );
}
motionPrefs();
let audio: AudioContext | undefined;
const tones:Record<string,[number,number,OscillatorType]>={
  heartbeat:[92,42,"sine"],repair:[410,980,"sine"],final:[290,58,"triangle"],
  source:[370,880,"sine"],cost:[540,265,"triangle"],trigger:[620,1240,"sine"],
  block:[790,395,"sine"],break:[255,45,"sawtooth"],hit:[138,33,"triangle"],
  ride:[150,640,"triangle"],power:[420,660,"sine"]
};
let playingTone:OscillatorNode|undefined;
export function silenceScene(){
  playingTone?.disconnect();
  playingTone=undefined;
}
export function cueSound(key:string){
  const tone=tones[key];
  if(!tone||data.prefs.mute||!data.prefs.volume||!window.AudioContext||document.hidden)return;
  try{
    silenceScene();
    audio??=new AudioContext();
    if(audio.state!=="running"){void audio.resume().catch(()=>{});return}
    const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
    playingTone=osc;
    osc.type=tone[2];osc.frequency.setValueAtTime(tone[0],t);
    osc.frequency.exponentialRampToValueAtTime(tone[1],t+.14);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(data.prefs.volume*(key==="heartbeat"?.00025:key==="break"?.00022:.0006),t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.19);
    if(key==="heartbeat"){
      osc.frequency.setValueAtTime(79,t+.23);
      osc.frequency.exponentialRampToValueAtTime(40,t+.38);
      gain.gain.linearRampToValueAtTime(data.prefs.volume*.00018,t+.25);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.4);
    }
    osc.connect(gain).connect(audio.destination);osc.start();osc.stop(t+(key==="heartbeat"?.42:.2));
  }catch{silenceScene()}
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)silenceScene()});
export function sound(frequency = 650) {
  if (data.prefs.mute || !data.prefs.volume || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.frequency.value = frequency;
    osc.frequency.exponentialRampToValueAtTime(
      frequency * 0.58,
      audio.currentTime + 0.06,
    );
    gain.gain.value = data.prefs.volume * 0.00055;
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.095);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.1);
  } catch {
    console.warn("Local audio is unavailable");
  }
}
const tabs = ["Home", "Fight", "Decks", "Cards", "Player", "Settings"];
const icons = [
  "gem",
  "swords",
  "layers",
  "book-open",
  "users",
  "square-arrow-up",
];
export const btn = (id: string, content: string, cls = "", disabled = false) =>
  `<button type="button" data-ui="${esc(id)}" class="key ${cls}" ${disabled ? "disabled" : ""}>${content}</button>`;
const header = (title: string, sub = "", right = "") =>
  `<div class="cap">${btn("back", "‹", "return")}<h2>${esc(title)}</h2><small>${esc(sub)}</small>${right}</div>`;
const nav = (active = page) =>
  `<nav>${tabs.map((t, i) => btn(t, ico(icons[i]) + t, t === active ? "current" : "")).join("")}</nav>`;
function playerTitle() {
  const title = campaignTitle();
  return title ? `<small>${esc(title)}</small>` : "";
}
const nameBar = () =>
  `<div class="cap">${btn("profile", crest(data.profile.art, "profile-" + data.profile.art) + " " + esc(data.profile.name), "identity")}${playerTitle()}${progressChip(data)}${btn("mute", data.prefs.mute ? "Sound off" : "Sound on", "flat")}</div>`;
const titleLogo = `<div class="wordmark">VAN<span>ONLINE</span><small>✦ &nbsp; L E G A C Y &nbsp; P R E M &nbsp; ✦</small></div>`;
const view = (
  title: string,
  sub: string,
  body: string,
  active = page,
  right = "",
) =>
  header(title, sub, right) +
  `<div class="bodyGrid">${body}</div>` +
  (active ? nav(active) : "");
export const box = (title: string, html: string) =>
  `<div class="veil"><section role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${html}</section></div>`;
const rows = (list: string[], id: string, selected: number) =>
  `<div class="stackRows">${list.map((t, i) => btn(id + ":" + i, t + " <span>›</span>", selected === i ? "current" : "")).join("")}</div>`;
const select = (label: string, id: string, opts: string[], val: string) =>
  `<label>${label}<select data-filter="${id}">${opts.map((t) => `<option ${val === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
const badge = (s: string) => `<em class="flag">${esc(s)}</em>`;
const makeId = () => crypto.randomUUID();
export const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const decks = () => [...builtins, ...data.decks];
const byId = (id: string) => decks().find((d) => d.id === id) ?? builtins[0];
const deckArt = (d: Deck) => cover(d) || 1;
let page = "Title",
  modal = "",
  message = "",
  selection = 1,
  lesson = 0,
  drill = 0;
import {chips} from "./query-ui";
import {withoutClause} from "./card-query";
let classificationBack:{filters:typeof libraryFilters;advanced:string[];lastList:number;cursor:number}|undefined;
let filters = { ...libraryFilters },
  cursor = 0;
let linked = false,
  lastList = 0,
  historyIndex = -1,
  filterHistory = "All",
  historyScroll = 0,
  fromLearn = "Home",
  selectedArt = data.profile.art;
let pending: Run | undefined,
  result: Run | undefined,
  settingsBack: (() => void) | undefined;
let returnFromTraining = "Practice",
  returnFromReplay = "History";
let advanced: string[] = [],
  rivalId = "",
  rank = -1,
  group = "Deck revision",
  replacing: Run | undefined;
import {aiProfiles,type AIProfile} from "./ai-plans";
let personality:AIProfile="Adaptive";
const difficulties = ["Beginner", "Intermediate", "Advanced", "Expert"];
function rival() {
  const strategy = roster.find((x) => x.deck.id === rivalId);
  const deck =
    strategy?.deck ??
    data.decks.find((d) => d.id === rivalId && !problem(d)) ??
    builtins[opponent().deck];
  return {
    deck,
    style:
      strategy?.style ?? (deck.id === rivalId ? "Saved deck" : opponent().bio),
    difficulty: rank < 0 ? (strategy?.difficulty ?? selection) : rank,
    anchor: strategy?.anchor ?? deck.ride[3],
  };
}
function vs(d: Deck) {
  const x = rival();
  return {
    ...beginRun(d, x.deck, selection, seed(), data.profile),
    aiProfile:personality, difficulty: x.difficulty,
    anchor: x.anchor,
  };
}
import {mountRecommendations} from "./recommendations-ui";
import {hasOnlineMatch} from "./online";
let toolOpen=false;
function libraryTool(origin:string,initial=2){
 toolOpen=true;
 mountRecommendations(root,{
   saved:data.decks.filter(d=>!problem(d)),
   exit:()=>{toolOpen=false;go(origin)},
   copy:deck=>{toolOpen=false;studio.copyRecommendation(deck);go("Decks")},
   tryAI:deck=>{toolOpen=false;go(origin==="Decks"?"Fight":origin);requestMatch(vs(deck))},
   practice:index=>{void sandboxTool(()=>libraryTool(origin,index),index)}
 },initial);
}
async function sandboxTool(exit:()=>void,index=2){
 toolOpen=true;
 try{
   const {mountSandbox}=await import("./sandbox");
   mountSandbox(root,()=>{toolOpen=false;exit()},index,decks().filter(d=>!problem(d)));
 }catch(error){toolOpen=false;go("Practice");issue(error)}
}
function requestMatch(r: Run) {
  if (data.active) {
    replacing = r;
    return pop("Replace saved match?");
  }
  return kickoff(r);
}
function opponentOptions() {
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
    '</select></label><label>Style<select id="aiStyle">'+aiProfiles.map(p=>'<option '+(p===personality?'selected':'')+'>'+p+'</option>').join('')+'</select></label><label>Level<select id="difficulty">' +
    ["Auto", ...difficulties]
      .map(
        (n, i) =>
          '<option value="' +
          (i - 1) +
          '" ' +
          (rank === i - 1 ? "selected" : "") +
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
const equipped = () => byId(data.equipped);
const studio = new Studio(root, data, {
  toolOpen: (value: boolean) => { toolOpen = value },
  save,
  nav: () => nav("Decks"),
  close: () => go(linked ? "Detail" : studio.picker ? "Setup" : "Home"),
  use: () => go("Setup"),
  test: (d) =>
    kickoff({
      ...vs(d),
      test: true,
    }),
});
const defaultDeck = () => byId(studio.fight);
const opponent = () => opponents[selection];
const style = (k: number) =>
  k === 4 ? "fire" : k === 9 ? "void" : k === 42 ? "leaf" : "";
function hero(deck: Deck, tag: string) {
  const line = showcase(deck);
  return `<div class="hero ${style(line[1])}">${crest(line[1], tag)}<div class="fan">${line.map(key => face(key)).join("")}</div></div>`;
}
function lobby() {
  const d = equipped();
  if (page === "Title")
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
function poster(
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
function fight() {
  if (page === "Fight")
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
    `<div class="posters">${opponents.map((a, i) => poster("ai:" + i, a.art, a.name, "Opponent", selection === i, "ai-" + i)).join("")}</div>
 <div class="summary" aria-label="${esc(ai.name)}">${opponentOptions()}
 <h3>Your deck · ${esc(d.name)}</h3><div class="startActions">${btn("change", "Change deck")}${btn("start", "Start fight", "cta")}</div></div>`,
    "Fight",
  );
}
function library() {
  const ids = filterAdvanced(findInLibrary(filters), advanced);
  const unique = (a: string[]) => ["All", ...new Set(a)];
  return view(
    "Card library",
    ids.length + " results · " + rules.version,
    `<div class="summary filters"><input aria-label="Search cards" title="Search by name, race, clan, nation, skill or ID" id="search" type="search" placeholder="Name, race, skill or ID" value="${esc(filters.search)}">
 ${chips(filters.search)}${classificationBack?btn("returnClass","Back to card"):""}
 ${select("Nation", "nation", unique(libraryCards.map((c) => nation(c.clan)).sort()), filters.nation)}
 ${select(
   "Clan",
   "clan",
   unique(
     libraryCards
       .filter(
         (c) => filters.nation === "All" || nation(c.clan) === filters.nation,
       )
       .map((c) => c.clan)
       .sort(),
   ),
   filters.clan,
 )}
 ${select("Race", "race", unique(libraryCards.map((c) => c.race).sort()), filters.race)}
 ${select("Grade", "grade", ["All", "0", "1", "2", "3", "4"], filters.grade)}
 ${select("Type", "type", ["All", "Unit", "Trigger", "Order", "G unit"], filters.type)}
 ${select("Trigger", "trigger", unique(libraryCards.map((c) => c.trigger || "None")), filters.trigger)}
 ${advancedControls(advanced)}${btn("reset", "Clear filters")}</div>
 <div class="library rack">${ids.map((k) => btn("card:" + k, portrait(sample(k), 0, "", "library") + `<small>${code(k)}${!info({ key: k }).playable ? " · Preview" : info({ key: k }).practice ? " · Adapted" : ""}</small>`, "cardKey")).join("") || "<p>No matches. " + btn("reset", "Clear filters") + "</p>"}</div>`,
    "Cards",
  );
}
function copies(d: Deck, key: number) {
  return (
    (d.units.find(([k]) => key === k)?.[1] || 0) +
    [...d.ride, ...d.g].filter((k) => k === key).length
  );
}

let fullArt = false;
function details() {
  const ids = filterAdvanced(findInLibrary(filters), advanced),
    idx = ids.indexOf(cursor),
    c = info({ key: cursor });
  if (fullArt)
    return `<div class="fullArtView">
    <div>${btn("closeArt", "‹ Back", "flat")}<small>${code(cursor)} · ${idx + 1} / ${ids.length}</small><h2>${esc(c.name)}</h2>
    ${unitIdentity(c,true)}</div>
    ${artwork("card-" + cursor, face(cursor))}
    <div>${btn("prev", "‹ Previous", "flat", idx <= 0)}${btn("next", "Next ›", "flat", idx >= ids.length - 1)}</div>
  </div>`;
  const lists = decks().filter((d) => copies(d, cursor));
  return view(
    "Card details",
    idx + 1 + " / " + ids.length,
    `<div class="detailArt">${btn("prev", "‹", "flat", idx <= 0)}${face(cursor)}${btn("next", "›", "flat", idx >= ids.length - 1)}</div>
 <div class="summary details">
 <div class="ruleMeta"><small>${rules.version} · ${code(cursor)} · G${c.grade} · ${typeOf(cursor)}${c.trigger ? ` · ${triggerIcon(c.trigger)}${c.trigger}` : ""}</small>${badge(c.practice ? "Legacy adaptation" : c.era + " · Starter")}</div><h2>${esc(c.name)}</h2>${unitIdentity(c,true)}
 <h3>${number(c.power)} Power &nbsp; ${c.grade === 3 && !c.guard ? "" : `${number(c.guard)} Shield &nbsp; `}${["", "Single drive", "Twin drive", "Triple drive"][c.drive]}</h3>
 ${skillList(c.skills)}${bossButton(cursor)}${favoriteButton(cursor)}${relatedCards(cursor, true)}
 ${btn("fullArt", "View full art", c.playable ? "" : "cta")}
 ${c.playable ? btn("try", "Try in hand", "cta") + lists.map((d) => btn("linked:" + d.id, "View deck · " + esc(d.name))).join("") : ""}
 </div>`,
    "",
  );
}
const lessons = [
  "Opening hand",
  "Ride and call",
  "Boost by column",
  "Guard and check",
];
const drills = [
  "Opening hand",
  "Attacking with support",
  "Guard decisions",
  "Card practice",
];
const desc = [
  "Choose the cards to replace and confirm your first hand.",
  "Ride from your Ride Deck, then place a new Ally.",
  "Attack with a standing unit and support it directly from behind.",
  "Use shield to stop an attack. Watch how drive checks change the outcome.",
  "Choose any of the 476 base cards to try in a scripted position.",
];
function academy() {
  const learn = page === "Learn",
    idx = learn ? lesson : drill,
    index = learn ? lesson : [0, 2, 3, 4][drill],
    list = learn ? lessons : drills;
  return view(
    learn ? "Learn to play" : "Practice",
    learn
      ? data.lessons.filter((v) => v === 3).length + " / 4 complete"
      : "Pick a drill",
    rows(
      list.map((t, i) =>
        learn
          ? (data.lessons[i] === 3 ? "✓ " : "") +
            t +
            " · " +
            data.lessons[i] +
            "/3"
          : t,
      ),
      "pick",
      idx,
    ) +
      `<div class="lessonCover">${crest([1, 2, 42, 4, 9][index], "lesson-" + index)}<div>${badge(learn ? "Lesson 0" + (idx + 1) : "Practice")}<h2>${list[idx]}</h2><p>${desc[index]}</p>${btn("train", learn ? (data.lessons[idx] === 3 ? "Repeat lesson" : data.lessons[idx] ? "Resume lesson" : "Start lesson") : "Start drill", "cta")}${learn?"":btn("sandbox","Training Sandbox")}</div></div>`,
    "",
  );
}
let recordMode: RecordMode = "All";
function playerPage() {
  const stats = playerStats(data, recordMode);
  const deck = equipped();
  const art = data.profile.art;
  const filters = recordModes.map((mode) =>
    `<button type="button" class="key${mode === recordMode ? " current" : ""}" data-ui="record:${mode}" aria-pressed="${mode === recordMode}">${mode}</button>`
  ).join("");
  const recent = stats.recent.map((m) =>
    `<li><b class="${m.won ? "win" : "loss"}">${m.won ? "Win" : "Loss"}</b>
      <div><strong>${esc(m.opponent)}</strong><small>${m.mode}${m.deck ? " · " + esc(m.deck) : ""}</small></div>
      <small>Turn ${esc(m.turn)}</small>
      <small>${new Date(m.finished).toLocaleDateString(undefined, {month:"short",day:"numeric",year:"numeric"})}</small>
      ${m.replay === undefined ? "" : btn("watch:" + m.replay, "▷ Replay", "flat")}</li>`
  ).join("");
  const start = recordMode === "Campaign" ? btn("Campaign", "Open campaign") : btn("Fight", "Find a fight");
  return view("Player", "Saved on this device", `
    <section class="playerCard">
      ${artwork("card-" + art, crest(art))}
      <div class="playerInfo">
        ${playerTitle()}
        <h2>${esc(data.profile.name)}</h2>
        ${btn("profile", "Edit profile", "cta")}${btn("progress","Progress")}
      </div>
      ${btn("Decks", `<span><small>Equipped deck</small>${esc(deck.name)}</span> ›`, "playerDeck")}
    </section>
    <section class="playerRecord" aria-label="Match record">
      <div class="recordHead"><h3>Match record</h3><div role="group" aria-label="Filter matches">${filters}</div></div>
      <div class="recordNumbers" aria-live="polite">
        <div><b>${stats.played}</b>Played</div>
        <div><b class="win">${stats.wins}</b>Wins</div>
        <div><b class="loss">${stats.losses}</b>Losses</div>
        <div><b>${stats.rate === null ? "—" : stats.rate + "%"}</b>Win rate</div>
      </div>
      <div class="recordStreak"><span>Win streak <b>${stats.streak}</b></span><span>Best streak <b>${stats.best}</b></span></div>
      <div class="recordHead"><h3>Recent matches</h3>${recordMode === "PvP" ? "<small>Results only</small>" : ""}</div>
      ${recent ? `<ol class="recordList" aria-label="Recent matches" tabindex="0">${recent}</ol>` :
        `<div class="recordEmpty">No ${recordMode === "All" ? "" : recordMode + " "}matches yet. ${start}</div>`}
    </section>`, "Player", btn("History", ico("scroll-text") + "Fight history ›"));
}

function historyPage() {
  const summary = statistics(data.history, group);
  const tools =
    '<div class="reviewTools">' +
    btn("importReplay", "Import replay") +
    '<input hidden id="replayFile" type="file" accept=".json">' +
    select(
      "VS AI stats",
      "group",
      ["Deck revision", "Opponent", "Nation", "Date", "Starting position"],
      group,
    ) +
    '</div><div class="statLine">' +
    (summary
      .map(
        ([k, v]) =>
          "<span>" +
          esc(k) +
          " · " +
          v.wins +
          "/" +
          v.total +
          " wins · " +
          Math.round((100 * v.wins) / v.total) +
          "%</span>",
      )
      .join("") || "No regular matches yet") +
    "</div>";
  const rows = data.history
    .map((r, i) => {
      const result = r.result!,
        a = opponents[r.level];
      if (
        !a ||
        !result ||
        (filterHistory !== "All" &&
          ![a.name, result.won ? "Victory" : "Defeat"].includes(filterHistory))
      )
        return "";
      return `<div class="entryRow"><b class="${result.won ? "good" : "bad"}">${result.won ? "Victory" : "Defeat"}</b><span>${r.imported ? "Imported" : r.campaign !== undefined ? "Campaign" : a.name}</span><span>${esc(r.setup.lists[0].name)}</span><small>${new Date(result.finished).toLocaleDateString()}</small><span>${result.turn}</span><span>${clock(r.elapsed)}</span>${btn("analysisRun:" + i, "Report", "flat")}${btn("watch:" + i, "▷ Replay", "flat")}${btn("video:" + i, "↓ WebM", "flat videoLink")}${btn("exportReplay:" + i, "JSON", "flat")}${btn("erase:" + i, "Delete", "flat")}</div>`;
    })
    .join("");
  return view(
    "Fight history",
    "Local replays",
    `<div class="history">${tools}<div class="entryRow"><small>Result</small><small>Opponent</small><small>Your deck</small><small>Date</small><small>Turns</small><small>Length</small></div>${rows || "<p>No matches here yet. " + btn("Fight", "Choose a fight", "cta") + "</p>"}</div>`,
    "Player",
    select(
      "Show",
      "history",
      ["All", "Victory", "Defeat", "Elia", "Rin", "Lyra"],
      filterHistory,
    ),
  );
}
function settings() {
  const p = data.prefs;
  const toggle = (
    k:
      | "mute"
      | "stepEffects"
      | "reduced"
      | "shake"
      | "hints"
      | "warnRide"
      | "warnAttack"
      | "warnReplace"
      | "warnDiscard"
      | "warnLethal"
      | "confirm",
    label: string,
  ) =>
    btn(
      "toggle:" + k,
      label + "<b>" + (p[k] ? "On" : "Off") + "</b>",
      p[k] ? "current" : "",
    );
  return view(
    "Settings",
    "Saved on device",
    `<div class="summary prefs"><h3>Audio</h3>${toggle("mute", "Mute all")}<label>Sound effects <output>${p.volume}%</output><input id="volume" type="range" min="0" max="100" value="${p.volume}"></label><small>Music · Disabled &nbsp; / &nbsp; Voice · Disabled</small>${btn("defaults", "Restore defaults")}<h3>Warn before</h3>${toggle("warnRide", "Skipping a ride") + toggle("warnAttack", "Leaving attacks unused") + toggle("warnReplace", "Replacing an Ally") + toggle("warnDiscard", "Discarding a Sentinel") + toggle("warnLethal", "Risking lethal damage")}</div>
 <div class="summary prefs"><h3>Gameplay</h3>
 ${select("Presentation","presentation",[...presentations],chooseMode({...p,reduced:false}))}
 ${p.presentation==="Learning"?toggle("stepEffects","Step through effects · offline"):""}
 ${select("Animation speed", "speed", ["0.5", "1", "1.5", "2"], String(p.speed))}
 ${toggle("reduced", "Reduced motion") + toggle("hints", "Skill explanations") + toggle("confirm", "Confirm attacks") + toggle("shake", "Screen shake")}</div>`,
    settingsBack ? "" : "Settings",
    btn("report", "Report &amp; feedback", "cta"),
  );
}
function matchup(r: Run, done: boolean) {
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
function popup() {
  if (!modal) return "";
  let content = "";
  const input = (value: string) =>
    `<input aria-label="Name" id="name" maxlength="24" value="${esc(value)}" placeholder="Enter a name">`;
  switch (modal) {
    case "Match report":
      content=matchReport(data,data.history[historyIndex],btn);
      break;
    case "Progress":
      content=progressPage(data,equipped());
      break;
    case "Export private replay?":
      content =
        "<p>This file contains both deck lists, hidden decisions and the shuffle seed. Share only after the match with people you trust.</p>" +
        btn("download", "Save JSON", "cta");
      break;
    case rules.version:
      content = `<p>All cards from ${rules.eras.join(", ")} use the same Legacy Prem rules. You can mix clans within one nation. Named cards still require an exact match.</p>
        <p><b>Deck</b> · ${rules.main} Main, ${rules.rides} Ride and up to ${rules.gMax} G cards. One GB8 maximum. Include ${rules.triggers} triggers across Main and Ride.</p>
        <p><b>Battle</b> · Grade 3 starts at ${rules.base3}K. Triggers give +${rules.trigger}K. A qualifying Persona Ride draws one card.</p>
        <p>Ignore Limit Break and Generation Break thresholds. Pay costs and meet other conditions. Over Triggers, Energy skills and Imaginary Gift skills are excluded.</p>`;
      break;
    case "Profile": {
      const options = [...new Set([data.profile.art, deckArt(equipped()), 1, 42, 4, 9, 47, 3002, 4001, 4008, 5009, 7001])].slice(0, 10);
      content =
        `<label class="profileName" for="name">Display name ${input(data.profile.name)}</label>
         <div id="profileError" role="alert"></div>
         <div class="avatars" role="group" aria-label="Choose a portrait">${options.map((k) =>
           `<button type="button" class="key${selectedArt === k ? " current" : ""}" data-ui="art:${k}" aria-label="${esc(info(sample(k)).name)}" aria-pressed="${selectedArt === k}">${artwork("card-" + k, crest(k), true)}</button>`
         ).join("")}</div>` +
        btn("profileSave", "Save profile", "cta");
      break;
    }
    case "Delete replay?":
      content = btn("removeReplay", "Delete result and replay", "danger");
      break;
    case "Replace saved match?":
      content =
        "<p>Your previous unfinished match will be lost.</p>" +
        btn("replace", "Start new match", "danger");
      break;
    default:
      content = "<p>" + esc(message) + "</p>";
  }
  return box(
    modal,
    content +
      btn("cancel", modal === "Leave editor?" ? "Keep editing" : "Back"),
  );
}

type Hooks = {
  online: (decks: Deck[], selected: string, ranked?: boolean) => void;
  launch: (r: Run) => void;
  training: (index: number, guided: boolean, card?: number) => void;
  replay: (r: Run, moments?: boolean,jump?:number) => void;
  challenge: (index: number) => void;
};
let hooks: Hooks,
  openingTimer = 0;
function paint() {
  if (page === "Decks") return studio.paint();
  const previous = (document.activeElement as HTMLElement)?.dataset.ui;
  root.className = "menuRoot";
  const html =
    page === "Campaign"
      ? view("Campaign", "Offline", campaignPage(equipped().name), "Fight")
      : page === "Challenges"
        ? view(
            "Challenges",
            "Practice · " +
              challenges.reduce((n, _, i) => n + stars(i), 0) +
              " / 10 stars",
            '<div class="challengeList">' +
              challenges
                .map((c, i) =>
                  btn(
                    "scenario:" + i,
                    "<b>" +
                      (i + 1) +
                      " · " +
                      esc(c.name) +
                      "</b><span>" +
                      esc(c.objective) +
                      "</span><strong>" +
                      "★".repeat(stars(i)) +
                      "☆".repeat(2 - stars(i)) +
                      "</strong>",
                  ),
                )
                .join("") +
              "</div>",
            "Fight",
          )
        : page === "Title" || page === "Home"
          ? lobby()
          : page === "Fight" || page === "Setup"
            ? fight()
            : page === "Cards"
              ? library()
              : page === "Detail"
                ? details()
                : page === "Player"
                  ? playerPage()
                : page === "History"
                  ? historyPage()
                  : page === "Settings"
                    ? settings()
                    : page === "Versus"
                      ? matchup(pending!, false)
                      : page === "Result"
                        ? matchup(result!, true)
                        : academy();
  root.innerHTML = `<div class="console screen${page}" ${modal ? "inert" : ""}>${html}</div>${popup()}`;
  syncProgress(root);
  if (page === "Cards") root.querySelector(".library")!.scrollTop = lastList;
  if (page === "History")
    root.querySelector(".history")!.scrollTop = historyScroll;
  if (previous && !modal)
    root
      .querySelector<HTMLElement>('[data-ui="' + CSS.escape(previous) + '"]')
      ?.focus({ preventScroll: true });
  if (modal)
    root.querySelector<HTMLElement>(".veil input,.veil button")?.focus();
}
function go(next: string) {
  fullArt = false;
  if (!settingsBack) applyRewards();
  page = next;
  modal = "";
  clearTimeout(openingTimer);
  paint();
}
function pop(text: string) {
  modal = text;
  paint();
}
export function issue(error: unknown) {
  message = error instanceof Error ? error.message : "Please try again.";
  pop("Unable to continue");
}
export function endScreen(r: Run) {
  result = r;
  go("Result");
}
export function dismissMatchSettings(){
  settingsBack=undefined;
}
export function settingsOverlay(back: () => void) {
  settingsBack = back;
  go("Settings");
}
export function exitBoard(destination = "Home") {
  go(
    destination === "replay"
      ? returnFromReplay
      : destination === "practice"
        ? returnFromTraining
        : destination,
  );
}
function kickoff(r: Run) {
  pending = r;
  go("Versus");
  openingTimer = window.setTimeout(
    () => handle("skipIntro"),
    data.prefs.reduced ? 500 : 1750,
  );
}
function launch(r: Run) {
  clearTimeout(openingTimer);
  root.className = "";
  try {
    hooks.launch(r);
  } catch (e) {
    page = page === "Versus" ? "Setup" : "Home";
    issue(e);
  }
}
function training(index: number, guided: boolean, key?: number) {
  returnFromTraining = page;
  root.className = "";
  hooks.training(index, guided, key);
}
function back(): void {
  if (modal) return pop("");
  if (settingsBack) {
    const cb = settingsBack;
    settingsBack = undefined;
    return cb();
  }
  if (page === "Decks") return studio.back();
  if (page === "Detail" && fullArt) return handle("closeArt");
  if (page === "Detail") return go("Cards");
  if (page === "Versus" && pending?.test) return go("Decks");
  if (page === "Learn") return go(fromLearn);
  if (page === "Versus") return go("Setup");
  if (page === "Title") return;
  go(
    (
      {
        Home: "Title",
        History: "Player",
        Setup: "Fight",
        Practice: "Fight",
        Challenges: "Fight",
        Campaign: "Fight",
      } as Record<string, string>
    )[page] || "Home",
  );
}
function handle(id: string) {
  const [op, v] = id.split(":"),
    i = Number(v);
  if (tabs.includes(op)) {
    linked = false;
    if (op === "Decks") studio.open();
    lastList = 0;
    historyScroll = 0;
    if (op === "Fight") studio.fight = data.equipped;
    return go(op);
  }
  if (progressAction(op,i,equipped())) return pop("Progress");
  if(op==="combos")return libraryTool(page);
  if(op==="sandbox")return void sandboxTool(()=>go("Practice"));
  if (page === "Decks") return studio.handle(id);
  switch (op) {
    case "buildBoss": studio.open();go("Decks");return studio.handle(id);
    case "report":
      return openReport(settingsBack ? "match" : "menu");
    case "online":
      return hooks.online(decks().filter(d=>!problem(d)),data.equipped);
    case "ranked":
      if (rankedEnabled) openRanked(()=>hooks.online(decks().filter(d=>!problem(d)),data.equipped,true));
      return;
    case "quick":
      return requestMatch(vs(equipped()));
    case "favoriteCard":
      toggleFavorite(i);
      return paint();
    case "analysisRun":
      historyIndex=i;
      return pop("Match report");
    case "editPlayed":
      modal="";
      studio.copyRecommendation(data.history[historyIndex].setup.lists[0]);
      return go("Decks");
    case "jumpBattle":
      modal="";
      historyScroll=root.querySelector(".history")?.scrollTop || 0;
      returnFromReplay=page;
      root.className="";
      return hooks.replay(data.history[historyIndex],false,i);
    case "editResult": {
      const id = result!.setup.lists[0].id;
      if (!decks().some((x) => x.id === id))
        return issue(
          Error(
            "The original deck was deleted. Open Decks to create another list.",
          ),
        );
      studio.open(false, id);
      go("Decks");
      return studio.handle("edit:" + id);
    }
    case "Campaign":
    case "Challenges":
      return go(op);
    case "reward":
      chooseReward(i);
      applyRewards();
      return paint();
    case "scenario":
      root.className = "";
      return hooks.challenge(i);
    case "campaign": {
      const st = campaignStage(i);
      if (!st) return;
      const x = roster.find((r) => r.anchor === st.anchor)!;
      const difficulty = Math.max(x.difficulty, i >= 7 ? 2 : 0);
      return requestMatch({
        ...beginRun(
          equipped(),
          st.deck ?? x.deck,
          Math.min(2, difficulty),
          seed(),
          data.profile,
        ),
        anchor: st.anchor,
        difficulty,
        campaign: i,
      });
    }
    case "importReplay":
      return root.querySelector<HTMLInputElement>("#replayFile")?.click();
    case "video":
      void downloadReplay(data.history[i]);
      return;
    case "exportReplay":
      historyIndex = i;
      return pop("Export private replay?");
    case "download": {
      const a = document.createElement("a");
      a.download = "VanOnline-replay.json";
      a.href = URL.createObjectURL(
        new Blob([exportReplay(data.history[historyIndex])], {
          type: "application/json",
        }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return pop("");
    }
    case "returnEditor":
      return go("Decks");
    case "cancel":
      return pop("");
    case "back":
      return back();
    case "History":
      historyScroll = 0;
      return go("History");
    case "record":
      recordMode = recordModes.find((mode) => mode === v) ?? "All";
      return paint();
    case "profile":
      selectedArt = data.profile.art;
      return pop("Profile");
    case "art":
      selectedArt = i;
      root
        .querySelectorAll('[data-ui^="art:"]')
        .forEach((el) => {
          const active = el.getAttribute("data-ui") === id;
          el.classList.toggle("current", active);
          el.setAttribute("aria-pressed", String(active));
        });
      return;
    case "profileSave": {
      const input = root.querySelector<HTMLInputElement>("#name")!;
      const name = input.value.trim();
      if (!validPlayerName(name)) {
        root.querySelector("#profileError")!.textContent = "Use 1–24 characters. Leave out <, > and &.";
        input.focus();
        return;
      }
      const previous = data.profile;
      data.profile = { name, art: selectedArt };
      if (!save()) {
        data.profile = previous;
        return;
      }
      return pop("");
    }
    case "mute":
      data.prefs.mute = !data.prefs.mute;
      break;
    case "defaults":
      data.prefs = { ...defaults };
      motionPrefs();
      break;
    case "toggle": {
      const k = v as
        | "mute"
        | "stepEffects"
        | "reduced"
        | "shake"
        | "hints"
        | "warnRide"
        | "warnAttack"
        | "warnReplace"
        | "warnDiscard"
        | "warnLethal"
        | "confirm";
      data.prefs[k] = !data.prefs[k];
      motionPrefs();
      break;
    }
    case "Learn":
      fromLearn = page;
      return go("Learn");
    case "Practice":
      return go("Practice");
    case "pick":
      if (page === "Learn") lesson = i;
      else drill = i;
      return paint();
    case "train":
      if (page === "Practice" && drill === 3) {
        filters = { ...libraryFilters };
        return handle("Cards");
      }
      return training(
        page === "Learn" ? lesson : [0, 2, 3][drill],
        page === "Learn",
      );
    case "fullArt":
    case "closeArt":
      fullArt = op === "fullArt";
      paint();
      root
        .querySelector<HTMLElement>(
          fullArt ? '[data-ui="closeArt"]' : '[data-ui="fullArt"]',
        )
        ?.focus();
      return;
    case "try":
      if (!info({ key: cursor })?.playable) return;
      return training(-1, false, cursor);
    case "format":
      return pop(rules.version);
    case "setup":
      return go("Setup");
    case "ai":
      selection = i;
      return paint();
    case "change":
      linked = false;
      studio.open(true);
      return go("Decks");
    case "resume":
      if (data.active) launch(data.active);
      return;
    case "start":
      replacing = undefined;
      if (data.active) return pop("Replace saved match?");
      return handle("replace");
    case "replace": {
      if (replacing) {
        const r = replacing;
        replacing = undefined;
        return kickoff(r);
      }
      const a = defaultDeck(),
        b = rival().deck;
      if (problem(a) || problem(b)) throw Error(problem(a) || problem(b));
      return kickoff(vs(a));
    }
    case "skipIntro":
      if (page === "Versus" && pending) launch(pending);
      return;
    case "again":
      if (result)
        return requestMatch({
          anchor: result.anchor,
          aiProfile:result.aiProfile, difficulty: result.difficulty,
          campaign: result.campaign,
          ...beginRun(
            result.setup.lists[0],
            result.setup.lists[1],
            result.level,
            seed(),
            data.profile,
          ),
        });
      return;
    case "linked":
      linked = true;
      studio.open(false, v);
      return go("Decks");
    case "returnClass":
      if(classificationBack){({filters,advanced,cursor,lastList}=classificationBack);classificationBack=undefined;return go("Detail");}return;
    case "class0":case "class1":case "class2":{
      classificationBack={filters:{...filters},advanced:[...advanced],lastList,cursor};
      const field=(["race","clan","nation"] as const)[Number(op.slice(-1))];
      filters={...libraryFilters,search:field+':"'+info(sample(i))[field]+'"'};
      advanced=[];lastList=0;return go("Cards");
    }
    case "unfilter":filters.search=withoutClause(filters.search,i);lastList=0;return paint();
    case "reset":
      advanced = [];
      filters = { ...libraryFilters };
      lastList = 0;
      return paint();
    case "inspect":
    case "card":
      cursor = i;
      lastList = root.querySelector(".library")?.scrollTop ?? lastList;
      return go("Detail");
    case "next":
    case "prev": {
      const ids = filterAdvanced(findInLibrary(filters), advanced);
      const next = ids[ids.indexOf(cursor) + (op === "next" ? 1 : -1)];
      if (next === undefined) return;
      cursor = next;
      return paint();
    }
    case "erase":
      historyIndex = i;
      return pop("Delete replay?");
    case "removeReplay":
      data.history.splice(historyIndex, 1);
      modal = "";
      break;
    case "review":
    case "watch":
      historyScroll = root.querySelector(".history")?.scrollTop || 0;
      returnFromReplay = page;
      root.className = "";
      hooks.replay(data.history[i], op === "review");
      return;
    default:
      return;
  }
  save();
  paint();
}
export function mount(h: Hooks) {
  applyRewards();
  hooks = h;
  root.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button || button.disabled) return;
    sound();
    if (button.dataset.rule) return explainRule(button);
    if (button.dataset.ui)
      try {
        handle(button.dataset.ui);
      } catch (error) {
        issue(error);
      }
  });
  root.addEventListener("input", (e) => {
    if(toolOpen)return;
    const el = e.target as HTMLInputElement;
    if (modal === "Profile" && el.id === "name" && validPlayerName(el.value))
      root.querySelector("#profileError")!.textContent = "";
    if (page === "Decks") return studio.input(el);
    if (el.id === "search") {
      filters.search = el.value;
      lastList = 0;
      const pos = el.selectionStart;
      paint();
      const input = root.querySelector<HTMLInputElement>("#search")!;
      input.focus();
      input.setSelectionRange(pos, pos);
    }
    if (el.id === "volume") {
      data.prefs.volume = +el.value;
      root.querySelector("output")!.textContent = el.value + "%";
      save();
    }
  });
  root.addEventListener("change", (e) => {
    if(toolOpen)return;
    const el = e.target as HTMLSelectElement,
      k = el.dataset.filter;
    if (page === "Decks") return studio.change(el);
    if (el.id === "replayFile") {
      const file = (el as unknown as HTMLInputElement).files?.[0];
      if (!file) return;
      if (file.size > 1000000) return issue(Error("Replay exceeds 1 MB"));
      void file
        .text()
        .then((t) => {
          const r = importReplay(t);
          data.history.unshift(r);
          save();
          if (root.classList.contains("menuRoot")) paint();
        })
        .catch(issue);
      return;
    }
    if (el.id === "rival") {
      rivalId = el.value;
      return paint();
    }
    if (el.id === "aiStyle" && aiProfiles.includes(el.value as AIProfile)) {
      personality=el.value as AIProfile;
      return paint();
    }
    if (el.id === "difficulty") {
      rank = Number(el.value);
      return paint();
    }
    if (k === "group") {
      group = el.value;
      return paint();
    }
    if (el.hasAttribute("data-lab-filter")) {
      advanced = readAdvanced(root);
      lastList = 0;
      return paint();
    }
    if (!k) return;
    if (k === "history") {
      filterHistory = el.value;
      historyScroll = 0;
    } else if(k==="presentation"){
      data.prefs.presentation=chooseMode({presentation:el.value,reduced:false});
      data.prefs.reduced=false;
      motionPrefs();
      save();
    } else if (k === "speed") {
      data.prefs.speed = +el.value;
      motionPrefs();
      save();
    } else {
      if (
        k === "nation" &&
        el.value !== "All" &&
        filters.clan !== "All" &&
        nation(filters.clan) !== el.value
      )
        filters.clan = "All";
      filters[k as keyof typeof filters] = el.value;
      lastList = 0;
    }
    paint();
  });
  window.addEventListener("keydown", (e) => {
    if(toolOpen)return;
    if (!root.classList.contains("menuRoot")) return;
    if (
      page === "Detail" &&
      !modal &&
      ["ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      e.preventDefault();
      return handle(e.key === "ArrowLeft" ? "prev" : "next");
    }
    if (e.key === "Escape") {
      e.preventDefault();
      back();
    }
    if (page === "Title" && ["Enter", " "].includes(e.key) && !e.repeat) {
      e.preventDefault();
      go("Home");
    }
  });
  paint();
}
