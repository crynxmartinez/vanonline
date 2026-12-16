import { beats, verdict, type Combat, type GuardFace } from "./battle-scene";
import { number, type Card } from "./cards";
import { anchor, fly } from "./card-motion";
import { cardMotions } from "./motion";
import { shieldLines } from "./battle";
import { guardianCards } from "./match";
import { powerChanges, slotX, slotY } from "./combat-ui";
import type { PublicEvent } from "./events";
import { other, type State, type Seat } from "./game";
import { lift } from "./skill-motion";
import { artwork, short, sample } from "./visuals";
import "./presentation.css";

type Step = { kind: string; ms: number; run: (ms: number) => void };
export type Played = {
  owned: Set<string>;
  skills: Set<number>;
  power: boolean;
  battle: boolean;
  cost: boolean;
};

function tag(parent: Element, cls: string, label = "") {
  const el = document.createElement("div");
  el.className = cls;
  el.textContent = label;
  parent.append(el);
  return el;
}
function face(node: Element, key: number) {
  const art = tag(node, "beatArt");
  art.innerHTML = artwork("card-" + key, "", true);
}
function at(el: HTMLElement, seat: Seat, slot: number) {
  el.style.left = slotX(slot) / 21.6 + "%";
  el.style.top = slotY(seat, slot) / 10 + "%";
}
function guardian(arena: HTMLElement, g: GuardFace, i: number, n: number) {
  const el = tag(arena, "guardFace");
  el.style.left = 77.7 + "%";
  if (n > 1) {
    el.style.top = 43.5 + (i - (n - 1) / 2) * Math.min(11, 46 / (n - 1)) + "%";
    el.style.zIndex = String(73 + n - i);
  }
  face(el, g.key);
  const label = short(sample(g.key)) + " · +" + g.shield + "K";
  el.setAttribute("aria-label", label);
  tag(el, "guardValue", "+" + g.shield + "K");
  return el;
}

// Keep the actual guards visible across drive checks and interactive windows.
export function mountGuards(arena: HTMLElement, s: State) {
  const a = s.attack;
  if (!a || (s.phase === "guard" && !a.pendingPass)) return;
  const rows = shieldLines(s);
  const faces = guardianCards(s);
  faces.forEach((c, i) => {
    const node = guardian(
      arena,
      {
        key: c.key,
        shield: rows.find((l) => l.unitId === c.id)?.amount ?? 0,
        source: "hand",
        dest: "hold",
      },
      i,
      faces.length,
    );
    node.style.left = "20.8%";
  });
}

export function preparePresentation(
  arena: HTMLElement,
  before: State,
  after: State,
  events: PublicEvent[],
  speed: number,
  reduced: boolean,
  tile: (c: Card) => string,
) {
  const steps: Step[] = [];
  const played: Played = {
    owned: new Set(),
    skills: new Set(),
    power: false,
    battle: false,
    cost: false,
  };
  const row = events.find((e) => e.combat);
  const frame = row?.combat;
  const changes = powerChanges(before, after);
  const unit = (s: Seat, i: number) =>
    arena.querySelector<HTMLElement>(`[data-action="unit:${s}:${i}"]`);
  const motion = (
    node: Element | null | undefined,
    frames: Keyframe[],
    ms: number,
    fill: FillMode = "none",
  ) => {
    if (!reduced)
      node?.animate(frames, {
        duration: ms,
        easing: "cubic-bezier(.2,.65,.35,1)",
        fill,
      });
  };
  function step(kind: string, ms: number, run: Step["run"]) {
    steps.push({ kind, ms: reduced ? Math.min(ms, 260) : ms / speed, run });
  }
  function status(text: string) {
    arena.querySelector(".beatBanner")?.remove();
    const banner = tag(arena, "beatBanner", text);
    banner.setAttribute("role", "status");
    return banner;
  }
  const cues = (after.skillCues ?? []).filter(
    (c) => c.seq > (before.skillCues?.at(-1)?.seq ?? 0),
  );
  let featured = false;
  function sources() {
    for (const c of cues) {
      const prior = before.players[c.seat].field[c.slot];
      // Newly placed cards are cued by skill-motion once their flight lands.
      if (
        c.slot >= 0 &&
        (!prior ||
          prior.key !== c.key ||
          (!c.departed && prior.id !== after.players[c.seat].field[c.slot]?.id))
      )
        continue;
      played.skills.add(c.seq);
      step("source", 360, (ms) => {
        const label = c.key === null ? "Hand skill" : short(sample(c.key));
        const node = unit(c.seat, c.slot)?.querySelector(".physical");
        motion(node, lift, ms);
        const title = status(c.kind + " · " + label);
        if (
          !featured &&
          c.key !== null &&
          (changes.length > 1 || c.slot === 1)
        ) {
          face(title, c.key);
          featured = true;
        }
        if (node) {
          const marker = tag(arena, "beatSource", c.kind);
          at(marker, c.seat, c.slot);
          marker.dataset.transient = "";
        }
      });
    }
  }
  function costs() {
    const paid = events.filter((e) => e.kind === "cost");
    if (!paid.length) return;
    played.cost = true;
    const motions = cardMotions(before, after).filter(
      (m) =>
        (m.kind === "flip" && m.from.zone === "damage") ||
        (m.to.zone === "drop" &&
          (m.from.zone === "soul" || m.from.zone === "hand")),
    );
    const payment = motions.filter((m) => !played.owned.has(m.id));
    if (!reduced) for (const m of payment) played.owned.add(m.id);
    step("cost", 250, (ms) => {
      status(paid.map((e) => e.text).join(" · "));
      if (reduced) return;
      for (const m of payment) {
        const from = anchor(arena, m.from, m.id),
          to = anchor(arena, m.to, m.id);
        const anim = fly(arena, m, from, to, 0, tile);
        anim.effect?.updateTiming({ duration: ms });
        if (
          m.from.zone === "damage" ||
          (m.from.zone === "hand" && !m.from.seat)
        )
          from.node?.classList.add("inTransit");
      }
    });
  }
  function powers() {
    if (!changes.length) return;
    played.power = true;
    const groups = new Map<string, typeof changes>();
    for (const change of changes) {
      const key = change.group;
      const group = groups.get(key) ?? [];
      group.push(change);
      groups.set(key, group);
    }
    for (const group of groups.values())
      step("power", 520, (ms) => {
        for (const { seat, from, start, end, label, duration } of group) {
          const delta = end - start;
          const el = tag(arena, "powerBeat" + (delta < 0 ? " loss" : ""));
          at(el, seat, from);
          el.setAttribute("role", "status");
          el.dataset.transient = "";
          const arrow = tag(el, "powerDirection", delta > 0 ? "❯❯" : "❮❮");
          tag(el, "powerDelta", (delta > 0 ? "+" : "") + number(delta));
          const range = tag(
            el,
            "powerRange",
            number(start) + " → " + number(end),
          );
          motion(
            range,
            [
              { opacity: 0.45, translate: "0 20%" },
              { opacity: 1, translate: "0 0" },
            ],
            ms * 0.32,
          );
          tag(el, "powerOrigin", label + (duration ? " · " + duration : ""));
          motion(
            arrow,
            [
              { translate: delta > 0 ? "0 45%" : "0 -45%", opacity: 0.2 },
              { translate: "0 0", opacity: 1 },
            ],
            ms * 0.8,
          );
          const node = unit(seat, from);
          motion(
            node?.querySelector(".physical"),
            [{ filter: "brightness(1.6)" }, { filter: "brightness(1)" }],
            ms,
          );
          const value = node?.querySelector("strong");
          if (value) {
            const t0 = performance.now();
            const roll = (t: number) => {
              if (!value.isConnected) return;
              const f =
                reduced || !el.isConnected
                  ? 1
                  : Math.min(1, Math.max(0, t - t0) / (ms * 0.48));
              value.textContent = number(Math.round(start + delta * f));
              if (f < 1) requestAnimationFrame(roll);
            };
            roll(t0);
          }
        }
      });
  }
  function battle(c: Combat, seat: Seat) {
    played.battle = true;
    const side = other(seat);
    const target = unit(side, c.to),
      attacker = unit(seat, c.from);
    const cards: HTMLElement[] = [];
    const origins = events.filter(
      (e) => e.origin !== undefined && e.seat === side,
    );
    let cursor = 0;
    const guards = c.guards.map((g) => {
      if (g.source === "drop") return g;
      const origin = origins[cursor++]?.origin;
      return origin !== undefined ? { ...g, source: origin } : g;
    });
    // A batch can skip the guard zone altogether in the received snapshots.
    // Claim each public destination once, including multiple identical copies.
    for (const g of guards) {
      if (g.source === "drop") continue;
      const old = before.attack?.guards ?? [];
      const dest =
        g.dest === "hold" ? after.attack?.guards : after.players[side][g.dest];
      const original = g.dest === "hold" ? [] : before.players[side][g.dest];
      const card =
        old.find((x) => x.key === g.key && !played.owned.has(x.id)) ??
        dest?.find(
          (x) =>
            x.key === g.key &&
            !played.owned.has(x.id) &&
            !original.some((y) => y.id === x.id),
        );
      if (card) played.owned.add(card.id);
    }
    function flight(
      el: HTMLElement,
      zone: GuardFace["source"] | GuardFace["dest"],
      out: boolean,
      ms: number,
    ) {
      if (zone === "hold") return;
      const pos = anchor(
        arena,
        {
          zone: typeof zone === "number" ? "field" : zone,
          index: typeof zone === "number" ? zone : 0,
          seat: side,
          rest: false,
          hidden: false,
        },
        "",
      );
      if (typeof zone === "number" && !out)
        pos.node?.closest(".unit")?.classList.add("spentGuard");
      const box = arena.getBoundingClientRect(),
        rect = el.getBoundingClientRect();
      const edge = {
        translate: `${box.left + pos.x - rect.left - rect.width / 2}px ${box.top + pos.y - rect.top - rect.height / 2}px`,
        scale: ".65",
        opacity: 0.2,
      };
      const center = { translate: "0 0", scale: "1", opacity: 1 };
      motion(el, out ? [center, edge] : [edge, center], ms, "forwards");
    }
    let score: HTMLElement;
    function setup() {
      arena.querySelectorAll(".guardFace").forEach((n) => n.remove());
      guards.forEach((g, i) =>
        cards.push(guardian(arena, g, i, guards.length)),
      );
      const middle = arena.querySelector<HTMLElement>(".middle")!;
      middle.inert = false;
      middle.innerHTML =
        '<div class="battleScore sceneScore" role="status"><button data-action="power:attack"><b></b><small></small></button><button class="forecastText" data-action="finishScene"><b></b><small></small></button><button data-action="power:defense"><b></b><small></small></button></div>';
      score = middle.firstElementChild as HTMLElement;
      for (const [index, who, slot, total] of [
        [0, seat, c.from, c.attack],
        [2, side, c.to, c.defense],
      ] as const) {
        const btn = score.children[index],
          u = before.players[who].field[slot];
        btn.firstElementChild!.textContent =
          (index ? "DEF " : "ATK ") + number(total);
        btn.lastElementChild!.textContent =
          index && c.shield ? "Shield +" + number(c.shield) : u ? short(u) : "";
      }
    }
    function caption(label: string, note: string) {
      score.children[1].firstElementChild!.textContent = label;
      score.children[1].lastElementChild!.textContent = note;
    }
    const path = seat ? "26%" : "-26%";
    const offset = Math.sign(slotX(c.to) - slotX(c.from)) * 1.8;
    const lunge = [{ translate: "0 0" }, { translate: offset + "cqw " + path }];
    const hit = c.outcome === "Hit" || c.outcome === "Ally retired";
    for (const b of beats(c, speed, reduced))
      steps.push({
        ...b,
        run: (ms) => {
          if (!score) setup();
          switch (b.kind) {
            case "lock":
              caption(guards.length ? "Guard locked" : "No guard", "Confirmed");
              if (!reduced)
                score.children[2].firstElementChild!.textContent =
                  "DEF " + number(c.defense - c.shield);
              cards.forEach((el, i) => {
                if (!before.attack?.guards.length && origins.length)
                  flight(el, guards[i].source, false, ms);
                else
                  motion(
                    el,
                    [{ scale: ".7", opacity: 0.4 }, { scale: "1" }],
                    ms,
                  );
              });
              break;
            case "count": {
              const value = score.children[2].firstElementChild!;
              const start = performance.now();
              const update = (t: number) => {
                if (!value.isConnected || arena.dataset.beat !== "count")
                  return;
                const remaining = Math.max(0, 1 - (t - start) / ms);
                value.textContent =
                  "DEF " + number(c.defense - Math.round(c.shield * remaining));
                if (remaining) requestAnimationFrame(update);
              };
              requestAnimationFrame(update);
              break;
            }
            case "strike":
              score.children[2].firstElementChild!.textContent =
                "DEF " + number(c.defense);
              caption("Attack", guards.length ? "Guarding" : "No guard");
              motion(attacker, lunge, ms, "forwards");
              break;
            case "contact":
              caption("Impact", guards.length ? "Guarding" : "No guard");
              target?.classList.add("contact", hit ? "through" : "held");
              break;
            case "result":
              caption(...verdict(c));
              score.classList.add(hit ? "hit" : "stopped");
              motion(
                attacker,
                [lunge[1], { translate: seat ? "0 -6%" : "0 6%" }, lunge[0]],
                ms * 0.52,
                "forwards",
              );
              motion(
                target,
                [{ filter: "brightness(1.65)" }, { filter: "brightness(1)" }],
                ms * 0.6,
              );
              break;
            case "cleanup":
              if (!c.outcome) caption("Guardians", "Resolved");
              target?.classList.remove("contact");
              status(
                [
                  ...new Set(
                    guards
                      .filter((g) => g.dest !== "hold")
                      .map((g) => "→ " + (g.dest === "g" ? "G Zone" : g.dest)),
                  ),
                ].join(" · "),
              );
              cards.forEach((el, i) => flight(el, guards[i].dest, true, ms));
              break;
          }
        },
      });
  }
  // On-hit activations belong after impact. A drive grant belongs before it.
  if (!frame?.outcome) sources();
  const costIndex = steps.length;
  if (!frame?.outcome || before.check) powers();
  if (frame && row) battle(frame, row.seat);
  if (frame?.outcome) {
    sources();
    if (!before.check) powers();
  }
  // Claim guards before cost flights so a simultaneous guard and discard
  // cannot generate two hand-to-Drop flights for the same card.
  const rest = steps.splice(costIndex);
  costs();
  steps.push(...rest);
  return { steps, played };
}

export function playSteps(
  arena: HTMLElement,
  steps: Step[],
  finish: () => void,
) {
  let timer = 0,
    watchdog = 0,
    index = 0,
    deadline = performance.now(),
    done = false;
  function stop(draw = true) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    document.removeEventListener("visibilitychange", hidden);
    if (draw) finish();
  }
  function hidden() {
    if (document.hidden) stop();
  }
  function advance() {
    if (done) return;
    if (index >= steps.length || !arena.isConnected) return stop();
    const step = steps[index++];
    try {
      arena
        .querySelectorAll("[data-transient],.beatBanner")
        .forEach((n) => n.remove());
      arena.dataset.beat = step.kind;
      step.run(step.ms);
      // A late animation frame may shorten travel, never the verdict.
      if (step.kind === "result") deadline = performance.now();
      deadline += step.ms;
      timer = window.setTimeout(
        advance,
        Math.max(0, deadline - performance.now()),
      );
    } catch (e) {
      console.error("Presentation interrupted", e);
      stop();
    }
  }
  document.addEventListener("visibilitychange", hidden);
  watchdog = window.setTimeout(
    () => stop(),
    steps.reduce((sum, x) => sum + x.ms, 800),
  );
  timer = window.setTimeout(advance, 0);
  return stop;
}
