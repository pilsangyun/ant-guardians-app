// ============================================================
// Ant Guardians V2 — Clean Single Source of Truth (data.js)
// 30 Ants (6 Common, 6 Rare, 6 Epic, 6 Legendary, 6 Mythic),
// 5 Rarities, Physical/Magic Dual Damage, 6 Treasures,
// 6x3 Stackable Grid, 50W Waves, Clean Spec-Up BM Catalog
// ============================================================

const _V2_RAW_BUILD = (typeof window !== "undefined" && window.__V2_BUILD__ && typeof window.__V2_BUILD__ === "object")
  ? window.__V2_BUILD__ : {};
const _V2_DEFAULT_FEATURES = {
  adsEnabled: false,
  interstitialEnabled: false,
  iapEnabled: false,
  hideIapUi: false,
  onlineMultiplayerEnabled: false,
  speed3AdTrial: true,
  showRestoreButton: false,
  showDefeatOffer: false,
  showPolicyLinks: true
};
const _V2_IS_DEV_TARGET = _V2_RAW_BUILD.target === "dev";
const V2_BUILD = Object.freeze({
  target: typeof _V2_RAW_BUILD.target === "string" ? _V2_RAW_BUILD.target : "web",
  appVersion: typeof _V2_RAW_BUILD.appVersion === "string" ? _V2_RAW_BUILD.appVersion : "2.1.0",
  testMode: _V2_IS_DEV_TARGET && _V2_RAW_BUILD.testMode === true,
  allowDevSandbox: _V2_IS_DEV_TARGET && _V2_RAW_BUILD.allowDevSandbox === true,
  defaultLang: typeof _V2_RAW_BUILD.defaultLang === "string" ? _V2_RAW_BUILD.defaultLang : "auto",
  tossAdGroups: Object.freeze(Object.assign({ rewarded: "", interstitial: "" }, _V2_RAW_BUILD.tossAdGroups || {})),
  features: Object.freeze(Object.assign({}, _V2_DEFAULT_FEATURES, _V2_RAW_BUILD.features || {}))
});

const V2_CONFIG = {
  canvasWidth: 540,
  canvasHeight: 640,
  gridCols: 6,
  gridRows: 3,
  cellW: 58,
  cellH: 88,
  gridOriginX: 96,   // 96 + 6*58 = 444 (fits cleanly inside central grassy clearing)
  gridOriginY: 188,  // 188 + 3*88 = 452
  maxStack: 3,
  enemyLimit: 80,
  enemyWarnAt: 65,
  normalWaveInterval: 11.5,
  bossGraceInterval: 4.0,
  summonBaseCost: 20,
  summonCostStep: 2,
  maxCardLevel: 12,
  maxTreasureLevel: 10,
  dailyAdCap: 15,
  // Clockwise perimeter loop aligned directly to the painted sandy dirt road
  track: [
    { x: 106, y: 80  },
    { x: 472, y: 80  },
    { x: 472, y: 560 },
    { x: 68,  y: 560 },
    { x: 68,  y: 134 }
  ]
};
Object.defineProperty(V2_CONFIG, "testMode", {
  value: V2_BUILD.testMode,
  writable: false,
  configurable: false,
  enumerable: true
});

const V2_RARITIES = {
  common:    { id: "common",    label: "일반", color: "#94a3b8", bg: "#1e293b", sellCoin: 10, sellStone: 0, maxStack: 3, order: 1 },
  rare:      { id: "rare",      label: "희귀", color: "#38bdf8", bg: "#0c4a6e", sellCoin: 0,  sellStone: 1, maxStack: 3, order: 2 },
  epic:      { id: "epic",      label: "영웅", color: "#c084fc", bg: "#3b0764", sellCoin: 0,  sellStone: 2, maxStack: 3, order: 3 },
  legendary: { id: "legendary", label: "전설", color: "#facc15", bg: "#713f12", sellCoin: 0,  sellStone: 2, maxStack: 1, order: 4 },
  mythic:    { id: "mythic",    label: "신화", color: "#f97316", bg: "#7c2d12", sellCoin: 0,  sellStone: 2, maxStack: 1, order: 5 }
};

// 30 Ant Units: 6 Common, 6 Rare, 6 Epic, 6 Legendary, 6 Mythic (with dmgType + Lv.6 & Lv.12 Passives!)
const V2_UNITS = {
  // --- COMMON (6) ---
  worker_ant: {
    id: "worker_ant", name: "일개미", rarity: "common", dmgType: "physical", role: "경제",
    color: "#facc15", accent: "#a16207",
    atk: 24, spd: 1.20, range: 215, splash: 0,
    coinPerWave: 9,
    passive6: "웨이브 종료 골드 +50%",
    passive12: "공격 시 15% 확률 +2🪙"
  },
  soldier_ant: {
    id: "soldier_ant", name: "병정개미", rarity: "common", dmgType: "physical", role: "단일방깎",
    color: "#cbd5e1", accent: "#475569",
    atk: 38, spd: 1.25, range: 215, splash: 0, armorShred: 0.08,
    passive6: "치명타 확률 +15%",
    passive12: "공격력 +25% 추가 증폭"
  },
  fire_ant: {
    id: "fire_ant", name: "불개미", rarity: "common", dmgType: "magic", role: "화상연타",
    color: "#f97316", accent: "#9a3412",
    atk: 28, spd: 1.65, range: 225, splash: 0, burnDps: 12,
    passive6: "화상 피해 2배",
    passive12: "공격 속도 +25%"
  },
  acid_ant: {
    id: "acid_ant", name: "산성개미", rarity: "common", dmgType: "magic", role: "마저깎",
    color: "#84cc16", accent: "#3f6212",
    atk: 30, spd: 1.15, range: 235, splash: 0, mresShred: 0.14,
    passive6: "마법저항 감소 +8%p",
    passive12: "마저 약화 적 피해 +25%"
  },
  scout_ant: {
    id: "scout_ant", name: "정찰개미", rarity: "common", dmgType: "physical", role: "원거리치명",
    color: "#34d399", accent: "#065f46",
    atk: 34, spd: 1.45, range: 265, splash: 0, critChance: 0.18,
    passive6: "치명 피해 +45%",
    passive12: "사거리 +35 & 치명타 +12%"
  },
  mud_ant: {
    id: "mud_ant", name: "진흙개미", rarity: "common", dmgType: "magic", role: "단일감속",
    color: "#a8a29e", accent: "#57534e",
    atk: 27, spd: 1.15, range: 230, splash: 0, slowRate: 0.20,
    passive6: "감속률 +10%p",
    passive12: "감속 적 마법피해 +25%"
  },

  // --- RARE (6) ---
  leafcutter_ant: {
    id: "leafcutter_ant", name: "가위개미", rarity: "rare", dmgType: "physical", role: "초고속연타",
    color: "#22c55e", accent: "#14532d",
    atk: 54, spd: 1.90, range: 220, splash: 0,
    passive6: "3타마다 180% 강타",
    passive12: "공격 속도 +30%"
  },
  honeypot_ant: {
    id: "honeypot_ant", name: "꿀단지개미", rarity: "rare", dmgType: "magic", role: "공속오라",
    color: "#fbbf24", accent: "#b45309",
    atk: 44, spd: 1.25, range: 225, splash: 0, auraSpd: 0.15, coinPerWave: 15,
    passive6: "인접 아군 공속 오라 +10%p",
    passive12: "웨이브 종료 골드 +14🪙"
  },
  exploder_ant: {
    id: "exploder_ant", name: "자폭개미", rarity: "rare", dmgType: "physical", role: "광역폭발",
    color: "#ef4444", accent: "#7f1d1d",
    atk: 78, spd: 0.95, range: 220, splash: 72,
    passive6: "폭발 반경 +30%",
    passive12: "폭발 시 0.6초 기절 부여"
  },
  hunter_ant: {
    id: "hunter_ant", name: "사냥개미", rarity: "rare", dmgType: "physical", role: "치명감속",
    color: "#38bdf8", accent: "#075985",
    atk: 60, spd: 1.30, range: 245, splash: 0, slowRate: 0.26, critChance: 0.12,
    passive6: "감속률 +12%p",
    passive12: "감속 적에게 피해 +30%"
  },
  ice_ant: {
    id: "ice_ant", name: "서리개미", rarity: "rare", dmgType: "magic", role: "광역감속",
    color: "#67e8f9", accent: "#0e7490",
    atk: 50, spd: 1.20, range: 240, splash: 62, slowRate: 0.28,
    passive6: "광역 냉기 감속 +10%p",
    passive12: "12% 확률 0.8초 빙결 기절"
  },
  shield_ant: {
    id: "shield_ant", name: "방패개미", rarity: "rare", dmgType: "physical", role: "물공오라",
    color: "#93c5fd", accent: "#1e40af",
    atk: 56, spd: 1.10, range: 215, splash: 0, auraPhys: 0.16, armorShred: 0.16,
    passive6: "인접 물리공격 오라 +12%p",
    passive12: "15% 확률 0.7초 기절"
  },

  // --- EPIC (6) ---
  army_captain: {
    id: "army_captain", name: "군대개미 대장", shortName: "군대대장", rarity: "epic", dmgType: "physical", role: "광역기절",
    color: "#60a5fa", accent: "#1d4ed8",
    atk: 138, spd: 1.40, range: 230, splash: 58, stunChance: 0.24, stunDur: 0.9,
    passive6: "기절 확률 +12%p",
    passive12: "기절 적에게 피해 +40%"
  },
  pyro_igniter: {
    id: "pyro_igniter", name: "화염방사 개미", shortName: "화염방사", rarity: "epic", dmgType: "magic", role: "화염광역",
    color: "#fb923c", accent: "#c2410c",
    atk: 108, spd: 1.90, range: 235, splash: 76, burnDps: 32,
    passive6: "화상 지속 피해 +80%",
    passive12: "치명타 확률 +20%"
  },
  acid_sniper: {
    id: "acid_sniper", name: "산성 저격개미", shortName: "산성저격", rarity: "epic", dmgType: "physical", role: "저격방깎",
    color: "#a3e635", accent: "#365314",
    atk: 215, spd: 0.90, range: 305, splash: 0, armorShred: 0.30, critChance: 0.28,
    passive6: "치명 피해 +60%",
    passive12: "보스 대상 피해 +40%"
  },
  pheromone_guard: {
    id: "pheromone_guard", name: "페로몬 친위대", shortName: "페로몬대", rarity: "epic", dmgType: "magic", role: "오라감속",
    color: "#e879f9", accent: "#86198f",
    atk: 112, spd: 1.45, range: 255, splash: 0, auraSpd: 0.22, auraCrit: 0.16, slowRate: 0.30,
    passive6: "아군 치명 오라 +12%p",
    passive12: "적 감속률 +12%p"
  },
  thunder_ant: {
    id: "thunder_ant", name: "번개개미", shortName: "번개개미", rarity: "epic", dmgType: "magic", role: "연쇄번개",
    color: "#38bdf8", accent: "#0369a1",
    atk: 122, spd: 1.55, range: 260, splash: 0, chainCount: 3, mresShred: 0.18,
    passive6: "연쇄 번개 5타로 증가",
    passive12: "감전(2초간 마법피해 +20%)"
  },
  venom_ant: {
    id: "venom_ant", name: "맹독개미", shortName: "맹독개미", rarity: "epic", dmgType: "magic", role: "보스맹독",
    color: "#4ade80", accent: "#166534",
    atk: 118, spd: 1.45, range: 250, splash: 0, burnDps: 28, maxHpPct: 0.010, mresShred: 0.20,
    passive6: "최대체력 비례 맹독 +50%",
    passive12: "맹독 적 받는 피해 +15%"
  },

  // --- LEGENDARY (6 — NEW!) ---
  warlord_ant: {
    id: "warlord_ant", name: "전쟁군주 개미", shortName: "전쟁군주", rarity: "legendary", dmgType: "physical", role: "단일처형",
    color: "#f87171", accent: "#991b1b",
    atk: 310, spd: 1.45, range: 250, splash: 0, critChance: 0.30, armorShred: 0.25, bossDmgBonus: 0.30,
    passive6: "치명 피해 +70%",
    passive12: "보스 피해 +45% 추가"
  },
  magma_ant: {
    id: "magma_ant", name: "마그마 개미", shortName: "마그마", rarity: "legendary", dmgType: "magic", role: "화염광역",
    color: "#fb923c", accent: "#9a3412",
    atk: 215, spd: 1.55, range: 255, splash: 95, burnDps: 52, mresShred: 0.22,
    passive6: "화상 피해 +80%",
    passive12: "폭발 반경 +30%"
  },
  glacier_ant: {
    id: "glacier_ant", name: "빙하개미", shortName: "빙하개미", rarity: "legendary", dmgType: "magic", role: "광역빙결",
    color: "#22d3ee", accent: "#155e75",
    atk: 195, spd: 1.35, range: 265, splash: 90, slowRate: 0.42, stunChance: 0.22, stunDur: 1.0,
    passive6: "빙결 기절 +14%p",
    passive12: "감속/기절 적 피해 +35%"
  },
  storm_caller: {
    id: "storm_caller", name: "폭풍술사 개미", shortName: "폭풍술사", rarity: "legendary", dmgType: "magic", role: "마공오라",
    color: "#818cf8", accent: "#3730a3",
    atk: 210, spd: 1.65, range: 275, splash: 0, chainCount: 4, auraMagic: 0.24,
    passive6: "연쇄 번개 6타로 증가",
    passive12: "인접 마법공격 오라 +18%p"
  },
  royal_marshal: {
    id: "royal_marshal", name: "왕실 원수 개미", shortName: "왕실원수", rarity: "legendary", dmgType: "physical", role: "물공오라",
    color: "#fbbf24", accent: "#92400e",
    atk: 220, spd: 1.40, range: 250, splash: 68, auraPhys: 0.26, auraSpd: 0.18, stunChance: 0.20, stunDur: 0.85,
    passive6: "인접 물리공격 오라 +16%p",
    passive12: "전장 물리공격 +12%"
  },
  alchemy_ant: {
    id: "alchemy_ant", name: "연금술 개미", shortName: "연금술", rarity: "legendary", dmgType: "magic", role: "경제파쇄",
    color: "#facc15", accent: "#854d0e",
    atk: 190, spd: 1.45, range: 265, splash: 70, armorShred: 0.28, mresShred: 0.28, coinPerWave: 28,
    passive6: "웨이브 골드 +50% & 방깎/마저깎 +10%p",
    passive12: "처치 시 25% 확률 +3🪙"
  },

  // --- MYTHIC (6 — Physical 3 / Magic 3, Legendary-based Recipes!) ---
  inferno_chimera: {
    id: "inferno_chimera", name: "인페르노 키메라", rarity: "mythic", dmgType: "magic", role: "보스처형",
    color: "#ef4444", accent: "#fbbf24",
    atk: 340, spd: 1.80, range: 270, splash: 45, burnDps: 75, maxHpPct: 0.028, mresIgnore: 0.30,
    recipe: ["magma_ant", "pyro_igniter", "fire_ant"],
    defaultUnlocked: false, unlockGems: 0, unlockStones: 0,
    passive6: "매 4타 유성 2연타 폭격",
    passive12: "마법저항 55% 무시 & 퍼뎀 +40%"
  },
  titanium_colossus: {
    id: "titanium_colossus", name: "티타늄 콜로서스", rarity: "mythic", dmgType: "physical", role: "광역기절",
    color: "#94a3b8", accent: "#38bdf8",
    atk: 350, spd: 1.25, range: 245, splash: 115, stunChance: 0.38, stunDur: 1.30, armorShred: 0.45,
    recipe: ["royal_marshal", "army_captain", "shield_ant"],
    defaultUnlocked: false, unlockGems: 0, unlockStones: 0,
    passive6: "충격파 범위 +35%",
    passive12: "기절된 적 최종 피해 +55%"
  },
  empress_arachne: {
    id: "empress_arachne", name: "여제 아라크네", rarity: "mythic", dmgType: "magic", role: "전군오라",
    color: "#c084fc", accent: "#f472b6",
    atk: 265, spd: 1.70, range: 280, splash: 72, auraSpd: 0.32, auraCrit: 0.24, auraMagic: 0.20, slowRate: 0.50, vulnRate: 0.20,
    recipe: ["glacier_ant", "pheromone_guard", "ice_ant"],
    defaultUnlocked: false, unlockGems: 0, unlockStones: 0,
    passive6: "전장 모든 아군 공속 +18%",
    passive12: "전장 아군 치명 피해 +50%"
  },
  atomic_bomber: {
    id: "atomic_bomber", name: "아토믹 봄버맨", rarity: "mythic", dmgType: "physical", role: "핵폭격",
    color: "#84cc16", accent: "#fde047",
    atk: 590, spd: 0.85, range: 295, splash: 140, armorShred: 0.30, armorIgnore: 0.25,
    recipe: ["warlord_ant", "acid_sniper", "exploder_ant"],
    defaultUnlocked: false, unlockGems: 0, unlockStones: 0,
    passive6: "핵폭발 후 50% 2차 여진 폭발",
    passive12: "보스 대상 최종 피해 +45%"
  },
  golden_emperor: {
    id: "golden_emperor", name: "골든 엠퍼러", rarity: "mythic", dmgType: "physical", role: "코인폭딜",
    color: "#fde047", accent: "#d97706",
    atk: 240, spd: 2.15, range: 270, splash: 0, auraSpd: 0.20, coinPerWave: 45, coinScalePer100: 0.10, coinScaleCap: 1.20,
    recipe: ["alchemy_ant", "venom_ant", "worker_ant"],
    defaultUnlocked: false, unlockGems: 0, unlockStones: 0,
    passive6: "웨이브 종료 시 50% 확률 +1🍀",
    passive12: "처치 골드 보상 +35%"
  },
  plasma_storm: {
    id: "plasma_storm", name: "플라즈마 스톰앤트", rarity: "mythic", dmgType: "magic", role: "연쇄감전",
    color: "#38bdf8", accent: "#a855f7",
    atk: 295, spd: 1.85, range: 285, splash: 0, chainCount: 6, critChance: 0.25, mresShred: 0.35, shockBonus: 0.25,
    recipe: ["storm_caller", "thunder_ant", "scout_ant"],
    defaultUnlocked: false, unlockGems: 0, unlockStones: 0,
    passive6: "연쇄 번개 9연쇄로 증가",
    passive12: "감전 적 마법피해 +45%"
  }
};

const V2_UNITS_BY_RARITY = {
  common:    Object.values(V2_UNITS).filter(u => u.rarity === "common").map(u => u.id),
  rare:      Object.values(V2_UNITS).filter(u => u.rarity === "rare").map(u => u.id),
  epic:      Object.values(V2_UNITS).filter(u => u.rarity === "epic").map(u => u.id),
  legendary: Object.values(V2_UNITS).filter(u => u.rarity === "legendary").map(u => u.id),
  mythic:    Object.values(V2_UNITS).filter(u => u.rarity === "mythic").map(u => u.id)
};

// Summon probability table (Common floor >= 55% at max level to never starve recipes!)
const V2_SUMMON_PROB_LEVELS = [
  { level: 1, cost: 0,   common: 0.84,  rare: 0.14,  epic: 0.02,  legendary: 0 },
  { level: 2, cost: 60,  common: 0.775, rare: 0.18,  epic: 0.04,  legendary: 0.005 },
  { level: 3, cost: 110, common: 0.715, rare: 0.205, epic: 0.065, legendary: 0.015 },
  { level: 4, cost: 170, common: 0.655, rare: 0.23,  epic: 0.09,  legendary: 0.025 },
  { level: 5, cost: 240, common: 0.60,  rare: 0.25,  epic: 0.11,  legendary: 0.04 },
  { level: 6, cost: 330, common: 0.55,  rare: 0.26,  epic: 0.13,  legendary: 0.06 }
];

// In-Match Lucky Stone Gamble (No infinite sell loop, Clover scales multiplicatively!)
const V2_GAMBLE_TIERS = [
  { id: "rare",   costStone: 1, baseRate: 0.60, targetRarity: "rare",   failCoin: 10, label: "희귀 뽑기",     desc: "60% 희귀 개미 (실패 +10🪙)" },
  { id: "epic",   costStone: 2, baseRate: 0.32, targetRarity: "epic",   failCoin: 20, label: "영웅 뽑기",     desc: "32% 영웅 개미 (실패 +20🪙)" },
  { id: "mythic", costStone: 3, baseRate: 0.08, targetRarity: "mythic", failCoin: 35, label: "전설·신화 도전", desc: "8% 신화 / 20% 전설 / 27% 영웅 (실패 +35🪙)", legendFallbackRate: 0.20, epicFallbackRate: 0.27 }
];

// In-Match Upgrades (Physical / Magic / Transcend)
const V2_IN_MATCH_UPGRADES = {
  physical:  { id: "physical",  name: "⚔️ 물리 개미 강화",  currency: "coin",  baseCost: 30, step: 25, atkPerLv: 0.24, maxLv: 25 },
  magic:     { id: "magic",     name: "🔮 마법 개미 강화",  currency: "coin",  baseCost: 30, step: 25, atkPerLv: 0.24, maxLv: 25 },
  transcend: { id: "transcend", name: "👑 전설·신화 초월", currency: "stone", baseCost: 2,  step: 1,  atkPerLv: 0.35, maxLv: 20 }
};

// Out-Game Permanent Treasures (Secondary Spec-Up BM!)
const V2_TREASURES = {
  golden_pot: {
    id: "golden_pot", name: "황금 꿀단지", icon: "🍯", color: "#fbbf24",
    desc: "매 웨이브 보유 코인의 복리 이자 지급 (상한 적용)",
    effectText: (lv) => `웨이브 이자 +${(3 + lv).toFixed(0)}% (상한 ${140 + lv * 35}🪙)`,
    getRate: (lv) => lv <= 0 ? 0 : (0.03 + lv * 0.01),
    getCap:  (lv) => lv <= 0 ? 0 : (140 + lv * 35)
  },
  queen_crown: {
    id: "queen_crown", name: "여왕의 왕관", icon: "👑", color: "#f97316",
    desc: "모든 개미의 최종 공격력 영구 증폭",
    effectText: (lv) => `전군 공격력 +${lv * 6}%`,
    getMul: (lv) => 1 + lv * 0.06
  },
  lucky_clover: {
    id: "lucky_clover", name: "행운의 클로버", icon: "🍀", color: "#4ade80",
    desc: "인게임 행운석 소환 성공률 배율 상승",
    effectText: (lv) => `행운소환 성공률 ×${(1 + lv * 0.03).toFixed(2)}`,
    getMul: (lv) => 1 + lv * 0.03
  },
  boss_vault: {
    id: "boss_vault", name: "보스 전리품 금고", icon: "🧰", color: "#38bdf8",
    desc: "보스 처치 시 추가 행운석 및 골드 획득",
    effectText: (lv) => `보스 처치 시 +${Math.ceil(lv / 3)}🍀 · +${lv * 15}🪙`,
    getBonusStone: (lv) => lv <= 0 ? 0 : Math.ceil(lv / 3),
    getBonusCoin:  (lv) => lv * 15
  },
  swift_wings: {
    id: "swift_wings", name: "신속의 날개", icon: "🪽", color: "#c084fc",
    desc: "모든 개미의 공격 속도 영구 증가",
    effectText: (lv) => `전군 공속 +${lv * 3}%`,
    getMul: (lv) => 1 + lv * 0.03
  },
  colony_pouch: {
    id: "colony_pouch", name: "개미굴 지갑", icon: "💰", color: "#fde047",
    desc: "전투 시작 시 보유 코인 영구 증가",
    effectText: (lv) => `시작 코인 +${lv * 20}🪙`,
    getStartCoin: (lv) => lv * 20
  }
};

// Boss Roster & Randomized Physical/Magic Weakness Schedule (5 bosses: W10..W50)
const V2_BOSS_NAMES = [
  "장수풍뎅이 군주",
  "사마귀 학살자",
  "맹독 거미 여왕",
  "강철 갑충 제왕",
  "황금 풍뎅이 군주"
];

function createRandomBossSchedule(rng = Math.random) {
  const rand = typeof rng === "function" ? rng : Math.random;
  const schedule = [];
  for (let i = 0; i < V2_BOSS_NAMES.length; i++) {
    let weakness;
    if (i >= 2 && schedule[i - 1].weakness === schedule[i - 2].weakness) {
      weakness = schedule[i - 1].weakness === "magic" ? "physical" : "magic";
    } else {
      weakness = rand() < 0.5 ? "magic" : "physical";
    }
    schedule.push({
      wave: (i + 1) * 10,
      name: V2_BOSS_NAMES[i],
      weakness,
      label: weakness === "magic" ? "🔮 마법 취약" : "⚔️ 물리 취약",
      bonusPct: 25
    });
  }
  return schedule;
}

// Difficulties (50W Progression Curve: Fresh F2P hits W25-30 wall on Normal -> Spec-Up Loop!)
const V2_DIFFICULTIES = {
  normal: {
    id: "normal", name: "노말", waves: 50, bossTime: 40,
    hpMul: 1.96, growth: 1.147, startCoin: 100, startStone: 2,
    reqClear: null, rewardMul: 1.0,
    subtitle: "50웨이브 · 무스펙업 W25~30 벽 · 카드 Lv.5+ 클리어"
  },
  hard: {
    id: "hard", name: "하드", waves: 50, bossTime: 45,
    hpMul: 5.30, growth: 1.150, startCoin: 110, startStone: 3,
    reqClear: "normal", rewardMul: 2.0,
    subtitle: "50웨이브 · 카드 Lv.8+ & 보물 스펙업 필수"
  },
  hell: {
    id: "hell", name: "헬", waves: 50, bossTime: 50,
    hpMul: 8.00, growth: 1.164, startCoin: 120, startStone: 4,
    reqClear: "hard", rewardMul: 4.0,
    subtitle: "50웨이브 · 신화 Lv.10~12 & 보물 극한 엔드컨텐츠"
  }
};

// Out-Game Spec-Up Formulas & Gacha Disclosure Tables (App Store / Korean Game Act Compliant)
const V2_PROGRESSION = {
  cardUpgradeCost(unit, curLv) {
    if (curLv >= V2_CONFIG.maxCardLevel) return null;
    if (unit.rarity === "mythic") {
      return {
        stones: 2 + curLv * 2,
        shards: 0,
        gold: 250 * curLv
      };
    }
    const mult = unit.rarity === "legendary" ? 2.0 : (unit.rarity === "epic" ? 1.5 : (unit.rarity === "rare" ? 1.2 : 1.0));
    return {
      stones: 0,
      shards: Math.round((4 + curLv * 3) * mult),
      gold: Math.round(120 * curLv * mult)
    };
  },
  cardAtkMultiplier(lv) {
    return 1 + Math.max(0, lv - 1) * 0.12;
  },
  treasureUpgradeNeed(curLv) {
    if (curLv >= V2_CONFIG.maxTreasureLevel) return null;
    return 1 + curLv; // copies needed
  },
  gachaRates: {
    antRecruit: {
      singleGems: 100,
      tenGems: 900,
      pityMythicStones: 0,
      table: [
        { label: "일반 개미 조각 ×8",   prob: 0.500, type: "shard", rarity: "common",    qty: 8 },
        { label: "희귀 개미 조각 ×6",   prob: 0.280, type: "shard", rarity: "rare",      qty: 6 },
        { label: "영웅 개미 조각 ×5",   prob: 0.145, type: "shard", rarity: "epic",      qty: 5 },
        { label: "전설 개미 조각 ×4",   prob: 0.060, type: "shard", rarity: "legendary", qty: 4 },
        { label: "신화석 ×3",           prob: 0.015, type: "mythicStone", qty: 3 }
      ],
      overflowGoldPerShard: 40
    },
    treasureChest: {
      singleGems: 100,
      tenGems: 900,
      overflowGemsPerDup: 25,
      table: "6종 여왕의 보물 균등 확률 각 16.67% (만렙 중복 시 💎+25 환급)"
    }
  }
};

// Mythic Altar Diamond Gacha Configuration (Transparent Korean Game Act / Store Disclosure)
const V2_MYTHIC_GACHA = Object.freeze({
  singleGems: 100,
  tenGems: 900,
  firstPity: 10,
  normalPity: 20,
  mythicRate: 0.05,
  stoneRate: 0.20,
  shardRate: 0.35,
  goldRate: 0.40,
  dupMythicStones: 10
});

// Per-Placement Rewarded Ad Caps & Rewards (ENG-03 + QUP-01, Overall Safety Cap = V2_CONFIG.dailyAdCap = 15)
const V2_AD_PLACEMENTS = Object.freeze({
  result_double:         Object.freeze({ dailyCap: 5, gemBonusCap: 100 }),
  emergency_supply:      Object.freeze({ dailyCap: 6, perMatchCap: 2 }),
  shop_free_gems:        Object.freeze({ dailyCap: 5, gems: 50 }),
  revive_queen:          Object.freeze({ dailyCap: 3, perMatchCap: 1, minWave: 5, restoreHp: 10 }),
  speed3_run:            Object.freeze({ dailyCap: 5, perMatchCap: 1 }),
  daily_challenge_retry: Object.freeze({ dailyCap: 2 }),
  maze_hint:             Object.freeze({ dailyCap: 3, perMatchCap: 1 }),
  daily_double:          Object.freeze({ dailyCap: 1, gems: 30 })
});

// Legacy product ID aliases (preserves save/restore/SKU compatibility without duplicate shop cards)
const V2_PRODUCT_ALIASES = Object.freeze({
  royal_vip: "remove_ads"
});

// Clean Commercial BM Store Catalog (Capacitor / Apps in Toss IAP SKUs)
const V2_SHOP_PRODUCTS = {
  starter_pack: {
    sku: "com.antguardians.v2.starter",
    name: "신입 사령관 스타터 팩",
    priceLabel: "₩3,300",
    type: "consumable",
    desc: "💎 다이아 600 + 🔥 신화석 15 + 👑 왕국 골드 2,000 (계정 1회 한정)"
  },
  remove_ads: {
    sku: "com.antguardians.v2.royal_vip",
    name: "광고 제거 & VIP 패스 (영구)",
    priceLabel: "₩6,600",
    type: "non_consumable",
    instantGems: 300,
    desc: "전면 광고 제거 · 보상형 즉시 수령(배치별 한도 유지) · 3배속 해금 · 구매 즉시 💎300"
  },
  supply_30d: {
    sku: "com.antguardians.v2.supply_30d",
    name: "30일 여왕의 보급권",
    priceLabel: "₩4,900",
    type: "consumable",
    instantGems: 300,
    dailyGems: 50,
    durationDays: 30,
    desc: "구매 즉시 💎300 + 30일간 매일 💎50 수령 (총 💎1,800 · 비자동갱신)"
  },
  growth_pass: {
    sku: "com.antguardians.v2.growth_pass",
    name: "왕국 성장 패스",
    priceLabel: "₩9,900",
    type: "non_consumable",
    desc: "10단계 웨이브 돌파 누적 보상 2배 (추가 총 💎1,500 + 🔥신화석 29)"
  },
  gem_pack_xs: {
    sku: "com.antguardians.v2.gems_80",
    name: "소형 다이아 주머니 (80)",
    priceLabel: "₩1,100",
    type: "consumable",
    gems: 80,
    desc: "즉시 💎 80 다이아 지급"
  },
  gem_pack_s: {
    sku: "com.antguardians.v2.gems_300",
    name: "다이아 주머니 (300)",
    priceLabel: "₩3,300",
    type: "consumable",
    gems: 300,
    desc: "즉시 💎 300 다이아 지급"
  },
  gem_pack_l: {
    sku: "com.antguardians.v2.gems_1200",
    name: "여왕의 보석함 (1,200)",
    priceLabel: "₩11,000",
    type: "consumable",
    gems: 1200,
    desc: "즉시 💎 1,200 다이아 지급 (+20% 보너스)"
  },
  gem_pack_xl: {
    sku: "com.antguardians.v2.gems_4200",
    name: "여왕의 황금 금고 (4,200)",
    priceLabel: "₩33,000",
    type: "consumable",
    gems: 4200,
    desc: "즉시 💎 4,200 다이아 지급 (+40% 보너스)"
  }
};

// 7-Day Attendance Escalating Rewards (1 claim per calendar day, max 7 days)
const V2_ATTENDANCE_REWARDS = [
  { day: 1, label: "1일차", gold: 300, gems: 0,   mythicStones: 0,  text: "👑 300" },
  { day: 2, label: "2일차", gold: 0,   gems: 80,  mythicStones: 0,  text: "💎 80" },
  { day: 3, label: "3일차", gold: 0,   gems: 0,   mythicStones: 3,  text: "🔥 3" },
  { day: 4, label: "4일차", gold: 600, gems: 0,   mythicStones: 0,  text: "👑 600" },
  { day: 5, label: "5일차", gold: 0,   gems: 150, mythicStones: 0,  text: "💎 150" },
  { day: 6, label: "6일차", gold: 0,   gems: 0,   mythicStones: 5,  text: "🔥 5" },
  { day: 7, label: "7일차", gold: 0,   gems: 300, mythicStones: 10, text: "💎 300 + 🔥 10" }
];

// 4 Daily Missions (auto-reset every calendar day YYYY-MM-DD)
const V2_DAILY_MISSIONS = [
  { id: "play_1",    stat: "play",   target: 1,   title: "작전 1회 플레이 (W3+)",   rewards: { gold: 250, gems: 0,  mythicStones: 0 }, text: "👑 250" },
  { id: "kills_150", stat: "kills",  target: 150, title: "해충 150마리 처치",       rewards: { gold: 0,   gems: 40, mythicStones: 0 }, text: "💎 40" },
  { id: "merge_5",   stat: "merges", target: 5,   title: "개미 3마리 합체 5회",     rewards: { gold: 350, gems: 0,  mythicStones: 0 }, text: "👑 350" },
  { id: "boss_1",    stat: "bosses", target: 1,   title: "보스 1마리 이상 격파",    rewards: { gold: 0,   gems: 60, mythicStones: 2 }, text: "💎 60 + 🔥 2" }
];

// Phase 1.5+: 5 In-Match Dopamine Mini-Quests (auto-completed once per match)
const V2_MATCH_QUESTS = [
  { id: "all_commons",     title: "일반 개미 4종 집합", reward: { coin: 50, stone: 2 }, desc: "서로 다른 일반 등급 개미 4종류 이상 동시 보유" },
  { id: "first_epic",      title: "영웅 개미 첫 확보",  reward: { coin: 30, stone: 1 }, desc: "영웅 등급 개미 1마리 이상 배치" },
  { id: "first_legendary", title: "전설 개미 첫 확보",  reward: { coin: 50, stone: 2 }, desc: "전설 등급 개미 1마리 이상 배치" },
  { id: "first_mythic",    title: "첫 신화 개미 강림",  reward: { coin: 70, stone: 2 }, desc: "신화 등급 개미 1마리 이상 배치" },
  { id: "first_boss",      title: "W10 첫 보스 격파",   reward: { coin: 60, stone: 1 }, desc: "보스 1마리 이상 처치" }
];

// Phase 1.5: 6 Mythic Signature Ultimate VFX Specifications
const V2_MYTHIC_SIGNATURES = {
  inferno_chimera:   { every: 4, kind: "meteor",    radius: 95,  color: "#ef4444", accent: "#fde047", shake: 7,  life: 0.55, label: "유성 폭격!" },
  titanium_colossus: { every: 4, kind: "quake",     radius: 115, color: "#94a3b8", accent: "#38bdf8", shake: 8,  life: 0.55, label: "지진 슬램!" },
  empress_arachne:   { every: 5, kind: "web",       radius: 92,  color: "#c084fc", accent: "#f472b6", shake: 4,  life: 0.60, label: "맹독 거미줄!" },
  atomic_bomber:     { every: 3, kind: "nuke",      radius: 135, color: "#84cc16", accent: "#fde047", shake: 10, life: 0.65, label: "핵폭격!" },
  golden_emperor:    { every: 5, kind: "gold_rain", radius: 85,  color: "#fde047", accent: "#f59e0b", shake: 4,  life: 0.55, label: "황금 소나기!", bonusCoin: 6, waveCoinCap: 12 },
  plasma_storm:      { every: 4, kind: "storm",     radius: 105, color: "#38bdf8", accent: "#a855f7", shake: 6,  life: 0.50, label: "초전도 폭풍!" }
};

// Subterranean Ant Tunnel Maze TD Configuration (9x11 = 99 tiles!)
const V2_TUNNEL_CONFIG = {
  cols: 9,
  rows: 11,
  tileW: 56,
  tileH: 49,
  originX: 18,       // 18 + 9*56 = 522 (540px 캔버스 중앙 정렬, 중앙 열 4 중심 = 270px)
  originY: 42,       // 42 + 11*49 = 581 (상단 침입구 0..42, 하단 여왕의 방 581..640)
  entryCol: 4,       // (4, 0) 초기 침입구 (PREP 중 0행 아무 칸으로 자유 이동 가능)
  entryRow: 0,
  exitCol: 4,        // (4, 10) 초기 여왕방 출구 (PREP 중 10행 아무 칸으로 자유 이동 가능)
  exitRow: 10,
  digCost: 10,       // 흙벽 파내기 비용
  sealRefund: 10,    // 터널 막기 100% 환급
  maxQueenHp: 20,
  bossLeakDmg: 5,
  normalLeakDmg: 1,
  oreGoldReward: 45,
  oreJellyReward: 2
};

// Direct Placement Costs for Tunnel Deck Mode (tunnel_deck — QA 360-run balanced)
const V2_DECK_COSTS = {
  common:    { coin: 30,  stone: 0 },
  rare:      { coin: 85,  stone: 0 },
  epic:      { coin: 220, stone: 1 },
  legendary: { coin: 520, stone: 2 }
};

// ============================================================
// QUP-01: Daily Challenge ("오늘의 개미굴") — Zero-Server UTC Deterministic Seed
// ============================================================
const V2_DAILY_MUTATORS = Object.freeze([
  Object.freeze({
    id: "maze_master",
    name: "미로 장인",
    nameEn: "Maze Architect",
    icon: "⛏️",
    buffText: "굴착 50% 할인(5🪙) · 미로 방어 보너스 ×2",
    debuffText: "해충 이동속도 +15%",
    digCost: 5,
    sealRefund: 5,
    mazeBonusMul: 2.0,
    enemySpdMul: 1.15
  }),
  Object.freeze({
    id: "gold_rush",
    name: "황금 러시",
    nameEn: "Gold Rush",
    icon: "🪙",
    buffText: "시작 코인 +100🪙 · 처치/웨이브 코인 +35%",
    debuffText: "해충 최대 체력 +25%",
    startCoinBonus: 100,
    coinGainMul: 1.35,
    enemyHpMul: 1.25
  }),
  Object.freeze({
    id: "magic_surge",
    name: "마법 폭주",
    nameEn: "Arcane Surge",
    icon: "🔮",
    buffText: "마법 개미 공격력 +45% · 공속 +15%",
    debuffText: "물리 개미 공격력 -20%",
    magicDmgMul: 1.45,
    magicSpdMul: 1.15,
    physDmgMul: 0.80
  }),
  Object.freeze({
    id: "lucky_fever",
    name: "행운 폭발",
    nameEn: "Lucky Fever",
    icon: "🍀",
    buffText: "시작 행운석 +4🍀 · 매 웨이브 +1🍀 · 행운소환 ×1.25",
    debuffText: "코인 소환 비용 +25%",
    startStoneBonus: 4,
    waveClearStone: 1,
    gambleRateMul: 1.25,
    summonCostMul: 1.25
  }),
  Object.freeze({
    id: "boss_blitz",
    name: "보스 강습",
    nameEn: "Boss Blitz",
    icon: "👑",
    buffText: "보스 처치 +2🍀 +80🪙 · 여왕 체력 25",
    debuffText: "5웨이브마다 보스 출현 (W5/10/15/20/25/30)",
    bossInterval: 5,
    bossKillBonusStone: 2,
    bossKillBonusCoin: 80,
    queenMaxHp: 25
  }),
  Object.freeze({
    id: "swift_swarm",
    name: "질풍 해충단",
    nameEn: "Swift Swarm",
    icon: "⚡",
    buffText: "전군 공격속도 +25% · 해충 체력 -25%",
    debuffText: "해충 수 +30% · 이동속도 +20%",
    allAspdMul: 1.25,
    spawnCountMul: 1.30,
    enemySpdMul: 1.20,
    enemyHpMul: 0.75
  })
]);

const V2_DAILY_CHALLENGE_MILESTONES = Object.freeze([
  Object.freeze({ wave: 10, label: "10W 돌파", gold: 300, mythicStones: 0, gems: 0,  text: "👑 300" }),
  Object.freeze({ wave: 20, label: "20W 돌파", gold: 500, mythicStones: 2, gems: 0,  text: "👑 500 + 🔥 2" }),
  Object.freeze({ wave: 30, label: "30W 완주", gold: 800, mythicStones: 3, gems: 20, text: "👑 800 + 🔥 3 + 💎 20" })
]);

function v2Fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function v2Mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getUtcDateKey(date = new Date()) {
  const d = (date instanceof Date && !Number.isNaN(date.getTime())) ? date : new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function _shiftUtcDateKey(dateKey, deltaDays) {
  const m = typeof dateKey === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return getUtcDateKey();
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function _getDailyMutatorIndex(dateKey, depth = 0) {
  const seed = v2Fnv1a32(`ant-daily-v2:${dateKey}`);
  const rng = v2Mulberry32(seed);
  rng(); // consume layoutIdx roll
  const rawIdx = Math.floor(rng() * V2_DAILY_MUTATORS.length);
  if (depth >= 14) return rawIdx;
  const prevIdx = _getDailyMutatorIndex(_shiftUtcDateKey(dateKey, -1), depth + 1);
  return rawIdx === prevIdx ? (rawIdx + 1) % V2_DAILY_MUTATORS.length : rawIdx;
}

function getDailyChallengeSpec(dateKey = getUtcDateKey()) {
  const key = (typeof dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) ? dateKey : getUtcDateKey();
  const seed = v2Fnv1a32(`ant-daily-v2:${key}`);
  const rng = v2Mulberry32(seed);
  const layoutIdx = Math.floor(rng() * 49);
  const entryCol = 1 + Math.floor(layoutIdx / 7);
  const exitCol = 1 + (layoutIdx % 7);
  rng(); // consume raw mutator roll for deterministic bossSchedule alignment
  const mutatorIdx = _getDailyMutatorIndex(key, 0);
  const mutator = V2_DAILY_MUTATORS[mutatorIdx];
  const bossSchedule = createRandomBossSchedule(rng).slice(0, 3);
  return {
    dateKey: key,
    seed,
    layoutIdx,
    entryCol,
    exitCol,
    mutatorIdx,
    mutator,
    bossSchedule,
    maxWave: 30,
    maxAttempts: 3
  };
}
