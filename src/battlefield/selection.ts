import { type State, type Move, type SkillMove } from "../game";
import { info } from "../cards";
import { short } from "../visuals";
import { badge as mechanic } from "../skill-ui";
import { ui } from "./state";
import { DiscardDraft, targetSide, SkillDraft } from "../match";
import { phantomAct, PhantomDraft } from "../payment";

export function inspect(s: State, key: string) {
  const [, i, index] = key.split(":");
  return key.startsWith("hand:")
    ? s.players[0].hand.find((c) => c.id === i)
    : (s.players[Number(i)].field[Number(index)] ?? undefined);
}
export function beginDiscard(s: State, options: Move[]) {
  const first = options[0];
  if (!first) return;
  const p = s.players[0];
  let title: string;
  if (first.kind === "ride") {
    const next = p.ride.find(
      (c) => info(c).grade === info(p.field[1]!).grade + 1,
    )!;
    title = "Ride · G" + info(next).grade + " " + short(next);
  } else if (first.kind === "sentinel") {
    title = "Perfect guard · " + short(p.hand.find((c) => c.id === first.id)!);
  } else if (first.kind === "skill" && first.effect === "cycle") {
    title =
      short(p.field[first.slot]!) + " · " + mechanic("Rest") + " & discard 1";
  } else return;
  ui.choices = [];
  ui.selected = "";
  ui.discard = { title, cost: first, draft: new DiscardDraft(s, options) };
}
export function beginSkill(s: State, options: SkillMove[]) {
  ui.skillMenu = [];
  if (!options.length) return;
  const first = options[0];
  if (options.some((m) => m.effect !== first.effect)) ui.skillMenu = options;
  else if (!ui.train && phantomAct(s, first)) {
    ui.phantom = new PhantomDraft(s,first);
    ui.selected = "";
  }
  else if (first.effect === "cycle") beginDiscard(s, options);
  else if (targetSide(first) !== undefined || first.payment.length)
    ui.skillDraft = new SkillDraft(options);
  else ui.choices = options;
}
