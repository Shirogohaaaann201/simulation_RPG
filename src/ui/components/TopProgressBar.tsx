import React from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';
import { ERA_THEMES, ROUTE_META } from '../../engine/contentPools';
import type { AiSpeed, GameState } from '../../engine/types';

interface TopProgressBarProps {
  state: GameState;
  aiSpeed: AiSpeed;
  muted: boolean;
  confirmActions: boolean;
  onChangeSpeed: (s: AiSpeed) => void;
  onToggleMute: () => void;
  onToggleConfirm: () => void;
  onOpenRules: (tab?: 'RULES' | 'GLOSSARY') => void;
  onOpenRecords: () => void;
  onReturnTitle: () => void;
}

const CHAPTER_NAMES: Record<1 | 2 | 3, string> = {
  1: '開拓期',
  2: '動乱期',
  3: '決戦期',
};

export const TopProgressBar: React.FC<TopProgressBarProps> = ({
  state,
  aiSpeed,
  muted,
  confirmActions,
  onChangeSpeed,
  onToggleMute,
  onToggleConfirm,
  onOpenRules,
  onOpenRecords,
  onReturnTitle,
}) => {
  const eraDef = state.activeEraTheme ? ERA_THEMES[state.activeEraTheme] : null;
  const human = state.players.find((p) => p.isHuman);
  const viewerIsLilia = human?.charId === 'LILIA';

  const peekLabel =
    viewerIsLilia && state.chapter === 1
      ? `次章候補: ${ERA_THEMES[state.ch2ThemeCandidates[0]].name} / ${ERA_THEMES[state.ch2ThemeCandidates[1]].name}`
      : viewerIsLilia && state.chapter === 2
        ? `次章候補: ${ERA_THEMES[state.ch3ThemeCandidates[0]].name} / ${ERA_THEMES[state.ch3ThemeCandidates[1]].name}`
        : null;

  return (
    <header className="top-bar">
      <div className="top-round-box">
        <span className="chapter-pill">
          {state.chapter}章 {CHAPTER_NAMES[state.chapter]} ・ R{state.round}/{state.maxRounds}
        </span>
        {eraDef ? (
          <span className="era-pill" title={eraDef.detailDesc}>
            ★ {eraDef.name}：{eraDef.shortDesc}
          </span>
        ) : (
          <span className="era-pill" style={{ opacity: 0.8 }}>
            中央封印中（{state.roundsPerChapter * 2 + 1}R解放）
          </span>
        )}
        {peekLabel && (
          <span className="tag" style={{ borderColor: '#38bdf8', color: '#bae6fd' }} title="リリアの千里眼パッシブ">
            👁 {peekLabel}
          </span>
        )}
      </div>

      <div className="progress-strip">
        {state.players.map((p, idx) => {
          const best = ROUTE_META[p.progress.bestRoute];
          const isTurn = idx === state.activePlayerIndex && state.phase !== 'GAME_OVER';
          const isReach = p.progress.max >= ACTIVE_BALANCE.reachThreshold;
          const isNearReach = !isReach && p.progress.max >= 65;
          return (
            <div
              key={p.id}
              className={`p-meter ${isTurn ? 'active' : ''} ${isReach ? 'reach' : isNearReach ? 'near-reach' : ''}`}
              title={`武力:${p.progress.CONQUEST}% / 禁書:${p.progress.RESEARCH}% / 連邦:${p.progress.DIPLOMACY}% / 儀式:${p.progress.RITUAL}%`}
            >
              <div className="p-meter-row">
                <span className="p-meter-name">
                  <span
                    className="p-dot"
                    style={{ background: p.color }}
                  />
                  <span className="p-name-text">{p.name}</span>
                  {p.isHuman && <span className="p-badge-self">自</span>}
                  {isReach && <span className="p-badge-reach">リーチ</span>}
                  {isNearReach && <span className="p-badge-warn">注意</span>}
                </span>
                <span className="p-meter-val" style={{ color: best.color }}>
                  {best.shortName}{p.progress.max}%
                </span>
              </div>
              <div className="p-meter-bar">
                <div
                  className="p-meter-fill"
                  style={{ width: `${Math.min(100, p.progress.max)}%`, background: best.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="top-actions">
        <button
          type="button"
          className={aiSpeed === 'NORMAL' ? 'pill-btn active' : ''}
          onClick={() => onChangeSpeed('NORMAL')}
          title="AI速度：標準"
        >
          1x
        </button>
        <button
          type="button"
          className={aiSpeed === 'FAST' ? 'pill-btn active' : ''}
          onClick={() => onChangeSpeed('FAST')}
          title="AI速度：高速"
        >
          2x
        </button>
        <button
          type="button"
          className={aiSpeed === 'INSTANT' ? 'pill-btn active' : ''}
          onClick={() => onChangeSpeed('INSTANT')}
          title="AI速度：即時"
        >
          即時
        </button>
        <button
          type="button"
          className={confirmActions ? 'pill-btn active' : ''}
          onClick={onToggleConfirm}
          title="誤操作防止の実行確認モーダル ON/OFF"
        >
          確認:{confirmActions ? 'ON' : 'OFF'}
        </button>
        <button type="button" onClick={onToggleMute} title="効果音 ON/OFF">
          {muted ? '🔇' : '🔊'}
        </button>
        <button type="button" onClick={() => onOpenRules('GLOSSARY')}>用語</button>
        <button type="button" onClick={() => onOpenRules('RULES')}>ルール</button>
        <button type="button" onClick={onOpenRecords}>記録</button>
        <button type="button" onClick={onReturnTitle}>タイトル</button>
      </div>
    </header>
  );
};
