import type { CharId } from './types';

export type { CharId };

export interface CharBalance {
  hp: number;
  atk: number;
  gold: number;
  move: number;
  hpGain: number;
  atkGain: number;
  winGoldMult: number;
  discountRate: number;
  cityPassGold: number;
  forestFree: boolean;
  ignoreLoseMovePenalty: boolean;
}

export interface EnemyTier {
  hp: number;
  atk: number;
  gold: number;
}

export interface BalanceConfig {
  label: string;
  saveVersion: number;
  hexRadius: 3 | 4;
  maxLevel: number;
  milestonePerLevel: number;
  reachThreshold: number;
  aiSelfGoalThreshold: number;
  chars: Record<CharId, CharBalance>;
  huntingLow: [EnemyTier, EnemyTier, EnemyTier];
  huntingMid: [EnemyTier, EnemyTier, EnemyTier];
  outpostHp: number;
  outpostAtk: number;
  outpostGold: number;
  outpostDebuffRate: number;
  altarGuardHp: number;
  altarGuardAtk: number;
  altarGuardGold: number;
  altarPayGold: number;
  demonLordHp: number;
  demonLordAtk: number;
  libraryPointsByChapter: [number, number, number];
  libraryRepeatPenalty: number;
  researchTargetPoints: number;
  diplomacyTargetCities: number;
  cityLv1Cost: number;
  cityLv2Cost: number;
  cityBuyoutLv1: number;
  cityBuyoutLv2: number;
  cityLockCost: number;
  ritualSealsRequired: number;
  ritualChantCost: number;
  phantomAltarDiscount: number;
  marketGold: number;
  marketHealRatio: number;
  marketPurchaseBonusGold: number;
  ruinsGold: number;
  ruinsResearchPoints: number;
  restGold: number;
  restHealRatio: number;
  mercenaryCost: number;
  mercenaryAtkBonus: number;
  mercenaryHpBuffer: number;
  buyBookCost: number;
  buyBookPoints: number;
  sabotageCost: number;
  sabotageStealMax: number;
  vargasWorkBoostGoldDiscount: number;
  defendShieldRatio: number;
  defendChargeBonus: number;
  poisonDamageBase: number;
  vulnerableMult: number;
  weakenedMult: number;
  sweepDamageMargin: number;
  sweepMaxHpLossRatio: number;
  loseGoldRatio: number;
  loseHpRatio: number;
  vargasFleeGoldCost: number;
  vargasFleeHitChance: number;
  vargasFleeHitMult: number;
}

export const BALANCE_CONFIG_V13: BalanceConfig = {
  label: 'v1.3-tuned',
  saveVersion: 1,
  hexRadius: 3,
  maxLevel: 9,
  milestonePerLevel: 2,
  reachThreshold: 75,
  aiSelfGoalThreshold: 80,
  chars: {
    VARGAS: {
      hp: 40,
      atk: 9,
      gold: 30,
      move: 2,
      hpGain: 8,
      atkGain: 3,
      winGoldMult: 1.1,
      discountRate: 0.0,
      cityPassGold: 0,
      forestFree: false,
      ignoreLoseMovePenalty: false,
    },
    LILIA: {
      hp: 32,
      atk: 9,
      gold: 55,
      move: 2,
      hpGain: 6,
      atkGain: 3,
      winGoldMult: 1.0,
      discountRate: 0.0,
      cityPassGold: 0,
      forestFree: false,
      ignoreLoseMovePenalty: false,
    },
    GARDE: {
      hp: 36,
      atk: 8,
      gold: 80,
      move: 2,
      hpGain: 7,
      atkGain: 2,
      winGoldMult: 1.0,
      discountRate: 0.2,
      cityPassGold: 14,
      forestFree: false,
      ignoreLoseMovePenalty: false,
    },
    CELESTIA: {
      hp: 38,
      atk: 9,
      gold: 40,
      move: 3,
      hpGain: 8,
      atkGain: 3,
      winGoldMult: 0.95,
      discountRate: 0.0,
      cityPassGold: 0,
      forestFree: true,
      ignoreLoseMovePenalty: true,
    },
  },
  huntingLow: [
    { hp: 18, atk: 5, gold: 22 },
    { hp: 24, atk: 7, gold: 26 },
    { hp: 24, atk: 7, gold: 26 },
  ],
  huntingMid: [
    { hp: 34, atk: 10, gold: 35 },
    { hp: 44, atk: 13, gold: 45 },
    { hp: 44, atk: 13, gold: 45 },
  ],
  outpostHp: 58,
  outpostAtk: 15,
  outpostGold: 52,
  outpostDebuffRate: 0.09,
  altarGuardHp: 44,
  altarGuardAtk: 12,
  altarGuardGold: 20,
  altarPayGold: 62,
  demonLordHp: 238,
  demonLordAtk: 34,
  libraryPointsByChapter: [1, 2, 3],
  libraryRepeatPenalty: 1,
  researchTargetPoints: 18,
  diplomacyTargetCities: 4,
  cityLv1Cost: 16,
  cityLv2Cost: 22,
  cityBuyoutLv1: 34,
  cityBuyoutLv2: 52,
  cityLockCost: 12,
  ritualSealsRequired: 3,
  ritualChantCost: 20,
  phantomAltarDiscount: 15,
  marketGold: 18,
  marketHealRatio: 0.2,
  marketPurchaseBonusGold: 8,
  ruinsGold: 20,
  ruinsResearchPoints: 1,
  restGold: 10,
  restHealRatio: 0.4,
  mercenaryCost: 45,
  mercenaryAtkBonus: 8,
  mercenaryHpBuffer: 20,
  buyBookCost: 70,
  buyBookPoints: 2,
  sabotageCost: 20,
  sabotageStealMax: 15,
  vargasWorkBoostGoldDiscount: 15,
  defendShieldRatio: 0.8,
  defendChargeBonus: 0.2,
  poisonDamageBase: 6,
  vulnerableMult: 1.5,
  weakenedMult: 0.7,
  sweepDamageMargin: 1.15,
  sweepMaxHpLossRatio: 0.3,
  loseGoldRatio: 0.2,
  loseHpRatio: 0.4,
  vargasFleeGoldCost: 10,
  vargasFleeHitChance: 0.35,
  vargasFleeHitMult: 0.6,
};

export const ACTIVE_BALANCE: BalanceConfig = BALANCE_CONFIG_V13;
