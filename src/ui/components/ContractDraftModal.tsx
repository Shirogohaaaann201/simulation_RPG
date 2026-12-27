import React from 'react';
import { CONTRACTS, ERA_THEMES, ROUTE_META } from '../../engine/contentPools';
import type { ContractId, GameState, PlayerState } from '../../engine/types';

interface ContractDraftModalProps {
  state: GameState;
  player: PlayerState;
  onChoose: (contractId: ContractId) => void;
}

export const ContractDraftModal: React.FC<ContractDraftModalProps> = ({
  state,
  player,
  onChoose,
}) => {
  const ch = player.pendingContractChapter ?? state.chapter;
  const eraDef = state.activeEraTheme ? ERA_THEMES[state.activeEraTheme] : null;

  return (
    <div className="modal-backdrop">
      <div className="modal-box contract-modal">
        <div className="modal-header">
          <h2 style={{ color: '#fcd34d' }}>📜 第{ch}章 時代の契約ドラフト</h2>
          <span className="tag tag-buff">{ch === 2 ? '動乱期の契約' : '決戦期の契約'}</span>
        </div>

        {eraDef && (
          <div
            style={{
              background: 'rgba(167, 139, 250, 0.14)',
              border: '1px solid rgba(167, 139, 250, 0.5)',
              borderRadius: 8,
              padding: '8px 11px',
              marginBottom: 12,
              fontSize: 12,
            }}
          >
            <strong style={{ color: '#ddd6fe' }}>新時代テーマ【{eraDef.name}】</strong>：{eraDef.shortDesc}
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{eraDef.detailDesc}</div>
          </div>
        )}

        <p style={{ margin: '0 0 12px', color: 'var(--text-muted)', fontSize: 12 }}>
          ルールを曲げる大きな方針を1つ契約します（通常Lvアップとは別枠・確認画面で決定）。
        </p>

        <div className="choice-grid">
          {player.contractDraftChoices.map((cid) => {
            const def = CONTRACTS[cid];
            const routeLabel = def.routeHint === 'ALL' ? '汎用' : `${ROUTE_META[def.routeHint].shortName}向け`;
            const routeColor = def.routeHint === 'ALL' ? '#6ee7b7' : ROUTE_META[def.routeHint].color;
            return (
              <button
                key={cid}
                type="button"
                className="choice-card contract-card"
                style={{ borderColor: `${routeColor}88` }}
                onClick={() => onChoose(cid)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <span className="tag tag-buff">契約</span>
                  <span className="tag" style={{ borderColor: routeColor, color: routeColor }}>
                    {routeLabel}
                  </span>
                </div>
                <strong style={{ fontSize: 15, color: '#fef3c7' }}>{def.name}</strong>
                <div style={{ fontSize: 11.5, color: '#6ee7b7', lineHeight: 1.4 }}>
                  ▲ {def.merit}
                </div>
                <div style={{ fontSize: 11, color: '#fda4af', lineHeight: 1.4, marginTop: 'auto' }}>
                  ▼ 制約：{def.constraint}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
