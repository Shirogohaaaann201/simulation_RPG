import { ACTIVE_BALANCE } from '../engine/balanceConfig';
import type { AiSpeed, CharId, GameState, VictoryRoute } from '../engine/types';

const CURRENT_RUN_KEY = 'multi_victory_rpg_current_run';
const META_RECORDS_KEY = 'multi_victory_rpg_meta_records';

export type ConfirmMode = 'ALL' | 'IMPORTANT' | 'OFF';
export type LogFilterMode = 'ALL' | 'IMPORTANT';

export interface MetaRecords {
  saveVersion: number;
  muted: boolean;
  aiSpeed: AiSpeed;
  confirmActions: boolean;
  confirmMode: ConfirmMode;
  logFilter: LogFilterMode;
  /** Key format: `${charId}:${route}` -> clear count */
  clears: Record<string, number>;
  bestRounds: Record<string, number>;
  totalGamesPlayed: number;
  totalWins: number;
}

export function createDefaultMetaRecords(): MetaRecords {
  return {
    saveVersion: ACTIVE_BALANCE.saveVersion,
    muted: false,
    aiSpeed: 'NORMAL',
    confirmActions: true,
    confirmMode: 'ALL',
    logFilter: 'ALL',
    clears: {},
    bestRounds: {},
    totalGamesPlayed: 0,
    totalWins: 0,
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probeKey = '__mv_rpg_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveCurrentRun(state: GameState): void {
  try {
    const storage = getSafeStorage();
    if (!storage) return;
    storage.setItem(CURRENT_RUN_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / privacy mode restrictions
  }
}

export function loadCurrentRun(): GameState | null {
  try {
    const storage = getSafeStorage();
    if (!storage) return null;
    const raw = storage.getItem(CURRENT_RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (
      !parsed ||
      parsed.saveVersion !== ACTIVE_BALANCE.saveVersion ||
      !Array.isArray(parsed.players) ||
      !parsed.tiles ||
      parsed.phase === 'GAME_OVER'
    ) {
      storage.removeItem(CURRENT_RUN_KEY);
      return null;
    }
    return parsed as GameState;
  } catch {
    try {
      const storage = getSafeStorage();
      storage?.removeItem(CURRENT_RUN_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearCurrentRun(): void {
  try {
    const storage = getSafeStorage();
    storage?.removeItem(CURRENT_RUN_KEY);
  } catch {
    // ignore
  }
}

export function loadMetaRecords(): MetaRecords {
  try {
    const storage = getSafeStorage();
    if (!storage) return createDefaultMetaRecords();
    const raw = storage.getItem(META_RECORDS_KEY);
    if (!raw) return createDefaultMetaRecords();
    const parsed = JSON.parse(raw) as Partial<MetaRecords>;
    if (!parsed || parsed.saveVersion !== ACTIVE_BALANCE.saveVersion) {
      storage.removeItem(META_RECORDS_KEY);
      return createDefaultMetaRecords();
    }
    const migratedMode: ConfirmMode =
      parsed.confirmMode === 'ALL' || parsed.confirmMode === 'IMPORTANT' || parsed.confirmMode === 'OFF'
        ? parsed.confirmMode
        : parsed.confirmActions === false
          ? 'OFF'
          : 'ALL';
    const logFilter: LogFilterMode =
      parsed.logFilter === 'IMPORTANT' ? 'IMPORTANT' : 'ALL';
    return {
      ...createDefaultMetaRecords(),
      ...parsed,
      confirmMode: migratedMode,
      confirmActions: migratedMode !== 'OFF',
      logFilter,
      clears: parsed.clears && typeof parsed.clears === 'object' ? parsed.clears : {},
      bestRounds: parsed.bestRounds && typeof parsed.bestRounds === 'object' ? parsed.bestRounds : {},
    };
  } catch {
    return createDefaultMetaRecords();
  }
}

export function saveMetaRecords(records: MetaRecords): void {
  try {
    const storage = getSafeStorage();
    if (!storage) return;
    storage.setItem(META_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
}

export function recordGameOutcome(
  records: MetaRecords,
  humanWon: boolean,
  charId: CharId,
  route: VictoryRoute,
  round: number
): MetaRecords {
  const next: MetaRecords = {
    ...records,
    clears: { ...records.clears },
    bestRounds: { ...records.bestRounds },
    totalGamesPlayed: records.totalGamesPlayed + 1,
    totalWins: records.totalWins + (humanWon ? 1 : 0),
  };
  if (humanWon) {
    const k = `${charId}:${route}`;
    next.clears[k] = (next.clears[k] ?? 0) + 1;
    if (!next.bestRounds[k] || round < next.bestRounds[k]) {
      next.bestRounds[k] = round;
    }
  }
  saveMetaRecords(next);
  return next;
}
