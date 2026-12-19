import { type Run, clock } from "../records";
import { identity, resetMatch, resetUI, storeSession } from "./lifecycle";
import { replayIndex, inReplayVideo } from "../replay-video";
import { ui } from "./state";
import { applyRecorded, type State } from "../game";
import { publicEvents } from "../events";
import { action, pane } from "./markup";
import { escapeText as esc } from "../visuals";
import { root } from "../hub";
import { render } from "./render";


export function replay(r: Run, moments = false, jump=0) {
  identity(r);
  const { initial, points } = replayIndex(r, inReplayVideo);
  resetMatch();
  ui.replayPoints = points;
  ui.playback = r;
  ui.reviewOpen = moments;
  ui.momentType = "Key";
  ui.rate = 1;
  ui.frame = 0;
  ui.game = initial;
  if(jump>0)seek(jump);else render(ui.game);
}
export function seek(next: number, autoplay=false) {
  if (!ui.playback) return;
  resetUI();
  const n = Math.max(0, Math.min(ui.playback.events.length, next));
  if (n === ui.playback.events.length) ui.playing = false;
  const point = n - (n % 16);
  let start = point;
  let state = ui.replayPoints.get(point)!;
  if (ui.game && ui.frame >= point && ui.frame <= n) {
    state = ui.game;
    start = ui.frame;
  }
  for (const e of ui.playback.events.slice(start, n)) state = applyRecorded(state, e.move);
  const previous = autoplay && n === ui.frame + 1 ? ui.game : undefined;
  ui.burst = previous ? publicEvents(previous,state,ui.playback.events[n-1].move).map((e,i)=>({...e,seq:i+1})) : [];
  ui.game = state;
  ui.frame = n;
  render(ui.game, previous, !!previous && !previous.check && !!ui.game.check);
}
export function transport(s: State) {
  const r = ui.playback!,
    end = r.events.length;
  const msg =
    action("stopReplay", "‹ Back") +
    action("prevFrame", "◀") +
    action("player", ui.playing ? "Pause" : "Play") +
    action("nextFrame", "▶");
  const last = r.events[ui.frame - 1];
  return `<div class="transport">${msg}<input id="scrub" aria-label="Replay decision" type="range" min="0" max="${end}" value="${ui.frame}"><small>${ui.frame}/${end} · ${clock(last?.at || 0)} / ${clock(r.elapsed)}</small>${action("moments", "Key turns")}${action("speed", ui.rate + "×")}${action("zone:Fight log", "Log")}${action("video", "↓ WebM", "videoLink", "", "Download full replay as WebM")}</div><div class="caption">${ui.frame === end ? esc(r.result?.reason) : "Turn " + s.turn + " · " + s.phase + " · " + (last?.move.kind || "Start")}</div>`;
}
export function openOptions(s: State) {
  clearTimeout(ui.timer);
  ui.resumeZone = ui.zone;
  ui.options = true;
  storeSession();
  ui.tick = 0;
  render(s);
  root.querySelector<HTMLButtonElement>('[data-action="resumePlay"]')?.focus({preventScroll:true});
}
export function matchMenu() {
  return pane(
    ui.confirmLeave
      ? "Surrender this match?"
      : ui.train
        ? "Practice options"
        : "Match options",
    ui.confirmLeave
      ? action("forfeit", "Surrender", "primary") +
          action("cancelQuit", "Cancel", "quiet")
      : (ui.online?'<p class="onlineNote"><span data-connection>'+esc(ui.online.connection)+'</span> · Online clocks keep running</p>':"")+action("resumePlay", "Resume", "primary") +
          action("readLog", "Fight log", "quiet") +
          action("preferences", "Settings", "quiet") +
          (ui.train
            ? action("retry", "Retry", "quiet") +
              action("exitTraining", "Exit", "quiet")
            : ui.challenge !== undefined
              ? action("retryChallenge", "Restart", "quiet") +
                action("leaveChallenge", "Exit", "quiet")
              : ui.branch
                ? action("retryBranch", "Retry decision", "quiet") +
                  action("returnReplay", "Original replay", "primary")
                : ui.run?.test
                  ? action("endTest", "Return to editor", "primary") +
                    action("quit", "Surrender", "quiet")
                  : (ui.online ? "" : action("saveExit", "Save & exit", "quiet")) +
                    action("quit", "Surrender", "quiet")),
  );
}
