import type { Step, RideTrigger } from "./abilities";
import type { Card } from "./cards";
import type { State, Seat } from "./game";

export function sourceOf(
  s: State,
  step: RideTrigger,
  fallback?: Card,
): Card | undefined {
  if (step.identity) return step.identity.card;
  const p = s.players[step.kind === "effect" ? step.seat : s.active];
  if (step.kind === "starter") return p.soul.find((c) => c.id === step.id);
  if (step.kind === "effect") {
    const explicit = step.sequence?.card ?? step.source;
    if (explicit) return explicit;
    return (
      (fallback?.key === step.key ? fallback : undefined) ??
      p.field.find((c) => c?.key === step.key) ??
      s.attack?.guards.find((c) => c.key === step.key) ??
      p.drop
        .slice()
        .reverse()
        .find((c) => c.key === step.key)
    );
  }
  return p.field[step.kind === "inspire" ? 1 : step.slot] ?? undefined;
}

function stamp(s: State, step: RideTrigger, c: Card, timing: string) {
  if (step.identity) return;
  const controller = step.kind === "effect" ? step.seat : s.active;
  const id = (s.abilityCount ?? 0) + 1;
  s.abilityCount = id;
  step.identity = {
    card: { key: c.key, id: c.id },
    timing,
    id: controller + "-" + c.id + "-" + id,
    initial: step.kind === "effect" ? step.remaining : 1,
    controller,
  };
}

// Subsequent prompts can move the decision to the other seat (forced discard).
// Source identity still belongs to the original controller.
export function trackSteps(s: State, prior?: Step) {
  if (s.legacyQueue || !s.steps.length) return;
  for (const step of s.steps) {
    if (step.kind !== "effect") continue;
    if (
      prior?.kind === "effect" &&
      prior.key === step.key &&
      prior.identity &&
      (!step.identity || step.identity.id === prior.identity.id) &&
      (!step.source || step.source.id === prior.identity.card.id) &&
      (!step.sequence || step.sequence.card.id === prior.identity.card.id)
    ) {
      step.identity =
        prior.mode === step.mode
          ? prior.identity
          : { ...prior.identity, initial: step.remaining };
    } else if (!step.identity) {
      const c = sourceOf(s, step);
      if (c) stamp(s, step, c, s.phase + " phase");
    }
  }
}

// Capture just the triggers raised by one event. Waiting sequences and their
// payment steps stay outside this window. Old recordings retain FIFO order.
export function windowStart(s: State) {
  return s.legacyQueue ? [] : s.steps.splice(0);
}
export function windowEnd(
  s: State,
  waiting: Step[],
  timing: string,
  source?: Card,
) {
  if (s.legacyQueue) return;
  const grouped: [RideTrigger[], RideTrigger[]] = [[], []];
  const rest: Step[] = [];
  const enqueue = (step: RideTrigger) => {
    const seat = step.kind === "effect" ? step.seat : s.active;
    const c =
      step.kind === "effect" && step.key === 70 && timing === "On guard"
        ? s.attack?.guards.filter((g) => g.key === 70)[
            grouped[seat].filter((o) => o.kind === "effect" && o.key === 70)
              .length
          ]
        : sourceOf(s, step, source);
    if (c) stamp(s, step, c, timing);
    grouped[seat].push(step);
  };
  for (const step of s.steps.splice(0)) {
    if (step.kind === "priority") step.options.forEach(enqueue);
    else if (
      step.kind === "effect" ||
      step.kind === "inspire" ||
      step.kind === "starter" ||
      step.kind === "retire" ||
      step.kind === "sweep"
    )
      enqueue(step);
    else rest.push(step);
  }
  for (const seat of [s.active, (1 - s.active) as Seat]) {
    const options = grouped[seat];
    if (options.length > 1)
      s.steps.push({ kind: "priority", options, seat, timing });
    else s.steps.push(...options);
  }
  s.steps.push(...rest, ...waiting);
}
