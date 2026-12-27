import React, { useState } from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';
import { CONSUMABLE_POOL } from '../../engine/contentPools';
import type { CombatCommandAction, CombatState, PlayerState, StatusEffects } from '../../engine/types';
import type { ConfirmMode } from '../../platform/storage';

interface CombatModalProps {
  combat: CombatState;
  player: PlayerState;
  confirmMode: ConfirmMode;
  onCycleConfirmMode: () => void;
  onAction: (action: CombatCommandAction) => void;
}

const CONFIRM_LABEL: Record<ConfirmMode, string> = {
  ALL: '全部',
  IMPORTANT: '重要',
  OFF: 'OFF',
};

const StatusBadges: React.FC<{ statuses: StatusEffects }> = ({ statuses }) => {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minHeight: 18 }}>
      {statuses.poison > 0 && (
        <span className="tag tag-poison">毒:{statuses.poison} (SHD無視)</span>
      )}
      {statuses.vulnerable > 0 && (
        <span className="tag tag-vuln">脆弱:{statuses.vulnerable}T (被ダメ1.5x)</span>
      )}
      {statuses.weakened > 0 && (
        <span className="tag tag-weak">脱力:{statuses.weakened}T (与ダメ0.7x)</span>
      )}
    </div>
  );
};

function calcPreviewDmg(
  base: number,
  attackerWeakened: boolean,
  defenderVulnerable: boolean,
  defenderShield: number,
  ignoreShield = false
): number {
  let mult = 1;
  if (attackerWeakened) mult *= ACTIVE_BALANCE.weakenedMult;
  if (defenderVulnerable) mult *= ACTIVE_BALANCE.vulnerableMult;
  const scaled = Math.floor(base * mult);
  const shd = ignoreShield ? 0 : defenderShield;
  return Math.max(0, scaled - shd);
}

export const CombatModal: React.FC<CombatModalProps> = ({
  combat,
  player,
  confirmMode,
  onCycleConfirmMode,
  onAction,
}) => {
  const [subMode, setSubMode] = useState<'MAIN' | 'SKILL' | 'ITEM'>('MAIN');
  const enemy = combat.enemy;
  const intent = enemy.intents[Math.min(combat.turn - 1, enemy.intents.length - 1)];

  // Enemy raises shieldGain BEFORE player attacks on this turn (matches combat.ts)
  const expectedEnemyShield = enemy.shield + intent.shieldGain;
  const rawPlayerAtk = combat.playerAtk * (1 + combat.playerChargeBonus);
  const pWeak = combat.playerStatuses.weakened > 0;
  const eVuln = enemy.statuses.vulnerable > 0;
  const estPlayerDmg = calcPreviewDmg(
    rawPlayerAtk,
    pWeak,
    eVuln,
    expectedEnemyShield,
    false
  );
  const pCalcParts: string[] = [`元${Math.floor(rawPlayerAtk)}`];
  if (pWeak) pCalcParts.push(`×${ACTIVE_BALANCE.weakenedMult}脱力`);
  if (eVuln) pCalcParts.push(`×${ACTIVE_BALANCE.vulnerableMult}脆弱`);
  if (expectedEnemyShield > 0) pCalcParts.push(`-敵SHD${expectedEnemyShield}`);
  else pCalcParts.push('敵SHD0');
  const pCalcNote = ` (${pCalcParts.join(' ')})`;

  // Include intent.atkBuff so BUFF_SELF previews match actual combat.ts execution!
  const rawEnemyDmg = intent.baseDamage * (1 + enemy.chargeBonus + (intent.atkBuff ?? 0));
  const eWeak = enemy.statuses.weakened > 0;
  const pVuln = combat.playerStatuses.vulnerable > 0;
  const effectivePlayerShd = intent.breaksShield ? 0 : combat.playerShield;
  const estEnemyDmgAfterShd = calcPreviewDmg(
    rawEnemyDmg,
    eWeak,
    pVuln,
    effectivePlayerShd,
    false
  );
  const estEnemyDmgRaw = calcPreviewDmg(rawEnemyDmg, eWeak, pVuln, 0, true);
  const eCalcParts: string[] = [`元${Math.floor(rawEnemyDmg)}`];
  if (intent.atkBuff) eCalcParts.push('強化込');
  if (eWeak) eCalcParts.push(`×${ACTIVE_BALANCE.weakenedMult}脱力`);
  if (pVuln) eCalcParts.push(`×${ACTIVE_BALANCE.vulnerableMult}脆弱`);
  if (effectivePlayerShd > 0) eCalcParts.push(`-SHD${effectivePlayerShd}`);

  const readySkills = combat.playerSkills.filter((s) => s.cooldown === 0 && !(s.oncePerCombat && s.used));
  const combatItems = player.consumables
    .map((id, idx) => ({ id, idx, def: CONSUMABLE_POOL[id] }))
    .filter((x) => x.def.usableInCombat);

  const defendGain = Math.floor(combat.playerAtk * ACTIVE_BALANCE.defendShieldRatio);
  const estEnemyAfterDefend = intent.breaksShield
    ? estEnemyDmgRaw
    : calcPreviewDmg(
        rawEnemyDmg,
        eWeak,
        pVuln,
        combat.playerShield + defendGain,
        false
      );

  const hasGambler = player.contracts.includes('C3_GAMBLER_CROWN');
  const losePct = Math.round((ACTIVE_BALANCE.loseGoldRatio + (hasGambler ? 0.1 : 0)) * 100);

  return (
    <div className="modal-backdrop combat-modal-backdrop">
      <div className="modal-box combat-modal-box" style={{ borderColor: '#f43f5e' }}>
        <div className="modal-header" style={{ marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: 15.5 }}>⚔ 3手ミニ戦術バトル — 第 {combat.turn} / {combat.maxTurns} 手</h2>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
            <button
              type="button"
              className={confirmMode !== 'OFF' ? 'pill-btn active' : ''}
              style={{ padding: '2px 7px', fontSize: 10.5 }}
              onClick={onCycleConfirmMode}
              title="戦闘中の確認モーダル切替"
            >
              確認:{CONFIRM_LABEL[confirmMode]}
            </button>
            <span className="tag" style={{ borderColor: '#fbbf24', color: '#fde68a' }}>
              報酬 {enemy.goldReward}G
            </span>
          </div>
        </div>

        <div className="combat-rules-strip">
          <span><strong>勝利：</strong>3手以内に敵HP 0</span>
          <span><strong>引分：</strong>3手終了で押し返し（損失なし）</span>
          <span>
            <strong>敗北：</strong>HP 0で撤退（G-{losePct}%{hasGambler ? '[契約込]' : ''}・進捗/Lv維持）
          </span>
        </div>

        <div className="intent-box">
          <span>
            <strong style={{ color: '#fda4af' }}>敵の次手予告：</strong>
            {intent.label}
          </span>
          <span style={{ fontWeight: 700, color: '#fecdd3', textAlign: 'right' }}>
            想定 {estEnemyDmgAfterShd}ダメ
            <span style={{ fontSize: 10, color: '#93c5fd', fontWeight: 500 }}>
              {' '}({eCalcParts.join(' ')})
            </span>
            {intent.shieldGain > 0 ? ` / 敵SHD+${intent.shieldGain}` : ''}
            {intent.breaksShield ? ' / 破盾' : ''}
          </span>
        </div>

        <div className="combat-arena">
          <div className="fighter-card" style={{ borderColor: player.color }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: player.color }}>{player.name}</strong>
              <span style={{ fontSize: 11.5 }}>
                ATK <strong>{Math.round(rawPlayerAtk)}</strong>
                {combat.playerShield > 0 && <span style={{ color: '#38bdf8' }}> / SHD {combat.playerShield}</span>}
              </span>
            </div>
            <div className="hp-bar">
              <div
                className="hp-fill-player"
                style={{ width: `${Math.max(0, Math.min(100, (combat.playerHp / combat.playerMaxHp) * 100))}%` }}
              />
            </div>
            <div style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>HP {combat.playerHp} / {combat.playerMaxHp}</span>
              {combat.playerMercBuffer > 0 && (
                <span style={{ color: '#fcd34d' }}>傭兵耐久 {combat.playerMercBuffer}</span>
              )}
            </div>
            {combat.playerChargeBonus > 0 && (
              <span className="tag tag-buff" style={{ marginBottom: 4 }}>溜め(+20% ATK)</span>
            )}
            <StatusBadges statuses={combat.playerStatuses} />
          </div>

          <div className="fighter-card" style={{ borderColor: '#f43f5e' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: '#fda4af' }}>{enemy.name}</strong>
              <span style={{ fontSize: 11.5 }}>
                ATK <strong>{Math.round(enemy.atk * (1 + enemy.chargeBonus))}</strong>
                {expectedEnemyShield > 0 && (
                  <span style={{ color: '#38bdf8' }}> / SHD {expectedEnemyShield}{enemy.shield === 0 ? '(予告)' : ''}</span>
                )}
              </span>
            </div>
            <div className="hp-bar">
              <div
                className="hp-fill-enemy"
                style={{ width: `${Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100))}%` }}
              />
            </div>
            <div style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>HP {enemy.hp} / {enemy.maxHp}</span>
              {enemy.outpostDebuffCount > 0 && (
                <span style={{ color: '#6ee7b7' }}>
                  前哨弱体×{enemy.outpostDebuffCount} (-{enemy.outpostDebuffCount * Math.round(ACTIVE_BALANCE.outpostDebuffRate * 100)}%)
                </span>
              )}
            </div>
            <StatusBadges statuses={enemy.statuses} />
          </div>
        </div>

        <div className="combat-term-hint">
          SHD=その手だけ軽減 / 毒=SHD無視固定ダメ / 脆弱=被ダメ{ACTIVE_BALANCE.vulnerableMult}x / 脱力=与ダメ{ACTIVE_BALANCE.weakenedMult}x
        </div>

        {subMode === 'MAIN' && (
          <div className="combat-cmd-grid">
            <button
              type="button"
              className="btn-danger"
              style={{ padding: '10px 12px', textAlign: 'left' }}
              onClick={() => onAction({ kind: 'ATTACK' })}
            >
              <div style={{ fontSize: 13.5 }}>1. 攻撃</div>
              <div style={{ fontSize: 10.5, opacity: 0.9 }}>
                予想 {estPlayerDmg} ダメージ{pCalcNote}
              </div>
            </button>
            <button
              type="button"
              className="btn-research"
              style={{ padding: '10px 12px', textAlign: 'left' }}
              onClick={() => onAction({ kind: 'DEFEND' })}
            >
              <div style={{ fontSize: 13.5 }}>2. 防御（溜め）</div>
              <div style={{ fontSize: 10.5, opacity: 0.9 }}>
                SHD+{defendGain} / 次手ATK+20%{intent.breaksShield ? '（※破盾に注意）' : ` / 被ダメ→${estEnemyAfterDefend}`}
              </div>
            </button>
            <button
              type="button"
              className="btn-gold"
              style={{ padding: '10px 12px', textAlign: 'left' }}
              disabled={readySkills.length === 0}
              onClick={() => setSubMode('SKILL')}
            >
              <div style={{ fontSize: 13.5 }}>3. スキル ({readySkills.length})</div>
              <div style={{ fontSize: 10.5, opacity: 0.9 }}>
                {readySkills.length > 0 ? 'MP不要・1戦1回/CT管理' : '使用可能なスキルなし'}
              </div>
            </button>
            <button
              type="button"
              style={{ padding: '10px 12px', textAlign: 'left' }}
              onClick={() => setSubMode('ITEM')}
            >
              <div style={{ fontSize: 13.5 }}>4. 道具・逃走</div>
              <div style={{ fontSize: 10.5, opacity: 0.9 }}>
                消耗品({combatItems.length}) / {player.charId === 'VARGAS' ? `撤退(${ACTIVE_BALANCE.vargasFleeGoldCost}G+追撃35%)` : '安全離脱'}
              </div>
            </button>
          </div>
        )}

        {subMode === 'SKILL' && (
          <div className="combat-submenu-wrap">
            <div className="combat-submenu-grid">
              {combat.playerSkills.map((sk) => {
                const disabled = sk.cooldown > 0 || (sk.oncePerCombat && sk.used);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    className="action-btn btn-gold"
                    disabled={disabled}
                    onClick={() => {
                      setSubMode('MAIN');
                      onAction({ kind: 'SKILL', skillId: sk.id });
                    }}
                  >
                    <div>
                      <strong>{sk.name}</strong>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{sk.description}</div>
                    </div>
                    <span style={{ fontSize: 10.5, flexShrink: 0 }}>
                      {sk.oncePerCombat ? (sk.used ? '使用済' : '1戦1回') : sk.cooldown > 0 ? `CT ${sk.cooldown}` : `CT ${sk.maxCooldown}`}
                    </span>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => setSubMode('MAIN')}>← 戻る</button>
          </div>
        )}

        {subMode === 'ITEM' && (
          <div className="combat-submenu-wrap">
            <div style={{ fontSize: 11, color: '#fde68a', padding: '1px 4px' }}>
              ※ 道具の使用は戦闘の<strong>1手を消費</strong>します（煙玉は即離脱）。
            </div>
            {combatItems.length === 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '3px 6px' }}>
                戦闘中に使用できる消耗品を持っていません。
              </div>
            )}
            {combatItems.length > 0 && (
              <div className="combat-submenu-grid">
                {combatItems.map((it) => (
                  <button
                    key={`${it.id}-${it.idx}`}
                    type="button"
                    className="action-btn btn-primary"
                    onClick={() => {
                      setSubMode('MAIN');
                      onAction({ kind: 'ITEM', itemIndex: it.idx });
                    }}
                  >
                    <div>
                      <strong>{it.def.name}</strong>
                      <div style={{ fontSize: 10.5 }}>{it.def.description}</div>
                    </div>
                    <span style={{ flexShrink: 0 }}>使う(1手)</span>
                  </button>
                ))}
              </div>
            )}
            <div className="combat-submenu-footer">
              <button
                type="button"
                className="btn-danger"
                style={{ flex: 1 }}
                onClick={() => {
                  setSubMode('MAIN');
                  onAction({ kind: 'FLEE' });
                }}
              >
                逃走して戦闘を終了
                {player.charId === 'VARGAS' ? `（不退転：${ACTIVE_BALANCE.vargasFleeGoldCost}G＋35%追撃）` : '（ペナルティなし）'}
              </button>
              <button type="button" onClick={() => setSubMode('MAIN')}>← 戻る</button>
            </div>
          </div>
        )}

        <div className="combat-log">
          {combat.log.slice(-8).map((line, i) => (
            <div
              key={i}
              style={{
                color:
                  line.tone === 'player'
                    ? '#6ee7b7'
                    : line.tone === 'enemy'
                      ? '#fda4af'
                      : 'var(--text-muted)',
              }}
            >
              [{line.turn}手目] {line.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
