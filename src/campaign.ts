import { challenges } from "./challenges";
import { artwork, escapeText } from "./visuals";
import type { Deck } from "./workshop";

// The team field is the legacy seat label. Deck eligibility uses nation.
const amon: Deck = {
  id: "campaign-amon",
  name: "Amon’s Court",
  nation: "Dark States",
  team: "Royal Paladin",
  cover: 3002,
  g: [],
  ride: [3025, 3024, 3022, 3002],
  units: [
    [3046, 4],
    [2045, 4],
    [2046, 4],
    [3048, 4],
    [3011, 4],
    [3024, 3],
    [3044, 4],
    [3012, 3],
    [3022, 3],
    [3010, 4],
    [71, 4],
    [3023, 2],
    [3002, 3],
    [36, 4],
  ],
};
const rose: Deck = {
  id: "campaign-rose",
  name: "Trailing Rose",
  nation: "Stoicheia",
  team: "Royal Paladin",
  cover: 5009,
  g: [],
  ride: [5026, 5046, 5024, 5009],
  units: [
    [5052, 4],
    [2052, 4],
    [5053, 4],
    [5054, 4],
    [5011, 4],
    [5046, 3],
    [5049, 4],
    [5047, 3],
    [5024, 3],
    [5010, 4],
    [5043, 4],
    [5025, 2],
    [5009, 3],
    [5022, 4],
  ],
};

type Stage = { chapter: string; plan: string; anchor: number; deck?: Deck };
const stages: Stage[] = [
  { chapter: "Fundamentals", plan: "Build a boosted column", anchor: 1 },
  { chapter: "Dragon Empire", plan: "Guard against repeat attacks", anchor: 4 },
  { chapter: "Brandt Gate", plan: "Watch for Stand effects", anchor: 8 },
  {
    chapter: "Dark States",
    plan: "Outpace Amon’s Soul growth",
    anchor: 2004,
    deck: amon,
  },
  {
    chapter: "Stoicheia",
    plan: "Break the Rose formation",
    anchor: 6,
    deck: rose,
  },
  {
    chapter: "Lyrical Monasterio",
    plan: "Press Pacifica’s hand",
    anchor: 7001,
  },
  { chapter: "Keter Sanctuary", plan: "Deny sacrifices", anchor: 4001 },
  { chapter: "Quarterfinal", plan: "Race Tsukuyomi’s draws", anchor: 3006 },
  { chapter: "Semifinal", plan: "Stop the End’s first hit", anchor: 5005 },
  { chapter: "Final", plan: "Save a Sentinel for Overlord", anchor: 5004 },
];
const rewards = [
  { unlock: 1, kind: "Sleeves", name: "Sunburst", style: "sunburst" },
  { unlock: 3, kind: "Title", name: "Circuit Ace", style: "ace" },
  { unlock: 5, kind: "Portrait", name: "Ice Fox", style: "fox" },
  { unlock: 7, kind: "Playmat", name: "Aurora", style: "aurora" },
  { unlock: 10, kind: "Title", name: "Grand Champion", style: "champion" },
  { unlock: 2, kind: "Banner", name: "Polar sky", style: "polar" },
];

const storageKey = "vanonline.campaign.1";
type Progress = { cleared: number; equipped: number[]; stars: number[];
  decks?: Record<string, Record<string,number>> };
const empty = (): Progress => ({ cleared: 0, equipped: [], stars: [] });
const inRange = (n: number, max: number) =>
  Number.isInteger(n) && n >= 0 && n <= max;
let temporary: Progress | undefined;

function progress(): Progress {
  if (temporary) return temporary;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return empty();
    const p = JSON.parse(raw);
    if (
      inRange(p?.cleared, stages.length) &&
      Array.isArray(p.stars) &&
      p.stars.length <= challenges.length &&
      p.stars.every((n: number) => inRange(n, 2)) &&
      Array.isArray(p.equipped) &&
      p.equipped.every(
        (i: number) =>
          inRange(i, rewards.length - 1) && rewards[i].unlock <= p.cleared,
      ) &&
      new Set(p.equipped.map((i: number) => rewards[i].kind)).size ===
        p.equipped.length
    )
      return p;
  } catch {
    // Protect unreadable data. The campaign remains playable for this session.
  }
  temporary = empty();
  return temporary;
}

function save(p: Progress) {
  if (!temporary) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(p));
      return;
    } catch {
      // Retain the latest progress in memory when storage is full or blocked.
    }
  }
  temporary = p;
}

export function stars(index: number) {
  return progress().stars[index] ?? 0;
}

export function saveStars(index: number, count: number) {
  if (!inRange(index, challenges.length - 1) || !inRange(count, 2)) return;
  const p = progress();
  const best = challenges.map((_, i) =>
    Math.max(p.stars[i] ?? 0, index === i ? count : 0),
  );
  save({ ...p, stars: best });
}

export function campaignStage(index: number): Stage | undefined {
  if (!inRange(index, stages.length - 1) || index > progress().cleared) return;
  return structuredClone(stages[index]);
}

export function recordCampaignWin(index: number) {
  const p = progress();
  if (index !== p.cleared || index >= stages.length) return;
  save({ ...p, cleared: index + 1 });
}

export function collection(deck?:string) {
  const p=progress();
  const override=deck ? p.decks?.["deck-"+deck] : undefined;
  const equipped=rewards.flatMap((r,i)=>{
    if(r.unlock>p.cleared)return [];
    const v=override?.[r.kind];
    const valid=v===-1 || (Number.isInteger(v) && v!==undefined &&
      rewards[v]?.kind===r.kind && rewards[v].unlock<=p.cleared);
    return (valid?v===i:p.equipped.includes(i))?[i]:[];
  });
  return {cleared:p.cleared,equipped,rewards,override};
}

export function deckReward(deck?:string, index?:number) {
  const p=progress();
  if (index!==undefined && (!rewards[index] || rewards[index].unlock>p.cleared)) return;
  if (!deck) {
    if (index!==undefined) return chooseReward(index);
    save({...p,equipped:[]});
  } else {
    const decks={...p.decks}, key="deck-"+deck;
    if(index===undefined) delete decks[key];
    else decks[key]={...decks[key],[rewards[index].kind]:collection(deck).equipped.includes(index)?-1:index};
    save({...p,decks});
  }
  applyRewards();
}

export function campaignTitle(deck?:string) {
  return collection(deck)
    .equipped.map((i) => rewards[i])
    .find((r) => r.kind === "Title")?.name;
}

export function applyRewards(deck?:string) {
  const p = collection(deck);
  if (typeof document === "undefined") return;
  rewards.forEach((r, i) =>
    document.documentElement.classList.toggle(
      "reward-" + r.style,
      p.equipped.includes(i),
    ),
  );
}

export function chooseReward(index: number) {
  const p = progress();
  if (!inRange(index, rewards.length - 1) || rewards[index].unlock > p.cleared)
    return;
  const equipped = p.equipped.filter(
    (i) => rewards[i].kind !== rewards[index].kind,
  );
  if (!p.equipped.includes(index)) equipped.push(index);
  save({ ...p, equipped });
  applyRewards();
}

export function campaignPage(deckName: string) {
  const p = progress();
  const heading =
    p.cleared === stages.length
      ? "Tournament won"
      : p.cleared >= 7
        ? "Final tournament · Win to advance"
        : "Win to advance";
  const route = stages
    .map((stage, i) => {
      const next = i === p.cleared,
        done = i < p.cleared;
      const image = artwork(
        "card-" + (stage.deck?.cover ?? stage.anchor),
        "",
        true,
      );
      return `<button class="key routeFight ${next ? "cta" : ""}" data-ui="campaign:${i}" ${done || next ? "" : "disabled"}>
      <span class="routeArt">${image}</span>
      <span>${i + 1} · ${stage.chapter}<small>${stage.plan}</small></span>
      <span>${done ? "✓" : next ? "Play" : "Locked"}</span>
    </button>`;
    })
    .join("");
  const gear = rewards
    .map((r, i) => {
      const locked = r.unlock > p.cleared,
        active = p.equipped.includes(i);
      return `<button class="key routeReward ${active ? "current" : ""}" data-ui="reward:${i}" aria-pressed="${active}" ${locked ? "disabled" : ""}>
      <span>${r.name}<small>${r.kind}</small></span>
      <span>${locked ? "Win " + r.unlock : active ? "Remove" : "Equip"}</span>
    </button>`;
    })
    .join("");
  return `<section class="campaignPath">
    <h3>${heading} · ${p.cleared}/${stages.length}</h3>
    <small>Equipped deck · ${escapeText(deckName)}</small>
    <div>${route}</div>
  </section>
  <section class="campaignGear">
    <h3>Cosmetics</h3>
    <small>${temporary ? "Temporary play · Save unavailable" : "All cards available from the start"}</small>
    <div>${gear}</div>
  </section>`;
}
