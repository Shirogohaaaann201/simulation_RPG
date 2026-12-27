import React, { useEffect } from 'react';

export type CombatResultKind = 'VICTORY' | 'DRAW' | 'DEFEAT' | 'FLED';

export interface CombatResultSummary {
  outcome: CombatResultKind;
  enemyName: string;
  wasSweep: boolean;
  goldDelta: number;
  hpBefore: number;
  hpAfter: number;
  levelUpText?: string;
  rewardsText: string[];
}

interface CombatResultBannerProps {
  result: CombatResultSummary;
  onDismiss: () => void;
}

const META: Record<
  CombatResultKind,
  { badge: string; title: string; border: string; bg: string; color: string }
> = {
  VICTORY: {
    badge: 'WIN',
    title: '戦闘勝利！',
    border: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    color: '#6ee7b7',
  },
  DRAW: {
    badge: 'DRAW',
    title: '引分（押し返し）',
    border: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    color: '#fcd34d',
  },
  DEFEAT: {
    badge: 'LOSE',
    title: '敗北撤退',
    border: '#f43f5e',
    bg: 'rgba(244, 63, 94, 0.16)',
    color: '#fda4af',
  },
  FLED: {
    badge: 'FLEE',
    title: '戦闘離脱',
    border: '#64748b',
    bg: 'rgba(100, 116, 139, 0.18)',
    color: '#cbd5e1',
  },
};

export const CombatResultBanner: React.FC<CombatResultBannerProps> = ({
  result,
  onDismiss,
}) => {
  const m = META[result.outcome];
  const title = result.wasSweep ? '掃討勝利！' : m.title;
  const hpDelta = result.hpAfter - result.hpBefore;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <div
      className="combat-result-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onDismiss}
    >
      <div
        className="combat-result-card"
        style={{ borderColor: m.border }}
        onClick={onDismiss}
      >
        <div className="combat-result-head" style={{ background: m.bg }}>
          <span className="combat-result-badge" style={{ borderColor: m.border, color: m.color }}>
            {m.badge}
          </span>
          <strong style={{ color: m.color, fontSize: 16 }}>{title}</strong>
          <span className="combat-result-enemy">vs {result.enemyName}</span>
        </div>

        <div className="combat-result-stats">
          <div className="combat-result-chip">
            <span className="combat-result-chip-label">GOLD</span>
            <strong
              style={{
                color:
                  result.goldDelta > 0
                    ? '#fcd34d'
                    : result.goldDelta < 0
                      ? '#fda4af'
                      : 'var(--text-main)',
              }}
            >
              {result.goldDelta > 0 ? `+${result.goldDelta}G` : `${result.goldDelta}G`}
            </strong>
          </div>
          <div className="combat-result-chip">
            <span className="combat-result-chip-label">HP</span>
            <strong style={{ color: hpDelta < 0 ? '#fda4af' : '#6ee7b7' }}>
              {result.hpBefore} → {result.hpAfter}
            </strong>
          </div>
          {result.levelUpText && (
            <div className="combat-result-chip" style={{ borderColor: '#34d399' }}>
              <span className="combat-result-chip-label">LEVEL UP</span>
              <strong style={{ color: '#6ee7b7' }}>{result.levelUpText}</strong>
            </div>
          )}
        </div>

        {result.rewardsText.length > 0 && (
          <div className="combat-result-lines">
            {result.rewardsText.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}

        <div className="combat-result-tap">タップして盤面に戻る</div>
      </div>
    </div>
  );
};
