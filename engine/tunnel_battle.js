// ============================================================
// Ant Guardians V2 — Subterranean Ant Tunnel Maze TD Engine (tunnel_battle.js)
// 7x9 Diggable Dirt/Tunnel Maze + BFS Shortest Path + Queen HP
// Supports both "tunnel_random" (Random Summon/Merge) & "tunnel_deck" (Direct Deck Build)
// Headless-compatible (runs identically in Browser & Node vm)
// ============================================================

const V2_TUNNEL_DECK_SELL_REFUNDS = {
  common:    { coin: 15,  stone: 0 },
  rare:      { coin: 40,  stone: 0 },
  epic:      { coin: 90,  stone: 0 },
  legendary: { coin: 190, stone: 0 },
  mythic:    { coin: 0,   stone: 2 }
};

// Per-tile tunnel connection shapes (6 pure 2-way shapes — no "+" 4-way junction!)
const V2_TUNNEL_SHAPES = [
  { id: "ns", symbol: "│", label: "상하", dirs: ["N", "S"] },
  { id: "ew", symbol: "─", label: "좌우", dirs: ["W", "E"] },
  { id: "se", symbol: "┌", label: "하·우", dirs: ["S", "E"] },
  { id: "sw", symbol: "┐", label: "하·좌", dirs: ["S", "W"] },
  { id: "ne", symbol: "└", label: "상·우", dirs: ["N", "E"] },
  { id: "nw", symbol: "┘", label: "상·좌", dirs: ["N", "W"] }
];
const V2_DIR_OPPOSITE = { N: "S", S: "N", W: "E", E: "W" };

// Procedural 49-Combination (entryCol 1..7 x exitCol 1..7) Tunnel Layout & Zero-Shortcut Preset Builder!
function _pushLine(out, c1, r1, c2, r2) {
  let c = c1, r = r1;
  if (out.length === 0 || out[out.length - 1][0] !== c || out[out.length - 1][1] !== r) {
    out.push([c, r]);
  }
  while (c !== c2) { c += (c2 > c ? 1 : -1); out.push([c, r]); }
  while (r !== r2) { r += (r2 > r ? 1 : -1); out.push([c, r]); }
}

function buildTunnelLayoutFor(entryCol, exitCol) {
  const ec = Math.max(1, Math.min(7, entryCol | 0));
  const xc = Math.max(1, Math.min(7, exitCol | 0));

  // 1. Default clean path: down to row 5 -> horizontal to exitCol -> down to row 10 (11..17 tiles)
  const defCoords = [];
  _pushLine(defCoords, ec, 0, ec, 5);
  _pushLine(defCoords, ec, 5, xc, 5);
  _pushLine(defCoords, xc, 5, xc, 10);

  // 2. Wide U-turn detour around far border col 0 or 8 (20..28 tiles, guaranteed disjoint & 0 self-overlap)
  const farCol = (ec + xc <= 8) ? 8 : 0;
  const uturnCoords = [];
  _pushLine(uturnCoords, ec, 0, ec, 1);
  _pushLine(uturnCoords, ec, 1, farCol, 1);
  _pushLine(uturnCoords, farCol, 1, farCol, 9);
  _pushLine(uturnCoords, farCol, 9, xc, 9);
  _pushLine(uturnCoords, xc, 9, xc, 10);

  // 3. Full 3-tier S-curve serpentine maze spanning cols 0..8 (35..43 tiles, guaranteed disjoint & 0 self-overlap)
  const cA = (ec <= 4) ? 8 : 0;
  const cB = (cA === 8) ? 0 : 8;
  const snakeCoords = [];
  _pushLine(snakeCoords, ec, 0, ec, 1);
  _pushLine(snakeCoords, ec, 1, cA, 1);
  _pushLine(snakeCoords, cA, 1, cA, 4);
  _pushLine(snakeCoords, cA, 4, cB, 4);
  _pushLine(snakeCoords, cB, 4, cB, 7);
  _pushLine(snakeCoords, cB, 7, cA, 7);
  _pushLine(snakeCoords, cA, 7, cA, 9);
  _pushLine(snakeCoords, cA, 9, xc, 9);
  _pushLine(snakeCoords, xc, 9, xc, 10);

  return {
    id: `c${ec}_c${xc}`,
    name: `입구 ${ec}번 → 여왕방 ${xc}번`,
    entryCol: ec,
    exitCol: xc,
    defaultCoords: defCoords,
    presets: [
      { id: "default", name: `⬇️ 기본 통로 (${defCoords.length}칸)`, desc: "초기 기본 길로 되돌리기 (굴착 코인 환급)", coords: defCoords },
      { id: "uturn", name: `🔄 대우회 회랑 (${uturnCoords.length}칸)`, desc: "반대편 끝을 크게 돌아가는 요새 회랑", coords: uturnCoords },
      { id: "serpentine", name: `🐍 3단 S자 미로 (${snakeCoords.length}칸)`, desc: "지하 전체를 가로지르는 초대형 지그재그", coords: snakeCoords }
    ]
  };
}

// Named layout shortcuts (still supported for deterministic tests)
const V2_TUNNEL_NAMED_LAYOUTS = {
  center_center: [4, 4],
  left_right: [1, 7],
  right_left: [7, 1],
  left_left: [1, 1],
  right_right: [7, 7]
};
const V2_TUNNEL_LAYOUTS = Object.entries(V2_TUNNEL_NAMED_LAYOUTS).map(([id, [ec, xc]]) => ({
  ...buildTunnelLayoutFor(ec, xc),
  id
}));
const V2_TUNNEL_PRESETS = buildTunnelLayoutFor(4, 4).presets;

class V2TunnelBattle {
  constructor(save, difficultyId = "normal", options = {}) {
    this.save = save;
    this.isDailyChallenge = !!options.dailyChallenge;
    this.dailySpec = options.dailyChallenge || null;
    this.dailyMutator = (this.dailySpec && this.dailySpec.mutator) || null;
    this.dailyAttemptConsumed = false;
    const baseDiff = V2_DIFFICULTIES[difficultyId] || V2_DIFFICULTIES.normal;
    this.diff = this.isDailyChallenge
      ? Object.assign({}, baseDiff, { waves: (this.dailySpec && this.dailySpec.maxWave) || 30 })
      : baseDiff;
    this.rng = typeof options.rng === "function" ? options.rng : Math.random;
    this.callbacks = options.callbacks || {};
    this.audio = options.audio || (typeof v2Audio !== "undefined" ? v2Audio : null);
    this.mode = this.isDailyChallenge ? "tunnel_random" : (options.mode === "tunnel_deck" ? "tunnel_deck" : "tunnel_random");
    this.isTunnelMode = true;
    this.isOnline = false;
    this.skipSaveRewards = !!options.skipSaveRewards;
    this.tutorialFirstMerge = !!options.tutorialFirstMerge;
    this._tutFirstCommonId = null;
    this._tutGuaranteedCount = 0;

    // Daily Challenge mutator parameters (zero impact on standard tunnel modes)
    const mut = this.dailyMutator;
    this.digCost = (mut && typeof mut.digCost === "number") ? mut.digCost : V2_TUNNEL_CONFIG.digCost;
    this.sealRefund = (mut && typeof mut.sealRefund === "number") ? mut.sealRefund : V2_TUNNEL_CONFIG.sealRefund;
    this.mazeBonusMul = (mut && typeof mut.mazeBonusMul === "number") ? mut.mazeBonusMul : 1.0;
    this.mutEnemySpdMul = (mut && typeof mut.enemySpdMul === "number") ? mut.enemySpdMul : 1.0;
    this.mutEnemyHpMul = (mut && typeof mut.enemyHpMul === "number") ? mut.enemyHpMul : 1.0;
    this.mutCoinGainMul = (mut && typeof mut.coinGainMul === "number") ? mut.coinGainMul : 1.0;
    this.mutMagicDmgMul = (mut && typeof mut.magicDmgMul === "number") ? mut.magicDmgMul : 1.0;
    this.mutMagicSpdMul = (mut && typeof mut.magicSpdMul === "number") ? mut.magicSpdMul : 1.0;
    this.mutPhysDmgMul = (mut && typeof mut.physDmgMul === "number") ? mut.physDmgMul : 1.0;
    this.mutAllAspdMul = (mut && typeof mut.allAspdMul === "number") ? mut.allAspdMul : 1.0;
    this.mutSpawnCountMul = (mut && typeof mut.spawnCountMul === "number") ? mut.spawnCountMul : 1.0;
    this.mutSummonCostMul = (mut && typeof mut.summonCostMul === "number") ? mut.summonCostMul : 1.0;
    this.mutGambleRateMul = (mut && typeof mut.gambleRateMul === "number") ? mut.gambleRateMul : 1.0;
    this.mutWaveClearStone = (mut && typeof mut.waveClearStone === "number") ? mut.waveClearStone : 0;
    this.mutBossInterval = (mut && typeof mut.bossInterval === "number") ? mut.bossInterval : 10;
    this.mutBossKillCoin = (mut && typeof mut.bossKillBonusCoin === "number") ? mut.bossKillBonusCoin : 0;
    this.mutBossKillStone = (mut && typeof mut.bossKillBonusStone === "number") ? mut.bossKillBonusStone : 0;

    // 9x11 Tunnel Grid Geometry + Random-Per-Match Fixed Entry/Exit Layout!
    this.gridCols = V2_TUNNEL_CONFIG.cols;
    this.gridRows = V2_TUNNEL_CONFIG.rows;
    this.cellCount = this.gridCols * this.gridRows; // 99
    this.tileW = V2_TUNNEL_CONFIG.tileW;
    this.tileH = V2_TUNNEL_CONFIG.tileH;
    this.cellW = this.tileW;
    this.cellH = this.tileH;
    this.gridOriginX = V2_TUNNEL_CONFIG.originX;
    this.gridOriginY = V2_TUNNEL_CONFIG.originY;

    // Randomize Entry (1..7) & Exit (1..7) independently = 49 unique subterranean layouts!
    let ec, xc;
    if (this.dailySpec && Number.isInteger(this.dailySpec.entryCol) && Number.isInteger(this.dailySpec.exitCol)) {
      ec = Math.max(1, Math.min(7, this.dailySpec.entryCol));
      xc = Math.max(1, Math.min(7, this.dailySpec.exitCol));
    } else if (Number.isInteger(options.entryCol) && Number.isInteger(options.exitCol)) {
      ec = Math.max(1, Math.min(7, options.entryCol));
      xc = Math.max(1, Math.min(7, options.exitCol));
    } else if (options.layoutId && V2_TUNNEL_NAMED_LAYOUTS[options.layoutId]) {
      [ec, xc] = V2_TUNNEL_NAMED_LAYOUTS[options.layoutId];
    } else {
      ec = 1 + (Math.floor(this.rng() * 7) % 7);
      xc = 1 + (Math.floor(this.rng() * 7) % 7);
    }
    const chosenLayout = buildTunnelLayoutFor(ec, xc);
    this.layout = chosenLayout;
    this.layoutId = chosenLayout.id;

    this.entryCol = chosenLayout.entryCol;
    this.entryRow = 0;
    this.exitCol = chosenLayout.exitCol;
    this.exitRow = this.gridRows - 1;
    this.entryIdx = this.entryRow * this.gridCols + this.entryCol;
    this.exitIdx = this.exitRow * this.gridCols + this.exitCol;

    // Initialize 99 tiles with this layout's default carved path (exact 2-way dirs, 0 pre-seeded ores)
    this.tiles = new Array(this.cellCount);
    for (let i = 0; i < this.cellCount; i++) {
      this.tiles[i] = { type: "dirt", dirs: null, ore: null, oreClaimed: false };
    }
    const defIndices = chosenLayout.defaultCoords.map(([c, r]) => r * this.gridCols + c);
    this.basePathLength = defIndices.length;
    for (let k = 0; k < defIndices.length; k++) {
      const cur = defIndices[k];
      const dList = [];
      if (k === 0) dList.push("N");
      else {
        const dp = this.getDirBetween(cur, defIndices[k - 1]);
        if (dp) dList.push(dp);
      }
      if (k === defIndices.length - 1) dList.push("S");
      else {
        const dn = this.getDirBetween(cur, defIndices[k + 1]);
        if (dn && !dList.includes(dn)) dList.push(dn);
      }
      this.tiles[cur] = { type: "tunnel", dirs: dList, ore: null, oreClaimed: false };
    }

    // Initial map starts cleanly with NO pre-seeded free-farmable ores
    // (Bonus coins are earned via combat wave clear + Maze Length Defense Bonus!)

    // 63 unit slots (units may ONLY exist on dirt tiles!)
    this.cells = new Array(this.cellCount).fill(null);

    // Pathfinding state (BFS shortest path honoring per-tile directional dirs!)
    this.pathTiles = [];
    this.pathPoints = [];
    this.pathSegments = [];
    this.totalPathPx = 0;
    this.pathLength = 0;
    this.pathValid = true;
    this.selectedTunnelIdx = -1;
    this._pathTileSet = new Set();
    this.recomputePath();

    // Phase & Queen Chamber HP
    this.phase = "PREP"; // "PREP" | "COMBAT"
    const initQueenMax = (this.dailyMutator && this.dailyMutator.queenMaxHp) || V2_TUNNEL_CONFIG.maxQueenHp;
    this.queenHp = initQueenMax;
    this.maxQueenHp = initQueenMax;
    this.queenHitFlash = 0;
    this.queenReviveBounce = 0;
    this.pendingHitstop = 0;
    this._digCombo = 0;
    this._lastDigTs = 0;
    this._vfxSeq = 0;

    // Match currencies & progression (+30 extra coin for early digging + tower setup — QA balanced)
    const pouchLv = this.getTreasureLv("colony_pouch");
    const mutStartCoin = (this.dailyMutator && this.dailyMutator.startCoinBonus) || 0;
    const mutStartStone = (this.dailyMutator && this.dailyMutator.startStoneBonus) || 0;
    this.coin = this.diff.startCoin + 30 + mutStartCoin + V2_TREASURES.colony_pouch.getStartCoin(pouchLv);
    this.stone = this.diff.startStone + mutStartStone;
    this.summonCount = 0;
    this.summonProbLv = 1;
    this.upgrades = { physical: 0, magic: 0, transcend: 0 };

    // Wave & entities
    this.wave = 0;
    this.waveTimer = 0;
    this.spawnQueue = [];
    this.spawnCooldown = 0;
    this.bossActive = false;
    this.bossTimer = 0;
    this.bossMaxTimer = this.diff.bossTime;
    this.bossRef = null;
    this.bossWeakness = null;
    this.bossSchedule = (this.dailySpec && Array.isArray(this.dailySpec.bossSchedule) && this.dailySpec.bossSchedule.length > 0)
      ? this.dailySpec.bossSchedule.map(b => ({ ...b }))
      : (Array.isArray(options.bossSchedule) && options.bossSchedule.length === 5
        ? options.bossSchedule.map(b => ({ ...b }))
        : createRandomBossSchedule(this.rng));

    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.vfxEvents = [];
    this.floatingTexts = [];
    this.nextEnemyId = 1;

    // Lifecycle & telemetry
    this.state = "PLAYING"; // PLAYING | PAUSED | REVIVE_OFFER | VICTORY | DEFEAT
    this.endReason = "";
    this.speed = 1;
    this.adSpeed3Unlocked = false;
    this.revivedOnce = false;
    this.reviveDeclined = false;
    this.elapsed = 0;
    this.kills = 0;
    this.bossesKilled = 0;
    this.mythicsBuilt = 0;
    this.mergesCount = 0;
    this.movedCount = 0;
    this.dugCount = 0;
    this.sealedCount = 0;
    this.oresClaimedCount = 0;
    this.totalDamage = 0;
    this.unitDamage = {};
    this.slowMoTimer = 0;
    this.screenShake = 0;
    this.selectedCell = -1;
    this.lastRewards = null;
    this.adDoubled = false;
    this.adDoubleBonusGems = 0;
    this.completedQuests = [];
    this.emergencySupplyUsed = false;
    this.emergencySupplyUses = 0;
    this.emergencySupplyMax = 2;
    this._goldRainWaveCoins = 0;

    // Aura cache (63 tiles)
    this._auraCache = new Array(this.cellCount).fill(null);
    this._globalSpdBonus = 0;
    this._globalCritDmgBonus = 0;
    this._globalPhysBonus = 0;
    this._killGoldMul = 1;
    this.recomputeAuras();
  }

  // ---- Save / Out-game helpers ----
  getUnitSave(unitId) {
    return (this.save && this.save.units && this.save.units[unitId]) || { unlocked: true, level: 1, shards: 0 };
  }

  isUnitUnlocked(unitId) {
    const def = V2_UNITS[unitId];
    if (!def) return false;
    if (def.rarity !== "mythic" || def.defaultUnlocked) return true;
    return !!this.getUnitSave(unitId).unlocked;
  }

  getUnitLevel(unitId) {
    return this.getUnitSave(unitId).level || 1;
  }

  getTreasureLv(treasureId) {
    return (this.save && this.save.treasures && this.save.treasures[treasureId] && this.save.treasures[treasureId].level) || 0;
  }

  // ---- Grid geometry ----
  getCellCenter(idx) {
    const col = idx % this.gridCols;
    const row = Math.floor(idx / this.gridCols);
    return {
      x: this.gridOriginX + (col + 0.5) * this.tileW,
      y: this.gridOriginY + (row + 0.5) * this.tileH,
      col,
      row
    };
  }

  hitTestCell(x, y) {
    const gx = x - this.gridOriginX;
    const gy = y - this.gridOriginY;
    if (gx < 0 || gy < 0) return -1;
    const col = Math.floor(gx / this.tileW);
    const row = Math.floor(gy / this.tileH);
    if (col < 0 || col >= this.gridCols || row < 0 || row >= this.gridRows) return -1;
    return row * this.gridCols + col;
  }

  isValidIdx(idx) {
    return Number.isInteger(idx) && idx >= 0 && idx < this.cellCount;
  }

  isDirtTile(idx) {
    return this.isValidIdx(idx) && this.tiles[idx].type === "dirt";
  }

  getTileInfo(idx) {
    if (!this.isValidIdx(idx)) return null;
    const tile = this.tiles[idx];
    const col = idx % this.gridCols;
    const row = Math.floor(idx / this.gridCols);
    return {
      idx,
      col,
      row,
      type: tile.type,
      ore: tile.ore,
      oreClaimed: tile.oreClaimed,
      isEntry: idx === this.entryIdx,
      isExit: idx === this.exitIdx,
      onPath: this._pathTileSet.has(idx),
      cell: this.cells[idx]
    };
  }

  // ---- Per-tile directional wall helpers ----
  tileHasDir(idx, dir) {
    if (!this.isValidIdx(idx)) return false;
    const tile = this.tiles[idx];
    if (!tile || tile.type !== "tunnel") return false;
    if (!Array.isArray(tile.dirs) || tile.dirs.length === 0) return true;
    return tile.dirs.includes(dir);
  }

  canTraverseTunnel(fromIdx, toIdx, dir) {
    const opp = V2_DIR_OPPOSITE[dir];
    if (!opp) return false;
    return this.tileHasDir(fromIdx, dir) && this.tileHasDir(toIdx, opp);
  }

  getDirBetween(fromIdx, toIdx) {
    const c1 = fromIdx % this.gridCols, r1 = Math.floor(fromIdx / this.gridCols);
    const c2 = toIdx % this.gridCols, r2 = Math.floor(toIdx / this.gridCols);
    if (c2 === c1 && r2 === r1 - 1) return "N";
    if (c2 === c1 && r2 === r1 + 1) return "S";
    if (c2 === c1 - 1 && r2 === r1) return "W";
    if (c2 === c1 + 1 && r2 === r1) return "E";
    return null;
  }

  getTileShapeId(idx) {
    if (!this.isValidIdx(idx)) return null;
    const tile = this.tiles[idx];
    if (!tile || tile.type !== "tunnel") return null;
    const dirs = Array.isArray(tile.dirs) ? tile.dirs : ["N", "S"];
    const key = dirs.slice().sort().join("");
    for (let i = 0; i < V2_TUNNEL_SHAPES.length; i++) {
      const s = V2_TUNNEL_SHAPES[i];
      if (s.dirs.slice().sort().join("") === key) return s.id;
    }
    return "ns";
  }

  pickAutoDirsForTile(idx) {
    const col = idx % this.gridCols;
    const row = Math.floor(idx / this.gridCols);
    const openNeighbors = [];
    const checks = [
      [0, -1, "N", "S"],
      [0,  1, "S", "N"],
      [-1, 0, "W", "E"],
      [1,  0, "E", "W"]
    ];
    for (let k = 0; k < checks.length; k++) {
      const nc = col + checks[k][0];
      const nr = row + checks[k][1];
      if (nc < 0 || nc >= this.gridCols || nr < 0 || nr >= this.gridRows) continue;
      const nIdx = nr * this.gridCols + nc;
      if (this.tiles[nIdx] && this.tiles[nIdx].type === "tunnel") {
        // Prioritize neighbors already open toward this tile, else any adjacent tunnel
        if (this.tileHasDir(nIdx, checks[k][3])) {
          openNeighbors.unshift(checks[k][2]);
        } else {
          openNeighbors.push(checks[k][2]);
        }
      }
    }
    if (openNeighbors.length >= 2) {
      return [openNeighbors[0], openNeighbors[1]];
    }
    if (openNeighbors.length === 1) {
      const d = openNeighbors[0];
      return (d === "W" || d === "E") ? ["W", "E"] : ["N", "S"];
    }
    return ["N", "S"];
  }

  setEntryCol(col) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") {
      if (this.audio) this.audio.playError();
      this.emitToast("전투 중에는 입구를 옮길 수 없습니다");
      return { ok: false, reason: "combat_locked" };
    }
    if (!Number.isInteger(col) || col < 0 || col >= this.gridCols) return { ok: false, reason: "invalid_col" };
    const newIdx = col; // row 0
    if (newIdx === this.entryIdx) return { ok: true, entryIdx: this.entryIdx, unchanged: true };
    if (this.cells[newIdx]) {
      if (this.audio) this.audio.playError();
      this.emitToast("개미를 먼저 다른 흙벽으로 옮겨주세요");
      return { ok: false, reason: "has_unit" };
    }
    const oldIdx = this.entryIdx;
    if (this.tiles[newIdx].type === "dirt") {
      // Free swap: move entry tunnel to new col without charging extra coin
      this.tiles[oldIdx].type = "dirt";
      this.tiles[oldIdx].dirs = null;
      this.tiles[newIdx].type = "tunnel";
      this.tiles[newIdx].dirs = ["N", "S"];
    }
    this.entryIdx = newIdx;
    this.entryCol = col;
    this.entryRow = 0;
    if (this.selectedTunnelIdx === oldIdx) this.selectedTunnelIdx = -1;
    this.recomputePath();
    if (this.audio) this.audio.playTap();
    this.emitToast(`🚩 입구를 ${col + 1}번 칸으로 지정했습니다`);
    return { ok: true, entryIdx: this.entryIdx, entryCol: this.entryCol, pathValid: this.pathValid, pathLen: this.pathLength };
  }

  setExitCol(col) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") {
      if (this.audio) this.audio.playError();
      this.emitToast("전투 중에는 출구를 옮길 수 없습니다");
      return { ok: false, reason: "combat_locked" };
    }
    if (!Number.isInteger(col) || col < 0 || col >= this.gridCols) return { ok: false, reason: "invalid_col" };
    const newIdx = (this.gridRows - 1) * this.gridCols + col; // row 8
    if (newIdx === this.exitIdx) return { ok: true, exitIdx: this.exitIdx, unchanged: true };
    if (this.cells[newIdx]) {
      if (this.audio) this.audio.playError();
      this.emitToast("개미를 먼저 다른 흙벽으로 옮겨주세요");
      return { ok: false, reason: "has_unit" };
    }
    const oldIdx = this.exitIdx;
    if (this.tiles[newIdx].type === "dirt") {
      // Free swap: move exit tunnel & Queen Ant to new col without charging extra coin
      this.tiles[oldIdx].type = "dirt";
      this.tiles[oldIdx].dirs = null;
      this.tiles[newIdx].type = "tunnel";
      this.tiles[newIdx].dirs = ["N", "S"];
    }
    this.exitIdx = newIdx;
    this.exitCol = col;
    this.exitRow = this.gridRows - 1;
    if (this.selectedTunnelIdx === oldIdx) this.selectedTunnelIdx = -1;
    this.recomputePath();
    if (this.audio) this.audio.playTap();
    this.emitToast(`👑 출구(여왕방)를 ${col + 1}번 칸으로 지정했습니다`);
    return { ok: true, exitIdx: this.exitIdx, exitCol: this.exitCol, pathValid: this.pathValid, pathLen: this.pathLength };
  }

  setTileShape(idx, shapeId) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") {
      if (this.audio) this.audio.playError();
      this.emitToast("전투 중에는 길 모양을 변경할 수 없습니다");
      return { ok: false, reason: "combat_locked" };
    }
    if (!this.isValidIdx(idx)) return { ok: false, reason: "invalid_index" };
    const tile = this.tiles[idx];
    if (!tile || tile.type !== "tunnel") return { ok: false, reason: "not_tunnel" };
    const shape = V2_TUNNEL_SHAPES.find(s => s.id === shapeId);
    if (!shape) return { ok: false, reason: "unknown_shape" };

    tile.dirs = shape.dirs.slice();
    const valid = this.recomputePath();
    if (this.audio) this.audio.playTap();
    return { ok: true, shapeId: shape.id, pathValid: valid, pathLen: this.pathLength };
  }

  rotateTileShape(idx) {
    const cur = this.getTileShapeId(idx);
    if (!cur) return { ok: false, reason: "not_tunnel" };
    const order = ["ns", "ew", "se", "sw", "ne", "nw"];
    const nextIdx = (order.indexOf(cur) + 1) % order.length;
    return this.setTileShape(idx, order[nextIdx]);
  }

  // ---- BFS Shortest Path & Waypoint Interpolation ----
  computeBfsPath() {
    if (this.tiles[this.entryIdx].type !== "tunnel" || this.tiles[this.exitIdx].type !== "tunnel") {
      return null;
    }
    const cols = this.gridCols;
    const rows = this.gridRows;
    const visited = new Uint8Array(this.cellCount);
    const prev = new Int16Array(this.cellCount);
    prev.fill(-1);

    const queue = [this.entryIdx];
    visited[this.entryIdx] = 1;
    let head = 0;
    const dirs = [
      [0, -1, "N"],
      [0,  1, "S"],
      [-1, 0, "W"],
      [1,  0, "E"]
    ];

    let found = false;
    while (head < queue.length) {
      const cur = queue[head++];
      if (cur === this.exitIdx) {
        found = true;
        break;
      }
      const c = cur % cols;
      const r = Math.floor(cur / cols);
      for (let d = 0; d < 4; d++) {
        const nc = c + dirs[d][0];
        const nr = r + dirs[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (visited[nIdx] || !this.canTraverseTunnel(cur, nIdx, dirs[d][2])) continue;
        visited[nIdx] = 1;
        prev[nIdx] = cur;
        queue.push(nIdx);
      }
    }

    if (!found) return null;

    const path = [];
    let cur = this.exitIdx;
    while (cur !== -1) {
      path.push({ col: cur % cols, row: Math.floor(cur / cols), idx: cur });
      cur = prev[cur];
    }
    path.reverse();
    return path;
  }

  recomputePath(precomputed = null) {
    const path = precomputed || this.computeBfsPath();
    if (!path) {
      this.pathValid = false;
      this.pathTiles = [];
      this.pathPoints = [];
      this.pathSegments = [];
      this.totalPathPx = 0;
      this.pathLength = 0;
      this._pathTileSet = new Set();
      return false;
    }

    this.pathValid = true;
    this.pathTiles = path;
    this.pathLength = path.length;
    this._pathTileSet = new Set(path.map(t => t.idx));

    const entryCenterX = this.gridOriginX + (this.entryCol + 0.5) * this.tileW;
    const exitCenterX = this.gridOriginX + (this.exitCol + 0.5) * this.tileW;
    const pts = [{ x: entryCenterX, y: 20 }];
    for (let i = 0; i < path.length; i++) {
      const c = this.getCellCenter(path[i].idx);
      pts.push({ x: c.x, y: c.y });
    }
    pts.push({ x: exitCenterX, y: 612 });
    this.pathPoints = pts;

    this.pathSegments = [];
    this.totalPathPx = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      this.pathSegments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, len, start: this.totalPathPx });
      this.totalPathPx += len;
    }
    return true;
  }

  getPathPoint(dist) {
    if (this.pathSegments.length === 0) {
      return { x: 270, y: 20, angle: Math.PI / 2 };
    }
    let d = Math.max(0, Math.min(this.totalPathPx, dist));
    for (let i = 0; i < this.pathSegments.length; i++) {
      const s = this.pathSegments[i];
      if (d <= s.len || i === this.pathSegments.length - 1) {
        const t = s.len > 0 ? Math.min(1, d / s.len) : 0;
        return {
          x: s.ax + (s.bx - s.ax) * t,
          y: s.ay + (s.by - s.ay) * t,
          angle: Math.atan2(s.by - s.ay, s.bx - s.ax)
        };
      }
      d -= s.len;
    }
    const last = this.pathPoints[this.pathPoints.length - 1];
    return { x: last.x, y: last.y, angle: Math.PI / 2 };
  }

  getTrackPoint(dist) {
    return this.getPathPoint(dist);
  }

  // ---- Digging & Sealing (PREP Phase Only) ----
  canDigTile(idx) {
    if (this.state !== "PLAYING" || this.phase !== "PREP") return false;
    if (!this.isValidIdx(idx)) return false;
    if (this.tiles[idx].type !== "dirt") return false;
    if (this.cells[idx] !== null && this.getEmptyCellCount() < 1) return false;
    return this.coin >= V2_TUNNEL_CONFIG.digCost;
  }

  digTile(idx, shapeId = null) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") {
      if (this.audio) this.audio.playError();
      this.emitToast("전투 중에는 땅을 팔 수 없습니다");
      return { ok: false, reason: "combat_locked" };
    }
    if (!this.isValidIdx(idx)) return { ok: false, reason: "invalid_index" };
    const tile = this.tiles[idx];
    if (tile.type !== "dirt") return { ok: false, reason: "already_tunnel" };
    let displacedUnit = null;
    if (this.cells[idx] !== null) {
      if (this.getEmptyCellCount() < 1) {
        if (this.audio) this.audio.playError();
        this.emitToast("빈 흙벽이 부족해 개미를 옮길 수 없습니다");
        return { ok: false, reason: "no_space_for_unit" };
      }
      displacedUnit = this.cells[idx];
    }
    if (this.coin < this.digCost) {
      if (this.audio) this.audio.playError();
      this.emitToast(`코인이 부족합니다 (${this.digCost}🪙 필요)`);
      return { ok: false, reason: "no_coin" };
    }

    const prevPathLen = this.pathValid ? this.pathLength : 0;
    const explicitShape = shapeId ? V2_TUNNEL_SHAPES.find(s => s.id === shapeId) : null;
    if (displacedUnit) {
      this.cells[idx] = null;
    }
    this.coin -= this.digCost;
    tile.type = "tunnel";
    tile.dirs = explicitShape ? explicitShape.dirs.slice() : this.pickAutoDirsForTile(idx);
    this.dugCount += 1;
    if (this.selectedCell === idx) this.selectedCell = -1;

    const pt = this.getCellCenter(idx);
    const nowTs = Date.now();
    this._digCombo = (nowTs - this._lastDigTs < 1400) ? Math.min(8, this._digCombo + 1) : 0;
    this._lastDigTs = nowTs;

    let oreReward = null;
    if (tile.ore && !tile.oreClaimed) {
      const oreType = tile.ore;
      tile.ore = null;
      tile.oreClaimed = true;
      this.oresClaimedCount += 1;
      if (oreType === "gold") {
        this.coin += V2_TUNNEL_CONFIG.oreGoldReward;
        oreReward = { type: "gold", coin: V2_TUNNEL_CONFIG.oreGoldReward, stone: 0 };
        this.addFloatingText(pt.x, pt.y - 16, `⛏️ +${V2_TUNNEL_CONFIG.oreGoldReward}🪙!`, "#fde047", 15, { priority: true });
        this.effects.push({ type: "ring", x: pt.x, y: pt.y, r: 8, maxR: 46, color: "#fde047", life: 0.35, maxLife: 0.35 });
        this.emitToast(`⛏️ 황금 광맥 발견! +${V2_TUNNEL_CONFIG.oreGoldReward}🪙`);
      } else if (oreType === "jelly") {
        this.stone += V2_TUNNEL_CONFIG.oreJellyReward;
        oreReward = { type: "jelly", coin: 0, stone: V2_TUNNEL_CONFIG.oreJellyReward };
        this.addFloatingText(pt.x, pt.y - 16, `💎 +${V2_TUNNEL_CONFIG.oreJellyReward}🍀!`, "#4ade80", 15, { priority: true });
        this.effects.push({ type: "ring", x: pt.x, y: pt.y, r: 8, maxR: 46, color: "#4ade80", life: 0.35, maxLife: 0.35 });
        this.emitToast(`💎 로열젤리 광맥 발견! +${V2_TUNNEL_CONFIG.oreJellyReward}🍀`);
      }
      if (this.audio && typeof this.audio.playCoin === "function") this.audio.playCoin();
    } else if (this.audio) {
      if (typeof this.audio.playDig === "function") this.audio.playDig(this._digCombo);
      else this.audio.playTap();
    }

    this.recomputePath();
    let relocatedTo = -1;
    if (displacedUnit) {
      const dst = this.getBestEmptyDirtCell();
      if (dst >= 0) {
        displacedUnit.popAnim = 1.0;
        this.cells[dst] = displacedUnit;
        relocatedTo = dst;
        const dstPt = this.getCellCenter(dst);
        this.effects.push({ type: "ring", x: dstPt.x, y: dstPt.y, r: 8, maxR: 38, color: "#38bdf8", life: 0.32, maxLife: 0.32 });
        this.addFloatingText(dstPt.x, dstPt.y - 16, "자동 이동!", "#7dd3fc", 12, { life: 0.7, maxLife: 0.7 });
      }
      this.recomputeAuras();
    }
    const deltaPath = (this.pathValid && prevPathLen > 0) ? Math.max(0, this.pathLength - prevPathLen) : 0;
    this.pushVfxEvent({
      kind: "tunnel_dig",
      x: pt.x,
      y: pt.y,
      radius: 34,
      life: 0.42,
      maxLife: 0.42,
      seed: (idx * 97 + (++this._vfxSeq) * 13) % 1000,
      deltaPath
    });
    this.screenShake = Math.min(2.2, Math.max(this.screenShake, 1.4));
    if (deltaPath > 0) {
      this.addFloatingText(
        pt.x,
        pt.y - 12,
        `📏 +${deltaPath}칸!`,
        deltaPath >= 3 ? "#FDE047" : "#A3E635",
        deltaPath >= 3 ? 17 : 15,
        { life: 0.75, maxLife: 0.75, scalePop: true, priority: true }
      );
    }
    return { ok: true, pathLen: this.pathLength, deltaPath, oreReward, cost: this.digCost, relocatedCount: relocatedTo >= 0 ? 1 : 0, relocatedTo };
  }

  canSealTile(idx) {
    if (this.state !== "PLAYING" || this.phase !== "PREP") return false;
    if (!this.isValidIdx(idx)) return false;
    if (idx === this.entryIdx || idx === this.exitIdx) return false;
    const tile = this.tiles[idx];
    return !!(tile && tile.type === "tunnel");
  }

  sealTile(idx) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") {
      if (this.audio) this.audio.playError();
      this.emitToast("전투 중에는 터널을 막을 수 없습니다");
      return { ok: false, reason: "combat_locked" };
    }
    if (!this.isValidIdx(idx)) return { ok: false, reason: "invalid_index" };
    if (idx === this.entryIdx || idx === this.exitIdx) {
      if (this.audio) this.audio.playError();
      this.emitToast("침입구와 여왕의 방 입구는 막을 수 없습니다");
      return { ok: false, reason: "anchor_tile" };
    }
    const tile = this.tiles[idx];
    if (tile.type !== "tunnel") return { ok: false, reason: "already_dirt" };

    // Always allow sealing during PREP (even if path temporarily disconnects — startPrepWave guards connectivity!)
    tile.type = "dirt";
    tile.dirs = null;
    if (this.selectedTunnelIdx === idx) this.selectedTunnelIdx = -1;

    // 100% refund (maintains zero net profit invariant under Maze Architect mutator too!)
    this.coin += this.sealRefund;
    this.sealedCount += 1;
    const valid = this.recomputePath();

    const pt = this.getCellCenter(idx);
    this.pushVfxEvent({
      kind: "tunnel_fill",
      x: pt.x,
      y: pt.y,
      radius: 30,
      life: 0.32,
      maxLife: 0.32,
      seed: (idx * 71 + (++this._vfxSeq) * 19) % 1000
    });
    this.screenShake = Math.max(this.screenShake, 0.8);
    this.addFloatingText(pt.x, pt.y - 14, `+${this.sealRefund}🪙`, "#fde047", 13);
    if (this.audio) {
      if (typeof this.audio.playFill === "function") this.audio.playFill();
      else this.audio.playTap();
    }
    return { ok: true, pathValid: valid, pathLen: this.pathLength, refund: this.sealRefund };
  }

  // ---- Custom 1-Stroke Path & Movable Entry/Exit (PREP only) ----
  getCurrentTunnelCount() {
    let n = 0;
    for (let i = 0; i < this.cellCount; i++) {
      if (this.tiles[i].type === "tunnel") n++;
    }
    return n;
  }

  previewCustomPath(rawIndices) {
    const empty = { ok: false, reason: "empty", path: [], tileCount: 0, cost: 0, hasUnit: false, hasShortcut: false, reachesBottom: false };
    if (!Array.isArray(rawIndices) || rawIndices.length === 0) return empty;

    // Validate bounds & deduplicate consecutive repeats
    const path = [];
    const seen = new Set();
    for (let i = 0; i < rawIndices.length; i++) {
      const idx = rawIndices[i];
      if (!Number.isInteger(idx) || !this.isValidIdx(idx)) {
        return { ...empty, reason: "invalid_index" };
      }
      if (path.length > 0 && path[path.length - 1] === idx) continue;
      if (seen.has(idx)) {
        return { ...empty, reason: "self_overlap", path };
      }
      seen.add(idx);
      path.push(idx);
    }

    if (path.length < 2) {
      return { ...empty, reason: "too_short", path, tileCount: path.length };
    }

    // Allow fixed entry->exit OR exit->entry (auto-normalize to entry->exit!)
    let normalized = path.slice();
    if (normalized[0] === this.exitIdx && normalized[normalized.length - 1] === this.entryIdx) {
      normalized.reverse();
    }

    const reachesAnchors = (normalized[0] === this.entryIdx && normalized[normalized.length - 1] === this.exitIdx);

    // Check 4-way contiguity & count displaced units (units on new tunnel will be auto-relocated!)
    let displacedCount = 0;
    for (let i = 0; i < normalized.length; i++) {
      const idx = normalized[i];
      if (this.cells[idx]) displacedCount++;
      if (i > 0) {
        const prev = normalized[i - 1];
        const dc = Math.abs((idx % this.gridCols) - (prev % this.gridCols));
        const dr = Math.abs(Math.floor(idx / this.gridCols) - Math.floor(prev / this.gridCols));
        if (dc + dr !== 1) {
          return { ...empty, reason: "not_contiguous", path: normalized, tileCount: normalized.length, hasUnit: displacedCount > 0, relocateCount: displacedCount };
        }
      }
    }

    let occupiedTotal = 0;
    for (let i = 0; i < this.cellCount; i++) {
      if (this.cells[i]) occupiedTotal++;
    }
    const dirtCapacityAfter = this.cellCount - normalized.length;
    const enoughSpace = occupiedTotal <= dirtCapacityAfter;

    const oldCount = this.getCurrentTunnelCount();
    const delta = normalized.length - oldCount;
    const cost = delta >= 0 ? delta * this.digCost : delta * this.sealRefund;

    if (!reachesAnchors) {
      return { ok: false, reason: "need_entry_to_exit", path: normalized, tileCount: normalized.length, cost, hasUnit: displacedCount > 0, relocateCount: displacedCount, hasShortcut: false, reachesBottom: false };
    }
    if (!enoughSpace) {
      return { ok: false, reason: "no_space_for_unit", path: normalized, tileCount: normalized.length, cost, hasUnit: true, relocateCount: displacedCount, hasShortcut: false, reachesBottom: true };
    }
    if (cost > 0 && this.coin < cost) {
      return { ok: false, reason: "no_coin", path: normalized, tileCount: normalized.length, cost, hasUnit: displacedCount > 0, relocateCount: displacedCount, hasShortcut: false, reachesBottom: true };
    }
    return { ok: true, reason: null, path: normalized, tileCount: normalized.length, cost, hasUnit: displacedCount > 0, relocateCount: displacedCount, hasShortcut: false, reachesBottom: true };
  }

  applyCustomPath(rawIndices) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") {
      if (this.audio) this.audio.playError();
      this.emitToast("전투 중에는 길 모양을 변경할 수 없습니다");
      return { ok: false, reason: "combat_locked" };
    }

    const check = this.previewCustomPath(rawIndices);
    if (!check.ok) {
      if (this.audio) this.audio.playError();
      if (check.reason === "need_entry_to_exit") {
        this.emitToast("침입구에서 여왕개미 방까지 이어 그려주세요!");
      } else if (check.reason === "no_space_for_unit") {
        this.emitToast("빈 흙벽이 부족해 개미를 옮길 수 없습니다");
      } else if (check.reason === "no_coin") {
        this.emitToast(`굴착 코인 부족 (추가 ${check.cost}🪙 필요)`);
      } else if (check.reason === "not_contiguous") {
        this.emitToast("끊기지 않게 인접한 칸으로 이어 그려주세요");
      }
      return { ok: false, reason: check.reason, needed: check.cost > 0 ? check.cost : 0 };
    }

    const path = check.path;
    const pathSet = new Set(path);

    // Collect any units sitting on the new tunnel path so we can auto-relocate them to optimal dirt tiles
    const displacedUnits = [];
    for (const idx of pathSet) {
      if (this.cells[idx]) {
        displacedUnits.push({ fromIdx: idx, cell: this.cells[idx] });
        this.cells[idx] = null;
        if (this.selectedCell === idx) this.selectedCell = -1;
      }
    }

    // Deduct or refund coin delta
    this.coin -= check.cost;
    if (check.cost > 0) this.dugCount += Math.round(check.cost / V2_TUNNEL_CONFIG.digCost);
    else if (check.cost < 0) this.sealedCount += Math.round(Math.abs(check.cost) / V2_TUNNEL_CONFIG.sealRefund);

    // Assign EXACT 2-way entry/exit dirs along the drawn stroke so adjacent bends NEVER shortcut!
    const dirsByIdx = new Map();
    for (let k = 0; k < path.length; k++) {
      const cur = path[k];
      const dList = [];
      if (k === 0) {
        dList.push("N");
      } else {
        const dPrev = this.getDirBetween(cur, path[k - 1]);
        if (dPrev) dList.push(dPrev);
      }
      if (k === path.length - 1) {
        dList.push("S");
      } else {
        const dNext = this.getDirBetween(cur, path[k + 1]);
        if (dNext && !dList.includes(dNext)) dList.push(dNext);
      }
      dirsByIdx.set(cur, dList);
    }

    const prevPathLen = this.pathValid ? this.pathLength : 0;
    const newlyDug = [];
    let oreGold = 0;
    let oreJelly = 0;
    for (let i = 0; i < this.cellCount; i++) {
      const tile = this.tiles[i];
      const wasDirt = tile.type === "dirt";
      if (pathSet.has(i)) {
        tile.type = "tunnel";
        tile.dirs = dirsByIdx.get(i) || ["N", "S"];
        if (wasDirt) newlyDug.push(i);
        if (tile.ore && !tile.oreClaimed) {
          tile.oreClaimed = true;
          if (tile.ore === "gold") {
            oreGold += V2_TUNNEL_CONFIG.oreGoldReward;
          } else if (tile.ore === "jelly") {
            oreJelly += V2_TUNNEL_CONFIG.oreJellyReward;
          }
        }
      } else {
        tile.type = "dirt";
        tile.dirs = null;
      }
    }
    this.selectedTunnelIdx = -1;
    if (newlyDug.length > 0) this.dugCount += newlyDug.length;

    if (oreGold > 0) this.coin += oreGold;
    if (oreJelly > 0) this.stone += oreJelly;

    this.recomputePath();

    // Auto-relocate displaced units (highest rarity first -> best maze-adjacent dirt tiles!)
    const relocatedCells = [];
    if (displacedUnits.length > 0) {
      displacedUnits.sort((a, b) => {
        const ra = (V2_UNITS[a.cell.unitId] && V2_RARITIES[V2_UNITS[a.cell.unitId].rarity] && V2_RARITIES[V2_UNITS[a.cell.unitId].rarity].order) || 0;
        const rb = (V2_UNITS[b.cell.unitId] && V2_RARITIES[V2_UNITS[b.cell.unitId].rarity] && V2_RARITIES[V2_UNITS[b.cell.unitId].rarity].order) || 0;
        return rb - ra;
      });
      for (const item of displacedUnits) {
        const dst = this.getBestEmptyDirtCell();
        if (dst >= 0) {
          item.cell.popAnim = 1.0;
          this.cells[dst] = item.cell;
          relocatedCells.push(dst);
          const dstPt = this.getCellCenter(dst);
          this.effects.push({ type: "ring", x: dstPt.x, y: dstPt.y, r: 8, maxR: 38, color: "#38bdf8", life: 0.34, maxLife: 0.34 });
        }
      }
    }

    this.recomputeAuras();

    const deltaPath = (this.pathValid && prevPathLen > 0) ? Math.max(0, this.pathLength - prevPathLen) : 0;
    const sampleStep = Math.max(1, Math.ceil(newlyDug.length / 4));
    for (let k = 0; k < newlyDug.length; k += sampleStep) {
      const pIdx = newlyDug[k];
      const pt = this.getCellCenter(pIdx);
      this.pushVfxEvent({
        kind: "tunnel_dig",
        x: pt.x,
        y: pt.y,
        radius: 34,
        life: 0.42,
        maxLife: 0.42,
        seed: (pIdx * 97 + (++this._vfxSeq) * 13) % 1000,
        deltaPath
      });
    }
    if (newlyDug.length > 0) {
      this.screenShake = Math.min(2.2, Math.max(this.screenShake, 1.6));
      if (deltaPath > 0) {
        const lastPt = this.getCellCenter(newlyDug[newlyDug.length - 1]);
        this.addFloatingText(
          lastPt.x,
          lastPt.y - 12,
          `📏 +${deltaPath}칸!`,
          deltaPath >= 3 ? "#FDE047" : "#A3E635",
          deltaPath >= 3 ? 17 : 15,
          { life: 0.75, maxLife: 0.75, scalePop: true, priority: true }
        );
      }
    }

    const costTxt = check.cost > 0 ? `-${check.cost}🪙` : (check.cost < 0 ? `+${Math.abs(check.cost)}🪙 환급` : "무료");
    const oreTxt = (oreGold > 0 || oreJelly > 0)
      ? ` · 광맥${oreGold > 0 ? ` +${oreGold}🪙` : ""}${oreJelly > 0 ? ` +${oreJelly}🍀` : ""}`
      : "";
    const relocTxt = relocatedCells.length > 0 ? ` · 개미 ${relocatedCells.length}칸 자동 배치` : "";
    this.emitToast(`🗺️ 새 개미굴 완성! 경로 ${this.pathLength}칸 (${costTxt}${oreTxt}${relocTxt})`);
    if (this.audio) {
      if (newlyDug.length > 0 && typeof this.audio.playDig === "function") this.audio.playDig(Math.min(8, newlyDug.length));
      else this.audio.playTap();
    }
    return {
      ok: true,
      entryIdx: this.entryIdx,
      exitIdx: this.exitIdx,
      pathLen: this.pathLength,
      cost: check.cost,
      oreGold,
      oreJelly,
      relocatedCount: relocatedCells.length,
      relocatedCells
    };
  }

  getLayoutPresets() {
    return (this.layout && Array.isArray(this.layout.presets)) ? this.layout.presets : V2_TUNNEL_PRESETS;
  }

  applyPresetPath(presetId) {
    const list = this.getLayoutPresets();
    const preset = list.find(p => p.id === presetId) || (presetId === "straight" ? list[0] : null);
    if (!preset) return { ok: false, reason: "unknown_preset" };
    const indices = preset.coords.map(([col, row]) => row * this.gridCols + col);
    return this.applyCustomPath(indices);
  }

  // ---- Board utilities (Dirt-only!) ----
  getEmptyDirtIndices() {
    const out = [];
    for (let i = 0; i < this.cellCount; i++) {
      if (this.tiles[i].type === "dirt" && !this.cells[i]) out.push(i);
    }
    return out;
  }

  getEmptyCellCount() {
    let c = 0;
    for (let i = 0; i < this.cellCount; i++) {
      if (this.tiles[i].type === "dirt" && !this.cells[i]) c++;
    }
    return c;
  }

  getBestEmptyDirtCell() {
    const cols = this.gridCols;
    const rows = this.gridRows;
    let bestIdx = -1;
    let bestScore = -Infinity;
    const dirs4 = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    const dirsDiag = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

    for (let i = 0; i < this.cellCount; i++) {
      if (this.tiles[i].type !== "dirt" || this.cells[i]) continue;
      const c = i % cols;
      const r = Math.floor(i / cols);
      let score = 0;
      for (let d = 0; d < 4; d++) {
        const nc = c + dirs4[d][0];
        const nr = r + dirs4[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (this._pathTileSet.has(nIdx)) score += 12;
        else if (this.tiles[nIdx].type === "tunnel") score += 4;
      }
      for (let d = 0; d < 4; d++) {
        const nc = c + dirsDiag[d][0];
        const nr = r + dirsDiag[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (this._pathTileSet.has(nIdx)) score += 3;
      }
      // Subtle tie-breaker favoring center of map
      const distCenter = Math.abs(c - 3) + Math.abs(r - 4);
      score -= distCenter * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  getFirstEmptyCell() {
    return this.getBestEmptyDirtCell();
  }

  getTotalUnitCount() {
    let n = 0;
    for (let i = 0; i < this.cellCount; i++) {
      if (this.cells[i]) n += this.cells[i].count;
    }
    return n;
  }

  getSummonCost() {
    const base = V2_CONFIG.summonBaseCost + V2_CONFIG.summonCostStep * this.summonCount;
    return Math.round(base * (this.mutSummonCostMul || 1.0));
  }

  getTutorialDigTargets() {
    // Returns up to 3 dirt tiles adjacent to current tunnel path (excluding row 0/last row) for Step 1 visual pulse
    const targets = [];
    const seen = new Set();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const pIdx of this._pathTileSet) {
      const pc = pIdx % this.gridCols;
      const pr = Math.floor(pIdx / this.gridCols);
      if (pr <= 1 || pr >= this.gridRows - 2) continue;
      for (const [dc, dr] of dirs) {
        const nc = pc + dc;
        const nr = pr + dr;
        if (nc < 1 || nc >= this.gridCols - 1 || nr < 1 || nr >= this.gridRows - 1) continue;
        const nIdx = nr * this.gridCols + nc;
        if (seen.has(nIdx)) continue;
        if (this.tiles[nIdx] && this.tiles[nIdx].type === "dirt" && !this.cells[nIdx]) {
          seen.add(nIdx);
          targets.push(nIdx);
          if (targets.length >= 3) return targets;
        }
      }
    }
    return targets;
  }

  getDeckUnitCost(unitId) {
    if (!Object.prototype.hasOwnProperty.call(V2_UNITS, unitId)) return null;
    const def = V2_UNITS[unitId];
    return (def && V2_DECK_COSTS[def.rarity]) || null;
  }

  getProbConfig() {
    return V2_SUMMON_PROB_LEVELS[Math.min(V2_SUMMON_PROB_LEVELS.length - 1, this.summonProbLv - 1)];
  }

  getNextProbConfig() {
    if (this.summonProbLv >= V2_SUMMON_PROB_LEVELS.length) return null;
    return V2_SUMMON_PROB_LEVELS[this.summonProbLv];
  }

  getUpgradeCost(type) {
    if (!Object.prototype.hasOwnProperty.call(V2_IN_MATCH_UPGRADES, type)) return null;
    const def = V2_IN_MATCH_UPGRADES[type];
    if (!def) return null;
    const lv = this.upgrades[type] || 0;
    if (lv >= def.maxLv) return null;
    return def.baseCost + lv * def.step;
  }

  placeUnit(unitId, preferredCell = -1, preferPreferredFirst = false) {
    if (!Object.prototype.hasOwnProperty.call(V2_UNITS, unitId)) return -1;
    const def = V2_UNITS[unitId];
    if (!def) return -1;
    const maxStack = V2_RARITIES[def.rarity].maxStack;

    // If caller explicitly targets a valid dirt cell, honor it first (empty or stackable identical unit)
    if (preferPreferredFirst && this.isDirtTile(preferredCell)) {
      const pc = this.cells[preferredCell];
      if (pc && pc.unitId === unitId && pc.count < maxStack) {
        pc.count += 1;
        pc.popAnim = 1.0;
        this.recomputeAuras();
        return preferredCell;
      }
      if (!pc) {
        this.cells[preferredCell] = {
          unitId,
          count: 1,
          atkCooldown: 0.15,
          hitCount: 0,
          attackAnim: 0,
          popAnim: 1.0,
          lastAngle: 0
        };
        this.recomputeAuras();
        return preferredCell;
      }
    }

    // Auto-stack onto an existing identical unit cell with room
    if (maxStack > 1) {
      for (let i = 0; i < this.cellCount; i++) {
        const c = this.cells[i];
        if (c && this.tiles[i].type === "dirt" && c.unitId === unitId && c.count < maxStack) {
          c.count += 1;
          c.popAnim = 1.0;
          this.recomputeAuras();
          return i;
        }
      }
    }

    // Else place in preferredCell (if empty dirt) or best tunnel-adjacent empty dirt cell
    const targetIdx = (this.isDirtTile(preferredCell) && !this.cells[preferredCell])
      ? preferredCell
      : this.getBestEmptyDirtCell();

    if (targetIdx < 0) return -1;

    this.cells[targetIdx] = {
      unitId,
      count: 1,
      atkCooldown: 0.15,
      hitCount: 0,
      attackAnim: 0,
      popAnim: 1.0,
      lastAngle: 0
    };
    this.recomputeAuras();
    return targetIdx;
  }

  // ---- Core Player Actions ----
  summon(preferredIdx = -1) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    const cost = this.getSummonCost();
    if (this.coin < cost) {
      if (this.audio) this.audio.playError();
      this.emitToast("코인이 부족합니다");
      return { ok: false, reason: "no_coin" };
    }
    if (this.getEmptyCellCount() <= 0) {
      if (this.audio) this.audio.playError();
      this.emitToast("빈 흙벽이 없습니다! 합체·판매·흙막기로 칸을 확보하세요");
      return { ok: false, reason: "board_full" };
    }

    this.coin -= cost;
    this.summonCount += 1;

    const prob = this.getProbConfig();
    const r = this.rng();
    let rarity = "common";
    const legP = prob.legendary || 0;
    if (r < legP) rarity = "legendary";
    else if (r < legP + prob.epic) rarity = "epic";
    else if (r < legP + prob.epic + prob.rare) rarity = "rare";

    let pool = V2_UNITS_BY_RARITY[rarity];
    let unitId = pool[Math.floor(this.rng() * pool.length)];

    // QUP-02: First-match onboarding soft guarantee (only when options.tutorialFirstMerge === true)
    if (this.tutorialFirstMerge && this.mergesCount === 0 && this.summonCount <= 3) {
      if (this.summonCount === 1) {
        if (rarity !== "common") {
          rarity = "common";
          pool = V2_UNITS_BY_RARITY.common;
          unitId = pool[Math.floor(this.rng() * pool.length)];
        }
        this._tutFirstCommonId = unitId;
      } else if (this._tutFirstCommonId && this._tutGuaranteedCount < 2) {
        rarity = "common";
        unitId = this._tutFirstCommonId;
        this._tutGuaranteedCount += 1;
      }
    }
    const hasPreferred = this.isDirtTile(preferredIdx) &&
      (!this.cells[preferredIdx] ||
        (this.cells[preferredIdx].unitId === unitId &&
         this.cells[preferredIdx].count < V2_RARITIES[rarity].maxStack));
    const cellIdx = this.placeUnit(unitId, hasPreferred ? preferredIdx : -1, hasPreferred);

    const def = V2_UNITS[unitId];
    if (this.audio) this.audio.playSummon(rarity);
    if (cellIdx >= 0) {
      const pt = this.getCellCenter(cellIdx);
      const isHigh = rarity === "epic" || rarity === "legendary";
      this.addFloatingText(pt.x, pt.y - 24, `${def.name}!`, V2_RARITIES[rarity].color, isHigh ? 15 : 12);
    }
    this.checkMatchQuests();
    return { ok: true, unitId, rarity, cellIdx, cost };
  }

  // Direct Deck Build placement (tunnel_deck mode)
  placeDeckUnit(unitId, preferredIdx = -1) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (!Object.prototype.hasOwnProperty.call(V2_UNITS, unitId)) {
      return { ok: false, reason: "invalid_unit" };
    }
    const def = V2_UNITS[unitId];
    if (!def || def.rarity === "mythic") {
      return { ok: false, reason: "mythic_must_combine" };
    }
    if (!this.isUnitUnlocked(unitId)) {
      if (this.audio) this.audio.playError();
      this.emitToast("아직 해금되지 않은 개미입니다");
      return { ok: false, reason: "locked" };
    }
    const costDef = V2_DECK_COSTS[def.rarity];
    if (!costDef) return { ok: false, reason: "invalid_rarity" };

    if (this.coin < costDef.coin) {
      if (this.audio) this.audio.playError();
      this.emitToast("코인이 부족합니다");
      return { ok: false, reason: "no_coin" };
    }
    if (this.stone < costDef.stone) {
      if (this.audio) this.audio.playError();
      this.emitToast("행운석이 부족합니다");
      return { ok: false, reason: "no_stone" };
    }

    const maxStack = V2_RARITIES[def.rarity].maxStack;
    if (preferredIdx >= 0) {
      if (!this.isValidIdx(preferredIdx) || this.tiles[preferredIdx].type !== "dirt") {
        if (this.audio) this.audio.playError();
        this.emitToast("흙벽 칸에만 개미를 배치할 수 있습니다");
        return { ok: false, reason: "not_dirt" };
      }
      const existing = this.cells[preferredIdx];
      if (existing && (existing.unitId !== unitId || existing.count >= maxStack)) {
        if (this.audio) this.audio.playError();
        this.emitToast("이미 다른 개미가 있거나 최대 스택입니다");
        return { ok: false, reason: "cell_occupied" };
      }
    } else {
      let hasStackRoom = false;
      if (maxStack > 1) {
        for (let i = 0; i < this.cellCount; i++) {
          const c = this.cells[i];
          if (c && this.tiles[i].type === "dirt" && c.unitId === unitId && c.count < maxStack) {
            hasStackRoom = true;
            break;
          }
        }
      }
      if (!hasStackRoom && this.getEmptyCellCount() <= 0) {
        if (this.audio) this.audio.playError();
        this.emitToast("빈 흙벽이 없습니다! 합체·판매·흙막기로 칸을 확보하세요");
        return { ok: false, reason: "board_full" };
      }
    }

    this.coin -= costDef.coin;
    this.stone -= costDef.stone;
    const cellIdx = this.placeUnit(unitId, preferredIdx, preferredIdx >= 0);

    if (this.audio) this.audio.playSummon(def.rarity);
    if (cellIdx >= 0) {
      const pt = this.getCellCenter(cellIdx);
      const isHigh = def.rarity === "epic" || def.rarity === "legendary";
      this.addFloatingText(pt.x, pt.y - 24, `${def.name}!`, V2_RARITIES[def.rarity].color, isHigh ? 15 : 12);
    }
    this.checkMatchQuests();
    return { ok: true, unitId, rarity: def.rarity, cellIdx, costCoin: costDef.coin, costStone: costDef.stone };
  }

  gamble(tierId) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    const tier = V2_GAMBLE_TIERS.find(t => t.id === tierId);
    if (!tier) return { ok: false, reason: "invalid_tier" };
    if (this.stone < tier.costStone) {
      if (this.audio) this.audio.playError();
      this.emitToast("행운석이 부족합니다");
      return { ok: false, reason: "no_stone" };
    }
    if (this.getEmptyCellCount() <= 0) {
      if (this.audio) this.audio.playError();
      this.emitToast("빈 흙벽이 없습니다! 먼저 칸을 비우세요");
      return { ok: false, reason: "board_full" };
    }

    this.stone -= tier.costStone;
    const cloverMul = V2_TREASURES.lucky_clover.getMul(this.getTreasureLv("lucky_clover")) * (this.mutGambleRateMul || 1.0);
    const rate = Math.min(0.95, tier.baseRate * cloverMul);
    const r = this.rng();

    if (tier.id === "mythic") {
      if (r < rate) {
        const allMythics = V2_UNITS_BY_RARITY.mythic;
        const rolledId = allMythics[Math.floor(this.rng() * allMythics.length)];
        if (this.isUnitUnlocked(rolledId)) {
          const cellIdx = this.placeUnit(rolledId);
          this.mythicsBuilt += 1;
          const def = V2_UNITS[rolledId];
          this.triggerMythicEffect(def, cellIdx);
          this.checkMatchQuests();
          return { ok: true, outcome: "mythic", unitId: rolledId, cellIdx };
        } else {
          const epics = V2_UNITS_BY_RARITY.epic;
          const epicId = epics[Math.floor(this.rng() * epics.length)];
          const cellIdx = this.placeUnit(epicId);
          this.stone += 1;
          if (this.audio) this.audio.playSummon("epic");
          this.emitToast(`미해금 신화 → ${V2_UNITS[epicId].name} + 1🍀 환급!`);
          this.checkMatchQuests();
          return { ok: true, outcome: "locked_mythic_converted", unitId: epicId, cellIdx, refundStone: 1 };
        }
      }
      const legRate = Math.min(0.35, (tier.legendFallbackRate || 0) * cloverMul);
      if (r < rate + legRate) {
        const legs = V2_UNITS_BY_RARITY.legendary;
        const legId = legs[Math.floor(this.rng() * legs.length)];
        const cellIdx = this.placeUnit(legId);
        if (this.audio) this.audio.playSummon("epic");
        this.emitToast(`전설 획득: ${V2_UNITS[legId].name}!`);
        this.checkMatchQuests();
        return { ok: true, outcome: "legendary_fallback", unitId: legId, cellIdx };
      }
      const epicRate = Math.min(0.45, (tier.epicFallbackRate || 0) * cloverMul);
      if (r < rate + legRate + epicRate) {
        const epics = V2_UNITS_BY_RARITY.epic;
        const epicId = epics[Math.floor(this.rng() * epics.length)];
        const cellIdx = this.placeUnit(epicId);
        if (this.audio) this.audio.playSummon("epic");
        this.emitToast(`영웅 획득: ${V2_UNITS[epicId].name}!`);
        this.checkMatchQuests();
        return { ok: true, outcome: "epic_fallback", unitId: epicId, cellIdx };
      }
    } else if (r < rate) {
      const pool = V2_UNITS_BY_RARITY[tier.targetRarity];
      const unitId = pool[Math.floor(this.rng() * pool.length)];
      const cellIdx = this.placeUnit(unitId);
      if (this.audio) this.audio.playSummon(tier.targetRarity);
      this.emitToast(`행운소환 성공! ${V2_UNITS[unitId].name}`);
      this.checkMatchQuests();
      return { ok: true, outcome: "success", unitId, cellIdx };
    }

    this.coin += tier.failCoin;
    if (this.audio) this.audio.playError();
    this.emitToast(`아쉽네요! +${tier.failCoin}🪙 위로금`);
    return { ok: true, outcome: "fail", failCoin: tier.failCoin };
  }

  canMergeCell(idx) {
    if (!this.isValidIdx(idx)) return false;
    const cell = this.cells[idx];
    if (!cell || cell.count < 3) return false;
    const def = V2_UNITS[cell.unitId];
    return !!def && (def.rarity === "common" || def.rarity === "rare" || def.rarity === "epic");
  }

  mergeCell(idx) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (!this.canMergeCell(idx)) return { ok: false, reason: "cannot_merge" };

    const cell = this.cells[idx];
    const def = V2_UNITS[cell.unitId];
    const nextRarity = def.rarity === "common" ? "rare" : (def.rarity === "rare" ? "epic" : "legendary");

    this.cells[idx] = null;

    const pool = V2_UNITS_BY_RARITY[nextRarity];
    const nextUnitId = pool[Math.floor(this.rng() * pool.length)];
    const placedIdx = this.placeUnit(nextUnitId, idx, false);
    this.mergesCount += 1;

    const nextDef = V2_UNITS[nextUnitId];
    if (placedIdx >= 0 && this.cells[placedIdx]) {
      this.cells[placedIdx].spawnPop = 1.0;
      this.cells[placedIdx].spawnRarity = nextRarity;
    }
    const mergeMeta = {
      rare:      { color: "#38BDF8", accent: "#E0F2FE", life: 0.46, shake: 2.0 },
      epic:      { color: "#C084FC", accent: "#F5D0FE", life: 0.54, shake: 3.5 },
      legendary: { color: "#FACC15", accent: "#FEF9C3", life: 0.64, shake: 5.5 }
    }[nextRarity] || { color: "#38BDF8", accent: "#E0F2FE", life: 0.46, shake: 2.0 };
    if (this.audio) this.audio.playMerge(nextRarity);
    const pt = this.getCellCenter(placedIdx);
    this.pushVfxEvent({
      kind: "merge_burst",
      rarity: nextRarity,
      x: pt.x,
      y: pt.y,
      color: mergeMeta.color,
      accent: mergeMeta.accent,
      life: mergeMeta.life,
      maxLife: mergeMeta.life,
      seed: (placedIdx * 53 + (++this._vfxSeq) * 17) % 1000
    });
    this.screenShake = Math.min(12, Math.max(this.screenShake, mergeMeta.shake));
    this.addFloatingText(pt.x, pt.y - 26, `✨ ${nextDef.name} UP!`, mergeMeta.color, 15, { scalePop: true, priority: true });
    this.selectedCell = -1;
    this.checkMatchQuests();
    return { ok: true, unitId: nextUnitId, rarity: nextRarity, cellIdx: placedIdx };
  }

  getSellRefund(rarity) {
    if (this.mode === "tunnel_deck") {
      return V2_TUNNEL_DECK_SELL_REFUNDS[rarity] || { coin: 0, stone: 0 };
    }
    const rar = V2_RARITIES[rarity];
    return rar ? { coin: rar.sellCoin, stone: rar.sellStone } : { coin: 0, stone: 0 };
  }

  sellCell(idx) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (!this.isValidIdx(idx)) return { ok: false, reason: "invalid_index" };
    const cell = this.cells[idx];
    if (!cell) return { ok: false, reason: "empty" };
    const def = V2_UNITS[cell.unitId];
    const refund = this.getSellRefund(def.rarity);

    cell.count -= 1;
    if (cell.count <= 0) {
      this.cells[idx] = null;
      if (this.selectedCell === idx) this.selectedCell = -1;
    }

    if (refund.coin > 0) this.coin += refund.coin;
    if (refund.stone > 0) this.stone += refund.stone;
    this.recomputeAuras();

    const pt = this.getCellCenter(idx);
    const label = refund.coin > 0 ? `+${refund.coin}🪙` : `+${refund.stone}🍀`;
    this.addFloatingText(pt.x, pt.y - 18, label, refund.coin > 0 ? "#fde047" : "#4ade80", 13);
    if (this.audio) this.audio.playTap();
    return { ok: true, sellCoin: refund.coin, sellStone: refund.stone };
  }

  moveOrSwapCell(fromIdx, toIdx) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (!this.isValidIdx(fromIdx) || !this.isValidIdx(toIdx) || fromIdx === toIdx) {
      return { ok: false, reason: "invalid_indices" };
    }
    const src = this.cells[fromIdx];
    if (!src) return { ok: false, reason: "empty_source" };
    if (this.tiles[toIdx].type !== "dirt") {
      if (this.audio) this.audio.playError();
      this.emitToast("흙벽 칸으로만 이동할 수 있습니다");
      return { ok: false, reason: "not_dirt" };
    }
    const dst = this.cells[toIdx];

    if (!dst) {
      this.cells[toIdx] = src;
      this.cells[fromIdx] = null;
      this.movedCount += 1;
      this.recomputeAuras();
      if (this.audio) this.audio.playTap();
      return { ok: true, action: "move" };
    }

    if (dst.unitId === src.unitId) {
      const maxStack = V2_RARITIES[V2_UNITS[src.unitId].rarity].maxStack;
      if (dst.count < maxStack) {
        const move = Math.min(src.count, maxStack - dst.count);
        dst.count += move;
        dst.popAnim = 1.0;
        src.count -= move;
        if (src.count <= 0) this.cells[fromIdx] = null;
        this.movedCount += 1;
        this.recomputeAuras();
        if (this.audio) this.audio.playTap();
        return { ok: true, action: "consolidate", moved: move };
      }
    }

    this.cells[toIdx] = src;
    this.cells[fromIdx] = dst;
    this.movedCount += 1;
    this.recomputeAuras();
    if (this.audio) this.audio.playTap();
    return { ok: true, action: "swap" };
  }

  // ---- Mythic Recipes ----
  getMythicRecipeStatus(mythicId) {
    const def = V2_UNITS[mythicId];
    if (!def || def.rarity !== "mythic" || !Array.isArray(def.recipe)) {
      return { unlocked: false, canCraft: false, reason: "invalid", ingredients: [] };
    }
    const unlocked = this.isUnitUnlocked(mythicId);

    const simCounts = this.cells.map(c => (c ? c.count : 0));
    const chosenCells = [];
    const ingredients = [];
    let allPresent = true;

    for (const ingId of def.recipe) {
      let bestIdx = -1;
      let bestCount = Infinity;
      for (let i = 0; i < this.cellCount; i++) {
        if (this.cells[i] && this.cells[i].unitId === ingId && simCounts[i] > 0) {
          if (simCounts[i] < bestCount) {
            bestCount = simCounts[i];
            bestIdx = i;
          }
        }
      }
      if (bestIdx >= 0) {
        simCounts[bestIdx] -= 1;
        chosenCells.push({ cellIdx: bestIdx, unitId: ingId, rarityOrder: V2_RARITIES[V2_UNITS[ingId].rarity].order });
        ingredients.push({ id: ingId, have: true });
      } else {
        allPresent = false;
        ingredients.push({ id: ingId, have: false });
      }
    }

    if (!unlocked) {
      return { unlocked: false, canCraft: false, hasAllIngredients: allPresent, reason: "locked", ingredients, chosenCells };
    }
    if (!allPresent) {
      return { unlocked: true, canCraft: false, hasAllIngredients: false, reason: "missing_ingredients", ingredients, chosenCells };
    }

    const freedCells = chosenCells.filter(ch => simCounts[ch.cellIdx] === 0);
    const hasRoom = freedCells.length > 0 || this.getEmptyCellCount() > 0;
    if (!hasRoom) {
      return { unlocked: true, canCraft: false, hasAllIngredients: true, reason: "board_full", ingredients, chosenCells };
    }

    freedCells.sort((a, b) => b.rarityOrder - a.rarityOrder);
    const spawnIdx = freedCells.length > 0 ? freedCells[0].cellIdx : this.getBestEmptyDirtCell();

    return { unlocked: true, canCraft: true, hasAllIngredients: true, reason: "ok", ingredients, chosenCells, spawnIdx };
  }

  getCraftableMythicIds() {
    return V2_UNITS_BY_RARITY.mythic.filter(id => this.getMythicRecipeStatus(id).canCraft);
  }

  combineMythic(mythicId) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    const status = this.getMythicRecipeStatus(mythicId);
    if (!status.canCraft) {
      if (this.audio) this.audio.playError();
      if (status.reason === "board_full") this.emitToast("빈 흙벽이 1칸 필요합니다");
      else if (status.reason === "locked") this.emitToast("로비 [개미] 탭에서 먼저 해금하세요");
      else this.emitToast("재료 개미가 부족합니다");
      return { ok: false, reason: status.reason };
    }

    for (const ch of status.chosenCells) {
      const c = this.cells[ch.cellIdx];
      if (!c) continue;
      c.count -= 1;
      if (c.count <= 0) {
        this.cells[ch.cellIdx] = null;
      }
    }

    const placedIdx = this.placeUnit(mythicId, status.spawnIdx, true);
    this.mythicsBuilt += 1;
    this.selectedCell = -1;
    const def = V2_UNITS[mythicId];
    this.triggerMythicEffect(def, placedIdx);
    this.checkMatchQuests();
    return { ok: true, unitId: mythicId, cellIdx: placedIdx };
  }

  triggerMythicEffect(def, cellIdx) {
    this.slowMoTimer = 0.25;
    this.screenShake = Math.max(this.screenShake, 9.0);
    if (this.audio) this.audio.playMythic();
    if (cellIdx >= 0) {
      if (this.cells[cellIdx]) {
        this.cells[cellIdx].spawnPop = 1.0;
        this.cells[cellIdx].spawnRarity = "mythic";
      }
      const pt = this.getCellCenter(cellIdx);
      this.pushVfxEvent({
        kind: "merge_burst",
        rarity: "mythic",
        x: pt.x,
        y: pt.y,
        color: "#F97316",
        accent: "#FDE047",
        life: 0.78,
        maxLife: 0.78,
        seed: (cellIdx * 83 + (++this._vfxSeq) * 29) % 1000
      });
      this.addFloatingText(pt.x, pt.y - 32, `👑 ${def.name}!`, "#fde047", 17, { scalePop: true, priority: true });
    }
    if (this.callbacks.onMythicCutin) {
      this.callbacks.onMythicCutin(def);
    }
  }

  buyUpgrade(type) {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (!Object.prototype.hasOwnProperty.call(V2_IN_MATCH_UPGRADES, type)) return { ok: false, reason: "invalid_type" };
    const def = V2_IN_MATCH_UPGRADES[type];
    const cost = this.getUpgradeCost(type);
    if (!def || cost === null) return { ok: false, reason: "max_level" };

    if (def.currency === "coin") {
      if (this.coin < cost) {
        if (this.audio) this.audio.playError();
        this.emitToast("코인이 부족합니다");
        return { ok: false, reason: "no_coin" };
      }
      this.coin -= cost;
    } else {
      if (this.stone < cost) {
        if (this.audio) this.audio.playError();
        this.emitToast("행운석이 부족합니다");
        return { ok: false, reason: "no_stone" };
      }
      this.stone -= cost;
    }

    this.upgrades[type] += 1;
    if (this.audio) this.audio.playMerge();
    this.emitToast(`${def.name} Lv.${this.upgrades[type]}!`);
    return { ok: true, level: this.upgrades[type] };
  }

  buySummonProb() {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    const next = this.getNextProbConfig();
    if (!next) return { ok: false, reason: "max_level" };
    if (this.coin < next.cost) {
      if (this.audio) this.audio.playError();
      this.emitToast("코인이 부족합니다");
      return { ok: false, reason: "no_coin" };
    }
    this.coin -= next.cost;
    this.summonProbLv += 1;
    if (this.audio) this.audio.playMerge();
    this.emitToast(`소환 확률 Lv.${this.summonProbLv} 달성!`);
    return { ok: true, level: this.summonProbLv };
  }

  // ---- Aura & Unit Stat Calculation (All 30 Ant Passives + Dual Damage Types + Out-Game Spec-Up) ----
  recomputeAuras() {
    this._globalSpdBonus = 0;
    this._globalCritDmgBonus = 0;
    this._globalPhysBonus = 0;
    this._killGoldMul = 1;

    for (let i = 0; i < this.cellCount; i++) {
      this._auraCache[i] = { spd: 0, crit: 0, phys: 0, magic: 0 };
    }

    for (let i = 0; i < this.cellCount; i++) {
      const cell = this.cells[i];
      if (!cell) continue;
      const def = V2_UNITS[cell.unitId];
      const lv = this.getUnitLevel(cell.unitId);

      if (cell.unitId === "empress_arachne") {
        if (lv >= 6) this._globalSpdBonus += 0.18;
        if (lv >= 12) this._globalCritDmgBonus += 0.50;
      }
      if (cell.unitId === "royal_marshal" && lv >= 12) {
        this._globalPhysBonus = Math.max(this._globalPhysBonus, 0.12);
      }
      if (cell.unitId === "golden_emperor" && lv >= 12) {
        this._killGoldMul = Math.max(this._killGoldMul, 1.35);
      }

      let auraSpd = def.auraSpd || 0;
      let auraCrit = def.auraCrit || 0;
      let auraPhys = def.auraPhys || 0;
      let auraMagic = def.auraMagic || 0;
      if (cell.unitId === "honeypot_ant" && lv >= 6) auraSpd += 0.10;
      if (cell.unitId === "pheromone_guard" && lv >= 6) auraCrit += 0.12;
      if (cell.unitId === "shield_ant" && lv >= 6) auraPhys += 0.12;
      if (cell.unitId === "royal_marshal" && lv >= 6) auraPhys += 0.16;
      if (cell.unitId === "storm_caller" && lv >= 12) auraMagic += 0.18;

      if (auraSpd > 0 || auraCrit > 0 || auraPhys > 0 || auraMagic > 0) {
        const stackScale = 1 + (cell.count - 1) * 0.5;
        const cCol = i % this.gridCols;
        const cRow = Math.floor(i / this.gridCols);
        for (let dr = -1; dr <= 1; dr++) {
          const nr = cRow + dr;
          if (nr < 0 || nr >= this.gridRows) continue;
          for (let dc = -1; dc <= 1; dc++) {
            const nc = cCol + dc;
            if (nc < 0 || nc >= this.gridCols) continue;
            const j = nr * this.gridCols + nc;
            this._auraCache[j].spd += auraSpd * stackScale;
            this._auraCache[j].crit += auraCrit * stackScale;
            this._auraCache[j].phys += auraPhys * stackScale;
            this._auraCache[j].magic += auraMagic * stackScale;
          }
        }
      }
    }

    for (let i = 0; i < this.cellCount; i++) {
      this._auraCache[i].spd = Math.min(0.65, this._auraCache[i].spd);
      this._auraCache[i].crit = Math.min(0.45, this._auraCache[i].crit);
      this._auraCache[i].phys = Math.min(0.60, this._auraCache[i].phys);
      this._auraCache[i].magic = Math.min(0.60, this._auraCache[i].magic);
    }
  }

  computeUnitStats(unitId, cellIdx = 0) {
    const def = V2_UNITS[unitId];
    const lv = this.getUnitLevel(unitId);
    const aura = this._auraCache[cellIdx] || { spd: 0, crit: 0, phys: 0, magic: 0 };
    const dmgType = def.dmgType || "physical";

    const cardAtkMul = V2_PROGRESSION.cardAtkMultiplier(lv);
    const crownMul = V2_TREASURES.queen_crown.getMul(this.getTreasureLv("queen_crown"));
    const wingsMul = V2_TREASURES.swift_wings.getMul(this.getTreasureLv("swift_wings"));

    const typeUpgDef = V2_IN_MATCH_UPGRADES[dmgType];
    const typeUpgMul = 1 + (this.upgrades[dmgType] || 0) * (typeUpgDef ? typeUpgDef.atkPerLv : 0);
    const transcendDef = V2_IN_MATCH_UPGRADES.transcend;
    const transcendMul = (def.rarity === "legendary" || def.rarity === "mythic")
      ? (1 + (this.upgrades.transcend || 0) * (transcendDef ? transcendDef.atkPerLv : 0))
      : 1;
    const upgMul = typeUpgMul * transcendMul;

    const auraAtkMul = dmgType === "magic"
      ? (1 + (aura.magic || 0))
      : (1 + (aura.phys || 0) + (this._globalPhysBonus || 0));
    const coinScaleMul = def.coinScalePer100
      ? (1 + Math.min(def.coinScaleCap || 1.20, Math.floor(Math.max(0, this.coin) / 100) * def.coinScalePer100))
      : 1;

    const mutDmgMul = dmgType === "magic" ? (this.mutMagicDmgMul || 1.0) : (this.mutPhysDmgMul || 1.0);
    const mutSpdMul = (this.mutAllAspdMul || 1.0) * (dmgType === "magic" ? (this.mutMagicSpdMul || 1.0) : 1.0);
    let atk = def.atk * cardAtkMul * crownMul * upgMul * auraAtkMul * coinScaleMul * mutDmgMul;
    let spd = def.spd * wingsMul * (1 + aura.spd + this._globalSpdBonus) * mutSpdMul;
    let range = def.range;
    let critChance = (def.critChance || 0.08) + aura.crit;
    let critDmg = 1.65 + this._globalCritDmgBonus;
    let splash = def.splash || 0;
    let burnDps = (def.burnDps || 0) * cardAtkMul * crownMul * upgMul * auraAtkMul;
    let armorShred = def.armorShred || 0;
    let mresShred = def.mresShred || 0;
    let slowRate = def.slowRate || 0;
    let stunChance = def.stunChance || 0;
    let stunDur = def.stunDur || 0;
    let maxHpPct = def.maxHpPct || 0;
    let chainCount = def.chainCount || 0;
    let armorIgnore = def.armorIgnore || 0;
    let mresIgnore = def.mresIgnore || 0;
    let vulnRate = def.vulnRate || 0;
    let shockBonus = def.shockBonus || 0;
    let bossDmgBonus = def.bossDmgBonus || 0;

    if (unitId === "soldier_ant") {
      if (lv >= 6) critChance += 0.15;
      if (lv >= 12) atk *= 1.25;
    } else if (unitId === "fire_ant") {
      if (lv >= 6) burnDps *= 2.0;
      if (lv >= 12) spd *= 1.25;
    } else if (unitId === "acid_ant") {
      if (lv >= 6) mresShred += 0.08;
    } else if (unitId === "scout_ant") {
      if (lv >= 6) critDmg += 0.45;
      if (lv >= 12) { range += 35; critChance += 0.12; }
    } else if (unitId === "mud_ant") {
      if (lv >= 6) slowRate += 0.10;
    } else if (unitId === "leafcutter_ant") {
      if (lv >= 12) spd *= 1.30;
    } else if (unitId === "exploder_ant") {
      if (lv >= 6) splash *= 1.30;
    } else if (unitId === "hunter_ant") {
      if (lv >= 6) slowRate += 0.12;
    } else if (unitId === "ice_ant") {
      if (lv >= 6) slowRate += 0.10;
      if (lv >= 12) { stunChance += 0.12; stunDur = Math.max(stunDur, 0.8); }
    } else if (unitId === "shield_ant") {
      if (lv >= 12) { stunChance += 0.15; stunDur = Math.max(stunDur, 0.7); }
    } else if (unitId === "army_captain") {
      if (lv >= 6) stunChance += 0.12;
    } else if (unitId === "pyro_igniter") {
      if (lv >= 6) burnDps *= 1.80;
      if (lv >= 12) critChance += 0.20;
    } else if (unitId === "acid_sniper") {
      if (lv >= 6) critDmg += 0.60;
    } else if (unitId === "pheromone_guard") {
      if (lv >= 12) slowRate += 0.12;
    } else if (unitId === "thunder_ant") {
      if (lv >= 6) chainCount = 5;
      if (lv >= 12) shockBonus = Math.max(shockBonus, 0.20);
    } else if (unitId === "venom_ant") {
      if (lv >= 6) maxHpPct *= 1.50;
      if (lv >= 12) vulnRate = Math.max(vulnRate, 0.15);
    } else if (unitId === "warlord_ant") {
      if (lv >= 6) critDmg += 0.70;
      if (lv >= 12) bossDmgBonus += 0.45;
    } else if (unitId === "magma_ant") {
      if (lv >= 6) burnDps *= 1.80;
      if (lv >= 12) splash *= 1.30;
    } else if (unitId === "glacier_ant") {
      if (lv >= 6) stunChance += 0.14;
    } else if (unitId === "storm_caller") {
      if (lv >= 6) chainCount = 6;
    } else if (unitId === "alchemy_ant") {
      if (lv >= 6) { armorShred += 0.10; mresShred += 0.10; }
    } else if (unitId === "inferno_chimera") {
      if (lv >= 12) { mresIgnore = 0.55; maxHpPct *= 1.40; }
    } else if (unitId === "titanium_colossus") {
      if (lv >= 6) splash *= 1.35;
    } else if (unitId === "plasma_storm") {
      if (lv >= 6) chainCount = 9;
      if (lv >= 12) shockBonus = 0.45;
    }

    return {
      dmgType,
      atk,
      spd: Math.min(8.5, spd),
      range,
      critChance: Math.min(0.95, critChance),
      critDmg,
      splash,
      burnDps,
      armorShred: Math.min(0.75, armorShred),
      mresShred: Math.min(0.75, mresShred),
      slowRate: Math.min(0.70, slowRate),
      stunChance: Math.min(0.75, stunChance),
      stunDur,
      maxHpPct,
      chainCount,
      armorIgnore,
      mresIgnore,
      vulnRate,
      shockBonus,
      bossDmgBonus,
      level: lv
    };
  }

  // ---- PREP -> COMBAT Wave Control ----
  startPrepWave() {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.phase !== "PREP") return { ok: false, reason: "already_combat" };
    if (this.wave >= this.diff.waves) return { ok: false, reason: "all_waves_done" };
    if (!this.pathValid || !this.computeBfsPath()) {
      if (this.audio) this.audio.playError();
      this.emitToast("🚫 입구에서 여왕방까지 길이 끊겨 있습니다! 칸 모양을 이어주세요");
      return { ok: false, reason: "path_disconnected" };
    }

    this.selectedTunnelIdx = -1;
    // QUP-01: Daily Challenge attempt is deducted ONLY on W1 combat start (free to inspect PREP maze!)
    if (this.isDailyChallenge && !this.dailyAttemptConsumed && this.wave === 0) {
      this.dailyAttemptConsumed = true;
      if (this.save && typeof V2Storage !== "undefined" && typeof V2Storage.recordDailyChallengeAttempt === "function") {
        V2Storage.recordDailyChallengeAttempt(this.save, this.dailySpec ? this.dailySpec.dateKey : undefined);
      }
      if (typeof this.callbacks.onDailyAttemptConsumed === "function") {
        this.callbacks.onDailyAttemptConsumed();
      }
    }
    this.phase = "COMBAT";
    this.startNextWave();
    if (this.callbacks.onPhaseChange) {
      this.callbacks.onPhaseChange("COMBAT", this.wave);
    }
    return { ok: true, wave: this.wave };
  }

  startNextWave() {
    if (this.wave >= this.diff.waves) return;

    this.wave += 1;
    const bossInt = this.mutBossInterval || 10;
    const isBossWave = (this.wave % bossInt === 0);
    const isMiniBoss = isBossWave && (this.wave % 10 !== 0);
    const baseHp = 68 * this.diff.hpMul * Math.pow(this.diff.growth, this.wave - 1) * (this.mutEnemyHpMul || 1.0);
    const baseArmor = Math.min(0.45, Math.max(0, (this.wave - 5) * 0.012));
    const speedBase = (56 + Math.min(34, this.wave * 0.85)) * (this.mutEnemySpdMul || 1.0);

    this.spawnQueue = [];
    this.spawnCooldown = 0;

    if (isBossWave) {
      const bossInfo = this.getUpcomingBossInfo();
      const baseName = (bossInfo && bossInfo.name) || V2_BOSS_NAMES[Math.min(V2_BOSS_NAMES.length - 1, Math.max(0, Math.ceil(this.wave / 10) - 1))];
      const bossName = isMiniBoss ? `선봉 ${baseName}` : baseName;
      const weakness = (bossInfo && bossInfo.weakness) || "physical";
      const bossArmor = weakness === "magic"
        ? Math.min(0.55, baseArmor + 0.16)
        : Math.max(0.03, baseArmor * 0.35);
      const bossMres = weakness === "magic"
        ? Math.max(0.03, baseArmor * 0.35)
        : Math.min(0.55, baseArmor + 0.16);
      this.bossWeakness = weakness;
      const bossHpMul = isMiniBoss ? 36 * 0.65 : 36;
      this.spawnQueue.push({
        type: "boss",
        name: bossName,
        hp: Math.round(baseHp * bossHpMul),
        armor: bossArmor,
        mres: bossMres,
        weakness,
        speed: (50 + Math.min(16, this.wave * 0.32)) * (this.mutEnemySpdMul || 1.0),
        radius: isMiniBoss ? 17 : 20,
        rewardCoin: isMiniBoss ? 80 : 120,
        color: "#dc2626",
        delay: 0
      });
      for (let i = 0; i < 10; i++) {
        this.spawnQueue.push({
          type: "fast",
          name: "호위 진딧물",
          hp: Math.round(baseHp * 0.90),
          armor: baseArmor * 0.4,
          mres: Math.min(0.55, baseArmor + 0.18),
          speed: speedBase * 1.15,
          radius: 9,
          rewardCoin: 2,
          color: "#fb923c",
          delay: 0.55
        });
      }
      this.bossActive = true;
      this.bossMaxTimer = 0;
      this.bossTimer = 0;
      this.screenShake = Math.max(this.screenShake, 6);
      if (this.audio) this.audio.playBossAlert();
      if (this.callbacks.onBossAlert) this.callbacks.onBossAlert(bossName, false, 0, weakness);
      else this.emitToast(`⚠️ BOSS 출현! ${bossName} (${weakness === "magic" ? "🔮 마법 취약" : "⚔️ 물리 취약"} · 여왕개미 방어!)`);
    } else {
      const count = Math.min(54, Math.round((20 + Math.floor(this.wave * 0.45)) * (this.mutSpawnCountMul || 1.0)));
      const isArmoredWave = (this.wave % 4 === 0);
      const isFastWave = (this.wave % 3 === 0 && !isArmoredWave);
      for (let i = 0; i < count; i++) {
        const type = isArmoredWave ? "armored" : (isFastWave ? "fast" : "normal");
        const hpMul = type === "armored" ? 1.32 : (type === "fast" ? 0.78 : 1.0);
        const spdMul = type === "armored" ? 0.82 : (type === "fast" ? 1.24 : 1.0);
        this.spawnQueue.push({
          type,
          hp: Math.round(baseHp * hpMul),
          armor: type === "armored" ? Math.min(0.55, baseArmor + 0.16) : (type === "fast" ? baseArmor * 0.4 : baseArmor),
          mres: type === "fast" ? Math.min(0.55, baseArmor + 0.18) : (type === "armored" ? baseArmor * 0.4 : baseArmor * 0.8),
          speed: speedBase * spdMul,
          radius: type === "armored" ? 12 : (type === "fast" ? 9 : 10),
          rewardCoin: 2 + (this.wave >= 20 ? 1 : 0),
          color: type === "armored" ? "#64748b" : (type === "fast" ? "#facc15" : "#a3e635"),
          delay: 0.35
        });
      }
      if (this.wave % 10 === 1 && this.wave <= this.diff.waves) {
        const nextBoss = this.getUpcomingBossInfo();
        if (nextBoss && this.callbacks.onBossIntel) this.callbacks.onBossIntel(nextBoss);
      }
    }
  }

  onWaveEnd() {
    this._goldRainWaveCoins = 0;
    let bonusCoin = 24 + this.wave * 3;

    for (let i = 0; i < this.cellCount; i++) {
      const cell = this.cells[i];
      if (!cell) continue;
      const def = V2_UNITS[cell.unitId];
      const lv = this.getUnitLevel(cell.unitId);
      if (def.coinPerWave) {
        let perUnit = def.coinPerWave;
        if ((cell.unitId === "worker_ant" || cell.unitId === "alchemy_ant") && lv >= 6) perUnit = Math.round(perUnit * 1.5);
        if (cell.unitId === "honeypot_ant" && lv >= 12) perUnit += 14;
        bonusCoin += perUnit * cell.count;
      }
      if (cell.unitId === "golden_emperor" && lv >= 6) {
        if (this.rng() < 0.50) {
          this.stone += 1;
          const pt = this.getCellCenter(i);
          this.addFloatingText(pt.x, pt.y - 26, "+1🍀", "#4ade80", 13);
        }
      }
    }

    const potLv = this.getTreasureLv("golden_pot");
    if (potLv > 0) {
      const rate = V2_TREASURES.golden_pot.getRate(potLv);
      const cap = V2_TREASURES.golden_pot.getCap(potLv);
      const interest = Math.min(cap, Math.floor(this.coin * rate));
      bonusCoin += interest;
    }

    // Maze Length Defense Bonus: rewarded ONLY when surviving & clearing a combat wave (zero pre-wave farming exploit!)
    const baseLen = this.basePathLength || this.gridRows;
    const rawMazeBonus = Math.min(35, Math.max(0, Math.floor((this.pathLength - baseLen) * 1.5)));
    const mazeBonus = Math.round(rawMazeBonus * (this.mazeBonusMul || 1.0));
    bonusCoin = Math.round(bonusCoin * (this.mutCoinGainMul || 1.0)) + mazeBonus;

    this.coin += bonusCoin;
    if (this.audio && typeof this.audio.playCoin === "function") this.audio.playCoin();
    const mazeTag = mazeBonus > 0 ? ` (미로+${mazeBonus})` : "";
    this.addFloatingText(270, 96, `W${this.wave} 클리어! +${bonusCoin}🪙${mazeTag}`, "#fde047", 14, { priority: true });

    if (this.mutWaveClearStone > 0) {
      this.stone += this.mutWaveClearStone;
      this.addFloatingText(270, 118, `🍀 +${this.mutWaveClearStone}`, "#4ade80", 13);
    }
    if (this.wave % 5 === 0 && this.wave % 10 !== 0) {
      this.stone += 1;
      this.addFloatingText(270, 122, `W${this.wave} 보너스 +1🍀`, "#4ade80", 14);
    }
  }

  spawnEnemyFromSpec(spec) {
    const pt = this.getPathPoint(0);
    const enemy = {
      id: this.nextEnemyId++,
      type: spec.type,
      name: spec.name || "",
      isBoss: spec.type === "boss",
      hp: spec.hp,
      maxHp: spec.hp,
      armor: spec.armor || 0,
      mres: spec.mres || 0,
      weakness: spec.weakness || null,
      speed: spec.speed,
      radius: spec.radius,
      rewardCoin: spec.rewardCoin,
      color: spec.color,
      dist: 0,
      totalDist: 0,
      x: pt.x,
      y: pt.y,
      angle: pt.angle,
      slowRate: 0,
      slowTimer: 0,
      stunTimer: 0,
      shredRate: 0,
      shredTimer: 0,
      mresShredRate: 0,
      mresShredTimer: 0,
      vulnRate: 0,
      vulnTimer: 0,
      burnDps: 0,
      burnTimer: 0,
      burnSource: null,
      shockBonus: 0,
      shockTimer: 0,
      hitFlash: 0,
      dead: false
    };
    this.enemies.push(enemy);
    if (enemy.isBoss) {
      this.bossRef = enemy;
    }
    return enemy;
  }

  // ---- Main Simulation Tick ----
  update(rawDt) {
    if (this.state !== "PLAYING") return;

    const clamped = Math.min(0.05, Math.max(0, Number.isFinite(rawDt) ? rawDt : 0));
    if (clamped <= 0) return;

    let timeScale = this.speed;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - clamped);
      timeScale *= 0.25;
    }
    const dt = clamped * timeScale;
    this.elapsed += dt;
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - clamped * 28);
    }
    if (this.queenHitFlash > 0) {
      this.queenHitFlash = Math.max(0, this.queenHitFlash - clamped * 3.5);
    }
    if (this.queenReviveBounce > 0) {
      this.queenReviveBounce = Math.max(0, this.queenReviveBounce - clamped);
    }

    if (this.phase === "COMBAT") {
      // 1. Tunnel Maze TD has NO boss time-limit — boss marches through the carved maze to the Queen!
      // 2. Process spawn queue
      if (this.spawnQueue.length > 0) {
        this.spawnCooldown -= dt;
        while (this.spawnQueue.length > 0 && this.spawnCooldown <= 0) {
          const spec = this.spawnQueue.shift();
          this.spawnEnemyFromSpec(spec);
          if (this.state !== "PLAYING") return;
          this.spawnCooldown += spec.delay || 0.4;
        }
      }

      // 3. Update enemies (march along BFS tunnel path -> Queen's chamber!)
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - clamped * 6);
        if (e.slowTimer > 0) { e.slowTimer -= dt; if (e.slowTimer <= 0) e.slowRate = 0; }
        if (e.shredTimer > 0) { e.shredTimer -= dt; if (e.shredTimer <= 0) e.shredRate = 0; }
        if (e.mresShredTimer > 0) { e.mresShredTimer -= dt; if (e.mresShredTimer <= 0) e.mresShredRate = 0; }
        if (e.vulnTimer > 0) { e.vulnTimer -= dt; if (e.vulnTimer <= 0) e.vulnRate = 0; }
        if (e.shockTimer > 0) { e.shockTimer = Math.max(0, e.shockTimer - dt); if (e.shockTimer <= 0) e.shockBonus = 0; }

        if (e.burnTimer > 0 && e.burnDps > 0) {
          e.burnTimer -= dt;
          this.applyRawDamage(e, e.burnDps * dt, e.burnSource || "fire_ant", false, 0.5, 0, false, "magic");
          if (e.dead) continue;
        }

        if (e.stunTimer > 0) {
          e.stunTimer -= dt;
        } else {
          const effSpeed = e.speed * (1 - e.slowRate);
          const step = effSpeed * dt;
          e.dist += step;
          e.totalDist += step;

          if (!Number.isFinite(e.dist) || e.dist >= this.totalPathPx) {
            e.dead = true;
            const leakDmg = e.isBoss ? V2_TUNNEL_CONFIG.bossLeakDmg : V2_TUNNEL_CONFIG.normalLeakDmg;
            this.queenHp = Math.max(0, this.queenHp - leakDmg);
            this.queenHitFlash = 1.0;
            this.screenShake = Math.max(this.screenShake, 8);
            const qx = this.gridOriginX + (this.exitCol + 0.5) * this.tileW;
            this.addFloatingText(qx, 592, `-${leakDmg}❤️`, "#ef4444", e.isBoss ? 18 : 14);
            if (e.isBoss) {
              this.bossActive = false;
              this.bossRef = null;
              this.bossWeakness = null;
            }
            if (this.audio) {
              if (typeof this.audio.playQueenHit === "function") this.audio.playQueenHit();
              else this.audio.playError();
            }
            if (this.queenHp <= 0) {
              this.finishBattle(false, "queen_fallen");
              return;
            }
            continue;
          }

          const pt = this.getPathPoint(e.dist);
          e.x = pt.x;
          e.y = pt.y;
          e.angle = pt.angle;
        }
      }

      // 4. Units attack
      this.updateUnits(dt, clamped);

      // 5. Update projectiles
      this.updateProjectiles(dt);

      // 6. Compact dead enemies
      if (this.enemies.some(e => e.dead)) {
        this.enemies = this.enemies.filter(e => !e.dead);
      }

      // 7. Wave completion check -> VICTORY or transition back to PREP
      if (this.state === "PLAYING" && this.spawnQueue.length === 0 && this.enemies.length === 0) {
        if (this.wave >= this.diff.waves) {
          this.finishBattle(true, "cleared");
          return;
        } else {
          this.phase = "PREP";
          this.projectiles = [];
          try {
            this.onWaveEnd();
          } catch (err) {
            if (typeof console !== "undefined" && console.error) console.error("[V2TunnelBattle.onWaveEnd]", err);
          }
          if (this.callbacks.onPhaseChange) {
            this.callbacks.onPhaseChange("PREP", this.wave);
          }
        }
      }
    } else {
      // PREP phase: decay unit pop/attack animations smoothly
      for (let i = 0; i < this.cellCount; i++) {
        const c = this.cells[i];
        if (!c) continue;
        if (c.attackAnim > 0) c.attackAnim = Math.max(0, c.attackAnim - clamped * 5);
        if (c.popAnim > 0) c.popAnim = Math.max(0, c.popAnim - clamped * 4);
        if (c.spawnPop > 0) c.spawnPop = Math.max(0, c.spawnPop - clamped * 2.3);
      }
    }

    // 8. Update visual effects, signature VFX & floating texts
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= clamped;
      if (fx.life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.vfxEvents.length - 1; i >= 0; i--) {
      const ev = this.vfxEvents[i];
      ev.life -= clamped;
      if (ev.life <= 0) this.vfxEvents.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= clamped;
      ft.y -= clamped * 28;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  updateUnits(dt, visualDt) {
    if (this.enemies.length === 0) {
      for (let i = 0; i < this.cellCount; i++) {
        const c = this.cells[i];
        if (!c) continue;
        if (c.attackAnim > 0) c.attackAnim = Math.max(0, c.attackAnim - visualDt * 5);
        if (c.popAnim > 0) c.popAnim = Math.max(0, c.popAnim - visualDt * 4);
        if (c.spawnPop > 0) c.spawnPop = Math.max(0, c.spawnPop - visualDt * 2.3);
      }
      return;
    }

    for (let i = 0; i < this.cellCount; i++) {
      const cell = this.cells[i];
      if (!cell) continue;
      if (cell.attackAnim > 0) cell.attackAnim = Math.max(0, cell.attackAnim - visualDt * 5);
      if (cell.popAnim > 0) cell.popAnim = Math.max(0, cell.popAnim - visualDt * 4);
      if (cell.spawnPop > 0) cell.spawnPop = Math.max(0, cell.spawnPop - visualDt * 2.3);

      const stats = this.computeUnitStats(cell.unitId, i);
      cell.atkCooldown -= dt * cell.count;
      let shots = 0;
      while (cell.atkCooldown <= 0 && shots < 4) {
        const pt = this.getCellCenter(i);
        const target = this.findTarget(pt.x, pt.y, stats.range);
        if (!target) {
          cell.atkCooldown = 0.08;
          break;
        }
        cell.atkCooldown += (1 / stats.spd);
        cell.hitCount += 1;
        cell.attackAnim = 1.0;
        cell.lastAngle = Math.atan2(target.y - pt.y, target.x - pt.x);
        this.fireAttack(cell, i, pt, target, stats);
        shots++;
      }
    }
  }

  findTarget(x, y, range) {
    const r2 = range * range;
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= r2) {
        const score = e.totalDist + (e.isBoss ? 500 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = e;
        }
      }
    }
    return best;
  }

  fireAttack(cell, cellIdx, pt, target, stats) {
    const def = V2_UNITS[cell.unitId];

    if (cell.unitId === "worker_ant" && stats.level >= 12 && this.rng() < 0.15) {
      this.coin += 2;
      this.addFloatingText(pt.x, pt.y - 20, "+2🪙", "#fde047", 11);
    }

    if (stats.chainCount > 0) {
      this.fireChainLightning(cell, pt, target, stats, def);
      return;
    }

    let dmgMul = 1.0;
    let meteorDouble = false;
    let sigUnitId = null;
    if (cell.unitId === "leafcutter_ant" && stats.level >= 6 && cell.hitCount % 3 === 0) {
      dmgMul = 1.80;
    }
    if (cell.unitId === "inferno_chimera" && stats.level >= 6 && cell.hitCount % 4 === 0) {
      meteorDouble = true;
    }
    if (typeof V2_MYTHIC_SIGNATURES !== "undefined") {
      const sig = V2_MYTHIC_SIGNATURES[cell.unitId];
      if (sig && cell.hitCount % sig.every === 0) {
        sigUnitId = cell.unitId;
      }
    }

    this.projectiles.push({
      x: pt.x,
      y: pt.y,
      target,
      tx: target.x,
      ty: target.y,
      speed: cell.unitId === "acid_sniper" ? 680 : 460,
      color: def.color,
      accent: def.accent,
      radius: def.rarity === "mythic" ? 6 : (def.rarity === "legendary" ? 5.5 : (def.rarity === "epic" ? 5 : 4)),
      unitId: cell.unitId,
      stats,
      dmgMul,
      meteorDouble,
      sigUnitId
    });
  }

  fireChainLightning(cell, pt, firstTarget, stats, def) {
    const sig = typeof V2_MYTHIC_SIGNATURES !== "undefined" ? V2_MYTHIC_SIGNATURES[cell.unitId] : null;
    const isSig = !!(sig && cell.hitCount % sig.every === 0);
    if (isSig) {
      this.triggerSignatureVfx(cell.unitId, firstTarget.x, firstTarget.y);
    }

    const hitSet = new Set();
    let cur = firstTarget;
    let prevX = pt.x;
    let prevY = pt.y;
    const segments = [];

    for (let hop = 0; hop < stats.chainCount && cur; hop++) {
      hitSet.add(cur.id);
      segments.push({ x1: prevX, y1: prevY, x2: cur.x, y2: cur.y });
      const hopMul = Math.pow(0.90, hop);
      this.resolveHitOnEnemy(cur, cell.unitId, stats, hopMul, false);
      prevX = cur.x;
      prevY = cur.y;

      let next = null;
      let bestD2 = 155 * 155;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead || hitSet.has(e.id)) continue;
        const d2 = (e.x - prevX) ** 2 + (e.y - prevY) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          next = e;
        }
      }
      cur = next;
    }

    this.effects.push({ type: "lightning", segments, color: def.color, life: 0.16, maxLife: 0.16 });
    if (this.audio) this.audio.playHit(false);
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.target && !p.target.dead) {
        p.tx = p.target.x;
        p.ty = p.target.y;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (dist <= step + 8) {
        this.onProjectileImpact(p);
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }
  }

  onProjectileImpact(p) {
    const { stats, unitId, dmgMul, meteorDouble } = p;
    const hitOnce = (mul, radiusMul = 1.0) => {
      if (stats.splash > 0) {
        const r = stats.splash * radiusMul;
        const r2 = r * r;
        this.effects.push({ type: "ring", x: p.tx, y: p.ty, r: 6, maxR: r, color: p.color, life: 0.24, maxLife: 0.24 });
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (e.dead) continue;
          const dx = e.x - p.tx;
          const dy = e.y - p.ty;
          if (dx * dx + dy * dy <= r2) {
            this.resolveHitOnEnemy(e, unitId, stats, mul, true);
          }
        }
      } else if (p.target && !p.target.dead) {
        this.resolveHitOnEnemy(p.target, unitId, stats, mul, false);
      }
    };

    hitOnce(dmgMul, 1.0);
    if (meteorDouble) hitOnce(0.85, 1.15);
    if (unitId === "atomic_bomber" && stats.level >= 6) hitOnce(0.50, 0.85);
    if (p.sigUnitId) this.triggerSignatureVfx(p.sigUnitId, p.tx, p.ty);
  }

  pushVfxEvent(ev) {
    if (!ev || !Number.isFinite(ev.x) || !Number.isFinite(ev.y)) return;
    const isProtected = (k) => k === "revive_queen" || k === "boss_kill" || k === "merge_burst";
    while (this.vfxEvents.length >= 32) {
      const dropIdx = this.vfxEvents.findIndex((item) => !isProtected(item.kind));
      this.vfxEvents.splice(dropIdx >= 0 ? dropIdx : 0, 1);
    }
    this.vfxEvents.push(ev);
  }

  triggerSignatureVfx(unitId, x, y) {
    if (typeof V2_MYTHIC_SIGNATURES === "undefined") return;
    const sig = V2_MYTHIC_SIGNATURES[unitId];
    if (!sig) return;
    this.pushVfxEvent({
      kind: sig.kind,
      x,
      y,
      radius: sig.radius,
      color: sig.color,
      accent: sig.accent,
      life: sig.life,
      maxLife: sig.life,
      label: sig.label
    });
    this.screenShake = Math.min(12, Math.max(this.screenShake, sig.shake));
    if (sig.bonusCoin && sig.bonusCoin > 0) {
      const cap = sig.waveCoinCap || 24;
      if (this._goldRainWaveCoins < cap) {
        const gain = Math.min(sig.bonusCoin, cap - this._goldRainWaveCoins);
        this._goldRainWaveCoins += gain;
        this.coin += gain;
        if (this.floatingTexts.length < 24) {
          this.addFloatingText(x, y - 20, `+${gain}🪙`, "#fde047", 12);
        }
      }
    }
  }

  resolveHitOnEnemy(e, unitId, stats, dmgMul, isSplash) {
    if (e.dead) return;
    let dmg = stats.atk * dmgMul;

    if (stats.maxHpPct > 0) {
      const cap = e.isBoss ? stats.atk * 5.0 : stats.atk * 2.5;
      dmg += Math.min(cap, e.maxHp * stats.maxHpPct);
    }

    if (e.isBoss && stats.bossDmgBonus > 0) {
      dmg *= (1 + stats.bossDmgBonus);
    }

    if (unitId === "acid_ant" && stats.level >= 12 && e.mresShredRate > 0) dmg *= 1.25;
    if (unitId === "mud_ant" && stats.level >= 12 && e.slowRate > 0) dmg *= 1.25;
    if (unitId === "hunter_ant" && stats.level >= 12 && e.slowRate > 0) dmg *= 1.30;
    if (unitId === "army_captain" && stats.level >= 12 && e.stunTimer > 0) dmg *= 1.40;
    if (unitId === "acid_sniper" && stats.level >= 12 && e.isBoss) dmg *= 1.40;
    if (unitId === "glacier_ant" && stats.level >= 12 && (e.slowRate > 0 || e.stunTimer > 0)) dmg *= 1.35;
    if (unitId === "titanium_colossus" && stats.level >= 12 && e.stunTimer > 0) dmg *= 1.55;
    if (unitId === "atomic_bomber" && stats.level >= 12 && e.isBoss) dmg *= 1.45;

    const isCrit = this.rng() < stats.critChance;
    if (isCrit) dmg *= stats.critDmg;

    if (stats.armorShred > 0) {
      e.shredRate = Math.max(e.shredRate, stats.armorShred);
      e.shredTimer = 4.0;
    }
    if (stats.mresShred > 0) {
      e.mresShredRate = Math.max(e.mresShredRate, stats.mresShred);
      e.mresShredTimer = 4.0;
    }
    if (stats.vulnRate > 0) {
      e.vulnRate = Math.max(e.vulnRate, stats.vulnRate);
      e.vulnTimer = 3.5;
    }
    if (stats.shockBonus > 0) {
      e.shockBonus = Math.max(e.shockBonus, stats.shockBonus);
      e.shockTimer = Math.max(e.shockTimer, unitId === "thunder_ant" ? 2.0 : 3.0);
    }
    if (stats.slowRate > 0) {
      e.slowRate = Math.max(e.slowRate, stats.slowRate);
      e.slowTimer = 2.5;
    }
    if (stats.burnDps > 0) {
      if (stats.burnDps >= e.burnDps) {
        e.burnDps = stats.burnDps;
        e.burnSource = unitId;
      }
      e.burnTimer = 3.0;
    }
    if (stats.stunChance > 0 && this.rng() < stats.stunChance) {
      const dur = e.isBoss ? stats.stunDur * 0.45 : stats.stunDur;
      e.stunTimer = Math.max(e.stunTimer, dur);
    }
    if (unitId === "exploder_ant" && stats.level >= 12 && isSplash) {
      const dur = e.isBoss ? 0.25 : 0.60;
      e.stunTimer = Math.max(e.stunTimer, dur);
    }

    const resIgnore = stats.dmgType === "magic" ? (stats.mresIgnore || 0) : (stats.armorIgnore || 0);
    this.applyRawDamage(e, dmg, unitId, isCrit, resIgnore, 1, true, stats.dmgType);
    if (this.audio) this.audio.playHit(isCrit);
  }

  applyRawDamage(e, rawDmg, unitId, isCrit, resIgnore = 0, minDmg = 1, flash = true, dmgType = null) {
    if (e.dead) return;
    const resolvedType = dmgType || (V2_UNITS[unitId] && V2_UNITS[unitId].dmgType) || "physical";
    const effRes = resolvedType === "magic"
      ? Math.max(0, (e.mres || 0) * (1 - (e.mresShredRate || 0)) * (1 - resIgnore))
      : Math.max(0, (e.armor || 0) * (1 - (e.shredRate || 0)) * (1 - resIgnore));

    let dmgMult = 1;
    if (e.vulnTimer > 0 && e.vulnRate > 0) dmgMult *= (1 + e.vulnRate);
    if (e.shockTimer > 0 && resolvedType === "magic") dmgMult *= (1 + (e.shockBonus || 0.25));
    const isWeaknessHit = !!(e.weakness && resolvedType === e.weakness);
    if (isWeaknessHit) dmgMult *= 1.25;

    const finalDmg = Math.max(minDmg, rawDmg * dmgMult * (1 - effRes));
    if (finalDmg <= 0) return;

    const clampedDmg = Math.min(Math.max(0, e.hp), finalDmg);
    e.hp -= finalDmg;
    if (flash) e.hitFlash = 1.0;
    this.totalDamage += clampedDmg;
    this.unitDamage[unitId] = (this.unitDamage[unitId] || 0) + clampedDmg;

    if (e.isBoss && isWeaknessHit && flash) {
      const nowMs = Date.now();
      if (!e._lastWeakTextTs || nowMs - e._lastWeakTextTs >= 180) {
        e._lastWeakTextTs = nowMs;
        const jx = (this.rng() - 0.5) * 28;
        const col = resolvedType === "magic" ? "#38BDF8" : "#FF6B35";
        const ol = resolvedType === "magic" ? "#1E1B4B" : "#3B2314";
        this.addFloatingText(e.x + jx, e.y - 18, `⚡${Math.round(finalDmg)}!`, col, isCrit ? 21 : 18, {
          life: 0.72, maxLife: 0.72, scalePop: true, priority: true, strokeColor: ol
        });
      }
      if (!e._lastWeakSparkTs || nowMs - e._lastWeakSparkTs >= 120) {
        e._lastWeakSparkTs = nowMs;
        this.pushVfxEvent({
          kind: "weak_hit_spark",
          x: e.x,
          y: e.y - 4,
          color: resolvedType === "magic" ? "#38BDF8" : "#FF6B35",
          life: 0.16,
          maxLife: 0.16
        });
      }
    } else if (isCrit && this.floatingTexts.length < 28) {
      this.addFloatingText(e.x, e.y - 14, `${Math.round(finalDmg)}!`, "#fde047", 12);
    }

    if (e.hp <= 0) {
      if (unitId === "alchemy_ant" && this.getUnitLevel("alchemy_ant") >= 12 && this.rng() < 0.25) {
        this.coin += 3;
        if (this.floatingTexts.length < 20) {
          this.addFloatingText(e.x, e.y - 24, "+3🪙", "#facc15", 11);
        }
      }
      this.onEnemyKilled(e);
    }
  }

  onEnemyKilled(e) {
    e.dead = true;
    this.kills += 1;
    if (e.rewardCoin > 0) {
      const coinGain = Math.max(1, Math.round(e.rewardCoin * this._killGoldMul * (this.mutCoinGainMul || 1.0)));
      this.coin += coinGain;
      if ((e.isBoss || coinGain >= 4) && this.floatingTexts.length < 20) {
        this.addFloatingText(e.x, e.y - 16, `+${coinGain}🪙`, "#fde047", 11);
      }
      if (e.isBoss && this.audio) this.audio.playCoin();
    }

    if (e.isBoss) {
      this.bossesKilled += 1;
      const vaultLv = this.getTreasureLv("boss_vault");
      const bonusStone = 2 + V2_TREASURES.boss_vault.getBonusStone(vaultLv) + (this.mutBossKillStone || 0);
      const bonusCoin = V2_TREASURES.boss_vault.getBonusCoin(vaultLv) + (this.mutBossKillCoin || 0);
      this.stone += bonusStone;
      this.coin += bonusCoin;
      this.bossActive = false;
      this.bossRef = null;
      this.bossWeakness = null;
      const isFinalBoss = this.wave >= this.diff.waves;
      this.screenShake = Math.max(this.screenShake, isFinalBoss ? 11.0 : 9.0);
      this.pendingHitstop = isFinalBoss ? 0.060 : 0.048;
      this.pushVfxEvent({
        kind: "boss_kill",
        x: e.x,
        y: e.y,
        radius: 135,
        isFinalBoss,
        life: 0.90,
        maxLife: 0.90,
        seed: (this.wave * 131 + (++this._vfxSeq) * 23) % 1000
      });
      if (this.audio && typeof this.audio.playBossKill === "function") this.audio.playBossKill();
      const totalBossGold = Math.round((e.rewardCoin || 0) * (this._killGoldMul || 1) * (this.mutCoinGainMul || 1)) + bonusCoin;
      this.addFloatingText(e.x, e.y - 26, `🏆 BOSS CLEAR! +${totalBossGold}G`, "#FDE047", 19, {
        life: 1.1, maxLife: 1.1, scalePop: true, priority: true
      });
      this.emitToast(`🏆 ${e.name} 처치! +${bonusStone}🍀 +${totalBossGold}🪙`);
      this.checkMatchQuests();

      if (this.wave >= this.diff.waves) {
        this.enemies.forEach(en => { en.dead = true; });
        this.finishBattle(true, "cleared");
      }
    }
  }

  // ---- End of Battle & Out-Game Reward Pipeline ----
  finishBattle(isVictory, reason = "") {
    if (this.state === "VICTORY" || this.state === "DEFEAT") return;

    // Pre-settlement revive_queen intercept (Tunnel Mode W5+ queen_fallen, once per match)
    const minWave = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS.revive_queen)
      ? V2_AD_PLACEMENTS.revive_queen.minWave
      : 5;
    if (
      !isVictory &&
      reason === "queen_fallen" &&
      !this.revivedOnce &&
      !this.reviveDeclined &&
      this.wave >= minWave &&
      typeof this.callbacks.onReviveOffer === "function"
    ) {
      this.state = "REVIVE_OFFER";
      const restoreHp = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS.revive_queen)
        ? V2_AD_PLACEMENTS.revive_queen.restoreHp
        : 10;
      this.callbacks.onReviveOffer({ wave: this.wave, restoreHp });
      return;
    }

    let bossRemainPct = 0;
    if (reason === "boss_timeout") {
      let curHp = 0;
      let maxHp = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const en = this.enemies[i];
        if (en.isBoss && !en.dead && en.hp > 0) {
          curHp += en.hp;
          maxHp += Math.max(1, en.maxHp);
        }
      }
      if (maxHp > 0) {
        bossRemainPct = Math.max(1, Math.min(100, Math.round((curHp / maxHp) * 100)));
      }
    }

    this.state = isVictory ? "VICTORY" : "DEFEAT";
    this.endReason = reason;

    const rewards = this.computeAndGrantRewards(isVictory, reason);
    rewards.bossRemainPct = bossRemainPct;
    this.lastRewards = rewards;

    if (this.audio) {
      if (isVictory) this.audio.playVictory();
      else this.audio.playDefeat();
    }
    if (this.callbacks.onBattleEnd) {
      this.callbacks.onBattleEnd(isVictory, reason, rewards);
    }
  }

  computeAndGrantRewards(isVictory, reason = "") {
    if (this.skipSaveRewards) {
      return {
        gold: 0, gems: 0, mythicStones: 0, shardDrops: [], trophyDelta: 0,
        wave: Math.max(0, this.wave), kills: this.kills,
        bossesKilled: this.bossesKilled, mythicsBuilt: this.mythicsBuilt
      };
    }
    const w = Math.max(0, this.wave);

    // QUP-01: Daily Challenge awards milestones via save.dailyChallenge (no duplicate 50W clear rewards)
    if (this.isDailyChallenge) {
      const clearedWave = isVictory ? 30 : Math.max(0, this.phase === "PREP" ? w : w - 1);
      let bestWave = clearedWave;
      if (this.save && typeof V2Storage !== "undefined" && typeof V2Storage.recordDailyChallengeProgress === "function") {
        bestWave = V2Storage.recordDailyChallengeProgress(
          this.save,
          clearedWave,
          isVictory,
          this.dailySpec ? this.dailySpec.dateKey : undefined
        );
      }
      return {
        gold: 0,
        gems: 0,
        mythicStones: 0,
        shardDrops: [],
        trophyDelta: 0,
        wave: w,
        clearedWave,
        dailyBestWave: bestWave,
        isDailyChallenge: true,
        kills: this.kills,
        bossesKilled: this.bossesKilled,
        mythicsBuilt: this.mythicsBuilt
      };
    }

    if (!isVictory && (w < 1 || (reason === "giveup" && w < 3))) {
      return {
        gold: 0,
        gems: 0,
        mythicStones: 0,
        shardDrops: [],
        wave: w,
        kills: this.kills,
        bossesKilled: this.bossesKilled,
        mythicsBuilt: this.mythicsBuilt
      };
    }

    const mul = this.diff.rewardMul;
    const gold = Math.round((45 + w * 22 + (isVictory ? 350 : 0)) * mul);
    const gems = Math.round(((Math.floor(w / 5) * 12) + (isVictory ? 120 : 0)) * mul);
    const mythicStones = Math.round((this.bossesKilled + (isVictory ? 3 : 0)) * (mul >= 2 ? 2 : 1));

    const shardDrops = [];
    const dropRolls = isVictory ? 5 : Math.floor(w / 7);
    const nonMythics = [...V2_UNITS_BY_RARITY.common, ...V2_UNITS_BY_RARITY.rare, ...V2_UNITS_BY_RARITY.epic, ...V2_UNITS_BY_RARITY.legendary];
    const dropMap = {};
    for (let i = 0; i < dropRolls; i++) {
      const uid = nonMythics[Math.floor(this.rng() * nonMythics.length)];
      const qty = 2 + Math.floor(mul * 2);
      dropMap[uid] = (dropMap[uid] || 0) + qty;
    }

    let overflowGold = 0;
    if (this.save) {
      this.save.gold += gold;
      this.save.gems += gems;
      this.save.mythicStones += mythicStones;

      for (const [uid, qty] of Object.entries(dropMap)) {
        const uSave = this.save.units[uid];
        if (uSave && uSave.level >= V2_CONFIG.maxCardLevel) {
          overflowGold += qty * V2_PROGRESSION.gachaRates.antRecruit.overflowGoldPerShard;
        } else if (uSave) {
          uSave.shards += qty;
        }
        shardDrops.push({ unitId: uid, qty });
      }
      if (overflowGold > 0) this.save.gold += overflowGold;

      if (w >= 1 && this.save.bestWave && w > (this.save.bestWave[this.diff.id] || 0)) {
        this.save.bestWave[this.diff.id] = w;
      }
      if (isVictory && Array.isArray(this.save.clearedDiffs) && !this.save.clearedDiffs.includes(this.diff.id)) {
        this.save.clearedDiffs.push(this.diff.id);
      }

      if (typeof V2Storage !== "undefined") {
        V2Storage.save(this.save);
      }
    } else {
      for (const [uid, qty] of Object.entries(dropMap)) {
        shardDrops.push({ unitId: uid, qty });
      }
    }

    return {
      gold: gold + overflowGold,
      gems,
      mythicStones,
      shardDrops,
      wave: w,
      kills: this.kills,
      bossesKilled: this.bossesKilled,
      mythicsBuilt: this.mythicsBuilt
    };
  }

  reviveQueen() {
    if (this.state !== "REVIVE_OFFER" || this.revivedOnce) return false;
    const restoreHp = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS.revive_queen)
      ? V2_AD_PLACEMENTS.revive_queen.restoreHp
      : 10;
    this.revivedOnce = true;
    this.queenHp = Math.min(this.maxQueenHp, Math.max(1, restoreHp));
    this.queenHitFlash = 0;

    // Remove all normal enemies; reset surviving boss(es) back to tunnel entrance
    const entryPt = this.getPathPoint(0);
    const keptBosses = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e || e.dead) continue;
      if (e.isBoss) {
        e.dist = 0;
        e.x = entryPt.x;
        e.y = entryPt.y;
        e.angle = entryPt.angle;
        e.slowTimer = 0;
        e.slowRate = 0;
        e.stunTimer = 0;
        keptBosses.push(e);
      }
    }
    this.enemies = keptBosses;
    this.projectiles = [];
    this.state = "PLAYING";
    this.queenReviveBounce = 0.45;
    this.screenShake = Math.max(this.screenShake, 7.5);
    const qx = this.gridOriginX + (this.exitCol + 0.5) * this.tileW;
    const qy = 602;
    this.pushVfxEvent({
      kind: "revive_queen",
      x: qx,
      y: qy,
      radius: 360,
      life: 1.05,
      maxLife: 1.05,
      color: "#FACC15",
      accent: "#FEF08A"
    });
    if (this.audio) {
      if (typeof this.audio.playRevive === "function") this.audio.playRevive();
      else this.audio.playMythic();
    }
    this.addFloatingText(270, 290, `👑 여왕 부활! HP +${this.queenHp}`, "#FEF08A", 20, {
      life: 1.25, maxLife: 1.25, scalePop: true, priority: true, strokeColor: "#713F12"
    });
    return true;
  }

  declineRevive() {
    if (this.state !== "REVIVE_OFFER") return false;
    this.reviveDeclined = true;
    this.state = "PLAYING";
    this.finishBattle(false, "queen_fallen");
    return true;
  }

  grantAdDoubleReward() {
    if (this.adDoubled || !this.lastRewards || !this.save) return false;
    const total = (this.lastRewards.gold || 0) + (this.lastRewards.gems || 0) + (this.lastRewards.mythicStones || 0);
    if (total <= 0) return false;
    const gemCap = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS.result_double)
      ? V2_AD_PLACEMENTS.result_double.gemBonusCap
      : 100;
    const bonusGems = Math.min(gemCap, this.lastRewards.gems || 0);
    this.adDoubled = true;
    this.adDoubleBonusGems = bonusGems;
    this.save.gold += this.lastRewards.gold;
    this.save.gems += bonusGems;
    this.save.mythicStones += this.lastRewards.mythicStones;
    if (typeof V2Storage !== "undefined") V2Storage.save(this.save);
    return true;
  }

  unlockAdSpeed3() {
    this.adSpeed3Unlocked = true;
    this.speed = 3;
    if (this.audio) this.audio.playTap();
    return true;
  }

  cycleSpeed() {
    const can3x = this.canUse3xSpeed();
    if (this.speed === 1) this.speed = 2;
    else if (this.speed === 2) this.speed = can3x ? 3 : 1;
    else this.speed = 1;
    if (this.audio) this.audio.playTap();
    return this.speed;
  }

  toggleSpeed() {
    return this.cycleSpeed();
  }

  canUse3xSpeed() {
    return !!((this.save && this.save.vip) || this.adSpeed3Unlocked);
  }

  checkMatchQuests() {
    if (this.state !== "PLAYING" || typeof V2_MATCH_QUESTS === "undefined") return [];
    const commonPresent = new Set();
    let hasEpic = false;
    let hasLegendary = false;
    let hasMythic = false;
    for (let i = 0; i < this.cellCount; i++) {
      const c = this.cells[i];
      if (!c || c.count <= 0) continue;
      const def = V2_UNITS[c.unitId];
      if (def) {
        if (def.rarity === "common") commonPresent.add(c.unitId);
        else if (def.rarity === "epic") hasEpic = true;
        else if (def.rarity === "legendary") hasLegendary = true;
        else if (def.rarity === "mythic") hasMythic = true;
      }
    }
    const newlyCompleted = [];
    for (let i = 0; i < V2_MATCH_QUESTS.length; i++) {
      const q = V2_MATCH_QUESTS[i];
      if (this.completedQuests.includes(q.id)) continue;
      let ok = false;
      if (q.id === "all_commons") ok = commonPresent.size >= 4;
      else if (q.id === "first_epic") ok = hasEpic;
      else if (q.id === "first_legendary") ok = hasLegendary;
      else if (q.id === "first_mythic") ok = hasMythic;
      else if (q.id === "first_boss") ok = this.bossesKilled >= 1;
      if (ok) {
        this.completedQuests.push(q.id);
        const rc = (q.reward && q.reward.coin) || 0;
        const rs = (q.reward && q.reward.stone) || 0;
        this.coin += rc;
        this.stone += rs;
        if (this.audio && typeof this.audio.playClaim === "function") this.audio.playClaim();
        this.addFloatingText(270, 210, `🎯 ${q.title}! +${rc}🪙 +${rs}🍀`, "#4ade80", 14);
        if (this.callbacks.onQuestComplete) this.callbacks.onQuestComplete(q);
        newlyCompleted.push(q);
      }
    }
    return newlyCompleted;
  }

  claimEmergencySupply() {
    if (this.state !== "PLAYING") return { ok: false, reason: "not_playing" };
    if (this.emergencySupplyUses >= this.emergencySupplyMax) return { ok: false, reason: "already_used" };
    this.emergencySupplyUses += 1;
    this.emergencySupplyUsed = this.emergencySupplyUses >= this.emergencySupplyMax;
    this.coin += 120;
    this.stone += 2;
    if (this.audio && typeof this.audio.playClaim === "function") this.audio.playClaim();
    this.addFloatingText(270, 260, "🎁 긴급 보급 +120🪙 +2🍀!", "#fde047", 15);
    return { ok: true, coin: 120, stone: 2, uses: this.emergencySupplyUses, maxUses: this.emergencySupplyMax };
  }

  togglePause() {
    if (this.state === "PLAYING") this.state = "PAUSED";
    else if (this.state === "PAUSED") this.state = "PLAYING";
    return this.state;
  }

  getUpcomingBossInfo() {
    if (!Array.isArray(this.bossSchedule) || this.bossSchedule.length === 0) return null;
    const idx = Math.min(this.bossSchedule.length - 1, Math.max(0, Math.ceil(Math.max(1, this.wave) / 10) - 1));
    return this.bossSchedule[idx];
  }

  getBossSummary() {
    if (!this.bossActive || !this.bossRef || this.bossRef.dead) {
      return { active: false, count: 0, maxCount: 1, totalHp: 0, totalMaxHp: 1, name: "", timer: 0, weakness: null };
    }
    const bossInfo = this.getUpcomingBossInfo();
    return {
      active: true,
      count: 1,
      maxCount: 1,
      totalHp: Math.max(0, this.bossRef.hp),
      totalMaxHp: Math.max(1, this.bossRef.maxHp),
      name: this.bossRef.name || "BOSS",
      timer: 0,
      noTimer: true,
      weakness: this.bossWeakness || this.bossRef.weakness || (bossInfo && bossInfo.weakness) || null
    };
  }

  addFloatingText(x, y, text, color = "#fff", size = 13, opts = null) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    while (this.floatingTexts.length >= 36) {
      const dropIdx = this.floatingTexts.findIndex((ft) => !ft.priority);
      this.floatingTexts.splice(dropIdx >= 0 ? dropIdx : 0, 1);
    }
    const life = (opts && opts.life) || 0.85;
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      size,
      life,
      maxLife: (opts && opts.maxLife) || life,
      scalePop: !!(opts && opts.scalePop),
      priority: !!(opts && opts.priority),
      strokeColor: (opts && opts.strokeColor) || null
    });
  }

  emitToast(msg) {
    if (this.callbacks.onToast) this.callbacks.onToast(msg);
  }
}
