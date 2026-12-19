import { beats, verdict, type Combat, type GuardFace } from "./battle-scene";
import { clashFaces, mountDuelists, react } from "./duelists";
import { info, number, type Card } from "./cards";
import {
  expanded,
  accent,
  signature,
  rideTime,
  travelRate,
  type Presentation,
} from "./cinema";
import { compareBattle, support, unitCritical, unitLines } from "./battle";
import { restrained } from "./expansion-power";
import "./cinema.css";
import { anchor, fly } from "./card-motion";
import { cardMotions } from "./motion";
import { shieldLines } from "./battle";
import { guardianCards } from "./match";
import { powerChanges, slotX, slotY } from "./combat-ui";
import type { PublicEvent } from "./events";
import { actor, other, power, type State, type Seat } from "./game";
import { lift } from "./skill-motion";
import { artwork, short, sample } from "./visuals";
import { createAttackFx, outcomeOf, playAttackBeat, type AttackFx } from "./fx/attack";
import { hash } from "./fx/rng";
import { layer } from "./fx/layer";
import { rideFx, type RideKind } from "./fx/scenes";
import "./presentation.css";
import "./persona-feedback.css";
import {
  fractureVisible,
  lastStandSeats,
  personaFeedback,
  strainedGuard,
} from "./persona-feedback";

type Step = { kind: string; ms: number; run: (ms: number) => void };
export type Played = {
  owned: Set<string>;
  skills: Set<number>;
  power: boolean;
  battle: boolean;
  cost: boolean;
  status?: boolean;
  shattered?: boolean;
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
    el.style.top = 41.1 + (i - (n - 1) / 2) * Math.min(11, 46 / (n - 1)) + "%";
    el.style.zIndex = String(73 + n - i);
  }
  face(el, g.key);
  const label = short(sample(g.key)) + " · +" + g.shield + "K";
  el.setAttribute("aria-label", label);
  tag(el, "guardValue", "+" + g.shield + "K");
  return el;
}

function formGuard(
  el: HTMLElement,
  side: Seat,
  slot: number,
  i: number,
  count: number,
) {
  // Stack toward the back row, leaving the center score and Drop clear.
  const row = i % 3,
    column = Math.floor(i / 3);
  const right = slot % 3 === 2;
  const sign = right && column > 0 ? -1 : 1;
  const space = slot % 3 === 0 ? 34 : 16;
  const step = Math.min(5.7, space / Math.max(1, Math.ceil(count / 3) - 1));
  const offset = sign * (9.8 + (sign < 0 ? column - 1 : column) * step);
  el.style.left = slotX(slot) / 21.6 + offset + "%";
  el.style.top = slotY(side, slot % 3) / 10 + (side ? -1 : 1) * row * 9.6 + "%";
}

function formShield(arena: HTMLElement, side: Seat, slot: number) {
  const barrier = tag(arena, "guardBarrier");
  at(barrier, side, slot);
  barrier.setAttribute("aria-hidden", "true");
  barrier.innerHTML = `<svg viewBox="0 0 120 120" fill="none">
    <path class="plate" d="M60 4 109 18V57Q109 94 60 116Q11 94 11 57V18Z"/>
    <path class="rim" d="M60 10 103 23V57Q103 89 60 109Q17 89 17 57V23Z"/>
    <path class="brace" d="M5 29v32l6 13M115 29v32l-6 13M32 18 60 10 88 18M38 96l22 13 22-13"/>
    <path class="fracture" d="M60 4 51 31l15-6-9 23 16-5-4 18M59 37l-27-3-21 17M72 45l21 12 15-2"/>
  </svg>`;
  if (side) barrier.classList.add("upper");
  return barrier;
}

// Draw inside the existing physical card so the fracture follows its
// orientation. The name, Power, badges and actual artwork stay intact.
function crackPersona(target: HTMLElement, spread: number) {
  const face = target.querySelector(".physical");
  if (!face || face.querySelector(".fracturedGlass")) return;
  target.classList.add("shattered");
  const glass = document.createElement("span");
  glass.className = "fracturedGlass";
  glass.setAttribute("aria-hidden", "true");
  glass.innerHTML = `<svg viewBox="0 0 100 140" preserveAspectRatio="none">
    <path fill="#e4fcff66" d="M44 56 19 39 0 11 36 44ZM47 57 63 25 74 0 62 43ZM54 57 82 39 100 40 71 54ZM49 64 67 84 78 112 61 93ZM42 65 25 82 0 90 16 79Z"/>
    <path fill="#081f4866" d="M43 62 24 64 0 49 19 53ZM54 66 70 70 100 98 73 83ZM45 68 38 102 27 121 39 85Z"/>
    <g fill="none" stroke-linejoin="bevel">
      <path class="glassMain" pathLength="1" d="M46 60 33 42 25 40 0 11M46 60 45 33 37 22 39 0M46 60 62 38 61 29 79 0M46 60 67 49 76 51 100 30M46 60 72 65 78 73 100 76M46 60 54 77 65 84 73 110 94 140M46 60 35 88 38 99 21 140M46 60 22 77 14 75 0 90M46 60 26 56 17 45 0 49"/>
      <path class="glassFine" d="M25 40 13 37 0 40M45 33 57 18 58 0M61 29 77 24 93 9M76 51 86 58 100 53M78 73 80 87 100 98M65 84 56 100 55 127M35 88 25 99 21 98 0 119M22 77 17 63 0 65M33 42 45 37 56 45 67 49 68 64 54 77 38 80 28 72 26 56Z"/>
    </g>
    <path fill="white" d="M45 34 49 53 67 40 53 57 81 61 54 64 62 82 48 68 35 89 41 67 20 71 39 60 25 47 43 55Z"/>
  </svg>`;
  face.append(glass);
  if (spread) {
    glass
      .querySelector(".glassMain")
      ?.animate([{ strokeDasharray: "0 1" }, { strokeDasharray: "1 0" }], {
        duration: spread,
        easing: "ease-out",
      });
    glass.animate(
      [{ filter: "brightness(2.5)" }, { filter: "brightness(1)" }],
      { duration: spread },
    );
  }
}

function scatterGlass(target: HTMLElement, ms: number, reverse = false) {
  const pieces = tag(target, "glassSpray");
  pieces.setAttribute("aria-hidden", "true");
  // Unequal slivers fan out from the same impact point as the fracture.
  for (const [x, y, turn] of [
    [-6, -3, -96],
    [5, -4, 140],
    [3, 5, 72],
    [-5, 2, 202],
    [-1, -5, 36],
    [6, 1, -48],
    [-3, 5, -154],
    [4, -2, 261],
    [-4, -1, 135],
  ]) {
    const chip = document.createElement("i");
    pieces.append(chip);
    chip.animate(
      [
        { transform: "scale(.25)", opacity: 1 },
        {
          transform: `translate(${x * 0.64}cqw,${y * 0.58}cqw) rotate(${turn * 0.5}deg)`,
          opacity: 1,
          offset: 0.42,
        },
        {
          transform: `translate(${x}cqw,${y + 0.65}cqw) rotate(${turn}deg) scale(.45)`,
          opacity: 0,
        },
      ],
      {
        duration: ms,
        easing: "ease-out",
        direction: reverse ? "reverse" : "normal",
        fill: "both",
      },
    );
  }
}

function reinforce(barrier: HTMLElement) {
  barrier.classList.add("perfect");
  barrier.classList.remove("strained");
  if (barrier.querySelector(".aegis")) return;
  barrier.querySelector("svg")?.insertAdjacentHTML(
    "beforeend",
    `
    <g class="aegis">
      <path d="M60 17 96 28V54Q96 83 60 101Q24 83 24 54V28Z"/>
      <path d="M11 57 24 54 17 39M109 57 96 54 103 39M60 4V17M60 101V116"/>
      <path d="M5 46 0 50V73L20 95M115 46 120 50V73L100 95"/>
    </g>`,
  );
}
function disperse(barrier: HTMLElement, ms: number) {
  const ripple = tag(barrier, "guardRipple");
  ripple.animate(
    [
      { scale: ".3", opacity: 1 },
      { scale: "1.55", opacity: 0 },
    ],
    { duration: ms, fill: "both" },
  );
  barrier
    .querySelector("svg")
    ?.animate(
      [
        { scale: ".94" },
        { scale: "1.12", filter: "brightness(3)", offset: 0.34 },
        { scale: "1.35", opacity: 0 },
      ],
      { duration: ms, fill: "both" },
    );
}

function finishGlass(target: HTMLElement, ms: number) {
  target.classList.add("finishing", "spotlit");
  const card = target.querySelector<HTMLElement>(".physical");
  if (!card) return;
  crackPersona(target, 0);
  if (!ms) return;
  // Adjacent facets meet at the same point as the original fracture.
  const edges = [
    [0, 0],
    [39, 0],
    [79, 0],
    [100, 0],
    [100, 21],
    [100, 54],
    [100, 100],
    [67, 100],
    [21, 100],
    [0, 100],
    [0, 64],
    [0, 35],
    [0, 0],
  ];
  const parts = tag(card, "finalPieces");
  parts.setAttribute("aria-hidden", "true");
  const face = card.querySelector<HTMLElement>(".picture");
  const glass = card.querySelector<HTMLElement>(".fracturedGlass");
  if (!face || !glass) return;
  glass
    .querySelector(".glassFine")
    ?.animate([{ strokeDasharray: "0 120" }, { strokeDasharray: "120 0" }], {
      duration: ms * 0.2,
      easing: "ease-out",
    });
  for (const [i, [x, y]] of edges.slice(1).entries()) {
    const [u, v] = edges[i];
    const shard = tag(parts, "glassFacet");
    shard.style.clipPath =
      "polygon(46% 43%, " + u + "% " + v + "%, " + x + "% " + y + "%)";
    shard.append(face.cloneNode(true), glass.cloneNode(true));
    shard.animate(
      [
        { opacity: 0 },
        { opacity: 0, offset: 0.19 },
        { opacity: 1, offset: 0.2, transform: "none" },
        {
          opacity: 0.95,
          offset: 0.6,
          transform:
            "translate(" +
            (x + u - 92) * 0.35 +
            "%," +
            (y + v - 86) * 0.3 +
            "%)",
        },
        {
          opacity: 0,
          transform:
            "translate(" +
            (x + u - 92) +
            "%," +
            (y + v - 46) +
            "%) rotate(" +
            (i % 2 ? 38 : -34) +
            "deg)",
        },
      ],
      { duration: ms, fill: "both" },
    );
  }
  for (const layer of [face, glass])
    layer.animate(
      [
        { opacity: layer === glass ? 0.45 : 1 },
        { opacity: 1, filter: "brightness(2.6)", offset: 0.19 },
        { opacity: 0, offset: 0.2 },
        { opacity: 0 },
      ],
      { duration: ms, fill: "both" },
    );
}

export function mountPersona(
  arena: HTMLElement,
  s: State,
  previous: State | undefined,
  rate: number,
  reduced: boolean,
) {
  mountDuelists(arena, s);
  const persona = (seat: Seat) =>
    arena.querySelector<HTMLElement>('[data-action="unit:' + seat + ':1"]');
  for (const seat of lastStandSeats(s)) {
    const target = persona(seat);
    target?.classList.add("lastStand");
    arena.querySelector(".damage.side" + seat)?.classList.add("lastStand");
    if (
      previous &&
      !reduced &&
      previous.players[seat].damage.length < 5 &&
      !(
        previous.check &&
        previous.effectDone &&
        info(previous.check).trigger === "Heal"
      )
    )
      target?.animate(
        [
          { outlineColor: "transparent" },
          { outlineColor: "#ff6776", outlineOffset: ".45cqw" },
          { outlineColor: "transparent" },
        ],
        { iterations: 2, duration: 490 / rate },
      );
  }
  const seat = other(s.active),
    target = persona(seat);
  if (
    target &&
    fractureVisible(s) &&
    (s.players[seat].damage.length === 5 ||
      (s.check &&
        s.effectDone &&
        info(s.check).trigger === "Heal" &&
        s.players[seat].damage.length === 4))
  ) {
    crackPersona(target, 0);
    target.classList.add("faintGlass");
  }
}

// Keep the actual guards visible across drive checks and interactive windows.
export function mountGuards(arena: HTMLElement, s: State) {
  const a = s.attack;
  if (!a) return;
  const rows = shieldLines(s);
  const faces = guardianCards(s);
  // During targeting, leave the neighboring units fully tappable.
  const checking = s.phase === "drive" && faces.length > 0;
  if (checking) {
    const barrier = formShield(arena, other(s.active), a.to);
    barrier.classList.add("formed");
    if (a.blocked && a.perfectId) reinforce(barrier);
    else if (strainedGuard(s)) {
      barrier.classList.add("strained");
      const c = compareBattle(s);
      const label = arena.querySelector(".forecastText b");
      if (label)
        label.textContent =
          c.attack === c.defense ? "Equal Power" : "Power ahead";
    }
  }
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
    node.style.left = "23.65%";
    if (checking && !s.check && !s.steps.length)
      formGuard(node, other(s.active), a.to, i, faces.length);
    if (s.phase === "guard" && !a.pendingPass) {
      node.classList.add("draftGuard");
      node.dataset.action = "zone:Guardians";
      node.title = "Edit guardians";
    }
  });
}

export function preparePresentation(
  arena: HTMLElement,
  before: State,
  after: State,
  events: PublicEvent[],
  speed: number,
  reduced: boolean,
  tile: typeof import("./visuals").tile,
  mode: Presentation = "Standard",
) {
  reduced ||= mode === "Reduced Motion";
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
    steps.push({
      kind,
      ms: reduced ? Math.min(ms, 460) : ms / travelRate(mode, speed),
      run,
    });
  }
  function status(text: string) {
    arena.querySelector(".beatBanner")?.remove();
    const banner = tag(arena, "beatBanner", text);
    banner.setAttribute("role", "status");
    return banner;
  }
  function outcome(label: string, note: string, style: string) {
    const center = arena.querySelector<HTMLElement>(".forecastText");
    if (!center) return status(label + " · " + note);
    center.classList.add(style);
    center.querySelector("b")!.textContent = label;
    center.querySelector("small")!.textContent = note;
    center.setAttribute("aria-live", "polite");
    return center;
  }
  const cues = (after.skillCues ?? []).filter(
    (c) => c.seq > (before.skillCues?.at(-1)?.seq ?? 0),
  );
  const resolving = before.steps[0];
  const continuation = resolving?.kind === "effect" ? resolving : undefined;
  const travel = cardMotions(before, after, events);
  const feedback = personaFeedback(before, after, travel);
  const long = expanded(mode) && !reduced;
  const changed = (kind: string) => events.some((e) => e.kind === kind);
  const subject = (key: number | null) => {
    arena.dataset.accent =
      key === null ? "" : (accent[info({ key }).nation] ?? "");
  };
  let featured = false;
  let special = false;
  const wholePayment = !frame && !continuation && changed("cost") &&
    cues.some(c => c.key === 4001 && c.kind === "ACT" && c.slot === 1);
  function sources(retired = false) {
    if (!retired && continuation && long) {
      const sourceId =
        continuation.identity?.card.id ??
        continuation.sequence?.card.id ??
        continuation.source?.id;
      const source = before.players[continuation.seat].field.findIndex(
        (u) => u?.id === sourceId,
      );
      const side = continuation.seat;
      const retired = travel.filter(
        (m) =>
          m.from.seat === side &&
          m.from.zone === "field" &&
          m.from.index !== 1 &&
          m.to.zone === "drop",
      );
      if (
        source >= 0 &&
        continuation.key === 4001 &&
        retired.length &&
        continuation.mode === "retire"
      ) {
        step("sacrifice", 780, (ms) => {
          const el = unit(side, source);
          el?.classList.add("charged");
          status(short(sample(4001)) + " · Retire " + retired.length);
          for (const m of retired) {
            const spark = tag(arena, "signatureStage vortex");
            at(spark, side, source);
            spark.dataset.transient = "";
            motion(
              spark,
              [
                {
                  translate:
                    (slotX(m.from.index) - slotX(source)) / 21.6 +
                    "cqw " +
                    (slotY(side, m.from.index) - slotY(side, source)) / 21.6 +
                    "cqw",
                  opacity: 0.4,
                },
                { translate: "0 0", opacity: 1 },
              ],
              ms,
            );
          }
        });
      }
    }
    for (const c of cues) {
      if ((wholePayment && !!c.departed) !== retired) continue;
      const prior = before.players[c.seat].field[c.slot];
      if (
        c.slot >= 0 &&
        (!prior ||
          prior.key !== c.key ||
          (!c.departed && prior.id !== after.players[c.seat].field[c.slot]?.id))
      )
        continue;
      played.skills.add(c.seq);
      const label = c.key === null ? "Hand skill" : short(sample(c.key));
      const effect = signature(
        c.key,
        travel.some(
          (m) =>
            m.from.zone === "field" &&
            m.from.seat === c.seat &&
            m.from.index !== 1 &&
            m.to.zone === "drop",
        ),
        travel.some((m) => m.kind === "stand" && m.from.seat === c.seat),
      );
      const hero = !!(long && !featured && effect);
      if (hero) {
        featured = true;
        special = true;
      }
      const onSource = () => retired ? undefined : unit(c.seat, c.slot)?.querySelector(".physical");
      if (hero) {
        step("focus", 250, () => {
          subject(c.key);
          unit(c.seat, c.slot)?.classList.add("spotlit");
          arena.dataset.signature = effect;
        });
        step("lift", 250, (ms) =>
          motion(
            onSource(),
            [{ translate: "0 0" }, { translate: "0 -10%", scale: "1.09" }],
            ms,
            "forwards",
          ),
        );
        step("glow", 250, () => onSource()?.classList.add("charged"));
      }
      step("source", hero ? 450 : long ? 750 : 360, (ms) => {
        if (c.key !== null && c.key > 0) react(arena, c.seat, "confident");
        subject(c.key);
        const node = onSource();
        if (!hero) motion(node, lift, ms);
        unit(c.seat, c.slot)?.classList.add("spotlit");
        const title = status(c.kind + " · " + label);
        const delta = changes[0];
        if (delta && cues.length === 1) {
          const amount = delta.end - delta.start;
          tag(
            title,
            "effectSummary",
            "Power " +
              (amount > 0 ? "+" : "") +
              number(amount) +
              (changes.length > 1
                ? " · " +
                  new Set(changes.map((x) => x.seat + "-" + x.slot)).size +
                  " units"
                : ""),
          );
        } else {
          const skills =
            c.key === null
              ? []
              : info({ key: c.key }).skills.filter(
                  (sk) => sk.timing === c.kind,
                );
          const summary = c.key===4001 && c.kind==="ACT" ? "Retire 3 Allies"
            : c.key===4050 && c.kind==="AUTO" ? "Draw 1"
            : skills.length === 1 ? skills[0].target : "";
          tag(
            title,
            "effectSummary",
            summary && summary !== "none"
              ? summary
              : changed("cost")
                ? "Pay cost"
                : after.steps.length
                  ? "Resolve skill"
                  : "Skill resolved",
          );
        }
        if (c.key !== null) {
          title.classList.add("inspectSkill");
          title.dataset.action = "effectCard:" + c.key;
          title.setAttribute("role", "button");
          title.tabIndex = 0;
          title.setAttribute("aria-label", "Read " + label + " skills");
          if (hero || (!featured && (changes.length > 1 || c.slot === 1))) {
            face(title, c.key);
            featured = true;
            if (hero) {
              title.classList.add("signatureArt");
              const stage = tag(arena, "signatureStage " + effect);
              at(stage, c.seat, c.slot);
            }
          }
        }
        if (node) {
          const marker = tag(arena, "beatSource", c.kind);
          at(marker, c.seat, c.slot);
          marker.dataset.transient = "";
        }
      });
    }
  }
  function declaration() {
    if (!long || before.attack || !after.attack || !changed("strike")) return;
    const a = after.attack,
      side = after.active;
    const total = compareBattle(after).attack;
    const extra = a.boost ? support(after, a.from) + (a.shadeBoost ? 4 : 0) : 0;
    const rested = travel.filter(
      (m) =>
        m.kind === "rest" &&
        m.to.seat === side &&
        (m.to.index === a.from || (a.boost && m.to.index === a.from + 3)),
    );
    rested.forEach((m) => played.owned.add(m.id));
    step("declare", a.boost ? 900 : 620, (ms) => {
      clashFaces(arena, side);
      for (const [seat, index, role] of [
        [side, a.from, "Attack"],
        [other(side), a.to, "Target"],
        ...(a.boost ? ([[side, a.from + 3, "Boost"]] as const) : []),
      ] as const) {
        const el = unit(seat, index);
        if (!el) continue;
        el.classList.add("spotlit");
        if (!el.querySelector(".battleTag")) {
          const badge = tag(arena, "beatSource", role);
          at(badge, seat, index);
          badge.dataset.transient = "";
        }
        if (role === "Target") continue;
        if (rested.some((m) => m.to.index === index))
          motion(
            el.querySelector(".physical"),
            [
              { transform: "rotate(0deg)" },
              { transform: "translateY(-10%) rotate(-42deg) scale(1.08)" },
              { transform: "rotate(-90deg)" },
            ],
            ms * 0.57,
            "forwards",
          );
        if (role === "Boost") {
          const pulse = tag(el, "boostWave", "❯❯");
          pulse.dataset.transient = "";
          motion(
            pulse,
            [
              { translate: "0 30%", opacity: 0 },
              { opacity: 1 },
              { translate: "0 -85%", opacity: 0 },
            ],
            ms,
          );
        }
      }
      status(
        a.boost
          ? number(total - extra) +
              " + " +
              number(extra) +
              " Boost = " +
              number(total)
          : "Attack · " + number(total),
      );
    });
  }
  // Stage the committed card inside the same circle as the final board. Measuring
  // its field tile also works for empty circles, which have no previous anchor.
  function stageUnit(seat: Seat, slot: number, delay: number) {
    const circle = unit(seat, slot);
    const card = after.players[seat].field[slot];
    if (!circle || !card) return;
    circle.classList.remove("spentGuard");
    circle.classList.add("spotlit");
    circle.replaceChildren();
    const physical = tag(circle, card.rest ? "physical rest" : "physical");
    physical.innerHTML = tile(card, "field", {
      power: power(after, seat, slot),
      critical: unitCritical(after, seat, slot),
    });
    const role = document.createElement("em");
    role.textContent = slot === 1 ? "P" : "A";
    circle.append(role);
    if (!reduced) {
      circle.animate([
        {boxShadow:"0 0 0 0 #abffff"},
        {boxShadow:"0 0 1.2cqw .45cqw #39e7ffb0",offset:.32},
        {boxShadow:"0 0 1.6cqw .8cqw transparent"},
      ], {delay, duration: 270 / travelRate(mode,speed)});
      for (const child of circle.children)
        child.animate([{ opacity: 0 }, { opacity: 1 }], {
          delay, duration: 65 / speed, fill: "backwards",
        });
    }
  }
  function calls() {
    const arrivals = travel.filter(m => m.kind === "call" && m.face && !played.owned.has(m.id));
    if (!arrivals.length) return;
    // A replacement has to vacate the circle before stageUnit reuses its DOM.
    const displaced = travel.filter(m => m.from.zone === "field" && m.to.zone === "drop" &&
      !played.owned.has(m.id) && arrivals.some(x =>
        x.to.index === m.from.index && x.to.seat === m.from.seat));
    if (displaced.length) {
      for (const m of displaced) played.owned.add(m.id);
      step("retire", long ? 390 : 250, ms => {
        status("Retire · " + displaced.map(m => m.face ? short(m.face) : "Ally").join(" · ") + " → Drop");
        for (const m of displaced) {
          const from = anchor(arena, m.from, m.id);
          if (!reduced) {
            fly(arena, m, from, anchor(arena, m.to, m.id), 0, tile)
              .effect?.updateTiming({duration: ms});
            unit(m.from.seat, m.from.index)?.classList.add("spentGuard");
          }
        }
      });
    }
    for (const m of arrivals) played.owned.add(m.id);
    step("call", (long ? 780 : 510) + 90 * (arrivals.length - 1), ms => {
      const stagger = ms * 90 / ((long ? 780 : 510) + 90 * (arrivals.length - 1));
      const flight = (ms - stagger * (arrivals.length - 1)) * .68;
      status("Call · " + arrivals.map(m => short(m.face!)).join(" · "));
      arrivals.forEach((m, i) => {
        const from = anchor(arena, m.from, m.id);
        if (m.from.zone === "hand" && !m.from.seat)
          from.node?.classList.add("inTransit");
        const delay = stagger * i;
        stageUnit(m.to.seat, m.to.index, delay + flight * .89);
        if (reduced) return;
        const dest = anchor(arena, m.to, m.id);
        const animation = fly(arena, m, from, dest, delay, tile);
        animation.effect?.updateTiming({ duration: flight });
        const card = (animation.effect as KeyframeEffect).target;
        card?.animate([{ opacity: 1 }, { opacity: 0 }], {
          delay: delay + flight * .93, duration: flight * .07, fill: "forwards",
        });
        dest.node?.animate([{ filter: "brightness(1.65)" }, { filter: "none" }], {
          delay: delay + flight, duration: ms - delay - flight,
        });
      });
    });
  }
  function ride() {
    const m = travel.find((t) =>
      ["ride", "persona", "stride"].includes(t.kind),
    );
    if (!m?.face) return;
    const who = m.to.seat,
      card = m.face;
    const grade = info(card).grade,
      span = long ? rideTime(grade, m.kind) : 610;
    const old = travel.find(
      (t) =>
        t.from.zone === "field" &&
        t.from.index === 1 &&
        t.from.seat === who &&
        ["heart", "soul"].includes(t.to.zone),
    );
    played.owned.add(m.id);
    if (old) played.owned.add(old.id);
    const label =
      m.kind === "persona"
        ? "Persona Ride"
        : m.kind === "stride"
          ? "Stride"
          : "Ride";
    const full = span >= 2500;
    step("ride", span, (ms) => {
      react(arena, who, "confident");
      subject(card.key);
      const origin = anchor(arena, m.from, m.id);
      if (old && !reduced) {
        const outgoing = fly(
          arena,
          old,
          anchor(arena, old.from, old.id),
          anchor(arena, old.to, old.id),
          0,
          tile,
        );
        outgoing.effect?.updateTiming({ duration: ms * 0.25 });
      }
      if (m.from.zone === "hand" && !who)
        origin.node?.classList.add("inTransit");
      stageUnit(who, 1, ms * .8);
      status(label + " · G" + grade + " · " + (m.from.zone === "ride" ? "Ride Deck" : m.from.zone) +
        (old?.to.zone === "soul" ? " · Previous → Soul" : ""));
      if (reduced) return;
      // Celestial Eclipse: the vanguard circle engraves itself and answers the landing.
      rideFx({
        at: () => layer.box(arena.querySelector('[data-action="unit:' + who + ':1"]')),
        ms, grade, kind: m.kind as RideKind, nation: info(card).nation ?? undefined,
        seed: hash(card.key, grade, who),
      });
      const end = anchor(arena, m.to, m.id);
      const width = Math.min(arena.clientWidth * (full ? .19 : .106),
        Math.min(end.y, arena.clientHeight - end.y) * 1.28);
      const reveal = tag(arena, "rideArt " + m.kind + " grade" + grade);
      reveal.style.left = end.x + "px";
      reveal.style.top = end.y + "px";
      reveal.style.width = width + "px";
      reveal.innerHTML = artwork("card-" + card.key, tile(card));
      if (m.kind === "persona" && old?.face) {
        const echo = tag(reveal, "echo");
        face(echo, old.face.key);
        motion(
          echo,
          [
            { opacity: 0.9, translate: "-65% 0" },
            { opacity: 0, translate: "0 0" },
          ],
          ms * 0.65,
          "forwards",
        );
      }
      tag(reveal, "rideName", short(card));
      const landed = `scale(${end.width / width}) rotate(${end.angle}deg)`;
      // Keep centering outside scale/rotation, and leave time at the exact
      // destination before the old arena is replaced by the interactive one.
      reveal.animate([
        { transform: `translate(${origin.x-end.x}px,${origin.y-end.y}px) scale(${origin.width/width}) rotateY(${m.from.hidden ? 90 : 0}deg)`,
          opacity: 0, easing: "ease-out" },
        { transform: "scale(1)", opacity: 1, offset: .30 },
        { transform: "scale(1.025)", opacity: 1, offset: .60, easing: "ease-in-out" },
        { transform: landed, opacity: 1, offset: .81 },
        { transform: landed, opacity: 0, offset: .89 },
        { transform: landed, opacity: 0 },
      ], { duration: ms, fill: "forwards" });
    });
  }
  function paidRetirements() {
    // A confirmed whole payment arrives as one revision. Flights are owned
    // here so the generic board repaint cannot play them again after Power.
    const source = cues.find(c => c.key === 4001 && c.kind === "ACT" && c.slot === 1);
    if (!source || frame || continuation || !changed("cost")) return;
    const allies = travel.filter(m => m.from.seat === source.seat &&
      m.from.zone === "field" && m.from.index !== 1 && m.to.zone === "drop" &&
      !played.owned.has(m.id)).sort((a,b)=>a.to.index-b.to.index);
    if (!allies.length) return;
    for (const m of allies) played.owned.add(m.id);
    step("sacrifice", long ? 780 : 420, ms => {
      status("Retire " + allies.length + (allies.length===1 ? " Ally" : " Allies") + " → Drop");
      for (const [i,m] of allies.entries()) {
        const el = unit(source.seat,m.from.index);
        el?.classList.add("spotlit");
        if (reduced) { el?.classList.add("spentGuard"); continue; }
        const delay=Math.min(i*90/speed,ms*.38);
        fly(arena,m,anchor(arena,m.from,m.id),anchor(arena,m.to,m.id),delay,tile)
          .effect?.updateTiming({duration:ms-delay});
        el?.classList.add("spentGuard");
      }
    });
  }
  function costs() {
    const paid = events.filter((e) => e.kind === "cost");
    if (!paid.length) return;
    played.cost = true;
    const motions = travel.filter(
      (m) =>
        (m.kind === "flip" && m.from.zone === "damage") ||
        (m.to.zone === "drop" &&
          (m.from.zone === "soul" || m.from.zone === "hand")),
    );
    const payment = motions.filter((m) => !played.owned.has(m.id));
    for (const m of payment) played.owned.add(m.id);
    step("cost", long ? 600 : 250, (ms) => {
      const flips = payment.filter(m=>m.kind==="flip" && m.to.hidden);
      status(flips.length > 1 && flips.length === paid.length && paid.every(e=>e.seat===paid[0].seat)
        ? "Flip " + flips.length : paid.map((e) => e.text).join(" · "));
      for (const seat of [0,1] as const) {
        const paidDamage=payment.filter(m=>m.kind==="flip" && m.from.seat===seat);
        if (!paidDamage.length) continue;
        const total=arena.querySelector(".damage.side"+seat+" strong span");
        if(total) total.textContent="↑ "+after.players[seat].damage.filter(c=>c.up).length;
      }
      for (const m of payment) {
        const from = anchor(arena, m.from, m.id),
          to = anchor(arena, m.to, m.id);
        if (m.kind==="flip" && from.node) {
          from.node.classList.remove("paid","payable");
          from.node.classList.toggle("back",m.to.hidden);
          from.node.innerHTML=m.to.hidden || !m.face ? "" : tile(m.face);
          if (!reduced) from.node.dataset.turning = "";
        }
        if(reduced) continue;
        const delay = long
          ? Math.min((payment.indexOf(m) * 90) / speed, ms * 0.45)
          : 0;
        const anim = fly(arena, m, from, to, delay, tile);
        anim.effect?.updateTiming({ duration: ms - delay });
        if (m.kind === "flip") {
          const flight = (anim.effect as KeyframeEffect).target;
          flight?.setAttribute("data-transient","");
        }
        if (m.from.zone === "hand" && !m.from.seat)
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
    if (special)
      step("energy", changed("cost") ? 300 : 900, () => {
        arena.classList.add("building");
      });
    let previousSource = "";
    for (const group of groups.values()) {
      const origin = group[0].label;
      if (long && previousSource && previousSource !== origin)
        step("focus", 220, () => status(origin));
      previousSource = origin;
      step("power", long ? 900 : 520, (ms) => {
        const reversal = feedback.reversal;
        if (
          reversal &&
          group.some(
            (g) =>
              g.seat === before.active &&
              (g.from === before.attack?.from ||
                (before.attack?.boost && g.from === before.attack.from + 3)),
          )
        ) {
          const score = arena.querySelector(".battleScore");
          const total = score?.querySelector('[data-action="power:attack"] b');
          const defense = score?.querySelector(
            '[data-action="power:defense"] b',
          );
          if (total) total.textContent = "ATK " + number(reversal.attack);
          if (defense) defense.textContent = "DEF " + number(reversal.defense);
          const shield = arena.querySelector(".guardBarrier");
          shield?.classList.add("strained");
          motion(
            shield,
            [{ scale: "1" }, { scale: "1.12" }, { scale: "1" }],
            ms * 0.55,
          );
          const remaining = Math.max(0, (before.attack?.drive ?? 1) - 1);
          outcome(
            reversal.attack === reversal.defense
              ? "Equal Power"
              : "Power ahead",
            short(sample(reversal.source)) + " · " + remaining + " drive left",
            "reversalNote",
          );
        }
        for (const { seat, from, start, end, label, duration } of group) {
          const delta = end - start;
          if (continuation?.key === 2004 && continuation.mode === "grant") {
            unit(seat, from)?.classList.add("sunbeam");
            const owner = unit(continuation.seat, 1);
            if (before.players[continuation.seat].field[1]?.key === 2004)
              owner?.classList.add("charged");
          }
          unit(seat, from)?.classList.add("spotlit");
          if (arena.dataset.signature === "sun")
            unit(seat, from)?.classList.add("sunbeam");
          const el = tag(arena, "powerBeat" + (delta < 0 ? " loss" : ""));
          at(el, seat, from);
          if (long) {
            el.classList.add("offsetPower");
            el.style.marginLeft = (from % 3 === 2 ? -8.95 : 9.25) + "cqw";
            if (
              group.some(
                (other) =>
                  other.seat === seat &&
                  Math.floor(other.from / 3) === Math.floor(from / 3) &&
                  other.from % 3 === 1,
              ) &&
              from % 3 === 2
            )
              el.style.marginLeft = "8.95cqw";
          }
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
          const value = node?.querySelector(".framePower");
          if (value) {
            const t0 = performance.now();
            const roll = (t: number) => {
              if (!value.isConnected) return;
              const f =
                reduced || !el.isConnected
                  ? 1
                  : Math.min(
                      1,
                      Math.max(0, (t - t0) / ms - (long ? 0.44 : 0)) /
                        (long ? 0.32 : 0.48),
                    );
              value.textContent = number(Math.round(start + delta * f));
              if (f < 1) requestAnimationFrame(roll);
            };
            roll(t0);
          }
        }
      });
    }
  }
  function battle(c: Combat, seat: Seat) {
    played.battle = true;
    const side = other(seat);
    const target = unit(side, c.to),
      attacker = unit(seat, c.from);
    const cards: HTMLElement[] = [];
    const guarded = c.guards.length > 0;
    const perfect =
      c.outcome === "Perfect guard" || (c.lock && feedback.perfect);
    const damage =
      c.outcome === "Hit" && after.phase === "damage"
        ? (after.attack?.damage ?? 0)
        : 0;
    let barrier: HTMLElement | undefined;
    let staged: DOMRect[] = [];
    let attackFx: AttackFx | undefined;
    // Coded nation effects ride on the beats below. Created after setup() so
    // the guard faces exist; skipped for guard-only scenes with no outcome.
    const fxFor = () =>
      (attackFx ??= outcomeOf(c.outcome)
        ? createAttackFx({
            arena,
            attacker,
            target,
            booster: before.attack?.boost ? unit(seat, c.from + 3) : null,
            interceptor: cards[guards.findIndex((g) => typeof g.source === "number")] ?? null,
            barrier: () => barrier,
            nation: attackerCard ? info(attackerCard).nation : undefined,
            heavy: c.from === 1 && !!attackerCard && info(attackerCard).grade === 3,
            outcome: outcomeOf(c.outcome)!,
            guarded,
            danger: c.to === 1 && before.players[side].damage.length >= 4,
            seed: hash(c.from, c.to, c.attack, c.defense, before.players[0].deck.length, before.players[1].deck.length, before.players[side].damage.length),
            shake: document.documentElement.classList.contains("shake"),
            reduced,
          })
        : undefined);
    const attackerCard = before.players[seat].field[c.from];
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
      if (g.source === "drop") {
        const blitz = travel.find(
          (m) =>
            m.to.zone === "drop" &&
            m.from.zone === "hand" &&
            m.from.seat === side &&
            m.face?.key === g.key,
        );
        if (blitz) {
          played.owned.add(blitz.id);
          step("blitz", long ? 530 : 270, (ms) => {
            status("Blitz · Shield +" + number(g.shield));
            if (!reduced)
              fly(
                arena,
                blitz,
                anchor(arena, blitz.from, blitz.id),
                anchor(arena, blitz.to, blitz.id),
                0,
                tile,
              ).effect?.updateTiming({ duration: ms });
          });
        }
        continue;
      }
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
      start?: DOMRect,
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
      if (typeof zone === "number" && !out && !start)
        pos.node?.closest(".unit")?.classList.add("spentGuard");
      const box = arena.getBoundingClientRect(),
        rect = el.getBoundingClientRect();
      const edge = {
        translate: `${(start ? start.left + start.width / 2 : box.left + pos.x) - rect.left - rect.width / 2}px ${(start ? start.top + start.height / 2 : box.top + pos.y) - rect.top - rect.height / 2}px`,
        scale: start ? ".9" : ".65",
        opacity: start ? 1 : 0.2,
      };
      const center = { translate: "0 0", scale: "1", opacity: 1 };
      motion(el, out ? [center, edge] : [edge, center], ms, "forwards");
    }
    let score: HTMLElement;
    function setup() {
      const draft = Array.from(arena.querySelectorAll(".guardFace"));
      staged = draft.map((n) => n.getBoundingClientRect());
      draft.forEach((n) => n.remove());
      arena.classList.add("clash");
      if (!reduced) arena.classList.add("movingClash");
      attacker?.classList.add("striker");
      target?.classList.add("defender");
      guards.forEach((g, i) => {
        const el = guardian(arena, g, i, guards.length);
        formGuard(el, side, c.to, i, guards.length);
        cards.push(el);
      });
      if (guarded && (c.lock || c.outcome)) {
        barrier =
          arena.querySelector<HTMLElement>(".guardBarrier") ??
          formShield(arena, side, c.to);
        if (!c.lock || reduced || !long) barrier.classList.add("formed");
        if (perfect) reinforce(barrier);
      }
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
    // Both seats use the same 2160 × 1000 field. Meet the shield on
    // the target's column, including diagonal and back-row attacks.
    const direction = seat ? 1 : -1;
    const dx = (slotX(c.to) - slotX(c.from)) / 21.6;
    const dy =
      (slotY(side, c.to) - slotY(seat, c.from)) / 21.6 - direction * 9.4;
    const lunge = [
      { translate: "0 0" },
      { translate: dx + "cqw " + dy + "cqw" },
    ];
    const hit = c.outcome === "Hit" || c.outcome === "Ally retired";
    const personaHit = c.to === 1 && c.outcome === "Hit";
    const recoil = (ms: number) => {
      if (reduced) return;
      motion(
        attacker,
        [lunge[1], { translate: seat ? "0 -16%" : "0 16%" }, lunge[0]],
        ms,
        "forwards",
      );
      motion(
        target,
        [{ filter: "brightness(1.65)" }, { filter: "brightness(1)" }],
        ms,
      );
    };
    for (const b of beats(c, speed, reduced, mode))
      steps.push({
        ...b,
        run: (ms) => {
          if (!score) setup();
          playAttackBeat(fxFor(), b.kind, ms);
          if (b.kind === "lock" || b.kind === "prepare" || b.kind === "strike")
            clashFaces(arena, seat);
          if (b.kind === "reaction" || b.kind === "result")
            clashFaces(arena, seat, c.outcome);
          switch (b.kind) {
            case "lock":
              caption(guards.length ? "Guard locked" : "No guard", "Confirmed");
              if (!reduced)
                score.children[2].firstElementChild!.textContent =
                  "DEF " + number(c.defense - c.shield);
              cards.forEach((el, i) => {
                if (staged[i])
                  flight(el, guards[i].source, false, ms, staged[i]);
                else if (
                  guards[i].source !== "drop" &&
                  !before.attack?.guards.length &&
                  origins.length
                )
                  flight(el, guards[i].source, false, ms);
                else
                  motion(
                    el,
                    [{ scale: ".7", opacity: 0.4 }, { scale: "1" }],
                    ms,
                  );
              });
              break;
            case "shield":
              target?.classList.add("shielded");
              barrier?.classList.add("formed");
              motion(
                barrier,
                [
                  { scale: ".72", opacity: 0.45 },
                  { scale: "1.1", opacity: 1 },
                  { scale: "1" },
                ],
                ms,
              );
              caption(perfect ? "Perfect Guard" : "Guard", "Shield forming");
              break;
            case "prepare":
              score.classList.add(seat ? "clashTop" : "clashBottom");
              score.children[2].firstElementChild!.textContent =
                "DEF " + number(c.defense);
              caption("Attack", guards.length ? "Guarding" : "No guard");
              motion(
                attacker,
                [
                  { translate: "0 0" },
                  { translate: seat ? "0 -18%" : "0 18%" },
                ],
                ms,
                "forwards",
              );
              lunge[0] = { translate: seat ? "0 -18%" : "0 18%" };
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
              score.classList.add(seat ? "clashTop" : "clashBottom");
              score.children[2].firstElementChild!.textContent =
                "DEF " + number(c.defense);
              caption("Attack", guards.length ? "Guarding" : "No guard");
              motion(attacker, lunge, ms, "forwards");
              lunge[0] = { translate: "0 0" };
              break;
            case "contact":
              caption("Impact", guards.length ? "Guarding" : "No guard");
              // Freeze exactly on the barrier, even if a slow frame left the
              // travel animation a few pixels short of its final position.
              motion(attacker, [lunge[1], lunge[1]], ms, "forwards");
              target?.classList.add("contact", hit ? "through" : "held");
              barrier?.classList.add(
                hit ? "pierced" : perfect ? "perfect" : "resisted",
              );
              if (perfect && barrier) {
                motion(
                  barrier,
                  [{ scale: "1" }, { scale: ".78" }, { scale: ".94" }],
                  ms,
                );
              } else if (target && personaHit) {
                crackPersona(target, ms);
                if (damage > 1) target.classList.add("criticalImpact");
              } else if (target) {
                const flash = tag(
                  target,
                  "clashSpark" + (hit ? " pierced" : ""),
                );
                flash.dataset.transient = "";
                motion(
                  flash,
                  [
                    { scale: ".55" },
                    { scale: "1.2", offset: 0.3 },
                    { scale: "1" },
                  ],
                  ms,
                );
              }
              break;
            case "reaction": {
              recoil(ms);
              if (perfect && barrier) {
                disperse(barrier, ms);
                break;
              }
              if (personaHit && target) {
                target.classList.remove("shielded");
                scatterGlass(target, ms);
                if (barrier && guards.length) motion(barrier, [
                  {scale:"1",opacity:1},{scale:".88",opacity:.9,offset:.2},
                  {scale:"1.28",opacity:0},
                ],ms,"forwards");
                break;
              }
              const reaction = tag(
                arena,
                "reaction " +
                  (c.outcome === "Perfect guard"
                    ? "reinforced"
                    : hit
                      ? guards.length
                        ? "broken"
                        : "direct"
                      : "ripple"),
              );
              at(reaction, side, c.to);
              motion(
                reaction,
                [
                  { scale: ".6", opacity: 1 },
                  { scale: "1.45", opacity: 0 },
                ],
                ms,
                "forwards",
              );
              if (hit && guards.length) target?.classList.remove("shielded");
              break;
            }
            case "result":
              score.classList.remove("clashTop", "clashBottom");
              if (perfect && barrier && !reduced && !long)
                disperse(barrier, ms * 0.7);
              if (personaHit && target) {
                if (reduced) crackPersona(target, 0);
                else if (!long) scatterGlass(target, ms * 0.65);
              }
              barrier?.classList.add(
                hit ? "pierced" : perfect ? "perfect" : "resisted",
              );
              caption(...verdict(c, mode === "Standard" ? "Cinematic" : mode));
              if (damage > 1) {
                score.children[1].firstElementChild!.textContent +=
                  " · ★" + damage;
                score.children[1].classList.add("criticalNote");
                const note = score.children[1].lastElementChild!;
                note.textContent += " · " + damage + " left";
              }
              score.classList.add(hit ? "hit" : "stopped");
              if (!long) recoil(ms * 0.52);
              break;
            case "cleanup":
              barrier?.remove();
              if (!c.outcome) caption("Guardians", "Resolved");
              target?.classList.remove("contact", "shielded");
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
  function states() {
    if (mode === "Standard") return;
    const list: {
      seat: Seat;
      from: number;
      text: string;
      expire: boolean;
      stand: boolean;
    }[] = [];
    for (const seat of [0, 1] as const) {
      const p = before.players[seat],
        next = after.players[seat];
      for (const [slot, u] of next.field.entries()) {
        if (!u) continue;
        const from = p.field.findIndex((x) => x?.id === u.id);
        if (from < 0) continue;
        const old = p.field[from]!;
        const parts: string[] = [];
        const ended = before.turn !== after.turn,
          stand = old.rest && !u.rest;
        if (u.critical > old.critical)
          parts.push("★ Critical +" + (u.critical - old.critical));
        if (!old.frozen && u.frozen) parts.push("⛓ Frozen");
        if (!restrained(p, from) && restrained(next, slot))
          parts.push("⛓ Restrained");
        if (!old.noDrive && u.noDrive) parts.push("⛓ No drive");
        if (stand && !ended) parts.push("↑ Stand");
        const expired = unitLines(before, seat, from).some(
          (x) =>
            (ended && x.duration === "This turn") ||
            (before.attack && !after.attack && x.duration === "This battle"),
        );
        if (expired)
          parts.push(ended ? "Turn bonus ended" : "Battle bonus ended");
        if (parts.length)
          list.push({
            seat,
            from,
            text: parts.join(" · "),
            expire: expired,
            stand,
          });
      }
    }
    const healed =
      before.check &&
      before.phase === "damage" &&
      info(before.check).trigger === "Heal" &&
      travel.some((m) => m.from.zone === "damage" && m.to.zone === "drop");
    if (!list.length && (!healed || feedback.repair)) return;
    played.status = true;
    step("status", long ? 760 : 420, (ms) => {
      if (healed && !feedback.repair) status("Heal · Damage −1");
      else if (before.check) status(short(before.check));
      for (const x of list) {
        const el = tag(
          arena,
          "beatSource stateChange" +
            (x.expire ? " expired" : x.stand ? " stand" : ""),
          x.text,
        );
        el.dataset.transient = "";
        at(el, x.seat, x.from);
        const affected = unit(x.seat,x.from);
        affected?.classList.add("spotlit");
        if (x.expire) {
          const value = affected?.querySelector(".framePower");
          const id = before.players[x.seat].field[x.from]?.id;
          const slot = after.players[x.seat].field.findIndex(c=>c?.id===id);
          if (value && slot >= 0) {
            value.textContent=number(power(after,x.seat,slot));
            value.classList.remove("raisedPower","lowerPower");
          }
          motion(el, [{ opacity: 1 }, { opacity: 0.3 }], ms);
        }
        const action = before.steps[0];
        if (x.stand && action?.kind === "effect" && action.key === 8) {
          const surge = tag(arena, "signatureStage surge");
          at(surge, x.seat, x.from);
        }
      }
    });
  }
  // On-hit activations belong after impact. A drive grant belongs before it.
  declaration();
  if (!frame?.outcome) sources();
  const costIndex = steps.length;
  if (!frame?.outcome || before.check) powers();
  if (before.check) states();
  if (frame && row) battle(frame, row.seat);
  if (frame?.outcome) {
    sources();
    if (!before.check) powers();
  }
  if (!before.check) states();
  // Claim guards before cost flights so a simultaneous guard and discard
  // cannot generate two hand-to-Drop flights for the same card.
  const rest = steps.splice(costIndex);
  costs();
  paidRetirements();
  if (wholePayment) sources(true);
  ride();
  calls();
  steps.push(...rest);
  const { repair, landing, defeated } = feedback;
  if (repair) {
    played.status = true;
    const remaining = repair.remaining
      ? repair.remaining + " damage left"
      : "Damage removed";
    step("repair", long ? 1400 : 690, (ms) => {
      react(arena, repair.seat, "confident");
      const target = unit(repair.seat, 1);
      outcome("Miracle Heal · " + repair.count + "/6", remaining, "healNote");
      if (!target) return;
      target.classList.add("restoring", "spotlit");
      if (reduced) target.querySelector(".fracturedGlass")?.remove();
      else {
        scatterGlass(target, (ms * 4) / 14, true);
        motion(
          target.querySelector(".fracturedGlass"),
          [
            { opacity: 0.5 },
            { opacity: 1, offset: 4 / 14 },
            { opacity: 0, offset: 0.5 },
            { opacity: 0 },
          ],
          ms,
          "forwards",
        );
        const sweep = tag(target, "mintSweep");
        motion(
          sweep,
          [
            { translate: "0 110%", opacity: 0 },
            { translate: "0 110%", opacity: 1, offset: 4 / 14 },
            { translate: "0 -110%", opacity: 1, offset: 0.5 },
            { translate: "0 -110%", opacity: 0 },
          ],
          ms,
        );
      }
    });
  }
  if (defeated !== undefined && landing) {
    played.shattered = true;
    played.owned.add(landing.id);
    step("sixth", long ? 420 : 210, (ms) => {
      const source = anchor(arena, landing.from, landing.id);
      const dest = anchor(arena, landing.to, landing.id);
      if (!reduced)
        fly(arena, landing, source, dest, 0, tile).effect?.updateTiming({
          duration: ms * 0.78,
        });
      else if (dest.node && landing.face)
        dest.node.innerHTML = tile(landing.face);
      const heading = arena.querySelector(
        ".damage.side" + defeated + " strong",
      );
      if (heading) heading.textContent = "DMG  6/6";
      arena
        .querySelector(".damage.side" + defeated)
        ?.classList.remove("lastStand");
      outcome("Sixth damage", "6/6", "defeatNote");
    });
    step("final", long ? 1050 : 700, (ms) => {
      clashFaces(arena, other(defeated), "Hit");
      outcome(
        defeated === 0 ? "6/6 · Defeat" : "6/6 · Victory",
        "Sixth damage confirmed",
        defeated === 0 ? "defeatNote" : "victoryNote",
      );
      const target = unit(defeated, 1);
      if (target) finishGlass(target, reduced ? 0 : ms);
    });
  } else if (
    after.phase === "over" &&
    before.phase !== "over" &&
    mode !== "Standard"
  ) {
    step("final", long ? 920 : 700, () => {
      if (after.winner !== undefined) clashFaces(arena, after.winner, "Hit");
      status(after.reason || "Match decided");
    });
  }
  for (const beat of steps)
    if (["repair", "final"].includes(beat.kind))
      beat.ms = Math.max(350, beat.ms);
  return { steps, played };
}

export type PlaybackOptions = {
  mode?: Presentation;
  offline?: boolean;
  manual?: boolean;
  sound?: (cue: string) => void;
  silence?: () => void;
  skipped?: () => void;
};
const descriptions: Record<string, string> = {
  declare: "Attacker rests. Boost adds to attack only.",
  lock: "Guard confirmed",
  shield: "Guardians protect the target",
  count: "Shield adds to defense",
  prepare: "All checks resolved",
  strike: "Attack approaches",
  contact: "Compare final totals",
  reaction: "Impact",
  result: "Equal Power hits unless prevented",
  cleanup: "Move resolved guardians",
  source: "Skill activated",
  cost: "Resources changed",
  sacrifice: "Retire Allies as the cost",
  power: "Apply Power changes",
  status: "Update effects",
  energy: "Resolve skill",
  ride: "New Persona enters",
  call: "Ally enters the field",
  final: "Match decided",
  sixth: "Sixth damage lands",
  repair: "Heal prevented sixth damage",
};
export function playSteps(
  arena: HTMLElement,
  steps: Step[],
  finish: () => void,
  opts: PlaybackOptions = {},
) {
  let timer = 0,
    watchdog = 0,
    index = 0,
    deadline = performance.now(),
    done = false;
  let fast = false,
    holding = 0;
  const learning = opts.mode === "Learning",
    manual = learning && opts.manual && opts.offline;

  const helper = learning ? tag(arena, "learnBeat") : null;
  const button = opts.offline ? document.createElement("button") : null;
  // Confirm and Skip share the same corner on phones.
  const skipAfter = performance.now() + (steps.some(s => s.kind === "lock") ? 380 : 240);
  if (button) {
    button.type = "button";
    button.className = "sceneNext";
    button.textContent = manual ? "Next ›" : "Skip · Hold »";
    arena.append(button);
    button.onpointerdown = (e) => {
      e.stopPropagation();
      button.setPointerCapture?.(e.pointerId);
      holding = window.setTimeout(() => {
        fast = true;
        button.textContent = "Fast »";
        for (const a of arena.getAnimations({ subtree: true }))
          if (a.playState === "running") a.playbackRate = 4;
        clearTimeout(timer);
        deadline = performance.now();
        timer = window.setTimeout(advance, 80);
      }, 265);
    };
    button.onpointerup = () => {
      clearTimeout(holding);
    };
    button.onpointercancel = () => {
      clearTimeout(holding);
      fast = false;
    };
    button.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (fast) {
        fast = false;
        button.textContent = manual ? "Next ›" : "Skip · Hold »";
        return;
      }
      if (!manual) {
        if (performance.now() < skipAfter) return;
        opts.skipped?.();
        return stop();
      }
      clearTimeout(timer);
      deadline = performance.now();
      // Snap the current pose to its endpoint before stepping forward.
      for (const animation of arena.getAnimations({ subtree: true })) {
        if (
          animation.playState === "running" &&
          Number.isFinite(animation.effect?.getComputedTiming().endTime)
        )
          animation.finish();
      }
      advance();
    };
  }
  function stop(draw = true) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    document.removeEventListener("visibilitychange", hidden);
    clearTimeout(holding);
    button?.remove();
    helper?.remove();
    react(arena, 0);
    react(arena, 1);
    opts.silence?.();
    if (arena.isConnected)
      arena.getAnimations?.({ subtree: true }).forEach((a) => a.cancel());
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
      if (["cost","sacrifice","power","source","status","call","ride"].includes(step.kind)) {
        for (const el of arena.querySelectorAll(".unit.spotlit")) el.classList.remove("spotlit");
      }
      for(const card of arena.querySelectorAll("[data-turning]")) card.removeAttribute("data-turning");
      arena.dataset.beat = step.kind;
      const duration = fast
        ? Math.max(
            ["result", "repair", "final"].includes(step.kind) ? 350 : 55,
            step.ms / 4,
          )
        : step.ms;
      step.run(duration);
      if (helper)
        helper.textContent =
          descriptions[step.kind] ?? "Watch the highlighted card";

      if (!fast)
        opts.sound?.(
          step.kind === "reaction" ||
            (step.kind === "result" &&
              !steps.some((x) => x.kind === "reaction"))
            ? arena.querySelector(".through")
              ? arena.querySelector(".guardFace")
                ? "break"
                : "hit"
              : "block"
            : step.kind,
        );
      // A slow paint must not eat the following shield, strike or impact.
      const clash = arena.classList.contains("clash");
      if (
        clash ||
        fast ||
        manual ||
        ["sixth", "repair", "final", "ride", "call"].includes(step.kind)
      )
        deadline = performance.now();
      if (clash && !manual) {
        clearTimeout(watchdog);
        watchdog = window.setTimeout(
          () => stop(),
          steps.slice(index).reduce((sum, x) => sum + x.ms, 1600 + duration),
        );
      }
      deadline += duration;
      if (!manual || fast)
        timer = window.setTimeout(
          advance,
          Math.max(0, deadline - performance.now()),
        );
      if (manual) {
        clearTimeout(watchdog);
        watchdog = window.setTimeout(() => stop(), 90000);
      }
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
