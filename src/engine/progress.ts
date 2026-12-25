import type { BalanceConfig } from './balanceConfig';
import { ROUTE_ORDER } from './contentPools';
import type { GameState, PlayerProgress, PlayerState, VictoryRoute } from './types';

export function countPlayerCities(
  state: Pick<GameState, 'tiles'>,
  playerId: number
): { lv1: number; lv2: number; locked: number } {
  let lv1 = 0;
  let lv2 = 0;
  let locked = 0;
  for (const tile of Object.values(state.tiles)) {
    if (tile.kind === 'CITY' && tile.cityOwnerId === playerId) {
      if (tile.cityLevel === 1) lv1++;
      else if (tile.cityLevel === 2) {
        lv2++;
        if (tile.cityLocked) locked++;
      }
    }
  }
  return { lv1, lv2, locked };
}

export function countTotalOutpostsDefeated(state: Pick<GameState, 'tiles'>): number {
  let count = 0;
  for (const tile of Object.values(state.tiles)) {
    if (tile.kind === 'OUTPOST' && tile.outpostConqueredBy !== null) {
      count++;
    }
  }
  return count;
}

export function computePlayerProgress(
  state: Pick<GameState, 'tiles'>,
  player: PlayerState,
  balance: BalanceConfig
): PlayerProgress {
  const { lv1, lv2 } = countPlayerCities(state, player.id);
  const atCathedral = state.tiles[player.posKey]?.kind === 'GRAND_CATHEDRAL';

  const CONQUEST = player.demonLordDefeated
    ? 100
    : Math.min(
        95,
        Math.floor((player.level / balance.maxLevel) * 55 + player.outpostsDefeated * 15)
      );

  const RESEARCH = player.researchDeclared
    ? 100
    : Math.min(95, Math.floor((player.researchPoints / balance.researchTargetPoints) * 95));

  let DIPLOMACY: number;
  if (player.diplomacyWon) {
    DIPLOMACY = 100;
  } else {
    const raw =
      lv2 * 2 + Math.min(lv1, Math.max(0, balance.diplomacyTargetCities - lv2));
    DIPLOMACY = Math.min(95, Math.floor((raw / (balance.diplomacyTargetCities * 2)) * 95));
  }

  const RITUAL = player.ritualCompleted
    ? 100
    : Math.min(
        95,
        Math.floor((player.seals / balance.ritualSealsRequired) * 75) +
          (player.seals >= balance.ritualSealsRequired && atCathedral ? 20 : 0)
      );

  const map: Record<VictoryRoute, number> = { CONQUEST, RESEARCH, DIPLOMACY, RITUAL };
  let bestRoute: VictoryRoute = 'CONQUEST';
  let max = -1;
  let total = 0;
  for (const route of ROUTE_ORDER) {
    const v = map[route];
    total += v;
    if (v > max) {
      max = v;
      bestRoute = route;
    }
  }

  return {
    CONQUEST,
    RESEARCH,
    DIPLOMACY,
    RITUAL,
    max,
    total,
    bestRoute,
  };
}

export function refreshAllProgress(state: GameState, balance: BalanceConfig): void {
  for (const p of state.players) {
    p.progress = computePlayerProgress(state, p, balance);
  }
}

export interface TiebreakWinner {
  playerId: number;
  route: VictoryRoute;
  reason: string;
}

/**
 * Tiebreak priority per game_spec.md section 6:
 * 1. max progress -> 2. sum of 4 routes -> 3. level -> 4. gold -> 5. seeded tiebreak roll
 */
export function decideJudgeWinner(
  players: readonly PlayerState[],
  tiebreakRoll: (count: number) => number
): TiebreakWinner {
  let pool = [...players];
  const byMax = Math.max(...pool.map((p) => p.progress.max));
  pool = pool.filter((p) => p.progress.max === byMax);
  if (pool.length === 1) {
    return { playerId: pool[0].id, route: pool[0].progress.bestRoute, reason: `最大進捗(${byMax}%)` };
  }

  const byTotal = Math.max(...pool.map((p) => p.progress.total));
  pool = pool.filter((p) => p.progress.total === byTotal);
  if (pool.length === 1) {
    return { playerId: pool[0].id, route: pool[0].progress.bestRoute, reason: `進捗合計(${byTotal})` };
  }

  const byLevel = Math.max(...pool.map((p) => p.level));
  pool = pool.filter((p) => p.level === byLevel);
  if (pool.length === 1) {
    return { playerId: pool[0].id, route: pool[0].progress.bestRoute, reason: `レベル(Lv.${byLevel})` };
  }

  const byGold = Math.max(...pool.map((p) => p.gold));
  pool = pool.filter((p) => p.gold === byGold);
  if (pool.length === 1) {
    return { playerId: pool[0].id, route: pool[0].progress.bestRoute, reason: `所持金(${byGold}G)` };
  }

  const idx = tiebreakRoll(pool.length);
  const chosen = pool[idx];
  return { playerId: chosen.id, route: chosen.progress.bestRoute, reason: '判定抽選(同点)' };
}
