import React from 'react';
import { SKILL_POOL } from '../../engine/contentPools';
import type { PlayerState, SkillId } from '../../engine/types';

interface LevelDraftModalProps {
  player: PlayerState;
  onChoose: (skillId: SkillId) => void;
}

const TAG_LABELS: Record<string, string> = {
  COMBAT: '戦闘',
  ECON: '経済',
  RESEARCH: '禁書',
  MOVE: '機動',
  RITUAL: '儀式',
};

export const LevelDraftModal: React.FC<LevelDraftModalProps> = ({ player, onChoose }) => {
  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ borderColor: '#10b981' }}>
        <div className="modal-header">
          <h2 style={{ color: '#6ee7b7' }}>✨ レベルアップ！ (Lv.{player.level})</h2>
          <span className="tag" style={{ borderColor: '#10b981', color: '#6ee7b7' }}>
            残り選択: {player.pendingLevelDrafts}
          </span>
        </div>
        <p style={{ margin: '0 0 12px', color: 'var(--text-muted)', fontSize: 12.5 }}>
          新しい技またはパッシブを1つ習得してください。
        </p>

        <div className="choice-grid">
          {player.levelDraftChoices.map((sid) => {
            const def = SKILL_POOL[sid];
            return (
              <button
                key={sid}
                type="button"
                className="choice-card"
                onClick={() => onChoose(sid)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="tag">{def.kind === 'ACTIVE' ? '技(ACTIVE)' : '常時(PASSIVE)'}</span>
                  <span className="tag">{TAG_LABELS[def.tag] ?? def.tag}</span>
                </div>
                <strong style={{ fontSize: 14.5, color: '#f8fafc' }}>{def.name}</strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45, fontWeight: 400 }}>
                  {def.description}
                </div>
                {def.kind === 'ACTIVE' && (
                  <div style={{ fontSize: 10.5, color: '#fde68a', marginTop: 'auto' }}>
                    {def.oncePerCombat ? '1戦闘1回' : `クールタイム ${def.maxCooldown}手`}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
