export type CharId = 'VARGAS' | 'LILIA' | 'GARDE' | 'CELESTIA';

export type VictoryRoute = 'CONQUEST' | 'RESEARCH' | 'DIPLOMACY' | 'RITUAL';

export type AiPersonality = 'RACER' | 'HUNTER' | 'WARLORD' | 'PIVOTER';

export type AiSpeed = 'NORMAL' | 'FAST' | 'INSTANT';

export type TileKind =
  | 'DEMON_CASTLE'
  | 'GRAND_CATHEDRAL'
  | 'OUTPOST'
  | 'RUINS'
  | 'PHANTOM_ALTAR'
  | 'CITY'
  | 'LIBRARY'
  | 'HUNTING_MID'
  | 'SPAWN'
  | 'ALTAR'
  | 'HUNTING_LOW'
  | 'MARKET'
  | 'FOREST';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface TileState {
  key: string; // "q,r"
  q: number;
  r: number;
  kind: TileKind;
  originalKind: TileKind;
  ring: number;
  cityOwnerId: number | null;
  cityLevel: 0 | 1 | 2;
  cityLocked: boolean;
  outpostConqueredBy: number | null;
  ruinsClaimedByChapter: Record<string, number[]>; // chapterStr -> playerIds who got milestone bonus
  altarClaimedBy: number[]; // playerIds who already obtained a seal from this altar
  spawnOwnerId: number | null;
}

export type StatusEffectKind = 'poison' | 'vulnerable' | 'weakened';

export interface StatusEffects {
  poison: number; // fixed damage per turn end (ignores SHD)
  vulnerable: number; // turns remaining (1.5x incoming dmg)
  weakened: number; // turns remaining (0.7x outgoing dmg)
}

export type EnemyArchetype = 'BRUTE' | 'VENOM' | 'BREAKER' | 'SPIRIT' | 'OVERLORD';

export type EnemyIntentKind =
  | 'STRIKE'
  | 'HEAVY_STRIKE'
  | 'GUARD'
  | 'SHIELD_BREAK'
  | 'POISON_STRIKE'
  | 'WEAKEN_CURSE'
  | 'BUFF_SELF';

export interface EnemyIntent {
  kind: EnemyIntentKind;
  label: string;
  baseDamage: number;
  shieldGain: number;
  applyStatus?: StatusEffectKind;
  statusValue?: number;
  atkBuff?: number;
  breaksShield?: boolean;
}

export type EnemySourceKind = 'HUNTING_LOW' | 'HUNTING_MID' | 'OUTPOST' | 'ALTAR_GUARD' | 'DEMON_LORD';

export interface CombatEnemyState {
  name: string;
  sourceKind: EnemySourceKind;
  archetype: EnemyArchetype;
  tileKey: string;
  hp: number;
  maxHp: number;
  atk: number;
  shield: number;
  goldReward: number;
  statuses: StatusEffects;
  chargeBonus: number;
  intents: EnemyIntent[]; // length 3, one per combat turn
  outpostDebuffCount: number;
}

export interface CombatSkillRuntime {
  id: string;
  name: string;
  description: string;
  cooldown: number; // current remaining cooldown (0 = ready)
  maxCooldown: number; // 0 if once-per-combat
  oncePerCombat: boolean;
  used: boolean;
  source: 'CHAR' | 'DRAFT' | 'WEAPON';
}

export type CombatOutcome = 'ONGOING' | 'VICTORY' | 'DEFEAT' | 'DRAW' | 'FLED';

export interface CombatLogLine {
  turn: number;
  text: string;
  tone: 'normal' | 'player' | 'enemy' | 'system';
}

export interface CombatState {
  playerId: number;
  enemy: CombatEnemyState;
  turn: number; // 1..3
  maxTurns: number; // 3
  playerHp: number;
  playerMaxHp: number;
  playerAtk: number;
  playerShield: number;
  playerMercBuffer: number;
  playerChargeBonus: number; // multiplier bonus e.g. 0.2 from defend
  playerStatuses: StatusEffects;
  playerSkills: CombatSkillRuntime[];
  freeItemsUsed: boolean;
  outcome: CombatOutcome;
  log: CombatLogLine[];
  isUltAssault: boolean;
  lootPreviewText?: string;
}

export type EquipSlot = 'WEAPON' | 'ARMOR';

export interface EquipmentDef {
  id: string;
  name: string;
  slot: EquipSlot;
  price: number;
  atkBonus: number;
  hpBonus: number;
  startShield: number;
  description: string;
  weaponSkillId?: string;
  passiveTag?:
    | 'FOREST_FREE'
    | 'THORNS'
    | 'GOLD_BONUS'
    | 'POISON_EDGE'
    | 'GUARD_UP'
    | 'RESEARCH_UP'
    | 'RESIST_STATUS';
}

export type ConsumableId =
  | 'POTION'
  | 'SMOKE_BOMB'
  | 'POISON_FLASK'
  | 'SWIFT_FEATHER'
  | 'SCROLL_FRAGMENT';

export interface ConsumableDef {
  id: ConsumableId;
  name: string;
  price: number;
  description: string;
  usableInCombat: boolean;
  usableOnMap: boolean;
}

export type SkillId =
  | 'CHAR_VARGAS_CLEAVE'
  | 'CHAR_LILIA_PULSE'
  | 'CHAR_GARDE_BRIBE'
  | 'CHAR_CELESTIA_GALE'
  | 'SK_POISON_BLADE'
  | 'SK_WEAKEN_STRIKE'
  | 'SK_SHIELD_PIERCE'
  | 'SK_HEAVY_RUSH'
  | 'SK_BATTLE_MEND'
  | 'SK_IRON_WALL'
  | 'SK_SCHOLAR_INVEST'
  | 'SK_LIBRARY_MASTER'
  | 'SK_SWIFT_STEP'
  | 'SK_MERC_CAPTAIN'
  | 'SK_ALTAR_BLESS'
  | 'SK_WAR_SPOILS';

export interface SkillDef {
  id: SkillId;
  name: string;
  kind: 'ACTIVE' | 'PASSIVE';
  description: string;
  maxCooldown: number; // 0 if oncePerCombat or passive
  oncePerCombat: boolean;
  tag: 'COMBAT' | 'ECON' | 'RESEARCH' | 'MOVE' | 'RITUAL';
}

export type EraThemeId =
  | 'CH2_DEMON_TIDE'
  | 'CH2_GOLDEN_VOYAGE'
  | 'CH2_FORBIDDEN_FLOOD'
  | 'CH2_STAR_FESTIVAL'
  | 'CH3_BLOOD_MOON'
  | 'CH3_GRAND_COUNCIL'
  | 'CH3_SEAL_COLLAPSE';

export interface EraThemeDef {
  id: EraThemeId;
  chapter: 2 | 3;
  name: string;
  shortDesc: string;
  detailDesc: string;
}

export type ContractId =
  | 'C2_BLOOD_OATH'
  | 'C2_GUILD_CHARTER'
  | 'C2_FORBIDDEN_PACT'
  | 'C2_PILGRIM_VOW'
  | 'C2_SHADOW_LEDGER'
  | 'C3_SLAYER_DECREE'
  | 'C3_ARCHIVIST_ASCENT'
  | 'C3_IRON_MONOPOLY'
  | 'C3_ASTRAL_CONVERGENCE'
  | 'C3_GAMBLER_CROWN';

export interface ContractDef {
  id: ContractId;
  chapter: 2 | 3;
  name: string;
  merit: string;
  constraint: string;
  routeHint: VictoryRoute | 'ALL';
}

export interface MercenaryState {
  atkBonus: number;
  hpBuffer: number;
}

export interface PlayerIntentPreview {
  targetTileKey: string;
  actionLabel: string;
  routeFocus: VictoryRoute;
  isExact: boolean; // 100% locked preview (reach >=75%, ult charge, or viewed by Lilia)
  isReach: boolean;
  isUltCharge: boolean;
}

export interface PlayerProgress {
  CONQUEST: number;
  RESEARCH: number;
  DIPLOMACY: number;
  RITUAL: number;
  max: number;
  total: number;
  bestRoute: VictoryRoute;
}

export interface PlayerState {
  id: number;
  name: string;
  charId: CharId;
  isHuman: boolean;
  aiPersonality: AiPersonality;
  color: string;
  posKey: string;
  spawnKey: string;
  hp: number;
  maxHp: number;
  atk: number;
  gold: number;
  level: number;
  milestonePoints: number;
  pendingLevelDrafts: number;
  levelDraftChoices: SkillId[];
  pendingContractChapter: 2 | 3 | null;
  contractDraftChoices: ContractId[];
  skills: SkillId[];
  contracts: ContractId[];
  weaponId: string | null;
  armorId: string | null;
  consumables: ConsumableId[];
  mercenary: MercenaryState | null;
  outpostsDefeated: number;
  researchPoints: number;
  researchDeclared: boolean;
  lastLibraryKey: string | null;
  seals: number;
  ritualChanted: boolean;
  ritualCompleted: boolean;
  diplomacyWon: boolean;
  demonLordDefeated: boolean;
  hasMovedThisTurn: boolean;
  hasActedThisTurn: boolean;
  cityPassGoldEarnedThisTurn: boolean;
  vargasWorkBoost: boolean;
  moveBonusThisTurn: number;
  movePenalty: number;
  efficiencyDebuff: boolean; // slight debuff from sabotage (cleared after next turn)
  sabotageImmune: boolean; // true until target's next turn ends
  ultCharged: boolean;
  ultUsed: boolean;
  ultAssaultActive: boolean;
  hasCh2Contract: boolean;
  hasCh3Contract: boolean;
  lastIntent: PlayerIntentPreview | null;
  progress: PlayerProgress;
  winsBySweep: number;
  combatsWon: number;
  sabotagesPerformed: number;
}

export interface LogEntry {
  id: number;
  round: number;
  chapter: 1 | 2 | 3;
  actorId: number | null;
  text: string;
  category: 'SYSTEM' | 'MOVE' | 'ACTION' | 'COMBAT' | 'REACH' | 'ERA' | 'CONTRACT' | 'SABOTAGE' | 'WIN';
}

export type GamePhase =
  | 'TURN_START'
  | 'PLAYER_ACTION'
  | 'COMBAT'
  | 'LEVEL_DRAFT'
  | 'CONTRACT_DRAFT'
  | 'GAME_OVER';

export interface WinnerInfo {
  playerId: number;
  charId: CharId;
  route: VictoryRoute;
  isNaturalVictory: boolean;
  round: number;
  tiebreakReason: string;
}

export interface GameState {
  saveVersion: number;
  balanceLabel: string;
  seed: number;
  rngState: number;
  maxRounds: 12 | 18;
  roundsPerChapter: number;
  round: number;
  chapter: 1 | 2 | 3;
  activePlayerIndex: number;
  phase: GamePhase;
  hexRadius: 3 | 4;
  tiles: Record<string, TileState>;
  tileOrder: string[];
  players: PlayerState[];
  activeEraTheme: EraThemeId | null;
  ch2ThemeCandidates: [EraThemeId, EraThemeId];
  ch3ThemeCandidates: [EraThemeId, EraThemeId];
  ch2ThemeTriggered: boolean;
  ch3ThemeTriggered: boolean;
  phantomAltarKey: string | null;
  activeCombat: CombatState | null;
  log: LogEntry[];
  nextLogId: number;
  winner: WinnerInfo | null;
  turnStepCount: number;
  reachNotified: Record<string, boolean>; // `${playerId}:${route}`
}

export type CombatCommandAction =
  | { kind: 'ATTACK' }
  | { kind: 'DEFEND' }
  | { kind: 'SKILL'; skillId: string }
  | { kind: 'ITEM'; itemIndex: number }
  | { kind: 'FLEE' };

export type FacilityActionKind =
  | 'LIBRARY_STUDY'
  | 'LIBRARY_DECLARE'
  | 'CITY_INVEST_LV1'
  | 'CITY_UPGRADE_LV2'
  | 'CITY_LOCK'
  | 'CITY_BUYOUT'
  | 'ALTAR_PAY'
  | 'CATHEDRAL_CHANT'
  | 'CATHEDRAL_FINISH'
  | 'RUINS_EXPLORE'
  | 'MARKET_TRADE'
  | 'MARKET_BUY_EQUIP'
  | 'MARKET_BUY_ITEM';

export type GameCommand =
  | { type: 'MOVE'; toKey: string }
  | { type: 'USE_FACILITY'; action: FacilityActionKind; equipId?: string; itemId?: ConsumableId }
  | { type: 'START_COMBAT'; targetKind: 'TILE' | 'DEMON_LORD' | 'OUTPOST' | 'ALTAR_GUARD' }
  | { type: 'SWEEP_COMBAT'; targetKind: 'TILE' | 'OUTPOST' | 'ALTAR_GUARD' }
  | { type: 'COMBAT_ACTION'; action: CombatCommandAction }
  | { type: 'CONVERT_GOLD'; option: 'MERCENARY' | 'BUY_BOOK' }
  | { type: 'SABOTAGE'; targetPlayerId: number }
  | { type: 'REST' }
  | { type: 'USE_MAP_ITEM'; itemIndex: number }
  | { type: 'CHARGE_ULT' }
  | { type: 'TRIGGER_ULT'; targetTileKey?: string; targetCityKey?: string }
  | { type: 'CHOOSE_LEVEL_DRAFT'; skillId: SkillId }
  | { type: 'CHOOSE_CONTRACT_DRAFT'; contractId: ContractId }
  | { type: 'END_TURN' };

export type EngineEventKind =
  | 'MOVE'
  | 'COIN'
  | 'LEVEL_UP'
  | 'COMBAT_START'
  | 'COMBAT_HIT'
  | 'COMBAT_WIN'
  | 'COMBAT_LOSE'
  | 'FACILITY'
  | 'SABOTAGE'
  | 'REACH'
  | 'CHAPTER_CHANGE'
  | 'ULT'
  | 'VICTORY';

export interface EngineEvent {
  kind: EngineEventKind;
  message?: string;
}

export interface CommandResult {
  nextState: GameState;
  events: EngineEvent[];
  ok: boolean;
  error?: string;
}

export interface CreateGameOptions {
  seed: number;
  maxRounds: 12 | 18;
  humanCharId: CharId | null; // null = all AI spectator/simulation mode
  shuffleSeats?: boolean;
  customBalance?: Partial<import('./balanceConfig').BalanceConfig>;
}
