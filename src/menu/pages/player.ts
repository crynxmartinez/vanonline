import { playerStats, recordModes } from "../../player";
import { menu } from "../state";
import { equipped } from "./fight";
import { escapeText as esc, artwork, crest, ico } from "../../visuals";
import { btn, view, playerTitle, select } from "../layout";
import { statistics } from "../../review";
import { opponents, clock } from "../../records";
import { data } from "../../hub";

export function playerPage() {
  const stats = playerStats(data, menu.recordMode);
  const deck = equipped();
  const art = data.profile.art;
  const filters = recordModes.map((mode) =>
    `<button type="button" class="key${mode === menu.recordMode ? " current" : ""}" data-ui="record:${mode}" aria-pressed="${mode === menu.recordMode}">${mode}</button>`
  ).join("");
  const recent = stats.recent.map((m) =>
    `<li><b class="${m.won ? "win" : "loss"}">${m.won ? "Win" : "Loss"}</b>
      <div><strong>${esc(m.opponent)}</strong><small>${m.mode}${m.deck ? " · " + esc(m.deck) : ""}</small></div>
      <small>Turn ${esc(m.turn)}</small>
      <small>${new Date(m.finished).toLocaleDateString(undefined, {month:"short",day:"numeric",year:"numeric"})}</small>
      ${m.replay === undefined ? "" : btn("watch:" + m.replay, "▷ Replay", "flat")}</li>`
  ).join("");
  const start = menu.recordMode === "Campaign" ? btn("Campaign", "Open campaign") : btn("Fight", "Find a fight");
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
      <div class="recordHead"><h3>Recent matches</h3>${menu.recordMode === "PvP" ? "<small>Results only</small>" : ""}</div>
      ${recent ? `<ol class="recordList" aria-label="Recent matches" tabindex="0">${recent}</ol>` :
        `<div class="recordEmpty">No ${menu.recordMode === "All" ? "" : menu.recordMode + " "}matches yet. ${start}</div>`}
    </section>`, "Player", btn("History", ico("scroll-text") + "Fight history ›"));
}

export function historyPage() {
  const summary = statistics(data.history, menu.group);
  const tools =
    '<div class="reviewTools">' +
    btn("importReplay", "Import replay") +
    '<input hidden id="replayFile" type="file" accept=".json">' +
    select(
      "VS AI stats",
      "group",
      ["Deck revision", "Opponent", "Nation", "Date", "Starting position"],
      menu.group,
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
        (menu.filterHistory !== "All" &&
          ![a.name, result.won ? "Victory" : "Defeat"].includes(menu.filterHistory))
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
      menu.filterHistory,
    ),
  );
}
