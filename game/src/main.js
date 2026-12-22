// BotArena — main entry point. Routes between screens, handles keyboard input and URL params.

import { runDuel, runRoundRobin, computeLeaderboard, compareVersions } from './engine.js';
import { BOT_LIST, createBot } from './bots.js';
import { createUI } from './ui.js';
import { stageShot } from './shots.js';

const BOT_IDS = BOT_LIST.map(b => b.id);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ui = createUI(canvas);

// Application state
const app = {
  screen: 'arena', // arena | replay | leaderboard | compare | dev
  duelLog: null,
  step: 0,
  botAIndex: 0,
  botBIndex: 1,
  running: false,
  leaderboard: null,
  compareData: null,
};

// Bot name lookup
function botName(id) {
  const b = BOT_LIST.find(x => x.id === id);
  return b ? b.name : id;
}

// Start a new duel
function startDuel() {
  const botAId = BOT_IDS[app.botAIndex];
  const botBId = BOT_IDS[app.botBIndex];
  const seed = Math.floor(Math.random() * 2147483647);
  app.duelLog = runDuel(botAId, botBId, seed);
  app.step = 0;
  app.running = false;
}

// Export duel log as JSON download
function exportLog() {
  if (!app.duelLog) return;
  const json = JSON.stringify(app.duelLog, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-${app.duelLog.seed}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// Import duel log from JSON file
function importLog(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const log = JSON.parse(e.target.result);
      if (log && log.seed && log.half1 && log.half2) {
        app.duelLog = log;
        app.step = 0;
        app.running = false;
        app.screen = 'replay';
      }
    } catch (err) {
      alert('Invalid duel log file.');
    }
  };
  reader.readAsText(file);
}

// Compute leaderboard
function computeLB() {
  const matches = runRoundRobin(BOT_IDS, 42);
  app.leaderboard = computeLeaderboard(matches);
}

// Compute version comparison
function computeCmp() {
  const botX = BOT_IDS[app.botAIndex];
  const botY = BOT_IDS[app.botBIndex];
  const oppIds = BOT_IDS.filter(id => id !== botX && id !== botY);
  app.compareData = compareVersions(botX, botY, oppIds, 42);
}

// Keyboard input
const keyState = {};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  switch (e.code) {
    case 'ArrowRight':
    case 'KeyD':
      if (app.duelLog && app.screen === 'arena' || app.screen === 'replay') {
        const total = 30;
        app.step = Math.min(total - 1, app.step + 1);
        if (app.screen === 'arena') app.currentOrder = app.step;
      }
      break;
    case 'ArrowLeft':
    case 'KeyA':
      if (app.duelLog && app.screen === 'arena' || app.screen === 'replay') {
        app.step = Math.max(0, app.step - 1);
        if (app.screen === 'arena') app.currentOrder = app.step;
      }
      break;
    case 'Space':
      app.running = !app.running;
      break;
    case 'KeyR':
      startDuel();
      break;
    case 'KeyN':
      app.screen = 'leaderboard';
      computeLB();
      break;
    case 'KeyC':
      app.screen = 'compare';
      computeCmp();
      break;
    case 'KeyD':
      app.screen = 'dev';
      break;
    case 'KeyE':
      exportLog();
      break;
    case 'KeyI':
      // Trigger file input for import
      const input = document.getElementById('importInput') || document.createElement('input');
      input.id = 'importInput';
      input.type = 'file';
      input.accept = '.json';
      input.style.display = 'none';
      document.body.appendChild(input);
      input.onchange = () => { if (input.files[0]) importLog(input.files[0]); };
      input.click();
      break;
    case 'Digit1':
    case 'Digit2':
    case 'Digit3':
    case 'Digit4':
      const idx = parseInt(e.code.slice(-1)) - 1;
      if (idx < BOT_IDS.length) {
        if (e.shiftKey) {
          app.botBIndex = idx;
        } else {
          app.botAIndex = idx;
        }
        startDuel();
        app.screen = 'arena';
      }
      break;
    case 'Escape':
      // Back to arena from any screen
      app.screen = 'arena';
      break;
  }
  e.preventDefault();
});

// Add a hidden file input for import
const importInput = document.createElement('input');
importInput.type = 'file';
importInput.accept = '.json';
importInput.style.display = 'none';
importInput.onchange = () => { if (importInput.files[0]) importLog(importInput.files[0]); };
document.body.appendChild(importInput);

// Handle click on canvas for import/export from dev page
canvas.addEventListener('click', () => {
  // Only on dev screen
});

// Auto-advance when running
let lastFrame = 0;
function advance(now) {
  requestAnimationFrame(advance);
  if (!app.running || !app.duelLog) return;
  const dt = now - lastFrame;
  lastFrame = now;
  if (dt > 100) { lastFrame = now; return; }
  app.stepTimer = (app.stepTimer || 0) + dt;
  if (app.stepTimer > 800) {
    app.stepTimer = 0;
    const total = 30;
    if (app.step < total - 1) {
      app.step++;
      if (app.screen === 'arena') app.currentOrder = app.step;
    } else {
      app.running = false;
    }
  }
}

// Render loop
function render() {
  requestAnimationFrame(render);

  // Ensure we have a duel for arena/replay
  if (!app.duelLog && (app.screen === 'arena' || app.screen === 'replay')) {
    startDuel();
  }

  const botAId = BOT_IDS[app.botAIndex];
  const botBId = BOT_IDS[app.botBIndex];

  switch (app.screen) {
    case 'arena':
      ui.drawArena({
        log: app.duelLog || runDuel(botAId, botBId, 42),
        step: app.step,
        botAId,
        botBId,
        botAName: botName(botAId),
        botBName: botName(botBId),
        running: app.running,
        currentOrder: app.step,
      });
      break;
    case 'replay':
      if (app.duelLog) {
        ui.drawReplay({
          log: app.duelLog,
          step: app.step,
          botAId: app.duelLog.botA,
          botBId: app.duelLog.botB,
          botAName: botName(app.duelLog.botA),
          botBName: botName(app.duelLog.botB),
          running: app.running,
        });
      }
      break;
    case 'leaderboard':
      if (!app.leaderboard) computeLB();
      ui.drawLeaderboard(app.leaderboard || []);
      break;
    case 'compare':
      if (!app.compareData) computeCmp();
      if (app.compareData) {
        ui.drawCompare(app.compareData, botName(botAId), botName(botBId));
      }
      break;
    case 'dev':
      ui.drawDev(app.duelLog, BOT_LIST);
      break;
  }
}

// Screenshot mode
if (shot) {
  // Stage the scene on first paint
  const doShot = () => {
    stageShot(shot, ui);
    // Paint twice then signal ready
    let count = 0;
    function paint() {
      count++;
      stageShot(shot, ui);
      if (count < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paint);
  };
  // Wait one frame for canvas setup
  requestAnimationFrame(doShot);
} else {
  // Normal game
  startDuel();
  requestAnimationFrame(render);
  requestAnimationFrame(advance);
}
