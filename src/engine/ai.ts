import { ACTIVE_BALANCE, type BalanceConfig } from './balanceConfig';
import { createEnemyState, evaluateSweep } from './combat';
import { CHAR_META, CONTRACTS, EQUIPMENT_POOL, SKILL_POOL } from './contentPools';
import {
  computeAdjustedCost,
  getAltarPayCost,
  getCathedralChantCost,
  getCityActionCost,
  getLibraryGain,
  getPlayerEffectiveMove,
  getPlayerForestFree,
  getTileEnemySource,
} from './engine';
import { computeReachable, hexDistanceKeys, shortestPathCost } from './hex';
import { countPlayerCities, countTotalOutpostsDefeated } from './progress';
import type {
  CharId,
  ContractId,
  GameCommand,
  GameState,
  PlayerIntentPreview,
  PlayerState,
  SkillId,
  TileState,
  VictoryRoute,
} from './types';

function pickRouteWeights(player: PlayerState, state: GameState): Record<VictoryRoute, number> {
  const base: Record<VictoryRoute, number> = {
    CONQUEST: 1.0,
    RESEARCH: 1.0,
    DIPLOMACY: 1.0,
    RITUAL: 1.0,
  };

  // Light character affinity (never hard-locks a route!)
  const rec = CHAR_META[player.charId].recommendedRoute;
  base[rec] += 0.35;

  // Personality weights
  if (player.aiPersonality === 'WARLORD') {
    base.CONQUEST += 0.55;
  } else if (player.aiPersonality === 'RACER') {
    base[player.progress.bestRoute] += 0.45;
  } else if (player.aiPersonality === 'PIVOTER') {
    // Prefer less crowded routes
    for (const other of state.players) {
      if (other.id === player.id) continue;
      if (other.progress.max >= 35) {
        base[other.progress.bestRoute] -= 0.25;
      }
    }
  } else if (player.aiPersonality === 'HUNTER') {
    base.DIPLOMACY += 0.15;
    base.CONQUEST += 0.2;
  }

  // Momentum boost from own progress & contracts
  base.CONQUEST += player.progress.CONQUEST / 120;
  base.RESEARCH += player.progress.RESEARCH / 120;
  base.DIPLOMACY += player.progress.DIPLOMACY / 120;
  base.RITUAL += player.progress.RITUAL / 120;

  if (player.contracts.includes('C2_BLOOD_OATH') || player.contracts.includes('C3_SLAYER_DECREE')) base.CONQUEST += 0.45;
  if (player.contracts.includes('C2_FORBIDDEN_PACT') || player.contracts.includes('C3_ARCHIVIST_ASCENT')) base.RESEARCH += 0.45;
  if (player.contracts.includes('C2_GUILD_CHARTER') || player.contracts.includes('C3_IRON_MONOPOLY')) base.DIPLOMACY += 0.45;
  if (player.contracts.includes('C2_PILGRIM_VOW') || player.contracts.includes('C3_ASTRAL_CONVERGENCE')) base.RITUAL += 0.45;

  return base;
}

function estimateCombatSafety(
  player: PlayerState,
  enemyHp: number,
  enemyAtk: number
): 'SAFE' | 'RISKY' | 'DANGER' {
  let effAtk = player.atk;
  if (player.weaponId && EQUIPMENT_POOL[player.weaponId]) effAtk += EQUIPMENT_POOL[player.weaponId].atkBonus;
  if (player.mercenary) effAtk += player.mercenary.atkBonus;
  if (player.contracts.includes('C2_BLOOD_OATH')) effAtk += 4;
  if (player.contracts.includes('C3_SLAYER_DECREE')) effAtk += 6;
  if (player.ultAssaultActive) effAtk += 12;

  const effHp = player.hp + (player.mercenary ? player.mercenary.hpBuffer : 0);
  const turnsToKill = enemyHp / Math.max(1, effAtk * 1.15);
  const estDmgTaken = Math.max(0, (turnsToKill - 0.5) * enemyAtk * 0.9);
  if (turnsToKill <= 3.0 && estDmgTaken <= effHp * 0.65) return 'SAFE';
  if (turnsToKill <= 3.3 && estDmgTaken <= effHp * 0.95) return 'RISKY';
  return 'DANGER';
}

interface CandidatePlan {
  score: number;
  toKey: string;
  action: GameCommand;
  intent: PlayerIntentPreview;
}

function scoreTileAndAction(
  state: GameState,
  player: PlayerState,
  tile: TileState,
  weights: Record<VictoryRoute, number>,
  balance: BalanceConfig
): CandidatePlan[] {
  const out: CandidatePlan[] = [];
  const totalOutposts = countTotalOutpostsDefeated(state);
  const selfGoalPriority = player.progress.max >= balance.aiSelfGoalThreshold;
  const maxEnemy = state.players
    .filter((p) => p.id !== player.id)
    .reduce<PlayerState | null>((best, p) => (!best || p.progress.max > best.progress.max ? p : best), null);

  // Instant win checks first!
  if (tile.kind === 'LIBRARY' && player.researchPoints >= balance.researchTargetPoints) {
    out.push({
      score: 10000,
      toKey: tile.key,
      action: { type: 'USE_FACILITY', action: 'LIBRARY_DECLARE' },
      intent: {
        targetTileKey: tile.key,
        actionLabel: '解読完了宣言',
        routeFocus: 'RESEARCH',
        isExact: true,
        isReach: true,
        isUltCharge: false,
      },
    });
    return out;
  }

  if (
    tile.kind === 'GRAND_CATHEDRAL' &&
    state.chapter >= 3 &&
    player.seals >= balance.ritualSealsRequired
  ) {
    if (player.ritualChanted) {
      out.push({
        score: 10000,
        toKey: tile.key,
        action: { type: 'USE_FACILITY', action: 'CATHEDRAL_FINISH' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: '最終儀式完遂',
          routeFocus: 'RITUAL',
          isExact: true,
          isReach: true,
          isUltCharge: false,
        },
      });
      return out;
    }
    const chantCost = getCathedralChantCost(state, player, balance);
    if (player.gold >= chantCost) {
      out.push({
        score: 2600,
        toKey: tile.key,
        action: { type: 'USE_FACILITY', action: 'CATHEDRAL_CHANT' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: '最終儀式詠唱',
          routeFocus: 'RITUAL',
          isExact: true,
          isReach: true,
          isUltCharge: false,
        },
      });
    }
  }

  if (tile.kind === 'DEMON_CASTLE' && state.chapter >= 3) {
    const mult = Math.max(0.4, 1 - Math.min(3, totalOutposts) * balance.outpostDebuffRate);
    const bossHp = Math.round(balance.demonLordHp * mult);
    const bossAtk = Math.round(balance.demonLordAtk * mult);
    const safety = estimateCombatSafety(player, bossHp, bossAtk);
    if (safety === 'SAFE' || (safety === 'RISKY' && state.round >= state.maxRounds - 2)) {
      out.push({
        score: safety === 'SAFE' ? 3200 : 1200,
        toKey: tile.key,
        action: { type: 'START_COMBAT', targetKind: 'DEMON_LORD' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: '魔王討伐戦',
          routeFocus: 'CONQUEST',
          isExact: true,
          isReach: true,
          isUltCharge: false,
        },
      });
    }
  }

  // Library study
  if (tile.kind === 'LIBRARY') {
    const lib = getLibraryGain(state, player, tile.key, balance);
    let score = 70 + lib.points * 38 * weights.RESEARCH;
    if (lib.isRepeat && !lib.isMilestoneEligible) score -= 28;
    if (player.researchPoints + lib.points >= balance.researchTargetPoints) score += 160;
    out.push({
      score,
      toKey: tile.key,
      action: { type: 'USE_FACILITY', action: 'LIBRARY_STUDY' },
      intent: {
        targetTileKey: tile.key,
        actionLabel: `禁書解読(+${lib.points}pt)`,
        routeFocus: 'RESEARCH',
        isExact: false,
        isReach: player.progress.max >= balance.reachThreshold,
        isUltCharge: false,
      },
    });
  }

  // City investment / upgrade / lock / buyout
  if (tile.kind === 'CITY') {
    const info = getCityActionCost(state, player, tile, balance);
    if (info.action && player.gold >= info.cost) {
      const counts = countPlayerCities(state, player.id);
      let score = 75 * weights.DIPLOMACY;
      if (info.action === 'CITY_INVEST_LV1') score += 95;
      else if (info.action === 'CITY_UPGRADE_LV2') {
        score += 130 + (counts.lv2 >= 2 ? 90 : 0) + (counts.lv2 === 3 ? 280 : 0);
      } else if (info.action === 'CITY_LOCK') {
        score += counts.lv2 >= 3 ? 135 : 40;
      } else if (info.action === 'CITY_BUYOUT') {
        const owner = tile.cityOwnerId !== null ? state.players[tile.cityOwnerId] : null;
        const ownerLeading = owner && owner.progress.DIPLOMACY >= 55;
        score += 85 + (ownerLeading && !selfGoalPriority ? 140 : 0);
        if (player.aiPersonality === 'HUNTER' && owner?.id === maxEnemy?.id && !selfGoalPriority) {
          score += 90;
        }
      }
      out.push({
        score,
        toKey: tile.key,
        action: { type: 'USE_FACILITY', action: info.action },
        intent: {
          targetTileKey: tile.key,
          actionLabel: info.label,
          routeFocus: 'DIPLOMACY',
          isExact: false,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: false,
        },
      });
    }
  }

  // Altar / Phantom Altar
  if (
    (tile.kind === 'ALTAR' || tile.kind === 'PHANTOM_ALTAR') &&
    !tile.altarClaimedBy.includes(player.id) &&
    player.seals < balance.ritualSealsRequired
  ) {
    const payCost = getAltarPayCost(state, player, tile, balance);
    const guardSafety = estimateCombatSafety(player, balance.altarGuardHp, balance.altarGuardAtk);
    if (guardSafety !== 'DANGER') {
      out.push({
        score: (155 + (tile.kind === 'PHANTOM_ALTAR' ? 20 : 0)) * weights.RITUAL + (guardSafety === 'SAFE' ? 30 : -15),
        toKey: tile.key,
        action: { type: 'START_COMBAT', targetKind: 'ALTAR_GUARD' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: '守護精霊戦',
          routeFocus: 'RITUAL',
          isExact: false,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: false,
        },
      });
    }
    if (player.gold >= payCost) {
      out.push({
        score: (150 + (tile.kind === 'PHANTOM_ALTAR' ? 25 : 0)) * weights.RITUAL,
        toKey: tile.key,
        action: { type: 'USE_FACILITY', action: 'ALTAR_PAY' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: `聖印奉納(${payCost}G)`,
          routeFocus: 'RITUAL',
          isExact: false,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: false,
        },
      });
    }
  }

  // Outpost
  if (tile.kind === 'OUTPOST' && tile.outpostConqueredBy === null) {
    const safety = estimateCombatSafety(player, balance.outpostHp, balance.outpostAtk);
    if (safety !== 'DANGER') {
      out.push({
        score: (safety === 'SAFE' ? 210 : 125) * weights.CONQUEST,
        toKey: tile.key,
        action: { type: 'START_COMBAT', targetKind: 'OUTPOST' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: '前哨砦攻略',
          routeFocus: 'CONQUEST',
          isExact: false,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: false,
        },
      });
    }
  }

  // Hunting tiles
  const sourceKind = getTileEnemySource(tile);
  if (sourceKind === 'HUNTING_LOW' || sourceKind === 'HUNTING_MID') {
    const tier =
      sourceKind === 'HUNTING_LOW'
        ? balance.huntingLow[state.chapter - 1]
        : balance.huntingMid[state.chapter - 1];
    const safety = estimateCombatSafety(player, tier.hp, tier.atk);
    if (safety !== 'DANGER') {
      const dummyEnemy = createEnemyState(
        sourceKind,
        tile.key,
        state.chapter,
        state.activeEraTheme,
        totalOutposts,
        balance,
        1
      ).enemy;
      const canSweep = evaluateSweep(player, dummyEnemy, state.activeEraTheme, balance).canSweep;
      const basePts = sourceKind === 'HUNTING_MID' ? 115 : 85;
      const lvlNeed = player.level < 5 ? 35 : 0;
      const hpPenalty = player.hp < player.maxHp * 0.45 ? -40 : 0;
      out.push({
        score: (basePts + lvlNeed) * (0.7 + weights.CONQUEST * 0.35) + hpPenalty + (canSweep ? 20 : 0),
        toKey: tile.key,
        action: canSweep
          ? { type: 'SWEEP_COMBAT', targetKind: 'TILE' }
          : { type: 'START_COMBAT', targetKind: 'TILE' },
        intent: {
          targetTileKey: tile.key,
          actionLabel: canSweep ? '魔獣掃討' : sourceKind === 'HUNTING_MID' ? '中獣討伐' : '低獣討伐',
          routeFocus: 'CONQUEST',
          isExact: false,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: false,
        },
      });
    }
  }

  // Ruins
  if (tile.kind === 'RUINS') {
    const chKey = String(state.chapter);
    const already = (tile.ruinsClaimedByChapter[chKey] ?? []).includes(player.id);
    out.push({
      score: already ? 48 : 112,
      toKey: tile.key,
      action: { type: 'USE_FACILITY', action: 'RUINS_EXPLORE' },
      intent: {
        targetTileKey: tile.key,
        actionLabel: '遺跡探索',
        routeFocus: 'RESEARCH',
        isExact: false,
        isReach: player.progress.max >= balance.reachThreshold,
        isUltCharge: false,
      },
    });
  }

  // Market (trade or buy equipment)
  if (tile.kind === 'MARKET') {
    const bestWeapon = Object.values(EQUIPMENT_POOL)
      .filter((e) => e.slot === 'WEAPON' && e.id !== player.weaponId)
      .sort((a, b) => b.atkBonus - a.atkBonus)
      .find((e) => {
        const curAtk = player.weaponId ? EQUIPMENT_POOL[player.weaponId]?.atkBonus ?? 0 : 0;
        const c = computeAdjustedCost(e.price, player, state, balance, { isCityOrEcon: true });
        return e.atkBonus > curAtk && player.gold >= c;
      });
    if (bestWeapon && player.gold >= 48) {
      out.push({
        score: 98,
        toKey: tile.key,
        action: { type: 'USE_FACILITY', action: 'MARKET_BUY_EQUIP', equipId: bestWeapon.id },
        intent: {
          targetTileKey: tile.key,
          actionLabel: `装備購入`,
          routeFocus: player.progress.bestRoute,
          isExact: false,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: false,
        },
      });
    }
    out.push({
      score: player.gold < 40 ? 92 : 55,
      toKey: tile.key,
      action: { type: 'USE_FACILITY', action: 'MARKET_TRADE' },
      intent: {
        targetTileKey: tile.key,
        actionLabel: '市場取引',
        routeFocus: 'DIPLOMACY',
        isExact: false,
        isReach: player.progress.max >= balance.reachThreshold,
        isUltCharge: false,
      },
    });
  }

  // Rest fallback
  out.push({
    score: player.hp < player.maxHp * 0.45 ? 118 : 22,
    toKey: tile.key,
    action: { type: 'REST' },
    intent: {
      targetTileKey: tile.key,
      actionLabel: '休息・回復',
      routeFocus: player.progress.bestRoute,
      isExact: false,
      isReach: player.progress.max >= balance.reachThreshold,
      isUltCharge: false,
    },
  });

  // Gold conversion options (available on any reachable tile)
  const bookCost = computeAdjustedCost(balance.buyBookCost, player, state, balance, { isCityOrEcon: true });
  if (player.gold >= bookCost && weights.RESEARCH >= 1.0 && player.researchPoints < balance.researchTargetPoints) {
    out.push({
      score: 68 * weights.RESEARCH + (player.researchPoints >= balance.researchTargetPoints - 2 ? 120 : 0),
      toKey: tile.key,
      action: { type: 'CONVERT_GOLD', option: 'BUY_BOOK' },
      intent: {
        targetTileKey: tile.key,
        actionLabel: '古文書購入',
        routeFocus: 'RESEARCH',
        isExact: false,
        isReach: player.progress.max >= balance.reachThreshold,
        isUltCharge: false,
      },
    });
  }
  const mercCost = computeAdjustedCost(balance.mercenaryCost, player, state, balance, { isCityOrEcon: true });
  if (!player.mercenary && player.gold >= mercCost && state.chapter >= 2 && weights.CONQUEST >= 1.1) {
    out.push({
      score: 52 * weights.CONQUEST + (state.chapter === 3 && player.progress.CONQUEST >= 65 ? 95 : 0),
      toKey: tile.key,
      action: { type: 'CONVERT_GOLD', option: 'MERCENARY' },
      intent: {
        targetTileKey: tile.key,
        actionLabel: '傭兵雇用',
        routeFocus: 'CONQUEST',
        isExact: false,
        isReach: player.progress.max >= balance.reachThreshold,
        isUltCharge: false,
      },
    });
  }

  // Sabotage nearby rival leader (never when self >= 80%)
  if (!selfGoalPriority) {
    const sabCost = player.contracts.includes('C2_SHADOW_LEDGER') ? 0 : computeAdjustedCost(balance.sabotageCost, player, state, balance);
    if (player.gold >= sabCost) {
      for (const other of state.players) {
        if (other.id === player.id || other.sabotageImmune) continue;
        if (hexDistanceKeys(tile.key, other.posKey) <= 1) {
          const isLeader = other.id === maxEnemy?.id;
          const isThreat = other.progress.max >= balance.reachThreshold;
          let s = 25;
          if (isThreat) s += 95;
          if (isLeader) s += 45;
          if (player.aiPersonality === 'HUNTER') s += 55;
          if (s >= 80) {
            out.push({
              score: s,
              toKey: tile.key,
              action: { type: 'SABOTAGE', targetPlayerId: other.id },
              intent: {
                targetTileKey: tile.key,
                actionLabel: `${other.name}へ妨害`,
                routeFocus: other.progress.bestRoute,
                isExact: false,
                isReach: player.progress.max >= balance.reachThreshold,
                isUltCharge: false,
              },
            });
          }
        }
      }
    }
  }

  // Distance bias toward strategic goals so AI doesn't wander idly
  let strategicPull = 0;
  const forestFree = getPlayerForestFree(state, player, balance);
  if (player.researchPoints >= balance.researchTargetPoints) {
    const lib = Object.values(state.tiles)
      .filter((t) => t.kind === 'LIBRARY')
      .map((t) => shortestPathCost(state.tiles, tile.key, t.key, state.chapter, forestFree));
    if (lib.length) strategicPull += (6 - Math.min(...lib)) * 22;
  } else if (player.seals >= balance.ritualSealsRequired && state.chapter >= 3) {
    const cat = Object.values(state.tiles).find((t) => t.kind === 'GRAND_CATHEDRAL');
    if (cat) strategicPull += (6 - shortestPathCost(state.tiles, tile.key, cat.key, state.chapter, forestFree)) * 28;
  } else if (weights.CONQUEST >= 1.5 && state.chapter >= 3 && player.level >= 5) {
    const castle = Object.values(state.tiles).find((t) => t.kind === 'DEMON_CASTLE');
    if (castle) strategicPull += (6 - shortestPathCost(state.tiles, tile.key, castle.key, state.chapter, forestFree)) * 18;
  }

  for (const plan of out) {
    plan.score += strategicPull * 0.5;
  }

  return out;
}

export function chooseAiSkillDraft(player: PlayerState, choices: SkillId[]): SkillId {
  let best = choices[0];
  let bestScore = -999;
  for (const sid of choices) {
    const def = SKILL_POOL[sid];
    let s = 10;
    if (sid === 'SK_SWIFT_STEP') s += 30;
    if (sid === 'SK_BATTLE_MEND' || sid === 'SK_IRON_WALL') s += 20;
    if (player.progress.bestRoute === 'RESEARCH' && def.tag === 'RESEARCH') s += 28;
    if (player.progress.bestRoute === 'CONQUEST' && def.tag === 'COMBAT') s += 28;
    if (player.progress.bestRoute === 'DIPLOMACY' && def.tag === 'ECON') s += 28;
    if (player.progress.bestRoute === 'RITUAL' && (def.tag === 'RITUAL' || def.tag === 'MOVE')) s += 28;
    if (s > bestScore) {
      bestScore = s;
      best = sid;
    }
  }
  return best;
}

export function chooseAiContractDraft(player: PlayerState, choices: ContractId[]): ContractId {
  let best = choices[0];
  let bestScore = -999;
  for (const cid of choices) {
    const def = CONTRACTS[cid];
    let s = 10;
    if (def.routeHint === player.progress.bestRoute) s += 35;
    if (def.routeHint === 'ALL') s += 18;
    if (def.routeHint === CHAR_META[player.charId].recommendedRoute) s += 15;
    if (s > bestScore) {
      bestScore = s;
      best = cid;
    }
  }
  return best;
}

export function planAiTurn(
  state: GameState,
  player: PlayerState,
  balance: BalanceConfig = ACTIVE_BALANCE
): CandidatePlan {
  // Handle Ult trigger first if already charged
  if (player.ultCharged && !player.ultUsed) {
    let targetTileKey: string | undefined;
    if (player.charId === 'LILIA') {
      const lib = Object.values(state.tiles).find((t) => t.kind === 'LIBRARY');
      targetTileKey = lib?.key;
    }
    return {
      score: 9999,
      toKey: player.posKey,
      action: { type: 'TRIGGER_ULT', targetTileKey },
      intent: {
        targetTileKey: targetTileKey ?? player.posKey,
        actionLabel: `奥義「${CHAR_META[player.charId].ultName}」`,
        routeFocus: CHAR_META[player.charId].recommendedRoute,
        isExact: true,
        isReach: true,
        isUltCharge: true,
      },
    };
  }

  // Consider charging Ult in Chapter 3
  if (state.chapter >= 3 && !player.ultUsed && !player.ultCharged && state.round <= state.maxRounds - 1) {
    const shouldCharge =
      player.charId === 'GARDE' ||
      player.charId === 'LILIA' ||
      (player.charId === 'CELESTIA' && player.seals >= 2) ||
      (player.charId === 'VARGAS' && player.level >= 4);
    if (shouldCharge) {
      return {
        score: 2400,
        toKey: player.posKey,
        action: { type: 'CHARGE_ULT' },
        intent: {
          targetTileKey: player.posKey,
          actionLabel: `奥義準備「${CHAR_META[player.charId].ultName}」`,
          routeFocus: CHAR_META[player.charId].recommendedRoute,
          isExact: true,
          isReach: player.progress.max >= balance.reachThreshold,
          isUltCharge: true,
        },
      };
    }
  }

  const weights = pickRouteWeights(player, state);
  const maxMove = getPlayerEffectiveMove(state, player, balance);
  const forestFree = getPlayerForestFree(state, player, balance);
  const reachable = computeReachable(state.tiles, player.posKey, maxMove, state.chapter, forestFree);

  let best: CandidatePlan | null = null;
  for (const key of Object.keys(reachable)) {
    const tile = state.tiles[key];
    if (!tile) continue;
    const plans = scoreTileAndAction(state, player, tile, weights, balance);
    for (const p of plans) {
      // Slight tie-break bonus if path passes through a city for Garde
      if (player.charId === 'GARDE' && reachable[key].passesCity && !player.cityPassGoldEarnedThisTurn) {
        p.score += 18;
      }
      if (!best || p.score > best.score) {
        best = p;
      }
    }
  }

  if (!best) {
    best = {
      score: 0,
      toKey: player.posKey,
      action: { type: 'REST' },
      intent: {
        targetTileKey: player.posKey,
        actionLabel: '休息',
        routeFocus: player.progress.bestRoute,
        isExact: false,
        isReach: false,
        isUltCharge: false,
      },
    };
  }

  return best;
}

/**
 * Generates next-turn intent previews for all AI players (shown on SVG board).
 * Lilia sees exact destinations for all AI; everyone sees 100% locked preview for Reach (>=75%) and Ult charge.
 */
export function computeAllAiPreviews(
  state: GameState,
  humanCharId: CharId | null,
  balance: BalanceConfig = ACTIVE_BALANCE
): Record<number, PlayerIntentPreview> {
  const viewerIsLilia = humanCharId === 'LILIA';
  const result: Record<number, PlayerIntentPreview> = {};

  for (const p of state.players) {
    if (p.isHuman) continue;
    const plan = planAiTurn(state, p, balance);
    const isReach = p.progress.max >= balance.reachThreshold;
    const isUltCharge = p.ultCharged;
    result[p.id] = {
      ...plan.intent,
      isReach,
      isUltCharge,
      isExact: viewerIsLilia || isReach || isUltCharge || plan.intent.isExact,
    };
  }
  return result;
}

/**
 * Returns the next single command for the active AI player (used both by UI animation loop and headless sim).
 */
export function getNextAiCommand(
  state: GameState,
  balance: BalanceConfig = ACTIVE_BALANCE
): GameCommand {
  const player = state.players[state.activePlayerIndex];

  if (state.phase === 'CONTRACT_DRAFT') {
    const cid = chooseAiContractDraft(player, player.contractDraftChoices);
    return { type: 'CHOOSE_CONTRACT_DRAFT', contractId: cid };
  }

  if (state.phase === 'LEVEL_DRAFT') {
    const sid = chooseAiSkillDraft(player, player.levelDraftChoices);
    return { type: 'CHOOSE_LEVEL_DRAFT', skillId: sid };
  }

  if (player.hasActedThisTurn) {
    return { type: 'END_TURN' };
  }

  // Use helpful map consumable before moving if available
  const featherIdx = player.consumables.indexOf('SWIFT_FEATHER');
  if (!player.hasMovedThisTurn && featherIdx !== -1 && state.chapter >= 2) {
    return { type: 'USE_MAP_ITEM', itemIndex: featherIdx };
  }
  const scrollIdx = player.consumables.indexOf('SCROLL_FRAGMENT');
  if (scrollIdx !== -1) {
    return { type: 'USE_MAP_ITEM', itemIndex: scrollIdx };
  }
  const potionIdx = player.consumables.indexOf('POTION');
  if (potionIdx !== -1 && player.hp < player.maxHp * 0.5) {
    return { type: 'USE_MAP_ITEM', itemIndex: potionIdx };
  }

  const plan = planAiTurn(state, player, balance);
  if (!player.hasMovedThisTurn) {
    return { type: 'MOVE', toKey: plan.toKey };
  }

  // Re-evaluate action from current tile if move already happened
  const resPlan = planAiTurn({ ...state, players: state.players.map((p) => (p.id === player.id ? { ...p } : p)) }, player, balance);
  if (resPlan.toKey === player.posKey) {
    return resPlan.action;
  }
  // Otherwise pick best action on current tile only
  const curTile = state.tiles[player.posKey];
  if (curTile) {
    const weights = pickRouteWeights(player, state);
    const localPlans = scoreTileAndAction(state, player, curTile, weights, balance);
    localPlans.sort((a, b) => b.score - a.score);
    if (localPlans[0]) return localPlans[0].action;
  }
  return { type: 'REST' };
}
