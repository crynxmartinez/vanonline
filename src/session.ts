import { rules } from "./legacy";
import type { Deck } from "./workshop";
import type { Team } from "./cards";
import {
  actor,
  apply,
  legal,
  opening,
  type State,
  type Seat,
  type Move,
} from "./game";

// Private local match record. Only view() may cross a future player boundary.
type Setup = {
  timing?: 2;
  roundTwo?: boolean;
  approvedSet?: boolean;
  personaSet?: boolean;
  supportSet?: boolean;
  chainSet?: boolean;
  eligibilitySet?: boolean;
  id: string;
  team: Team;
  seed: number;
  format?: typeof rules.version;
  lists?: [Deck, Deck];
};
type Command = { match: string; seat: Seat; revision: number; move: Move };
type RecordOfPlay = { setup: Setup; events: Command[] };
export type Match = RecordOfPlay & { state: State };
export function newMatch(setup: Setup): Match {
  // Existing 1.5 recordings already have deck snapshots but predate the explicit format tag.
  if (setup.format !== undefined && setup.format !== rules.version)
    throw Error(
      `This match requires another ruleset. Only ${rules.version} is supported.`,
    );
  const state = opening(setup.team, setup.seed, setup.lists);
  if (setup.approvedSet && setup.roundTwo) for(const p of state.players)p.approvedSet=true;
  if(setup.personaSet && setup.approvedSet && setup.roundTwo)for(const p of state.players){
    p.personaSet=true;
    if(setup.supportSet) p.supportSet=true;
    if(setup.supportSet && setup.chainSet) p.chainSet=true;
    if(p.chainSet && setup.eligibilitySet) p.eligibilitySet=true;
  }
  if (setup.roundTwo) for (const p of state.players) p.roundTwo = true;
  if (setup.timing !== 2) state.legacyQueue = true;
  state.redrawSeat = 0;
  return { setup: { ...setup, format: rules.version }, events: [], state };
}
export function submit(m: Match, command: Command): Match {
  const { seat, match, revision, move } = structuredClone(command);
  if (
    match !== m.setup.id ||
    revision !== m.events.length ||
    seat !== actor(m.state)
  )
    throw Error("Wrong table, revision or acting seat");
  const state = apply(m.state, move);
  return {
    setup: m.setup,
    state,
    events: [...m.events, { match, seat, revision, move }],
  };
}
export function resume(record: RecordOfPlay) {
  return record.events.reduce(submit, newMatch(record.setup));
}
export function view(m: Match, viewer: Seat) {
  const s = m.state,
    turn = actor(s),
    acting = turn === viewer;
  const players = s.players.map((p, i) => {
    const own = viewer === i;
    return {
      team: p.team,
      handCount: p.hand.length,
      hand: own ? p.hand : undefined,
      deckCount: p.deck.length,
      rideCount: p.ride.length,
      ride: own ? p.ride : undefined,
      field: p.field,
      history: p.history,
      drop: p.drop,
      bound: [...p.bound, ...(p.hiddenBind ?? []).map(() => null)],
      orders: p.orders,
      soul: p.soul,
      heart: p.heart,
      mate: p.mate,
      g: p.g.map((c) => (own || c.up ? c : null)),
      damage: p.damage.map((c) => (own || c.up ? c : null)),
    };
  });
  return structuredClone({
    match: m.setup.id,
    format: s.format,
    revision: m.events.length,
    turn: s.turn,
    phase: s.phase,
    active: s.active,
    actor: turn,
    attack: s.attack,
    check: s.check,
    players,
    pending: acting ? s.steps[0] : undefined,
    inspected:
      acting && s.steps[0]?.kind === "effect" && s.steps[0].mode === "peek"
        ? s.players[viewer].deck.at(-1)
        : undefined,
    moves: acting ? legal(s) : [],
    winner: s.winner,
    reason: s.reason,
  });
}
