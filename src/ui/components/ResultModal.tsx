import React from 'react';
import { CHAR_META, ROUTE_META } from '../../engine/contentPools';
import type { GameState } from '../../engine/types';

interface ResultModalProps {
  state: GameState;
  onPlayAgain: () => void;
  onOpenRecords: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  state,
  onPlayAgain,
  onOpenRecords,
}) => {
  if (!state.winner) return null;
  const w = state.winner;
  const wp = state.players[w.playerId];
  const rm = ROUTE_META[w.route];
  const cm = CHAR_META[w.charId];
  const humanWon = wp.isHuman;

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 560, borderColor: rm.color }}>
        <div className="modal-header">
          <h2 style={{ color: humanWon ? '#6ee7b7' : '#fda4af' }}>
            {humanWon ? '🏆 勝利！' : '決着 — ライバル勝利'}
          </h2>
          <span className="tag" style={{ borderColor: rm.color, color: rm.color }}>
            R{w.round} / {w.isNaturalVictory ? '自然勝利' : '判定勝利'}
          </span>
        </div>

        <div
          style={{
            background: '#0d1526',
            border: `1.5px solid ${rm.color}`,
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: cm.color }}>
            {wp.name} — {rm.name}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            決着要因：{w.tiebreakReason}
          </div>
        </div>

        <table className="records-table" style={{ marginBottom: 14 }}>
          <thead>
            <tr>
              <th>キャラ</th>
              <th>Lv / G</th>
              <th>武力</th>
              <th>禁書</th>
              <th>連邦</th>
              <th>儀式</th>
            </tr>
          </thead>
          <tbody>
            {state.players.map((p) => (
              <tr key={p.id} className={p.id === w.playerId ? 'record-cleared' : ''}>
                <td style={{ color: p.color, fontWeight: 700 }}>{p.name}{p.isHuman ? '(自)' : ''}</td>
                <td>Lv.{p.level} / {p.gold}G</td>
                <td>{p.progress.CONQUEST}%</td>
                <td>{p.progress.RESEARCH}%</td>
                <td>{p.progress.DIPLOMACY}%</td>
                <td>{p.progress.RITUAL}%</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onOpenRecords}>16マス記録を見る</button>
          <button type="button" className="btn-primary" onClick={onPlayAgain}>
            タイトルへ戻る
          </button>
        </div>
      </div>
    </div>
  );
};
