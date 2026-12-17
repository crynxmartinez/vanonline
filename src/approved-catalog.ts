import { approvedRows } from "./approved-data";
import type { Zone } from "./skill-spec";

// Printed text is data. Never execute workbook expressions as game rules.
const locations: Record<string, Zone> = {
  P: "Persona",
  A: "Ally",
  G: "Guardian",
  "P/A": "Field",
  "A/G": "Ally",
  "P/A/G": "Field",
  Soul: "Soul",
  Hand: "Hand",
  Drop: "Drop",
  Deck: "Deck",
};
export function workbookSkills(key: number) {
  if (key <= 27 || !approvedRows[key]) return;
  return approvedRows[key].text.split(/\r?\n(?=\[)/).map((line, i) => {
    const match =
      /^\[(ACT|AUTO|CONT)\]\(([^)]+)\)\s*(\[1\/Turn(?: by name)?\])?:\s*(.*)$/is.exec(
        line,
      );
    const trigger = /^\[(\w+) Trigger\]\s*(.*)$/s.exec(line);
    if (!trigger && !match)
      throw Error("Invalid skill header " + key + " " + line);
    const timing = (trigger ? "TRIG" : match![1].toUpperCase()) as
      | "TRIG"
      | "ACT"
      | "AUTO"
      | "CONT";
    const zone = trigger ? "Check" : locations[match![2]];
    const text = trigger ? trigger[2] : match![4].replace(/^1\/turn:\s*/i, "");
    const cost =
      [...text.matchAll(/COST \[([^\]]+)\]/gi)].map((m) => m[1]).join(" or ") ||
      "none";
    const when =
      timing === "ACT"
        ? "Main"
        : timing === "TRIG"
          ? "revealed"
          : text.split(",")[0];
    return {
      id: key + "." + timing + "." + i,
      zone,
      timing,
      text,
      when,
      cost,
      printedZone: match?.[2],
      byName: /1\/Turn by name/i.test(line),
      limit: /1\/Turn/i.test(line) ? ("copy-turn" as const) : ("none" as const),
      duration:
        timing === "CONT"
          ? "continuous"
          : /end of (that |the )?battle/i.test(text)
            ? "battle"
            : /end of (the )?turn/i.test(text)
              ? "turn"
              : "instant",
      target: text.match(/choose ([^,\.]+)/i)?.[1] ?? "source",
      ...(timing === "ACT" ? { effect: "approved" as const } : {}),
    };
  });
}
