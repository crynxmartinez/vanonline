import { ready, start, type Player, type State } from "./game";
import { recommendations } from "./recommendations";
import { builtins, type Deck } from "./workshop";

type Setup = {
  allies: [slot: number, key: number][];
  hand: number[];
  damage: number[];
  top: number[]; // First check first.
  priorRide?: number;
};

// Keyed by the grade 3 Ride Deck card so a changed list cannot load another lesson.
const setups: Record<number, Setup> = {
  5002: {
    // Tom can attack before or after Majesty spends the Blasters.
    allies: [
      [0, 2017],
      [2, 2],
      [3, 42],
      [5, 4024],
    ],
    hand: [11, 10, 4045],
    damage: [47, 2068],
    top: [42, 10, 5015],
  },
  5005: {
    priorRide: 4,
    allies: [
      [0, 5038],
      [3, 48],
    ],
    hand: [5005, 15, 5057],
    damage: [24, 53],
    top: [22, 48, 22, 5038],
  },
  4008: {
    allies: [[4, 4076]],
    hand: [60, 59, 2019],
    damage: [63, 65],
    top: [4075, 3042, 60],
  },
  2009: {
    // Seifried can call the final check to the open front circle.
    allies: [
      [2, 3022],
      [3, 3044],
      [4, 75],
      [5, 75],
    ],
    hand: [74, 2010, 20],
    damage: [2045, 2046],
    top: [3022, 2001, 75],
  },
  5009: {
    // Attack with the left column first to practice replacing Rested Allies.
    allies: [
      [0, 5025],
      [3, 77],
    ],
    hand: [5009, 4017, 5046],
    damage: [2052, 2055],
    top: [5044, 77, 5021, 5046, 5025, 6029, 4016],
  },
  7002: {
    allies: [
      [0, 7005],
      [2, 7006],
      [3, 7021],
    ],
    hand: [7002, 7004, 7007],
    damage: [7027, 7028],
    top: [7012, 7021, 7006],
  },
};

const defender: Setup = {
  allies: [[0, 22]],
  hand: [24, 53, 48, 15],
  damage: [],
  top: [22, 23, 48, 13],
};

export class MissingRouteCard extends Error {}
function arrange(p: Player, setup: Setup) {
  p.deck.push(...p.hand.splice(0));
  const take = (key: number) => {
    const index = p.deck.findIndex((c) => c.key === key);
    if (index < 0) throw new MissingRouteCard("Missing route card " + key);
    return p.deck.splice(index, 1)[0];
  };
  const persona = p.ride.pop()!;
  p.history.push(...p.ride.splice(0));
  if (setup.priorRide) p.history.push(take(setup.priorRide));
  p.soul.push(...p.history);
  p.history.push(persona);
  p.field[1] = ready(persona);
  for (const [slot, key] of setup.allies) p.field[slot] = ready(take(key));
  p.hand = setup.hand.map(take);
  p.damage = setup.damage.map((key) => ({ ...take(key), up: true }));
  p.deck.push(...setup.top.map(take).reverse());
}

/** Fresh offline battle boundary with both lists validated by start(). */
export function routePosition(
  index: number,
  deck: Deck = recommendations[index],
): State {
  if (
    !Number.isInteger(index) ||
    !recommendations[index] ||
    deck.ride[3] !== recommendations[index].ride[3]
  )
    throw new RangeError("Unknown combo route");
  const setup = setups[deck.ride[3]];
  if (!setup) throw new RangeError("Missing combo setup for " + deck.name);
  const s = start(deck.team, 7400 + index, 0, [deck, builtins[1]]);
  for(const p of s.players)p.eligibilitySet = p.chainSet = p.supportSet = p.personaSet = p.roundTwo = p.approvedSet = true;
  arrange(s.players[0], setup);
  arrange(s.players[1], defender);
  s.turn = 7;
  s.openingGrade = setup.priorRide ? 3 : 2;
  s.phase = "battle";
  s.log = [deck.name + " · Practice battle"];
  return s;
}
