// BotArena UI — canvas-based rendering for all screens.
// Logical area: 1280x720, scaled to fit window.

import { BOT_LIST } from './bots.js';

const FIELD_W = 1280;
const FIELD_H = 720;

const PALETTE = {
  bg: '#0d1117',
  panel: '#161b22',
  border: '#30363d',
  text: '#e6edf3',
  muted: '#8b949e',
  accent: '#58a6ff',
  green: '#3fb950',
  red: '#f85149',
  yellow: '#d29922',
  orange: '#d87607',
  botA: '#58a6ff',
  botB: '#f85149',
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createUI(canvas) {
  const ctx = canvas.getContext('2d');
  const scale = { s: 1, ox: 0, oy: 0 };
  const fonts = new Map();

  function font(size) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    return fonts.get(size);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    canvas.width = w;
    canvas.height = h;
    scale.s = Math.min(w / FIELD_W, h / FIELD_H);
    scale.ox = (w - FIELD_W * scale.s) / 2;
    scale.oy = (h - FIELD_H * scale.s) / 2;
  }

  function begin() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale.s, 0, 0, scale.s, scale.ox, scale.oy);
  }

  function text(str, x, y, size, color = PALETTE.text, align = 'left', baseline = 'alphabetic') {
    ctx.font = font(size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(str, x, y);
  }

  function drawPanel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ---- Screens ----

  // Arena screen: live duel view
  function drawArena(duelState) {
    begin();
    const { log, step, botAId, botBId, botAName, botBName, running, currentOrder } = duelState;

    // Title
    text('BotArena — Live Duel', FIELD_W / 2, 36, 28, PALETTE.accent, 'center');

    // Bot labels
    text(botAName, 40, 70, 18, PALETTE.botA);
    text('vs', FIELD_W / 2, 70, 18, PALETTE.muted, 'center');
    text(botBName, FIELD_W - 40, 70, 18, PALETTE.botB, 'right');

    // Seed info
    text(`Seed: ${log.seed}`, 40, 95, 14, PALETTE.muted);
    text(`Hash: ${log.hash}`, 40, 112, 14, PALETTE.muted);

    if (!log) return;

    const half = currentOrder < 30 ? log.half1 : null;
    const results = half ? half.results : [];
    const showIndex = Math.min(step, results.length - 1);

    // Status bar
    const barY = 130;
    text(`Order ${showIndex + 1} / 30`, FIELD_W / 2, barY, 16, PALETTE.text, 'center');

    // Capacity bars
    if (results[showIndex]) {
      const r = results[showIndex];
      const barW = 500;
      const barH = 22;
      const capBarY = 150;

      // Bot A capacity
      text(`${botAName} cap: ${r.capA}/${24}`, 40, capBarY + 16, 14, PALETTE.botA);
      drawPanel(200, capBarY - 6, barW, barH + 4);
      ctx.fillStyle = PALETTE.botA;
      ctx.fillRect(202, capBarY - 4, (r.capA / 24) * (barW - 4), barH);

      // Bot B capacity
      text(`${botBName} cap: ${r.capB}/${24}`, 40, capBarY + 46, 14, PALETTE.botB);
      drawPanel(200, capBarY + 24, barW, barH + 4);
      ctx.fillStyle = PALETTE.botB;
      ctx.fillRect(202, capBarY + 26, (r.capB / 24) * (barW - 4), barH);

      // Order details
      const orderY = capBarY + 70;
      drawPanel(40, orderY, FIELD_W - 80, 200);

      text(`Order ${showIndex + 1}`, 60, orderY + 30, 18, PALETTE.accent);
      text(`Size: ${r.orderSize} units  |  Ceiling: ${r.ceiling} pts`, 60, orderY + 56, 15, PALETTE.text);

      text(`${botAName} bid:`, 60, orderY + 86, 15, PALETTE.botA);
      text(r.bidA !== null ? `${r.bidA} pts` : 'Pass', 200, orderY + 86, 15, r.validA ? PALETTE.text : PALETTE.red);

      text(`${botBName} bid:`, 60, orderY + 110, 15, PALETTE.botB);
      text(r.bidB !== null ? `${r.bidB} pts` : 'Pass', 200, orderY + 110, 15, r.validB ? PALETTE.text : PALETTE.red);

      // Winner
      const winnerY = orderY + 145;
      if (r.winner !== null) {
        const winnerName = r.winner === 0 ? botAName : botBName;
        text(`Winner: ${winnerName}`, 60, winnerY, 18, PALETTE.green);
        text(`Earned: ${r.winner === 0 ? r.scoreA - (results[showIndex - 1] ? results[showIndex - 1].scoreA : 0) : r.scoreB - (results[showIndex - 1] ? results[showIndex - 1].scoreB : 0)} pts`, 260, winnerY, 18, PALETTE.green);
      } else {
        text('No valid bid — order goes to nobody', 60, winnerY, 18, PALETTE.muted);
      }

      // Score display
      const scoreY = orderY + 180;
      text(`Score — ${botAName}: ${r.scoreA}  |  ${botBName}: ${r.scoreB}`, 60, scoreY, 16, PALETTE.text);
    }

    // Controls hint
    text('← → step  |  Space play/pause  |  R reset  |  N leaderboard  |  C compare  |  D dev', FIELD_W / 2, FIELD_H - 30, 13, PALETTE.muted, 'center');
  }

  // Replay screen
  function drawReplay(duelState) {
    begin();
    const { log, step, botAId, botBId, botAName, botBName } = duelState;

    text('BotArena — Replay', FIELD_W / 2, 36, 28, PALETTE.accent, 'center');
    text(`${botAName} vs ${botBName}`, FIELD_W / 2, 62, 18, PALETTE.text, 'center');
    text(`Seed: ${log.seed}  |  Hash: ${log.hash}`, FIELD_W / 2, 84, 14, PALETTE.muted, 'center');

    const results = log.half1.results;
    const showIndex = Math.min(step, results.length - 1);
    const r = results[showIndex];

    // Order table header
    const tableY = 110;
    const colW = [40, 60, 80, 100, 100, 80, 80, 80, 80];
    const colX = [40, 80, 140, 240, 340, 420, 500, 580, 660];
    const headers = ['#', 'Size', 'Ceiling', `${botAName} bid`, `${botBName} bid`, 'Winner', 'Score A', 'Score B', 'Bid'];

    text('All Orders', 40, tableY, 16, PALETTE.accent);

    // Draw a compact table
    const rowH = 22;
    const visibleRows = Math.min(results.length, 24);
    const startRow = Math.max(0, showIndex - 10);

    for (let i = startRow; i < startRow + visibleRows && i < results.length; i++) {
      const o = results[i];
      const y = tableY + 20 + (i - startRow) * rowH;
      const isCurrent = i === showIndex;

      if (isCurrent) {
        ctx.fillStyle = 'rgba(88,166,255,0.15)';
        ctx.fillRect(38, y - 2, FIELD_W - 76, rowH);
      }

      const c = isCurrent ? PALETTE.accent : PALETTE.muted;
      text(String(i + 1), colX[0], y + 14, 12, c);
      text(String(o.orderSize), colX[1], y + 14, 12, c);
      text(String(o.ceiling), colX[2], y + 14, 12, c);
      text(o.bidA !== null ? String(o.bidA) : '-', colX[3], y + 14, 12, o.validA ? PALETTE.botA : PALETTE.red);
      text(o.bidB !== null ? String(o.bidB) : '-', colX[4], y + 14, 12, o.validB ? PALETTE.botB : PALETTE.red);
      text(o.winner === 0 ? botAName : o.winner === 1 ? botBName : '-', colX[5], y + 14, 12, o.winner === 0 ? PALETTE.botA : o.winner === 1 ? PALETTE.botB : PALETTE.muted);
      text(String(o.scoreA), colX[6], y + 14, 12, PALETTE.botA);
      text(String(o.scoreB), colX[7], y + 14, 12, PALETTE.botB);
      text(o.winningBid !== null ? String(o.winningBid) : '-', colX[8], y + 14, 12, c);
    }

    // Totals
    const totalY = tableY + 20 + visibleRows * rowH + 8;
    text(`Total — ${botAName}: ${log.totalA}  |  ${botBName}: ${log.totalB}`, 40, totalY, 18, PALETTE.text);
    const winner = log.totalA > log.totalB ? botAName : log.totalB > log.totalA ? botBName : 'Draw';
    const winnerColor = log.totalA > log.totalB ? PALETTE.botA : log.totalB > log.totalA ? PALETTE.botB : PALETTE.yellow;
    text(`Result: ${winner}`, 40, totalY + 26, 18, winnerColor);

    text('← → step  |  Space play/pause  |  A arena  |  N leaderboard  |  C compare', FIELD_W / 2, FIELD_H - 30, 13, PALETTE.muted, 'center');
  }

  // Leaderboard screen
  function drawLeaderboard(leaderboard) {
    begin();
    text('BotArena — Leaderboard', FIELD_W / 2, 36, 28, PALETTE.accent, 'center');
    text('Round-robin: every bot vs every bot, both seat orders', FIELD_W / 2, 62, 14, PALETTE.muted, 'center');

    const tableY = 90;
    const cols = [
      { x: 60, w: 30, label: '#' },
      { x: 100, w: 120, label: 'Bot' },
      { x: 230, w: 60, label: 'W' },
      { x: 295, w: 60, label: 'D' },
      { x: 360, w: 60, label: 'L' },
      { x: 425, w: 70, label: 'Points' },
      { x: 505, w: 70, label: 'Score' },
      { x: 585, w: 80, label: 'Avg Score' },
    ];

    // Header
    let xPos = 60;
    for (const c of cols) {
      text(c.label, c.x, tableY, 14, PALETTE.muted);
    }

    // Rows
    const rowH = 32;
    for (let i = 0; i < leaderboard.length; i++) {
      const b = leaderboard[i];
      const y = tableY + 20 + i * rowH;
      const isTop = i < 3;

      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fillRect(40, y - 2, FIELD_W - 80, rowH);
      }

      const rankColor = isTop ? PALETTE.yellow : PALETTE.text;
      text(String(i + 1), 60, y + 16, 16, rankColor, 'center');
      text(b.botId.charAt(0).toUpperCase() + b.botId.slice(1), 100, y + 16, 15, PALETTE.text);
      text(String(b.wins), 260, y + 16, 15, PALETTE.green, 'center');
      text(String(b.draws), 325, y + 16, 15, PALETTE.yellow, 'center');
      text(String(b.losses), 390, y + 16, 15, PALETTE.red, 'center');
      text(String(b.points), 460, y + 16, 16, PALETTE.accent, 'center');
      text(String(b.score), 540, y + 16, 15, PALETTE.text, 'center');
      text(String(b.avgScore), 625, y + 16, 15, PALETTE.text, 'center');
    }

    text('A arena  |  R replay  |  C compare  |  D dev', FIELD_W / 2, FIELD_H - 30, 13, PALETTE.muted, 'center');
  }

  // Version comparison screen
  function drawCompare(compareData, botXName, botYName) {
    begin();
    text('BotArena — Version Comparison', FIELD_W / 2, 36, 28, PALETTE.accent, 'center');
    text(`${botXName} vs ${botYName} — same opponents, same seeds`, FIELD_W / 2, 62, 14, PALETTE.muted, 'center');

    const infoY = 85;
    text(`Overall: ${botXName} ${compareData.xWins} - ${compareData.yWins} - ${compareData.draws} ${botYName}`, 40, infoY, 16, PALETTE.text);

    if (compareData.diffs.length === 0) {
      text('No differences found — identical results on all orders.', 40, infoY + 30, 15, PALETTE.muted);
    } else {
      text(`Orders with different outcomes: ${compareData.diffs.length}`, 40, infoY + 26, 15, PALETTE.yellow);

      const tableY = infoY + 45;
      const colDefs = [
        { x: 40, w: 50, label: 'Order' },
        { x: 95, w: 60, label: 'Size' },
        { x: 160, w: 60, label: 'Ceiling' },
        { x: 230, w: 160, label: `${botXName} winner` },
        { x: 400, w: 160, label: `${botYName} winner` },
      ];

      for (const c of colDefs) {
        text(c.label, c.x, tableY, 14, PALETTE.muted);
      }

      const rowH = 24;
      const showDiffs = compareData.diffs.slice(0, 20);
      for (let i = 0; i < showDiffs.length; i++) {
        const d = showDiffs[i];
        const y = tableY + 20 + i * rowH;
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.03)';
          ctx.fillRect(38, y - 2, FIELD_W - 76, rowH);
        }
        text(`#${d.orderIndex + 1}`, 40, y + 14, 13, PALETTE.text);
        text(String(d.orderSize), 95, y + 14, 13, PALETTE.text);
        text(String(d.ceiling), 160, y + 14, 13, PALETTE.text);
        const xWin = d.x.winner === 0 ? botXName : d.x.winner === 1 ? botYName : 'nobody';
        const yWin = d.y.winner === 0 ? botXName : d.y.winner === 1 ? botYName : 'nobody';
        text(`${xWin} (bid ${d.x.bid})`, 230, y + 14, 13, PALETTE.botA);
        text(`${yWin} (bid ${d.y.bid})`, 400, y + 14, 13, PALETTE.botB);
      }

      if (compareData.diffs.length > 20) {
        text(`... and ${compareData.diffs.length - 20} more`, 40, tableY + 20 + 20 * rowH + 4, 13, PALETTE.muted);
      }
    }

    text('A arena  |  R replay  |  N leaderboard  |  D dev', FIELD_W / 2, FIELD_H - 30, 13, PALETTE.muted, 'center');
  }

  // Developer screen
  function drawDev(duelLog, botList) {
    begin();
    text('BotArena — Developer', FIELD_W / 2, 36, 28, PALETTE.accent, 'center');

    // Bot interface
    text('Bot Interface', 40, 70, 18, PALETTE.text);
    const ifaceY = 95;
    text('A bot is a function: (state) => { bid: number | null }', 40, ifaceY, 14, PALETTE.muted);
    text('state: { orderSize, ceiling, capacityLeft, ordersLeft, round, seat }', 40, ifaceY + 20, 14, PALETTE.muted);
    text('bid: integer above cost (3×size), at most ceiling, null = pass', 40, ifaceY + 40, 14, PALETTE.muted);

    // Built-in bots
    text('Built-in Bots', 40, ifaceY + 75, 18, PALETTE.text);
    for (let i = 0; i < botList.length; i++) {
      const b = botList[i];
      const y = ifaceY + 100 + i * 22;
      text(`${b.name}: ${b.desc}`, 40, y, 14, PALETTE.text);
    }

    // Export/Import
    text('Duel Log Export / Import', 40, ifaceY + 190, 18, PALETTE.text);
    text('Export: JSON.stringify(duelLog) — full log with bids, winners, scores', 40, ifaceY + 215, 14, PALETTE.muted);
    text('Import: pass parsed JSON to replayEngine(parsedLog)', 40, ifaceY + 235, 14, PALETTE.muted);

    // Export button hint
    drawPanel(40, ifaceY + 260, 300, 40);
    text('Press E to export duel log as JSON', 190, ifaceY + 285, 14, PALETTE.accent, 'center');

    // Add bot hint
    drawPanel(40, ifaceY + 310, 300, 40);
    text('Add bot: add entry to game/src/bots.js', 190, ifaceY + 335, 14, PALETTE.accent, 'center');

    text('A arena  |  R replay  |  N leaderboard  |  C compare', FIELD_W / 2, FIELD_H - 30, 13, PALETTE.muted, 'center');
  }

  resize();
  window.addEventListener('resize', resize);

  return { drawArena, drawReplay, drawLeaderboard, drawCompare, drawDev, resize };
}
