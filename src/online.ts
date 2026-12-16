import { io } from "socket.io-client";
import { onlineMoves, type Move, type State } from "./game";
import type { Deck } from "./workshop";
import { escapeText as esc, portrait, sample } from "./visuals";
import "./online.css";

type Profile = { name: string; art: number };
type Update = {
  status: "idle" | "searching" | "found" | "playing" | "same" | "error";
  state: State;
  moves: Move[];
  opponent: Profile;
  match: string;
  rev: number;
  since: number;
  deadline: number;
  accepted: boolean;
  time: number[];
  at: number;
  running: number;
};
const pad = (n: number) => String(n).padStart(2, "0");
function duration(ms: number) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60);
}
function token() {
  const key = "vanonline.browser.session";
  let value = localStorage.getItem(key);
  if (!value) {
    value = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem(key, value);
  }
  return value;
}
export function matchmaking(
  decks: Deck[],
  equipped: string,
  profile: Profile,
  show: (s: State, opponent: Profile, matchId: string) => void,
  exit: () => void,
) {
  const session = token();
  const socket = io({
    path: "/api/fight",
    addTrailingSlash: false,
    transports: ["websocket"],
    reconnectionDelayMax: 15000,
    timeout: 5500,
  });
  const dialog = document.createElement("dialog");
  dialog.className = "matchFinder";
  document.body.append(dialog);
  let chosen = decks.find((d) => d.id === equipped) ?? decks[0];
  let last: Update | undefined;
  let closed = false,
    waiting = false,
    busy = false,
    after: "next" | "home" | undefined;
  let timer = 0;
  const banner = document.createElement("div");
  banner.className = "onlineNotice";
  banner.setAttribute("role", "status");
  document.body.append(banner);
  const button = (op: string, title: string, primary = false) =>
    '<button data-net="' +
    op +
    '" class="' +
    (primary ? "matchGo" : "") +
    '">' +
    title +
    "</button>";
  function close() {
    closed = true;
    clearTimeout(timer);
    clearInterval(ticker);
    socket.disconnect();
    dialog.remove();
    banner.remove();
    exit();
  }
  function draw() {
    if (last?.status === "playing") {
      dialog.close();
      return;
    }
    const found = last?.status === "found",
      searching = last?.status === "searching";
    const idle = !found && !searching;
    const title = found
      ? "Match found"
      : searching
        ? "Finding opponent"
        : "Find Match";
    const controls = found
      ? (last?.accepted
          ? "<strong>Waiting for opponent</strong>"
          : button("accept", "Accept", true)) + button("cancel", "Decline")
      : searching
        ? button("cancel", "Cancel search")
        : button("find", "Search", true) + button("close", "Back");
    const selection = idle
      ? '<select aria-label="Your deck">' +
        decks
          .map(
            (d, i) =>
              '<option value="' +
              i +
              '" ' +
              (chosen === d ? "selected" : "") +
              ">" +
              esc(d.name) +
              "</option>",
          )
          .join("") +
        "</select>"
      : "<strong>" + esc(chosen.name) + "</strong>";
    dialog.innerHTML =
      '<section><div class="matchCover">' +
      portrait(sample(chosen.cover ?? chosen.ride.at(-1)!), 0, "", "full") +
      '</div><div class="matchBody"><small>LEGACY PREM &nbsp; / &nbsp; CASUAL PVP</small><h2>' +
      title +
      "</h2>" +
      selection +
      "<p>" +
      esc(chosen.nation) +
      " &nbsp; · &nbsp; " +
      (idle ? "15 min per player" : "<span data-count></span>") +
      '</p><div class="matchActions">' +
      controls +
      "</div></div></section>";
    if (!dialog.open) dialog.showModal();
    updateTime();
  }
  function updateTime() {
    const mark = dialog.querySelector("[data-count]");
    if (mark && last)
      mark.textContent =
        last.status === "found"
          ? duration(last.deadline - Date.now())
          : duration(Date.now() - last.since);
    if (last?.status === "playing") {
      const frame = last;
      document.querySelectorAll<HTMLElement>("[data-clock]").forEach((el) => {
        const i = Number(el.dataset.clock);
        el.textContent = duration(
          frame.time[i] - (i === frame.running ? Date.now() - frame.at : 0),
        );
      });
    }
  }
  const ticker = window.setInterval(updateTime, 400);
  const notice = (text: string) => {
    banner.textContent = text;
    const target = dialog.open ? dialog : document.body;
    if (banner.parentElement !== target) target.append(banner);
  };
  let chain = Promise.resolve();
  function send(op: string, moves?: Move[]) {
    if (closed || (op === "sync" && busy)) return;
    const msg = {
      version: 1,
      token: session,
      op,
      match: last?.match,
      rev: last?.rev,
      moves,
      selection:
        op === "find"
          ? {
              deck: {
                units: chosen.units,
                ride: chosen.ride,
                nation: chosen.nation,
                team: chosen.team,
                g: chosen.g,
              },
              profile,
            }
          : undefined,
    };
    clearTimeout(timer);
    if (op !== "sync") {
      waiting = true;
      dialog.setAttribute("aria-busy", "true");
      dialog
        .querySelectorAll<
          HTMLButtonElement | HTMLSelectElement
        >("button,select")
        .forEach((el) => (el.disabled = true));
    }
    chain = chain.then(async () => {
      if (closed) return;
      busy = true;
      try {
        let answer: Update | undefined;
        if (socket.connected) {
          try {
            answer = await socket.timeout(7000).emitWithAck("play", msg);
          } catch {
            /* Recheck revision over HTTPS. */
          }
        }
        if (!answer) {
          const response = await fetch("/api/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(msg),
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) throw Error("Connection");
          answer = (await response.json()) as Update;
        }
        if (closed) return;
        if (answer.status === "error") {
          notice("Request rejected. Check your deck or try again.");
          if (last) last.rev = -1;
          return;
        }
        notice("");
        if (answer.status === "same") return;
        const old = last;
        last = answer;
        if (answer.status === "playing") {
          onlineMoves.set(answer.state, answer.moves);
          dialog.close();
          show(answer.state, answer.opponent, answer.match);
          updateTime();
        } else if (answer.status === "idle" && after) {
          if (after === "home") return close();
          after = undefined;
          draw();
          send("find");
        } else if (
          old?.status !== answer.status ||
          old.accepted !== answer.accepted ||
          old.match !== answer.match ||
          op === "find"
        )
          draw();
      } catch {
        notice("Connection lost. Retrying…");
        if (last) last.rev = -1;
      } finally {
        busy = false;
        if (op !== "sync") {
          waiting = false;
          dialog.removeAttribute("aria-busy");
          dialog
            .querySelectorAll<
              HTMLButtonElement | HTMLSelectElement
            >("button,select")
            .forEach((el) => (el.disabled = false));
        }
        if (!closed) {
          clearTimeout(timer);
          if (
            !waiting &&
            last?.status !== "idle" &&
            last?.state?.phase !== "over"
          )
            timer = window.setTimeout(
              () => send("sync"),
              last?.state?.phase === "drive" || last?.state?.phase === "damage"
                ? 500
                : 1300,
            );
        }
      }
    });
  }
  // Also poll by revision for rivals on a different Vercel instance.
  socket.on("changed", (revision: number) => {
    if (!waiting && revision !== last?.rev) send("sync");
  });
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    if (!waiting && last?.status === "idle") close();
  });
  dialog.addEventListener("change", (e) => {
    chosen = decks[Number((e.target as HTMLSelectElement).value)];
    draw();
  });
  dialog.onclick = (e) => {
    const op = (e.target as Element).closest<HTMLElement>("[data-net]")?.dataset
      .net;
    if (!op || waiting) return;
    if (op === "close") return close();
    send(op);
  };
  draw();
  send("sync");
  return {
    submit(moves: Move[]) {
      if (!waiting) send("move", moves);
    },
    quit() {
      if (!waiting) send("surrender");
    },
    finish(dest: "next" | "home") {
      if (!waiting) {
        after = dest;
        send("leave");
      }
    },
    get busy() {
      return waiting;
    },
  };
}
