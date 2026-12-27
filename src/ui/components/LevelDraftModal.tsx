import React from 'react';
import { ROUTE_META, SKILL_POOL } from '../../engine/contentPools';
import type { PlayerState, SkillId, VictoryRoute } from '../../engine/types';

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

const SKILL_ROUTE_HINT: Record<string, { label: string; color: string }> = {
  SK_POISON_BLADE: { label: '武力/儀式向け', color: ROUTE_META.CONQUEST.color },
  SK_WEAKEN_STRIKE: { label: '武力/儀式向け', color: ROUTE_META.CONQUEST.color },
  SK_SHIELD_PIERCE: { label: '武力向け', color: ROUTE_META.CONQUEST.color },
  SK_HEAVY_RUSH: { label: '武力向け', color: ROUTE_META.CONQUEST.color },
  SK_BATTLE_MEND: { label: '武力/汎用', color: ROUTE_META.CONQUEST.color },
  SK_IRON_WALL: { label: '武力/汎用', color: ROUTE_META.CONQUEST.color },
  SK_SCHOLAR_INVEST: { label: '禁書＋連邦', color: ROUTE_META.RESEARCH.color },
  SK_LIBRARY_MASTER: { label: '禁書向け', color: ROUTE_META.RESEARCH.color },
  SK_SWIFT_STEP: { label: '全ルート向け', color: '#6ee7b7' },
  SK_MERC_CAPTAIN: { label: '連邦/汎用', color: ROUTE_META.DIPLOMACY.color },
  SK_ALTAR_BLESS: { label: '儀式向け', color: ROUTE_META.RITUAL.color },
  SK_WAR_SPOILS: { label: '連邦/武力向け', color: ROUTE_META.DIPLOMACY.color },
};

function getRouteBadgeColor(tag: string): string {
  const map: Record<string, VictoryRoute> = {
    COMBAT: 'CONQUEST',
    RESEARCH: 'RESEARCH',
    ECON: 'DIPLOMACY',
    RITUAL: 'RITUAL',
  };
  const r = map[tag];
  return r ? ROUTE_META[r].color : '#6ee7b7';
}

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
          新しい技または常時パッシブを1つ習得してください（確認画面で決定）。
        </p>

        <div className="choice-grid">
          {player.levelDraftChoices.map((sid) => {
            const def = SKILL_POOL[sid];
            const routeHint = SKILL_ROUTE_HINT[sid] ?? {
              label: TAG_LABELS[def.tag] ?? def.tag,
              color: getRouteBadgeColor(def.tag),
            };
            return (
              <button
                key={sid}
                type="button"
                className="choice-card"
                style={{ borderColor: `${routeHint.color}66` }}
                onClick={() => onChoose(sid)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  <span className="tag">{def.kind === 'ACTIVE' ? '技(戦闘)' : '常時効果'}</span>
                  <span
                    className="tag"
                    style={{ borderColor: routeHint.color, color: routeHint.color }}
                  >
                    {routeHint.label}
                  </span>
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
