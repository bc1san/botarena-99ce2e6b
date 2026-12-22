// Screenshot scene staging for ?shot=arena|replay|leaderboard|compare
// Each stages the view with real engine data and sets window.__shotReady when done.

import { runDuel, runRoundRobin, computeLeaderboard, compareVersions } from './engine.js';
import { BOT_LIST } from './bots.js';

const SHOT_SEED = 42;
const BOT_IDS = BOT_LIST.map(b => b.id);

export function stageShot(name, ui) {
  switch (name) {
    case 'arena': return stageArena(ui);
    case 'replay': return stageReplay(ui);
    case 'leaderboard': return stageLeaderboard(ui);
    case 'compare': return stageCompare(ui);
    default: return stageArena(ui);
  }
}

function stageArena(ui) {
  const log = runDuel('sprint', 'marge', SHOT_SEED);
  const state = {
    screen: 'arena',
    log,
    step: 12,
    botAId: 'sprint',
    botBId: 'marge',
    botAName: 'Sprint',
    botBName: 'Marge',
    running: false,
    currentOrder: 12,
  };
  ui.drawArena(state);
}

function stageReplay(ui) {
  const log = runDuel('taktik', 'zufall', SHOT_SEED);
  const state = {
    screen: 'replay',
    log,
    step: 15,
    botAId: 'taktik',
    botBId: 'zufall',
    botAName: 'Taktik',
    botBName: 'Zufall-fix',
    running: false,
    currentOrder: 15,
  };
  ui.drawReplay(state);
}

function stageLeaderboard(ui) {
  const matches = runRoundRobin(BOT_IDS, SHOT_SEED);
  const leaderboard = computeLeaderboard(matches);
  ui.drawLeaderboard(leaderboard);
}

function stageCompare(ui) {
  const oppIds = BOT_IDS.filter(id => id !== 'sprint' && id !== 'taktik');
  const data = compareVersions('sprint', 'taktik', oppIds, SHOT_SEED);
  ui.drawCompare(data, 'Sprint', 'Taktik');
}
