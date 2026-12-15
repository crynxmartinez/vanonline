import { describe, expect, it } from "vitest";
import { cards } from "./cards";
import { keywordGuide, skillList, skillText } from "./skill-ui";

describe("Legacy Prem skill presentation", () => {
  it("uses all six expanded badges with separate values and local symbols", () => {
    const list = Object.values(cards)
      .map((c) => skillList(c.skills))
      .join("");
    for (const word of [
      "Flip",
      "Counter Flip",
      "Essence",
      "Vent",
      "Stand",
      "Rest",
    ]) {
      expect(list).toContain(`data-rule="${word}"`);
      expect(keywordGuide()).toContain("m-" + word.replace(" ", "-"));
    }
    expect(list).not.toMatch(
      /src="undefined"|Soul-Charge|spend \d+ Soul|damage down|\+\dK/i,
    );
    expect(skillText("Stand")).toBe("Stand");
    expect(skillText("Rest this unit")).not.toContain("amount");
    expect(skillText("Flip 12")).toContain('class="amount">12<');
    expect(skillText("Counter Flip all")).toContain('class="amount">all<');
    expect(skillText("Turn a G card face up")).not.toContain("mechanic");
  });
  it("keeps each location, optional cost, and the granted ability separate", () => {
    const blade = skillList(cards[2].skills);
    expect(blade.match(/data-rule="Flip"/g)).toHaveLength(2);
    expect(blade.match(/you may pay/g)).toHaveLength(2);
    expect(blade).toContain("grade 2 or greater");
    expect(blade).toContain(
      "When this unit is placed on an Ally circle, you may pay",
    );
    expect(cards[1].skills.map((a) => a.timing)).toEqual(["CONT", "ACT"]);
    expect(cards[4].skills.map((a) => a.timing)).toEqual(["ACT"]);
    for (const c of Object.values(cards))
      for (const a of c.skills)
        expect(a.text).not.toMatch(/\b(?:clan|Royal Paladin|Kagero)\b/i);
    const overlord = skillList(cards[4].skills);
    expect(overlord).toContain('class="granted"');
    expect(overlord).toContain("t-AUTO");
    expect(overlord).toContain('data-rule="Stand"');
    expect(overlord).toContain("Power +5,000");
    expect(overlord).not.toContain("1/Turn");
  });
  it("omits redundant nation checks from all skill panels without losing meaningful restrictions", () => {
    for (const c of Object.values(cards)) {
      expect(skillList(c.skills), c.name).not.toMatch(
        /\b(?:nation|Keter Sanctuary|Dragon Empire|Brandt Gate|Dark States|Stoicheia|Lyrical Monasterio)\b/i,
      );
    }
    expect(cards[2003].skills[0].text).toContain(
      "When this unit attacks, you may pay COST",
    );
    expect(cards[2001].skills[0].text).toContain("only unit on the field");
    expect(cards[7015].skills[1].text).toContain(
      "other than Mermaid Idol, Riviere",
    );
    expect(cards[2042].skills[0].text).toContain("grade 1 or 2 unit");
    expect(cards[2051].skills[0].text).toContain("boosts your Persona");
    expect(
      skillList(cards[5005].skills).match(/class="vanSkill"/g),
    ).toHaveLength(2);
  });
  it("keeps named costs and multi-step payments intact", () => {
    const aleph = skillList(cards[5].skills);
    for (const key of [14, 48, 24]) expect(aleph).toContain(cards[key].name);
    expect(aleph).toContain('data-rule="Counter Flip"');
    const vortex = skillList(cards[13].skills);
    expect(vortex.match(/class="amount">\d+/g)).toEqual(
      [1, 5, 8].map((n) => 'class="amount">' + n),
    );
    expect(vortex).toContain("up to three");
    expect(skillText("COST [Flip 1 & <script>]")).toContain(
      "&amp; &lt;script&gt;",
    );
    expect(skillText("Vent 8")).not.toContain("<button");
  });
});
