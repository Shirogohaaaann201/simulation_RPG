import { getNextAiCommand } from '../engine/ai';
import { BALANCE_CONFIG_V13, type BalanceConfig } from '../engine/balanceConfig';
import { CHAR_ORDER, ROUTE_ORDER } from '../engine/contentPools';
import { applyCommand, createInitialState } from '../engine/engine';
import type { CharId, VictoryRoute } from '../engine/types';

interface Scenario {
  name: string;
  override: Partial<BalanceConfig>;
}

interface Metrics {
  name: string;
  games: number;
  maxRounds: 12 | 18;
  avgFinish: number;
  earliestFinish: number;
  winBeforeR12: number;
  naturalRate: number;
  charWins: Record<CharId, number>;
  routeWins: Record<VictoryRoute, number>;
  r7AvgDip: Record<CharId, number>;
  r7GardeMaxDip: number;
  r7GardeGe70: number;
  r7GardeGe59: number;
  r7AnyGe70: number;
  r7SampleCount: number;
  avgFinalDip: number;
  avgSabotages: number;
}

function evalScenario(s: Scenario, games: number, maxRounds: 12 | 18): Metrics {
  const balance: BalanceConfig = {
    ...BALANCE_CONFIG_V13,
    ...s.override,
    chars: {
      ...BALANCE_CONFIG_V13.chars,
      ...(s.override.chars ?? {}),
    },
  };

  let finishSum = 0;
  let earliest = 999;
  let winBeforeR12 = 0;
  let natural = 0;
  let totalSab = 0;
  let finalDipSum = 0;

  const charWins: Record<CharId, number> = { VARGAS: 0, LILIA: 0, GARDE: 0, CELESTIA: 0 };
  const routeWins: Record<VictoryRoute, number> = { CONQUEST: 0, RESEARCH: 0, DIPLOMACY: 0, RITUAL: 0 };
  const r7DipSums: Record<CharId, number> = { VARGAS: 0, LILIA: 0, GARDE: 0, CELESTIA: 0 };
  let r7GardeMaxDip = 0;
  let r7GardeGe70 = 0;
  let r7GardeGe59 = 0;
  let r7AnyGe70 = 0;
  let r7Samples = 0;

  for (let i = 1; i <= games; i++) {
    let state = createInitialState({
      seed: i * 101 + maxRounds,
      maxRounds,
      humanCharId: null,
      shuffleSeats: true,
      customBalance: balance,
    });
    let capturedR7 = false;
    let steps = 0;
    while (state.phase !== 'GAME_OVER' && steps < 2200) {
      steps++;
      if (!capturedR7 && state.round >= 7) {
        capturedR7 = true;
        r7Samples++;
        let any70 = false;
        for (const p of state.players) {
          r7DipSums[p.charId] += p.progress.DIPLOMACY;
          if (p.progress.DIPLOMACY >= 70) any70 = true;
          if (p.charId === 'GARDE') {
            if (p.progress.DIPLOMACY > r7GardeMaxDip) r7GardeMaxDip = p.progress.DIPLOMACY;
            if (p.progress.DIPLOMACY >= 70) r7GardeGe70++;
            if (p.progress.DIPLOMACY >= 59) r7GardeGe59++;
          }
        }
        if (any70) r7AnyGe70++;
      }
      const cmd = getNextAiCommand(state, balance);
      const res = applyCommand(state, cmd, balance);
      state = res.ok ? res.nextState : applyCommand(state, { type: 'END_TURN' }, balance).nextState;
    }

    if (state.winner) {
      finishSum += state.winner.round;
      if (state.winner.round < earliest) earliest = state.winner.round;
      if (state.winner.round <= 11) winBeforeR12++;
      if (state.winner.isNaturalVictory) natural++;
      charWins[state.winner.charId]++;
      routeWins[state.winner.route]++;
    }
    for (const p of state.players) {
      totalSab += p.sabotagesPerformed;
      finalDipSum += p.progress.DIPLOMACY;
    }
  }

  const r7AvgDip: Record<CharId, number> = {
    VARGAS: Number((r7DipSums.VARGAS / Math.max(1, r7Samples)).toFixed(1)),
    LILIA: Number((r7DipSums.LILIA / Math.max(1, r7Samples)).toFixed(1)),
    GARDE: Number((r7DipSums.GARDE / Math.max(1, r7Samples)).toFixed(1)),
    CELESTIA: Number((r7DipSums.CELESTIA / Math.max(1, r7Samples)).toFixed(1)),
  };

  return {
    name: s.name,
    games,
    maxRounds,
    avgFinish: Number((finishSum / games).toFixed(2)),
    earliestFinish: earliest,
    winBeforeR12,
    naturalRate: Number(((natural / games) * 100).toFixed(1)),
    charWins,
    routeWins,
    r7AvgDip,
    r7GardeMaxDip,
    r7GardeGe70,
    r7GardeGe59,
    r7AnyGe70,
    r7SampleCount: r7Samples,
    avgFinalDip: Number((finalDipSum / (games * 4)).toFixed(1)),
    avgSabotages: Number((totalSab / games).toFixed(2)),
  };
}

const scenarios: Scenario[] = [
  {
    name: 'A_current (v1.3-tuned: pass=14, disc=0.20, G=80, c=16/22)',
    override: {},
  },
  {
    name: 'F_smooth_garde (pass=10, disc=0.18, G=64, buyoutLv2=62, lock=10)',
    override: {
      chars: {
        ...BALANCE_CONFIG_V13.chars,
        GARDE: { ...BALANCE_CONFIG_V13.chars.GARDE, gold: 64, discountRate: 0.18, cityPassGold: 10 },
      },
      cityBuyoutLv2: 62,
      cityLockCost: 10,
    },
  },
  {
    name: 'G_smooth_ch1_strong_lock (pass=10, disc=0.20, G=60, buyoutLv2=66, lock=10)',
    override: {
      chars: {
        ...BALANCE_CONFIG_V13.chars,
        GARDE: { ...BALANCE_CONFIG_V13.chars.GARDE, gold: 60, discountRate: 0.2, cityPassGold: 10 },
      },
      cityBuyoutLv2: 66,
      cityLockCost: 10,
    },
  },
  {
    name: 'H_smooth_all_routes (pass=11, disc=0.18, G=62, buyoutLv1=38, buyoutLv2=64, lock=10)',
    override: {
      chars: {
        ...BALANCE_CONFIG_V13.chars,
        GARDE: { ...BALANCE_CONFIG_V13.chars.GARDE, gold: 62, discountRate: 0.18, cityPassGold: 11 },
      },
      cityBuyoutLv1: 38,
      cityBuyoutLv2: 64,
      cityLockCost: 10,
    },
  },
];

for (const sc of scenarios) {
  const m18 = evalScenario(sc, 200, 18);
  const m12 = evalScenario(sc, 40, 12);
  console.log(`\n=== ${sc.name} ===`);
  console.log(
    `[18R×200] AvgR=${m18.avgFinish} MinR=${m18.earliestFinish} <=R11:${m18.winBeforeR12} Nat=${m18.naturalRate}% Sab=${m18.avgSabotages}`
  );
  console.log(
    `  Chars: ` + CHAR_ORDER.map((c) => `${c}=${((m18.charWins[c] / 200) * 100).toFixed(1)}%`).join(' ')
  );
  console.log(
    `  Routes: ` + ROUTE_ORDER.map((r) => `${r}=${((m18.routeWins[r] / 200) * 100).toFixed(1)}%`).join(' ')
  );
  console.log(
    `  R7 Dip avg: ` +
      CHAR_ORDER.map((c) => `${c}=${m18.r7AvgDip[c]}%`).join(' ') +
      ` | Garde>=59%:${((m18.r7GardeGe59 / Math.max(1, m18.r7SampleCount)) * 100).toFixed(1)}% Garde>=70%:${((m18.r7GardeGe70 / Math.max(1, m18.r7SampleCount)) * 100).toFixed(1)}% Max=${m18.r7GardeMaxDip}% Any>=70%:${((m18.r7AnyGe70 / Math.max(1, m18.r7SampleCount)) * 100).toFixed(1)}%`
  );
  console.log(
    `[12R×40] AvgR=${m12.avgFinish} MinR=${m12.earliestFinish} Nat=${m12.naturalRate}% | ` +
      CHAR_ORDER.map((c) => `${c}=${((m12.charWins[c] / 40) * 100).toFixed(0)}%`).join(' ') +
      ` | ` +
      ROUTE_ORDER.map((r) => `${r}=${((m12.routeWins[r] / 40) * 100).toFixed(0)}%`).join(' ')
  );
}
