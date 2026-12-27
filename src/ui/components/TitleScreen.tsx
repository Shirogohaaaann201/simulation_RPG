import React, { useState } from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';
import { CHAR_META, CHAR_ORDER, ROUTE_META } from '../../engine/contentPools';
import type { CharId, GameState } from '../../engine/types';
import type { MetaRecords } from '../../platform/storage';

interface TitleScreenProps {
  savedRun: GameState | null;
  meta: MetaRecords;
  onStartNew: (charId: CharId, maxRounds: 12 | 18, seed: number) => void;
  onContinue: () => void;
  onOpenRecords: () => void;
  onOpenRules: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedRun,
  meta,
  onStartNew,
  onContinue,
  onOpenRecords,
  onOpenRules,
}) => {
  const [selectedChar, setSelectedChar] = useState<CharId>('VARGAS');
  const [maxRounds, setMaxRounds] = useState<12 | 18>(18);
  const [seedInput, setSeedInput] = useState<string>(() =>
    String(Math.floor(Date.now() % 99999) + 1)
  );

  const clearedCount = Object.values(meta.clears).filter((v) => v > 0).length;

  const handleStart = () => {
    const parsed = parseInt(seedInput, 10);
    const seed = Number.isFinite(parsed) && parsed > 0 ? parsed : 12345;
    onStartNew(selectedChar, maxRounds, seed);
  };

  const handleRandomSeed = () => {
    setSeedInput(String(Math.floor(Math.random() * 899999) + 100000));
  };

  return (
    <div className="title-screen">
      <div className="title-hero">
        <div className="title-badge">SOLO STRATEGY RPG ・ {ACTIVE_BALANCE.label}</div>
        <h1>四覇の星図</h1>
        <p className="title-sub">
          武力・禁書・連邦・星霊の<strong>4つの勝利条件</strong>が交錯する1人専用ヘックス戦略RPG。
          37ヘックスの盤面を駆け、契約とスキルを選び取り、ライバルAI 3体を出し抜け。
        </p>
      </div>

      <div className="title-panel">
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, fontWeight: 700 }}>
          キャラクターを選択（どのキャラでも全4勝利ルートに挑戦可能）
        </div>
        <div className="char-grid">
          {CHAR_ORDER.map((cid) => {
            const m = CHAR_META[cid];
            const b = ACTIVE_BALANCE.chars[cid];
            const rec = ROUTE_META[m.recommendedRoute];
            const isSel = selectedChar === cid;
            return (
              <button
                key={cid}
                type="button"
                className={`char-card ${isSel ? 'selected' : ''}`}
                style={{ color: isSel ? m.color : 'var(--text-main)', borderColor: isSel ? m.color : undefined }}
                onClick={() => setSelectedChar(cid)}
              >
                <div className="char-card-head">
                  <span className="char-avatar" style={{ background: m.color }}>
                    {m.shortGlyph}
                  </span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-main)' }}>{m.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {m.title} ・ <span style={{ color: rec.color }}>得意:{rec.shortName}</span>
                    </div>
                  </div>
                </div>
                <div className="char-stats">
                  <span>HP {b.hp}</span>
                  <span>ATK {b.atk}</span>
                  <span>G {b.gold}</span>
                  <span>移動 {b.move}</span>
                </div>
                <div className="char-desc">
                  <strong style={{ color: '#e2e8f0' }}>長所：</strong>{m.passiveName} — {m.passiveDesc}
                </div>
                <div className="char-desc">
                  <strong style={{ color: '#fda4af' }}>弱点：</strong>{m.weaknessDesc}
                </div>
                <div className="char-desc">
                  <strong style={{ color: '#fde68a' }}>奥義(3章)：</strong>{m.ultName}
                </div>
              </button>
            );
          })}
        </div>

        <div className="title-controls">
          <div className="control-group">
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>規模：</span>
            <button
              type="button"
              className={`pill-btn ${maxRounds === 18 ? 'active' : ''}`}
              onClick={() => setMaxRounds(18)}
            >
              18R（本命・各6R）
            </button>
            <button
              type="button"
              className={`pill-btn ${maxRounds === 12 ? 'active' : ''}`}
              onClick={() => setMaxRounds(12)}
            >
              12R（短縮・各4R）
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 4 }}>Seed：</span>
            <input
              className="seed-input"
              type="number"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              min={1}
              aria-label="シード値"
            />
            <button type="button" onClick={handleRandomSeed}>🎲</button>
          </div>

          <div className="control-group">
            <button type="button" onClick={onOpenRules}>ルール説明</button>
            <button type="button" onClick={onOpenRecords}>
              戦績 {clearedCount}/16
            </button>
            {savedRun && (() => {
              const savedHuman = savedRun.players.find((p) => p.isHuman);
              const hName = savedHuman ? savedHuman.name : '観戦';
              return (
                <button type="button" className="btn-gold" onClick={onContinue}>
                  続きから再開 ({hName} / R{savedRun.round}/{savedRun.maxRounds} / #{savedRun.seed})
                </button>
              );
            })()}
            <button type="button" className="btn-primary" style={{ padding: '8px 18px', fontSize: 13.5 }} onClick={handleStart}>
              ゲーム開始
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
