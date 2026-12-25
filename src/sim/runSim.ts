import { getNextAiCommand } from '../engine/ai';
import { ACTIVE_BALANCE, type BalanceConfig } from '../engine/balanceConfig';
import { CHAR_ORDER, ROUTE_ORDER } from '../engine/contentPools';
import { applyCommand, createInitialState } from '../engine/engine';
import type { CharId, VictoryRoute } from '../engine/types';

export interface SimSummary {
  maxRounds: 12 | 18;
  games: number;
  errors: number;
  infiniteLoops: number;
  nanCount: number;
  avgFinishRound: number;
  naturalVictoryRate: number;
  charWins: Record<CharId, number>;
  routeWins: Record<VictoryRoute, number>;
  avgProgressAtEnd: Record<VictoryRoute, number>;
  avgSweepsPerGame: number;
  avgSabotagesPerGame: number;
}

function hasAnyNaN(obj: unknown): boolean {
  if (typeof obj === 'number') return Number.isNaN(obj) || !Number.isFinite(obj);
  if (!obj || typeof obj !== 'object') return false;
  for (const val of Object.values(obj as Record<string, unknown>)) {
    if (hasAnyNaN(val)) return true;
  }
  return false;
}

export function runBatchSimulation(
  games: number,
  maxRounds: 12 | 18,
  customBalance?: Partial<BalanceConfig>
): SimSummary {
  const balance = customBalance ? { ...ACTIVE_BALANCE, ...customBalance } : ACTIVE_BALANCE;
  let errors = 0;
  let infiniteLoops = 0;
  let nanCount = 0;
  let totalFinishRounds = 0;
  let naturalWins = 0;
  let totalSweeps = 0;
  let totalSabotages = 0;

  const charWins: Record<CharId, number> = {
    VARGAS: 0,
    LILIA: 0,
    GARDE: 0,
    CELESTIA: 0,
  };
  const routeWins: Record<VictoryRoute, number> = {
    CONQUEST: 0,
    RESEARCH: 0,
    DIPLOMACY: 0,
    RITUAL: 0,
  };
  const progSums: Record<VictoryRoute, number> = {
    CONQUEST: 0,
    RESEARCH: 0,
    DIPLOMACY: 0,
    RITUAL: 0,
  };

  for (let i = 1; i <= games; i++) {
    let state = createInitialState({
      seed: i * 101 + maxRounds,
      maxRounds,
      humanCharId: null,
      shuffleSeats: true,
      customBalance: balance,
    });

    // Verify full JSON round-trip on first few seeds
    if (i <= 3) {
      state = JSON.parse(JSON.stringify(state));
    }

    let steps = 0;
    const maxSteps = 2000;
    while (state.phase !== 'GAME_OVER' && steps < maxSteps) {
      steps++;
      const cmd = getNextAiCommand(state, balance);
      const res = applyCommand(state, cmd, balance);
      if (!res.ok) {
        errors++;
        if (errors <= 5) {
          console.error(`[Seed ${i}] Command failed:`, cmd, res.error);
        }
        // Fallback END_TURN to prevent stalling report
        const fb = applyCommand(state, { type: 'END_TURN' }, balance);
        state = fb.nextState;
      } else {
        state = res.nextState;
      }
    }

    if (steps >= maxSteps) {
      infiniteLoops++;
      continue;
    }
    if (hasAnyNaN(state)) {
      nanCount++;
    }

    if (state.winner) {
      totalFinishRounds += state.winner.round;
      if (state.winner.isNaturalVictory) naturalWins++;
      charWins[state.winner.charId]++;
      routeWins[state.winner.route]++;
    }

    for (const p of state.players) {
      totalSweeps += p.winsBySweep;
      totalSabotages += p.sabotagesPerformed;
      for (const r of ROUTE_ORDER) {
        progSums[r] += p.progress[r];
      }
    }
  }

  const completed = Math.max(1, games - infiniteLoops);
  return {
    maxRounds,
    games,
    errors,
    infiniteLoops,
    nanCount,
    avgFinishRound: Number((totalFinishRounds / completed).toFixed(2)),
    naturalVictoryRate: Number(((naturalWins / completed) * 100).toFixed(1)),
    charWins,
    routeWins,
    avgProgressAtEnd: {
      CONQUEST: Number((progSums.CONQUEST / (completed * 4)).toFixed(1)),
      RESEARCH: Number((progSums.RESEARCH / (completed * 4)).toFixed(1)),
      DIPLOMACY: Number((progSums.DIPLOMACY / (completed * 4)).toFixed(1)),
      RITUAL: Number((progSums.RITUAL / (completed * 4)).toFixed(1)),
    },
    avgSweepsPerGame: Number((totalSweeps / completed).toFixed(2)),
    avgSabotagesPerGame: Number((totalSabotages / completed).toFixed(2)),
  };
}

function printSummary(s: SimSummary, label: string): void {
  console.log(`\n=== [${label}] ${s.maxRounds}R x ${s.games} games ===`);
  console.log(
    `Errors: ${s.errors} | InfiniteLoops: ${s.infiniteLoops} | NaN: ${s.nanCount}`
  );
  console.log(
    `Avg Finish Round: ${s.avgFinishRound}R | Natural Victory Rate: ${s.naturalVictoryRate}%`
  );
  console.log(
    `Char Wins: ` +
      CHAR_ORDER.map((c) => `${c}=${s.charWins[c]}(${((s.charWins[c] / s.games) * 100).toFixed(1)}%)`).join(' ')
  );
  console.log(
    `Route Wins: ` +
      ROUTE_ORDER.map((r) => `${r}=${s.routeWins[r]}(${((s.routeWins[r] / s.games) * 100).toFixed(1)}%)`).join(' ')
  );
  console.log(
    `Avg Final Progress (4 players): ` +
      ROUTE_ORDER.map((r) => `${r}=${s.avgProgressAtEnd[r]}%`).join(' ')
  );
  console.log(
    `Avg Sweeps/Game: ${s.avgSweepsPerGame} | Avg Sabotages/Game: ${s.avgSabotagesPerGame}`
  );
}

const s18 = runBatchSimulation(100, 18);
const s12 = runBatchSimulation(10, 12);
printSummary(s18, `${ACTIVE_BALANCE.label} Main`);
printSummary(s12, `${ACTIVE_BALANCE.label} Short`);

if (s18.errors > 0 || s18.infiniteLoops > 0 || s18.nanCount > 0) {
  throw new Error(`Simulation failed health checks: errors=${s18.errors}, infiniteLoops=${s18.infiniteLoops}, nan=${s18.nanCount}`);
}
