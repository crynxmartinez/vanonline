import { io } from "socket.io-client";
import { onlineMoves, type Move, type State } from "./game";
import type { Deck } from "./workshop";
import { escapeText as esc, portrait, sample } from "./visuals";
import "./online.css";
import type { Row } from "./events";
import { rankedRules } from "./ranked-types";

type Profile = { name: string; art: number };
type Connection = "connected" | "reconnecting" | "resyncing";
type Message = {
  op: string;
  version: number;
  token: string;
  match?: string;
  rev?: number;
  requestId?: string;
  cursor?: number;
};
export type Update = {
  status:
    | "idle"
    | "searching"
    | "found"
    | "playing"
    | "same"
    | "disabled"
    | "identity"
    | "error"
    | "superseded";
  events: Row[];
  seat: 0 | 1;
  cursor: number;
  oldest: number;
  reset: boolean;
  rejected?: boolean;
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
  ranked?: boolean;
  serverTime?: number;
  wide?: boolean;
};
const resumeKey = "vanonline.browser.match.v1";
export function hasOnlineMatch() {
  try {
    return (
      !!localStorage.getItem(resumeKey) &&
      !!localStorage.getItem("vanonline.browser.session")
    );
  } catch {
    return false;
  }
}
function markMatch(match?: string) {
  try {
    if (match) localStorage.setItem(resumeKey, match);
    else localStorage.removeItem(resumeKey);
  } catch {
    // The Home shortcut is optional. Existing guest identity still resumes from Find Match.
  }
}
type Send = (msg: Message) => Promise<Update>;
// On an uncertain write, inspect the authoritative board before considering
// a retry. The exact original command, including its ID, is the only retry.
export async function exchange(
  msg: Message,
  socket: Send | undefined,
  http: Send,
  recover: () => void,
) {
  if (!socket) return http(msg);
  try {
    return await socket(msg);
  } catch {
    recover();
    if (!msg.requestId) return http(msg);
    const current = await http({
      op: "sync",
      version: msg.version,
      token: msg.token,
      match: msg.match,
    });
    if (
      current.status !== "playing" ||
      current.match !== msg.match ||
      current.rev !== msg.rev ||
      current.state.phase === "over"
    )
      return current;
    return http(msg);
  }
}
export function mergeHistory(previous: Row[], answer: Update): Row[] {
  const rows = answer.reset
    ? []
    : previous.filter((r) => r.seq >= answer.oldest);
  for (const row of answer.events) {
    if (row.seq !== (rows.at(-1)?.seq ?? answer.oldest - 1) + 1)
      throw Error("History gap");
    rows.push({ ...row, seat: row.seat === answer.seat ? 0 : 1 });
  }
  if ((rows.at(-1)?.seq ?? answer.oldest - 1) !== answer.cursor)
    throw Error("History gap");
  return rows;
}
const pad = (n: number) => String(n).padStart(2, "0");
function duration(ms: number) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60);
}
export function guestToken() {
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
  show: (s: State, opponent: Profile, matchId: string, submitted?:Deck) => void,
  exit: () => void,
  ranked = false,
) {
  const session = guestToken();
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
  let submitted:Deck|undefined;
  let last: Update | undefined;
  let events: Row[] = [],
    recovered = false,
    connection: Connection = "resyncing";
  let refresh = false;
  let closed = false,
    waiting = false,
    busy = false,
    after: "next" | "home" | undefined;
  let timer = 0;
  let clockOffset = 0;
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
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("online", resume);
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
        : hasOnlineMatch()
          ? "Resume Match"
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
      '</div><div class="matchBody"><small>LEGACY PREM &nbsp; / &nbsp; ' +
      (ranked ? "RANKED" : "CASUAL PVP") +
      "</small><h2>" +
      title +
      "</h2>" +
      selection +
      "<p>" +
      esc(chosen.nation) +
      " &nbsp; · &nbsp; " +
      (idle ? "15 min per player" : "<span data-count></span>") +
      (searching && last?.wide
        ? " · Few players online. Searching the widest range."
        : "") +
      '</p><div class="matchActions">' +
      controls +
      "</div></div></section>";
    if (!dialog.open) dialog.showModal();
    updateTime();
  }
  function updateTime() {
    document
      .querySelectorAll<HTMLElement>("[data-connection]")
      .forEach((el) => {
        el.dataset.connection = connection;
        if (el.matches("span"))
          el.textContent =
            connection === "connected"
              ? "Synced"
              : connection === "reconnecting"
                ? "Reconnecting…"
                : "Connecting…";
      });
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
          frame.time[i] -
            (i === frame.running ? Date.now() + clockOffset - frame.at : 0),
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
  function reconnect(next: Connection) {
    connection = next;
    updateTime();
    notice(
      next === "connected"
        ? ""
        : next === "resyncing"
          ? "Resyncing…"
          : "Reconnecting…",
    );
  }
  async function http(msg: Message): Promise<Update> {
    if (closed) throw Error("Closed");
    const response = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("Connection");
    return response.json();
  }
  let chain = Promise.resolve();
  function send(op: string, moves?: Move[]) {
    if (closed || waiting || (op === "sync" && busy)) return;
    if(op==="find") submitted=structuredClone(chosen);
    const decision = op === "move" || op === "surrender";
    if (decision && (last?.status !== "playing" || connection !== "connected"))
      return;
    const msg = {
      version: 1,
      token: session,
      op,
      ranked: op === "find" ? ranked : undefined,
      rules: op === "find" && ranked ? rankedRules : undefined,
      match: last?.match,
      rev: refresh && op === "sync" ? undefined : last?.rev,
      cursor: refresh ? undefined : last?.cursor,
      requestId: decision ? crypto.randomUUID() : undefined,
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
        if (op !== "sync" && last?.match !== msg.match) return;
        if (decision && (!last || last.rev !== msg.rev || refresh)) return;
        if (refresh) reconnect("resyncing");
        const answer = await exchange(
          msg,
          socket.connected
            ? (data) => socket.timeout(7000).emitWithAck("play", data)
            : undefined,
          http,
          () => reconnect("resyncing"),
        );
        if (closed) return;
        if (answer.status === "disabled" || answer.status === "identity") {
          refresh = false;
          last = { ...answer, status: "idle" };
          draw();
          notice(
            answer.status === "disabled"
              ? "Ranked entry is closed."
              : "Recover your account before joining Ranked.",
          );
          return;
        }
        if (answer.ranked !== undefined) ranked = answer.ranked;
        if (answer.serverTime) clockOffset = answer.serverTime - Date.now();
        if (answer.status === "error") {
          if(op==="find")submitted=undefined;
          notice("Request rejected. Check your deck or try again.");
          refresh = true;
          return;
        }
        const resuming = connection !== "connected" || refresh;
        refresh = false;
        reconnect("connected");
        if (answer.status === "same") return;
        const old = last;
        if(old?.match && old.match!==answer.match || answer.status==="playing"&&op==="find") submitted=undefined;
        if (answer.status === "superseded") {
          submitted=undefined;
          last = undefined;
          events = [];
          after = undefined;
          draw();
          refresh = true;
          notice("Session changed. Checking your current match…");
          return;
        }
        if (answer.status === "playing") {
          const same = old?.match === answer.match && old.status === "playing";
          if (same && answer.rev < old.rev) return;
          events = mergeHistory(same ? events : [], answer);
          recovered =
            resuming || !same || answer.reset || answer.rev !== old.rev + 1;
          last = answer;
          markMatch(answer.match);
          if (answer.rejected)
            notice("The decision changed. Showing the current board.");
          if (same && answer.rev === old.rev && answer.cursor === old.cursor)
            return;
          onlineMoves.set(answer.state, answer.moves);
          dialog.close();
          show(answer.state, answer.opponent, answer.match, submitted);
          updateTime();
          return;
        }
        const expired = hasOnlineMatch() && !after;
        markMatch();
        last = answer;
        events = [];
        if(answer.status==="idle")submitted=undefined;
        if (answer.status === "idle" && after) {
          if (after === "home") return close();
          after = undefined;
          draw();
          queueMicrotask(() => send("find"));
        } else if (
          old?.status !== answer.status ||
          old.wide !== answer.wide ||
          old.accepted !== answer.accepted ||
          old.match !== answer.match ||
          op === "find"
        )
          draw();
        if (expired && answer.status === "idle")
          notice("This match expired or was closed in another tab.");
      } catch {
        if (!closed) reconnect("reconnecting");
        refresh = true;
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
            (refresh ||
              (last?.status !== "idle" && last?.state?.phase !== "over"))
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
  function resume() {
    if (
      closed ||
      document.hidden ||
      waiting ||
      busy ||
      last?.status === "idle" ||
      last?.state?.phase === "over"
    )
      return;
    reconnect("resyncing");
    send("sync");
  }
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
  socket.on("disconnect", () => {
    if (!closed && last?.status === "playing" && last.state.phase !== "over")
      reconnect("reconnecting");
  });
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
  notice("Connecting…");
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
      return waiting || refresh || connection !== "connected";
    },
    get events() {
      return events as readonly Row[];
    },
    get oldest() {
      return last?.oldest ?? 1;
    },
    get connection() {
      return connection;
    },
    get recovered() {
      return recovered;
    },
    get ranked() {
      return ranked;
    },
  };
}
