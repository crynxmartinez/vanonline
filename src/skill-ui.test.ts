import { describe, expect, it } from "vitest";
import { cards } from "./cards";
import { keywordGuide, skillList, skillText } from "./skill-ui";

describe("Legacy Prem skill presentation", () => {
  it("keeps Voidmaster's hand comparison above three separate outcomes", () => {
    const html = skillList(cards[35].skills);
    expect(html).toContain('hand.<ul class="ruleChoices"><li>If your opponent has more');
    expect(html).toContain("</li><li>If you have more");
    expect(html).toContain("</li><li>If tied, draw a card");
    expect(html).toContain('data-rule="Counter Flip"');
    expect(html).toContain('<span class="ruleValue">Critical +1</span>');
    expect(html).not.toContain("•");
  });
  it("renders every printed bullet once and leaves ordinary abilities inline", () => {
    for (const card of Object.values(cards)) {
      for (const skill of card.skills) {
        const html = skillList([skill]);
        const bullets = skill.text.split("•").length - 1;
        expect(html.match(/<li>/g) ?? [], skill.id).toHaveLength(bullets);
        expect(html.includes('<ul class="ruleChoices">'), skill.id).toBe(bullets > 0);
      }
    }
    const skill = { ...cards[35].skills[0], text: "Choose. • Flip 1 • <script>" };
    expect(skillList([skill])).toContain("<li>&lt;script&gt;</li>");
  });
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
  it("keeps alternate costs and separate once-per-turn activations visible", () => {
    const blade = skillList(cards[2].skills);
    expect(blade.match(/data-rule="Flip"/g)).toHaveLength(3);
    expect(blade).toContain("placed by your Persona");
    expect(skillList(cards[2].preSupportSkills!).match(/data-rule="Flip"/g)).toHaveLength(2);
    expect(blade).toContain('data-rule="Vent"');
    expect(blade).toContain("four or more Allies");
    expect(blade).not.toContain("grade 2 or greater");
    expect(cards[1].skills.map((a) => a.timing)).toEqual(["CONT", "ACT"]);
    expect(cards[4].skills.map((a) => a.timing)).toEqual(["ACT", "AUTO"]);
    for (const c of Object.values(cards))
      for (const a of c.skills)
        expect(a.text).not.toMatch(/\b(?:clan|Royal Paladin|Kagero)\b/i);
    const overlord = skillList(cards[4].skills);
    expect(overlord).toContain("discard a card");
    expect(overlord).toContain("t-AUTO");
    expect(overlord).toContain('data-rule="Stand"');
    expect(overlord).toContain("Power +5,000");
    expect(overlord.match(/1\/Turn/g)).toHaveLength(2);
  });
  it("omits redundant nation checks from all skill panels without losing meaningful restrictions", () => {
    for (const c of Object.values(cards)) {
      expect(skillList(c.skills), c.name).not.toMatch(
        /\b(?:nation|Keter Sanctuary|Dragon Empire|Brandt Gate|Dark States|Stoicheia|Lyrical Monasterio)\b/i,
      );
    }
    expect(cards[2003].skills[0].text).toContain(
      "When this unit attacks, COST",
    );
    expect(cards[2001].skills[0].text).toContain("When this unit is placed");
    expect(cards[7015].skills[1].text).toContain(
      "other than \u201cMermaid Idol, Riviere\u201d",
    );
    expect(cards[2042].skills[0].text).toContain("grade 1 or 2 unit");
    expect(cards[2051].skills[0].text).toContain("boosts your Persona");
    expect(
      skillList(cards[5005].skills).match(/class="vanSkill"/g),
    ).toHaveLength(3);
  });
  it("keeps named costs and multi-step payments intact", () => {
    const aleph = skillList(cards[5].skills);
    for (const key of [14, 48, 24]) expect(aleph).toContain(cards[key].name);
    expect(aleph).toContain('data-rule="Counter Flip"');
    const vortex = skillList(cards[13].skills);
    expect(vortex.match(/class="amount">\d+/g)).toEqual(
      [1, 1, 2, 2, 4].map((n) => 'class="amount">' + n),
    );
    expect(vortex).toContain("up to two more");
    expect(skillText("COST [Flip 1 & <script>]")).toContain(
      "&amp; &lt;script&gt;",
    );
    expect(skillText("Vent 8")).not.toContain("<button");
  });
});
