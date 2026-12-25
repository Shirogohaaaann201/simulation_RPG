import React, { useState } from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';
import { CONSUMABLE_POOL } from '../../engine/contentPools';
import type { CombatCommandAction, CombatState, PlayerState, StatusEffects } from '../../engine/types';

interface CombatModalProps {
  combat: CombatState;
  player: PlayerState;
  onAction: (action: CombatCommandAction) => void;
}

const StatusBadges: React.FC<{ statuses: StatusEffects }> = ({ statuses }) => {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minHeight: 18 }}>
      {statuses.poison > 0 && <span className="tag tag-poison">毒:{statuses.poison}</span>}
      {statuses.vulnerable > 0 && <span className="tag tag-vuln">脆弱({statuses.vulnerable}T)</span>}
      {statuses.weakened > 0 && <span className="tag tag-weak">脱力({statuses.weakened}T)</span>}
    </div>
  );
};

export const CombatModal: React.FC<CombatModalProps> = ({ combat, player, onAction }) => {
  const [subMode, setSubMode] = useState<'MAIN' | 'SKILL' | 'ITEM'>('MAIN');
  const enemy = combat.enemy;
  const intent = enemy.intents[Math.min(combat.turn - 1, enemy.intents.length - 1)];
  const estEnemyDmg = Math.round(intent.baseDamage * (1 + enemy.chargeBonus));

  const readySkills = combat.playerSkills.filter((s) => s.cooldown === 0 && !(s.oncePerCombat && s.used));
  const combatItems = player.consumables
    .map((id, idx) => ({ id, idx, def: CONSUMABLE_POOL[id] }))
    .filter((x) => x.def.usableInCombat);

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ borderColor: '#f43f5e' }}>
        <div className="modal-header">
          <h2>⚔ 3手ミニ戦術バトル — 第 {combat.turn} / {combat.maxTurns} 手</h2>
          <span className="tag" style={{ borderColor: '#fbbf24', color: '#fde68a' }}>
            報酬 {enemy.goldReward}G
          </span>
        </div>

        <div className="intent-box">
          <span>
            <strong style={{ color: '#fda4af' }}>敵の次手予告：</strong>
            {intent.label}
          </span>
          <span style={{ fontWeight: 700, color: '#fecdd3' }}>
            基礎 {estEnemyDmg}ダメ
            {intent.shieldGain > 0 ? ` / SHD+${intent.shieldGain}` : ''}
            {intent.breaksShield ? ' / 破盾' : ''}
          </span>
        </div>

        <div className="combat-arena">
          <div className="fighter-card" style={{ borderColor: player.color }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: player.color }}>{player.name}</strong>
              <span style={{ fontSize: 11.5 }}>
                ATK <strong>{Math.round(combat.playerAtk * (1 + combat.playerChargeBonus))}</strong>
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
                {enemy.shield > 0 && <span style={{ color: '#38bdf8' }}> / SHD {enemy.shield}</span>}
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
                <span style={{ color: '#6ee7b7' }}>前哨弱体×{enemy.outpostDebuffCount}</span>
              )}
            </div>
            <StatusBadges statuses={enemy.statuses} />
          </div>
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
              <div style={{ fontSize: 10.5, opacity: 0.85 }}>
                {Math.round(combat.playerAtk * (1 + combat.playerChargeBonus))} ダメージ
              </div>
            </button>
            <button
              type="button"
              className="btn-research"
              style={{ padding: '10px 12px', textAlign: 'left' }}
              onClick={() => onAction({ kind: 'DEFEND' })}
            >
              <div style={{ fontSize: 13.5 }}>2. 防御（溜め）</div>
              <div style={{ fontSize: 10.5, opacity: 0.85 }}>
                SHD+{Math.floor(combat.playerAtk * ACTIVE_BALANCE.defendShieldRatio)} / 次手ATK+20%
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
              <div style={{ fontSize: 10.5, opacity: 0.85 }}>
                MP不要・1戦1回/CT管理
              </div>
            </button>
            <button
              type="button"
              style={{ padding: '10px 12px', textAlign: 'left' }}
              onClick={() => setSubMode('ITEM')}
            >
              <div style={{ fontSize: 13.5 }}>4. 道具・逃走</div>
              <div style={{ fontSize: 10.5, opacity: 0.85 }}>
                消耗品({combatItems.length}) / {player.charId === 'VARGAS' ? '撤退(10G+追撃35%)' : '安全離脱'}
              </div>
            </button>
          </div>
        )}

        {subMode === 'SKILL' && (
          <div style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                  <span style={{ fontSize: 10.5 }}>
                    {sk.oncePerCombat ? (sk.used ? '使用済' : '1戦1回') : sk.cooldown > 0 ? `CT ${sk.cooldown}` : `CT ${sk.maxCooldown}`}
                  </span>
                </button>
              );
            })}
            <button type="button" onClick={() => setSubMode('MAIN')}>← 戻る</button>
          </div>
        )}

        {subMode === 'ITEM' && (
          <div style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                <span>使う</span>
              </button>
            ))}
            <button
              type="button"
              className="btn-danger"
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
