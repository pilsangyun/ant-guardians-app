// Expose classic global lexical const/class bindings onto window for ES Module access
(function exposeAntGuardiansEngine() {
  if (typeof V2_CONFIG !== "undefined") window.V2_CONFIG = V2_CONFIG;
  if (typeof V2_RARITIES !== "undefined") window.V2_RARITIES = V2_RARITIES;
  if (typeof V2_UNITS !== "undefined") window.V2_UNITS = V2_UNITS;
  if (typeof V2_UNITS_BY_RARITY !== "undefined") window.V2_UNITS_BY_RARITY = V2_UNITS_BY_RARITY;
  if (typeof V2_DIFFICULTIES !== "undefined") window.V2_DIFFICULTIES = V2_DIFFICULTIES;
  if (typeof V2_GAMBLE_TIERS !== "undefined") window.V2_GAMBLE_TIERS = V2_GAMBLE_TIERS;
  if (typeof V2_IN_MATCH_UPGRADES !== "undefined") window.V2_IN_MATCH_UPGRADES = V2_IN_MATCH_UPGRADES;
  if (typeof V2_TUNNEL_CONFIG !== "undefined") window.V2_TUNNEL_CONFIG = V2_TUNNEL_CONFIG;
  if (typeof V2_TREASURES !== "undefined") window.V2_TREASURES = V2_TREASURES;
  if (typeof V2_BOSS_NAMES !== "undefined") window.V2_BOSS_NAMES = V2_BOSS_NAMES;
  if (typeof V2_DAILY_MUTATORS !== "undefined") window.V2_DAILY_MUTATORS = V2_DAILY_MUTATORS;
  if (typeof V2_DAILY_CHALLENGE_MILESTONES !== "undefined") window.V2_DAILY_CHALLENGE_MILESTONES = V2_DAILY_CHALLENGE_MILESTONES;
  if (typeof V2_MYTHIC_GACHA !== "undefined") window.V2_MYTHIC_GACHA = V2_MYTHIC_GACHA;
  if (typeof V2_AD_PLACEMENTS !== "undefined") window.V2_AD_PLACEMENTS = V2_AD_PLACEMENTS;
  if (typeof getDailyChallengeSpec !== "undefined") window.getDailyChallengeSpec = getDailyChallengeSpec;
  if (typeof V2Storage !== "undefined") window.V2Storage = V2Storage;
  if (typeof v2Audio !== "undefined") window.v2Audio = v2Audio;
  if (typeof V2TunnelBattle !== "undefined") window.V2TunnelBattle = V2TunnelBattle;
})();
