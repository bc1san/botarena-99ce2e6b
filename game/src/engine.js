// BotArena duel engine: sealed-bid delivery order duels, fully deterministic.
// The same seed + same bot IDs → always the same duel log.

import { createRandom } from './random.js';
import { createBot } from './bots.js';

const COST_PER_UNIT = 3;
const STARTING_CAPACITY = 24;
const NUM_ORDERS = 30;

// Generate delivery orders deterministically from seed.
function generateOrders(random) {
  const orders = [];
  for (let i = 0; i < NUM_ORDERS; i++) {
    const size = 1 + Math.floor(random() * 5);      // 1–5
    const ceiling = 8 + Math.floor(random() * 21);   // 8–28
    orders.push({ size, ceiling });
  }
  return orders;
}

// Hash a duel log to a short hex string (deterministic).
function hashLog(log) {
  const str = JSON.stringify(log);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  // Convert to unsigned 32-bit hex
  return (hash >>> 0).toString(16).padStart(8, '0');
}

// Run one half of a duel (one seat assignment).
// Returns array of order results.
function runHalf(orders, botA, botB, seatA, random, seed) {
  const results = [];
  let capA = STARTING_CAPACITY;
  let capB = STARTING_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;

  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const ordersLeft = orders.length - i;

    const stateA = {
      orderSize: order.size,
      ceiling: order.ceiling,
      capacityLeft: capA,
      ordersLeft,
      round: seatA === 0 ? 1 : 2,
      seat: seatA,
    };
    const stateB = {
      orderSize: order.size,
      ceiling: order.ceiling,
      capacityLeft: capB,
      ordersLeft,
      round: seatA === 0 ? 1 : 2,
      seat: seatB,
    };

    const bidA = botA(stateA);
    const bidB = botB(stateB);

    // Validate bids
    const costA = order.size * COST_PER_UNIT;
    const costB = order.size * COST_PER_UNIT;
    const validA = bidA.bid !== null && bidA.bid > costA && bidA.bid <= order.ceiling && capA >= order.size;
    const validB = bidB.bid !== null && bidB.bid > costB && bidB.bid <= order.ceiling && capB >= order.size;

    let winner = null; // null = nobody
    let winningBid = null;
    let aDelta = 0;
    let bDelta = 0;

    if (validA && validB) {
      if (bidA.bid < bidB.bid) {
        winner = seatA;
        winningBid = bidA.bid;
        aDelta = bidA.bid - costA;
        capA -= order.size;
      } else if (bidB.bid < bidA.bid) {
        winner = seatB;
        winningBid = bidB.bid;
        bDelta = bidB.bid - costB;
        capB -= order.size;
      } else {
        // Equal bids: seat priority (seat 0 wins ties)
        if (seatA === 0) {
          winner = seatA;
          winningBid = bidA.bid;
          aDelta = bidA.bid - costA;
          capA -= order.size;
        } else {
          winner = seatB;
          winningBid = bidB.bid;
          bDelta = bidB.bid - costB;
          capB -= order.size;
        }
      }
    } else if (validA) {
      winner = seatA;
      winningBid = bidA.bid;
      aDelta = bidA.bid - costA;
      capA -= order.size;
    } else if (validB) {
      winner = seatB;
      winningBid = bidB.bid;
      bDelta = bidB.bid - costB;
      capB -= order.size;
    }

    scoreA += aDelta;
    scoreB += bDelta;

    results.push({
      orderIndex: i,
      orderSize: order.size,
      ceiling: order.ceiling,
      bidA: validA ? bidA.bid : null,
      bidB: validB ? bidB.bid : null,
      validA,
      validB,
      winner,
      winningBid,
      capA,
      capB,
      scoreA,
      scoreB,
    });
  }

  return { results, scoreA, scoreB };
}

// Run a full duel: two halves with swapped seats.
// Returns the full duel log.
export function runDuel(botAId, botBId, seed) {
  const random = createRandom(seed);
  const orders = generateOrders(random);

  // Create bots with fresh PRNG streams
  const rA = createRandom(seed + 1000);
  const rB = createRandom(seed + 2000);
  const botA = createBot(botAId, rA);
  const botB = createBot(botBId, rB);

  // Half 1: A is seat 0, B is seat 1
  const half1 = runHalf(orders, botA, botB, 0, 1, seed);

  // Half 2: B is seat 0, A is seat 1
  const half2 = runHalf(orders, botB, botA, 0, 1, seed);

  // For half2, scores are from B's perspective (seat 0), A's from seat 1
  const totalA = half1.scoreA + half2.scoreB;
  const totalB = half1.scoreB + half2.scoreA;

  const log = {
    seed,
    botA: botAId,
    botB: botBId,
    orders,
    half1,
    half2,
    totalA,
    totalB,
  };
  log.hash = hashLog(log);
  return log;
}

// Run a round-robin tournament among bot IDs.
// Returns array of { botA, botB, seed, log } for each pairing (both seat orders).
export function runRoundRobin(botIds, baseSeed) {
  const matches = [];
  for (let i = 0; i < botIds.length; i++) {
    for (let j = i + 1; j < botIds.length; j++) {
      const seed = baseSeed + i * botIds.length + j;
      const log = runDuel(botIds[i], botIds[j], seed);
      matches.push({ botA: botIds[i], botB: botIds[j], seed, log });
    }
  }
  return matches;
}

// Compute leaderboard from round-robin results.
// Returns array of { botId, wins, draws, losses, score, avgScore, points }
export function computeLeaderboard(matches) {
  const stats = {};
  for (const m of matches) {
    const a = m.log.botA;
    const b = m.log.botB;
    if (!stats[a]) stats[a] = { botId: a, wins: 0, draws: 0, losses: 0, score: 0, games: 0 };
    if (!stats[b]) stats[b] = { botId: b, wins: 0, draws: 0, losses: 0, score: 0, games: 0 };

    if (m.log.totalA > m.log.totalB) {
      stats[a].wins++;
      stats[b].losses++;
    } else if (m.log.totalB > m.log.totalA) {
      stats[b].wins++;
      stats[a].losses++;
    } else {
      stats[a].draws++;
      stats[b].draws++;
    }
    stats[a].score += m.log.totalA;
    stats[b].score += m.log.totalB;
    stats[a].games++;
    stats[b].games++;
  }

  const result = Object.values(stats);
  for (const s of result) {
    s.points = s.wins * 3 + s.draws * 1;
    s.avgScore = s.games > 0 ? Math.round(s.score / s.games) : 0;
  }
  result.sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return result;
}

// Version comparison: run bot X vs bot Y against same opponents with same seeds.
// Returns difference data.
export function compareVersions(botXId, botYId, opponentIds, baseSeed) {
  const diffs = [];
  let xWins = 0, yWins = 0, draws = 0;

  for (const oppId of opponentIds) {
    const seed = baseSeed;
    const logX = runDuel(botXId, oppId, seed);
    const logY = runDuel(botYId, oppId, seed);

    // Compare each order
    for (let i = 0; i < NUM_ORDERS; i++) {
      const ox = logX.half1.results[i];
      const oy = logY.half1.results[i];
      if (ox.winner !== oy.winner || ox.winningBid !== oy.winningBid) {
        diffs.push({
          orderIndex: i,
          orderSize: ox.orderSize,
          ceiling: ox.ceiling,
          x: { winner: ox.winner, bid: ox.winningBid },
          y: { winner: oy.winner, bid: oy.winningBid },
        });
      }
    }

    if (logX.totalA > logY.totalA) xWins++;
    else if (logY.totalA > logX.totalA) yWins++;
    else draws++;
  }

  return { botX: botXId, botY: botYId, xWins, yWins, draws, diffs };
}
