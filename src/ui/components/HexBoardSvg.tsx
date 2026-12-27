import React, { useMemo } from 'react';
import { CHAR_META, TILE_META } from '../../engine/contentPools';
import { axialToPixel, getTileShortName, hexPolygonPoints, isTileSealed } from '../../engine/hex';
import type { GameState, PlayerIntentPreview } from '../../engine/types';
import type { ConfirmMode } from '../../platform/storage';
import { TileIcon } from './Icons';

interface HexBoardSvgProps {
  state: GameState;
  reachableKeys: Set<string>;
  selectedTileKey: string | null;
  previewMovePath?: string[];
  aiPreviews: Record<number, PlayerIntentPreview>;
  canHumanMove: boolean;
  confirmMode: ConfirmMode;
  onSelectTile: (key: string) => void;
  onRequestMoveTile: (key: string) => void;
}

const HEX_SIZE = 44;

export const HexBoardSvg: React.FC<HexBoardSvgProps> = ({
  state,
  reachableKeys,
  selectedTileKey,
  previewMovePath,
  aiPreviews,
  canHumanMove,
  confirmMode,
  onSelectTile,
  onRequestMoveTile,
}) => {
  const human = state.players.find((p) => p.isHuman) ?? null;

  const { viewBox, centers } = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const key of state.tileOrder) {
      const t = state.tiles[key];
      const p = axialToPixel(t.q, t.r, HEX_SIZE);
      map[key] = p;
      minX = Math.min(minX, p.x - HEX_SIZE);
      maxX = Math.max(maxX, p.x + HEX_SIZE);
      minY = Math.min(minY, p.y - HEX_SIZE);
      maxY = Math.max(maxY, p.y + HEX_SIZE);
    }
    const pad = 16;
    return {
      viewBox: `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`,
      centers: map,
    };
  }, [state.tileOrder, state.tiles]);

  const playersByTile = useMemo(() => {
    const map: Record<string, typeof state.players> = {};
    for (const p of state.players) {
      if (!map[p.posKey]) map[p.posKey] = [];
      map[p.posKey].push(p);
    }
    return map;
  }, [state.players]);

  const handleTileClick = (key: string) => {
    onSelectTile(key);
    if (canHumanMove && reachableKeys.has(key)) {
      onRequestMoveTile(key);
    }
  };

  const activePlayer = state.players[state.activePlayerIndex];

  return (
    <div className="board-pane">
      {state.phase !== 'GAME_OVER' && activePlayer && (
        <div className="board-banner" style={{ borderColor: activePlayer.color }}>
          {activePlayer.isHuman ? (
            !activePlayer.hasMovedThisTurn ? (
              <span>🟢 あなたの手番：緑枠タップで移動{confirmMode !== 'OFF' ? '確認' : ''}（移動前でも行動可）</span>
            ) : !activePlayer.hasActedThisTurn ? (
              <span>⚡ メイン行動を1つ選択してください{confirmMode === 'ALL' ? '（確認付）' : ''}</span>
            ) : (
              <span>✅ 行動完了 — 「ターン終了」を押してください</span>
            )
          ) : (
            <span>
              <strong style={{ color: activePlayer.color }}>{activePlayer.name}</strong> が思考中…
            </span>
          )}
        </div>
      )}

      <svg className="board-svg" viewBox={viewBox} role="img" aria-label="37ヘックス戦略盤面">
        <defs>
          {state.players.map((p) => (
            <marker
              key={p.id}
              id={`arrow-${p.id}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={p.color} />
            </marker>
          ))}
          <marker
            id="arrow-move-preview"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
          </marker>
        </defs>

        {/* Base Hex Tiles */}
        {state.tileOrder.map((key) => {
          const tile = state.tiles[key];
          const meta = TILE_META[tile.kind];
          const c = centers[key];
          const sealed = isTileSealed(tile, state.chapter);
          const isReachable = canHumanMove && reachableKeys.has(key);
          const isSelected = selectedTileKey === key;
          const cityOwner = tile.cityOwnerId !== null ? state.players[tile.cityOwnerId] : null;
          const altarDone = human ? tile.altarClaimedBy.includes(human.id) : false;
          const outpostDone = tile.kind === 'OUTPOST' && tile.outpostConqueredBy !== null;
          const tileLabel = tile.kind === 'CITY' ? getTileShortName(tile) : meta.shortLabel;

          let stroke = '#33466b';
          let strokeWidth = 1.6;
          if (cityOwner) {
            stroke = cityOwner.color;
            strokeWidth = tile.cityLevel === 2 ? 3.2 : 2.3;
          }
          if (isReachable) {
            stroke = '#10b981';
            strokeWidth = 3;
          }
          if (isSelected) {
            stroke = '#f8fafc';
            strokeWidth = 3.5;
          }

          return (
            <g
              key={key}
              style={{ cursor: 'pointer', opacity: sealed ? 0.62 : 1 }}
              onClick={() => handleTileClick(key)}
            >
              <polygon
                points={hexPolygonPoints(c.x, c.y, HEX_SIZE - 2)}
                fill={meta.bg}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={isReachable && !isSelected ? '5 2' : undefined}
              />

              {/* Subtle center glow for Ch3 landmarks */}
              {(tile.kind === 'DEMON_CASTLE' || tile.kind === 'GRAND_CATHEDRAL' || tile.kind === 'PHANTOM_ALTAR') && (
                <polygon
                  points={hexPolygonPoints(c.x, c.y, HEX_SIZE - 8)}
                  fill="none"
                  stroke={meta.color}
                  strokeOpacity={sealed ? 0.25 : 0.65}
                  strokeWidth="1.2"
                />
              )}

              {/* Icon */}
              <g transform={`translate(${c.x - 9}, ${c.y - 25})`} style={{ pointerEvents: 'none' }}>
                <TileIcon kind={tile.kind} size={tile.kind === 'CITY' ? 17 : 19} color={sealed ? '#64748b' : meta.color} />
              </g>

              {/* Short label */}
              <text
                x={c.x}
                y={c.y + 8}
                textAnchor="middle"
                fill={sealed ? '#94a3b8' : '#f1f5f9'}
                fontSize={tile.kind === 'CITY' ? '9.6' : '10.2'}
                fontWeight="700"
                style={{ pointerEvents: 'none' }}
              >
                {tileLabel}
              </text>

              {/* Tile status badges */}
              {sealed && (
                <text
                  x={c.x}
                  y={c.y + 21}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="8.8"
                  fontWeight="700"
                  style={{ pointerEvents: 'none' }}
                >
                  🔒3章
                </text>
              )}

              {tile.kind === 'CITY' && tile.cityLevel > 0 && (
                <g style={{ pointerEvents: 'none' }}>
                  <rect
                    x={c.x - 21}
                    y={c.y + 12}
                    width="42"
                    height="12.5"
                    rx="4"
                    fill="#0b1120"
                    fillOpacity="0.88"
                    stroke={cityOwner?.color ?? '#fcd34d'}
                    strokeWidth="0.9"
                  />
                  <text
                    x={c.x}
                    y={c.y + 21.5}
                    textAnchor="middle"
                    fill={cityOwner?.color ?? '#fcd34d'}
                    fontSize="8.5"
                    fontWeight="800"
                  >
                    {cityOwner ? `${CHAR_META[cityOwner.charId].shortGlyph}:` : ''}Lv.{tile.cityLevel}{tile.cityLocked ? '🔒' : ''}
                  </text>
                </g>
              )}

              {outpostDone && (
                <text
                  x={c.x}
                  y={c.y + 25}
                  textAnchor="middle"
                  fill="#6ee7b7"
                  fontSize="9"
                  fontWeight="700"
                  style={{ pointerEvents: 'none' }}
                >
                  ✓制圧
                </text>
              )}

              {(tile.kind === 'ALTAR' || tile.kind === 'PHANTOM_ALTAR') && altarDone && (
                <text
                  x={c.x}
                  y={c.y + 25}
                  textAnchor="middle"
                  fill="#c4b5fd"
                  fontSize="9"
                  fontWeight="700"
                  style={{ pointerEvents: 'none' }}
                >
                  ✓取得済
                </text>
              )}

              {tile.kind === 'FOREST' && (
                <text
                  x={c.x}
                  y={c.y + 24}
                  textAnchor="middle"
                  fill="#86efac"
                  fontSize="8.5"
                  style={{ pointerEvents: 'none' }}
                >
                  コスト2
                </text>
              )}
            </g>
          );
        })}

        {/* Preview path line before move confirmation */}
        {previewMovePath && previewMovePath.length >= 2 && (
          <polyline
            points={previewMovePath
              .map((k) => centers[k])
              .filter(Boolean)
              .map((c) => `${c.x},${c.y}`)
              .join(' ')}
            fill="none"
            stroke="#34d399"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            markerEnd="url(#arrow-move-preview)"
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* AI Intent Preview Lines */}
        {Object.entries(aiPreviews).map(([pidStr, intent]) => {
          const p = state.players[Number(pidStr)];
          if (!p || p.isHuman) return null;
          const from = centers[p.posKey];
          const to = centers[intent.targetTileKey];
          if (!from || !to || p.posKey === intent.targetTileKey) return null;
          return (
            <line
              key={`preview-${p.id}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={p.color}
              strokeWidth={intent.isExact ? 2.4 : 1.7}
              strokeOpacity={intent.isExact ? 0.88 : 0.48}
              strokeDasharray={intent.isExact ? undefined : '5 4'}
              markerEnd={`url(#arrow-${p.id})`}
              style={{ pointerEvents: 'none' }}
            />
          );
        })}

        {/* Player Tokens */}
        {Object.entries(playersByTile).map(([key, list]) => {
          const c = centers[key];
          if (!c) return null;
          return list.map((p, idx) => {
            const count = list.length;
            const ox = count === 1 ? c.x + 20 : c.x + (idx - (count - 1) / 2) * 14;
            const oy = count === 1 ? c.y - 21 : c.y - 22;
            const r = count === 1 ? 8.8 : 7.6;
            const isActive = p.id === state.activePlayerIndex && state.phase !== 'GAME_OVER';
            const meta = CHAR_META[p.charId];
            return (
              <g key={`token-${p.id}`} style={{ pointerEvents: 'none' }}>
                {isActive && (
                  <circle
                    cx={ox}
                    cy={oy}
                    r={r + 2.8}
                    fill="none"
                    stroke="#f8fafc"
                    strokeWidth="2"
                    opacity="0.92"
                  />
                )}
                <circle
                  cx={ox}
                  cy={oy}
                  r={r}
                  fill={p.color}
                  stroke="#0b1120"
                  strokeWidth="1.8"
                />
                <text
                  x={ox}
                  y={oy + 3.4}
                  textAnchor="middle"
                  fill="#0b1120"
                  fontSize={count === 1 ? '10' : '9'}
                  fontWeight="900"
                >
                  {meta.shortGlyph}
                </text>
                {p.sabotageImmune && (
                  <circle cx={ox + 7} cy={oy - 7} r="3.5" fill="#38bdf8" stroke="#0b1120" strokeWidth="1" />
                )}
                {p.ultCharged && (
                  <circle cx={ox - 7} cy={oy - 7} r="4" fill="#fbbf24" stroke="#0b1120" strokeWidth="1" />
                )}
              </g>
            );
          });
        })}
      </svg>

      <div className="board-legend">
        <span><strong style={{ color: '#f8fafc' }}>白枠</strong>：選択中</span>
        <span><strong style={{ color: '#10b981' }}>緑破線</strong>：到達可</span>
        <span><strong>実線矢印</strong>：AI確定予告</span>
        <span><strong>破線矢印</strong>：AI方針</span>
        <span><strong style={{ color: '#38bdf8' }}>青点</strong>：免疫</span>
        <span><strong style={{ color: '#fbbf24' }}>金点</strong>：奥義準備</span>
      </div>
    </div>
  );
};
