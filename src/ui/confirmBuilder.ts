import { ACTIVE_BALANCE } from '../engine/balanceConfig';
import { createEnemyState, evaluateSweep } from '../engine/combat';
import {
  CHAR_META,
  CONSUMABLE_POOL,
  CONTRACTS,
  EQUIPMENT_POOL,
  ROUTE_META,
  SKILL_POOL,
  TILE_META,
} from '../engine/contentPools';
import {
  computeAdjustedCost,
  getAltarPayCost,
  getCathedralChantCost,
  getCityActionCost,
  getLibraryGain,
  getPlayerEffectiveMove,
  getPlayerForestFree,
  getTileEnemySource,
} from '../engine/engine';
import { computeReachable, getTileDisplayName, getTileShortName } from '../engine/hex';
import { countTotalOutpostsDefeated } from '../engine/progress';
import type { GameCommand, GameState, PlayerState } from '../engine/types';
import type { ConfirmMode } from '../platform/storage';
import type { ConfirmSpec } from './components/ConfirmModal';

export interface BuiltConfirm {
  spec: Omit<ConfirmSpec, 'onConfirm'>;
  previewMovePath?: string[];
}

export function shouldConfirmCommand(mode: ConfirmMode, cmd: GameCommand): boolean {
  if (mode === 'OFF') return false;
  if (mode === 'ALL') return true;
  // IMPORTANT mode: skip repetitive confirms on standard combat turn commands (ATTACK/DEFEND/SKILL/ITEM)
  if (cmd.type === 'COMBAT_ACTION' && cmd.action.kind !== 'FLEE') {
    return false;
  }
  return true;
}

export function buildConfirmForCommand(
  state: GameState,
  human: PlayerState,
  cmd: GameCommand
): BuiltConfirm | null {
  const b = ACTIVE_BALANCE;
  const curTile = state.tiles[human.posKey];

  if (cmd.type === 'MOVE') {
    const move = getPlayerEffectiveMove(state, human, b);
    const ff = getPlayerForestFree(state, human, b);
    const map = computeReachable(state.tiles, human.posKey, move, state.chapter, ff);
    const node = map[cmd.toKey];
    if (!node) return null;
    const dest = state.tiles[cmd.toKey];
    const isWait = cmd.toKey === human.posKey;
    const routeText = node.path
      .map((k) => state.tiles[k])
      .filter(Boolean)
      .map((t) => getTileShortName(t))
      .join(' → ');
    const details: ConfirmSpec['details'] = [
      { label: '移動先', value: getTileDisplayName(dest) },
      { label: '移動経路', value: isWait ? 'その場で待機' : routeText, stacked: !isWait && node.path.length >= 3 },
      { label: '移動コスト', value: isWait ? '0マス（待機）' : `${node.cost} / ${move}（確定後は持ち越し不可）` },
      { label: '施設効果', value: TILE_META[dest.kind].desc, stacked: true },
    ];
    if (node.passesCity && !human.cityPassGoldEarnedThisTurn && b.chars[human.charId].cityPassGold > 0) {
      const gain = b.chars[human.charId].cityPassGold + (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE' ? 10 : 0);
      details.push({
        label: '黄金の融通',
        value: `+${gain}G（${human.gold} → ${human.gold + gain}G）`,
        tone: 'good',
      });
    }
    return {
      spec: {
        title: isWait ? '待機の確認' : '移動の確認',
        summary: isWait
          ? `${getTileDisplayName(dest)} に留まり、移動フェーズを確定しますか？`
          : `${getTileDisplayName(dest)} へ移動しますか？（確定後の引き返し不可）`,
        details,
        confirmLabel: isWait ? '待機する' : 'ここへ移動',
        tone: 'primary',
        isMovePreview: !isWait,
      },
      previewMovePath: isWait ? undefined : node.path,
    };
  }

  if (cmd.type === 'END_TURN') {
    const warnings: string[] = [];
    if (!human.hasMovedThisTurn) warnings.push('まだ移動していません');
    if (!human.hasActedThisTurn) warnings.push('まだメイン行動を実行していません');
    return {
      spec: {
        title: 'ターン終了の確認',
        summary: 'あなたのターンを終了し、次のライバルの手番へ進みます。',
        details: [
          { label: '現在の状態', value: `R${state.round} / HP ${human.hp}/${human.maxHp} / ${human.gold}G` },
          { label: '移動', value: human.hasMovedThisTurn ? '完了（1回移動済）' : '未移動', tone: human.hasMovedThisTurn ? 'good' : 'warn' },
          { label: 'メイン行動', value: human.hasActedThisTurn ? '完了' : '未行動', tone: human.hasActedThisTurn ? 'good' : 'warn' },
        ],
        warning: warnings.length > 0 ? `${warnings.join('・')}。このまま終了しますか？` : undefined,
        confirmLabel: 'ターン終了',
        tone: warnings.length > 0 ? 'gold' : 'primary',
      },
    };
  }

  if (cmd.type === 'REST') {
    let ratio = b.restHealRatio;
    if (human.contracts.includes('C2_BLOOD_OATH')) ratio *= 0.5;
    const heal = Math.round(human.maxHp * ratio);
    let g = human.contracts.includes('C3_IRON_MONOPOLY') ? 0 : b.restGold;
    if (g > 0 && state.activeEraTheme === 'CH2_GOLDEN_VOYAGE') g += 5;
    return {
      spec: {
        title: '休息の確認',
        summary: 'その場で休息し、HPと所持金を回復します（メイン行動を消費）。',
        details: [
          { label: 'HP回復', value: `+${heal}（${human.hp} → ${Math.min(human.maxHp, human.hp + heal)}）`, tone: 'good' },
          { label: 'ゴールド', value: `+${g}G（${human.gold} → ${human.gold + g}G）`, tone: 'good' },
        ],
        confirmLabel: '休息する',
        tone: 'primary',
      },
    };
  }

  if (cmd.type === 'USE_MAP_ITEM') {
    const cid = human.consumables[cmd.itemIndex];
    if (!cid) return null;
    const def = CONSUMABLE_POOL[cid];
    return {
      spec: {
        title: `消耗品「${def.name}」の使用`,
        summary: 'マップ上で使用します（メイン行動は消費しません）。',
        details: [
          { label: '効果', value: def.description, tone: 'good' },
          { label: '残り枠', value: `${human.consumables.length - 1} / 3` },
        ],
        confirmLabel: '使う',
        tone: 'primary',
      },
    };
  }

  if (cmd.type === 'CONVERT_GOLD') {
    if (cmd.option === 'MERCENARY') {
      const cost = computeAdjustedCost(b.mercenaryCost, human, state, b, { isCityOrEcon: true });
      return {
        spec: {
          title: '傭兵雇用の確認',
          summary: '次の1戦闘が終わるまで傭兵が同行します（メイン行動を消費）。',
          details: [
            { label: '費用', value: `-${cost}G（${human.gold} → ${human.gold - cost}G）`, tone: 'bad' },
            { label: '効果', value: `次戦 ATK+${b.mercenaryAtkBonus} / 耐久バッファ+${b.mercenaryHpBuffer}`, tone: 'good' },
          ],
          confirmLabel: '雇用する',
          tone: 'gold',
        },
      };
    }
    const cost = computeAdjustedCost(b.buyBookCost, human, state, b, { isCityOrEcon: true });
    const gain = b.buyBookPoints + (human.contracts.includes('C3_ARCHIVIST_ASCENT') ? 1 : 0);
    return {
      spec: {
        title: '古文書購入の確認',
        summary: 'どこでも禁書解読ポイントを購入します（メイン行動を消費）。',
        details: [
          { label: '費用', value: `-${cost}G（${human.gold} → ${human.gold - cost}G）`, tone: 'bad' },
          { label: '解読pt', value: `+${gain}pt（${human.researchPoints} → ${human.researchPoints + gain}/${b.researchTargetPoints}pt）`, tone: 'good' },
        ],
        confirmLabel: '購入する',
        tone: 'research',
      },
    };
  }

  if (cmd.type === 'SABOTAGE') {
    const target = state.players.find((p) => p.id === cmd.targetPlayerId);
    if (!target) return null;
    const cost = human.contracts.includes('C2_SHADOW_LEDGER')
      ? 0
      : computeAdjustedCost(b.sabotageCost, human, state, b);
    const stealMax = b.sabotageStealMax + (human.contracts.includes('C2_SHADOW_LEDGER') ? 10 : 0);
    const extraLoss = target.contracts.includes('C2_SHADOW_LEDGER') ? 5 : 0;
    const estLoss = Math.min(target.gold, stealMax + extraLoss);
    const estGain = Math.min(stealMax, estLoss);
    return {
      spec: {
        title: `${target.name}への妨害確認`,
        summary: 'メイン行動とゴールドを使い、相手を減速＋少額奪取します（HPは減らしません）。',
        details: [
          { label: '費用', value: `-${cost}G（所持${human.gold}G）`, tone: 'bad' },
          { label: '収支目安', value: `相手-${estLoss}G / 自分+${estGain}G`, tone: 'warn' },
          { label: '効果', value: '次ターン移動-1 / 効率低下（HP・蓄積進捗・Lvは不変）', stacked: true },
          { label: '保護ルール', value: '対象の次手番終了まで1R免疫を付与。', stacked: true },
        ],
        warning: '既に勝利条件を達成している「完了宣言」（例：禁書18pt到達済みの図書館宣言）自体は止められません。到達前の減速・資金削りに使ってください。',
        confirmLabel: '妨害を実行',
        tone: 'danger',
      },
    };
  }

  if (cmd.type === 'CHARGE_ULT') {
    const meta = CHAR_META[human.charId];
    return {
      spec: {
        title: `奥義準備「${meta.ultName}」`,
        summary: '1ターンかけてチャージし、次ターン以降に発動可能になります（1試合1回）。',
        details: [
          { label: '発動時効果', value: meta.ultDesc, tone: 'good' },
          { label: '予告', value: '全員に確定予告として表示されます', tone: 'warn' },
        ],
        confirmLabel: 'チャージ開始',
        tone: 'gold',
      },
    };
  }

  if (cmd.type === 'TRIGGER_ULT') {
    const meta = CHAR_META[human.charId];
    const consumesAction = human.charId !== 'VARGAS';
    return {
      spec: {
        title: `★ 奥義発動「${meta.ultName}」`,
        summary: consumesAction
          ? '1試合1回の奥義を今すぐ発動します（メイン行動を消費）。'
          : '1試合1回の奥義を今すぐ発動します（メイン行動は消費せず、そのまま移動＋強襲可能）。',
        details: [{ label: '効果', value: meta.ultDesc, tone: 'good', stacked: true }],
        confirmLabel: '発動する！',
        tone: 'primary',
      },
    };
  }

  if (cmd.type === 'START_COMBAT' || cmd.type === 'SWEEP_COMBAT') {
    const src = getTileEnemySource(curTile);
    if (!src) return null;
    const totalOutposts = countTotalOutpostsDefeated(state);
    const dummy = createEnemyState(
      src,
      curTile.key,
      state.chapter,
      state.activeEraTheme,
      totalOutposts,
      b,
      1
    ).enemy;
    if (cmd.type === 'SWEEP_COMBAT') {
      const ev = evaluateSweep(human, dummy, state.activeEraTheme, b);
      return {
        spec: {
          title: '掃討（クイック勝利）の確認',
          summary: '戦力差により戦闘を省略して即勝利します（メイン行動を消費）。',
          details: [
            { label: '想定HP消費', value: `-${ev.expectedHpLoss}HP（${human.hp} → ${Math.max(1, human.hp - ev.expectedHpLoss)}）`, tone: 'warn' },
            { label: '報酬目安', value: `${dummy.goldReward}G前後 / +1〜2pt` , tone: 'good' },
          ],
          confirmLabel: '掃討する',
          tone: 'primary',
        },
      };
    }
    const hasGambler = human.contracts.includes('C3_GAMBLER_CROWN');
    const losePct = Math.round((b.loseGoldRatio + (hasGambler ? 0.1 : 0)) * 100);
    return {
      spec: {
        title: src === 'DEMON_LORD' ? '魔王戦の開始確認' : '戦闘開始の確認',
        summary: `${getTileDisplayName(curTile)} の敵（${src === 'DEMON_LORD' ? '魔王ゼノヴァ' : TILE_META[curTile.kind].label}）と3手戦術バトルを開始します。`,
        details: [
          { label: '敵目安', value: `HP ${dummy.maxHp} / ATK ${dummy.atk} / 報酬 ${dummy.goldReward}G`, tone: 'warn', stacked: true },
          { label: '勝敗ルール', value: `3手以内撃破で勝利・引分は損失なし・HP0は撤退(G-${losePct}%${hasGambler ? '[契約込]' : ''})`, stacked: true },
        ],
        warning: src === 'DEMON_LORD' ? '強敵です！HP・傭兵・前哨制圧状況を確認してください。' : undefined,
        confirmLabel: '戦闘開始',
        tone: 'danger',
      },
    };
  }

  if (cmd.type === 'USE_FACILITY') {
    if (cmd.action === 'LIBRARY_STUDY') {
      const lib = getLibraryGain(state, human, curTile.key, b);
      const bonusNotes: string[] = [];
      if (human.weaponId === 'WPN_SAGE_ROD') bonusNotes.push('賢者の錫杖50%で+1pt');
      if (state.activeEraTheme === 'CH2_FORBIDDEN_FLOOD') bonusNotes.push('禁書の氾濫34%で+1pt');
      return {
        spec: {
          title: '禁書解読の確認',
          summary: `${getTileDisplayName(curTile)} で禁書を解読します（メイン行動を消費）。`,
          details: [
            { label: '獲得pt', value: `+${lib.points}pt${bonusNotes.length > 0 ? `（＋確率:${bonusNotes.join('・')}）` : ''}（現在 ${human.researchPoints}/${b.researchTargetPoints}pt）`, tone: 'good', stacked: bonusNotes.length > 0 },
            { label: '成長pt', value: lib.isMilestoneEligible ? '+1pt（マイルストーン）' : '0pt（同じ図書館を連用）', tone: lib.isMilestoneEligible ? 'good' : 'warn' },
          ],
          warning: lib.isRepeat && !lib.isMilestoneEligible ? '前回と同じ図書館のため、獲得pt減少＆成長ptなしになります。' : undefined,
          confirmLabel: '解読する',
          tone: 'research',
        },
      };
    }
    if (cmd.action === 'LIBRARY_DECLARE') {
      return {
        spec: {
          title: '★ 禁書解読 完了宣言',
          summary: '目標ポイントを達成しました！完了宣言して勝利を確定しますか？',
          details: [{ label: '解読pt', value: `${human.researchPoints} / ${b.researchTargetPoints}pt`, tone: 'good' }],
          confirmLabel: '勝利宣言する',
          tone: 'primary',
        },
      };
    }
    if (
      cmd.action === 'CITY_INVEST_LV1' ||
      cmd.action === 'CITY_UPGRADE_LV2' ||
      cmd.action === 'CITY_LOCK' ||
      cmd.action === 'CITY_BUYOUT'
    ) {
      const info = getCityActionCost(state, human, curTile, b);
      const details: ConfirmSpec['details'] = [
        { label: '対象都市', value: getTileDisplayName(curTile) },
        { label: '費用', value: `-${info.cost}G（${human.gold} → ${human.gold - info.cost}G）`, tone: 'bad' },
      ];
      if (human.vargasWorkBoost) {
        details.push({ label: '工作強化', value: `-${b.vargasWorkBoostGoldDiscount}G 割引を消費`, tone: 'good' });
      }
      if (cmd.action === 'CITY_LOCK') {
        details.push({ label: '効果', value: '買収コストを2倍に保護（連邦％自体は不変）', tone: 'warn', stacked: true });
      } else if (cmd.action === 'CITY_BUYOUT') {
        const owner = curTile.cityOwnerId !== null ? state.players[curTile.cityOwnerId] : null;
        details.push({ label: '効果', value: `${owner?.name ?? '相手'}から奪取し、自Lv.1都市化`, tone: 'good', stacked: true });
      } else {
        details.push({ label: '効果', value: '自都市の支持Lv上昇（連邦％上昇 / 成長+1pt）', tone: 'good', stacked: true });
      }
      const warning =
        cmd.action === 'CITY_UPGRADE_LV2'
          ? '強化直後は「未ロック」のため、ライバルに買収される可能性があります。次の手番で盟約ロックすると買収コストが2倍になります。'
          : undefined;
      return {
        spec: {
          title: `${info.label}の確認`,
          summary: `${getTileDisplayName(curTile)} で「${info.label}」を実行しますか？`,
          details,
          warning,
          confirmLabel: '実行する',
          tone: 'gold',
        },
      };
    }
    if (cmd.action === 'ALTAR_PAY') {
      const cost = getAltarPayCost(state, human, curTile, b);
      return {
        spec: {
          title: '聖印奉納の確認',
          summary: `${getTileDisplayName(curTile)} にゴールドを奉納し、聖印を取得します。`,
          details: [
            { label: '費用', value: `-${cost}G（${human.gold} → ${human.gold - cost}G）`, tone: 'bad' },
            { label: '聖印', value: `${human.seals} → ${human.seals + 1} / ${b.ritualSealsRequired}`, tone: 'good' },
          ],
          confirmLabel: '奉納する',
          tone: 'ritual',
        },
      };
    }
    if (cmd.action === 'CATHEDRAL_CHANT') {
      const cost = getCathedralChantCost(state, human, b);
      return {
        spec: {
          title: '最終儀式 詠唱の確認',
          summary: '大聖堂で最終儀式を詠唱します（リーチ確定・次ターン完遂で勝利）。',
          details: [
            { label: '供物', value: `-${cost}G（${human.gold} → ${human.gold - cost}G）`, tone: cost > 0 ? 'bad' : 'good' },
            { label: '予告', value: '全員に確定リーチ予告が表示されます', tone: 'warn' },
          ],
          confirmLabel: '詠唱開始',
          tone: 'ritual',
        },
      };
    }
    if (cmd.action === 'CATHEDRAL_FINISH') {
      return {
        spec: {
          title: '★ 星霊儀式 完遂',
          summary: '最終儀式を完遂し、星霊儀式で勝利しますか？',
          details: [{ label: '聖印', value: `${human.seals} / ${b.ritualSealsRequired}（詠唱済）`, tone: 'good' }],
          confirmLabel: '儀式を完遂',
          tone: 'primary',
        },
      };
    }
    if (cmd.action === 'RUINS_EXPLORE') {
      const g = b.ruinsGold + (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE' ? 8 : 0);
      return {
        spec: {
          title: '遺跡探索の確認',
          summary: `${getTileDisplayName(curTile)} を探索します（メイン行動を消費）。`,
          details: [
            { label: '獲得', value: `+${g}G（${human.gold}→${human.gold + g}G） / 解読+${b.ruinsResearchPoints}pt`, tone: 'good' },
          ],
          confirmLabel: '探索する',
          tone: 'primary',
        },
      };
    }
    if (cmd.action === 'MARKET_TRADE') {
      const g = b.marketGold + (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE' ? 10 : 0);
      const heal = Math.round(human.maxHp * b.marketHealRatio);
      return {
        spec: {
          title: '商取引の確認',
          summary: '市場で取引して資金とHPを回復します（メイン行動を消費）。',
          details: [
            { label: 'ゴールド', value: `+${g}G（${human.gold} → ${human.gold + g}G）`, tone: 'good' },
            { label: 'HP回復', value: `+${heal}`, tone: 'good' },
          ],
          confirmLabel: '取引する',
          tone: 'gold',
        },
      };
    }
    if (cmd.action === 'MARKET_BUY_EQUIP' && cmd.equipId) {
      const eq = EQUIPMENT_POOL[cmd.equipId];
      if (!eq) return null;
      const cost = computeAdjustedCost(eq.price, human, state, b, { isCityOrEcon: true });
      return {
        spec: {
          title: `装備購入「${eq.name}」`,
          summary: '市場で購入して即時装備します（メイン行動を消費）。',
          details: [
            { label: '費用', value: `-${cost}G（購入後ボーナス+${b.marketPurchaseBonusGold}G）`, tone: 'bad' },
            { label: '性能', value: eq.description, tone: 'good' },
            { label: '現在枠', value: eq.slot === 'WEAPON' ? (human.weaponId ? EQUIPMENT_POOL[human.weaponId]?.name : 'なし') : (human.armorId ? EQUIPMENT_POOL[human.armorId]?.name : 'なし') },
          ],
          confirmLabel: '購入・装備',
          tone: 'gold',
        },
      };
    }
    if (cmd.action === 'MARKET_BUY_ITEM' && cmd.itemId) {
      const item = CONSUMABLE_POOL[cmd.itemId];
      if (!item) return null;
      const cost = computeAdjustedCost(item.price, human, state, b, { isCityOrEcon: true });
      return {
        spec: {
          title: `消耗品購入「${item.name}」`,
          summary: '市場で消耗品を購入します（メイン行動を消費）。',
          details: [
            { label: '費用', value: `-${cost}G（購入後ボーナス+${b.marketPurchaseBonusGold}G）`, tone: 'bad' },
            { label: '効果', value: item.description, tone: 'good' },
          ],
          confirmLabel: '購入する',
          tone: 'gold',
        },
      };
    }
  }

  if (cmd.type === 'COMBAT_ACTION' && state.activeCombat) {
    const c = state.activeCombat;
    const act = cmd.action;
    const intent = c.enemy.intents[Math.min(c.turn - 1, c.enemy.intents.length - 1)];
    const expectedEnemyShd = c.enemy.shield + (intent?.shieldGain ?? 0);
    if (act.kind === 'ATTACK') {
      const raw = c.playerAtk * (1 + c.playerChargeBonus);
      let mult = 1;
      const parts: string[] = [`元${Math.floor(raw)}`];
      if (c.playerStatuses.weakened > 0) {
        mult *= b.weakenedMult;
        parts.push(`×${b.weakenedMult}脱力`);
      }
      if (c.enemy.statuses.vulnerable > 0) {
        mult *= b.vulnerableMult;
        parts.push(`×${b.vulnerableMult}脆弱`);
      }
      if (expectedEnemyShd > 0) parts.push(`-敵SHD${expectedEnemyShd}`);
      else parts.push('敵SHD0');
      const est = Math.max(0, Math.floor(raw * mult) - expectedEnemyShd);
      return {
        spec: {
          title: '攻撃の確認',
          summary: `${c.turn}手目の行動として「攻撃」を実行します。`,
          details: [
            { label: '予想ダメージ', value: `${est}ダメージ（${parts.join(' ')}）`, tone: 'warn', stacked: true },
          ],
          confirmLabel: '攻撃する',
          tone: 'danger',
        },
      };
    }
    if (act.kind === 'DEFEND') {
      const defendGain = Math.floor(c.playerAtk * b.defendShieldRatio);
      const rawE = (intent?.baseDamage ?? 0) * (1 + c.enemy.chargeBonus + (intent?.atkBuff ?? 0));
      let eMult = 1;
      if (c.enemy.statuses.weakened > 0) eMult *= b.weakenedMult;
      if (c.playerStatuses.vulnerable > 0) eMult *= b.vulnerableMult;
      const effShd = intent?.breaksShield ? 0 : c.playerShield + defendGain;
      const estTaken = Math.max(0, Math.floor(rawE * eMult) - effShd);
      return {
        spec: {
          title: '防御（溜め）の確認',
          summary: `${c.turn}手目の行動として「防御」を実行します。`,
          details: [
            { label: '効果', value: `SHD+${defendGain} / 次手ATK+20%`, tone: 'good' },
            { label: '想定被ダメ', value: `${estTaken}ダメージ（元${Math.floor(rawE)}${intent?.atkBuff ? ' 強化込' : ''}${effShd > 0 ? ` -SHD${effShd}` : ''}）`, tone: 'warn', stacked: true },
          ],
          warning: intent?.breaksShield
            ? '敵の次手は「破盾」効果を持っています！SHDが無効化されます。'
            : undefined,
          confirmLabel: '防御する',
          tone: 'research',
        },
      };
    }
    if (act.kind === 'SKILL') {
      const sk = c.playerSkills.find((s) => s.id === act.skillId);
      return {
        spec: {
          title: `スキル「${sk?.name ?? act.skillId}」`,
          summary: `${c.turn}手目の行動としてこのスキルを使用します。`,
          details: [{ label: '効果', value: sk?.description ?? '', tone: 'good' }],
          confirmLabel: '使用する',
          tone: 'gold',
        },
      };
    }
    if (act.kind === 'ITEM') {
      const cid = human.consumables[act.itemIndex];
      const def = cid ? CONSUMABLE_POOL[cid] : null;
      return {
        spec: {
          title: `道具「${def?.name ?? ''}」の使用`,
          summary: `${c.turn}手目の行動として消費します（1手を消費／煙玉は即離脱）。`,
          details: [{ label: '効果', value: def?.description ?? '', tone: 'good', stacked: true }],
          confirmLabel: '使う',
          tone: 'primary',
        },
      };
    }
    if (act.kind === 'FLEE') {
      const isVargas = human.charId === 'VARGAS';
      return {
        spec: {
          title: '逃走の確認',
          summary: '戦闘を中断して離脱します（メイン行動は消費済みになります）。',
          details: isVargas
            ? [
                { label: '不退転コスト', value: `-${b.vargasFleeGoldCost}G`, tone: 'bad' },
                { label: '追撃リスク', value: `${Math.round(b.vargasFleeHitChance * 100)}%で敵ATK×${b.vargasFleeHitMult}のダメージ`, tone: 'warn' },
              ]
            : [{ label: 'ペナルティ', value: 'なし（報酬もなし）' }],
          confirmLabel: '離脱する',
          tone: 'danger',
        },
      };
    }
  }

  if (cmd.type === 'CHOOSE_LEVEL_DRAFT') {
    const def = SKILL_POOL[cmd.skillId];
    return {
      spec: {
        title: `スキル習得「${def.name}」`,
        summary: 'このスキルを習得してレベルアップを確定しますか？',
        details: [
          { label: '種別', value: def.kind === 'ACTIVE' ? '戦闘スキル' : '常時パッシブ' },
          { label: '効果', value: def.description, tone: 'good' },
        ],
        confirmLabel: '習得する',
        tone: 'primary',
      },
    };
  }

  if (cmd.type === 'CHOOSE_CONTRACT_DRAFT') {
    const def = CONTRACTS[cmd.contractId];
    const hint = def.routeHint === 'ALL' ? '汎用' : `${ROUTE_META[def.routeHint].name}向け`;
    return {
      spec: {
        title: `契約「${def.name}」`,
        summary: 'この契約は試合終了まで取り消せません。締結しますか？',
        details: [
          { label: '適性', value: hint },
          { label: 'メリット', value: def.merit, tone: 'good' },
          { label: '制約', value: def.constraint, tone: 'bad' },
        ],
        confirmLabel: '契約を結ぶ',
        tone: 'gold',
      },
    };
  }

  return null;
}
