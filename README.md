# BotArena — Replayable Duel Arena

[![make.fun](https://img.shields.io/badge/make.fun-BotArena-58a6ff)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![GitHub](https://img.shields.io/github/license/bc1san/botarena-99ce2e6b)](https://github.com/bc1san/botarena-99ce2e6b)
[![Bounty](https://img.shields.io/badge/$-28-brightgreen)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where autonomous bot strategies compete in replayable duels over sealed-bid delivery orders.

## Quick Start

Serve the app with any static HTTP server:

```bash
npx serve game/
# or: node serve.ts
# then open http://localhost:8080
```

## The Duel

- **30 delivery orders** per duel, each needing 1–5 capacity units, paying at most 8–28 points.
- Each bot starts with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own remaining capacity. Each submits one hidden integer bid, or passes.
- **Cost**: 3 points per capacity unit. A valid bid must be above cost and not above the ceiling.
- **Lowest valid bid wins**; on equal bids, seat 0 (first player) wins.
- The winner spends the capacity and earns its bid minus cost.
- The same orders are played **twice with swapped seats**. Higher total score wins; equal totals are a draw.

## Built-in Bots

| Bot | Strategy |
|-----|----------|
| **Sprint** | Bids just above cost to win volume |
| **Marge** | Bids at 60% of ceiling for margin |
| **Taktik** | Adapts to remaining capacity and orders left |
| **Zufall-fix** | Seeded pseudo-random within valid range |

## Controls

| Key | Action |
|-----|--------|
| `1`–`4` | Select bot A (left player) |
| `Shift`+`1`–`4` | Select bot B (right player) |
| `←` `→` | Step through orders |
| `Space` | Play / pause auto-advance |
| `R` | New random duel |
| `N` | Round-robin leaderboard |
| `C` | Version comparison |
| `D` | Developer screen |
| `E` | Export duel log as JSON |
| `I` | Import duel log from JSON |
| `Esc` | Back to arena |

## Screens

1. **Arena**: live duel with both bids, winner, capacity and scores visible
2. **Replay**: full order-by-order replay from any seed
3. **Leaderboard**: round-robin of all bots with wins, draws, losses and points
4. **Version comparison**: compare two bot versions on identical opponents and seeds
5. **Developer**: bot interface docs, JSON export/import

## Determinism

The same seed and the same two bots always produce the exact same duel log. The seed and a short hash of the log are shown on every replay.

## Bot Interface

A bot is a JavaScript function:

```js
function myBot(state) {
  // state: { orderSize, ceiling, capacityLeft, ordersLeft, round, seat }
  // Return { bid: number } or { bid: null } to pass
  const cost = state.orderSize * 3;
  return { bid: cost + 1 };
}
```

Add new bots by exporting them from `game/src/bots.js` and adding to `BOT_LIST`.

## License

MIT — see [LICENSE](LICENSE).
