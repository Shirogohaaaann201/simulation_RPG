import React, { useState } from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';
import { ERA_THEMES, ROUTE_META } from '../../engine/contentPools';
import { countPlayerCities } from '../../engine/progress';
import type { AiSpeed, GameState } from '../../engine/types';
import type { ConfirmMode } from '../../platform/storage';

interface TopProgressBarProps {
  state: GameState;
  aiSpeed: AiSpeed;
  muted: boolean;
  confirmMode: ConfirmMode;
  onChangeSpeed: (s: AiSpeed) => void;
  onToggleMute: () => void;
  onCycleConfirmMode: () => void;
  onOpenRules: (tab?: 'RULES' | 'GLOSSARY') => void;
  onOpenRecords: () => void;
  onReturnTitle: () => void;
}

const CHAPTER_NAMES: Record<1 | 2 | 3, string> = {
  1: '開拓期',
  2: '動乱期',
  3: '決戦期',
};

const CONFIRM_LABEL: Record<ConfirmMode, string> = {
  ALL: '全部',
  IMPORTANT: '重要',
  OFF: 'OFF',
};

export const TopProgressBar: React.FC<TopProgressBarProps> = ({
  state,
  aiSpeed,
  muted,
  confirmMode,
  onChangeSpeed,
  onToggleMute,
  onCycleConfirmMode,
  onOpenRules,
  onOpenRecords,
  onReturnTitle,
}) => {
  const [inspectPlayerId, setInspectPlayerId] = useState<number | null>(null);
  const eraDef = state.activeEraTheme ? ERA_THEMES[state.activeEraTheme] : null;
  const human = state.players.find((p) => p.isHuman);
  const viewerIsLilia = human?.charId === 'LILIA';

  const peekLabel =
    viewerIsLilia && state.chapter === 1
      ? `次章候補: ${ERA_THEMES[state.ch2ThemeCandidates[0]].name} / ${ERA_THEMES[state.ch2ThemeCandidates[1]].name}`
      : viewerIsLilia && state.chapter === 2
        ? `次章候補: ${ERA_THEMES[state.ch3ThemeCandidates[0]].name} / ${ERA_THEMES[state.ch3ThemeCandidates[1]].name}`
        : null;

  const inspected = inspectPlayerId !== null ? state.players[inspectPlayerId] : null;
  const inspectedCities = inspected ? countPlayerCities(state, inspected.id) : null;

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
            <button
              key={p.id}
              type="button"
              className={`p-meter ${isTurn ? 'active' : ''} ${isReach ? 'reach' : isNearReach ? 'near-reach' : ''}`}
              style={{ textAlign: 'left', width: '100%' }}
              onClick={() => setInspectPlayerId(inspectPlayerId === p.id ? null : p.id)}
              title="タップで4ルートの進捗内訳を表示"
            >
              <div className="p-meter-row">
                <span className="p-meter-name">
                  <span className="p-dot" style={{ background: p.color }} />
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
            </button>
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
          className={confirmMode !== 'OFF' ? 'pill-btn active' : ''}
          onClick={onCycleConfirmMode}
          title="実行確認モーダル切替（全部 → 重要のみ → OFF）"
        >
          確認:{CONFIRM_LABEL[confirmMode]}
        </button>
        <button type="button" onClick={onToggleMute} title="効果音 ON/OFF">
          {muted ? '🔇' : '🔊'}
        </button>
        <button type="button" onClick={() => onOpenRules('GLOSSARY')}>用語</button>
        <button type="button" onClick={() => onOpenRules('RULES')}>ルール</button>
        <button type="button" onClick={onOpenRecords}>記録</button>
        <button type="button" onClick={onReturnTitle}>タイトル</button>
      </div>

      {inspected && inspectedCities && (
        <div className="modal-backdrop" onClick={() => setInspectPlayerId(null)}>
          <div className="modal-box" style={{ maxWidth: 380, borderColor: inspected.color }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 8 }}>
              <h2 style={{ color: inspected.color, fontSize: 15.5 }}>
                {inspected.name} の進捗内訳 {inspected.isHuman ? '(あなた)' : '(AI)'}
              </h2>
              <button type="button" style={{ padding: '3px 8px' }} onClick={() => setInspectPlayerId(null)}>閉じる</button>
            </div>
            <div className="confirm-details">
              <div className="confirm-detail-row">
                <span className="confirm-detail-label">基本</span>
                <strong className="confirm-detail-value">Lv.{inspected.level}/{ACTIVE_BALANCE.maxLevel} ・ {inspected.gold}G</strong>
              </div>
              <div className="confirm-detail-row">
                <span className="confirm-detail-label" style={{ color: '#f43f5e' }}>武力制覇</span>
                <strong className="confirm-detail-value">
                  {inspected.progress.CONQUEST}%（Lv{inspected.level} / 前哨{inspected.outpostsDefeated}）
                </strong>
              </div>
              <div className="confirm-detail-row">
                <span className="confirm-detail-label" style={{ color: '#38bdf8' }}>禁書解読</span>
                <strong className="confirm-detail-value">
                  {inspected.progress.RESEARCH}%（{inspected.researchPoints}/{ACTIVE_BALANCE.researchTargetPoints}pt）
                </strong>
              </div>
              <div className="confirm-detail-row">
                <span className="confirm-detail-label" style={{ color: '#f59e0b' }}>連邦盟主</span>
                <strong className="confirm-detail-value">
                  {inspected.progress.DIPLOMACY}%（Lv2:{inspectedCities.lv2}/4・Lv1:{inspectedCities.lv1}・ロック:{inspectedCities.locked}）
                </strong>
              </div>
              <div className="confirm-detail-row">
                <span className="confirm-detail-label" style={{ color: '#a78bfa' }}>星霊儀式</span>
                <strong className="confirm-detail-value">
                  {inspected.progress.RITUAL}%（聖印{inspected.seals}/{ACTIVE_BALANCE.ritualSealsRequired}{inspected.ritualChanted ? '・詠唱済' : ''}）
                </strong>
              </div>
              <div className="confirm-detail-row">
                <span className="confirm-detail-label">状態</span>
                <strong className="confirm-detail-value">
                  {inspected.sabotageImmune ? '妨害免疫中' : '妨害可'}
                  {inspected.ultCharged ? ' / 奥義準備済' : ''}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
