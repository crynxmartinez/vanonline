import type { Card } from "./cards";
import type {PublicEvent} from "./events";
import { actor, isPersonaRide, other, type Seat, type State } from "./game";

type Zone =
  | "deck"
  | "drop"
  | "hand"
  | "ride"
  | "field"
  | "damage"
  | "soul"
  | "g"
  | "orders"
  | "bound"
  | "guard"
  | "check"
  | "under"
  | "heart"
  | "mate";
export type Position = {
  seat: Seat;
  zone: Zone;
  index: number;
  hidden: boolean;
  rest: boolean;
};
export type CardMotion = {
  id: string;
  face?: Card;
  from: Position;
  to: Position;
  kind:
    | "call"
    | "ride"
    | "persona"
    | "stride"
    | "move"
    | "shift"
    | "rest"
    | "stand"
    | "flip"
    | "reveal";
};

// Only physical zones participate. Ride history and the Blitz receipt are references.
function positions(s: State) {
  const locations = new Map<string, { at: Position; face?: Card }>();
  for (const seat of [0, 1] as const) {
    const p = s.players[seat];
    function put(c: Card, zone: Zone, index = 0, hidden = false, rest = false) {
      locations.set(c.id, {
        at: { seat, zone, index, hidden, rest },
        face: hidden ? undefined : { id: c.id, key: c.key },
      });
    }
    for (const z of [
      "deck",
      "drop",
      "hand",
      "ride",
      "soul",
      "orders",
      "bound",
    ] as const)
      p[z].forEach((c, i) =>
        put(
          c,
          z,
          i,
          z === "deck" || z === "ride" || (z === "hand" && seat === 1),
        ),
      );
    p.g.forEach((c, i) => put(c, "g", i, !c.up));
    p.damage.forEach((c, i) => put(c, "damage", i, !c.up));
    p.field.forEach((c, i) => {
      if (!c) return;
      put(c, "field", i, false, c.rest);
      c.under?.forEach((unit) => put(unit, "under", i));
    });
    if (p.heart) put(p.heart, "heart", 1);
    if (p.mate) put(p.mate, "mate", 1);
    if (s.attack && seat === other(s.active))
      s.attack.guards.forEach((c, i) => put(c, "guard", i));
    if (s.check && seat === actor(s)) put(s.check, "check");
  }
  return locations;
}

function classify(
  before: State,
  after: State,
  from: Position,
  to: Position,
): CardMotion["kind"] | undefined {
  if (from.zone === to.zone && from.seat === to.seat) {
    if (from.hidden !== to.hidden) return "flip";
    if (to.zone === "damage" && from.index !== to.index) return "shift";
    if (
      to.zone === "hand" &&
      to.seat === 0 &&
      ((before.phase === "redraw" && after.phase !== "redraw") ||
        from.index !== to.index ||
        before.players[0].hand.length !== after.players[0].hand.length)
    )
      return "shift";
    if (from.zone === "field" && from.index !== to.index) return "move";
    if (from.rest !== to.rest) return to.rest ? "rest" : "stand";
    return;
  }
  if (to.zone === "check") return "reveal";
  if (to.zone === "field") {
    if (from.zone === "heart") return "move";
    if (to.index !== 1) return "call";
    if (from.zone === "g") return "stride";
    const prev = before.players[to.seat].field[1];
    return prev &&
      isPersonaRide(
        prev,
        after.players[to.seat].field[1]!,
        from.zone === "hand",
      )
      ? "persona"
      : "ride";
  }
  return "move";
}

export function cardMotions(before: State, after: State,events:readonly PublicEvent[]=[]): CardMotion[] {
  const origins = positions(before);
  const changes: CardMotion[] = [];
  for (const [id, destination] of positions(after)) {
    const origin = origins.get(id);
    if (!origin) continue;
    const from = origin.at,
      to = destination.at;
    const kind = classify(before, after, from, to);
    if (!kind) continue;
    const face = destination.face ?? origin.face;
    changes.push({ id, from, to, kind, face });
  }
  // Online projections intentionally replace hidden IDs. Bridge only known
  // public crossings. A missing receipt leaves the new card stationary.
  for (const e of events) {
    if(!e.arrival||e.slot===undefined)continue;
    const u=after.players[e.seat].field[e.slot];
    if(!u||u.key!==e.key||origins.has(u.id)||changes.some(m=>m.id===u.id))continue;
    const from:Position={seat:e.seat,zone:e.arrival,index:0,hidden:true,rest:false};
    const to:Position={seat:e.seat,zone:"field",index:e.slot,hidden:false,rest:u.rest};
    const kind=classify(before,after,from,to);
    if(kind)changes.push({id:u.id,face:{id:u.id,key:u.key},from,to,kind});
  }
  for(const seat of [0,1] as const){
    const a=before.players[seat],b=after.players[seat];
    const slot=events.find(e=>e.seat===seat && e.healSlot!==undefined)?.healSlot;
    if(slot!==undefined && a.damage[slot]?.key===0){
      // The healed card enters Drop before cleanup of any guardians.
      const card=b.drop[a.drop.length];
      if(card && !changes.some(m=>m.id===card.id)){
        changes.push({id:card.id,face:card,kind:"move",
          from:{seat,zone:"damage",index:slot,hidden:true,rest:false},
          to:{seat,zone:"drop",index:a.drop.length,hidden:false,rest:false}});
      }
    }
    if(slot===undefined && a.damage.length===b.damage.length)b.damage.forEach((c,index)=>{
      const old=a.damage[index];
      if(old.up===c.up||old.id===c.id||(old.key&&c.key))return;
      const face=old.up?old:c;
      const at:Position={seat,zone:"damage",index,hidden:!old.up,rest:false};
      changes.push({id:face.id,face:{key:face.key,id:face.id},kind:"flip",from:at,to:{...at,hidden:!c.up}});
    });
    // Only bridge hidden crossings that the server confirmed. Public cards
    // that already have physical motion must never receive a second flight.
    for(const e of events){
      const r=e.transfer;
      if(!r||e.seat!==seat||!a.deck.some(c=>!c.key))continue;
      let left=r.count;
      const from:Position={seat,zone:r.from,index:0,hidden:r.from!=="check",rest:false};
      for(const [index,c] of b[r.to].entries()){
        if(left<=0)break;
        if(origins.has(c.id)||changes.some(m=>m.id===c.id))continue;
        const hidden=r.to==="hand"&&seat===1;
        const face=hidden?(r.from==="check"?before.check:undefined):c;
        changes.push({id:c.id,kind:"move",from,to:{...from,zone:r.to,index,hidden},face});
        left--;
      }
    }
  }
  return changes;
}
