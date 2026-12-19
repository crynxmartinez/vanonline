import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

function ids(s) {
  const cards = [];
  for (const p of s.players) {
    cards.push(
      ...p.field,
      ...p.field.flatMap((u) => u?.under ?? []),
      ...p.hand,
      ...p.deck,
      ...p.ride,
      ...p.drop,
      ...p.damage,
      ...p.bound,
      ...(p.hiddenBind ?? []),
      ...p.g,
      ...p.orders,
      ...p.soul,
      p.heart,
      p.mate,
    );
  }
  cards.push(...(s.attack?.guards ?? []), s.check);
  return cards.filter(Boolean).map((c) => c.id);
}

try {
  const { builtins, checkDeck } =
    await server.ssrLoadModule("/src/workshop.ts");
  const { roster } = await server.ssrLoadModule("/src/roster.ts");
  const { apply, start, actor, legal } =
    await server.ssrLoadModule("/src/game.ts");
  const { policy } = await server.ssrLoadModule("/src/ai.ts");
  const { cards, rules, info } = await server.ssrLoadModule("/src/cards.ts");
  const equalRedraw = process.argv.includes("--equal-redraw");
  const smoke = process.argv.includes("--smoke");
  const starters = builtins
    .slice(0, 2)
    .map((deck) => ({ deck, difficulty: 1 }));
  const data = {
    decks: [...starters, ...roster].map(({ deck }) => {
      checkDeck(deck);
      return [
        deck.name,
        new Set([...deck.ride, ...deck.units.map((u) => u[0])]).size,
      ];
    }),
    format: rules.version,
    equalRedraw,
    smoke,
    stalls: 0,
    illegal: 0,
    errors: 0,
    lost: 0,
    duplicates: 0,
    failures: [],
    firstStride: [],
    firstGB8: [],
    turnRange: [Infinity, 0],
    practice: Object.values(cards).filter((c) => c.practice).length,
    games: 0,
    opener: 0,
    deckWins: {},
    seatWins: [0, 0],
    endings: {},
    turns: 0,
    teamFirst: {},
    actions: {},
    matchups: [],
    rosterByStart: Object.fromEntries(
      roster.map(({ deck }) => [
        deck.id,
        { first: 0, firstWins: 0, second: 0, secondWins: 0 },
      ]),
    ),
  };

  function simulate(players, seed, first) {
    const lists = players.map((p) => p.deck);
    const context = { decks: lists.map((d) => d.id), seed, first };
    let s = start(lists[0].team, seed, first, lists);
    s.redrawSeat = 0;
    const original = ids(s);
    let stride = false,
      gb = false;
    for (let n = 0; n < 1500 && s.phase !== "over"; n++) {
      const side = actor(s),
        me = players[side];
      let move;
      try {
        if (
          !stride &&
          s.phase === "stride" &&
          legal(s).some((m) => m.kind === "stride")
        ) {
          data.firstStride.push(s.turn);
          stride = true;
        }
        move = policy(s, me.difficulty, me.anchor);
        if (equalRedraw && move.kind === "redraw")
          move.ids = s.players[side].hand
            .filter((c) => info(c).grade === 3)
            .map((c) => c.id);
        if (!gb && move.kind === "generation") {
          data.firstGB8.push(s.turn);
          gb = true;
        }
        data.actions[move.kind] = (data.actions[move.kind] ?? 0) + 1;
        // apply validates every choice including multi-card redraws.
        s = apply(s, move);
      } catch (error) {
        const kind = /Illegal move|Invalid redraw/.test(error.message)
          ? "illegal"
          : legal(s).length
            ? "errors"
            : "stalls";
        data[kind]++;
        data.failures.push({
          ...context,
          kind,
          n,
          move,
          phase: s.phase,
          error: String(error),
        });
        return;
      }
      const physical = ids(s),
        unique = new Set(physical);
      if (
        physical.length !== unique.size ||
        original.length !== unique.size ||
        original.some((id) => !unique.has(id))
      ) {
        data.duplicates += physical.length - unique.size;
        data.lost += original.filter((id) => !unique.has(id)).length;
        data.failures.push({ ...context, kind: "card conservation", n, move });
        return;
      }
    }
    if (s.phase !== "over") {
      data.stalls++;
      data.failures.push({
        ...context,
        kind: "stalls",
        phase: s.phase,
        turn: s.turn,
      });
      return;
    }
    data.turnRange = [
      Math.min(data.turnRange[0], s.turn),
      Math.max(data.turnRange[1], s.turn),
    ];
    const winner = lists[s.winner];
    data.deckWins[winner.name] = (data.deckWins[winner.name] ?? 0) + 1;
    data.seatWins[s.winner]++;
    data.turns += s.turn;
    data.games++;
    data.opener += s.winner === first;
    data.endings[s.reason] = (data.endings[s.reason] ?? 0) + 1;
    const f = lists[first].name;
    data.teamFirst[f] = (data.teamFirst[f] ?? 0) + (s.winner === first);
    lists.forEach(({ id }, seat) => {
      const stats = data.rosterByStart[id];
      if (!stats) return;
      const position = seat === first ? "first" : "second";
      stats[position]++;
      if (s.winner === seat) stats[position + "Wins"]++;
    });
    return winner.id;
  }

  function series(a, b, startSeed, count) {
    const row = {
      decks: [a.deck.id, b.deck.id],
      startSeed,
      count,
      wins: [0, 0],
    };
    for (let seed = startSeed; seed < startSeed + count; seed++)
      for (const seats of [
        [a, b],
        [b, a],
      ])
        for (const first of [0, 1]) {
          const winner = simulate(seats, seed, first);
          if (winner) row.wins[row.decks.indexOf(winner)]++;
        }
    data.matchups.push(row);
  }
  series(...starters, 0, smoke ? 1 : 25);
  for (let i = 0; i < roster.length; i++)
    for (let j = i + 1; j < roster.length; j++) {
      if (smoke && (i % 2 || j !== i + 1)) continue;
      series(roster[i], roster[j], 10000 + 100 * i + 2 * j, smoke ? 1 : 2);
    }
  const lopsided = data.matchups.filter(({ wins }) => {
    const games = wins[0] + wins[1];
    return games >= 8 && Math.max(...wins) / games >= 0.875;
  });
  console.log(
    JSON.stringify({
      ...data,
      averageTurns: data.turns / data.games,
      lopsidedRule:
        "At least 7 in 8 wins, minimum 8 finished games. Small samples only.",
      lopsided,
    }),
  );
  if (data.failures.length) process.exitCode = 1;
} finally {
  await server.close();
}
