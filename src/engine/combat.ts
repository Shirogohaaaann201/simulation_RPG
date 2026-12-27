import type { BalanceConfig } from './balanceConfig';
import { CONSUMABLE_POOL, EQUIPMENT_POOL, SKILL_POOL } from './contentPools';
import { nextFloat, pickOne } from './prng';
import type {
  CombatCommandAction,
  CombatEnemyState,
  CombatSkillRuntime,
  CombatState,
  EnemyArchetype,
  EnemyIntent,
  EnemySourceKind,
  EraThemeId,
  PlayerState,
  SkillId,
} from './types';

function emptyStatuses() {
  return { poison: 0, vulnerable: 0, weakened: 0 };
}

function buildEnemyIntents(archetype: EnemyArchetype, baseAtk: number): EnemyIntent[] {
  const strike = (mult: number, label: string): EnemyIntent => ({
    kind: 'STRIKE',
    label,
    baseDamage: Math.max(1, Math.round(baseAtk * mult)),
    shieldGain: 0,
  });

  switch (archetype) {
    case 'BRUTE':
      return [
        { kind: 'BUFF_SELF', label: '雄叫び(強化+打撃)', baseDamage: Math.round(baseAtk * 0.65), shieldGain: 0, atkBuff: 0.25 },
        { kind: 'HEAVY_STRIKE', label: '渾身の強撃', baseDamage: Math.round(baseAtk * 1.3), shieldGain: 0 },
        { kind: 'GUARD', label: '剛殻防御', baseDamage: Math.round(baseAtk * 0.55), shieldGain: Math.round(baseAtk * 0.9) },
      ];
    case 'VENOM':
      return [
        { kind: 'POISON_STRIKE', label: '毒牙強襲', baseDamage: Math.round(baseAtk * 0.75), shieldGain: 0, applyStatus: 'poison', statusValue: 5 },
        { kind: 'GUARD', label: '霧隠れ防御', baseDamage: Math.round(baseAtk * 0.6), shieldGain: Math.round(baseAtk * 0.8) },
        { kind: 'POISON_STRIKE', label: '猛毒連撃', baseDamage: Math.round(baseAtk * 1.1), shieldGain: 0, applyStatus: 'poison', statusValue: 4 },
      ];
    case 'BREAKER':
      return [
        { kind: 'SHIELD_BREAK', label: '破盾撃(SHD破壊+脆弱)', baseDamage: Math.round(baseAtk * 0.85), shieldGain: 0, breaksShield: true, applyStatus: 'vulnerable', statusValue: 1 },
        { kind: 'HEAVY_STRIKE', label: '粉砕の一撃', baseDamage: Math.round(baseAtk * 1.25), shieldGain: 0 },
        { kind: 'GUARD', label: '鉄壁迎撃', baseDamage: Math.round(baseAtk * 0.7), shieldGain: Math.round(baseAtk * 0.85) },
      ];
    case 'SPIRIT':
      return [
        { kind: 'WEAKEN_CURSE', label: '脱力の呪言', baseDamage: Math.round(baseAtk * 0.65), shieldGain: Math.round(baseAtk * 0.5), applyStatus: 'weakened', statusValue: 1 },
        { kind: 'BUFF_SELF', label: '星力増幅', baseDamage: Math.round(baseAtk * 0.8), shieldGain: Math.round(baseAtk * 0.4), atkBuff: 0.25 },
        strike(1.25, '星光断罪'),
      ];
    case 'OVERLORD':
      return [
        { kind: 'SHIELD_BREAK', label: '災厄の波動(破盾+毒)', baseDamage: Math.round(baseAtk * 0.9), shieldGain: Math.round(baseAtk * 0.4), breaksShield: true, applyStatus: 'poison', statusValue: 6 },
        { kind: 'WEAKEN_CURSE', label: '王の威圧(脱力+強防)', baseDamage: Math.round(baseAtk * 0.75), shieldGain: Math.round(baseAtk * 0.85), applyStatus: 'weakened', statusValue: 1 },
        { kind: 'HEAVY_STRIKE', label: '終末の魔閃', baseDamage: Math.round(baseAtk * 1.4), shieldGain: 0 },
      ];
  }
}

export function createEnemyState(
  sourceKind: EnemySourceKind,
  tileKey: string,
  chapter: 1 | 2 | 3,
  activeEraTheme: EraThemeId | null,
  totalOutpostsDefeated: number,
  balance: BalanceConfig,
  rngState: number
): { enemy: CombatEnemyState; nextRngState: number } {
  let rng = rngState;
  const chIdx = chapter - 1;
  let hp = 18;
  let atk = 5;
  let goldReward = 25;
  let name = '魔獣';
  let archetype: EnemyArchetype = 'BRUTE';
  let outpostDebuffCount = 0;

  if (sourceKind === 'HUNTING_LOW') {
    const tier = balance.huntingLow[chIdx];
    hp = tier.hp;
    atk = tier.atk;
    goldReward = tier.gold;
    const pick = pickOne<EnemyArchetype>(rng, ['BRUTE', 'VENOM', 'BREAKER']);
    rng = pick.nextState;
    archetype = pick.value;
    name =
      archetype === 'BRUTE' ? '暴れ狼' : archetype === 'VENOM' ? '毒トカゲ' : '牙猪の斥候';
  } else if (sourceKind === 'HUNTING_MID') {
    const tier = balance.huntingMid[chIdx];
    hp = tier.hp;
    atk = tier.atk;
    goldReward = tier.gold;
    const pick = pickOne<EnemyArchetype>(rng, ['BREAKER', 'VENOM', 'BRUTE', 'SPIRIT']);
    rng = pick.nextState;
    archetype = pick.value;
    name =
      archetype === 'BREAKER'
        ? '鉄甲オーク'
        : archetype === 'VENOM'
          ? '瘴気ワイバーン'
          : archetype === 'SPIRIT'
            ? '古の亡霊'
            : '狂戦のオーガ';
  } else if (sourceKind === 'OUTPOST') {
    hp = balance.outpostHp;
    atk = balance.outpostAtk;
    goldReward = balance.outpostGold;
    const pick = pickOne<EnemyArchetype>(rng, ['BREAKER', 'BRUTE', 'VENOM']);
    rng = pick.nextState;
    archetype = pick.value;
    name = '前哨の魔将';
  } else if (sourceKind === 'ALTAR_GUARD') {
    hp = balance.altarGuardHp;
    atk = balance.altarGuardAtk;
    goldReward = balance.altarGuardGold;
    archetype = 'SPIRIT';
    name = '守護精霊';
  } else {
    // DEMON_LORD
    outpostDebuffCount = Math.min(3, totalOutpostsDefeated);
    const mult = Math.max(0.4, 1 - outpostDebuffCount * balance.outpostDebuffRate);
    hp = Math.round(balance.demonLordHp * mult);
    atk = Math.round(balance.demonLordAtk * mult);
    goldReward = 100;
    archetype = 'OVERLORD';
    name = '魔王ゼノヴァ';
  }

  // Era theme adjustments (never purely nerfs a single route)
  if (activeEraTheme === 'CH2_DEMON_TIDE') {
    hp = Math.round(hp * 1.1);
    atk = Math.round(atk * 1.1);
    goldReward = Math.round(goldReward * 1.35);
  } else if (activeEraTheme === 'CH3_BLOOD_MOON' && (sourceKind === 'OUTPOST' || sourceKind === 'DEMON_LORD')) {
    goldReward += 50;
  }

  return {
    enemy: {
      name,
      sourceKind,
      archetype,
      tileKey,
      hp,
      maxHp: hp,
      atk,
      shield: 0,
      goldReward,
      statuses: emptyStatuses(),
      chargeBonus: 0,
      intents: buildEnemyIntents(archetype, atk),
      outpostDebuffCount,
    },
    nextRngState: rng,
  };
}

export function getEffectivePlayerAtk(player: PlayerState): number {
  let atk = player.atk;
  if (player.weaponId && EQUIPMENT_POOL[player.weaponId]) {
    atk += EQUIPMENT_POOL[player.weaponId].atkBonus;
  }
  if (player.mercenary) {
    atk += player.mercenary.atkBonus;
  }
  if (player.contracts.includes('C2_BLOOD_OATH')) atk += 4;
  if (player.contracts.includes('C3_SLAYER_DECREE')) atk += 6;
  if (player.contracts.includes('C3_ARCHIVIST_ASCENT')) atk -= 2;
  if (player.ultAssaultActive) atk += 12;
  return Math.max(1, atk);
}

export function getPlayerStartShield(player: PlayerState): number {
  let shd = 0;
  if (player.armorId && EQUIPMENT_POOL[player.armorId]) {
    shd += EQUIPMENT_POOL[player.armorId].startShield;
  }
  if (player.skills.includes('SK_IRON_WALL')) shd += 8;
  if (player.contracts.includes('C3_SLAYER_DECREE')) shd += 10;
  if (player.ultAssaultActive) shd += 15;
  return shd;
}

export function createCombatState(
  player: PlayerState,
  enemy: CombatEnemyState,
  activeEraTheme: EraThemeId | null
): CombatState {
  const skills: CombatSkillRuntime[] = [];
  for (const sid of player.skills) {
    const def = SKILL_POOL[sid];
    if (def && def.kind === 'ACTIVE') {
      skills.push({
        id: def.id,
        name: def.name,
        description: def.description,
        cooldown: 0,
        maxCooldown: def.maxCooldown,
        oncePerCombat: def.oncePerCombat,
        used: false,
        source: def.id.startsWith('CHAR_') ? 'CHAR' : 'DRAFT',
      });
    }
  }

  let atk = getEffectivePlayerAtk(player);
  if (activeEraTheme === 'CH3_BLOOD_MOON') {
    atk = Math.round(atk * 1.15);
  }
  if (player.efficiencyDebuff) {
    atk = Math.max(1, Math.round(atk * 0.9));
  }

  const startShield = getPlayerStartShield(player);
  return {
    playerId: player.id,
    enemy,
    turn: 1,
    maxTurns: 3,
    playerHp: player.hp,
    playerMaxHp: player.maxHp,
    playerAtk: atk,
    playerShield: startShield,
    playerMercBuffer: player.mercenary ? player.mercenary.hpBuffer : 0,
    playerChargeBonus: 0,
    playerStatuses: emptyStatuses(),
    playerSkills: skills,
    freeItemsUsed: false,
    outcome: 'ONGOING',
    log: [
      {
        turn: 1,
        text: `${enemy.name}（HP ${enemy.hp} / ATK ${enemy.atk}）が現れた！${startShield > 0 ? ` 開始SHD+${startShield}` : ''}`,
        tone: 'system',
      },
    ],
    isUltAssault: player.ultAssaultActive,
  };
}

function calcDamage(
  rawBase: number,
  attackerWeakened: boolean,
  defenderVulnerable: boolean,
  defenderShield: number,
  ignoreShield: boolean,
  balance: BalanceConfig
): number {
  let mult = 1.0;
  if (attackerWeakened) mult *= balance.weakenedMult;
  if (defenderVulnerable) mult *= balance.vulnerableMult;
  const scaled = Math.floor(rawBase * mult);
  const effectiveShd = ignoreShield ? 0 : defenderShield;
  return Math.max(0, scaled - effectiveShd);
}

export interface CombatStepResult {
  combat: CombatState;
  nextRngState: number;
  consumedItemIndex: number | null;
  fleeGoldPaid: number;
  bonusGoldEarned: number;
}

export function stepCombat(
  combatInput: CombatState,
  action: CombatCommandAction,
  player: PlayerState,
  balance: BalanceConfig,
  rngState: number
): CombatStepResult {
  const combat: CombatState = JSON.parse(JSON.stringify(combatInput));
  let rng = rngState;
  let consumedItemIndex: number | null = null;
  let fleeGoldPaid = 0;
  let bonusGoldEarned = 0;

  if (combat.outcome !== 'ONGOING') {
    return { combat, nextRngState: rng, consumedItemIndex, fleeGoldPaid, bonusGoldEarned };
  }

  const intent = combat.enemy.intents[Math.min(combat.turn - 1, combat.enemy.intents.length - 1)];
  const hasPoisonEdge =
    player.weaponId !== null && EQUIPMENT_POOL[player.weaponId]?.passiveTag === 'POISON_EDGE';
  const hasThorns =
    player.armorId !== null && EQUIPMENT_POOL[player.armorId]?.passiveTag === 'THORNS';
  const isVargas = player.charId === 'VARGAS';

  // Flee handling
  if (action.kind === 'FLEE') {
    if (isVargas) {
      fleeGoldPaid = Math.min(player.gold, balance.vargasFleeGoldCost);
      const roll = nextFloat(rng);
      rng = roll.nextState;
      if (roll.value < balance.vargasFleeHitChance) {
        const hitDmg = Math.max(1, Math.round(combat.enemy.atk * balance.vargasFleeHitMult));
        let rem = hitDmg;
        if (combat.playerMercBuffer > 0) {
          const absorbed = Math.min(combat.playerMercBuffer, rem);
          combat.playerMercBuffer -= absorbed;
          rem -= absorbed;
        }
        combat.playerHp = Math.max(1, combat.playerHp - rem);
        combat.log.push({
          turn: combat.turn,
          text: `不退転の撤退！${fleeGoldPaid}G消費＋追撃${hitDmg}ダメージを受けた。`,
          tone: 'enemy',
        });
      } else {
        combat.log.push({
          turn: combat.turn,
          text: `撤退した（不退転コスト ${fleeGoldPaid}G）。`,
          tone: 'system',
        });
      }
    } else {
      combat.log.push({
        turn: combat.turn,
        text: '戦闘から離脱した。',
        tone: 'system',
      });
    }
    combat.outcome = 'FLED';
    return { combat, nextRngState: rng, consumedItemIndex, fleeGoldPaid, bonusGoldEarned };
  }

  // Item handling (SMOKE_BOMB flees immediately; POTION/POISON_FLASK act as the turn action)
  let playerActsWithAttack = false;
  let playerBaseDmg = 0;
  let ignoreEnemyShield = false;
  let turnLogExtra = '';

  if (action.kind === 'ITEM') {
    const cid = player.consumables[action.itemIndex];
    if (!cid || !CONSUMABLE_POOL[cid]?.usableInCombat) {
      // Fallback to attack if invalid index
      playerActsWithAttack = true;
      playerBaseDmg = combat.playerAtk * (1 + combat.playerChargeBonus);
      combat.playerChargeBonus = 0;
    } else {
      consumedItemIndex = action.itemIndex;
      if (cid === 'SMOKE_BOMB') {
        combat.log.push({ turn: combat.turn, text: '煙玉を使用！無傷で戦闘から離脱した。', tone: 'player' });
        combat.outcome = 'FLED';
        return { combat, nextRngState: rng, consumedItemIndex, fleeGoldPaid, bonusGoldEarned };
      } else if (cid === 'POTION') {
        const heal = Math.round(combat.playerMaxHp * 0.4);
        combat.playerHp = Math.min(combat.playerMaxHp, combat.playerHp + heal);
        combat.log.push({ turn: combat.turn, text: `回復薬を使用！HPが${heal}回復した。`, tone: 'player' });
      } else if (cid === 'POISON_FLASK') {
        combat.enemy.statuses.poison += 8;
        combat.log.push({ turn: combat.turn, text: `毒瓶を投げた！敵に毒(8)を付与。`, tone: 'player' });
      }
    }
  } else if (action.kind === 'DEFEND') {
    const gain = Math.floor(combat.playerAtk * balance.defendShieldRatio);
    combat.playerShield += gain;
    combat.playerChargeBonus = balance.defendChargeBonus;
    combat.log.push({
      turn: combat.turn,
      text: `防御！SHD+${gain}、次手の攻撃+20%。`,
      tone: 'player',
    });
  } else if (action.kind === 'SKILL') {
    const sk = combat.playerSkills.find((s) => s.id === action.skillId);
    if (!sk || sk.cooldown > 0 || (sk.oncePerCombat && sk.used)) {
      playerActsWithAttack = true;
      playerBaseDmg = combat.playerAtk * (1 + combat.playerChargeBonus);
      combat.playerChargeBonus = 0;
    } else {
      sk.used = true;
      sk.cooldown = sk.oncePerCombat ? 99 : sk.maxCooldown;
      const charge = 1 + combat.playerChargeBonus;
      combat.playerChargeBonus = 0;
      playerActsWithAttack = true;
      const sid = sk.id as SkillId;

      if (sid === 'CHAR_VARGAS_CLEAVE') {
        playerBaseDmg = combat.playerAtk * 1.45 * charge;
        combat.enemy.statuses.vulnerable += 1;
        turnLogExtra = '（敵:脆弱）';
      } else if (sid === 'CHAR_LILIA_PULSE') {
        playerBaseDmg = combat.playerAtk * 1.15 * charge;
        ignoreEnemyShield = true;
        const shdGain = Math.floor(combat.playerAtk * 0.6);
        combat.playerShield += shdGain;
        turnLogExtra = `（SHD無視・自身SHD+${shdGain}）`;
      } else if (sid === 'CHAR_GARDE_BRIBE') {
        playerBaseDmg = combat.playerAtk * 1.0 * charge;
        combat.enemy.statuses.weakened += 2;
        bonusGoldEarned += 10;
        turnLogExtra = '（敵:脱力・勝利+10G）';
      } else if (sid === 'CHAR_CELESTIA_GALE') {
        playerBaseDmg = combat.playerAtk * 1.2 * charge;
        const heal = Math.floor(combat.playerAtk * 0.8);
        combat.playerHp = Math.min(combat.playerMaxHp, combat.playerHp + heal);
        turnLogExtra = `（HP+${heal}）`;
      } else if (sid === 'SK_POISON_BLADE') {
        playerBaseDmg = combat.playerAtk * 0.9 * charge;
        combat.enemy.statuses.poison += balance.poisonDamageBase;
        turnLogExtra = `（毒+${balance.poisonDamageBase}）`;
      } else if (sid === 'SK_WEAKEN_STRIKE') {
        playerBaseDmg = combat.playerAtk * 0.95 * charge;
        combat.enemy.statuses.weakened += 2;
        turnLogExtra = '（敵:脱力）';
      } else if (sid === 'SK_SHIELD_PIERCE') {
        playerBaseDmg = combat.playerAtk * 1.25 * charge;
        ignoreEnemyShield = true;
        turnLogExtra = '（SHD無視）';
      } else if (sid === 'SK_HEAVY_RUSH') {
        playerBaseDmg = combat.playerAtk * 1.65 * charge;
        turnLogExtra = '（強襲）';
      } else {
        playerBaseDmg = combat.playerAtk * charge;
      }
      combat.log.push({
        turn: combat.turn,
        text: `技「${sk.name}」発動！${turnLogExtra}`,
        tone: 'player',
      });
    }
  } else {
    // ATTACK
    playerActsWithAttack = true;
    playerBaseDmg = combat.playerAtk * (1 + combat.playerChargeBonus);
    combat.playerChargeBonus = 0;
  }

  // Apply enemy intent shield before player attacks so GUARD/shield intents visibly protect this turn
  // (SHD-ignoring skills and poison bypass it naturally).
  if (intent.shieldGain > 0) {
    combat.enemy.shield += intent.shieldGain;
    combat.log.push({
      turn: combat.turn,
      text: `${combat.enemy.name}が防御態勢！（敵SHD+${intent.shieldGain}）`,
      tone: 'enemy',
    });
  }

  if (playerActsWithAttack) {
    const pWeak = combat.playerStatuses.weakened > 0;
    const eVuln = combat.enemy.statuses.vulnerable > 0;
    const dmg = calcDamage(
      playerBaseDmg,
      pWeak,
      eVuln,
      combat.enemy.shield,
      ignoreEnemyShield,
      balance
    );
    const parts: string[] = [`元${Math.floor(playerBaseDmg)}`];
    if (pWeak) parts.push(`×${balance.weakenedMult}脱力`);
    if (eVuln) parts.push(`×${balance.vulnerableMult}脆弱`);
    if (combat.enemy.shield > 0) {
      parts.push(ignoreEnemyShield ? 'SHD無視' : `-敵SHD${combat.enemy.shield}`);
    } else {
      parts.push('敵SHD0');
    }
    const breakdown = `（${parts.join(' ')}）`;
    combat.enemy.hp = Math.max(0, combat.enemy.hp - dmg);
    combat.log.push({
      turn: combat.turn,
      text: `${combat.enemy.name}に${dmg}ダメージ！${breakdown}`,
      tone: 'player',
    });
    if (hasPoisonEdge && combat.enemy.hp > 0) {
      combat.enemy.statuses.poison += 4;
    }
  }

  // Check immediate victory
  if (combat.enemy.hp <= 0) {
    combat.outcome = 'VICTORY';
    combat.log.push({ turn: combat.turn, text: `${combat.enemy.name}を撃破！`, tone: 'system' });
    return { combat, nextRngState: rng, consumedItemIndex, fleeGoldPaid, bonusGoldEarned };
  }

  // Enemy turn (executes previewed intent; shieldGain was already raised at start of turn)
  if (intent.atkBuff) {
    combat.enemy.chargeBonus += intent.atkBuff;
  }
  if (intent.breaksShield && combat.playerShield > 0) {
    combat.log.push({
      turn: combat.turn,
      text: `${combat.enemy.name}の破盾効果！SHD(${combat.playerShield})が破壊された！`,
      tone: 'enemy',
    });
    combat.playerShield = 0;
  }

  const enemyRaw = intent.baseDamage * (1 + combat.enemy.chargeBonus);
  const eDmg = calcDamage(
    enemyRaw,
    combat.enemy.statuses.weakened > 0,
    combat.playerStatuses.vulnerable > 0,
    combat.playerShield,
    false,
    balance
  );

  let rem = eDmg;
  let absorbedByMerc = 0;
  if (combat.playerMercBuffer > 0 && rem > 0) {
    absorbedByMerc = Math.min(combat.playerMercBuffer, rem);
    combat.playerMercBuffer -= absorbedByMerc;
    rem -= absorbedByMerc;
  }
  const eWeak = combat.enemy.statuses.weakened > 0;
  const pVuln = combat.playerStatuses.vulnerable > 0;
  const eParts: string[] = [`元${Math.floor(enemyRaw)}`];
  if (intent.atkBuff) eParts.push('強化込');
  if (eWeak) eParts.push(`×${balance.weakenedMult}脱力`);
  if (pVuln) eParts.push(`×${balance.vulnerableMult}脆弱`);
  if (combat.playerShield > 0) eParts.push(`-SHD${combat.playerShield}`);
  if (absorbedByMerc > 0) eParts.push(`傭兵肩代わり${absorbedByMerc}`);
  const eBreakdown = `（${eParts.join(' ')}）`;
  combat.playerHp = Math.max(0, combat.playerHp - rem);
  combat.log.push({
    turn: combat.turn,
    text: `${combat.enemy.name}の「${intent.label}」→ ${eDmg}ダメージ${eBreakdown}`,
    tone: 'enemy',
  });

  if (intent.applyStatus && intent.statusValue) {
    if (intent.applyStatus === 'poison') {
      combat.playerStatuses.poison += intent.statusValue;
    } else {
      combat.playerStatuses[intent.applyStatus] += intent.statusValue;
    }
    const label =
      intent.applyStatus === 'poison'
        ? `毒+${intent.statusValue}`
        : intent.applyStatus === 'vulnerable'
          ? '脆弱'
          : '脱力';
    combat.log.push({ turn: combat.turn, text: `状態異常付与：${label}`, tone: 'enemy' });
  }

  if (hasThorns && eDmg > 0) {
    combat.enemy.hp = Math.max(0, combat.enemy.hp - 4);
    combat.log.push({ turn: combat.turn, text: '棘の呪鎧が4ダメージ反射！', tone: 'player' });
  }

  // End-of-turn poison tick (ignores SHD) & shield reset & status decay
  if (combat.enemy.statuses.poison > 0 && combat.enemy.hp > 0) {
    const pDmg = combat.enemy.statuses.poison;
    combat.enemy.hp = Math.max(0, combat.enemy.hp - pDmg);
    combat.log.push({ turn: combat.turn, text: `毒で${combat.enemy.name}に${pDmg}固定ダメージ。`, tone: 'player' });
  }
  if (combat.playerStatuses.poison > 0 && combat.playerHp > 0) {
    const pDmg = combat.playerStatuses.poison;
    let pRem = pDmg;
    if (combat.playerMercBuffer > 0) {
      const abs = Math.min(combat.playerMercBuffer, pRem);
      combat.playerMercBuffer -= abs;
      pRem -= abs;
    }
    combat.playerHp = Math.max(0, combat.playerHp - pRem);
    combat.log.push({ turn: combat.turn, text: `毒で${pDmg}固定ダメージを受けた。`, tone: 'enemy' });
  }

  // Reset shields at end of turn
  combat.playerShield = 0;
  combat.enemy.shield = 0;

  // Decay duration statuses & cooldowns
  if (combat.playerStatuses.vulnerable > 0) combat.playerStatuses.vulnerable--;
  if (combat.playerStatuses.weakened > 0) combat.playerStatuses.weakened--;
  if (combat.enemy.statuses.vulnerable > 0) combat.enemy.statuses.vulnerable--;
  if (combat.enemy.statuses.weakened > 0) combat.enemy.statuses.weakened--;
  for (const sk of combat.playerSkills) {
    if (!sk.oncePerCombat && sk.cooldown > 0) sk.cooldown--;
  }

  if (combat.enemy.hp <= 0) {
    combat.outcome = 'VICTORY';
    combat.log.push({ turn: combat.turn, text: `${combat.enemy.name}を撃破！`, tone: 'system' });
  } else if (combat.playerHp <= 0) {
    combat.outcome = 'DEFEAT';
    combat.log.push({ turn: combat.turn, text: '力尽きた…撤退する。', tone: 'enemy' });
  } else if (combat.turn >= combat.maxTurns) {
    combat.outcome = 'DRAW';
    combat.log.push({ turn: combat.turn, text: '3手経過！引き分け（押し返し）。', tone: 'system' });
  } else {
    combat.turn++;
  }

  return { combat, nextRngState: rng, consumedItemIndex, fleeGoldPaid, bonusGoldEarned };
}

/**
 * Evaluates whether the player can use "SWEEP_COMBAT" (quick victory) against a non-boss enemy.
 */
export function evaluateSweep(
  player: PlayerState,
  enemy: CombatEnemyState,
  activeEraTheme: EraThemeId | null,
  balance: BalanceConfig
): { canSweep: boolean; expectedHpLoss: number; expectedDamage: number } {
  if (enemy.sourceKind === 'DEMON_LORD') {
    return { canSweep: false, expectedHpLoss: 0, expectedDamage: 0 };
  }
  const sim = createCombatState(player, JSON.parse(JSON.stringify(enemy)), activeEraTheme);
  let state = sim;
  let totalDealt = 0;
  let rng = 12345;
  const startHp = sim.playerHp;

  for (let t = 0; t < 3; t++) {
    if (state.outcome !== 'ONGOING') break;
    const prevEnemyHp = state.enemy.hp;
    const readySkill = state.playerSkills.find((s) => s.cooldown === 0 && !(s.oncePerCombat && s.used));
    const act: CombatCommandAction = readySkill
      ? { kind: 'SKILL', skillId: readySkill.id }
      : { kind: 'ATTACK' };
    const res = stepCombat(state, act, player, balance, rng);
    state = res.combat;
    rng = res.nextRngState;
    totalDealt += Math.max(0, prevEnemyHp - state.enemy.hp);
  }

  const hpLoss = Math.max(0, startHp - state.playerHp);
  const canSweep =
    state.outcome === 'VICTORY' &&
    totalDealt >= enemy.maxHp * balance.sweepDamageMargin * 0.87 &&
    hpLoss <= player.hp * balance.sweepMaxHpLossRatio;

  return {
    canSweep,
    expectedHpLoss: Math.min(Math.max(0, player.hp - 1), Math.max(1, Math.floor(hpLoss * 0.8))),
    expectedDamage: totalDealt,
  };
}

/**
 * Simple tactical combat policy used by AI (and same stepCombat function as human).
 */
export function autoResolveCombatForAi(
  combatInput: CombatState,
  player: PlayerState,
  balance: BalanceConfig,
  rngState: number
): CombatStepResult {
  let combat = combatInput;
  let rng = rngState;
  let bonusGold = 0;
  let consumedItem: number | null = null;
  let fleeGold = 0;

  while (combat.outcome === 'ONGOING') {
    const intent = combat.enemy.intents[Math.min(combat.turn - 1, combat.enemy.intents.length - 1)];
    const readySkill = combat.playerSkills.find((s) => s.cooldown === 0 && !(s.oncePerCombat && s.used));
    const canKillNow = combat.playerAtk >= combat.enemy.hp + combat.enemy.shield;

    let action: CombatCommandAction = { kind: 'ATTACK' };
    if (canKillNow) {
      action = { kind: 'ATTACK' };
    } else if (readySkill && combat.turn === 1) {
      action = { kind: 'SKILL', skillId: readySkill.id };
    } else if (
      combat.turn < 3 &&
      !intent.breaksShield &&
      intent.baseDamage >= combat.playerHp * 0.35 &&
      combat.playerShield < 6
    ) {
      action = { kind: 'DEFEND' };
    } else if (readySkill) {
      action = { kind: 'SKILL', skillId: readySkill.id };
    } else {
      action = { kind: 'ATTACK' };
    }

    const step = stepCombat(combat, action, player, balance, rng);
    combat = step.combat;
    rng = step.nextRngState;
    bonusGold += step.bonusGoldEarned;
    fleeGold += step.fleeGoldPaid;
    if (step.consumedItemIndex !== null) consumedItem = step.consumedItemIndex;
  }

  return { combat, nextRngState: rng, consumedItemIndex: consumedItem, fleeGoldPaid: fleeGold, bonusGoldEarned: bonusGold };
}
