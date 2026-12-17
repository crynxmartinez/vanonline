// Order is starter, grade 1, grade 2, boss. Cross-rides and side grades
// don't complete a different printed line.
export const rideLines = [
  [4026, 4048, 4024, 4001],
  [4031, 4056, 4012, 4004],
  [4037, 4064, 4016, 4005],
  [4039, 4072, 4018, 4006],
  [4041, 4077, 4019, 4008],
  [3039, 3073, 3007, 3006],
  [3037, 3067, 3064, 3018],
  [7015, 7024, 7011, 7002],
] as const;

type Rows = Record<number, { name: string; print: string; text: string }>;
export function withRideLines(previous: Rows): Rows {
  const rows = { ...previous };
  const name = (k: number) => "“" + rows[k].name + "”";
  function revise(k: number, text: string) {
    rows[k] = { ...previous[k], text };
  }
  for (const [zero, one, two, boss] of rideLines) {
    const starter = previous[zero].text;
    revise(
      zero,
      zero === 7015
        ? starter.replace("top seven", "top nine")
        : zero === 3037 || zero === 3039
          ? starter.replace("top five", "top seven")
          : starter.replace(
              "up to one " + name(two),
              "up to one " + name(two) + " or " + name(boss),
            ),
    );
    revise(
      one,
      previous[one].text +
        "\n[AUTO](Soul): When " +
        name(two) +
        " rides this unit, if you have " +
        name(zero) +
        " in your Soul, COST [discard a card from your hand], search your deck for up to one " +
        name(boss) +
        ", reveal it and put it into your hand, and shuffle your deck.",
    );
    revise(
      two,
      previous[two].text +
        "\n[AUTO](Soul): When " +
        name(boss) +
        " rides this unit, if you have " +
        name(one) +
        " in your Soul, you may return one " +
        name(boss) +
        " from your Drop to your hand.",
    );
    const text = previous[boss].text,
      copy = "discard one " + name(boss) + " from your hand";
    switch (boss) {
      case 4001:
        revise(
          boss,
          text.replace(
            "Flip 2 & retire three of your Allies]",
            "Flip 2 & retire three of your Allies] or COST [" +
              copy +
              " & retire three of your Allies]",
          ),
        );
        break;
      case 3006:
      case 3018:
        revise(
          boss,
          text.replace("COST [Flip 2]", "COST [Flip 2] or COST [" + copy + "]"),
        );
        break;
      case 4004:
        revise(
          boss,
          text +
            " If its Power before Boost is 15,000 or greater, you may pay COST [" +
            copy +
            "] to get both Critical +1 and drive +1 instead.",
        );
        break;
      case 4005:
        revise(
          boss,
          text.replace(
            "into your Soul], choose",
            "into your Soul] or COST [" + copy + "], choose",
          ),
        );
        break;
      case 4006:
        revise(
          boss,
          text.replace(
            "COST [Flip 2] to retire two",
            "COST [Flip 2] or COST [" + copy + "] to retire two",
          ),
        );
        break;
      case 4008:
        revise(
          boss,
          text.replace(
            "discard two cards from your hand], Stand",
            "discard two cards from your hand] or COST [Flip 1 & " +
              copy +
              "], Stand",
          ),
        );
        break;
      case 7002:
        revise(
          boss,
          text.replace(
            "COST [Flip 1 & discard a " + name(boss) + " from your hand]",
            "COST [Flip 1 & " + copy + "] or COST [Flip 2]",
          ),
        );
        break;
    }
  }
  return rows;
}
