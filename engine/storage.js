// ============================================================
// Ant Guardians V2 — Atomic Save Manager & Profile Sanitizer
// Isolated key `ant_v2_save` + mirror backup `ant_v2_save_bak`
// ============================================================

const V2_SAVE_KEY = "ant_v2_save";
const V2_SAVE_BAK_KEY = "ant_v2_save_bak";
const V2_SAVE_VERSION = 2;

function createEmptyDailyAdCounts() {
  const counts = {};
  if (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS) {
    for (const key of Object.keys(V2_AD_PLACEMENTS)) {
      counts[key] = 0;
    }
  } else {
    counts.result_double = 0;
    counts.emergency_supply = 0;
    counts.shop_free_gems = 0;
    counts.revive_queen = 0;
    counts.speed3_run = 0;
    counts.daily_challenge_retry = 0;
    counts.maze_hint = 0;
    counts.daily_double = 0;
  }
  return counts;
}

function createDefaultV2Save() {
  const units = {};
  Object.values(V2_UNITS).forEach((u) => {
    units[u.id] = {
      unlocked: u.rarity !== "mythic" || !!u.defaultUnlocked,
      level: 1,
      shards: 0
    };
  });
  const treasures = {};
  Object.keys(V2_TREASURES).forEach((id) => {
    treasures[id] = { level: 0, copies: 0 };
  });
  return {
    version: V2_SAVE_VERSION,
    gold: 600,
    gems: 400,
    mythicStones: 5,
    recruitPity: 0,
    gacha: {
      totalPulls: 0,
      pityCount: 0,
      tutorialFreeClaimed: false,
      firstPityUsed: false
    },
    clearedDiffs: [],
    bestWave: { normal: 0, hard: 0, hell: 0 },
    units,
    treasures,
    vip: false,
    growthPass: false,
    starterClaimed: false,
    growthMilestonesClaimed: [],
    growthPassMilestonesClaimed: [],
    dailyDate: "",
    dailyAdsUsed: 0,
    dailyAdCounts: createEmptyDailyAdCounts(),
    dailyInterstitials: 0,
    dailyVipClaimed: false,
    dailyFreeClaimed: false,
    supplyPass: { activeUntilDate: "", lastClaimDate: "" },
    hasPurchased: false,
    totalMatchesPlayed: 0,
    lang: "",
    muted: false,
    bgmMuted: false,
    tutorialDone: false,
    attendance: { claimedDays: 0, lastClaimDate: "" },
    dailyMissions: {
      date: "",
      progress: { play: 0, kills: 0, merges: 0, bosses: 0 },
      claimed: []
    },
    dailyChallenge: {
      dateKey: "",
      attemptsUsed: 0,
      bestWave: 0,
      claimedMilestones: [],
      streak: 0,
      lastPlayedDate: ""
    },
    playerName: "사령관",
    pvpTrophies: 0,
    pvpWins: 0,
    pvpLosses: 0,
    aiPvpWins: 0,
    coopClears: 0,
    wsUrl: "",
    processedOrderIds: [],
    analytics: { anonId: "", firstInstallDate: "" }
  };
}

function sanitizeV2Save(raw) {
  const def = createDefaultV2Save();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return def;

  const posInt = (v, fallback = 0, max = 999999999) =>
    (typeof v === "number" && Number.isFinite(v)) ? Math.max(0, Math.min(max, Math.floor(v))) : fallback;

  def.gold = posInt(raw.gold, def.gold);
  def.gems = posInt(raw.gems, def.gems);
  def.mythicStones = posInt(raw.mythicStones, def.mythicStones);
  def.recruitPity = posInt(raw.recruitPity, 0, 9);
  if (raw.gacha && typeof raw.gacha === "object") {
    def.gacha = {
      totalPulls: posInt(raw.gacha.totalPulls, 0, 999999),
      pityCount: posInt(raw.gacha.pityCount, 0, 20),
      tutorialFreeClaimed: !!raw.gacha.tutorialFreeClaimed,
      firstPityUsed: !!raw.gacha.firstPityUsed
    };
  }
  def.clearedDiffs = Array.isArray(raw.clearedDiffs)
    ? Array.from(new Set(raw.clearedDiffs.filter(d => typeof d === "string" && V2_DIFFICULTIES[d])))
    : [];

  if (raw.bestWave && typeof raw.bestWave === "object") {
    for (const d of ["normal", "hard", "hell"]) {
      def.bestWave[d] = posInt(raw.bestWave[d], 0, 100);
    }
  }
  if (raw.units && typeof raw.units === "object") {
    for (const [id, uDef] of Object.entries(V2_UNITS)) {
      const u = raw.units[id];
      if (u && typeof u === "object") {
        def.units[id] = {
          unlocked: uDef.rarity !== "mythic" || !!uDef.defaultUnlocked || !!u.unlocked,
          level: Math.max(1, posInt(u.level, 1, V2_CONFIG.maxCardLevel)),
          shards: posInt(u.shards, 0, 99999)
        };
      }
    }
  }
  if (raw.treasures && typeof raw.treasures === "object") {
    for (const id of Object.keys(V2_TREASURES)) {
      const t = raw.treasures[id];
      if (t && typeof t === "object") {
        def.treasures[id] = {
          level: posInt(t.level, 0, V2_CONFIG.maxTreasureLevel),
          copies: posInt(t.copies, 0, 9999)
        };
      }
    }
  }

  def.vip = !!raw.vip;
  def.growthPass = !!raw.growthPass;
  def.starterClaimed = !!raw.starterClaimed;
  def.growthMilestonesClaimed = Array.isArray(raw.growthMilestonesClaimed)
    ? Array.from(new Set(raw.growthMilestonesClaimed.filter(x => typeof x === "number" && Number.isFinite(x))))
    : [];
  def.growthPassMilestonesClaimed = Array.isArray(raw.growthPassMilestonesClaimed)
    ? Array.from(new Set(raw.growthPassMilestonesClaimed.filter(x => typeof x === "number" && Number.isFinite(x))))
    : [];
  def.dailyDate = typeof raw.dailyDate === "string" ? raw.dailyDate : "";
  def.dailyAdsUsed = posInt(raw.dailyAdsUsed, 0, V2_CONFIG.dailyAdCap);
  const rawCounts = (raw.dailyAdCounts && typeof raw.dailyAdCounts === "object") ? raw.dailyAdCounts : {};
  const cleanCounts = createEmptyDailyAdCounts();
  for (const key of Object.keys(cleanCounts)) {
    const cap = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS[key])
      ? V2_AD_PLACEMENTS[key].dailyCap
      : V2_CONFIG.dailyAdCap;
    cleanCounts[key] = posInt(rawCounts[key], 0, cap);
  }
  def.dailyAdCounts = cleanCounts;
  def.dailyInterstitials = posInt(raw.dailyInterstitials, 0, 6);
  def.dailyVipClaimed = !!raw.dailyVipClaimed;
  def.dailyFreeClaimed = !!raw.dailyFreeClaimed;
  if (raw.supplyPass && typeof raw.supplyPass === "object") {
    def.supplyPass = {
      activeUntilDate: isValidV2DateKey(raw.supplyPass.activeUntilDate) ? raw.supplyPass.activeUntilDate : "",
      lastClaimDate: isValidV2DateKey(raw.supplyPass.lastClaimDate) ? raw.supplyPass.lastClaimDate : ""
    };
  }
  def.hasPurchased = !!(raw.hasPurchased || def.vip || def.growthPass || def.starterClaimed || def.supplyPass.activeUntilDate);
  def.lang = (raw.lang === "ko" || raw.lang === "en") ? raw.lang : "";
  def.muted = !!raw.muted;
  def.bgmMuted = !!raw.bgmMuted;
  def.playerName = sanitizePlayerName(raw.playerName);
  def.pvpTrophies = posInt(raw.pvpTrophies, 0, 99999);
  def.pvpWins = posInt(raw.pvpWins, 0, 999999);
  def.pvpLosses = posInt(raw.pvpLosses, 0, 999999);
  def.aiPvpWins = posInt(raw.aiPvpWins, 0, 999999);
  def.coopClears = posInt(raw.coopClears, 0, 999999);
  def.wsUrl = sanitizeWsUrl(raw.wsUrl);

  // Tutorial flag: preserve explicit boolean; only auto-skip for legacy saves with prior play history!
  const hasPriorHistory =
    def.bestWave.normal > 0 || def.bestWave.hard > 0 || def.bestWave.hell > 0 ||
    def.clearedDiffs.length > 0 || def.coopClears > 0 ||
    def.pvpWins > 0 || def.pvpLosses > 0 || def.aiPvpWins > 0;
  def.tutorialDone = typeof raw.tutorialDone === "boolean" ? raw.tutorialDone : hasPriorHistory;

  // v1 -> v2 migration: only infer totalMatchesPlayed >= 3 for legacy v1 saves lacking the field
  const rawVer = Number(raw.version) || 1;
  if (rawVer < 2 && typeof raw.totalMatchesPlayed !== "number") {
    def.totalMatchesPlayed = hasPriorHistory ? 3 : 0;
  } else {
    def.totalMatchesPlayed = posInt(raw.totalMatchesPlayed, 0, 999999);
  }

  const isDateKey = (s) => isValidV2DateKey(s);
  if (raw.attendance && typeof raw.attendance === "object") {
    def.attendance = {
      claimedDays: posInt(raw.attendance.claimedDays, 0, 7),
      lastClaimDate: isDateKey(raw.attendance.lastClaimDate) ? raw.attendance.lastClaimDate : ""
    };
  }
  if (raw.dailyMissions && typeof raw.dailyMissions === "object") {
    const validIds = new Set((typeof V2_DAILY_MISSIONS !== "undefined" ? V2_DAILY_MISSIONS : []).map(m => m.id));
    const p = raw.dailyMissions.progress && typeof raw.dailyMissions.progress === "object" ? raw.dailyMissions.progress : {};
    def.dailyMissions = {
      date: isDateKey(raw.dailyMissions.date) ? raw.dailyMissions.date : "",
      progress: {
        play: posInt(p.play, 0, 999),
        kills: posInt(p.kills, 0, 999999),
        merges: posInt(p.merges, 0, 99999),
        bosses: posInt(p.bosses, 0, 9999)
      },
      claimed: Array.isArray(raw.dailyMissions.claimed)
        ? Array.from(new Set(raw.dailyMissions.claimed.filter(id => typeof id === "string" && validIds.has(id))))
        : []
    };
  }
  if (raw.dailyChallenge && typeof raw.dailyChallenge === "object") {
    const dc = raw.dailyChallenge;
    const validMs = new Set([10, 20, 30]);
    def.dailyChallenge = {
      dateKey: isDateKey(dc.dateKey) ? dc.dateKey : "",
      attemptsUsed: posInt(dc.attemptsUsed, 0, 3),
      bestWave: posInt(dc.bestWave, 0, 30),
      claimedMilestones: Array.isArray(dc.claimedMilestones)
        ? Array.from(new Set(dc.claimedMilestones.map(Number).filter(x => validMs.has(x)))).sort((a, b) => a - b)
        : [],
      streak: posInt(dc.streak, 0, 9999),
      lastPlayedDate: isDateKey(dc.lastPlayedDate) ? dc.lastPlayedDate : ""
    };
  }
  if (Array.isArray(raw.processedOrderIds)) {
    const cleanedOrders = Array.from(new Set(
      raw.processedOrderIds
        .filter(id => typeof id === "string")
        .map(id => id.trim().slice(0, 64))
        .filter(Boolean)
    ));
    def.processedOrderIds = cleanedOrders.slice(-50);
  }
  if (raw.analytics && typeof raw.analytics === "object") {
    const rawAnon = typeof raw.analytics.anonId === "string"
      ? raw.analytics.anonId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)
      : "";
    def.analytics = {
      anonId: rawAnon,
      firstInstallDate: isDateKey(raw.analytics.firstInstallDate) ? raw.analytics.firstInstallDate : ""
    };
  }
  def.lang = (raw.lang === "ko" || raw.lang === "en") ? raw.lang : "";
  return def;
}

function isValidV2DateKey(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const parts = s.split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.getUTCFullYear() === parts[0] && dt.getUTCMonth() === parts[1] - 1 && dt.getUTCDate() === parts[2];
}

function sanitizePlayerName(name) {
  if (typeof name !== "string") return "사령관";
  const cleaned = name.replace(/[<>&"'`\x00-\x1F\x7F]/g, "").trim().slice(0, 14);
  return cleaned || "사령관";
}

function sanitizeWsUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim().slice(0, 256);
  if (/^wss?:\/\/[^\s<>]+$/i.test(trimmed)) return trimmed;
  return "";
}

function createProfileSnapshot(save) {
  const s = sanitizeV2Save(save);
  const units = {};
  for (const [id, u] of Object.entries(s.units)) {
    units[id] = { unlocked: !!u.unlocked, level: Math.max(1, Math.min(V2_CONFIG.maxCardLevel, u.level || 1)) };
  }
  const treasures = {};
  for (const [id, t] of Object.entries(s.treasures)) {
    treasures[id] = { level: Math.max(0, Math.min(V2_CONFIG.maxTreasureLevel, t.level || 0)) };
  }
  return {
    playerName: s.playerName,
    pvpTrophies: s.pvpTrophies,
    units,
    treasures
  };
}

function sanitizeProfileSnapshot(raw) {
  const base = createProfileSnapshot(createDefaultV2Save());
  if (!raw || typeof raw !== "object") return base;
  base.playerName = sanitizePlayerName(raw.playerName);
  base.pvpTrophies = (typeof raw.pvpTrophies === "number" && Number.isFinite(raw.pvpTrophies))
    ? Math.max(0, Math.min(99999, Math.floor(raw.pvpTrophies))) : 0;
  if (raw.units && typeof raw.units === "object") {
    for (const [id, def] of Object.entries(V2_UNITS)) {
      const u = raw.units[id];
      if (u && typeof u === "object") {
        base.units[id] = {
          unlocked: def.rarity !== "mythic" || !!def.defaultUnlocked || !!u.unlocked,
          level: (typeof u.level === "number" && Number.isFinite(u.level))
            ? Math.max(1, Math.min(V2_CONFIG.maxCardLevel, Math.floor(u.level))) : 1
        };
      }
    }
  }
  if (raw.treasures && typeof raw.treasures === "object") {
    for (const id of Object.keys(V2_TREASURES)) {
      const t = raw.treasures[id];
      if (t && typeof t === "object") {
        base.treasures[id] = {
          level: (typeof t.level === "number" && Number.isFinite(t.level))
            ? Math.max(0, Math.min(V2_CONFIG.maxTreasureLevel, Math.floor(t.level))) : 0
        };
      }
    }
  }
  return base;
}

const V2Storage = {
  getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },

  getUtcTodayKey(date = new Date()) {
    if (typeof getUtcDateKey === "function") return getUtcDateKey(date);
    const d = (date instanceof Date && !Number.isNaN(date.getTime())) ? date : new Date();
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  },

  ensureDailyChallengeReset(save, todayUtc = this.getUtcTodayKey()) {
    if (!save || typeof save !== "object") return false;
    let changed = false;
    if (!save.dailyChallenge || typeof save.dailyChallenge !== "object") {
      save.dailyChallenge = {
        dateKey: todayUtc,
        attemptsUsed: 0,
        bestWave: 0,
        claimedMilestones: [],
        streak: 0,
        lastPlayedDate: ""
      };
      return true;
    }
    const dc = save.dailyChallenge;
    if (dc.dateKey !== todayUtc) {
      const yesterdayUtc = this.addCalendarDays(todayUtc, -1);
      dc.dateKey = todayUtc;
      dc.attemptsUsed = 0;
      dc.bestWave = 0;
      dc.claimedMilestones = [];
      if (dc.lastPlayedDate !== yesterdayUtc && dc.lastPlayedDate !== todayUtc) {
        dc.streak = 0;
      }
      changed = true;
    }
    return changed;
  },

  recordDailyChallengeAttempt(save, todayUtc = this.getUtcTodayKey()) {
    if (!save || typeof save !== "object") return false;
    this.ensureDailyChallengeReset(save, todayUtc);
    const dc = save.dailyChallenge;
    if (dc.attemptsUsed >= 3) return false;
    dc.attemptsUsed = Math.min(3, (dc.attemptsUsed || 0) + 1);
    if (dc.lastPlayedDate !== todayUtc) {
      const yesterdayUtc = this.addCalendarDays(todayUtc, -1);
      dc.streak = dc.lastPlayedDate === yesterdayUtc ? (dc.streak || 0) + 1 : 1;
      dc.lastPlayedDate = todayUtc;
    }
    this.save(save);
    return true;
  },

  recordDailyChallengeProgress(save, clearedWave, isVictory = false, todayUtc = this.getUtcTodayKey()) {
    if (!save || typeof save !== "object") return 0;
    this.ensureDailyChallengeReset(save, todayUtc);
    const dc = save.dailyChallenge;
    const scoreWave = isVictory ? 30 : Math.max(0, Math.min(30, Math.floor(Number(clearedWave) || 0)));
    if (scoreWave > (dc.bestWave || 0)) {
      dc.bestWave = scoreWave;
    }
    this.save(save);
    return dc.bestWave;
  },

  claimDailyChallengeMilestone(save, milestoneWave, todayUtc = this.getUtcTodayKey()) {
    if (!save || typeof save !== "object" || typeof V2_DAILY_CHALLENGE_MILESTONES === "undefined") return null;
    this.ensureDailyChallengeReset(save, todayUtc);
    const dc = save.dailyChallenge;
    const ms = V2_DAILY_CHALLENGE_MILESTONES.find((m) => m.wave === milestoneWave);
    if (!ms) return null;
    if ((dc.bestWave || 0) < ms.wave) return null;
    if (!Array.isArray(dc.claimedMilestones)) dc.claimedMilestones = [];
    if (dc.claimedMilestones.includes(ms.wave)) return null;
    dc.claimedMilestones.push(ms.wave);
    dc.claimedMilestones.sort((a, b) => a - b);
    save.gold = (save.gold || 0) + ms.gold;
    save.mythicStones = (save.mythicStones || 0) + ms.mythicStones;
    save.gems = (save.gems || 0) + ms.gems;
    this.save(save);
    return ms;
  },

  isValidDateKey(s) {
    return isValidV2DateKey(s);
  },

  addCalendarDays(dateKey, deltaDays) {
    if (!isValidV2DateKey(dateKey) || !Number.isFinite(deltaDays)) return this.getTodayKey();
    const parts = dateKey.split("-").map(Number);
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + Math.trunc(deltaDays)));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  },

  diffCalendarDays(fromKey, toKey) {
    if (!isValidV2DateKey(fromKey) || !isValidV2DateKey(toKey)) return 0;
    const a = fromKey.split("-").map(Number);
    const b = toKey.split("-").map(Number);
    const diff = Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
    return Math.max(0, diff);
  },

  isSupplyPassActive(save, today = this.getTodayKey()) {
    return !!(
      save &&
      save.supplyPass &&
      isValidV2DateKey(save.supplyPass.activeUntilDate) &&
      save.supplyPass.activeUntilDate >= today
    );
  },

  getSupplyPassDaysRemaining(save, today = this.getTodayKey()) {
    if (!this.isSupplyPassActive(save, today)) return 0;
    return this.diffCalendarDays(today, save.supplyPass.activeUntilDate) + 1;
  },

  canClaimDailySupply(save, today = this.getTodayKey()) {
    if (!this.isSupplyPassActive(save, today)) return false;
    return save.supplyPass.lastClaimDate !== today;
  },

  extendSupplyPass(save, durationDays = 30, today = this.getTodayKey()) {
    if (!save || typeof save !== "object") return "";
    if (!save.supplyPass || typeof save.supplyPass !== "object") {
      save.supplyPass = { activeUntilDate: "", lastClaimDate: "" };
    }
    const days = Math.max(1, Math.floor(Number(durationDays) || 30));
    if (this.isSupplyPassActive(save, today)) {
      // Active extension: add exact durationDays after current inclusive end date
      save.supplyPass.activeUntilDate = this.addCalendarDays(save.supplyPass.activeUntilDate, days);
    } else {
      // Fresh/expired purchase: today inclusive + (days - 1) = exact 30 daily claims (never 31!)
      save.supplyPass.activeUntilDate = this.addCalendarDays(today, days - 1);
    }
    return save.supplyPass.activeUntilDate;
  },

  syncDailyReset(save) {
    if (!save) return false;
    const today = this.getTodayKey();
    let changed = false;
    if (save.dailyDate !== today) {
      save.dailyDate = today;
      save.dailyAdsUsed = 0;
      save.dailyAdCounts = createEmptyDailyAdCounts();
      save.dailyInterstitials = 0;
      save.dailyVipClaimed = false;
      save.dailyFreeClaimed = false;
      changed = true;
    } else if (!save.dailyAdCounts || typeof save.dailyAdCounts !== "object") {
      save.dailyAdCounts = createEmptyDailyAdCounts();
      changed = true;
    }
    if (!save.supplyPass || typeof save.supplyPass !== "object") {
      save.supplyPass = { activeUntilDate: "", lastClaimDate: "" };
      changed = true;
    }
    // Check dailyMissions independently so migrated players get initialized without resetting attendance!
    if (!save.dailyMissions || save.dailyMissions.date !== today) {
      save.dailyMissions = {
        date: today,
        progress: { play: 0, kills: 0, merges: 0, bosses: 0 },
        claimed: []
      };
      changed = true;
    }
    if (!save.attendance || typeof save.attendance !== "object") {
      save.attendance = { claimedDays: 0, lastClaimDate: "" };
      changed = true;
    }
    if (this.ensureDailyChallengeReset(save)) {
      changed = true;
    }
    return changed;
  },

  load() {
    let parsed = null;
    for (const key of [V2_SAVE_KEY, V2_SAVE_BAK_KEY]) {
      try {
        if (typeof localStorage === "undefined") break;
        const txt = localStorage.getItem(key);
        if (!txt) continue;
        parsed = JSON.parse(txt);
        if (parsed && typeof parsed === "object") break;
      } catch (_) {
        parsed = null;
      }
    }
    const save = sanitizeV2Save(parsed);
    this.syncDailyReset(save);
    return save;
  },

  computeProgressScore(save) {
    if (!save || typeof save !== "object") return 0;
    const s = sanitizeV2Save(save);
    let unitLevels = 0;
    let unlockedCount = 0;
    for (const u of Object.values(s.units)) {
      if (u && u.unlocked) {
        unlockedCount += 1;
        unitLevels += Math.max(0, (u.level || 1) - 1);
      }
    }
    let treasureLevels = 0;
    for (const t of Object.values(s.treasures)) {
      treasureLevels += (t && t.level) || 0;
    }
    const waveScore = ((s.bestWave && s.bestWave.normal) || 0)
      + ((s.bestWave && s.bestWave.hard) || 0) * 2
      + ((s.bestWave && s.bestWave.hell) || 0) * 3;
    return (
      (s.totalMatchesPlayed || 0) * 50 +
      waveScore * 20 +
      (s.clearedDiffs ? s.clearedDiffs.length : 0) * 500 +
      unlockedCount * 100 +
      unitLevels * 40 +
      treasureLevels * 80 +
      (s.gems || 0) * 0.5 +
      (s.gold || 0) * 0.1 +
      (s.mythicStones || 0) * 30 +
      (s.vip ? 2000 : 0) +
      (s.growthPass ? 1500 : 0) +
      (s.starterClaimed ? 1000 : 0) +
      (s.tutorialDone ? 10 : 0)
    );
  },

  mergeCloudSave(localSave, rawCloud) {
    const localClean = sanitizeV2Save(localSave);
    if (!rawCloud || typeof rawCloud !== "object" || Array.isArray(rawCloud)) {
      return { merged: false, save: localClean };
    }
    const cloudClean = sanitizeV2Save(rawCloud);
    const localScore = this.computeProgressScore(localClean);
    const cloudScore = this.computeProgressScore(cloudClean);
    const localIsFresh = localClean.totalMatchesPlayed === 0
      && !localClean.tutorialDone
      && ((localClean.bestWave && localClean.bestWave.normal) || 0) === 0;
    if (!(cloudScore > localScore || (localIsFresh && cloudScore >= localScore && cloudScore > this.computeProgressScore(createDefaultV2Save())))) {
      return { merged: false, save: localClean };
    }
    // Adopt cloud progress while preserving monotonic entitlements & explicit local language choice
    const merged = sanitizeV2Save(cloudClean);
    merged.vip = !!(merged.vip || localClean.vip);
    merged.growthPass = !!(merged.growthPass || localClean.growthPass);
    merged.starterClaimed = !!(merged.starterClaimed || localClean.starterClaimed);
    merged.hasPurchased = !!(merged.hasPurchased || localClean.hasPurchased);
    merged.tutorialDone = !!(merged.tutorialDone || localClean.tutorialDone);
    if (localClean.gacha && merged.gacha) {
      merged.gacha.tutorialFreeClaimed = !!(merged.gacha.tutorialFreeClaimed || localClean.gacha.tutorialFreeClaimed);
      merged.gacha.firstPityUsed = !!(merged.gacha.firstPityUsed || localClean.gacha.firstPityUsed);
      merged.gacha.totalPulls = Math.max(merged.gacha.totalPulls || 0, localClean.gacha.totalPulls || 0);
    }
    for (const mId of (V2_UNITS_BY_RARITY.mythic || [])) {
      if (localClean.units && localClean.units[mId] && localClean.units[mId].unlocked && merged.units[mId]) {
        merged.units[mId].unlocked = true;
      }
    }
    merged.processedOrderIds = Array.from(new Set(
      (merged.processedOrderIds || []).concat(localClean.processedOrderIds || [])
    )).slice(-50);
    if (localClean.lang === "ko" || localClean.lang === "en") {
      merged.lang = localClean.lang;
    }
    this.syncDailyReset(merged);
    return { merged: true, save: merged };
  },

  save(data, opts = {}) {
    const clean = sanitizeV2Save(data);
    try {
      if (typeof localStorage === "undefined") return false;
      const str = JSON.stringify(clean);
      localStorage.setItem(V2_SAVE_KEY, str);
      localStorage.setItem(V2_SAVE_BAK_KEY, str);
      if (
        !(opts && opts.skipCloud) &&
        typeof window !== "undefined" &&
        window.V2Bridge &&
        typeof window.V2Bridge.saveCloudData === "function"
      ) {
        window.V2Bridge.saveCloudData(str);
      }
      return true;
    } catch (_) {
      return false;
    }
  },

  getUnlockedMythicIds(save) {
    const ids = (typeof V2_UNITS_BY_RARITY !== "undefined" && V2_UNITS_BY_RARITY.mythic) || [];
    return ids.filter((id) => !!(save && save.units && save.units[id] && save.units[id].unlocked));
  },

  getLockedMythicIds(save) {
    const ids = (typeof V2_UNITS_BY_RARITY !== "undefined" && V2_UNITS_BY_RARITY.mythic) || [];
    return ids.filter((id) => !(save && save.units && save.units[id] && save.units[id].unlocked));
  },

  getMythicPityLimit(save) {
    const cfg = (typeof V2_MYTHIC_GACHA !== "undefined") ? V2_MYTHIC_GACHA : { firstPity: 10, normalPity: 20 };
    return (save && save.gacha && save.gacha.firstPityUsed) ? cfg.normalPity : cfg.firstPity;
  },

  canUseDailyAd(save, placementKey) {
    if (!save || typeof save !== "object") return false;
    this.syncDailyReset(save);
    const placement = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS[placementKey]) || { dailyCap: 5 };
    const used = (save.dailyAdCounts && save.dailyAdCounts[placementKey]) || 0;
    return used < placement.dailyCap;
  },

  getRemainingDailyAds(save, placementKey) {
    if (!save || typeof save !== "object") return 0;
    this.syncDailyReset(save);
    const placement = (typeof V2_AD_PLACEMENTS !== "undefined" && V2_AD_PLACEMENTS[placementKey]) || { dailyCap: 5 };
    const used = (save.dailyAdCounts && save.dailyAdCounts[placementKey]) || 0;
    return Math.max(0, placement.dailyCap - used);
  },

  recordDailyAd(save, placementKey) {
    if (!save || typeof save !== "object") return false;
    this.syncDailyReset(save);
    if (!save.dailyAdCounts) save.dailyAdCounts = createEmptyDailyAdCounts();
    save.dailyAdCounts[placementKey] = (save.dailyAdCounts[placementKey] || 0) + 1;
    save.dailyAdsUsed = Math.min(V2_CONFIG.dailyAdCap, (save.dailyAdsUsed || 0) + 1);
    this.save(save);
    return true;
  },

  pullMythicGacha(save, count = 1, opts = {}) {
    if (!save || typeof save !== "object") return { ok: false, reason: "no_save" };
    if (!save.gacha || typeof save.gacha !== "object") {
      save.gacha = { totalPulls: 0, pityCount: 0, tutorialFreeClaimed: false, firstPityUsed: false };
    }
    const cfg = (typeof V2_MYTHIC_GACHA !== "undefined") ? V2_MYTHIC_GACHA : {
      singleGems: 100, tenGems: 900, firstPity: 10, normalPity: 20,
      mythicRate: 0.05, stoneRate: 0.20, shardRate: 0.35, goldRate: 0.40, dupMythicStones: 10
    };
    const rng = (opts && typeof opts.rng === "function") ? opts.rng : Math.random;
    const isTutorialFree = !!(opts && opts.tutorialFree);
    const n = isTutorialFree ? 1 : (count === 10 ? 10 : 1);

    if (isTutorialFree) {
      if (save.gacha.tutorialFreeClaimed) return { ok: false, reason: "already_claimed" };
      save.gacha.tutorialFreeClaimed = true;
    } else {
      const cost = n === 10 ? cfg.tenGems : cfg.singleGems;
      if ((save.gems || 0) < cost) return { ok: false, reason: "not_enough_gems", cost };
      save.gems = (save.gems || 0) - cost;
    }

    const results = [];
    const newMythics = [];
    let totalGold = 0;
    let totalStones = 0;
    let totalShards = 0;

    const shardPool = []
      .concat((V2_UNITS_BY_RARITY && V2_UNITS_BY_RARITY.legendary) || [])
      .concat((V2_UNITS_BY_RARITY && V2_UNITS_BY_RARITY.epic) || []);

    for (let i = 0; i < n; i++) {
      const locked = this.getLockedMythicIds(save);
      if (isTutorialFree) {
        save.gacha.totalPulls = (save.gacha.totalPulls || 0) + 1;
        if (locked.length > 0) {
          const pick = locked[Math.floor(rng() * locked.length)];
          if (!save.units[pick]) save.units[pick] = { unlocked: true, level: 1, shards: 0 };
          save.units[pick].unlocked = true;
          newMythics.push(pick);
          results.push({ type: "mythic_unlock", unitId: pick, isTutorial: true });
        } else {
          save.mythicStones = (save.mythicStones || 0) + cfg.dupMythicStones;
          totalStones += cfg.dupMythicStones;
          results.push({ type: "mythic_dup", stones: cfg.dupMythicStones });
        }
        continue;
      }

      save.gacha.totalPulls = (save.gacha.totalPulls || 0) + 1;
      save.gacha.pityCount = (save.gacha.pityCount || 0) + 1;
      const pityLimit = this.getMythicPityLimit(save);
      const roll = rng();
      const hitMythic = save.gacha.pityCount >= pityLimit || roll < cfg.mythicRate;

      if (hitMythic) {
        const wasPity = save.gacha.pityCount >= pityLimit;
        save.gacha.pityCount = 0;
        if (!save.gacha.firstPityUsed) save.gacha.firstPityUsed = true;
        if (locked.length > 0) {
          const pick = locked[Math.floor(rng() * locked.length)];
          if (!save.units[pick]) save.units[pick] = { unlocked: true, level: 1, shards: 0 };
          save.units[pick].unlocked = true;
          newMythics.push(pick);
          results.push({ type: "mythic_unlock", unitId: pick, pity: wasPity });
        } else {
          save.mythicStones = (save.mythicStones || 0) + cfg.dupMythicStones;
          totalStones += cfg.dupMythicStones;
          results.push({ type: "mythic_dup", stones: cfg.dupMythicStones, pity: wasPity });
        }
      } else if (roll < cfg.mythicRate + cfg.stoneRate) {
        const qty = 3 + Math.floor(rng() * 3); // 3~5
        save.mythicStones = (save.mythicStones || 0) + qty;
        totalStones += qty;
        results.push({ type: "mythic_stones", stones: qty });
      } else if (roll < cfg.mythicRate + cfg.stoneRate + cfg.shardRate) {
        const uId = shardPool.length > 0 ? shardPool[Math.floor(rng() * shardPool.length)] : "warlord_ant";
        const qty = 4 + Math.floor(rng() * 3); // 4~6 shards + 120G
        if (!save.units[uId]) save.units[uId] = { unlocked: true, level: 1, shards: 0 };
        save.units[uId].shards = (save.units[uId].shards || 0) + qty;
        save.gold = (save.gold || 0) + 120;
        totalShards += qty;
        totalGold += 120;
        results.push({ type: "shards", unitId: uId, qty, bonusGold: 120 });
      } else {
        const gQty = 250 + Math.floor(rng() * 8) * 50; // 250~600
        save.gold = (save.gold || 0) + gQty;
        totalGold += gQty;
        results.push({ type: "gold", gold: gQty });
      }
    }

    this.save(save);
    return {
      ok: true,
      count: n,
      isTutorialFree,
      results,
      newMythics,
      summary: { totalGold, totalStones, totalShards },
      pityCount: save.gacha.pityCount,
      pityLimit: this.getMythicPityLimit(save),
      unlockedCount: this.getUnlockedMythicIds(save).length
    };
  },

  reset() {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(V2_SAVE_KEY);
        localStorage.removeItem(V2_SAVE_BAK_KEY);
      }
    } catch (_) {}
    return createDefaultV2Save();
  }
};
