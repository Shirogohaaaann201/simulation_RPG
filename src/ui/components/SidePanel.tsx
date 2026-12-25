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
  getPlayerEffectiveMove,
  getTileEnemySource,
} from '../../engine/engine';
import { hexDistanceKeys, isTileSealed } from '../../engine/hex';
import { countTotalOutpostsDefeated } from '../../engine/progress';
import type { GameCommand, GameState, PlayerIntentPreview } from '../../engine/types';

interface SidePanelProps {
  state: GameState;
  selectedTileKey: string | null;
  aiPreviews: Record<number, PlayerIntentPreview>;
  onDispatch: (cmd: GameCommand) => void;
}

export const SidePanel: React.FC<SidePanelProps> = ({
  state,
  selectedTileKey,
  aiPreviews,
  onDispatch,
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

  const enemySource = currentTile ? getTileEnemySource(currentTile) : null;
  const canFightTile =
    isHumanTurn &&
    !human.hasActedThisTurn &&
    enemySource !== null &&
    !(enemySource === 'ALTAR_GUARD' && currentTile.altarClaimedBy.includes(human.id)) &&
    !(enemySource === 'DEMON_LORD' && state.chapter < 3);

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

  const sabotageTargets = state.players.filter(
    (p) => p.id !== human.id && !p.sabotageImmune && hexDistanceKeys(human.posKey, p.posKey) <= 1
  );

  const recentLogs = [...state.log].slice(-30).reverse();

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
        <div className={mobileTab !== 'ACTION' ? 'hide-mobile' : ''} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <section className="card">
            <div className="card-title">
              <span style={{ color: human.color, fontSize: 13 }}>
                ● {human.name} (Lv.{human.level})
              </span>
              <span style={{ fontSize: 10.5 }}>
                次Lvまで {Math.max(0, ACTIVE_BALANCE.milestonePerLevel - human.milestonePoints)}pt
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
                <span>武力(前哨{human.outpostsDefeated})</span>
                <strong>{human.progress.CONQUEST}%</strong>
              </div>
              <div className="route-mini" style={{ color: '#38bdf8' }}>
                <span>禁書({human.researchPoints}/{ACTIVE_BALANCE.researchTargetPoints})</span>
                <strong>{human.progress.RESEARCH}%</strong>
              </div>
              <div className="route-mini" style={{ color: '#f59e0b' }}>
                <span>連邦</span>
                <strong>{human.progress.DIPLOMACY}%</strong>
              </div>
              <div className="route-mini" style={{ color: '#a78bfa' }}>
                <span>儀式(印{human.seals}/{ACTIVE_BALANCE.ritualSealsRequired})</span>
                <strong>{human.progress.RITUAL}%</strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              {human.mercenary && <span className="tag tag-buff">傭兵(ATK+{human.mercenary.atkBonus}/耐久{human.mercenary.hpBuffer})</span>}
              {human.vargasWorkBoost && <span className="tag tag-buff">工作強化中</span>}
              {human.sabotageImmune && <span className="tag tag-weak">妨害免疫中</span>}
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

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
              {human.consumables.length === 0 ? (
                <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>消耗品：なし (枠0/3)</span>
              ) : (
                human.consumables.map((cid, idx) => {
                  const def = CONSUMABLE_POOL[cid];
                  return (
                    <button
                      key={`${cid}-${idx}`}
                      type="button"
                      style={{ padding: '3px 7px', fontSize: 10.5 }}
                      disabled={!isHumanTurn || !def.usableOnMap}
                      title={def.description}
                      onClick={() => onDispatch({ type: 'USE_MAP_ITEM', itemIndex: idx })}
                    >
                      {def.name}
                    </button>
                  );
                })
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
          <section className="card">
            <div className="card-title">
              <span>メイン行動（現在：{TILE_META[currentTile.kind].label}）</span>
              {human.hasActedThisTurn && <span style={{ color: '#6ee7b7' }}>完了</span>}
            </div>

            <div className="action-list">
              {/* Move wait button if player wants to stay without clicking hex */}
              {isHumanTurn && !human.hasMovedThisTurn && (
                <button
                  type="button"
                  className="action-btn"
                  onClick={() => onDispatch({ type: 'MOVE', toKey: human.posKey })}
                >
                  <span>現在マスで待機（移動を確定）</span>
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
                      <span>★ 禁書解読 完了宣言（勝利）</span>
                      <span>100%</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-btn btn-research"
                    disabled={!isHumanTurn || human.hasActedThisTurn}
                    onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'LIBRARY_STUDY' })}
                  >
                    <span>禁書を解読{libInfo.isRepeat && !libInfo.isMilestoneEligible ? '（連用）' : ''}</span>
                    <span>+{libInfo.points}pt</span>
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
                  <span>{cityInfo.label}</span>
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
                    <span>聖印を奉納して取得</span>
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
                      <span>最終儀式を詠唱（リーチ）</span>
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
                      <span>★ 星霊儀式を完遂（勝利）</span>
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
                  <span>遺跡を探索</span>
                  <span>+{ACTIVE_BALANCE.ruinsGold}G / +1pt</span>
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
                    <span>商取引（資金＋小回復）</span>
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
                      <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>装備（購入すると+8Gボーナス＆行動消費）</div>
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
                            title={eq.description}
                          >
                            <span>[{eq.slot === 'WEAPON' ? '武' : '防'}] {eq.name}</span>
                            <span>{cost}G</span>
                          </button>
                        );
                      })}
                      <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 4 }}>消耗品（最大3枠）</div>
                      {CONSUMABLE_ORDER.map((cid) => {
                        const item = CONSUMABLE_POOL[cid];
                        const cost = computeAdjustedCost(item.price, human, state, ACTIVE_BALANCE, { isCityOrEcon: true });
                        return (
                          <button
                            key={cid}
                            type="button"
                            className="action-btn"
                            style={{ padding: '4px 7px', fontSize: 11 }}
                            disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < cost || human.consumables.length >= 3}
                            onClick={() => onDispatch({ type: 'USE_FACILITY', action: 'MARKET_BUY_ITEM', itemId: cid })}
                            title={item.description}
                          >
                            <span>{item.name}</span>
                            <span>{cost}G</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Combat / Sweep */}
              {canFightTile && enemySource && (
                <div className="action-row">
                  <button
                    type="button"
                    className="btn-danger"
                    style={{ flex: 1 }}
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
                    ⚔ {enemySource === 'DEMON_LORD' ? `魔王戦 (前哨弱体-${Math.min(3, outpostsDefeated) * Math.round(ACTIVE_BALANCE.outpostDebuffRate * 100)}%)` : '戦闘開始'}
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
              )}

              {/* Ult Charge / Trigger */}
              {state.chapter >= 3 && !human.ultUsed && !human.ultCharged && (
                <button
                  type="button"
                  className="action-btn btn-gold"
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'CHARGE_ULT' })}
                  title={meta.ultDesc}
                >
                  <span>奥義準備：{meta.ultName}</span>
                  <span>次T発動</span>
                </button>
              )}
              {human.ultCharged && !human.ultUsed && (
                <button
                  type="button"
                  className="action-btn btn-primary"
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'TRIGGER_ULT', targetTileKey: selectedTileKey ?? undefined })}
                  title={meta.ultDesc}
                >
                  <span>★ 奥義発動：{meta.ultName}</span>
                  <span>今すぐ</span>
                </button>
              )}

              {/* Sabotage targets (distance 0..1) */}
              {sabotageTargets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="action-btn btn-danger"
                  disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < sabCost}
                  onClick={() => onDispatch({ type: 'SABOTAGE', targetPlayerId: t.id })}
                >
                  <span>妨害：{t.name}（減速＋奪取）</span>
                  <span>-{sabCost}G</span>
                </button>
              ))}

              {/* Universal gold convert & rest */}
              <div className="action-row">
                <button
                  type="button"
                  style={{ flex: 1, fontSize: 11.5 }}
                  disabled={!isHumanTurn || human.hasActedThisTurn || Boolean(human.mercenary) || human.gold < mercCost}
                  onClick={() => onDispatch({ type: 'CONVERT_GOLD', option: 'MERCENARY' })}
                  title={`次戦ATK+${ACTIVE_BALANCE.mercenaryAtkBonus} / 耐久+${ACTIVE_BALANCE.mercenaryHpBuffer}`}
                >
                  傭兵雇用 {mercCost}G
                </button>
                <button
                  type="button"
                  style={{ flex: 1, fontSize: 11.5 }}
                  disabled={!isHumanTurn || human.hasActedThisTurn || human.gold < bookCost}
                  onClick={() => onDispatch({ type: 'CONVERT_GOLD', option: 'BUY_BOOK' })}
                  title={`解読+${ACTIVE_BALANCE.buyBookPoints}pt`}
                >
                  古文書 {bookCost}G
                </button>
              </div>

              <div className="action-row">
                <button
                  type="button"
                  style={{ flex: 1 }}
                  disabled={!isHumanTurn || human.hasActedThisTurn}
                  onClick={() => onDispatch({ type: 'REST' })}
                >
                  休息 (+HP / +{human.contracts.includes('C3_IRON_MONOPOLY') ? 0 : ACTIVE_BALANCE.restGold}G)
                </button>
                <button
                  type="button"
                  className={human.hasActedThisTurn ? 'btn-primary' : ''}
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
                  マス情報：{TILE_META[inspectedTile.kind].label} ({inspectedTile.q},{inspectedTile.r})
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
                </div>
              )}
            </section>
          )}

          <section className="card">
            <div className="card-title">
              <span>ライバルAI 方針予告</span>
              <span style={{ fontSize: 10 }}>{human.charId === 'LILIA' ? '千里眼:確定表示' : 'リーチ/奥義のみ確定'}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {state.players
                .filter((p) => !p.isHuman)
                .map((p) => {
                  const pv = aiPreviews[p.id];
                  const rt = ROUTE_META[p.progress.bestRoute];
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
            <span>行動ログ（直近30件）</span>
            <span style={{ fontSize: 10 }}>Seed #{state.seed}</span>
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
    </aside>
  );
};
