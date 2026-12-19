import { menu } from "../state";
import { view, rows, badge, btn } from "../layout";
import { crest } from "../../visuals";
import { data } from "../../hub";

export const lessons = [
  "Opening hand",
  "Ride and call",
  "Boost by column",
  "Guard and check",
];
export const drills = [
  "Opening hand",
  "Attacking with support",
  "Guard decisions",
  "Card practice",
];
export const desc = [
  "Choose the cards to replace and confirm your first hand.",
  "Ride from your Ride Deck, then place a new Ally.",
  "Attack with a standing unit and support it directly from behind.",
  "Use shield to stop an attack. Watch how drive checks change the outcome.",
  "Choose any of the 476 base cards to try in a scripted position.",
];
export function academy() {
  const learn = menu.page === "Learn",
    idx = learn ? menu.lesson : menu.drill,
    index = learn ? menu.lesson : [0, 2, 3, 4][menu.drill],
    list = learn ? lessons : drills;
  return view(
    learn ? "Learn to play" : "Practice",
    learn
      ? data.lessons.filter((v) => v === 3).length + " / 4 complete"
      : "Pick a drill",
    rows(
      list.map((t, i) =>
        learn
          ? (data.lessons[i] === 3 ? "✓ " : "") +
            t +
            " · " +
            data.lessons[i] +
            "/3"
          : t,
      ),
      "pick",
      idx,
    ) +
      `<div class="lessonCover">${crest([1, 2, 42, 4, 9][index], "lesson-" + index)}<div>${badge(learn ? "Lesson 0" + (idx + 1) : "Practice")}<h2>${list[idx]}</h2><p>${desc[index]}</p>${btn("train", learn ? (data.lessons[idx] === 3 ? "Repeat lesson" : data.lessons[idx] ? "Resume lesson" : "Start lesson") : "Start drill", "cta")}${learn?"":btn("sandbox","Training Sandbox")}</div></div>`,
    "",
  );
}
