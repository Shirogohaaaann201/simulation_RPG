import React, { useState } from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';
import { createEnemyState, evaluateSweep, getEffectivePlayerAtk } from '../../engine/combat';
import {
  CHAR_META,
  CONSUMABLE_ORDER,
  CONSUMABLE_POOL,
  CONTRACTS,
  EQUIPMENT_ORDER,
  EQUIPMENT_POOL,
  ROUTE_META,
  SKILL_POOL,
  TILE_META,
} from '../../engine/contentPools';
import {
  computeAdjustedCost,
  getAltarPayCost,
  getCathedralChantCost,
  getCityActionCost,
  getLibraryGain,
  getPlayerDiscountMultiplier,
  getPlayerEffectiveMove,
  getTileEnemySource,
} from '../../engine/engine';
import { getTileDisplayName, hexDistanceKeys, isTileSealed } from '../../engine/hex';
import { countPlayerCities, countTotalOutpostsDefeated } from '../../engine/progress';
import type { GameCommand, GameState, PlayerIntentPreview } from '../../engine/types';
import type { ConfirmMode, LogFilterMode } from '../../platform/storage';
import { computeNextStepHint } from '../nextStepHint';

interface SidePanelProps {
  state: GameState;
  selectedTileKey: string | null;
  aiPreviews: Record<number, PlayerIntentPreview>;
  confirmMode: ConfirmMode;
  logFilter: LogFilterMode;
  onChangeLogFilter: (m: LogFilterMode) => void;
  onDispatch: (cmd: GameCommand) => void;
  onOpenGlossary: () => void;
}

export const SidePanel: React.FC<SidePanelProps> = ({
  state,
  selectedTileKey,
  aiPreviews,
  confirmMode,
  logFilter,
  onChangeLogFilter,
  onDispatch,
  onOpenGlossary,
}) => {
  const [mobileTab, setMobileTab] = useState<'ACTION' | 'TILE' | 'LOG'>('ACTION');
  const [showShop, setShowShop] = useState(false);

  const human = state.players.find((p) => p.isHuman) ?? state.players[0];
  const isHumanTurn =
    human.isHuman &&
    state.activePlayerIndex === human.id &&
    state.phase === 'PLAYER_ACTION';

  const currentTile = state.tiles[human.posKey];
  const inspectedTile = selectedTileKey ? state.tiles[selectedTileKey] : currentTile;
  const effAtk = getEffectivePlayerAtk(human);
  const effMove = getPlayerEffectiveMove(state, human, ACTIVE_BALANCE);
  const meta = CHAR_META[human.charId];
  const outpostsDefeated = countTotalOutpostsDefeated(state);
  const myCities = countPlayerCities(state, human.id);
  const nextStepHint = computeNextStepHint(state, human);

  const lvContrib = Math.floor((human.level / ACTIVE_BALANCE.maxLevel) * 55);
  const outpostContrib = human.outpostsDefeated * 15;
  const discountMult = getPlayerDiscountMultiplier(human, ACTIVE_BALANCE, true, state);
  const discountPct = Math.round((1 - discountMult) * 100);

  const enemySource = currentTile ? getTileEnemySource(currentTile) : null;
  const hasEnemyTarget =
    enemySource !== null &&
    !(enemySource === 'ALTAR_GUARD' && currentTile.altarClaimedBy.includes(human.id)) &&
    !(enemySource === 'DEMON_LORD' && state.chapter < 3);
  const canFightTile = isHumanTurn && !human.hasActedThisTurn && hasEnemyTarget;

  const sweepEval = React.useMemo(() => {
    if (!canFightTile || !enemySource || enemySource === 'DEMON_LORD') return null;
    const dummy = createEnemyState(
      enemySource,
      currentTile.key,
      state.chapter,
      state.activeEraTheme,
      outpostsDefeated,
      ACTIVE_BALANCE,
      1
    ).enemy;
    return evaluateSweep(human, dummy, state.activeEraTheme, ACTIVE_BALANCE);
  }, [canFightTile, enemySource, currentTile, state.chapter, state.activeEraTheme, outpostsDefeated, human]);

  const cityInfo = currentTile?.kind === 'CITY' ? getCityActionCost(state, human, currentTile, ACTIVE_BALANCE) : null;
  const libInfo = currentTile?.kind === 'LIBRARY' ? getLibraryGain(state, human, currentTile.key, ACTIVE_BALANCE) : null;
  const altarPayCost =
    currentTile && (currentTile.kind === 'ALTAR' || currentTile.kind === 'PHANTOM_ALTAR')
      ? getAltarPayCost(state, human, currentTile, ACTIVE_BALANCE)
      : 0;
  const chantCost = getCathedralChantCost(state, human, ACTIVE_BALANCE);
  const mercCost = computeAdjustedCost(ACTIVE_BALANCE.mercenaryCost, human, state, ACTIVE_BALANCE, { isCityOrEcon: true });
  const bookCost = computeAdjustedCost(ACTIVE_BALANCE.buyBookCost, human, state, ACTIVE_BALANCE, { isCityOrEcon: true });
  const sabCost = human.contracts.includes('C2_SHADOW_LEDGER')
    ? 0
    : computeAdjustedCost(ACTIVE_BALANCE.sabotageCost, human, state, ACTIVE_BALANCE);

  const nearbyRivals = state.players
    .filter((p) => p.id !== human.id && hexDistanceKeys(human.posKey, p.posKey) <= 1);
  const sabotageTargets = nearbyRivals.filter((p) => !p.sabotageImmune);
  const immuneNearby = nearbyRivals.filter((p) => p.sabotageImmune);

  const recentLogsAll = [...state.log].slice(-30).reverse();
  const recentLogs =
    logFilter === 'ALL'
      ? recentLogsAll
      : recentLogsAll.filter(
          (l) =>
            l.category === 'SYSTEM' ||
            l.category === 'REACH' ||
            l.category === 'WIN' ||
            l.category === 'ERA' ||
            l.category === 'CONTRACT' ||
            l.category === 'SABOTAGE' ||
            l.text.includes('買収') ||
            l.text.includes('制圧') ||
            l.text.includes('Lv.2') ||
            l.text.includes('ロック') ||
            l.text.includes('宣言') ||
            l.text.includes('古文書')
        );
  const actedHint = isHumanTurn && human.hasActedThisTurn ? ' (行動済)' : '';
  const hasSageRod = human.weaponId === 'WPN_SAGE_ROD';
  const hasFlood = state.activeEraTheme === 'CH2_FORBIDDEN_FLOOD';
  const libProbNotes: string[] = [];
  if (hasSageRod) libProbNotes.push('錫杖50%+1');
  if (hasFlood) libProbNotes.push('氾濫34%+1');

  const cityBaseLabel = (() => {
    if (!currentTile || !cityInfo?.action) return '';
    if (cityInfo.action === 'CITY_INVEST_LV1') return `元${ACTIVE_BALANCE.cityLv1Cost}G`;
    if (cityInfo.action === 'CITY_UPGRADE_LV2') return `元${ACTIVE_BALANCE.cityLv2Cost}G`;
    if (cityInfo.action === 'CITY_LOCK') return `元${ACTIVE_BALANCE.cityLockCost}G`;
    const base = currentTile.cityLevel === 1 ? ACTIVE_BALANCE.cityBuyoutLv1 : ACTIVE_BALANCE.cityBuyoutLv2;
    return `元${currentTile.cityLocked ? base * 2 : base}G`;
  })();

  const cityDiscountNote = (() => {
    if (!cityInfo?.action) return '';
    const notes: string[] = [];
    if (discountPct > 0) notes.push(`割引-${discountPct}%`);
    else if (discountPct < 0) notes.push(`割増+${Math.abs(discountPct)}%`);
    if (human.vargasWorkBoost) notes.push(`工作-${ACTIVE_BALANCE.vargasWorkBoostGoldDiscount}G`);
    if (notes.length === 0) return '';
    return `${cityBaseLabel} / ${notes.join('・')}`;
  })();

  return (
    <aside className="side-panel">
      <div className="mobile-tabs">
        <button
          type="button"
          className={mobileTab === 'ACTION' ? 'active' : ''}
          onClick={() => setMobileTab('ACTION')}
        >
          行動・自キャラ
        </button>
        <button
          type="button"
          className={mobileTab === 'TILE' ? 'active' : ''}
          onClick={() => setMobileTab('TILE')}
        >
          マス・AI予告
        </button>
        <button
          type="button"
          className={mobileTab === 'LOG' ? 'active' : ''}
          onClick={() => setMobileTab('LOG')}
        >
          ログ ({recentLogs.length})
        </button>
      </div>

      <div className="side-scroll">
        {/* Player Status & Actions */}
        <div className={`side-action-group ${mobileTab !== 'ACTION' ? 'hide-mobile' : ''}`}>
          <section className="card card-status">
            <div className="card-title">
              <span style={{ color: human.color, fontSize: 13 }}>
                ● {human.name} (Lv.{human.level}/{ACTIVE_BALANCE.maxLevel})
              </span>
              <span style={{ fontSize: 10.5 }}>
                {human.level >= ACTIVE_BALANCE.maxLevel
                  ? 'MAX'
                  : `次Lvまで ${Math.max(0, ACTIVE_BALANCE.milestonePerLevel - human.milestonePoints)}pt`}
              </span>
            </div>

            <div className="stat-grid">
              <div className="stat-box">
                <div className="stat-label">HP</div>
                <div className="stat-val" style={{ color: '#6ee7b7' }}>{human.hp}/{human.maxHp}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">ATK</div>
                <div className="stat-val" style={{ color: '#fda4af' }}>{effAtk}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">GOLD</div>
                <div className="stat-val" style={{ color: '#fcd34d' }}>{human.gold}G</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">移動</div>
                <div className="stat-val" style={{ color: '#bae6fd' }}>{effMove}</div>
              </div>
            </div>

            <div className="route-mini-grid">
              <div className="route-mini" style={{ color: '#f43f5e' }}>
                <div className="route-mini-top">
                  <span>武力</span>
                  <strong>{human.progress.CONQUEST}%</strong>
                </div>
                <div className="route-mini-detail">
                  Lv{human.level}(+{lvContrib}%) / 前哨{human.outpostsDefeated}(+{outpostContrib}%)
                </div>
              </div>
              <div className="route-mini" style={{ color: '#38bdf8' }}>
                <div className="route-mini-top">
                  <span>禁書</span>
                  <strong>{human.progress.RESEARCH}%</strong>
                </div>
                <div className="route-mini-detail">
                  解読 {human.researchPoints}/{ACTIVE_BALANCE.researchTargetPoints}pt
                  {human.researchPoints >= ACTIVE_BALANCE.researchTargetPoints && !human.researchDeclared ? '（宣言待95%）' : ''}
                </div>
              </div>
              <div className="route-mini" style={{ color: '#f59e0b' }}>
                <div className="route-mini-top">
                  <span>連邦</span>
                  <strong>{human.progress.DIPLOMACY}%</strong>
                </div>
                <div className="route-mini-detail">
                  Lv2:{myCities.lv2}/{ACTIVE_BALANCE.diplomacyTargetCities}都市・Lv1:{myCities.lv1}
                </div>
              </div>
              <div className="route-mini" style={{ color: '#a78bfa' }}>
                <div className="route-mini-top">
                  <span>儀式</span>
                  <strong>{human.progress.RITUAL}%</strong>
                </div>
                <div className="route-mini-detail">
                  聖印 {human.seals}/{ACTIVE_BALANCE.ritualSealsRequired}{human.ritualChanted ? '・詠唱済' : ''}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6, alignItems: 'center' }}>
              {human.mercenary && (
                <button type="button" className="tag tag-buff" style={{ padding: '1px 6px' }} onClick={onOpenGlossary}>
                  傭兵(ATK+{human.mercenary.atkBonus}/耐久{human.mercenary.hpBuffer})
                </button>
              )}
              {human.vargasWorkBoost && (
                <button type="button" className="tag tag-buff" style={{ padding: '1px 6px' }} onClick={onOpenGlossary}>
                  工作強化中(?)
                </button>
              )}
              {human.sabotageImmune && (
                <button type="button" className="tag tag-weak" style={{ padding: '1px 6px' }} onClick={onOpenGlossary}>
                  妨害免疫中
                </button>
              )}
              {human.movePenalty > 0 && <span className="tag tag-vuln">移動-{human.movePenalty}</span>}
              {human.ultCharged && <span className="tag tag-buff">奥義準備完了!</span>}
            </div>

            <div className="slot-row" style={{ marginBottom: 5 }}>
              <div className="slot-chip">
                <div style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>武器</div>
                <div>{human.weaponId ? EQUIPMENT_POOL[human.weaponId]?.name : 'なし'}</div>
              </div>
              <div className="slot-chip">
                <div style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>防具</div>
                <div>{human.armorId ? EQUIPMENT_POOL[human.armorId]?.name : 'なし'}</div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 4 }}>
              <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                消耗品 ({human.consumables.length}/3) — マップ用は行動非消費
              </div>
              {human.consumables.length === 0 ? (
                <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>なし</span>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {human.consumables.map((cid, idx) => {
                    const def = CONSUMABLE_POOL[cid];
                    const disabled = !isHumanTurn || !def.usableOnMap;
                    const reason = !def.usableOnMap
                      ? '戦闘専用'
                      : !isHumanTurn
                        ? '手番外'
                        : '';
                    return (
                      <button
                        key={`${cid}-${idx}`}
                        type="button"
                        style={{ padding: '3px 7px', fontSize: 10.5 }}
                        disabled={disabled}
                        onClick={() => onDispatch({ type: 'USE_MAP_ITEM', itemIndex: idx })}
                      >
                        {def.name}
                        {reason && <span style={{ color: '#94a3b8', marginLeft: 3 }}>({reason})</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {(human.skills.length > 1 || human.contracts.length > 0) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {human.skills.map((sid) => (
                  <span key={sid} className="tag" title={SKILL_POOL[sid].description}>
                    {SKILL_POOL[sid].name}
                  </span>
                ))}
                {human.contracts.map((cid) => (
                  <span key={cid} className="tag tag-buff" title={`${CONTRACTS[cid].merit} / 制約:${CONTRACTS[cid].constraint}`}>
                    契:{CONTRACTS[cid].name}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Action Buttons */}
          <section className="card card-actions">
            <div className="card-title">
              <span>現在地：{getTileDisplayName(currentTile)}</span>
              {human.hasActedThisTurn ? (
                <span style={{ color: '#6ee7b7' }}>行動済</span>
              ) : (
                <span style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>各行動はメイン1回消費</span>
              )}
            </div>

            <div className="landscape-mini-stats">
              <span style={{ color: human.color, fontWeight: 700 }}>{human.name} Lv.{human.level}</span>
              <span style={{ color: '#6ee7b7' }}>HP {human.hp}/{human.maxHp}</span>
              <span style={{ color: '#fda4af' }}>ATK {effAtk}</span>
              <span style={{ color: '#fcd34d' }}>{human.gold}G</span>
              <span style={{ color: '#bae6fd' }}>移{effMove}</span>
            </div>

            <div className="next-step-guide" style={{ borderColor: nextStepHint.color }}>
              <span className="next-step-badge" style={{ color: nextStepHint.color }}>次</span>
              <span className="next-step-text">{nextStepHint.text}</span>
            </div>

            {isHumanTurn && (
              <div className="turn-phase-hint">
                {!human.hasMovedThisTurn
                  ? `① 緑破線マスをタップして移動${confirmMode !== 'OFF' ? '（確認あり）' : ''}。移動前でもこの場で下の行動ができます。`
                  : !human.hasActedThisTurn
                    ? `② メイン行動を1つ選んでください${confirmMode === 'ALL' ? '（実行前に確認モーダル表示）' : confirmMode === 'IMPORTANT' ? '（重要操作は確認付）' : ''}。`
                    : '③ このターンの行動は完了。「ターン終了」を押してください。'}
              </div>
            )}

            <div className="action-list">
              {/* Move wait button if player wants to stay without clicking hex */}
              {isHumanTurn && !human.hasMovedThisTurn && (
                <button
                  type="button"
                  className="action-btn"
                  onClick={() => onDispatch({ type: 'MOVE', toKey: human.posKey })}
                >
                  <span>現在マスで待機（移動をスキップ）</span>
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>0マス</span>
                </button>
              )}

              {/* Library */}
              {currentTile.kind === 'LIBRARY' && libInfo && (
                <>
                  {human.researchPoints >= ACTIVE_BALANCE.researchTargetPoints && (
                    <button
                      type="button"
                      className="action-btn btn-primary"
                      disabled={!isHumanTurn || human.hasActedThisTurn}
                      onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'LIBRARY_DECLARE' })}
                    >
                      <span>★ 禁書解読 完了宣言（勝利）{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                      <span>100%</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-btn btn-research"
                    disabled={!isHumanTurn || human.hasActedThisTurn}
                    onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'LIBRARY_STUDY' })}
                  >
                    <div>
                      <span>
                        禁書を解読{libInfo.isRepeat && !libInfo.isMilestoneEligible ? '（連用-1pt）' : libInfo.isRepeat ? '（連用免除）' : ''}
                        {actedHint && <span className="disable-hint">{actedHint}</span>}
                      </span>
                      <span className="action-btn-sub">
                        現在 {human.researchPoints}/{ACTIVE_BALANCE.researchTargetPoints}pt
                        {human.vargasWorkBoost ? ' / 工作+1pt適用' : ''}
                        {libProbNotes.length > 0 ? ` / 確率ボーナス:${libProbNotes.join('・')}` : ''}
                      </span>
                    </div>
                    <span>+{libInfo.points}pt{libProbNotes.length > 0 ? '~' : ''}</span>
                  </button>
                </>
              )}

              {/* City */}
              {currentTile.kind === 'CITY' && cityInfo?.action && (
                  <button
                    type="button"
                    className="action-btn btn-gold"
                    disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < cityInfo.cost}
                    onClick={() => onDispatch({ type: 'USE_FACILITY', action: cityInfo.action! })}
                  >
                    <div>
                      <span>
                        {cityInfo.label}
                        {actedHint && <span className="disable-hint">{actedHint}</span>}
                        {!actedHint && human.gold < cityInfo.cost && (
                          <span className="disable-hint">(G不足:あと{cityInfo.cost - human.gold}G)</span>
                        )}
                      </span>
                      {cityDiscountNote && (
                        <span className="action-btn-sub">{cityDiscountNote}</span>
                      )}
                      {cityInfo.action === 'CITY_LOCK' && (
                        <span className="action-btn-sub">※未ロック中は買収対象！ロックで連邦％は増えず買収コスト2倍</span>
                      )}
                      {cityInfo.action === 'CITY_UPGRADE_LV2' && (
                        <span className="action-btn-sub">※強化直後は未ロックで「買収可」／次Tロックでコスト2倍</span>
                      )}
                    </div>
                    <span>-{cityInfo.cost}G</span>
                  </button>
              )}

              {/* Altar Pay */}
              {(currentTile.kind === 'ALTAR' || currentTile.kind === 'PHANTOM_ALTAR') &&
                !currentTile.altarClaimedBy.includes(human.id) && (
                  <button
                    type="button"
                    className="action-btn btn-ritual"
                    disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < altarPayCost}
                    onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'ALTAR_PAY' })}
                  >
                      <span>
                        聖印を奉納して取得
                        {actedHint && <span className="disable-hint">{actedHint}</span>}
                        {!actedHint && human.gold < altarPayCost && (
                          <span className="disable-hint">(G不足:あと{altarPayCost - human.gold}G)</span>
                        )}
                      </span>
                    <span>-{altarPayCost}G</span>
                  </button>
                )}

              {/* Cathedral */}
              {currentTile.kind === 'GRAND_CATHEDRAL' && state.chapter >= 3 && (
                <>
                  {human.seals >= ACTIVE_BALANCE.ritualSealsRequired && !human.ritualChanted && (
                    <button
                      type="button"
                      className="action-btn btn-ritual"
                      disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < chantCost}
                      onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'CATHEDRAL_CHANT' })}
                    >
                      <span>
                        最終儀式を詠唱（リーチ）
                        {actedHint && <span className="disable-hint">{actedHint}</span>}
                        {!actedHint && human.gold < chantCost && (
                          <span className="disable-hint">(G不足:あと{chantCost - human.gold}G)</span>
                        )}
                      </span>
                      <span>-{chantCost}G</span>
                    </button>
                  )}
                  {human.seals >= ACTIVE_BALANCE.ritualSealsRequired && human.ritualChanted && (
                    <button
                      type="button"
                      className="action-btn btn-primary"
                      disabled={!isHumanTurn || human.hasActedThisTurn}
                      onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'CATHEDRAL_FINISH' })}
                    >
                      <span>★ 星霊儀式を完遂（勝利）{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                      <span>100%</span>
                    </button>
                  )}
                </>
              )}

              {/* Ruins */}
              {currentTile.kind === 'RUINS' && (
                <button
                  type="button"
                  className="action-btn"
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'RUINS_EXPLORE' })}
                >
                  <span>遺跡を探索{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                  <span>+{ACTIVE_BALANCE.ruinsGold + (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE' ? 8 : 0)}G / +{ACTIVE_BALANCE.ruinsResearchPoints}pt</span>
                </button>
              )}

              {/* Market */}
              {currentTile.kind === 'MARKET' && (
                <>
                  <button
                    type="button"
                    className="action-btn btn-gold"
                    disabled={!isHumanTurn || human.hasActedThisTurn}
                    onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'MARKET_TRADE' })}
                  >
                    <span>商取引（資金＋HP20%回復）{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                    <span>+{ACTIVE_BALANCE.marketGold + (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE' ? 10 : 0)}G</span>
                  </button>
                  <button
                    type="button"
                    className="action-btn"
                    onClick={() => setShowShop((v) => !v)}
                  >
                    <span>市場ショップを開く</span>
                    <span>{showShop ? '▲' : '▼'}</span>
                  </button>
                  {showShop && (
                    <div style={{ background: '#0d1526', border: '1px solid var(--border)', borderRadius: 6, padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>装備（購入すると+{ACTIVE_BALANCE.marketPurchaseBonusGold}Gボーナス＆行動消費）</div>
                      {EQUIPMENT_ORDER.map((eid) => {
                        const eq = EQUIPMENT_POOL[eid];
                        const cost = computeAdjustedCost(eq.price, human, state, ACTIVE_BALANCE, { isCityOrEcon: true });
                        return (
                          <button
                            key={eid}
                            type="button"
                            className="action-btn"
                            style={{ padding: '4px 7px', fontSize: 11 }}
                            disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < cost}
                            onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'MARKET_BUY_EQUIP', equipId: eid })}
                          >
                            <div>
                              <span>[{eq.slot === 'WEAPON' ? '武' : '防'}] {eq.name}{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                              <span className="action-btn-sub">{eq.description}</span>
                            </div>
                            <span>{cost}G</span>
                          </button>
                        );
                      })}
                      <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 4 }}>消耗品（最大3枠）</div>
                      {CONSUMABLE_ORDER.map((cid) => {
                        const item = CONSUMABLE_POOL[cid];
                        const cost = computeAdjustedCost(item.price, human, state, ACTIVE_BALANCE, { isCityOrEcon: true });
                        const full = human.consumables.length >= 3;
                        return (
                          <button
                            key={cid}
                            type="button"
                            className="action-btn"
                            style={{ padding: '4px 7px', fontSize: 11 }}
                            disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < cost || full}
                            onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'MARKET_BUY_ITEM', itemId: cid })}
                          >
                            <div>
                              <span>
                                {item.name}
                                {actedHint && <span className="disable-hint">{actedHint}</span>}
                                {!actedHint && full && <span className="disable-hint">(枠満杯)</span>}
                              </span>
                              <span className="action-btn-sub">{item.description}</span>
                            </div>
                            <span>{cost}G</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Combat / Sweep (kept visible as disabled after acting for clarity) */}
              {hasEnemyTarget && enemySource && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn-danger"
                      style={{ flex: 1 }}
                      disabled={!canFightTile}
                      onClick={() =>
                        onDispatch({
                          type: 'START_COMBAT',
                          targetKind:
                            enemySource === 'DEMON_LORD'
                              ? 'DEMON_LORD'
                              : enemySource === 'OUTPOST'
                                ? 'OUTPOST'
                                : enemySource === 'ALTAR_GUARD'
                                  ? 'ALTAR_GUARD'
                                  : 'TILE',
                        })
                      }
                    >
                      ⚔ {enemySource === 'DEMON_LORD'
                        ? `魔王戦 (前哨弱体-${Math.min(3, outpostsDefeated) * Math.round(ACTIVE_BALANCE.outpostDebuffRate * 100)}%)`
                        : enemySource === 'ALTAR_GUARD'
                          ? '守護精霊戦'
                          : '戦闘開始'}
                      {actedHint && <span className="disable-hint">{actedHint}</span>}
                    </button>
                    {sweepEval?.canSweep && (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() =>
                          onDispatch({
                            type: 'SWEEP_COMBAT',
                            targetKind:
                              enemySource === 'OUTPOST'
                                ? 'OUTPOST'
                                : enemySource === 'ALTAR_GUARD'
                                  ? 'ALTAR_GUARD'
                                  : 'TILE',
                          })
                        }
                      >
                        掃討(-{sweepEval.expectedHpLoss}HP)
                      </button>
                    )}
                  </div>
                  {canFightTile && enemySource !== 'DEMON_LORD' && !sweepEval?.canSweep && (
                    <div style={{ fontSize: 9.5, color: 'var(--text-dim)', paddingLeft: 2 }}>
                      ※掃討は3手以内撃破＆被ダメ{Math.round(ACTIVE_BALANCE.sweepMaxHpLossRatio * 100)}%以下の格下時のみ出現
                    </div>
                  )}
                </div>
              )}

              {/* Ult Charge / Trigger */}
              {state.chapter >= 3 && !human.ultUsed && !human.ultCharged && (
                <button
                  type="button"
                  className="action-btn btn-gold"
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'CHARGE_ULT' })}
                >
                  <div>
                    <span>奥義準備：{meta.ultName}{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                    <span className="action-btn-sub">[行動消費] {meta.ultDesc}</span>
                  </div>
                  <span>次T発動</span>
                </button>
              )}
              {human.ultCharged && !human.ultUsed && (
                <button
                  type="button"
                  className="action-btn btn-primary"
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'TRIGGER_ULT', targetTileKey: selectedTileKey ?? undefined })}
                >
                  <div>
                    <span>★ 奥義発動：{meta.ultName}{actedHint && <span className="disable-hint">{actedHint}</span>}</span>
                    <span className="action-btn-sub">
                      [{human.charId === 'VARGAS' ? '行動非消費' : '行動消費'}] {meta.ultDesc}
                    </span>
                  </div>
                  <span>今すぐ</span>
                </button>
              )}

              {/* Sabotage targets (visually separated from combat start!) */}
              {sabotageTargets.length > 0 && (
                <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 5, marginTop: 2, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 10, color: '#fcd34d' }}>ライバル妨害（メイン行動消費・進捗不可侵）</div>
                  {sabotageTargets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="action-btn btn-gold"
                      style={{ borderColor: '#d97706' }}
                      disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < sabCost}
                      onClick={() => onDispatch({ type: 'SABOTAGE', targetPlayerId: t.id })}
                    >
                      <span>
                        妨害：{t.name}（距離{hexDistanceKeys(human.posKey, t.posKey)}・減速＋奪取）
                        {actedHint && <span className="disable-hint">{actedHint}</span>}
                        {!actedHint && human.gold < sabCost && <span className="disable-hint">(G不足)</span>}
                      </span>
                      <span>-{sabCost}G</span>
                    </button>
                  ))}
                </div>
              )}
              {sabotageTargets.length === 0 && immuneNearby.length > 0 && (
                <div style={{ fontSize: 10.5, color: 'var(--text-dim)', padding: '2px 4px' }}>
                  ※隣接中の {immuneNearby.map((p) => p.name).join('・')} は妨害免疫中のため対象外
                </div>
              )}

              {/* Universal gold convert & rest */}
              <div className="action-row">
                <button
                  type="button"
                  style={{ flex: 1, fontSize: 11.5 }}
                  disabled={!isHumanTurn || human.hasActedThisTurn || Boolean(human.mercenary) || human.gold < mercCost}
                  onClick={() => onDispatch({ type: 'CONVERT_GOLD', option: 'MERCENARY' })}
                >
                  <div>傭兵雇用 {mercCost}G</div>
                  <span className="action-btn-sub">
                    {actedHint
                      ? '行動済'
                      : human.mercenary
                        ? '雇用済'
                        : human.gold < mercCost
                          ? `G不足(あと${mercCost - human.gold}G)`
                          : `次戦ATK+${ACTIVE_BALANCE.mercenaryAtkBonus}/耐久${ACTIVE_BALANCE.mercenaryHpBuffer}`}
                  </span>
                </button>
                <button
                  type="button"
                  style={{ flex: 1, fontSize: 11.5 }}
                  disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < bookCost}
                  onClick={() => onDispatch({ type: 'CONVERT_GOLD', option: 'BUY_BOOK' })}
                >
                  <div>古文書 {bookCost}G</div>
                  <span className="action-btn-sub">
                    {actedHint
                      ? '行動済'
                      : human.gold < bookCost
                        ? `G不足(あと${bookCost - human.gold}G)`
                        : `解読+${ACTIVE_BALANCE.buyBookPoints + (human.contracts.includes('C3_ARCHIVIST_ASCENT') ? 1 : 0)}pt`}
                  </span>
                </button>
              </div>

              <div className="action-row">
                <button
                  type="button"
                  style={{ flex: 1, fontSize: 11.5 }}
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'REST' })}
                >
                  <div>休息 (+HP / +{human.contracts.includes('C3_IRON_MONOPOLY') ? 0 : ACTIVE_BALANCE.restGold + (state.activeEraTheme === 'CH2_GOLDEN_VOYAGE' ? 5 : 0)}G)</div>
                  {actedHint && <span className="action-btn-sub">行動済</span>}
                </button>
                <button
                  type="button"
                  className={`end-turn-inline ${human.hasActedThisTurn ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  disabled={!isHumanTurn}
                  onClick={() => onDispatch({ type: 'END_TURN' })}
                >
                  ターン終了 ▶
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Inspected Tile & AI Previews */}
        <div className={mobileTab !== 'TILE' ? 'hide-mobile' : ''} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {inspectedTile && (
            <section className="card">
              <div className="card-title">
                <span style={{ color: TILE_META[inspectedTile.kind].color }}>
                  マス情報：{getTileDisplayName(inspectedTile)}
                </span>
                {isTileSealed(inspectedTile, state.chapter) && <span className="tag">封印中</span>}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                {TILE_META[inspectedTile.kind].desc}
              </div>
              {inspectedTile.kind === 'CITY' && (
                <div style={{ fontSize: 11, marginTop: 4, color: '#fcd34d' }}>
                  所有：{inspectedTile.cityOwnerId !== null ? state.players[inspectedTile.cityOwnerId]?.name : '中立'}
                  {inspectedTile.cityLevel > 0 ? ` / Lv.${inspectedTile.cityLevel}${inspectedTile.cityLocked ? '（盟約ロック中）' : ''}` : ''}
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                    ※都市はプレイヤー別に管理され、他キャラに買収されると失います。
                  </div>
                </div>
              )}
            </section>
          )}

          <section className="card">
            <div className="card-title">
              <span>ライバルAI 方針予告</span>
              <span style={{ fontSize: 10 }}>{human.charId === 'LILIA' ? '千里眼:確定表示' : '75%リーチ/奥義のみ確定'}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {state.players
                .filter((p) => !p.isHuman)
                .map((p) => {
                  const pv = aiPreviews[p.id];
                  const rt = ROUTE_META[p.progress.bestRoute];
                  const pc = countPlayerCities(state, p.id);
                  return (
                    <div
                      key={p.id}
                      style={{
                        background: '#0d1526',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        padding: '5px 7px',
                        fontSize: 11,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                        <strong style={{ color: p.color }}>
                          {p.name} <span style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>Lv.{p.level} / {p.gold}G</span>
                        </strong>
                        <span style={{ color: rt.color, fontSize: 10.5 }}>
                          {rt.shortName} {p.progress.max}%
                        </span>
                      </div>
                      <div style={{ fontSize: 9.5, color: 'var(--text-dim)', marginBottom: 2 }}>
                        都市Lv2:{pc.lv2} / 禁書:{p.researchPoints}pt / 印:{p.seals} / 前哨:{p.outpostsDefeated}
                      </div>
                      <div style={{ color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{pv ? pv.actionLabel : '待機'}</span>
                        {pv?.isExact ? (
                          <span style={{ color: '#fbbf24', fontSize: 9.5 }}>確定予告</span>
                        ) : (
                          <span style={{ color: 'var(--text-dim)', fontSize: 9.5 }}>方針</span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>

        {/* Log */}
        <section className={`card ${mobileTab !== 'LOG' ? 'hide-mobile' : ''}`}>
          <div className="card-title">
            <span>行動ログ（直近{recentLogs.length}件）</span>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                type="button"
                className={logFilter === 'ALL' ? 'pill-btn active' : ''}
                style={{ padding: '1px 6px', fontSize: 10 }}
                onClick={() => onChangeLogFilter('ALL')}
              >
                全部
              </button>
              <button
                type="button"
                className={logFilter === 'IMPORTANT' ? 'pill-btn active' : ''}
                style={{ padding: '1px 6px', fontSize: 10 }}
                onClick={() => onChangeLogFilter('IMPORTANT')}
              >
                重要のみ
              </button>
            </div>
          </div>
          <div className="log-list">
            {recentLogs.map((l) => (
              <div key={l.id} className={`log-item ${l.category}`}>
                <span style={{ color: 'var(--text-dim)', marginRight: 4 }}>R{l.round}</span>
                {l.text}
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="landscape-turn-footer">
        <div className="landscape-footer-status">
          {!isHumanTurn ? (
            <span>AI手番進行中…</span>
          ) : !human.hasMovedThisTurn ? (
            <span>緑枠で移動 / この場で行動可</span>
          ) : !human.hasActedThisTurn ? (
            <span>行動を選択してください</span>
          ) : (
            <span style={{ color: '#6ee7b7' }}>行動完了・終了可</span>
          )}
        </div>
        <button
          type="button"
          className={`landscape-end-btn ${isHumanTurn && human.hasActedThisTurn ? 'btn-primary' : ''}`}
          disabled={!isHumanTurn}
          onClick={() => onDispatch({ type: 'END_TURN' })}
        >
          ターン終了 ▶
        </button>
      </div>
    </aside>
  );
};
