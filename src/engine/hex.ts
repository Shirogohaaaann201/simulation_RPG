import type { AxialCoord, PlayerState, TileState } from './types';

export const AXIAL_DIRECTIONS: readonly AxialCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function coordKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseCoordKey(key: string): AxialCoord {
  const [qs, rs] = key.split(',');
  return { q: Number(qs), r: Number(rs) };
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function hexDistanceKeys(aKey: string, bKey: string): number {
  return hexDistance(parseCoordKey(aKey), parseCoordKey(bKey));
}

export function getNeighbors(key: string, tiles: Record<string, TileState>): string[] {
  const c = parseCoordKey(key);
  const out: string[] = [];
  for (const d of AXIAL_DIRECTIONS) {
    const nk = coordKey(c.q + d.q, c.r + d.r);
    if (tiles[nk]) out.push(nk);
  }
  return out;
}

export function isTileSealed(tile: TileState, chapter: 1 | 2 | 3): boolean {
  if (chapter >= 3) return false;
  return tile.kind === 'DEMON_CASTLE' || tile.kind === 'GRAND_CATHEDRAL';
}

export function getTileMoveCost(tile: TileState, forestFree: boolean): number {
  if (tile.kind === 'FOREST' && !forestFree) return 2;
  return 1;
}

export interface ReachableNode {
  key: string;
  cost: number;
  passesCity: boolean;
  path: string[];
}

/**
 * Computes all reachable tiles from player's current position within maxMove.
 * Prefers paths that pass through a CITY when cost ties (supports Garde's passive).
 */
export function computeReachable(
  tiles: Record<string, TileState>,
  startKey: string,
  maxMove: number,
  chapter: 1 | 2 | 3,
  forestFree: boolean
): Record<string, ReachableNode> {
  const startTile = tiles[startKey];
  const startCity = startTile ? startTile.kind === 'CITY' : false;
  const best: Record<string, ReachableNode> = {
    [startKey]: { key: startKey, cost: 0, passesCity: startCity, path: [startKey] },
  };
  const queue: ReachableNode[] = [best[startKey]];

  while (queue.length > 0) {
    queue.sort((a, b) => {
      if (a.cost !== b.cost) return a.cost - b.cost;
      if (a.passesCity !== b.passesCity) return a.passesCity ? -1 : 1;
      return a.key.localeCompare(b.key);
    });
    const cur = queue.shift()!;
    const existing = best[cur.key];
    if (existing && (existing.cost < cur.cost || (existing.cost === cur.cost && existing.passesCity && !cur.passesCity))) {
      continue;
    }

    const neighbors = getNeighbors(cur.key, tiles);
    for (const nk of neighbors) {
      const nt = tiles[nk];
      if (!nt || isTileSealed(nt, chapter)) continue;
      const stepCost = getTileMoveCost(nt, forestFree);
      const nextCost = cur.cost + stepCost;
      if (nextCost > maxMove) continue;
      const nextPassesCity = cur.passesCity || nt.kind === 'CITY';
      const prev = best[nk];
      const isBetter =
        !prev ||
        nextCost < prev.cost ||
        (nextCost === prev.cost && nextPassesCity && !prev.passesCity);
      if (isBetter) {
        const node: ReachableNode = {
          key: nk,
          cost: nextCost,
          passesCity: nextPassesCity,
          path: [...cur.path, nk],
        };
        best[nk] = node;
        queue.push(node);
      }
    }
  }

  return best;
}

/**
 * Shortest step-cost distance between two tiles respecting sealed tiles and forest cost.
 */
export function shortestPathCost(
  tiles: Record<string, TileState>,
  fromKey: string,
  toKey: string,
  chapter: 1 | 2 | 3,
  forestFree: boolean
): number {
  if (fromKey === toKey) return 0;
  const dist: Record<string, number> = { [fromKey]: 0 };
  const queue: Array<{ key: string; cost: number }> = [{ key: fromKey, cost: 0 }];
  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.key === toKey) return cur.cost;
    if (cur.cost > (dist[cur.key] ?? Infinity)) continue;
    for (const nk of getNeighbors(cur.key, tiles)) {
      const nt = tiles[nk];
      if (!nt) continue;
      if (nk !== toKey && isTileSealed(nt, chapter)) continue;
      const nc = cur.cost + getTileMoveCost(nt, forestFree);
      if (nc < (dist[nk] ?? Infinity)) {
        dist[nk] = nc;
        queue.push({ key: nk, cost: nc });
      }
    }
  }
  return 999;
}

/**
 * Converts axial coordinates to SVG pixel center (pointy-top hex).
 */
export function axialToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (q + r / 2);
  const y = size * (3 / 2) * r;
  return { x, y };
}

export function hexPolygonPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    const x = cx + size * Math.cos(angle);
    const y = cy + size * Math.sin(angle);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function hasForestFreeForPlayer(
  player: PlayerState,
  charForestFree: boolean,
  armorId: string | null,
  isStarFestival: boolean
): boolean {
  if (charForestFree || isStarFestival) return true;
  if (player.skills.includes('SK_SWIFT_STEP')) return true;
  if (armorId === 'ARM_WIND_CLOAK') return true;
  return false;
}

export const CITY_NAMES_BY_KEY: Record<string, string> = {
  '2,0': '東港市',
  '2,-2': '北東市',
  '0,-2': '北都',
  '-2,0': '西関市',
  '-2,2': '南西市',
  '0,2': '南都',
};

const KIND_BASE_LABELS: Record<TileState['kind'], string> = {
  DEMON_CASTLE: '魔王城',
  GRAND_CATHEDRAL: '大聖堂',
  OUTPOST: '前哨砦',
  RUINS: '遺跡',
  PHANTOM_ALTAR: '幻の祭壇',
  CITY: '自由都市',
  LIBRARY: '図書館',
  HUNTING_MID: '中級狩場',
  HUNTING_LOW: '初級狩場',
  ALTAR: '祭壇',
  MARKET: '市場',
  FOREST: '深森',
  SPAWN: '拠点',
};

export function getTileShortName(tile: TileState): string {
  if (tile.kind === 'CITY' && CITY_NAMES_BY_KEY[tile.key]) {
    return CITY_NAMES_BY_KEY[tile.key];
  }
  return KIND_BASE_LABELS[tile.kind];
}

export function getTileDisplayName(tile: TileState): string {
  return `${getTileShortName(tile)}(${tile.q},${tile.r})`;
}
