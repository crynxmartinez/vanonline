import type { cards } from "./cards";
import { escapeText as esc } from "./visuals";
import "./skill-ui.css";

const icons = import.meta.glob<string>(
  [
    "../docs/mechanic-symbols/v1/*.svg",
    "!../docs/mechanic-symbols/v1/Comparison.svg",
  ],
  { eager: true, import: "default", query: "?url" },
);
const meanings = {
  Flip: "Turn the indicated number of face-up cards in your Damage Zone face down.",
  "Counter Flip":
    "Turn the indicated number of face-down cards in your Damage Zone face up. All means every face-down card.",
  Essence:
    "Put the indicated number of cards from the top of your deck into your Soul.",
  Vent: "Choose the indicated cards in your Soul and put them into your Drop.",
  Stand: "Turn a resting unit upright.",
  Rest: "Turn a standing unit sideways.",
};
type Keyword = keyof typeof meanings;
type Skill = (typeof cards)[number]["skills"][number];

// Only skill explanations are interactive. Action buttons and log entries
// contain passive badges so that they retain a single tap target.
export function badge(word: Keyword, count?: number | "all", explain = false) {
  const slug = word.replace(" ", "-");
  const url = icons[`../docs/mechanic-symbols/v1/${slug}.svg`];
  const tag = explain ? "button" : "span";
  const attrs = explain
    ? ` type="button" data-rule="${word}" aria-expanded="false"`
    : "";
  return `<${tag} class="mechanic m-${slug}"${attrs}><img alt="" draggable="false" src="${url}">${word}${count === undefined ? "" : ` <span class="amount">${count}</span>`}</${tag}>`;
}

// Keep the card data as readable plain text. Only explicit action verbs
// receive badges, never the Stand trigger title or generic G-zone flips.
export function skillText(text: string, explain = false) {
  return esc(text).replace(
    /\b(Counter Flip|Flip|Essence|Vent) (\d+|all)\b|\b(Stand|Rest)\b(?= )|\bCOST\b|\b(?:Power|Critical) [−+]\d+(?:,\d{3})*\b/g,
    (token, resource, count, orientation) => {
      if (resource)
        return badge(
          resource,
          count === "all" ? count : Number(count),
          explain,
        );
      if (orientation) return badge(orientation, undefined, explain);
      return `<span class="ruleValue">${token}</span>`;
    },
  );
}

// Keep prompts and logs inline. Card details give each printed outcome a row.
export function skillBody(text: string, explain = false) {
  const [intro, ...choices] = text.split(/\s*•\s*/);
  const lead = skillText(intro, explain);
  if (!choices.length) return lead;
  const items = choices.map((choice) => `<li>${skillText(choice, explain)}</li>`);
  return `${lead}<ul class="ruleChoices">${items.join("")}</ul>`;
}

const timing = (label: string) =>
  `<span class="ruleTiming t-${label}">${label}</span>`;
export function skillList(skills: readonly Skill[]) {
  return (
    skills
      // Keep the original ability for rules checks, but omit impossible penalties in single-nation play.
      .filter((a) => !("offNationOnly" in a && a.offNationOnly))
      .map((a) => {
        const zone =
          "printedZone" in a && a.printedZone==="A/G" ? "Ally / Guardian" : a.id === "18.CONT.0"
            ? "Persona / Ally / Guardian"
            : a.zone === "Field"
              ? "Persona / Ally"
              : a.zone;
        const [text, granted] = a.text.split("\n[AUTO] ");
        const limit =
          a.limit === "copy-turn"
            ? '<span class="ruleValue">1/Turn'+("byName" in a && a.byName?" by name":"")+'</span>'
            : "";
        return `<div class="vanSkill"><div class="ruleHeader">${timing(a.timing)} ${esc(zone)} ${limit}</div>${skillBody(text, true)}${granted ? `<div class="granted">${timing("AUTO")} ${skillBody(granted, true)}</div>` : ""}<div class="ruleHelp" role="status" hidden></div></div>`;
      })
      .join("") || "<p>No special ability.</p>"
  );
}

export function keywordGuide() {
  return (Object.keys(meanings) as Keyword[])
    .map(
      (word) =>
        `<p class="keywordRow">${badge(word, word === "Stand" || word === "Rest" ? undefined : 1)} ${meanings[word]}</p>`,
    )
    .join("");
}

export function explainRule(button: HTMLButtonElement) {
  const section = button.closest(".vanSkill");
  const note = section?.querySelector<HTMLElement>(".ruleHelp");
  const word = button.dataset.rule as Keyword;
  if (!section || !note || !Object.hasOwn(meanings, word)) return;
  const show = button.getAttribute("aria-expanded") !== "true";
  section
    .querySelectorAll("[data-rule]")
    .forEach((el) =>
      el.setAttribute("aria-expanded", String(show && el === button)),
    );
  note.hidden = !show;
  note.textContent = show ? word + " — " + meanings[word] : "";
  if (show) note.scrollIntoView({ block: "nearest" });
}
