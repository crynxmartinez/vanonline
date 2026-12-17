import {
  Sandbox,
  scenario,
  draftPractice,
  changeDeck,
  restore,
  relocate,
  type Setup,
} from "./sandbox-model";
import { builtins, problem, type Deck } from "./workshop";
import { recommendations } from "./recommendations";
import { actor, legal, type Seat } from "./game";
import { cards, info } from "./cards";
import { escapeText as esc, tile } from "./visuals";
import { skillBody } from "./skill-ui";
import { board, choices, button, option, editor } from "./sandbox-view";
import { importList } from "./lab-lists";
import "./sandbox.css";

const storageKey = "vanonline.sandbox.v1";
const hints = [
  "Try attacking with Silent Tom before or after Majesty moves both Blasters to Soul.",
  "Attack the Persona with The End, even through a guard. Flip 2 and discard its spare copy to Stand.",
  "Boost Stern into the Persona. Try No guard, pay Flip 2 and discard twice or Flip 1 and discard Stern. Retry with a guard.",
  "Boost Seifried. Call a grade 2 or 3 drive check into the open circle, even through a guard.",
  "Attack first with the left column. Use Rose to replace Rested Allies or fill empty circles.",
  "Hit the Persona with Riviere. Pay Flip 1 with the spare copy or Flip 2 to power up three Allies.",
];
type Panel = "play" | "edit" | "share" | "log" | "card" | "zones";

export function mountSandbox(
  root: HTMLElement,
  exit: () => void,
  index = 2,
  decks: Deck[] = [],
  practiceDeck?: Deck,
): () => void {
  const lists = [
    ...new Map(
      [
        ...builtins,
        ...recommendations,
        ...decks.filter((d) => !problem(d)),
      ].map((d) => [d.id, d]),
    ).values(),
  ];
  const initial = practiceDeck ? draftPractice(practiceDeck) : scenario(index);
  if (practiceDeck) index = -1;
  let game = new Sandbox(initial);
  const initialGame = game;
  const shell = document.createElement("section");
  shell.className = "sb";
  root.replaceChildren(shell);
  let panel: Panel = "play",
    draft: Setup | undefined,
    seat: Seat = 0,
    key = 0;
  let ai = -1,
    timer = 0;
  const field = (name: string) =>
    shell.querySelector<HTMLInputElement>('[data-edit="' + name + '"]')!.value;
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener("keydown", escape, true);
    shell.remove();
  };
  const close = () => {
    panel = "play";
    draft = undefined;
  };
  function escape(e: KeyboardEvent) {
    if (e.key !== "Escape" || !shell.isConnected) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (panel === "play") {
      stop();
      exit();
    } else {
      close();
      paint();
    }
  }
  function content() {
    const s = game.state;
    const back = button("close", "Resume");
    switch (panel) {
      case "play":
        return choices(s);
      case "edit":
        return editor(draft!, restore(draft!), seat, lists);
      case "share":
        return (
          '<h2>Offline scenario</h2><div class="sb-scroll"><p>Saves both decks, both hands, the starting position and up to 256 decisions. Saving replaces this browser’s sandbox slot.</p>' +
          '<div class="sb-tools">' +
          button("save", "Save locally") +
          button("load", "Load save") +
          "</div>" +
          '<label>Scenario JSON<textarea spellcheck="false" data-edit="code" maxlength="100000" placeholder="Paste a scenario or export this one"></textarea></label>' +
          '<div class="sb-tools">' +
          button("export", "Export JSON") +
          button("import", "Import JSON") +
          "</div></div>" +
          back
        );
      case "log":
        return (
          "<h2>Timeline · " +
          game.cursor +
          '</h2><div class="sb-scroll">' +
          game.rows
            .slice()
            .reverse()
            .map(
              (r) =>
                "<p>#" +
                r.seq +
                " · T" +
                r.turn +
                " · P" +
                (r.seat + 1) +
                " · " +
                esc(r.text) +
                "</p>",
            )
            .join("") +
          s.log
            .slice()
            .reverse()
            .map((x) => "<p>" + esc(x) + "</p>")
            .join("") +
          "</div>" +
          back
        );
      case "card": {
        const c = cards[key];
        return (
          "<h2>" +
          esc(c.name) +
          '</h2><div class="sb-scroll"><div class="sb-detail">' +
          tile({ key, id: "detail" }) +
          "</div>" +
          c.skills
            .map(
              (skill) =>
                '<div class="sb-skill">' + esc(skill.timing) + " · " + skillBody(skill.text) + "</div>",
            )
            .join("") +
          "</div>" +
          back
        );
      }
      case "zones": {
        const p = s.players[seat];
        return (
          "<h2>P" +
          (seat + 1) +
          ' · Zones</h2><div class="sb-scroll">' +
          (["damage", "soul", "ride", "drop", "deck"] as const)
            .map(
              (z) =>
                "<p>" +
                z.toUpperCase() +
                " · " +
                p[z].length +
                "</p>" +
                [...p[z]]
                  .reverse()
                  .map((c) => button("card:" + c.key, info(c).name))
                  .join(""),
            )
            .join("") +
          "</div>" +
          back
        );
      }
    }
  }
  function paint(message = "") {
    window.clearTimeout(timer);
    const s = draft ? restore(draft) : game.state;
    const name = importList(
      (draft ?? game.setup).players[0].list,
      "preview",
    ).name;
    const automatic = panel === "play" && s.phase !== "over" && actor(s) === ai;
    const header =
      "<header>" +
      button("exit", "‹ Back") +
      '<b>Sandbox</b><select data-edit="preset" aria-label="Choose preset">' +
      (index < 0 ? option(-1, name + " · Custom", true) : "") +
      recommendations.map((d, i) => option(i, d.name, index === i)).join("") +
      "</select>" +
      button("undo", "Undo", !game.cursor || !!draft) +
      button("retry", "Retry", !!draft) +
      button("setup", "Setup", !!draft) +
      button("share", "Save / Share", !!draft) +
      "</header>";
    shell.innerHTML =
      header +
      '<div class="sb-body">' +
      board(s) +
      '<div class="sb-panel">' +
      (panel === "play"
        ? '<div class="sb-controls"><b>Turn ' +
          s.turn +
          " · P" +
          (s.active + 1) +
          '</b><select data-edit="ai" aria-label="Player control">' +
          ["Both manual", "P1 AI", "P2 AI"]
            .map((label, i) => option(i - 1, label, ai === i - 1))
            .join("") +
          "</select>" +
          button("log", "Log") +
          "</div>"
        : "") +
      content() +
      '<div class="sb-notice" role="status">' +
      esc(
        message ||
          (panel === "play"
            ? automatic
              ? "AI deciding…"
              : (game.rows.at(-1)?.text ??
                hints[index] ??
                (practiceDeck &&
                game === initialGame &&
                initial.phase === "main"
                  ? "Draft · Custom Main • Grade 3, two face-up damage per player. Use Setup to arrange your combo."
                  : undefined) ??
                "Offline practice · Both hands visible.")
            : ""),
      ) +
      "</div></div></div>";
    if (automatic) {
      shell
        .querySelectorAll<HTMLButtonElement>(".sb-choices button")
        .forEach((b) => (b.disabled = true));
      timer = window.setTimeout(() => {
        if (!shell.isConnected) return;
        try {
          game.auto();
          paint();
        } catch (err) {
          ai = -1;
          paint(errorText(err));
        }
      }, 650);
    }
  }
  const errorText = (e: unknown) =>
    e instanceof Error ? e.message : "Unable to complete this action.";
  function report(err: unknown) {
    shell.querySelector(".sb-notice")!.textContent = errorText(err);
  }
  function updateDraft(change: (d: Setup) => void) {
    const next = structuredClone(draft!);
    change(next);
    restore(next);
    draft = next;
  }
  shell.onchange = (event) => {
    const el = event.target as HTMLSelectElement;
    const v = Number(el.value),
      type = el.dataset.edit;
    try {
      if (type === "preset" && v >= 0) {
        game = new Sandbox(scenario(v));
        index = v;
        ai = -1;
        close();
      } else if (type === "ai") ai = v;
      else if (type === "deck" && v >= 0)
        updateDraft((d) => changeDeck(d, seat, lists[v]));
      else if (type === "turn") updateDraft((d) => (d.turn = v));
      else if (type === "active") updateDraft((d) => (d.active = v as Seat));
      else if (type === "phase")
        updateDraft((d) => (d.phase = el.value as Setup["phase"]));
      else return;
      paint();
    } catch (e) {
      paint(errorText(e));
    }
  };
  shell.onclick = (event) => {
    const control = (event.target as Element).closest<HTMLButtonElement>(
      "[data-sb]",
    );
    if (!control || control.disabled) return;
    const [op, arg] = control.dataset.sb!.split(":");
    const n = Number(arg);
    try {
      switch (op) {
        case "exit":
          stop();
          exit();
          return;
        case "close":
          close();
          break;
        case "move":
          game.play(legal(game.state)[n]);
          break;
        case "undo":
          ai = -1;
          game.undo();
          close();
          break;
        case "retry":
          ai = -1;
          game.retry();
          close();
          break;
        case "card":
          if (draft) {
            const id = control.dataset.copy;
            if (!id) return;
            seat = id.startsWith("S1-") ? 1 : 0;
            paint();
            const source = shell.querySelector<HTMLSelectElement>(
              '[data-edit="source"]',
            )!;
            source.value = id;
            source.focus();
            source.scrollIntoView({ block: "center" });
            return;
          }
          key = n;
          panel = "card";
          break;
        case "inspect":
          seat = n as Seat;
          if (!draft) panel = "zones";
          break;
        case "log":
        case "share":
          panel = op;
          break;
        case "setup":
          ai = -1;
          seat = 0;
          draft = structuredClone(game.setup);
          panel = "edit";
          break;
        case "seat":
          seat = n as Seat;
          break;
        case "move-card":
          updateDraft((d) =>
            relocate(d.players[seat], field("source"), field("destination")),
          );
          break;
        case "toggle":
          updateDraft((d) => {
            const p = d.players[seat],
              id = field("source");
            const flags = p.damage.includes(id)
              ? p.down
              : p.field.includes(id)
                ? p.rest
                : null;
            if (!flags) throw Error("Select a damage or field card first.");
            const i = flags.indexOf(id);
            if (i < 0) flags.push(id);
            else flags.splice(i, 1);
          });
          break;
        case "apply":
          game = new Sandbox(draft!);
          index = -1;
          close();
          break;
        case "save":
          localStorage.setItem(storageKey, game.save());
          paint("Scenario saved locally.");
          return;
        case "export": {
          const box = shell.querySelector("textarea")!;
          box.value = game.save();
          box.focus();
          box.select();
          shell.querySelector(".sb-notice")!.textContent =
            "JSON selected. Copy to share.";
          return;
        }
        case "load":
        case "import": {
          const raw =
            op === "load" ? localStorage.getItem(storageKey) : field("code");
          if (!raw)
            throw Error(
              op === "load"
                ? "No saved sandbox yet."
                : "Paste scenario JSON first.",
            );
          game = Sandbox.load(raw);
          ai = -1;
          index = -1;
          close();
          break;
        }
      }
      paint();
    } catch (e) {
      report(e);
    }
  };
  window.addEventListener("keydown", escape, true);
  paint();
  return stop;
}
