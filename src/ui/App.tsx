import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeAllAiPreviews, getNextAiCommand } from '../engine/ai';
import { ACTIVE_BALANCE } from '../engine/balanceConfig';
import {
  applyCommand,
  createInitialState,
  getPlayerEffectiveMove,
  getPlayerForestFree,
} from '../engine/engine';
import { computeReachable, isTileSealed, shortestPathCost } from '../engine/hex';
import type { AiSpeed, CharId, EngineEvent, GameCommand, GameState } from '../engine/types';
import { soundEngine } from '../platform/audio';
import {
  clearCurrentRun,
  loadCurrentRun,
  loadMetaRecords,
  recordGameOutcome,
  saveCurrentRun,
  saveMetaRecords,
  type ConfirmMode,
  type LogFilterMode,
  type MetaRecords,
} from '../platform/storage';
import { CombatModal } from './components/CombatModal';
import { CombatResultBanner, type CombatResultSummary } from './components/CombatResultBanner';
import { ConfirmModal, type ConfirmSpec } from './components/ConfirmModal';
import { ContractDraftModal } from './components/ContractDraftModal';
import { HexBoardSvg } from './components/HexBoardSvg';
import { LevelDraftModal } from './components/LevelDraftModal';
import { RecordsModal } from './components/RecordsModal';
import { ResultModal } from './components/ResultModal';
import { RulesModal } from './components/RulesModal';
import { SidePanel } from './components/SidePanel';
import { TitleScreen } from './components/TitleScreen';
import { TopProgressBar } from './components/TopProgressBar';
import { getTileDisplayName } from '../engine/hex';
import { buildConfirmForCommand, shouldConfirmCommand } from './confirmBuilder';

function playEventsSound(events: EngineEvent[], humanWon?: boolean): void {
  for (const ev of events) {
    switch (ev.kind) {
      case 'MOVE':
        soundEngine.move();
        break;
      case 'COIN':
        soundEngine.coin();
        break;
      case 'COMBAT_HIT':
        soundEngine.hit();
        break;
      case 'COMBAT_WIN':
        soundEngine.coin();
        break;
      case 'COMBAT_LOSE':
        soundEngine.defeat();
        break;
      case 'SABOTAGE':
        soundEngine.sabotage();
        break;
      case 'LEVEL_UP':
        soundEngine.levelUp();
        break;
      case 'REACH':
        soundEngine.reach();
        break;
      case 'CHAPTER_CHANGE':
        soundEngine.chapter();
        break;
      case 'VICTORY':
        if (humanWon === false) soundEngine.defeat();
        else soundEngine.victory();
        break;
      default:
        break;
    }
  }
}

export const App: React.FC = () => {
  const [meta, setMeta] = useState<MetaRecords>(() => {
    const loaded = loadMetaRecords();
    soundEngine.setMuted(loaded.muted);
    return loaded;
  });
  const [savedRun, setSavedRun] = useState<GameState | null>(() => loadCurrentRun());
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedTileKey, setSelectedTileKey] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    spec: ConfirmSpec;
    previewMovePath?: string[];
  } | null>(null);
  const [showRecords, setShowRecords] = useState(false);
  const [rulesTab, setRulesTab] = useState<'RULES' | 'GLOSSARY' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [combatResult, setCombatResult] = useState<CombatResultSummary | null>(null);
  const [dismissedRotateTip, setDismissedRotateTip] = useState(false);
  const recordedGameSeedRef = useRef<number | null>(null);
  const gameStateRef = useRef<GameState | null>(null);
  gameStateRef.current = gameState;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const executeCommand = useCallback(
    (cmd: GameCommand) => {
      soundEngine.unlock();
      const prev = gameStateRef.current;
      if (!prev) return;
      const res = applyCommand(prev, cmd);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }

      const humanWon =
        res.nextState.winner && res.nextState.players[res.nextState.winner.playerId]?.isHuman;
      playEventsSound(res.events, res.nextState.phase === 'GAME_OVER' ? Boolean(humanWon) : undefined);

      // Capture combat result summary for UI feedback banner (engine unchanged)
      const prevActive = prev.players[prev.activePlayerIndex];
      const combatEndedByAction =
        prev.phase === 'COMBAT' &&
        prev.activeCombat !== null &&
        res.nextState.phase !== 'COMBAT' &&
        Boolean(prev.players[prev.activeCombat.playerId]?.isHuman);
      const combatEndedBySweep = cmd.type === 'SWEEP_COMBAT' && Boolean(prevActive?.isHuman);

      if ((combatEndedByAction || combatEndedBySweep) && res.nextState.phase !== 'GAME_OVER') {
        const actorId = combatEndedByAction ? prev.activeCombat!.playerId : prevActive.id;
        const beforeP = prev.players[actorId];
        const afterP = res.nextState.players[actorId];
        const newLogs = res.nextState.log.slice(prev.log.length);

        let outcome: CombatResultSummary['outcome'] = 'DRAW';
        if (res.events.some((e) => e.kind === 'COMBAT_WIN') || combatEndedBySweep) {
          outcome = 'VICTORY';
        } else if (res.events.some((e) => e.kind === 'COMBAT_LOSE')) {
          outcome = 'DEFEAT';
        } else if (newLogs.some((l) => l.text.includes('離脱'))) {
          outcome = 'FLED';
        } else if (newLogs.some((l) => l.text.includes('引き分け'))) {
          outcome = 'DRAW';
        }

        const enemyName = combatEndedByAction
          ? prev.activeCombat!.enemy.name
          : getTileDisplayName(prev.tiles[beforeP.posKey]);
        const rewardsText = newLogs
          .filter((l) => l.category === 'COMBAT' || l.category === 'ACTION' || l.category === 'SYSTEM')
          .map((l) => l.text)
          .slice(-3);

        setCombatResult({
          outcome,
          enemyName,
          wasSweep: combatEndedBySweep,
          goldDelta: afterP.gold - beforeP.gold,
          hpBefore: beforeP.hp,
          hpAfter: afterP.hp,
          levelUpText:
            afterP.level > beforeP.level ? `Lv.${beforeP.level} → Lv.${afterP.level}` : undefined,
          rewardsText,
        });
      }

      if (res.nextState.phase === 'GAME_OVER') {
        clearCurrentRun();
        setSavedRun(null);
      } else {
        saveCurrentRun(res.nextState);
        setSavedRun(res.nextState);
      }
      gameStateRef.current = res.nextState;
      setGameState(res.nextState);
    },
    [showToast]
  );

  const requestHumanCommand = useCallback(
    (cmd: GameCommand) => {
      soundEngine.unlock();
      if (!gameState) return;
      const humanPlayer = gameState.players.find((p) => p.isHuman);
      if (!humanPlayer || !shouldConfirmCommand(meta.confirmMode, cmd)) {
        executeCommand(cmd);
        return;
      }
      const built = buildConfirmForCommand(gameState, humanPlayer, cmd);
      if (!built) {
        executeCommand(cmd);
        return;
      }
      soundEngine.click();
      setPendingConfirm({
        spec: {
          ...built.spec,
          onConfirm: () => {
            setPendingConfirm(null);
            executeCommand(cmd);
          },
        },
        previewMovePath: built.previewMovePath,
      });
    },
    [gameState, meta.confirmMode, executeCommand]
  );

  // Record meta victory matrix once per finished run
  useEffect(() => {
    if (!gameState || gameState.phase !== 'GAME_OVER' || !gameState.winner) return;
    if (recordedGameSeedRef.current === gameState.seed) return;
    recordedGameSeedRef.current = gameState.seed;

    const human = gameState.players.find((p) => p.isHuman);
    if (!human) return;
    const humanWon = gameState.winner.playerId === human.id;
    setMeta((prev) =>
      recordGameOutcome(prev, humanWon, human.charId, gameState.winner!.route, gameState.winner!.round)
    );
  }, [gameState]);

  // Automatic AI turn stepping loop
  useEffect(() => {
    if (!gameState || gameState.phase === 'GAME_OVER') return;
    const active = gameState.players[gameState.activePlayerIndex];
    if (!active || active.isHuman) return;

    const delayMs =
      meta.aiSpeed === 'INSTANT' ? 18 : meta.aiSpeed === 'FAST' ? 110 : 320;

    const timer = window.setTimeout(() => {
      if (meta.aiSpeed === 'INSTANT') {
        setGameState((prev) => {
          if (!prev || prev.phase === 'GAME_OVER') return prev;
          let cur = prev;
          let guard = 0;
          const allEvents: EngineEvent[] = [];
          while (
            cur.phase !== 'GAME_OVER' &&
            !cur.players[cur.activePlayerIndex].isHuman &&
            guard < 60
          ) {
            guard++;
            const cmd = getNextAiCommand(cur, ACTIVE_BALANCE);
            const res = applyCommand(cur, cmd);
            if (!res.ok) {
              const fb = applyCommand(cur, { type: 'END_TURN' });
              cur = fb.nextState;
              break;
            }
            cur = res.nextState;
            allEvents.push(...res.events);
          }
          const major = allEvents.filter(
            (e) => e.kind === 'REACH' || e.kind === 'CHAPTER_CHANGE' || e.kind === 'VICTORY'
          );
          const humanWon =
            cur.winner && cur.players[cur.winner.playerId]?.isHuman;
          playEventsSound(major, cur.phase === 'GAME_OVER' ? Boolean(humanWon) : undefined);
          if (cur.phase === 'GAME_OVER') {
            clearCurrentRun();
            setSavedRun(null);
          } else {
            saveCurrentRun(cur);
            setSavedRun(cur);
          }
          gameStateRef.current = cur;
          return cur;
        });
      } else {
        const cmd = getNextAiCommand(gameState, ACTIVE_BALANCE);
        executeCommand(cmd);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [gameState, meta.aiSpeed, executeCommand]);

  const handleStartNew = (charId: CharId, maxRounds: 12 | 18, seed: number) => {
    soundEngine.unlock();
    soundEngine.click();
    recordedGameSeedRef.current = null;
    setPendingConfirm(null);
    setCombatResult(null);
    const init = createInitialState({
      seed,
      maxRounds,
      humanCharId: charId,
      shuffleSeats: false,
    });
    saveCurrentRun(init);
    setSavedRun(init);
    setGameState(init);
    setSelectedTileKey(init.players.find((p) => p.isHuman)?.posKey ?? null);
  };

  const handleContinue = () => {
    soundEngine.unlock();
    soundEngine.click();
    const loaded = loadCurrentRun();
    if (loaded) {
      recordedGameSeedRef.current = null;
      setPendingConfirm(null);
      setCombatResult(null);
      setGameState(loaded);
      setSelectedTileKey(loaded.players.find((p) => p.isHuman)?.posKey ?? null);
    }
  };

  const handleChangeSpeed = (aiSpeed: AiSpeed) => {
    soundEngine.click();
    setMeta((prev) => {
      const next = { ...prev, aiSpeed };
      saveMetaRecords(next);
      return next;
    });
  };

  const handleToggleMute = () => {
    soundEngine.unlock();
    setMeta((prev) => {
      const next = { ...prev, muted: !prev.muted };
      soundEngine.setMuted(next.muted);
      saveMetaRecords(next);
      return next;
    });
  };

  const handleCycleConfirmMode = () => {
    soundEngine.click();
    const order: ConfirmMode[] = ['ALL', 'IMPORTANT', 'OFF'];
    const labels: Record<ConfirmMode, string> = { ALL: '全部', IMPORTANT: '重要のみ(戦闘短縮)', OFF: 'OFF' };
    setMeta((prev) => {
      const nextMode = order[(order.indexOf(prev.confirmMode) + 1) % order.length];
      const next: MetaRecords = {
        ...prev,
        confirmMode: nextMode,
        confirmActions: nextMode !== 'OFF',
      };
      saveMetaRecords(next);
      showToast(`実行確認モーダル：${labels[nextMode]}`);
      return next;
    });
  };

  const handleChangeLogFilter = (logFilter: LogFilterMode) => {
    soundEngine.click();
    setMeta((prev) => {
      const next: MetaRecords = { ...prev, logFilter };
      saveMetaRecords(next);
      return next;
    });
  };

  const human = gameState?.players.find((p) => p.isHuman) ?? null;
  const activePlayer = gameState ? gameState.players[gameState.activePlayerIndex] : null;
  const canHumanMove = Boolean(
    gameState &&
      human &&
      gameState.phase === 'PLAYER_ACTION' &&
      activePlayer?.isHuman &&
      !human.hasMovedThisTurn
  );

  const reachableKeys = useMemo(() => {
    if (!gameState || !human || !canHumanMove) return new Set<string>();
    const move = getPlayerEffectiveMove(gameState, human, ACTIVE_BALANCE);
    const ff = getPlayerForestFree(gameState, human, ACTIVE_BALANCE);
    const map = computeReachable(gameState.tiles, human.posKey, move, gameState.chapter, ff);
    return new Set(Object.keys(map));
  }, [gameState, human, canHumanMove]);

  const aiPreviews = useMemo(() => {
    if (!gameState) return {};
    return computeAllAiPreviews(gameState, human?.charId ?? null, ACTIVE_BALANCE);
  }, [gameState, human]);

  if (!gameState) {
    return (
      <>
        {!dismissedRotateTip && (
          <div className="portrait-rotate-tip" role="status">
            <span>スマホは<strong>横画面推奨</strong>です（マップと行動を同時表示）</span>
            <button type="button" onClick={() => setDismissedRotateTip(true)}>閉じる</button>
          </div>
        )}
        <TitleScreen
          savedRun={savedRun}
          meta={meta}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onOpenRecords={() => setShowRecords(true)}
          onOpenRules={() => setRulesTab('RULES')}
        />
        {showRecords && <RecordsModal meta={meta} onClose={() => setShowRecords(false)} />}
        {rulesTab && (
          <RulesModal initialTab={rulesTab} onClose={() => setRulesTab(null)} />
        )}
      </>
    );
  }

  return (
    <div className="game-shell">
      {!dismissedRotateTip && (
        <div className="portrait-rotate-tip" role="status">
          <span>スマホは<strong>横画面推奨</strong>です（マップと行動を同時表示）</span>
          <button type="button" onClick={() => setDismissedRotateTip(true)}>閉じる</button>
        </div>
      )}
      <TopProgressBar
        state={gameState}
        aiSpeed={meta.aiSpeed}
        muted={meta.muted}
        confirmMode={meta.confirmMode}
        onChangeSpeed={handleChangeSpeed}
        onToggleMute={handleToggleMute}
        onCycleConfirmMode={handleCycleConfirmMode}
        onOpenRules={(tab) => setRulesTab(tab ?? 'RULES')}
        onOpenRecords={() => setShowRecords(true)}
        onReturnTitle={() => {
          soundEngine.click();
          setPendingConfirm(null);
          setCombatResult(null);
          setSavedRun(loadCurrentRun());
          setGameState(null);
        }}
      />

      <main className="game-main">
        <HexBoardSvg
          state={gameState}
          reachableKeys={reachableKeys}
          selectedTileKey={selectedTileKey}
          previewMovePath={pendingConfirm?.previewMovePath}
          aiPreviews={aiPreviews}
          canHumanMove={canHumanMove}
          confirmMode={meta.confirmMode}
          onSelectTile={(k) => {
            soundEngine.click();
            setSelectedTileKey(k);
            if (canHumanMove && !reachableKeys.has(k) && human) {
              const dest = gameState.tiles[k];
              if (dest && isTileSealed(dest, gameState.chapter)) {
                showToast('このマスは第3章まで封印中です');
              } else if (dest) {
                const move = getPlayerEffectiveMove(gameState, human, ACTIVE_BALANCE);
                const ff = getPlayerForestFree(gameState, human, ACTIVE_BALANCE);
                const need = shortestPathCost(gameState.tiles, human.posKey, k, gameState.chapter, ff);
                showToast(`届きません（必要移動力 ${need} / 現在 ${move}）`);
              }
            }
          }}
          onRequestMoveTile={(toKey) => requestHumanCommand({ type: 'MOVE', toKey })}
        />

        <SidePanel
          state={gameState}
          selectedTileKey={selectedTileKey}
          aiPreviews={aiPreviews}
          confirmMode={meta.confirmMode}
          logFilter={meta.logFilter}
          onChangeLogFilter={handleChangeLogFilter}
          onDispatch={requestHumanCommand}
          onOpenGlossary={() => setRulesTab('GLOSSARY')}
        />
      </main>

      {/* Human-only Modals */}
      {gameState.phase === 'COMBAT' && gameState.activeCombat && human && (
        <CombatModal
          combat={gameState.activeCombat}
          player={human}
          confirmMode={meta.confirmMode}
          onCycleConfirmMode={handleCycleConfirmMode}
          onAction={(action) => requestHumanCommand({ type: 'COMBAT_ACTION', action })}
        />
      )}

      {combatResult && gameState.phase !== 'GAME_OVER' && (
        <CombatResultBanner
          result={combatResult}
          onDismiss={() => {
            soundEngine.click();
            setCombatResult(null);
          }}
        />
      )}

      {!combatResult && gameState.phase === 'LEVEL_DRAFT' && activePlayer?.isHuman && (
        <LevelDraftModal
          player={activePlayer}
          onChoose={(skillId) => requestHumanCommand({ type: 'CHOOSE_LEVEL_DRAFT', skillId })}
        />
      )}

      {!combatResult && gameState.phase === 'CONTRACT_DRAFT' && activePlayer?.isHuman && (
        <ContractDraftModal
          state={gameState}
          player={activePlayer}
          onChoose={(contractId) => requestHumanCommand({ type: 'CHOOSE_CONTRACT_DRAFT', contractId })}
        />
      )}

      {gameState.phase === 'GAME_OVER' && (
        <ResultModal
          state={gameState}
          onPlayAgain={() => {
            setPendingConfirm(null);
            setCombatResult(null);
            setGameState(null);
          }}
          onOpenRecords={() => setShowRecords(true)}
        />
      )}

      {pendingConfirm && (
        <ConfirmModal
          spec={pendingConfirm.spec}
          onCancel={() => {
            soundEngine.click();
            setPendingConfirm(null);
          }}
        />
      )}

      {showRecords && <RecordsModal meta={meta} onClose={() => setShowRecords(false)} />}
      {rulesTab && (
        <RulesModal initialTab={rulesTab} onClose={() => setRulesTab(null)} />
      )}

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(244, 63, 94, 0.92)',
            color: '#fff',
            padding: '7px 14px',
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 700,
            zIndex: 200,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
