import React from 'react';
import { CHAR_META, CHAR_ORDER, ROUTE_META, ROUTE_ORDER } from '../../engine/contentPools';
import type { MetaRecords } from '../../platform/storage';

interface RecordsModalProps {
  meta: MetaRecords;
  onClose: () => void;
}

export const RecordsModal: React.FC<RecordsModalProps> = ({ meta, onClose }) => {
  const clearedCount = CHAR_ORDER.reduce(
    (sum, c) =>
      sum + ROUTE_ORDER.filter((r) => (meta.clears[`${c}:${r}`] ?? 0) > 0).length,
    0
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>クリア記録マトリクス（{clearedCount} / 16 制覇）</h2>
          <button type="button" onClick={onClose}>閉じる</button>
        </div>

        <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-muted)' }}>
          通算対戦：{meta.totalGamesPlayed}戦 / 勝利：{meta.totalWins}勝（ブラウザ自動保存・ローカル完結）
        </p>

        <table className="records-table">
          <thead>
            <tr>
              <th>キャラ＼ルート</th>
              {ROUTE_ORDER.map((r) => (
                <th key={r} style={{ color: ROUTE_META[r].color }}>
                  {ROUTE_META[r].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CHAR_ORDER.map((c) => {
              const cm = CHAR_META[c];
              return (
                <tr key={c}>
                  <td style={{ color: cm.color, fontWeight: 700 }}>{cm.name}</td>
                  {ROUTE_ORDER.map((r) => {
                    const key = `${c}:${r}`;
                    const count = meta.clears[key] ?? 0;
                    const bestR = meta.bestRounds[key];
                    return (
                      <td key={key} className={count > 0 ? 'record-cleared' : 'record-empty'}>
                        {count > 0 ? (
                          <div>
                            <div>★ {count}回</div>
                            {bestR && <div style={{ fontSize: 10 }}>最短 {bestR}R</div>}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
