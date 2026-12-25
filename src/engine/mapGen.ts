import { coordKey, hexDistance } from './hex';
import { shuffle } from './prng';
import type { TileKind, TileState } from './types';

function makeTile(q: number, r: number, kind: TileKind): TileState {
  const key = coordKey(q, r);
  const ring = hexDistance({ q: 0, r: 0 }, { q, r });
  return {
    key,
    q,
    r,
    kind,
    originalKind: kind,
    ring,
    cityOwnerId: null,
    cityLevel: 0,
    cityLocked: false,
    outpostConqueredBy: null,
    ruinsClaimedByChapter: {},
    altarClaimedBy: [],
    spawnOwnerId: null,
  };
}

export interface MapGenResult {
  tiles: Record<string, TileState>;
  tileOrder: string[];
  spawnKeys: string[];
  nextRngState: number;
}

/**
 * Generates the R=3 (37 hexes) board per game_spec.md section 6,
 * or R=4 (61 hexes) if hexRadius === 4.
 */
export function generateMap(hexRadius: 3 | 4, rngState: number): MapGenResult {
  let rng = rngState;
  const tiles: Record<string, TileState> = {};

  const put = (q: number, r: number, kind: TileKind) => {
    const t = makeTile(q, r, kind);
    tiles[t.key] = t;
  };

  // d=0 (1)
  put(0, 0, 'DEMON_CASTLE');

  // d=1 (6)
  put(0, -1, 'GRAND_CATHEDRAL');
  put(1, -1, 'OUTPOST');
  put(-1, 0, 'OUTPOST');
  put(0, 1, 'OUTPOST');
  put(1, 0, 'RUINS');
  put(-1, 1, 'RUINS');

  // d=2 (12): 6 corners are CITY, 6 edge midpoints shuffle LIBRARY x4 + HUNTING_MID x2
  const cityCoords: Array<[number, number]> = [
    [2, 0],
    [2, -2],
    [0, -2],
    [-2, 0],
    [-2, 2],
    [0, 2],
  ];
  for (const [q, r] of cityCoords) put(q, r, 'CITY');

  const midCoords: Array<[number, number]> = [
    [2, -1],
    [1, -2],
    [-2, 1],
    [-1, 2],
    [1, 1],
    [-1, -1],
  ];
  const midKindsRes = shuffle<TileKind>(rng, [
    'LIBRARY',
    'LIBRARY',
    'LIBRARY',
    'LIBRARY',
    'HUNTING_MID',
    'HUNTING_MID',
  ]);
  rng = midKindsRes.nextState;
  for (let i = 0; i < midCoords.length; i++) {
    put(midCoords[i][0], midCoords[i][1], midKindsRes.value[i]);
  }

  // d=3 (18)
  const spawnCoordsR3: Array<[number, number]> = [
    [3, 0],
    [2, -3],
    [-3, 0],
    [-2, 3],
  ];
  const altarCoordsR3: Array<[number, number]> = [
    [3, -2],
    [-1, -2],
    [-3, 2],
    [1, 2],
  ];
  const lowCoordsR3: Array<[number, number]> = [
    [3, -1],
    [1, -3],
    [-3, 1],
    [-1, 3],
  ];
  const marketCoordsR3: Array<[number, number]> = [
    [0, -3],
    [0, 3],
  ];
  const forestCoordsR3: Array<[number, number]> = [
    [3, -3],
    [-2, -1],
    [-3, 3],
    [2, 1],
  ];

  for (const [q, r] of altarCoordsR3) put(q, r, 'ALTAR');
  for (const [q, r] of lowCoordsR3) put(q, r, 'HUNTING_LOW');
  for (const [q, r] of marketCoordsR3) put(q, r, 'MARKET');
  for (const [q, r] of forestCoordsR3) put(q, r, 'FOREST');

  let spawnKeys: string[];
  if (hexRadius === 3) {
    for (const [q, r] of spawnCoordsR3) put(q, r, 'SPAWN');
    spawnKeys = spawnCoordsR3.map(([q, r]) => coordKey(q, r));
  } else {
    // R=4 fallback: turn R=3 spawns into outer facilities and add d=4 ring (24 tiles)
    for (const [q, r] of spawnCoordsR3) put(q, r, 'HUNTING_MID');
    const ring4: Array<[number, number]> = [];
    for (let q = -4; q <= 4; q++) {
      for (let r = -4; r <= 4; r++) {
        if (hexDistance({ q: 0, r: 0 }, { q, r }) === 4) {
          ring4.push([q, r]);
        }
      }
    }
    const spawnsR4: Array<[number, number]> = [
      [4, 0],
      [0, -4],
      [-4, 0],
      [0, 4],
    ];
    const spawnSet = new Set(spawnsR4.map(([q, r]) => coordKey(q, r)));
    const remaining = ring4.filter(([q, r]) => !spawnSet.has(coordKey(q, r)));
    const pool: TileKind[] = [
      'ALTAR',
      'ALTAR',
      'LIBRARY',
      'LIBRARY',
      'MARKET',
      'MARKET',
      'HUNTING_LOW',
      'HUNTING_LOW',
      'HUNTING_LOW',
      'HUNTING_LOW',
      'HUNTING_LOW',
      'HUNTING_LOW',
      'FOREST',
      'FOREST',
      'FOREST',
      'FOREST',
      'FOREST',
      'FOREST',
      'RUINS',
      'RUINS',
    ];
    const shuffled = shuffle<TileKind>(rng, pool);
    rng = shuffled.nextState;
    for (const [q, r] of spawnsR4) put(q, r, 'SPAWN');
    for (let i = 0; i < remaining.length; i++) {
      put(remaining[i][0], remaining[i][1], shuffled.value[i % shuffled.value.length]);
    }
    spawnKeys = spawnsR4.map(([q, r]) => coordKey(q, r));
  }

  // Deterministic tile rendering order (top-to-bottom, left-to-right)
  const tileOrder = Object.values(tiles)
    .sort((a, b) => (a.r !== b.r ? a.r - b.r : a.q - b.q))
    .map((t) => t.key);

  return { tiles, tileOrder, spawnKeys, nextRngState: rng };
}
