import { ACTIVE_BALANCE, type BalanceConfig } from './balanceConfig';
import {
  autoResolveCombatForAi,
  createCombatState,
  createEnemyState,
  evaluateSweep,
  stepCombat,
} from './combat';
import {
  CH2_CONTRACT_IDS,
  CH2_THEME_IDS,
  CH3_CONTRACT_IDS,
  CH3_THEME_IDS,
  CHAR_META,
  CHAR_ORDER,
  CONSUMABLE_POOL,
  CONTRACTS,
  DRAFTABLE_SKILL_IDS,
  EQUIPMENT_POOL,
  ERA_THEMES,
  ROUTE_META,
  ROUTE_ORDER,
  SKILL_POOL,
  TILE_META,
} from './contentPools';
import {
  computeReachable,
  getNeighbors,
  getTileDisplayName,
  hasForestFreeForPlayer,
  hexDistanceKeys,
  isTileSealed,
} from './hex';
import { generateMap } from './mapGen';
import { nextFloat, nextInt, normalizeSeed, pickOne, shuffle } from './prng';
import { countPlayerCities, countTotalOutpostsDefeated, decideJudgeWinner, refreshAllProgress } from './progress';
import type {
  AiPersonality,
  CharId,
  CombatOutcome,
  CommandResult,
  ConsumableId,
  ContractId,
  CreateGameOptions,
  EnemySourceKind,
  EngineEvent,
  EraThemeId,
  GameCommand,
  GameState,
  LogEntry,
  PlayerState,
  SkillId,
  TileState,
  VictoryRoute,
} from './types';

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function getBalance(custom?: Partial<BalanceConfig>): BalanceConfig {
  return custom ? { ...ACTIVE_BALANCE, ...custom } : ACTIVE_BALANCE;
}

function addLog(
  state: GameState,
  actorId: number | null,
  text: string,
  category: LogEntry['category']
): void {
  state.log.push({
    id: state.nextLogId++,
    round: state.round,
    chapter: state.chapter,
    actorId,
    text,
    category,
  });
  if (state.log.length > 60) {
    state.log = state.log.slice(-60);
  }
}

export function getPlayerEffectiveMove(
  state: GameState,
  player: PlayerState,
  balance: BalanceConfig = ACTIVE_BALANCE
): number {
  let move = balance.chars[player.charId].move + player.moveBonusThisTurn;
  if (player.skills.includes('SK_SWIFT_STEP')) move += 1;
  if (player.contracts.includes('C2_PILGRIM_VOW')) move += 1;
  if (player.contracts.includes('C3_GAMBLER_CROWN')) move += 1;
  if (state.activeEraTheme === 'CH2_STAR_FESTIVAL') move += 1;
  move -= player.movePenalty;
  return Math.max(1, move);
}

export function getPlayerForestFree(
  state: GameState,
  player: PlayerState,
  balance: BalanceConfig = ACTIVE_BALANCE
): boolean {
  return hasForestFreeForPlayer(
    player,
    balance.chars[player.charId].forestFree,
    player.armorId,
    state.activeEraTheme === 'CH2_STAR_FESTIVAL'
  );
}

export function getPlayerDiscountMultiplier(
  player: PlayerState,
  balance: BalanceConfig = ACTIVE_BALANCE,
  isCityOrEcon = false,
  state?: GameState
): number {
  let discount = balance.chars[player.charId].discountRate;
  if (player.skills.includes('SK_MERC_CAPTAIN')) discount += 0.1;
  if (isCityOrEcon && player.contracts.includes('C2_GUILD_CHARTER')) discount += 0.15;
  if (isCityOrEcon && state?.activeEraTheme === 'CH3_GRAND_COUNCIL') discount += 0.2;
  let penalty = 0;
  if (player.contracts.includes('C3_SLAYER_DECREE')) penalty += 0.15;
  const net = Math.max(-0.2, Math.min(0.45, discount - penalty));
  return 1 - net;
}

export function computeAdjustedCost(
  baseCost: number,
  player: PlayerState,
  state: GameState,
  balance: BalanceConfig,
  opts?: { isCityOrEcon?: boolean; applyVargasBoost?: boolean }
): number {
  const mult = getPlayerDiscountMultiplier(player, balance, Boolean(opts?.isCityOrEcon), state);
  let cost = Math.max(0, Math.round(baseCost * mult));
  if (opts?.applyVargasBoost && player.vargasWorkBoost) {
    cost = Math.max(0, cost - balance.vargasWorkBoostGoldDiscount);
  }
  return cost;
}

export function getCityActionCost(
  state: GameState,
  player: PlayerState,
  tile: TileState,
  balance: BalanceConfig = ACTIVE_BALANCE
): { action: 'CITY_INVEST_LV1' | 'CITY_UPGRADE_LV2' | 'CITY_LOCK' | 'CITY_BUYOUT' | null; cost: number; label: string } {
  if (tile.kind !== 'CITY') return { action: null, cost: 0, label: '' };
  if (tile.cityOwnerId === null) {
    return {
      action: 'CITY_INVEST_LV1',
      cost: computeAdjustedCost(balance.cityLv1Cost, player, state, balance, {
        isCityOrEcon: true,
        applyVargasBoost: true,
      }),
      label: '都市投資 (Lv.1)',
    };
  }
  if (tile.cityOwnerId === player.id) {
    if (tile.cityLevel === 1) {
      return {
        action: 'CITY_UPGRADE_LV2',
        cost: computeAdjustedCost(balance.cityLv2Cost, player, state, balance, {
          isCityOrEcon: true,
          applyVargasBoost: true,
        }),
        label: '都市強化 (Lv.2)',
      };
    }
    if (!tile.cityLocked) {
      const lockBase = player.contracts.includes('C3_IRON_MONOPOLY') ? 0 : balance.cityLockCost;
      return {
        action: 'CITY_LOCK',
        cost:
          lockBase === 0
            ? 0
            : computeAdjustedCost(lockBase, player, state, balance, {
                isCityOrEcon: true,
                applyVargasBoost: true,
              }),
        label: '盟約ロック',
      };
    }
    return { action: null, cost: 0, label: 'ロック済Lv.2' };
  }
  // Enemy-owned city buyout
  let base = tile.cityLevel === 1 ? balance.cityBuyoutLv1 : balance.cityBuyoutLv2;
  if (tile.cityLocked) base *= 2;
  if (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE') base = Math.round(base * 1.15);
  return {
    action: 'CITY_BUYOUT',
    cost: computeAdjustedCost(base, player, state, balance, {
      isCityOrEcon: true,
      applyVargasBoost: true,
    }),
    label: tile.cityLocked ? '強行買収 (2倍)' : '都市買収',
  };
}

export function getAltarPayCost(
  state: GameState,
  player: PlayerState,
  tile: TileState,
  balance: BalanceConfig = ACTIVE_BALANCE
): number {
  let base = balance.altarPayGold;
  if (tile.kind === 'PHANTOM_ALTAR') {
    base -= balance.phantomAltarDiscount;
    if (state.activeEraTheme === 'CH2_STAR_FESTIVAL') base -= 10;
  }
  if (player.contracts.includes('C2_PILGRIM_VOW')) base -= 20;
  if (player.contracts.includes('C3_ASTRAL_CONVERGENCE')) base -= 30;
  return computeAdjustedCost(Math.max(15, base), player, state, balance);
}

export function getCathedralChantCost(
  state: GameState,
  player: PlayerState,
  balance: BalanceConfig = ACTIVE_BALANCE
): number {
  if (state.activeEraTheme === 'CH3_SEAL_COLLAPSE') return 0;
  if (player.contracts.includes('C3_ASTRAL_CONVERGENCE')) return 0;
  return computeAdjustedCost(balance.ritualChantCost, player, state, balance);
}

export function getGoldWinMult(
  player: PlayerState,
  balance: BalanceConfig,
  state?: GameState,
  isCombat = true
): number {
  let mult = balance.chars[player.charId].winGoldMult;
  if (isCombat) {
    if (player.skills.includes('SK_WAR_SPOILS')) mult *= 1.25;
    if (player.weaponId && EQUIPMENT_POOL[player.weaponId]?.passiveTag === 'GOLD_BONUS') mult *= 1.15;
    if (player.contracts.includes('C2_BLOOD_OATH')) mult *= 1.2;
    if (player.contracts.includes('C2_PILGRIM_VOW')) mult *= 0.9;
    if (state?.activeEraTheme === 'CH2_DEMON_TIDE') mult *= 1.0; // already reflected on enemy goldReward
  }
  if (player.contracts.includes('C3_GAMBLER_CROWN')) mult *= 1.15;
  return mult;
}

export function getLibraryGain(
  state: GameState,
  player: PlayerState,
  tileKey: string,
  balance: BalanceConfig
): { points: number; isRepeat: boolean; isMilestoneEligible: boolean } {
  const isRepeat = player.lastLibraryKey === tileKey;
  const ignoreRepeat =
    player.skills.includes('SK_LIBRARY_MASTER') || state.activeEraTheme === 'CH2_FORBIDDEN_FLOOD';
  let pts = balance.libraryPointsByChapter[state.chapter - 1];
  if (isRepeat && !ignoreRepeat) {
    pts = Math.max(1, pts - balance.libraryRepeatPenalty);
  }
  if (player.contracts.includes('C2_FORBIDDEN_PACT')) pts += 1;
  if (state.activeEraTheme === 'CH3_SEAL_COLLAPSE') pts += 1;
  if (player.vargasWorkBoost) pts += 1;
  if (player.efficiencyDebuff) pts = Math.max(1, pts - 1);
  return { points: pts, isRepeat, isMilestoneEligible: !isRepeat || ignoreRepeat };
}

export function getTileEnemySource(tile: TileState): EnemySourceKind | null {
  switch (tile.kind) {
    case 'HUNTING_LOW':
      return 'HUNTING_LOW';
    case 'HUNTING_MID':
      return 'HUNTING_MID';
    case 'OUTPOST':
      return tile.outpostConqueredBy === null ? 'OUTPOST' : null;
    case 'ALTAR':
    case 'PHANTOM_ALTAR':
      return 'ALTAR_GUARD';
    case 'DEMON_CASTLE':
      return 'DEMON_LORD';
    default:
      return null;
  }
}

export function createInitialState(options: CreateGameOptions): GameState {
  const balance = getBalance(options.customBalance);
  const seed = normalizeSeed(options.seed);
  let rng = seed;

  const mapRes = generateMap(balance.hexRadius, rng);
  rng = mapRes.nextRngState;

  const charListRes = options.shuffleSeats
    ? shuffle<CharId>(rng, CHAR_ORDER)
    : { value: [...CHAR_ORDER], nextState: rng };
  rng = charListRes.nextState;

  // Ensure humanCharId is included and placed at player 0 or chosen seat
  let seatChars = charListRes.value;
  if (options.humanCharId && !seatChars.includes(options.humanCharId)) {
    seatChars[0] = options.humanCharId;
  }
  if (options.humanCharId && !options.shuffleSeats) {
    // Keep chosen char as P0 for comfortable first-turn UX
    const others = CHAR_ORDER.filter((c) => c !== options.humanCharId);
    seatChars = [options.humanCharId, ...others];
  }

  const personalitiesPool: AiPersonality[] = ['RACER', 'HUNTER', 'WARLORD', 'PIVOTER'];
  const pShuffle = shuffle(rng, personalitiesPool);
  rng = pShuffle.nextState;

  // Pick 2 candidate themes for Ch2 and Ch3 (Lilia can peek them!)
  const ch2Shuf = shuffle<EraThemeId>(rng, CH2_THEME_IDS);
  rng = ch2Shuf.nextState;
  const ch3Shuf = shuffle<EraThemeId>(rng, CH3_THEME_IDS);
  rng = ch3Shuf.nextState;

  const players: PlayerState[] = seatChars.map((charId, idx) => {
    const cb = balance.chars[charId];
    const meta = CHAR_META[charId];
    const spawnKey = mapRes.spawnKeys[idx % mapRes.spawnKeys.length];
    const tile = mapRes.tiles[spawnKey];
    if (tile) tile.spawnOwnerId = idx;

    return {
      id: idx,
      name: meta.name,
      charId,
      isHuman: options.humanCharId !== null && charId === options.humanCharId,
      aiPersonality: pShuffle.value[idx % pShuffle.value.length],
      color: meta.color,
      posKey: spawnKey,
      spawnKey,
      hp: cb.hp,
      maxHp: cb.hp,
      atk: cb.atk,
      gold: cb.gold,
      level: 1,
      milestonePoints: 0,
      pendingLevelDrafts: 0,
      levelDraftChoices: [],
      pendingContractChapter: null,
      contractDraftChoices: [],
      skills: [meta.signatureSkillId],
      contracts: [],
      weaponId: null,
      armorId: null,
      consumables: ['POTION'],
      mercenary: null,
      outpostsDefeated: 0,
      researchPoints: 0,
      researchDeclared: false,
      lastLibraryKey: null,
      seals: 0,
      ritualChanted: false,
      ritualCompleted: false,
      diplomacyWon: false,
      demonLordDefeated: false,
      hasMovedThisTurn: false,
      hasActedThisTurn: false,
      cityPassGoldEarnedThisTurn: false,
      vargasWorkBoost: false,
      moveBonusThisTurn: 0,
      movePenalty: 0,
      efficiencyDebuff: false,
      sabotageImmune: false,
      ultCharged: false,
      ultUsed: false,
      ultAssaultActive: false,
      hasCh2Contract: false,
      hasCh3Contract: false,
      lastIntent: null,
      progress: {
        CONQUEST: 0,
        RESEARCH: 0,
        DIPLOMACY: 0,
        RITUAL: 0,
        max: 0,
        total: 0,
        bestRoute: meta.recommendedRoute,
      },
      winsBySweep: 0,
      combatsWon: 0,
      sabotagesPerformed: 0,
    };
  });

  const roundsPerChapter = Math.round(options.maxRounds / 3);
  const state: GameState = {
    saveVersion: balance.saveVersion,
    balanceLabel: balance.label,
    seed,
    rngState: rng,
    maxRounds: options.maxRounds,
    roundsPerChapter,
    round: 1,
    chapter: 1,
    activePlayerIndex: 0,
    phase: 'PLAYER_ACTION',
    hexRadius: balance.hexRadius,
    tiles: mapRes.tiles,
    tileOrder: mapRes.tileOrder,
    players,
    activeEraTheme: null,
    ch2ThemeCandidates: [ch2Shuf.value[0], ch2Shuf.value[1]],
    ch3ThemeCandidates: [ch3Shuf.value[0], ch3Shuf.value[1]],
    ch2ThemeTriggered: false,
    ch3ThemeTriggered: false,
    phantomAltarKey: null,
    activeCombat: null,
    log: [],
    nextLogId: 1,
    winner: null,
    turnStepCount: 0,
    reachNotified: {},
  };

  refreshAllProgress(state, balance);
  addLog(
    state,
    null,
    `第1章「開拓期」開幕！（全${options.maxRounds}R / Seed #${seed}）中央の魔王城・大聖堂は第3章まで封印。`,
    'SYSTEM'
  );

  // Run start-of-turn setup for P0 cleanly
  beginPlayerTurn(state, balance, []);
  return state;
}

function addMilestones(
  state: GameState,
  player: PlayerState,
  pts: number,
  balance: BalanceConfig,
  events: EngineEvent[]
): void {
  if (pts <= 0 || player.level >= balance.maxLevel) return;
  player.milestonePoints += pts;
  while (
    player.milestonePoints >= balance.milestonePerLevel &&
    player.level < balance.maxLevel
  ) {
    player.milestonePoints -= balance.milestonePerLevel;
    player.level++;
    const cb = balance.chars[player.charId];
    player.maxHp += cb.hpGain;
    player.hp = Math.min(player.maxHp, player.hp + cb.hpGain);
    player.atk += cb.atkGain;
    player.pendingLevelDrafts++;
    events.push({ kind: 'LEVEL_UP', message: `${player.name} Lv.${player.level}!` });
    addLog(
      state,
      player.id,
      `${player.name}がLv.${player.level}に上昇！（HP+${cb.hpGain}, ATK+${cb.atkGain}）`,
      'SYSTEM'
    );
  }
}

function drawLevelDraftChoices(state: GameState, player: PlayerState): SkillId[] {
  const available = DRAFTABLE_SKILL_IDS.filter((id) => !player.skills.includes(id));
  if (available.length === 0) return [];
  const shuf = shuffle<SkillId>(state.rngState, available);
  state.rngState = shuf.nextState;
  return shuf.value.slice(0, Math.min(3, shuf.value.length));
}

function drawContractDraftChoices(state: GameState, chapter: 2 | 3): ContractId[] {
  const pool = chapter === 2 ? CH2_CONTRACT_IDS : CH3_CONTRACT_IDS;
  const shuf = shuffle<ContractId>(state.rngState, pool);
  state.rngState = shuf.nextState;
  return shuf.value.slice(0, Math.min(3, shuf.value.length));
}

function checkAndLogReach(
  state: GameState,
  balance: BalanceConfig,
  events: EngineEvent[]
): void {
  refreshAllProgress(state, balance);
  for (const p of state.players) {
    for (const route of ROUTE_ORDER) {
      const val = p.progress[route];
      const key = `${p.id}:${route}`;
      if (val >= balance.reachThreshold && val < 100 && !state.reachNotified[key]) {
        state.reachNotified[key] = true;
        addLog(
          state,
          p.id,
          `【リーチ】${p.name}が${ROUTE_META[route].name} ${val}%に到達！`,
          'REACH'
        );
        events.push({ kind: 'REACH', message: `${p.name} ${ROUTE_META[route].name}リーチ!` });
      }
    }
  }
}

function declareWinner(
  state: GameState,
  player: PlayerState,
  route: VictoryRoute,
  isNatural: boolean,
  reason: string,
  events: EngineEvent[]
): void {
  if (route === 'CONQUEST') player.demonLordDefeated = true;
  if (route === 'RESEARCH') player.researchDeclared = true;
  if (route === 'DIPLOMACY') player.diplomacyWon = true;
  if (route === 'RITUAL') player.ritualCompleted = true;
  refreshAllProgress(state, ACTIVE_BALANCE);

  state.phase = 'GAME_OVER';
  state.winner = {
    playerId: player.id,
    charId: player.charId,
    route,
    isNaturalVictory: isNatural,
    round: state.round,
    tiebreakReason: reason,
  };
  events.push({ kind: 'VICTORY', message: `${player.name}が${ROUTE_META[route].name}で勝利！` });
  addLog(
    state,
    player.id,
    `【決着】${player.name}が「${ROUTE_META[route].name}」で勝利！（${reason}）`,
    'WIN'
  );
}

function triggerChapterTransition(
  state: GameState,
  targetChapter: 2 | 3,
  events: EngineEvent[]
): void {
  if (targetChapter === 2 && !state.ch2ThemeTriggered) {
    state.ch2ThemeTriggered = true;
    state.chapter = 2;
    const themePick = pickOne<EraThemeId>(state.rngState, state.ch2ThemeCandidates);
    state.rngState = themePick.nextState;
    state.activeEraTheme = themePick.value;

    // Transform 1 RUINS tile into PHANTOM_ALTAR
    const ruins = Object.values(state.tiles).filter((t) => t.kind === 'RUINS');
    if (ruins.length > 0) {
      const rPick = pickOne<TileState>(state.rngState, ruins);
      state.rngState = rPick.nextState;
      rPick.value.kind = 'PHANTOM_ALTAR';
      state.phantomAltarKey = rPick.value.key;
    }

    const themeDef = ERA_THEMES[themePick.value];
    addLog(
      state,
      null,
      `第2章「動乱期」突入！時代テーマ【${themeDef.name}】(${themeDef.shortDesc})。遺跡の1つが「幻の祭壇」に変異！`,
      'ERA'
    );
    events.push({ kind: 'CHAPTER_CHANGE', message: `第2章：${themeDef.name}` });
  } else if (targetChapter === 3 && !state.ch3ThemeTriggered) {
    state.ch3ThemeTriggered = true;
    state.chapter = 3;
    const themePick = pickOne<EraThemeId>(state.rngState, state.ch3ThemeCandidates);
    state.rngState = themePick.nextState;
    state.activeEraTheme = themePick.value;

    const themeDef = ERA_THEMES[themePick.value];
    addLog(
      state,
      null,
      `第3章「決戦期」突入！中央（魔王城・大聖堂）＆奥義が解放！時代テーマ【${themeDef.name}】(${themeDef.shortDesc})`,
      'ERA'
    );
    events.push({ kind: 'CHAPTER_CHANGE', message: `第3章：${themeDef.name}` });
  }
}

function beginPlayerTurn(
  state: GameState,
  balance: BalanceConfig,
  events: EngineEvent[]
): void {
  const player = state.players[state.activePlayerIndex];
  player.hasMovedThisTurn = false;
  player.hasActedThisTurn = false;
  player.cityPassGoldEarnedThisTurn = false;
  player.moveBonusThisTurn = 0;
  player.ultAssaultActive = false;

  // Chapter transition triggers at the start of round (roundsPerChapter+1) and (roundsPerChapter*2+1)
  if (state.round >= state.roundsPerChapter + 1 && !state.ch2ThemeTriggered) {
    triggerChapterTransition(state, 2, events);
  }
  if (state.round >= state.roundsPerChapter * 2 + 1 && !state.ch3ThemeTriggered) {
    triggerChapterTransition(state, 3, events);
  }

  // Diplomacy hold victory check at start of actor's turn
  const cityCounts = countPlayerCities(state, player.id);
  if (cityCounts.lv2 >= balance.diplomacyTargetCities) {
    declareWinner(
      state,
      player,
      'DIPLOMACY',
      true,
      `自由都市Lv.2を${cityCounts.lv2}都市維持`,
      events
    );
    return;
  }

  // Contract draft prompt at Ch2 / Ch3 start for this player
  if (state.chapter >= 2 && !player.hasCh2Contract) {
    player.pendingContractChapter = 2;
    player.contractDraftChoices = drawContractDraftChoices(state, 2);
    state.phase = 'CONTRACT_DRAFT';
    return;
  }
  if (state.chapter >= 3 && !player.hasCh3Contract) {
    player.pendingContractChapter = 3;
    player.contractDraftChoices = drawContractDraftChoices(state, 3);
    state.phase = 'CONTRACT_DRAFT';
    return;
  }

  state.phase = 'PLAYER_ACTION';
}

function awardCombatLoot(
  state: GameState,
  player: PlayerState,
  sourceKind: EnemySourceKind,
  events: EngineEvent[]
): string {
  const notes: string[] = [];
  if (sourceKind === 'OUTPOST') {
    const missingEquips = Object.keys(EQUIPMENT_POOL).filter(
      (id) => id !== player.weaponId && id !== player.armorId
    );
    if (missingEquips.length > 0) {
      const pick = pickOne(state.rngState, missingEquips);
      state.rngState = pick.nextState;
      const eq = EQUIPMENT_POOL[pick.value];
      applyEquip(player, eq.id);
      notes.push(`装備「${eq.name}」`);
      events.push({ kind: 'FACILITY', message: `装備獲得: ${eq.name}` });
    }
  } else if (sourceKind === 'HUNTING_MID') {
    const r = nextFloat(state.rngState);
    state.rngState = r.nextState;
    if (r.value < 0.45) {
      const eqPick = pickOne(state.rngState, Object.keys(EQUIPMENT_POOL));
      state.rngState = eqPick.nextState;
      const eq = EQUIPMENT_POOL[eqPick.value];
      const current = eq.slot === 'WEAPON' ? player.weaponId : player.armorId;
      if (!current || EQUIPMENT_POOL[current].price < eq.price) {
        applyEquip(player, eq.id);
        notes.push(`装備「${eq.name}」`);
      } else {
        player.gold += 15;
        notes.push('戦利品換金+15G');
      }
    } else if (player.consumables.length < 3) {
      const cPick = pickOne<ConsumableId>(state.rngState, ['POTION', 'POISON_FLASK', 'SWIFT_FEATHER']);
      state.rngState = cPick.nextState;
      player.consumables.push(cPick.value);
      notes.push(`${CONSUMABLE_POOL[cPick.value].name}`);
    }
  } else if (sourceKind === 'HUNTING_LOW') {
    const r = nextFloat(state.rngState);
    state.rngState = r.nextState;
    if (r.value < 0.4 && player.consumables.length < 3) {
      const cPick = pickOne<ConsumableId>(state.rngState, ['POTION', 'SMOKE_BOMB', 'POISON_FLASK']);
      state.rngState = cPick.nextState;
      player.consumables.push(cPick.value);
      notes.push(`${CONSUMABLE_POOL[cPick.value].name}`);
    }
  }
  return notes.join(' / ');
}

function applyEquip(player: PlayerState, equipId: string): void {
  const eq = EQUIPMENT_POOL[equipId];
  if (!eq) return;
  if (eq.slot === 'WEAPON') {
    player.weaponId = equipId;
  } else {
    const prevHpBonus = player.armorId ? EQUIPMENT_POOL[player.armorId]?.hpBonus ?? 0 : 0;
    const diff = eq.hpBonus - prevHpBonus;
    player.armorId = equipId;
    player.maxHp = Math.max(10, player.maxHp + diff);
    if (diff > 0) player.hp += diff;
    player.hp = Math.min(player.hp, player.maxHp);
  }
}

function grantSealFromAltar(
  state: GameState,
  player: PlayerState,
  tile: TileState,
  balance: BalanceConfig,
  events: EngineEvent[],
  viaLabel: string
): void {
  if (!tile.altarClaimedBy.includes(player.id)) {
    tile.altarClaimedBy.push(player.id);
    player.seals++;
    addMilestones(state, player, 1, balance, events);
    if (player.skills.includes('SK_ALTAR_BLESS')) {
      player.hp = player.maxHp;
      player.gold += 15;
    }
    addLog(
      state,
      player.id,
      `${player.name}が${TILE_META[tile.kind].label}で聖印を獲得！（${viaLabel} / 計${player.seals}/${balance.ritualSealsRequired}）`,
      'ACTION'
    );
    events.push({ kind: 'FACILITY', message: `聖印 ${player.seals}/${balance.ritualSealsRequired}` });
  }
}

function finishCombatOutcome(
  state: GameState,
  player: PlayerState,
  outcome: CombatOutcome,
  sourceKind: EnemySourceKind,
  tileKey: string,
  goldRewardBase: number,
  bonusGoldEarned: number,
  finalPlayerHp: number,
  remainingMercBuffer: number,
  balance: BalanceConfig,
  events: EngineEvent[]
): void {
  const tile = state.tiles[tileKey];
  if (player.mercenary) {
    // Mercenary contract lasts until end of combat
    player.mercenary = null;
  }
  void remainingMercBuffer;
  player.ultAssaultActive = false;

  if (outcome === 'VICTORY') {
    player.hp = Math.max(1, Math.min(player.maxHp, finalPlayerHp));
    player.combatsWon++;
    if (player.skills.includes('SK_BATTLE_MEND')) {
      player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.2));
    }
    const mult = getGoldWinMult(player, balance, state, true);
    const goldGain = Math.round(goldRewardBase * mult) + bonusGoldEarned;
    const prevG = player.gold;
    player.gold += goldGain;
    const gTrail = `所持${prevG}→${player.gold}G`;

    if (player.charId === 'VARGAS') {
      player.vargasWorkBoost = true;
    }

    const lootNote = awardCombatLoot(state, player, sourceKind, events);
    events.push({ kind: 'COMBAT_WIN', message: `+${goldGain}G${lootNote ? ` ${lootNote}` : ''}` });

    if (sourceKind === 'DEMON_LORD') {
      addLog(
        state,
        player.id,
        `${player.name}が魔王ゼノヴァを討伐！（+${goldGain}G / ${gTrail}）`,
        'COMBAT'
      );
      declareWinner(state, player, 'CONQUEST', true, '魔王ゼノヴァ討伐', events);
      return;
    } else if (sourceKind === 'OUTPOST' && tile && tile.outpostConqueredBy === null) {
      tile.outpostConqueredBy = player.id;
      player.outpostsDefeated++;
      addMilestones(state, player, 2, balance, events);
      addLog(
        state,
        player.id,
        `${player.name}が${getTileDisplayName(tile)}を制圧！（+2pt / +${goldGain}G / ${gTrail}${lootNote ? ` / ${lootNote}` : ''}）魔王がさらに-${Math.round(balance.outpostDebuffRate * 100)}%弱体化！`,
        'COMBAT'
      );
    } else if (sourceKind === 'ALTAR_GUARD' && tile) {
      grantSealFromAltar(state, player, tile, balance, events, `守護精霊撃破 / +${goldGain}G`);
    } else {
      addMilestones(state, player, 1, balance, events);
      addLog(
        state,
        player.id,
        `${player.name}が${TILE_META[tile?.kind ?? 'HUNTING_LOW'].label}の戦闘に勝利（+1pt / +${goldGain}G / ${gTrail}${lootNote ? ` / ${lootNote}` : ''}）`,
        'COMBAT'
      );
    }
  } else if (outcome === 'DEFEAT') {
    const lossRatio =
      balance.loseGoldRatio + (player.contracts.includes('C3_GAMBLER_CROWN') ? 0.1 : 0);
    const lostGold = Math.floor(player.gold * lossRatio);
    player.gold = Math.max(0, player.gold - lostGold);
    player.hp = Math.max(1, Math.floor(player.maxHp * balance.loseHpRatio));
    if (!balance.chars[player.charId].ignoreLoseMovePenalty) {
      player.movePenalty = Math.max(player.movePenalty, 1);
    }
    // Retreat to safe neighbor or spawn
    const safeNeighbor = getNeighbors(player.posKey, state.tiles).find((nk) => {
      const nt = state.tiles[nk];
      return nt && !isTileSealed(nt, state.chapter) && (nt.kind === 'FOREST' || nt.kind === 'MARKET' || nt.kind === 'SPAWN' || nt.kind === 'CITY');
    });
    player.posKey = safeNeighbor ?? player.spawnKey;
    events.push({ kind: 'COMBAT_LOSE', message: `敗北撤退 (-${lostGold}G)` });
    addLog(
      state,
      player.id,
      `${player.name}は戦闘に敗北し撤退（-${lostGold}G / HP${player.hp}）`,
      'COMBAT'
    );
  } else if (outcome === 'DRAW') {
    player.hp = Math.max(1, Math.min(player.maxHp, finalPlayerHp));
    addLog(state, player.id, `${player.name}の戦闘は3手引き分け（押し返し）。`, 'COMBAT');
  } else if (outcome === 'FLED') {
    player.hp = Math.max(1, Math.min(player.maxHp, finalPlayerHp));
    addLog(state, player.id, `${player.name}は戦闘から離脱した。`, 'COMBAT');
  }

  state.activeCombat = null;
  player.hasActedThisTurn = true;
  checkAndLogReach(state, balance, events);

  if (state.phase === 'GAME_OVER') return;

  if (player.pendingLevelDrafts > 0) {
    player.levelDraftChoices = drawLevelDraftChoices(state, player);
    if (player.levelDraftChoices.length > 0) {
      state.phase = 'LEVEL_DRAFT';
      return;
    } else {
      player.pendingLevelDrafts = 0;
    }
  }
  state.phase = 'PLAYER_ACTION';
}

function advanceTurn(
  state: GameState,
  balance: BalanceConfig,
  events: EngineEvent[]
): void {
  const actor = state.players[state.activePlayerIndex];
  // Clear statuses that expire at the end of actor's own turn
  actor.sabotageImmune = false;
  actor.movePenalty = 0;
  actor.efficiencyDebuff = false;
  actor.moveBonusThisTurn = 0;
  actor.ultAssaultActive = false;

  checkAndLogReach(state, balance, events);
  if (state.phase === 'GAME_OVER') return;

  // Next actor
  let nextIdx = state.activePlayerIndex + 1;
  if (nextIdx >= state.players.length) {
    nextIdx = 0;
    if (state.round >= state.maxRounds) {
      // Judge victory
      const winner = decideJudgeWinner(state.players, (count) => {
        const r = nextInt(state.rngState, count);
        state.rngState = r.nextState;
        return r.value;
      });
      const wp = state.players[winner.playerId];
      declareWinner(state, wp, winner.route, false, `判定勝ち：${winner.reason}`, events);
      return;
    }
    state.round++;
  }
  state.activePlayerIndex = nextIdx;
  beginPlayerTurn(state, balance, events);
}

function maybeEnterLevelDraftOrStay(state: GameState, player: PlayerState): void {
  if (state.phase === 'GAME_OVER') return;
  if (player.pendingLevelDrafts > 0) {
    player.levelDraftChoices = drawLevelDraftChoices(state, player);
    if (player.levelDraftChoices.length > 0) {
      state.phase = 'LEVEL_DRAFT';
      return;
    }
    player.pendingLevelDrafts = 0;
  }
  state.phase = 'PLAYER_ACTION';
}

export function applyCommand(
  inputState: GameState,
  cmd: GameCommand,
  customBalance?: Partial<BalanceConfig>
): CommandResult {
  const balance = getBalance(customBalance);
  const state = cloneState(inputState);
  const events: EngineEvent[] = [];

  if (state.phase === 'GAME_OVER') {
    return { nextState: state, events, ok: false, error: 'ゲームは終了しています。' };
  }

  const player = state.players[state.activePlayerIndex];
  state.turnStepCount++;

  // 1) Contract Draft
  if (cmd.type === 'CHOOSE_CONTRACT_DRAFT') {
    if (state.phase !== 'CONTRACT_DRAFT' || !player.pendingContractChapter) {
      return { nextState: inputState, events, ok: false, error: '契約選択フェーズではありません。' };
    }
    if (!player.contractDraftChoices.includes(cmd.contractId)) {
      return { nextState: inputState, events, ok: false, error: '無効な契約です。' };
    }
    const ch = player.pendingContractChapter;
    player.contracts.push(cmd.contractId);
    if (ch === 2) player.hasCh2Contract = true;
    if (ch === 3) player.hasCh3Contract = true;
    player.pendingContractChapter = null;
    player.contractDraftChoices = [];

    // Immediate effects of contract
    if (cmd.contractId === 'C2_GUILD_CHARTER') {
      player.gold += 35;
      player.maxHp = Math.max(12, player.maxHp - 4);
      player.hp = Math.min(player.hp, player.maxHp);
    } else if (cmd.contractId === 'C2_FORBIDDEN_PACT') {
      player.researchPoints += 2;
      player.gold = Math.max(0, player.gold - 15);
    } else if (cmd.contractId === 'C2_SHADOW_LEDGER') {
      player.gold += 20;
    } else if (cmd.contractId === 'C3_ARCHIVIST_ASCENT') {
      player.researchPoints += 3;
    } else if (cmd.contractId === 'C3_IRON_MONOPOLY') {
      player.gold += 55;
    } else if (cmd.contractId === 'C3_ASTRAL_CONVERGENCE') {
      player.gold = Math.max(0, player.gold - 15);
    } else if (cmd.contractId === 'C3_GAMBLER_CROWN') {
      player.gold += 30;
    }

    const def = CONTRACTS[cmd.contractId];
    addLog(state, player.id, `【契約】${player.name}が「${def.name}」と契約（${def.merit}）。`, 'CONTRACT');
    events.push({ kind: 'FACILITY', message: `契約: ${def.name}` });
    checkAndLogReach(state, balance, events);

    // Check if another chapter contract is pending immediately (rare edge case)
    if (state.chapter >= 3 && !player.hasCh3Contract) {
      player.pendingContractChapter = 3;
      player.contractDraftChoices = drawContractDraftChoices(state, 3);
      state.phase = 'CONTRACT_DRAFT';
    } else {
      state.phase = 'PLAYER_ACTION';
    }
    return { nextState: state, events, ok: true };
  }

  // 2) Level Draft
  if (cmd.type === 'CHOOSE_LEVEL_DRAFT') {
    if (state.phase !== 'LEVEL_DRAFT') {
      return { nextState: inputState, events, ok: false, error: 'スキル選択フェーズではありません。' };
    }
    if (!player.levelDraftChoices.includes(cmd.skillId)) {
      return { nextState: inputState, events, ok: false, error: '無効なスキルです。' };
    }
    player.skills.push(cmd.skillId);
    player.pendingLevelDrafts = Math.max(0, player.pendingLevelDrafts - 1);
    player.levelDraftChoices = [];
    const sk = SKILL_POOL[cmd.skillId];
    addLog(state, player.id, `${player.name}がスキル「${sk.name}」を習得！`, 'ACTION');
    events.push({ kind: 'LEVEL_UP', message: `習得: ${sk.name}` });

    if (player.pendingLevelDrafts > 0) {
      player.levelDraftChoices = drawLevelDraftChoices(state, player);
      if (player.levelDraftChoices.length === 0) {
        player.pendingLevelDrafts = 0;
        state.phase = 'PLAYER_ACTION';
      }
    } else {
      state.phase = 'PLAYER_ACTION';
    }
    return { nextState: state, events, ok: true };
  }

  // 3) Active Combat
  if (cmd.type === 'COMBAT_ACTION') {
    if (state.phase !== 'COMBAT' || !state.activeCombat) {
      return { nextState: inputState, events, ok: false, error: '戦闘中ではありません。' };
    }
    const step = stepCombat(state.activeCombat, cmd.action, player, balance, state.rngState);
    state.rngState = step.nextRngState;
    state.activeCombat = step.combat;
    if (step.consumedItemIndex !== null) {
      player.consumables.splice(step.consumedItemIndex, 1);
    }
    if (step.fleeGoldPaid > 0) {
      player.gold = Math.max(0, player.gold - step.fleeGoldPaid);
    }
    // Keep extra gold earned from Garde's skill in a simple way via log/outcome
    events.push({ kind: 'COMBAT_HIT' });

    if (step.combat.outcome !== 'ONGOING') {
      finishCombatOutcome(
        state,
        player,
        step.combat.outcome,
        step.combat.enemy.sourceKind,
        step.combat.enemy.tileKey,
        step.combat.enemy.goldReward,
        step.bonusGoldEarned,
        step.combat.playerHp,
        step.combat.playerMercBuffer,
        balance,
        events
      );
    }
    return { nextState: state, events, ok: true };
  }

  if (state.phase !== 'PLAYER_ACTION') {
    return { nextState: inputState, events, ok: false, error: '現在は行動フェーズではありません。' };
  }

  // 4) Map Consumable (free action)
  if (cmd.type === 'USE_MAP_ITEM') {
    const cid = player.consumables[cmd.itemIndex];
    if (!cid || !CONSUMABLE_POOL[cid]?.usableOnMap) {
      return { nextState: inputState, events, ok: false, error: 'マップで使用できないアイテムです。' };
    }
    player.consumables.splice(cmd.itemIndex, 1);
    if (cid === 'POTION') {
      const heal = Math.round(player.maxHp * 0.4);
      player.hp = Math.min(player.maxHp, player.hp + heal);
      addLog(state, player.id, `${player.name}が回復薬を使用（HP+${heal}）。`, 'ACTION');
    } else if (cid === 'SWIFT_FEATHER') {
      player.moveBonusThisTurn += 2;
      addLog(state, player.id, `${player.name}が迅速の羽を使用（移動力+2）。`, 'ACTION');
    } else if (cid === 'SCROLL_FRAGMENT') {
      player.researchPoints += 1;
      addLog(state, player.id, `${player.name}が古文書片を解読（解読+1pt）。`, 'ACTION');
    }
    checkAndLogReach(state, balance, events);
    return { nextState: state, events, ok: true };
  }

  // 5) Move (free action, once per turn)
  if (cmd.type === 'MOVE') {
    if (player.hasMovedThisTurn) {
      return { nextState: inputState, events, ok: false, error: 'このターンは既に移動済みです。' };
    }
    const maxMove = getPlayerEffectiveMove(state, player, balance);
    const forestFree = getPlayerForestFree(state, player, balance);
    const reachable = computeReachable(state.tiles, player.posKey, maxMove, state.chapter, forestFree);
    const node = reachable[cmd.toKey];
    if (!node) {
      return { nextState: inputState, events, ok: false, error: 'そのマスには到達できません。' };
    }
    const moved = cmd.toKey !== player.posKey;
    player.posKey = cmd.toKey;
    player.hasMovedThisTurn = true;
    events.push({ kind: 'MOVE', message: moved ? cmd.toKey : '待機' });

    // Garde's city pass passive (max once per turn)
    if (node.passesCity && !player.cityPassGoldEarnedThisTurn && balance.chars[player.charId].cityPassGold > 0) {
      let gain = balance.chars[player.charId].cityPassGold;
      if (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE') gain += 10;
      const prevG = player.gold;
      player.gold += gain;
      player.cityPassGoldEarnedThisTurn = true;
      events.push({ kind: 'COIN', message: `+${gain}G` });
      addLog(state, player.id, `${player.name}の黄金の融通：都市経由で+${gain}G（所持${prevG}→${player.gold}G）`, 'MOVE');
    }

    refreshAllProgress(state, balance);
    return { nextState: state, events, ok: true };
  }

  // 6) End Turn
  if (cmd.type === 'END_TURN') {
    advanceTurn(state, balance, events);
    return { nextState: state, events, ok: true };
  }

  // Below commands require main action remaining
  if (player.hasActedThisTurn) {
    return { nextState: inputState, events, ok: false, error: 'このターンのメイン行動は完了しています。' };
  }

  const currentTile = state.tiles[player.posKey];
  if (!currentTile) {
    return { nextState: inputState, events, ok: false, error: '不正な座標です。' };
  }

  // 7) CHARGE_ULT
  if (cmd.type === 'CHARGE_ULT') {
    if (state.chapter < 3) {
      return { nextState: inputState, events, ok: false, error: '奥義は第3章で解放されます。' };
    }
    if (player.ultUsed || player.ultCharged) {
      return { nextState: inputState, events, ok: false, error: '奥義は使用済みまたは準備中です。' };
    }
    player.ultCharged = true;
    player.hasActedThisTurn = true;
    const meta = CHAR_META[player.charId];
    addLog(
      state,
      player.id,
      `【奥義予告】${player.name}が奥義「${meta.ultName}」のチャージを開始！（次ターン発動確定）`,
      'REACH'
    );
    events.push({ kind: 'ULT', message: `奥義チャージ: ${meta.ultName}` });
    return { nextState: state, events, ok: true };
  }

  // 8) TRIGGER_ULT
  if (cmd.type === 'TRIGGER_ULT') {
    if (!player.ultCharged || player.ultUsed) {
      return { nextState: inputState, events, ok: false, error: '奥義がチャージされていません。' };
    }
    player.ultCharged = false;
    player.ultUsed = true;
    const meta = CHAR_META[player.charId];

    if (player.charId === 'VARGAS') {
      const heal = Math.round(player.maxHp * 0.35);
      player.hp = Math.min(player.maxHp, player.hp + heal);
      player.ultAssaultActive = true;
      player.moveBonusThisTurn += 2;
      player.hasMovedThisTurn = false;
      // Does NOT consume main action so Vargas can immediately move & assault!
      addLog(state, player.id, `【奥義発動】${player.name}「${meta.ultName}」！HP+${heal}・再移動+2・戦闘ATK+12/SHD+15！`, 'ACTION');
      events.push({ kind: 'ULT', message: meta.ultName });
      return { nextState: state, events, ok: true };
    }

    if (player.charId === 'LILIA') {
      const targetKey = cmd.targetTileKey && state.tiles[cmd.targetTileKey] && !isTileSealed(state.tiles[cmd.targetTileKey], state.chapter)
        ? cmd.targetTileKey
        : Object.values(state.tiles).find((t) => t.kind === 'LIBRARY')?.key ?? player.posKey;
      player.posKey = targetKey;
      player.researchPoints += 4;
      addLog(state, player.id, `【奥義発動】${player.name}「${meta.ultName}」！転移＋解読+4pt（計${player.researchPoints}pt）`, 'ACTION');
      events.push({ kind: 'ULT', message: meta.ultName });
      if (state.tiles[targetKey]?.kind === 'LIBRARY' && player.researchPoints >= balance.researchTargetPoints) {
        declareWinner(state, player, 'RESEARCH', true, `禁書解読 ${player.researchPoints}pt 完了`, events);
        return { nextState: state, events, ok: true };
      }
      player.hasActedThisTurn = true;
      checkAndLogReach(state, balance, events);
      return { nextState: state, events, ok: true };
    }

    if (player.charId === 'GARDE') {
      player.gold += 35;
      const cityCandidates = Object.values(state.tiles).filter(
        (t) =>
          t.kind === 'CITY' &&
          hexDistanceKeys(player.posKey, t.key) <= 2 &&
          !(t.cityOwnerId === player.id && t.cityLevel === 2 && t.cityLocked)
      );
      const chosenCity =
        (cmd.targetCityKey && cityCandidates.find((c) => c.key === cmd.targetCityKey)) ||
        cityCandidates.sort((a, b) => {
          const sa = a.cityOwnerId !== player.id && a.cityOwnerId !== null ? 2 : a.cityOwnerId === null ? 1 : 0;
          const sb = b.cityOwnerId !== player.id && b.cityOwnerId !== null ? 2 : b.cityOwnerId === null ? 1 : 0;
          return sb - sa;
        })[0];
      if (chosenCity) {
        chosenCity.cityOwnerId = player.id;
        chosenCity.cityLevel = 2;
        chosenCity.cityLocked = true;
        addLog(state, player.id, `【奥義発動】${player.name}「${meta.ultName}」！+35G＆都市(${chosenCity.key})を無料Lv.2ロック化！`, 'ACTION');
      } else {
        addLog(state, player.id, `【奥義発動】${player.name}「${meta.ultName}」！+35G獲得！`, 'ACTION');
      }
      player.hasActedThisTurn = true;
      events.push({ kind: 'ULT', message: meta.ultName });
      checkAndLogReach(state, balance, events);
      return { nextState: state, events, ok: true };
    }

    if (player.charId === 'CELESTIA') {
      const catTile = Object.values(state.tiles).find((t) => t.kind === 'GRAND_CATHEDRAL');
      if (catTile) player.posKey = catTile.key;
      if (player.seals < balance.ritualSealsRequired) {
        player.seals++;
        addLog(state, player.id, `【奥義発動】${player.name}「${meta.ultName}」！大聖堂へ転移し聖印+1（計${player.seals}/${balance.ritualSealsRequired}）`, 'ACTION');
      } else {
        player.ritualChanted = true;
        addLog(state, player.id, `【奥義発動】${player.name}「${meta.ultName}」！大聖堂へ転移し儀式詠唱完了！（次手番完遂で勝利）`, 'REACH');
      }
      player.hasActedThisTurn = true;
      events.push({ kind: 'ULT', message: meta.ultName });
      checkAndLogReach(state, balance, events);
      return { nextState: state, events, ok: true };
    }
  }

  // 9) START_COMBAT
  if (cmd.type === 'START_COMBAT') {
    const sourceKind = getTileEnemySource(currentTile);
    if (!sourceKind) {
      return { nextState: inputState, events, ok: false, error: 'このマスには戦闘対象がいません。' };
    }
    if (sourceKind === 'ALTAR_GUARD' && currentTile.altarClaimedBy.includes(player.id)) {
      return { nextState: inputState, events, ok: false, error: 'この祭壇の聖印は既に取得済みです。' };
    }
    if (sourceKind === 'DEMON_LORD' && state.chapter < 3) {
      return { nextState: inputState, events, ok: false, error: '魔王城は第3章まで封印されています。' };
    }

    const totalOutposts = countTotalOutpostsDefeated(state);
    const enemyRes = createEnemyState(
      sourceKind,
      currentTile.key,
      state.chapter,
      state.activeEraTheme,
      totalOutposts,
      balance,
      state.rngState
    );
    state.rngState = enemyRes.nextRngState;
    const combat = createCombatState(player, enemyRes.enemy, state.activeEraTheme);
    events.push({ kind: 'COMBAT_START', message: enemyRes.enemy.name });

    if (player.isHuman) {
      state.activeCombat = combat;
      state.phase = 'COMBAT';
      return { nextState: state, events, ok: true };
    }

    // AI resolves through the exact same stepCombat engine
    const autoRes = autoResolveCombatForAi(combat, player, balance, state.rngState);
    state.rngState = autoRes.nextRngState;
    if (autoRes.fleeGoldPaid > 0) {
      player.gold = Math.max(0, player.gold - autoRes.fleeGoldPaid);
    }
    if (autoRes.consumedItemIndex !== null) {
      player.consumables.splice(autoRes.consumedItemIndex, 1);
    }
    finishCombatOutcome(
      state,
      player,
      autoRes.combat.outcome,
      autoRes.combat.enemy.sourceKind,
      autoRes.combat.enemy.tileKey,
      autoRes.combat.enemy.goldReward,
      autoRes.bonusGoldEarned,
      autoRes.combat.playerHp,
      autoRes.combat.playerMercBuffer,
      balance,
      events
    );
    return { nextState: state, events, ok: true };
  }

  // 10) SWEEP_COMBAT
  if (cmd.type === 'SWEEP_COMBAT') {
    const sourceKind = getTileEnemySource(currentTile);
    if (!sourceKind || sourceKind === 'DEMON_LORD') {
      return { nextState: inputState, events, ok: false, error: 'この対象は掃討できません。' };
    }
    if (sourceKind === 'ALTAR_GUARD' && currentTile.altarClaimedBy.includes(player.id)) {
      return { nextState: inputState, events, ok: false, error: 'この祭壇の聖印は既に取得済みです。' };
    }
    const enemyRes = createEnemyState(
      sourceKind,
      currentTile.key,
      state.chapter,
      state.activeEraTheme,
      countTotalOutpostsDefeated(state),
      balance,
      state.rngState
    );
    state.rngState = enemyRes.nextRngState;
    const sweep = evaluateSweep(player, enemyRes.enemy, state.activeEraTheme, balance);
    if (!sweep.canSweep) {
      return { nextState: inputState, events, ok: false, error: '戦力差が足りず掃討できません。' };
    }
    player.winsBySweep++;
    finishCombatOutcome(
      state,
      player,
      'VICTORY',
      sourceKind,
      currentTile.key,
      enemyRes.enemy.goldReward,
      0,
      Math.max(1, player.hp - sweep.expectedHpLoss),
      player.mercenary ? player.mercenary.hpBuffer : 0,
      balance,
      events
    );
    return { nextState: state, events, ok: true };
  }

  // 11) CONVERT_GOLD (usable anywhere)
  if (cmd.type === 'CONVERT_GOLD') {
    if (cmd.option === 'MERCENARY') {
      if (player.mercenary) {
        return { nextState: inputState, events, ok: false, error: '既に傭兵を雇用中です。' };
      }
      const cost = computeAdjustedCost(balance.mercenaryCost, player, state, balance, { isCityOrEcon: true });
      if (player.gold < cost) {
        return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${cost}G）。` };
      }
      player.gold -= cost;
      player.mercenary = {
        atkBonus: balance.mercenaryAtkBonus,
        hpBuffer: balance.mercenaryHpBuffer,
      };
      player.hasActedThisTurn = true;
      addLog(state, player.id, `${player.name}が傭兵を雇用（-${cost}G / 次戦ATK+${balance.mercenaryAtkBonus}・耐久+${balance.mercenaryHpBuffer}）。`, 'ACTION');
      events.push({ kind: 'FACILITY', message: `傭兵雇用 -${cost}G` });
      return { nextState: state, events, ok: true };
    } else {
      const cost = computeAdjustedCost(balance.buyBookCost, player, state, balance, { isCityOrEcon: true });
      if (player.gold < cost) {
        return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${cost}G）。` };
      }
      player.gold -= cost;
      const gain = balance.buyBookPoints + (player.contracts.includes('C3_ARCHIVIST_ASCENT') ? 1 : 0);
      player.researchPoints += gain;
      player.hasActedThisTurn = true;
      addLog(state, player.id, `${player.name}が古文書を購入（-${cost}G / 解読+${gain}pt）。`, 'ACTION');
      events.push({ kind: 'FACILITY', message: `解読+${gain}pt` });
      checkAndLogReach(state, balance, events);
      return { nextState: state, events, ok: true };
    }
  }

  // 12) SABOTAGE (distance 0..1, 20G, 1R immunity)
  if (cmd.type === 'SABOTAGE') {
    const target = state.players.find((p) => p.id === cmd.targetPlayerId);
    if (!target || target.id === player.id) {
      return { nextState: inputState, events, ok: false, error: '有効な対象ではありません。' };
    }
    if (hexDistanceKeys(player.posKey, target.posKey) > 1) {
      return { nextState: inputState, events, ok: false, error: '対象が遠すぎます（距離0〜1のみ）。' };
    }
    if (target.sabotageImmune) {
      return { nextState: inputState, events, ok: false, error: '対象は妨害免疫中です。' };
    }
    const baseSabotage = player.contracts.includes('C2_SHADOW_LEDGER') ? 0 : balance.sabotageCost;
    const cost = baseSabotage === 0 ? 0 : computeAdjustedCost(baseSabotage, player, state, balance);
    if (player.gold < cost) {
      return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${cost}G）。` };
    }
    const prevG = player.gold;
    player.gold -= cost;
    const stealMax = balance.sabotageStealMax + (player.contracts.includes('C2_SHADOW_LEDGER') ? 10 : 0);
    const extraLoss = target.contracts.includes('C2_SHADOW_LEDGER') ? 5 : 0;
    const stolen = Math.min(target.gold, stealMax + extraLoss);
    const gainedByActor = Math.min(stealMax, stolen);
    target.gold -= stolen;
    player.gold += gainedByActor;
    target.movePenalty = Math.max(target.movePenalty, 1);
    target.efficiencyDebuff = true;
    target.sabotageImmune = true;
    player.sabotagesPerformed++;
    player.hasActedThisTurn = true;
    addLog(
      state,
      player.id,
      `【妨害】${player.name}が${target.name}を妨害！（-${cost}G / 相手-${stolen}G・自分+${gainedByActor}G・所持${prevG}→${player.gold}G / 減速・1R免疫付与）`,
      'SABOTAGE'
    );
    events.push({ kind: 'SABOTAGE', message: `${target.name}へ妨害!` });
    return { nextState: state, events, ok: true };
  }

  // 13) REST (usable anywhere)
  if (cmd.type === 'REST') {
    let healRatio = balance.restHealRatio;
    if (player.contracts.includes('C2_BLOOD_OATH')) healRatio *= 0.5;
    const heal = Math.round(player.maxHp * healRatio);
    player.hp = Math.min(player.maxHp, player.hp + heal);
    let goldGain = player.contracts.includes('C3_IRON_MONOPOLY') ? 0 : balance.restGold;
    if (goldGain > 0 && state.activeEraTheme === 'CH2_GOLDEN_VOYAGE') goldGain += 5;
    const prevG = player.gold;
    player.gold += goldGain;
    player.hasActedThisTurn = true;
    addLog(state, player.id, `${player.name}が休息（HP+${heal} / +${goldGain}G / 所持${prevG}→${player.gold}G）。`, 'ACTION');
    events.push({ kind: 'COIN', message: `HP+${heal} / +${goldGain}G` });
    return { nextState: state, events, ok: true };
  }

  // 14) USE_FACILITY
  if (cmd.type === 'USE_FACILITY') {
    if (cmd.action === 'LIBRARY_STUDY') {
      if (currentTile.kind !== 'LIBRARY') {
        return { nextState: inputState, events, ok: false, error: '図書館にいません。' };
      }
      const lib = getLibraryGain(state, player, currentTile.key, balance);
      let bonus = 0;
      if (player.weaponId && EQUIPMENT_POOL[player.weaponId]?.passiveTag === 'RESEARCH_UP') {
        const r = nextFloat(state.rngState);
        state.rngState = r.nextState;
        if (r.value < 0.5) bonus += 1;
      }
      if (state.activeEraTheme === 'CH2_FORBIDDEN_FLOOD') {
        const r = nextFloat(state.rngState);
        state.rngState = r.nextState;
        if (r.value < 0.34) bonus += 1;
      }
      const totalPts = lib.points + bonus;
      player.researchPoints += totalPts;
      player.lastLibraryKey = currentTile.key;
      player.vargasWorkBoost = false;
      player.hasActedThisTurn = true;
      if (lib.isMilestoneEligible) {
        addMilestones(state, player, 1, balance, events);
      }
      addLog(
        state,
        player.id,
        `${player.name}が禁書を解読（+${totalPts}pt${lib.isRepeat && !lib.isMilestoneEligible ? '・連用' : ''} / 計${player.researchPoints}/${balance.researchTargetPoints}pt）`,
        'ACTION'
      );
      events.push({ kind: 'FACILITY', message: `解読+${totalPts}pt` });
      checkAndLogReach(state, balance, events);
      maybeEnterLevelDraftOrStay(state, player);
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'LIBRARY_DECLARE') {
      if (currentTile.kind !== 'LIBRARY') {
        return { nextState: inputState, events, ok: false, error: '図書館にいません。' };
      }
      if (player.researchPoints < balance.researchTargetPoints) {
        return { nextState: inputState, events, ok: false, error: '解読ポイントが不足しています。' };
      }
      declareWinner(state, player, 'RESEARCH', true, `禁書解読 ${player.researchPoints}pt 完了宣言`, events);
      return { nextState: state, events, ok: true };
    }

    if (
      cmd.action === 'CITY_INVEST_LV1' ||
      cmd.action === 'CITY_UPGRADE_LV2' ||
      cmd.action === 'CITY_LOCK' ||
      cmd.action === 'CITY_BUYOUT'
    ) {
      if (currentTile.kind !== 'CITY') {
        return { nextState: inputState, events, ok: false, error: '都市にいません。' };
      }
      const info = getCityActionCost(state, player, currentTile, balance);
      if (info.action !== cmd.action) {
        return { nextState: inputState, events, ok: false, error: '現在この都市で実行できない操作です。' };
      }
      if (player.gold < info.cost) {
        return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${info.cost}G）。` };
      }
      const prevG = player.gold;
      const hadBoost = player.vargasWorkBoost;
      const prevDip = player.progress.DIPLOMACY;
      player.gold -= info.cost;
      player.vargasWorkBoost = false;
      const tileLabel = getTileDisplayName(currentTile);
      const boostTag = hadBoost ? `(工作-${balance.vargasWorkBoostGoldDiscount}G)` : '';
      let prevOwnerRef: PlayerState | null = null;
      let prevOwnerDip = 0;

      if (cmd.action === 'CITY_INVEST_LV1') {
        currentTile.cityOwnerId = player.id;
        currentTile.cityLevel = 1;
        currentTile.cityLocked = false;
      } else if (cmd.action === 'CITY_UPGRADE_LV2') {
        currentTile.cityLevel = 2;
      } else if (cmd.action === 'CITY_LOCK') {
        currentTile.cityLocked = true;
      } else if (cmd.action === 'CITY_BUYOUT') {
        const prevOwner = currentTile.cityOwnerId;
        prevOwnerRef = prevOwner !== null ? state.players[prevOwner] ?? null : null;
        prevOwnerDip = prevOwnerRef?.progress.DIPLOMACY ?? 0;
        currentTile.cityOwnerId = player.id;
        currentTile.cityLevel = 1;
        currentTile.cityLocked = false;
      }
      if (player.skills.includes('SK_SCHOLAR_INVEST')) {
        player.researchPoints += 1;
      }
      addMilestones(state, player, 1, balance, events);
      player.hasActedThisTurn = true;
      refreshAllProgress(state, balance);
      const nextDip = player.progress.DIPLOMACY;
      if (cmd.action === 'CITY_BUYOUT' && prevOwnerRef) {
        addLog(
          state,
          player.id,
          `${player.name}が${prevOwnerRef.name}の${tileLabel}を買収！（-${info.cost}G${boostTag}・所持${prevG}→${player.gold}G / 連邦 ${prevDip}→${nextDip}%・${prevOwnerRef.name} ${prevOwnerDip}→${prevOwnerRef.progress.DIPLOMACY}%）`,
          'ACTION'
        );
      } else if (cmd.action === 'CITY_LOCK') {
        addLog(
          state,
          player.id,
          `${player.name}が${tileLabel}に盟約ロック（-${info.cost}G${boostTag}・所持${prevG}→${player.gold}G / 連邦％は不変${nextDip}%）`,
          'ACTION'
        );
      } else {
        addLog(
          state,
          player.id,
          `${player.name}が${tileLabel}で${info.label}（-${info.cost}G${boostTag}・所持${prevG}→${player.gold}G / 連邦 ${prevDip}→${nextDip}%）`,
          'ACTION'
        );
      }
      events.push({ kind: 'FACILITY', message: info.label });
      checkAndLogReach(state, balance, events);
      maybeEnterLevelDraftOrStay(state, player);
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'ALTAR_PAY') {
      if (currentTile.kind !== 'ALTAR' && currentTile.kind !== 'PHANTOM_ALTAR') {
        return { nextState: inputState, events, ok: false, error: '祭壇にいません。' };
      }
      if (currentTile.altarClaimedBy.includes(player.id)) {
        return { nextState: inputState, events, ok: false, error: 'この祭壇の聖印は取得済みです。' };
      }
      const cost = getAltarPayCost(state, player, currentTile, balance);
      if (player.gold < cost) {
        return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${cost}G）。` };
      }
      player.gold -= cost;
      grantSealFromAltar(state, player, currentTile, balance, events, `奉納-${cost}G`);
      player.hasActedThisTurn = true;
      checkAndLogReach(state, balance, events);
      maybeEnterLevelDraftOrStay(state, player);
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'CATHEDRAL_CHANT') {
      if (currentTile.kind !== 'GRAND_CATHEDRAL' || state.chapter < 3) {
        return { nextState: inputState, events, ok: false, error: '第3章の大聖堂で実行できます。' };
      }
      if (player.seals < balance.ritualSealsRequired) {
        return { nextState: inputState, events, ok: false, error: `聖印が${balance.ritualSealsRequired}つ必要です。` };
      }
      const cost = getCathedralChantCost(state, player, balance);
      if (player.gold < cost) {
        return { nextState: inputState, events, ok: false, error: `供物が不足しています（必要: ${cost}G）。` };
      }
      player.gold -= cost;
      player.ritualChanted = true;
      player.hasActedThisTurn = true;
      addLog(
        state,
        player.id,
        `【儀式リーチ】${player.name}が大聖堂で最終儀式を詠唱！（-${cost}G / 次ターン完遂で勝利確定）`,
        'REACH'
      );
      events.push({ kind: 'REACH', message: '最終儀式リーチ!' });
      checkAndLogReach(state, balance, events);
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'CATHEDRAL_FINISH') {
      if (currentTile.kind !== 'GRAND_CATHEDRAL' || state.chapter < 3) {
        return { nextState: inputState, events, ok: false, error: '第3章の大聖堂で実行できます。' };
      }
      if (!player.ritualChanted || player.seals < balance.ritualSealsRequired) {
        return { nextState: inputState, events, ok: false, error: '先に儀式詠唱を完了してください。' };
      }
      declareWinner(state, player, 'RITUAL', true, '星霊儀式完遂', events);
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'RUINS_EXPLORE') {
      if (currentTile.kind !== 'RUINS') {
        return { nextState: inputState, events, ok: false, error: '遺跡にいません。' };
      }
      let g = balance.ruinsGold;
      if (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE') g += 8;
      player.gold += g;
      player.researchPoints += balance.ruinsResearchPoints;
      const chKey = String(state.chapter);
      const claimed = currentTile.ruinsClaimedByChapter[chKey] ?? [];
      let bonusText = '';
      if (!claimed.includes(player.id)) {
        currentTile.ruinsClaimedByChapter[chKey] = [...claimed, player.id];
        addMilestones(state, player, 1, balance, events);
        bonusText = '・+1pt';
        if (player.consumables.length < 3) {
          const itemPick = pickOne<ConsumableId>(state.rngState, ['POTION', 'SWIFT_FEATHER', 'SCROLL_FRAGMENT']);
          state.rngState = itemPick.nextState;
          player.consumables.push(itemPick.value);
          bonusText += `・${CONSUMABLE_POOL[itemPick.value].name}`;
        }
      }
      player.hasActedThisTurn = true;
      addLog(state, player.id, `${player.name}が遺跡を探索（+${g}G / 解読+${balance.ruinsResearchPoints}pt${bonusText}）`, 'ACTION');
      events.push({ kind: 'COIN', message: `+${g}G` });
      checkAndLogReach(state, balance, events);
      maybeEnterLevelDraftOrStay(state, player);
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'MARKET_TRADE') {
      if (currentTile.kind !== 'MARKET') {
        return { nextState: inputState, events, ok: false, error: '市場にいません。' };
      }
      let g = balance.marketGold;
      if (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE') g += 10;
      player.gold += g;
      const heal = Math.round(player.maxHp * balance.marketHealRatio);
      player.hp = Math.min(player.maxHp, player.hp + heal);
      player.hasActedThisTurn = true;
      addLog(state, player.id, `${player.name}が市場で商取引（+${g}G / HP+${heal}）`, 'ACTION');
      events.push({ kind: 'COIN', message: `+${g}G` });
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'MARKET_BUY_EQUIP' && cmd.equipId) {
      if (currentTile.kind !== 'MARKET') {
        return { nextState: inputState, events, ok: false, error: '市場にいません。' };
      }
      const eq = EQUIPMENT_POOL[cmd.equipId];
      if (!eq) return { nextState: inputState, events, ok: false, error: '無効な装備です。' };
      const cost = computeAdjustedCost(eq.price, player, state, balance, { isCityOrEcon: true });
      if (player.gold < cost) {
        return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${cost}G）。` };
      }
      const prevG = player.gold;
      player.gold -= cost;
      applyEquip(player, eq.id);
      player.gold += balance.marketPurchaseBonusGold;
      player.hasActedThisTurn = true;
      addLog(
        state,
        player.id,
        `${player.name}が市場で「${eq.name}」を購入（-${cost}G / 購入ボーナス+${balance.marketPurchaseBonusGold}G / 所持${prevG}→${player.gold}G）`,
        'ACTION'
      );
      events.push({ kind: 'FACILITY', message: `購入: ${eq.name}` });
      return { nextState: state, events, ok: true };
    }

    if (cmd.action === 'MARKET_BUY_ITEM' && cmd.itemId) {
      if (currentTile.kind !== 'MARKET') {
        return { nextState: inputState, events, ok: false, error: '市場にいません。' };
      }
      if (player.consumables.length >= 3) {
        return { nextState: inputState, events, ok: false, error: '消耗品枠（3枠）が満杯です。' };
      }
      const item = CONSUMABLE_POOL[cmd.itemId];
      if (!item) return { nextState: inputState, events, ok: false, error: '無効な消耗品です。' };
      const cost = computeAdjustedCost(item.price, player, state, balance, { isCityOrEcon: true });
      if (player.gold < cost) {
        return { nextState: inputState, events, ok: false, error: `ゴールドが不足しています（必要: ${cost}G）。` };
      }
      const prevG = player.gold;
      player.gold -= cost;
      player.consumables.push(item.id);
      player.gold += balance.marketPurchaseBonusGold;
      player.hasActedThisTurn = true;
      addLog(
        state,
        player.id,
        `${player.name}が市場で「${item.name}」を購入（-${cost}G / 購入ボーナス+${balance.marketPurchaseBonusGold}G / 所持${prevG}→${player.gold}G）`,
        'ACTION'
      );
      events.push({ kind: 'FACILITY', message: `購入: ${item.name}` });
      return { nextState: state, events, ok: true };
    }
  }

  return { nextState: inputState, events, ok: false, error: '未対応または無効なコマンドです。' };
}

export function getAvailableMarketOffers(): {
  weapons: string[];
  armors: string[];
  consumables: ConsumableId[];
} {
  return {
    weapons: Object.values(EQUIPMENT_POOL)
      .filter((e) => e.slot === 'WEAPON')
      .map((e) => e.id),
    armors: Object.values(EQUIPMENT_POOL)
      .filter((e) => e.slot === 'ARMOR')
      .map((e) => e.id),
    consumables: Object.keys(CONSUMABLE_POOL) as ConsumableId[],
  };
}
