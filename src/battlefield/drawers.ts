import { type State, names, actor, other } from "../game";
import { ui } from "./state";
import { action, shieldInPlay, shieldBadge } from "./markup";
import { escapeText as esc, tile, portrait } from "../visuals";
import { guardianCards } from "../match";
import { info, type Card, number } from "../cards";
import { resultDetail } from "../combat-ui";
import { isFieldZone, type FieldZone, zoneView, isSlide } from "../zones";
import { skillText } from "../skill-ui";
import { journal } from "./online";


export function eventHistory(s:State){
 const rows=ui.online?.events??journal.rows;
 if(!rows.length||ui.playback)return "";
 return action("filterEvents",ui.turnOnly?"All turns":"This turn","mini")+
 (rows[0].seq>1?"<small>Recent events from #"+rows[0].seq+"</small>":"")+
 rows.filter(e=>!ui.turnOnly||e.turn===s.turn).slice().reverse().map(e=>{
   const html="<small>"+names[e.seat]+" · Turn "+e.turn+" · "+esc(e.phase)+" · #"+e.seq+"</small>"+esc(e.text);
   const cls="eventRow side"+e.seat;
   return e.key?action("eventCard:"+e.key,html,cls):'<div class="'+cls+'">'+html+'</div>';
 }).join("");
}
export function panel(s: State) {
  if (!ui.zone) return "";
  const left = ["G Zone", "Order", "Bind", "Damage"].includes(ui.zone);
  let content = "";
  if (ui.zone === "Guardians") {
    const guards = guardianCards(s);
    const editable = ui.guardDraft && s.phase === "guard" && actor(s) === 0;
    content =
      "<p>" +
      guards.length +
      (guards.length === 1 ? " guard · +" : " guards · +") +
      (s.attack?.shield ?? 0) +
      "K" +
      (s.attack?.blocked ? " · Perfect" : "") +
      "</p>" +
      (editable ? "<p>Remove to return cards and costs.</p>" : "") +
      guards
        .map((c, i) => {
          const label = shieldInPlay(s, c);
          const inspect = action(
            "peek:" + other(s.active) + ":" + c.id,
            tile(c, "guard"),
            "thumb",
          );
          const fixed = s.attack?.fixedGuards ?? 0;
          const remove =
            editable && i >= fixed
              ? action(
                  "removeGuard:" + (i - fixed),
                  "Remove",
                  "mini",
                  "",
                  "Remove " + info(c).name,
                )
              : "";
          return `<div class="guardRow">${inspect}<div>${shieldBadge(label)}${remove}</div></div>`;
        })
        .join("") +
      (editable
        ? action("clearGuards", "Clear all", "quiet") +
          action("close", "Done", "quiet")
        : "");
  } else if (ui.zone === "Fight log") {
    content =
      (ui.playback
        ? ui.playback.events
            .slice(0, ui.frame)
            .map((e, i) =>
              action(
                "jump:" + (i + 1),
                i +
                  1 +
                  " · " +
                  (e.phase || "") +
                  " · " +
                  names[e.seat] +
                  " · " +
                  e.move.kind,
                "mini",
              ),
            )
            .reverse()
            .join("")
        : action("rules", "Rules", "quiet")) +
      (ui.playback ? "" : action("options", "Match options", "quiet")) +
      eventHistory(s) +
      (ui.run ? "<p>Turn " + s.turn + " · " + s.phase + "</p>" : "") +
      (ui.turnOnly&&!ui.playback?[]:s.log)
        .slice()
        .reverse()
        .map(
          (l, i) =>
            resultDetail(
              s.battles?.find((b) => b.logIndex === s.log.length - 1 - i),
            ) + logLine(s, l),
        )
        .join("");
  }
  const body = isFieldZone(ui.zone)
    ? zoneContent(s, ui.zone)
    : drawerHeader(
        ui.zone,
        ui.zone === "Fight log" ? action("newest", "↑ Newest", "mini") : "",
      ) + content;
  return `<div class="mask" data-action="close"></div><aside class="${left ? "l" : "r"}">${body}</aside>`;
}

export function publicLogCards(s: State) {
  return [
    ...s.players.flatMap((p) => [
      ...p.field,
      ...p.drop,
      ...p.soul,
      ...p.orders,
      ...p.bound,
      ...p.damage.filter((c) => c.up),
      ...p.g.filter((c) => c.up),
    ]),
    s.check,
    ...(s.attack ? guardianCards(s) : []),
  ].filter((c): c is Card => !!c);
}
export function logLine(s: State, line: string) {
  const card = publicLogCards(s).find((c) => line.includes(info(c).name));
  if (!card) return "<p>" + skillText(line) + "</p>";
  const title = info(card).name;
  const at = line.indexOf(title);
  return (
    "<p>" +
    skillText(line.slice(0, at)) +
    action("peek:0:" + card.id, esc(title), "logCard") +
    skillText(line.slice(at + title.length)) +
    "</p>"
  );
}
export function drawerHeader(title: string, tabs = "") {
  return `<header>${title}${action("close", "×", "x", "", "Close drawer")}${tabs}</header>`;
}

export function zoneContent(s: State, name: FieldZone) {
  const id = ui.zoneOwner;
  const p = s.players[id];
  const { cards, count } = zoneView(s, id, name);
  const tabbed = isSlide(name);
  const title = tabbed
    ? name
    : `<span class="zoneTitle side${id}">${id ? names[id] + "’s" : "Your"} ${name} · ${count}</span>`;
  const tabs = tabbed
    ? `<div class="zoneTabs" role="tablist" aria-label="${name} owner">${(
        [0, 1] as const
      )
        .map((seat) => {
          const active = seat === id;
          const label = seat ? names[seat] : "Mine";
          const size = zoneView(s, seat, name).count;
          return `<button class="side${seat}" id="owner-${seat}" role="tab" aria-controls="zoneCards" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-action="owner:${seat}">${label}<span>${size}</span></button>`;
        })
        .join("")}</div>`
    : "";

  const notes: string[] = [];
  if (name === "Deck") notes.push("Draw order hidden");
  if (name === "Ride Deck")
    notes.push(
      (id ? "Public history" : "Ride line & history") + " · " + count + " left",
    );
  if (name === "Soul") {
    notes.push(info(p.field[1]!).name);
    if (p.mate) notes.push("Legion mate · " + info(p.mate).name);
  }
  if (name === "G Zone" && p.heart) notes.push("Heart · " + info(p.heart).name);
  if (!cards.length && name !== "Deck") notes.push("Empty");

  const grid = cards
    .map((c) => {
      if (!c)
        return '<div class="back concealed" role="img" aria-label="Face-down card"></div>';
      let status = "";
      if (name === "G Zone") status = c.up ? "↑ Used · " : "↓ Ready · ";
      if (name === "Damage" && !c.up) status = "↓ Spent · ";
      return action(
        "peek:" + id + ":" + c.id,
        portrait(c, 0, status.replace(/ · $/, "")),
        "thumb",
        "",
        status + info(c).name,
      );
    })
    .join("");
  const panel = tabbed
    ? `id="zoneCards" role="tabpanel" aria-labelledby="owner-${id}" tabindex="0"`
    : "";
  return (
    drawerHeader(title, tabs) +
    `<section class="side${id} zoneList" ${panel}>${notes.map((note) => "<p>" + note + "</p>").join("")}<div class="group">${grid}</div></section>`
  );
}

export function publicRecap(s: State) {
  const recent=ui.online?.events.flatMap(e=>e.combat?.outcome?[e.combat]:[])??[];
  const last=recent.at(-1);
  const summary=last ? "<p>Last public battle · "+esc(last.outcome!)+" · "+number(last.attack)+" vs "+number(last.defense)+"</p>" : "";
  return "<p>Turn "+s.turn+" · You "+s.players[0].damage.length+"/6 · Opponent "+s.players[1].damage.length+"/6</p>"+summary;
}
