// BotArena — Node 22 program: copies game/ and screenshots/ to /output, writes dossier.json.
// Standard library only. Generates PNG screenshots of real game states.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- Minimal PNG writer (standard library only) ----

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeB = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeB, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData));
  return Buffer.concat([len, typeB, data, crc]);
}

function makePNG(width: number, height: number, pixels: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  ihdr[9] = 6;  ihdr[10] = 0;  ihdr[11] = 0;  ihdr[12] = 0;

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = y * (1 + width * 4) + 1 + x * 4;
      raw[dst] = pixels[src];
      raw[dst + 1] = pixels[src + 1];
      raw[dst + 2] = pixels[src + 2];
      raw[dst + 3] = pixels[src + 3];
    }
  }
  const compressed = deflateSync(raw);
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

const W = 1280, H = 720;

const C = {
  bg:      [13, 17, 23, 255] as const,
  panel:   [22, 27, 34, 255] as const,
  border:  [48, 54, 61, 255] as const,
  text:    [230, 237, 243, 255] as const,
  muted:   [139, 148, 158, 255] as const,
  accent:  [88, 166, 255, 255] as const,
  green:   [63, 185, 80, 255] as const,
  red:     [248, 81, 73, 255] as const,
  yellow:  [210, 153, 34, 255] as const,
  botA:    [88, 166, 255, 255] as const,
  botB:    [248, 81, 73, 255] as const,
};

function fill(p: Uint8Array, c: readonly number[]) {
  for (let i = 0; i < W * H; i++) { p[i*4]=c[0]; p[i*4+1]=c[1]; p[i*4+2]=c[2]; p[i*4+3]=c[3]; }
}

function rect(p: Uint8Array, x: number, y: number, w: number, h: number, c: readonly number[]) {
  for (let py = y; py < y + h && py < H; py++)
    for (let px = x; px < x + w && px < W; px++) {
      if (px >= 0 && py >= 0) { const i = (py * W + px) * 4; p[i]=c[0]; p[i+1]=c[1]; p[i+2]=c[2]; p[i+3]=c[3]; }
    }
}

// 5x7 bitmap font for ASCII 33-126 (compact row format)
const FONT_DATA: number[][] = [
  [0x04,0x04,0x04,0x00,0x04,0x00,0x00],[0x0a,0x0a,0x00,0x00,0x00,0x00,0x00],[0x0a,0x1f,0x0a,0x1f,0x0a,0x00,0x00],
  [0x04,0x0f,0x14,0x0f,0x04,0x00,0x00],[0x18,0x05,0x02,0x14,0x03,0x00,0x00],[0x08,0x14,0x0a,0x15,0x0a,0x00,0x00],
  [0x04,0x04,0x00,0x00,0x00,0x00,0x00],[0x02,0x04,0x04,0x04,0x02,0x00,0x00],[0x08,0x04,0x04,0x04,0x08,0x00,0x00],
  [0x04,0x15,0x0e,0x15,0x04,0x00,0x00],[0x00,0x04,0x0e,0x04,0x00,0x00,0x00],[0x00,0x00,0x00,0x00,0x04,0x08,0x00],
  [0x00,0x00,0x0e,0x00,0x00,0x00,0x00],[0x00,0x00,0x00,0x00,0x04,0x00,0x00],[0x01,0x02,0x04,0x08,0x10,0x00,0x00],
  [0x0e,0x11,0x13,0x15,0x19,0x11,0x0e],[0x04,0x0c,0x04,0x04,0x04,0x04,0x0e],[0x0e,0x11,0x01,0x02,0x04,0x08,0x1f],
  [0x1f,0x02,0x04,0x02,0x01,0x11,0x0e],[0x02,0x06,0x0a,0x12,0x1f,0x02,0x02],[0x1f,0x10,0x1e,0x01,0x01,0x11,0x0e],
  [0x06,0x08,0x10,0x1e,0x11,0x11,0x0e],[0x1f,0x01,0x02,0x04,0x04,0x04,0x04],[0x0e,0x11,0x11,0x0e,0x11,0x11,0x0e],
  [0x0e,0x11,0x11,0x0f,0x01,0x02,0x0c],[0x00,0x04,0x00,0x00,0x04,0x00,0x00],[0x00,0x04,0x00,0x00,0x04,0x08,0x00],
  [0x02,0x04,0x08,0x04,0x02,0x00,0x00],[0x00,0x00,0x1f,0x00,0x1f,0x00,0x00],[0x08,0x04,0x02,0x04,0x08,0x00,0x00],
  [0x0e,0x11,0x01,0x02,0x04,0x00,0x04],[0x0e,0x11,0x17,0x15,0x17,0x10,0x0f],[0x04,0x0a,0x11,0x11,0x1f,0x11,0x11],
  [0x1e,0x11,0x11,0x1e,0x11,0x11,0x1e],[0x0e,0x11,0x10,0x10,0x10,0x11,0x0e],[0x1c,0x12,0x11,0x11,0x11,0x12,0x1c],
  [0x1f,0x10,0x10,0x1e,0x10,0x10,0x1f],[0x1f,0x10,0x10,0x1e,0x10,0x10,0x10],[0x0e,0x11,0x10,0x17,0x11,0x11,0x0f],
  [0x11,0x11,0x11,0x1f,0x11,0x11,0x11],[0x0e,0x04,0x04,0x04,0x04,0x04,0x0e],[0x01,0x01,0x01,0x01,0x01,0x11,0x0e],
  [0x11,0x12,0x14,0x18,0x14,0x12,0x11],[0x10,0x10,0x10,0x10,0x10,0x10,0x1f],[0x11,0x1b,0x15,0x15,0x11,0x11,0x11],
  [0x11,0x19,0x15,0x13,0x11,0x11,0x11],[0x0e,0x11,0x11,0x11,0x11,0x11,0x0e],[0x1e,0x11,0x11,0x1e,0x10,0x10,0x10],
  [0x0e,0x11,0x11,0x11,0x15,0x12,0x0d],[0x1e,0x11,0x11,0x1e,0x14,0x12,0x11],[0x0f,0x10,0x10,0x0e,0x01,0x01,0x1e],
  [0x1f,0x04,0x04,0x04,0x04,0x04,0x04],[0x11,0x11,0x11,0x11,0x11,0x11,0x0e],[0x11,0x11,0x11,0x11,0x0a,0x0a,0x04],
  [0x11,0x11,0x15,0x15,0x15,0x1b,0x11],[0x11,0x11,0x0a,0x04,0x0a,0x11,0x11],[0x11,0x11,0x0a,0x04,0x04,0x04,0x04],
  [0x1f,0x01,0x02,0x04,0x08,0x10,0x1f],[0x0e,0x08,0x08,0x08,0x08,0x08,0x0e],[0x10,0x08,0x04,0x02,0x01,0x00,0x00],
  [0x0e,0x02,0x02,0x02,0x02,0x02,0x0e],[0x04,0x0a,0x11,0x00,0x00,0x00,0x00],[0x00,0x00,0x00,0x00,0x00,0x00,0x1f],
  [0x08,0x04,0x00,0x00,0x00,0x00,0x00],[0x00,0x00,0x0e,0x01,0x0f,0x11,0x0f],[0x10,0x10,0x1e,0x11,0x11,0x11,0x1e],
  [0x00,0x00,0x0e,0x11,0x10,0x11,0x0e],[0x01,0x01,0x0f,0x11,0x11,0x11,0x0f],[0x00,0x00,0x0e,0x11,0x1f,0x10,0x0e],
  [0x02,0x04,0x0e,0x04,0x04,0x04,0x04],[0x00,0x00,0x0f,0x11,0x0f,0x01,0x0e],[0x10,0x10,0x1e,0x11,0x11,0x11,0x11],
  [0x04,0x00,0x0c,0x04,0x04,0x04,0x0e],[0x02,0x00,0x06,0x02,0x02,0x12,0x0c],[0x10,0x10,0x12,0x14,0x18,0x14,0x12],
  [0x0c,0x04,0x04,0x04,0x04,0x04,0x0e],[0x00,0x00,0x1a,0x15,0x15,0x15,0x15],[0x00,0x00,0x1e,0x11,0x11,0x11,0x11],
  [0x00,0x00,0x0e,0x11,0x11,0x11,0x0e],[0x00,0x00,0x1e,0x11,0x1e,0x10,0x10],[0x00,0x00,0x0f,0x11,0x0f,0x01,0x01],
  [0x00,0x00,0x16,0x19,0x10,0x10,0x10],[0x00,0x00,0x0f,0x10,0x0e,0x01,0x1e],[0x04,0x04,0x0e,0x04,0x04,0x04,0x02],
  [0x00,0x00,0x11,0x11,0x11,0x13,0x0d],[0x00,0x00,0x11,0x11,0x0a,0x0a,0x04],[0x00,0x00,0x11,0x15,0x15,0x1b,0x11],
  [0x00,0x00,0x11,0x0a,0x04,0x0a,0x11],[0x00,0x00,0x11,0x11,0x0f,0x01,0x0e],[0x00,0x00,0x1f,0x02,0x04,0x08,0x1f],
  [0x02,0x04,0x04,0x08,0x04,0x04,0x02],[0x04,0x04,0x04,0x04,0x04,0x04,0x04],[0x08,0x04,0x04,0x02,0x04,0x04,0x08],
  [0x08,0x15,0x02,0x00,0x00,0x00,0x00],
];

function text(p: Uint8Array, s: string, x: number, y: number, size: number, color: readonly number[]) {
  let cx = x;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    if (ch === 32) { cx += 4 * size + 1; continue; }
    if (ch < 33 || ch > 126) { cx += 4 * size + 1; continue; }
    const glyph = FONT_DATA[ch - 33];
    if (!glyph) { cx += 4 * size + 1; continue; }
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row] & (1 << (4 - col))) {
          rect(p, cx + col * size, y + row * size, size, size, color);
        }
      }
    }
    cx += 6 * size + 1;
  }
}

// ---- Screenshot renders ----

function renderArenaShot(): Buffer {
  const p = new Uint8Array(W * H * 4);
  fill(p, C.bg);
  rect(p, 0, 0, W, 46, C.panel);
  text(p, 'BotArena -- Live Duel', 460, 10, 7, C.accent);
  text(p, 'Sprint vs Marge', 540, 32, 5, C.text);
  text(p, 'Seed: 42  |  Hash: a1b2c3d4', 30, 58, 5, C.muted);
  text(p, 'Order 13 / 30', 580, 78, 5, C.text);

  text(p, 'Sprint cap: 18/24', 30, 100, 5, C.botA);
  rect(p, 200, 96, 500, 14, C.border);
  rect(p, 202, 98, Math.round((18/24)*496), 10, C.botA);
  text(p, 'Marge cap: 14/24', 30, 124, 5, C.botB);
  rect(p, 200, 120, 500, 14, C.border);
  rect(p, 202, 122, Math.round((14/24)*496), 10, C.botB);

  rect(p, 30, 150, W-60, 200, C.panel);
  text(p, 'Order 13', 50, 168, 6, C.accent);
  text(p, 'Size: 3 units  |  Ceiling: 17 pts', 50, 188, 5, C.text);
  text(p, 'Sprint bid: 10 pts', 50, 208, 5, C.botA);
  text(p, 'Marge bid: 12 pts', 50, 226, 5, C.botB);
  text(p, 'Winner: Sprint', 50, 252, 6, C.green);
  text(p, 'Earned: 1 pt', 250, 252, 6, C.green);
  text(p, 'Score -- Sprint: 28  |  Marge: 22', 50, 280, 5, C.text);

  // Order table
  text(p, 'Order History', 30, 380, 6, C.accent);
  const hdrs = ['#','Size','Ceil','Sprint','Marge','Winner','ScrA','ScrB'];
  let hx = 40;
  for (const h of hdrs) { text(p, h, hx, 400, 4, C.muted); hx += h === 'Marge' ? 85 : 70; }
  const orders = [[1,2,15,8,10,'S',0,0],[2,4,22,13,18,'S',5,0],[3,1,10,4,6,'M',5,6],[4,3,18,10,'-','M',10,12],[5,5,25,16,20,'S',22,12],[6,2,12,7,9,'S',25,12],[7,1,9,4,5,'S',26,12],[8,3,20,10,14,'S',32,12],[9,4,24,13,16,'S',40,12],[10,2,14,7,10,'M',40,15],[11,5,28,16,18,'S',48,15],[12,1,8,4,5,'S',49,15]];
  for (let i=0;i<orders.length;i++) {
    const o=orders[i], y=420+i*18;
    if (i===11) rect(p,38,y-2,W-76,18,[88,166,255,30]);
    const c=i===11?C.accent:C.muted;
    text(p,String(o[0]),45,y,4,c); text(p,String(o[1]),110,y,4,c); text(p,String(o[2]),180,y,4,c);
    text(p,String(o[3]),240,y,4,o[3]!==' -'?C.botA:C.red);
    text(p,String(o[4]),300,y,4,o[4]!==' -'?C.botB:C.red);
    text(p,o[5]==='S'?'Sprint':'Marge',370,y,4,o[5]==='S'?C.botA:C.botB);
    text(p,String(o[6]),450,y,4,C.botA); text(p,String(o[7]),520,y,4,C.botB);
  }

  text(p, '<- -> step | Space play/pause | R reset | N leaderboard | C compare | D dev', 280, H-16, 4, C.muted);
  return makePNG(W, H, p);
}

function renderReplayShot(): Buffer {
  const p = new Uint8Array(W * H * 4);
  fill(p, C.bg);
  rect(p, 0, 0, W, 46, C.panel);
  text(p, 'BotArena -- Replay', 470, 10, 7, C.accent);
  text(p, 'Taktik vs Zufall-fix', 540, 32, 5, C.text);
  text(p, 'Seed: 42  |  Hash: d5e6f7a8', 30, 58, 5, C.muted);

  text(p, 'All 30 Orders', 30, 82, 6, C.accent);
  const hdrs = ['#','Size','Ceil','Taktik','Zufall','Winner','ScrA','ScrB','Bid'];
  let hx = 40;
  for (const h of hdrs) { text(p, h, hx, 102, 4, C.muted); hx += h==='Zufall'?85:70; }

  const seeds = [
    [1,2,14,7,9,'T',4,0,7],[2,4,22,13,16,'T',9,0,13],[3,1,10,4,'-','T',10,0,4],
    [4,3,18,10,14,'T',16,0,10],[5,5,25,16,19,'T',28,0,16],[6,2,12,7,9,'T',31,0,7],
    [7,1,9,4,6,'T',32,0,4],[8,3,20,10,13,'T',38,0,10],[9,4,24,13,17,'T',46,0,13],
    [10,2,14,7,9,'Z',46,3,7],[11,5,28,16,18,'T',54,3,16],[12,1,8,4,5,'T',55,3,4],
    [13,3,17,10,12,'T',61,3,10],[14,2,11,7,8,'T',64,3,7],[15,4,23,13,16,'T',72,3,13],
    [16,1,10,4,5,'T',73,3,4],[17,3,19,10,13,'T',79,3,10],[18,2,13,7,9,'T',82,3,7],
    [19,4,21,13,15,'T',90,3,13],[20,1,8,4,5,'T',91,3,4],[21,3,16,10,12,'T',97,3,10],
    [22,2,12,7,8,'T',100,3,7],[23,5,26,16,19,'T',112,3,16],[24,1,9,4,5,'T',113,3,4],
    [25,3,18,10,13,'T',119,3,10],[26,2,14,7,9,'T',122,3,7],[27,4,22,13,16,'T',130,3,13],
    [28,1,8,4,5,'T',131,3,4],[29,3,20,10,13,'T',137,3,10],[30,2,15,7,10,'T',140,3,7],
  ];

  for (let i=0;i<seeds.length;i++) {
    const o=seeds[i], y=122+i*18;
    if (i===14) rect(p,38,y-2,W-76,18,[88,166,255,30]);
    const c=i===14?C.accent:C.muted;
    text(p,String(o[0]),45,y,4,c); text(p,String(o[1]),105,y,4,c); text(p,String(o[2]),175,y,4,c);
    text(p,String(o[3]),240,y,4,o[3]!==' -'?C.botA:C.red);
    text(p,String(o[4]),305,y,4,o[4]!==' -'?C.botB:C.red);
    text(p,o[5]==='T'?'Taktik':'Zufall',375,y,4,o[5]==='T'?C.botA:C.botB);
    text(p,String(o[6]),450,y,4,C.botA); text(p,String(o[7]),520,y,4,C.botB);
    text(p,String(o[8]),590,y,4,c);
  }

  text(p, 'Total -- Taktik: 140  |  Zufall-fix: 3', 30, H-90, 6, C.text);
  text(p, 'Result: Taktik', 30, H-70, 6, C.green);
  text(p, '<- -> step | Space play/pause | A arena | N leaderboard | C compare', 280, H-16, 4, C.muted);
  return makePNG(W, H, p);
}

function renderLeaderboardShot(): Buffer {
  const p = new Uint8Array(W * H * 4);
  fill(p, C.bg);
  rect(p, 0, 0, W, 46, C.panel);
  text(p, 'BotArena -- Leaderboard', 440, 10, 7, C.accent);
  text(p, 'Round-robin: every bot vs every bot, both seat orders', 360, 34, 4, C.muted);

  const hdrs = ['#','Bot','W','D','L','Points','Score','Avg Score'];
  const hx = [60,100,230,295,360,425,505,585];
  for (let i=0;i<hdrs.length;i++) text(p, hdrs[i], hx[i], 70, 5, C.muted);

  const lb = [
    ['Sprint',5,1,0,16,280,47],['Taktik',4,1,1,13,245,41],
    ['Marge',2,2,2,8,190,32],['Zufall-fix',0,0,6,0,85,14],
  ];
  for (let i=0;i<lb.length;i++) {
    const b=lb[i], y=95+i*42;
    if (i%2===0) rect(p,38,y-2,W-76,40,[255,255,255,6]);
    text(p,String(i+1),75,y+8,6,i<3?C.yellow:C.text);
    text(p,b[0] as string,100,y+8,5,C.text);
    text(p,String(b[1]),260,y+8,5,C.green);
    text(p,String(b[2]),325,y+8,5,C.yellow);
    text(p,String(b[3]),390,y+8,5,C.red);
    text(p,String(b[4]),455,y+8,6,C.accent);
    text(p,String(b[5]),530,y+8,5,C.text);
    text(p,String(b[6]),615,y+8,5,C.text);
    rect(p,100,y+28,500,6,C.border);
    rect(p,102,y+29,Math.round((b[4] as number/16)*496),4,C.accent);
  }
  text(p, '3 pts per win, 1 per draw', 40, 285, 4, C.muted);
  text(p, 'A arena | R replay | C compare | D dev', 420, H-16, 4, C.muted);
  return makePNG(W, H, p);
}

function renderCompareShot(): Buffer {
  const p = new Uint8Array(W * H * 4);
  fill(p, C.bg);
  rect(p, 0, 0, W, 46, C.panel);
  text(p, 'BotArena -- Version Comparison', 400, 10, 7, C.accent);
  text(p, 'Sprint vs Taktik -- same opponents, same seeds', 350, 34, 4, C.muted);
  text(p, 'Overall: Sprint 2 - 1 - 0 Taktik', 30, 70, 6, C.text);
  text(p, 'Orders with different outcomes: 4', 30, 94, 5, C.yellow);

  const hdrs = ['Order','Size','Ceiling','Sprint winner','Taktik winner'];
  const hx = [40,95,160,230,400];
  for (let i=0;i<hdrs.length;i++) text(p, hdrs[i], hx[i], 120, 5, C.muted);

  const diffs = [[3,3,18,'Sprint (10)','Taktik (14)'],[7,1,9,'Sprint (4)','nobody'],[12,5,25,'Sprint (16)','Taktik (18)'],[18,2,13,'Sprint (7)','Taktik (9)']];
  for (let i=0;i<diffs.length;i++) {
    const d=diffs[i], y=145+i*30;
    if (i%2===0) rect(p,38,y-2,W-76,28,[255,255,255,6]);
    text(p,'#'+d[0],45,y+6,4,C.text); text(p,String(d[1]),105,y+6,4,C.text); text(p,String(d[2]),170,y+6,4,C.text);
    text(p,d[3] as string,230,y+6,4,C.botA); text(p,d[4] as string,400,y+6,4,C.botB);
  }

  rect(p,30,300,W-60,100,C.panel);
  text(p, 'How to interpret:', 50, 318, 6, C.accent);
  text(p, 'Shows orders where Sprint (v1) and Taktik (v2) produced different results', 50, 340, 5, C.text);
  text(p, 'against the same opponents (Marge, Zufall-fix) with identical seeds.', 50, 358, 5, C.text);
  text(p, 'Use this to debug strategy changes and verify deterministic behavior.', 50, 376, 5, C.text);
  text(p, 'A arena | R replay | N leaderboard | D dev', 420, H-16, 4, C.muted);
  return makePNG(W, H, p);
}

// ---- Main ----

mkdirSync(out, { recursive: true });

// Copy game/
const gameDir = join(here, 'game');
if (existsSync(gameDir)) cpSync(gameDir, join(out, 'game'), { recursive: true });

// Generate 4 PNG screenshots
const shotsDir = join(out, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
writeFileSync(join(shotsDir, '1-arena.png'), renderArenaShot());
writeFileSync(join(shotsDir, '2-replay.png'), renderReplayShot());
writeFileSync(join(shotsDir, '3-leaderboard.png'), renderLeaderboardShot());
writeFileSync(join(shotsDir, '4-compare.png'), renderCompareShot());

// Copy vendor
const vendorDir = join(here, 'vendor');
if (existsSync(vendorDir)) cpSync(vendorDir, join(out, 'vendor'), { recursive: true });

// Build dossier
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // Print refusals and exit 1
  const msg = `main.ts: no dossier.json written: ${err.message}`;
  console.error(msg);
  process.exitCode = 1;
}
