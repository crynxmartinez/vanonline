import { info, type Card } from "./cards";
import type { State, Unit } from "./game";
import { labCard } from "./advanced";

// Scripted examples supply matching targets even when the nation doesn't
// have enough prints to form a legal 50-card deck yet.
const examples: Record<string, number[]> = {
  "Keter Sanctuary": [21, 42, 2030, 2004, 2059],
  "Dragon Empire": [22, 2061, 2064, 2005, 2035],
  "Dark States": [2022, 75, 2044, 2001, 2045],
  "Brandt Gate": [30, 60, 2072, 2008, 2074],
  Stoicheia: [38, 2050, 2052, 2011, 2054],
  "Lyrical Monasterio": [2036, 2075, 2037, 2020, 2036],
};
export function prepareBt02(s: State, key: number, ready: (c: Card) => Unit) {
  const [p, q] = s.players,
    sample = p.hand[0],
    data = info(sample);
  const pool = examples[data.nation];
  let index = 0;
  const card = (k: number) => labCard(k, "bt02-" + index++);
  const unit = (k: number) => ready(card(k));
  const rideFromHand =
    (data.grade === 3 && ![2002, 2069].includes(key)) ||
    [2013, 2031, 2070].includes(key);
  // Practice the relevant ride and inherited Soul bonuses with real cards.
  const predecessors: Record<number, number> = {
    2031: 48,
    3006: 3007,
    3018: 3064,
    4001: 4024,
    4004: 4012,
    4005: 4016,
    4006: 4018,
    4008: 4019,
    5004: 4001,
    5005: 4,
    6001: 6003,
    7002: 7011,
  };
  const current =
    predecessors[key] ?? ([2024, 2035].includes(key) ? key : pool[0]);
  p.field[1] = unit(
    rideFromHand || [2002, 2069, 2024, 2035].includes(key) ? current : pool[3],
  );
  p.history = [p.field[1]!];
  if ([2024, 2035].includes(key))
    p.ride = [card(pool[1]), card(pool[0]), card(pool[3])];
  p.field[0] = unit(key === 2062 ? 2016 : pool[0]);
  p.field[4] = unit(pool[1]);
  p.field[5] = unit(pool[2]);
  p.hand = [sample, ...pool.map(card)];
  p.deck = p.deck.map((_, i) => card(pool[i % pool.length]));
  if (key === 2009) {
    p.field[5] = null;
    p.deck.push(card(2001));
  }
  if (key === 2042) p.deck.push(card(2022));
  p.drop = pool.map(card);
  if ([2002, 2013].includes(key)) p.drop.unshift(card(key));
  if (key === 2007) p.soul = [];
  else while (p.soul.length < 8) p.soul.push(card(pool[1]));
  if ([5001, 5004, 5005, 5009, 7002].includes(key)) p.hand.push(card(key));
  switch (key) {
    case 3006:
      p.soul.push(card(3039), card(3073));
      break;
    case 3018:
      p.soul.push(card(3037), card(3067));
      break;
    case 5002:
      p.field[0] = unit(2);
      p.field[5] = unit(4024);
      break;
    case 6001:
      p.field[0] = unit(6017);
      p.field[4] = unit(6020);
      p.field[5] = unit(32);
      break;
    case 6005:
      p.soul.push(card(6031), card(6029));
      break;
    case 7001:
      p.field[3] = unit(7012);
      break;
    case 7002:
      p.soul.push(card(7015), card(7024));
      break;
    case 7003:
      p.field[0] = unit(7006);
      break;
    case 7004:
      p.field[0] = unit(7005);
      break;
  }
  while (p.damage.length < 5) p.damage.push({ ...card(pool[1]), up: true });
  if (key === 2048 || key === 2074) p.damage[0].up = false;
  if (key === 2064) q.field[3] = unit(3);
  if (rideFromHand || [2024, 2035].includes(key)) {
    s.phase = "ride";
    s.openingGrade = info(p.field[1]!).grade;
  }
  p.hasStandTriggers = p.deck.some((c) => info(c).trigger === "Stand");
}
