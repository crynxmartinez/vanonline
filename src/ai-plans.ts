import { cards } from "./cards";
import { bossKeys } from "./eligibility";

export const aiProfiles = ["Aggressive", "Defensive", "Combo", "Control", "Adaptive"] as const;
export type AIProfile = typeof aiProfiles[number];
type Lead = "center" | "flank" | "ally";

export type BossPlan = Readonly<{
  profile: AIProfile;
  setup: string;
  ride: string;
  resources: string;
  targets: string;
  finish: string;
  lead: Lead;
  flip: number;
  keepCopy: boolean;
}>;

// Lead describes attack order or the first target. Flip is the preferred
// reserve for the boss, not a second source of skill costs or legality.
type PlanRow = [AIProfile, Lead, number, string, string, string, string?];
const copyCosts = new Set([3006, 3018, 4001, 4004, 4005, 4006, 4008, 5001, 5004, 5005, 5009, 7002]);
const plans: Record<number, PlanRow> = {
  1: ["Combo", "center", 2, "Fill the Ally circles.", "Reserve Flip 2 or Flip 1 for Blaster Blade.", "Complete the field and power another Ally before attacking."],
  4: ["Control", "ally", 1, "Keep a card to discard.", "Vent 1 for Power and save Flip 1 for the hit.", "Stand after hitting an Ally and attack the Persona."],
  5: ["Combo", "center", 2, "Gather Bahr, Tahr and Aleph in Drop or Soul.", "Flip 2 and Vent the trio to refund the payment.", "Use extra drive and Critical, then attack with an Embodiment."],
  6: ["Defensive", "center", 0, "Keep at least four cards in hand.", "Use Essence and the offered top cards to manage draws.", "Keep the four-card bonus for the Persona attack."],
  8: ["Combo", "flank", 1, "Build two front columns.", "Reserve Flip 1 for a grade 3 check.", "Stand spent attackers on eligible checks and grant Critical."],
  9: ["Control", "ally", 1, "Look for two opposing front Allies.", "Keep Flip 1 and Vent 3 available.", "Retire the other front Ally after a hit to draw two."],
  10: ["Combo", "center", 2, "Leave a front circle open for Blaster Blade.", "Save a discard and Flip 2.", "Power the Blades and use Critical from Soul.", "Ride over Blaster Blade."],
  13: ["Control", "center", 2, "Build Soul through Essence.", "Save Flip 2 and Vent 2, plus four more Soul at five damage.", "Remove opposing attackers and use the gained Power."],
  28: ["Combo", "flank", 3, "Develop both columns and build Soul.", "Keep Flip 3 and Vent 6 available.", "Try to Stand the whole field after a hit."],
  33: ["Aggressive", "flank", 0, "Call an expendable front Ally.", "Retire it after it attacks.", "Remove a rival Ally and use the extra Power."],
  35: ["Adaptive", "center", 1, "Compare both hand counts.", "Reserve Flip 1.", "Press for Critical with a larger hand or cut their hand down."],
  36: ["Control", "center", 1, "Build Soul for removal.", "Reserve Flip 1 and Vent 3.", "Put a high-grade opposing Ally into Soul for Power."],
  2002: ["Combo", "flank", 1, "Put Samurai Spirit and Knight Spirit into Drop.", "Save Flip 1 and a Rested Ally.", "Call both Spirits to extend the attack."],
  2004: ["Combo", "center", 0, "Spread Allies across columns.", "Vent 3 for a column or 5 for the wider attack.", "Power three columns for extra Critical."],
  2005: ["Control", "center", 0, "Build Soul and look for a complete opposing column.", "Vent 2 for a booster or 5 for a column.", "Clear two Allies to gain drive."],
  2006: ["Control", "center", 1, "Count opposing grade 2 Allies.", "Save Flip 1 and remove a non-grade 2 Ally if possible.", "Attack while intercepts are disabled."],
  2007: ["Defensive", "center", 2, "Keep Soul small.", "Flip 2 for a draw when Soul is low.", "Empty Soul to enable the Power bonus."],
  2009: ["Aggressive", "center", 0, "Place a center booster and leave a front circle open.", "Keep Vent 1 for the refund.", "Call an eligible drive check to attack again."],
  2011: ["Combo", "center", 3, "Build Drop with different grades.", "Save Flip 1 and Vent 2 or Flip 3 and Vent 6.", "Revive three different grades for the Power bonus."],
  2021: ["Combo", "center", 0, "Leave space for calls.", "Save three or six Soul.", "Call attackers from the cards shown by the skill."],
  3001: ["Control", "center", 3, "Look for a low-grade opposing Ally.", "Save Flip 3 and Vent 6.", "Force a low-grade ride and attack the replacement Persona."],
  3002: ["Combo", "center", 1, "Build Soul toward ten cards.", "Use Flip 1 and an expendable Ally.", "Reach ten Soul for Critical and force a retirement."],
  3004: ["Aggressive", "center", 1, "Keep front attackers and a cheap spare Ally.", "Reserve Flip 1 and a retirement.", "Power the front row before the other attacks."],
  3006: ["Combo", "center", 2, "Keep the Moon line in Soul.", "Reach six Soul and use Flip 2 or a matching copy.", "Order the revealed cards for drive checks.", "Follow Ichibyoshi, Crescent Moon and Half Moon."],
  3008: ["Combo", "flank", 2, "Build at least three Allies.", "Save Flip 2 and a discard.", "Rest the field to Stand the Persona again."],
  3009: ["Combo", "center", 2, "Gather Werwolf Sieger in Soul.", "Use Flip 1 for calls or Flip 2 for Power.", "Leave a Sieger in Soul for Critical."],
  3013: ["Control", "center", 1, "Arrange a revealed grade matching an opposing Ally.", "Save Flip 1 and Vent 2.", "Remove the matching Ally for Power."],
  3018: ["Combo", "center", 2, "Keep the Galahad line in Soul.", "Reach six Soul and use Flip 2 or a matching copy.", "Add Critical and gain drive from the completed line.", "Follow Drangal, Quests and Tribulations."],
  3020: ["Aggressive", "center", 1, "Build a column that can Rest together.", "Save Flip 1 for the higher threshold.", "Reach 14,000 before Boost for Critical or 24,000 for extra drive."],
  4001: ["Combo", "center", 2, "Build at least three expendable Allies.", "Retire three and use Flip 2 or a matching copy.", "Pressure the Persona with extra Critical after clearing Allies.", "Ride over Blaster Dark."],
  4004: ["Aggressive", "center", 0, "Collect different Enigman names in Soul.", "Keep a matching copy for both bonuses.", "Reach 15,000 before Boost and press for Critical.", "Follow the Enigman line."],
  4005: ["Control", "center", 1, "Keep a spare Ally for Soul.", "Save Flip 1 and an Ally or a matching copy.", "Freeze two Allies and retire one on hit.", "Ride over Elite Mutant, Giraffa."],
  4006: ["Control", "center", 2, "Keep Dusk in Soul.", "Save Flip 2 or a matching copy for two retirements.", "Remove Allies on hit or Vent another card to search on miss.", "Ride over Amber Dragon, Dusk."],
  4008: ["Combo", "center", 2, "Boost the Persona.", "Keep Flip 1 and a copy or Flip 2 and two discards.", "Stand the Persona and booster after a hit.", "Ride over Blaukluger."],
  4020: ["Combo", "flank", 0, "Leave space for Snogal and Brugal.", "Keep a discard for the ride.", "Move a used booster behind another attacker."],
  4027: ["Combo", "flank", 0, "Set up a strong back row.", "Rest a booster and save Vent 1 for a miss.", "Reach 17,000 before Boost to strengthen the Stand."],
  4032: ["Control", "center", 1, "Count Rested opposing Allies.", "Save Flip 1 and Vent 3.", "Freeze Rested threats and use the gained Power."],
  5001: ["Defensive", "center", 1, "Find a second Mandala Lord.", "Reserve Flip 1 and a matching copy for defense.", "Reduce a key attack and counterattack next turn."],
  5002: ["Combo", "flank", 1, "Collect Blaster Blade and Blaster Dark.", "Keep Flip 1 for the missing name.", "Move the Blasters into Soul for Critical.", "Ride over either Blaster."],
  5004: ["Combo", "center", 2, "Hold a matching copy.", "Save Flip 2 and the copy.", "Gain Power and Critical with extra drive from the base.", "Ride over Phantom Blaster Dragon when available."],
  5005: ["Combo", "center", 2, "Hold a matching copy.", "Save Flip 2 and the copy.", "Stand after attacking and attack again.", "Ride over Dragonic Overlord or put it in Soul on placement."],
  5006: ["Combo", "flank", 1, "Leave room for a second Miracle Beauty.", "Save a discard and Flip 1.", "Reach 22,000 with Boost to Stand the whole column."],
  5007: ["Combo", "center", 1, "Build Soul and spread Allies.", "Save Flip 1 and reach six or ten Soul.", "Power ready attackers or grant one extra Critical."],
  5009: ["Combo", "flank", 1, "Call a grade 0 and retain a copy.", "Save Flip 1 and the copy.", "Replace Rested attackers after a Persona hit."],
  5027: ["Combo", "flank", 2, "Use two different front names.", "Save Flip 2 and Vent 2.", "Replace spent front Allies with Standing copies."],
  5036: ["Control", "flank", 0, "Recover a low-grade Ally from Drop.", "Retire a Rested Ally.", "Push for a hit or retire an eligible Ally on a miss."],
  6001: ["Combo", "flank", 1, "Gather four Raizers in Soul.", "Keep Flip 1 for the Stand.", "Stand a front Raizer and attack with extra Critical.", "Follow the Raizer line."],
  6002: ["Control", "center", 1, "Place Left and Right Arrester on their own sides.", "Save Flip 1 and Vent 1 for the search.", "Keep both Arresters to pressure the next ride."],
  6004: ["Combo", "flank", 1, "Build four Allies and keep a Chimera in Soul.", "Save Flip 1 and a Rested Ally.", "Call a Chimera for a powered attack."],
  6005: ["Combo", "center", 1, "Leave two circles open for Machining units.", "Save Flip 1 and a hand card for Soul.", "Stand both called units to draw and attack.", "Ride over Machining units."],
  6006: ["Defensive", "center", 0, "Keep the Ally circles empty.", "Save Vent 2 for defense.", "Attack alone for extra Power and Critical."],
  7001: ["Combo", "flank", 2, "Cycle a spare Pacifica.", "Reserve Flip 2 and Vent 4.", "Call different names over spent Allies on hit."],
  7002: ["Combo", "center", 1, "Keep attackers Standing and retain a copy.", "Save Flip 1 and a copy or Flip 2.", "Power Allies on hit or ride again after a miss.", "Ride over Super Idol, Riviere."],
  7003: ["Combo", "center", 0, "Develop at least three Allies.", "Return three Allies on placement.", "Call different names and attack with the return bonus."],
  7016: ["Combo", "flank", 0, "Build a field of different names.", "Return a spent Ally on a grade 3 check.", "Call a fresh attacker with a different name."],
};

const targets: Record<Lead, string> = {
  ally: "Hit an exposed Ally first, then target the Persona.",
  center: "Lead with the Persona against the opposing Persona.",
  flank: "Attack with a front Ally first, then pressure the Persona.",
};

export function bossPlan(key: number): BossPlan | undefined {
  if (!bossKeys.has(key)) return;
  const [profile, lead, flip, setup, resources, finish, ride] = plans[key];
  return {
    profile, lead, flip, setup, resources, finish,
    ride: ride ?? "Use the Ride Deck to reach " + cards[key].name + ".",
    targets: targets[lead], keepCopy: copyCosts.has(key),
  };
}
