import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getNextAiCommand } from '../ai';
import { ACTIVE_BALANCE } from '../balanceConfig';
import { createCombatState, stepCombat } from '../combat';
import { CHAR_META, TILE_META } from '../contentPools';
import { applyCommand, createInitialState } from '../engine';
import { getTileDisplayName } from '../hex';
import { decideJudgeWinner } from '../progress';

describe('Multi-Victory Strategy RPG Core Engine', () => {
  it('generates exactly 37 hexes for R=3 and is deterministically reproducible by seed', () => {
    const a = createInitialState({ seed: 4242, maxRounds: 18, humanCharId: 'VARGAS', shuffleSeats: false });
    const b = createInitialState({ seed: 4242, maxRounds: 18, humanCharId: 'VARGAS', shuffleSeats: false });

    expect(a.tileOrder.length).toBe(37);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));

    const c = createInitialState({ seed: 9999, maxRounds: 18, humanCharId: 'VARGAS', shuffleSeats: false });
    expect(c.ch2ThemeCandidates).not.toEqual(undefined);
    expect(JSON.stringify(a.tiles)).not.toBe(JSON.stringify(c.tiles));
  });

  it('survives full JSON serialization round-trip mid-game identically', () => {
    let s1 = createInitialState({ seed: 777, maxRounds: 12, humanCharId: null, shuffleSeats: true });
    for (let i = 0; i < 20 && s1.phase !== 'GAME_OVER'; i++) {
      s1 = applyCommand(s1, getNextAiCommand(s1)).nextState;
    }
    let s2 = JSON.parse(JSON.stringify(s1));
    for (let i = 0; i < 20 && s1.phase !== 'GAME_OVER'; i++) {
      const c1 = getNextAiCommand(s1);
      const c2 = getNextAiCommand(s2);
      expect(c1).toEqual(c2);
      s1 = applyCommand(s1, c1).nextState;
      s2 = applyCommand(s2, c2).nextState;
    }
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));
  });

  it('enforces 1-round sabotage immunity until target next turn ends', () => {
    let s = createInitialState({ seed: 101, maxRounds: 18, humanCharId: 'VARGAS', shuffleSeats: false });
    // Put P1 adjacent to P0 with enough gold
    const p0 = s.players[0];
    const p1 = s.players[1];
    p1.posKey = p0.posKey;
    p0.gold = 50;
    p1.gold = 40;

    const r1 = applyCommand(s, { type: 'SABOTAGE', targetPlayerId: p1.id });
    expect(r1.ok).toBe(true);
    expect(r1.nextState.players[1].sabotageImmune).toBe(true);
    expect(r1.nextState.players[1].movePenalty).toBe(1);
    expect(r1.nextState.players[1].gold).toBe(25);

    // Next actor P1 ends turn -> immunity clears at end of P1's turn
    let sNext = applyCommand(r1.nextState, { type: 'END_TURN' }).nextState;
    expect(sNext.activePlayerIndex).toBe(1);
    sNext = applyCommand(sNext, { type: 'END_TURN' }).nextState;
    expect(sNext.players[1].sabotageImmune).toBe(false);

    // Before P1's turn ends, sabotage must be rejected
    const blocked = createInitialState({ seed: 202, maxRounds: 18, humanCharId: 'VARGAS', shuffleSeats: false });
    blocked.players[1].posKey = blocked.players[0].posKey;
    blocked.players[1].sabotageImmune = true;
    blocked.players[0].gold = 50;
    const rBlocked = applyCommand(blocked, { type: 'SABOTAGE', targetPlayerId: 1 });
    expect(rBlocked.ok).toBe(false);
  });

  it('checks Diplomacy hold victory at start of player turn', () => {
    let s = createInitialState({ seed: 303, maxRounds: 18, humanCharId: 'GARDE', shuffleSeats: false });
    const cityTiles = Object.values(s.tiles).filter((t) => t.kind === 'CITY');
    for (let i = 0; i < 4; i++) {
      cityTiles[i].cityOwnerId = 0;
      cityTiles[i].cityLevel = 2;
    }
    // End P0 -> P1 -> P2 -> P3 -> P0 starts turn and should win Diplomacy
    for (let t = 0; t < 4; t++) {
      s = applyCommand(s, { type: 'END_TURN' }).nextState;
    }
    expect(s.phase).toBe('GAME_OVER');
    expect(s.winner?.playerId).toBe(0);
    expect(s.winner?.route).toBe('DIPLOMACY');
    expect(s.winner?.isNaturalVictory).toBe(true);
  });

  it('resolves judge tiebreaks in strict priority order (max -> total -> level -> gold -> roll)', () => {
    const s = createInitialState({ seed: 404, maxRounds: 18, humanCharId: null });
    const [p0, p1, p2, p3] = s.players;
    p0.progress = { CONQUEST: 60, RESEARCH: 20, DIPLOMACY: 0, RITUAL: 0, max: 60, total: 80, bestRoute: 'CONQUEST' };
    p1.progress = { CONQUEST: 60, RESEARCH: 30, DIPLOMACY: 0, RITUAL: 0, max: 60, total: 90, bestRoute: 'CONQUEST' };
    p2.progress = { CONQUEST: 40, RESEARCH: 0, DIPLOMACY: 0, RITUAL: 0, max: 40, total: 40, bestRoute: 'CONQUEST' };
    p3.progress = { CONQUEST: 40, RESEARCH: 0, DIPLOMACY: 0, RITUAL: 0, max: 40, total: 40, bestRoute: 'CONQUEST' };
    expect(decideJudgeWinner(s.players, () => 0).playerId).toBe(1);

    // Same max & total -> higher level wins
    p0.progress.total = 90;
    p0.level = 7;
    p1.level = 5;
    expect(decideJudgeWinner(s.players, () => 0).playerId).toBe(0);

    // Same max, total & level -> higher gold wins
    p1.level = 7;
    p0.gold = 100;
    p1.gold = 150;
    expect(decideJudgeWinner(s.players, () => 0).playerId).toBe(1);
  });

  it('keeps src/engine/ completely free of DOM, React, localStorage, and Math.random', () => {
    const engineDir = join(process.cwd(), 'src', 'engine');
    const files = readdirSync(engineDir).filter((f) => f.endsWith('.ts'));
    const forbidden = [/\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/, /Math\.random\s*\(/, /from\s+['"]react['"]/];

    for (const file of files) {
      const content = readFileSync(join(engineDir, file), 'utf8');
      for (const rx of forbidden) {
        expect(rx.test(content), `${file} matched forbidden pattern ${rx}`).toBe(false);
      }
    }
  });

  it('keeps CHAR_META and TILE_META descriptions synchronized with ACTIVE_BALANCE', () => {
    expect(TILE_META.LIBRARY.desc).toContain(`${ACTIVE_BALANCE.researchTargetPoints}pt`);
    expect(TILE_META.OUTPOST.desc).toContain(`${ACTIVE_BALANCE.outpostGold}G`);
    expect(TILE_META.OUTPOST.desc).toContain(`-${Math.round(ACTIVE_BALANCE.outpostDebuffRate * 100)}%`);
    expect(TILE_META.ALTAR.desc).toContain(`${ACTIVE_BALANCE.altarPayGold}G`);
    expect(TILE_META.MARKET.desc).toContain(`+${ACTIVE_BALANCE.marketGold}G`);
    expect(TILE_META.CITY.desc).toContain(`${ACTIVE_BALANCE.cityLv1Cost}G`);

    expect(CHAR_META.GARDE.passiveDesc).toContain(`+${ACTIVE_BALANCE.chars.GARDE.cityPassGold}G`);
    expect(CHAR_META.GARDE.passiveDesc).toContain(`-${Math.round(ACTIVE_BALANCE.chars.GARDE.discountRate * 100)}%`);
    expect(CHAR_META.VARGAS.passiveDesc).toContain(`+${Math.round((ACTIVE_BALANCE.chars.VARGAS.winGoldMult - 1) * 100)}%`);
    expect(CHAR_META.CELESTIA.weaknessDesc).toContain(`${Math.round((ACTIVE_BALANCE.chars.CELESTIA.winGoldMult - 1) * 100)}%`);
  });

  it('assigns readable unique names to all 6 cities', () => {
    const s = createInitialState({ seed: 123, maxRounds: 18, humanCharId: 'VARGAS' });
    const cities = Object.values(s.tiles).filter((t) => t.kind === 'CITY');
    expect(cities.length).toBe(6);
    const names = new Set(cities.map((c) => getTileDisplayName(c)));
    expect(names.size).toBe(6);
    expect([...names].every((n) => !n.startsWith('自由都市'))).toBe(true);
  });

  it('raises enemy GUARD shield before player attack and applies BUFF_SELF atkBuff cleanly', () => {
    const s = createInitialState({ seed: 555, maxRounds: 18, humanCharId: 'VARGAS' });
    const p = s.players[0];
    p.atk = 15;
    const combat = createCombatState(
      p,
      {
        name: 'テスト兵',
        sourceKind: 'HUNTING_LOW',
        archetype: 'BRUTE',
        tileKey: p.posKey,
        hp: 40,
        maxHp: 40,
        atk: 10,
        shield: 0,
        goldReward: 20,
        statuses: { poison: 0, vulnerable: 0, weakened: 0 },
        chargeBonus: 0,
        outpostDebuffCount: 0,
        intents: [
          { kind: 'GUARD', label: '剛殻防御', baseDamage: 5, shieldGain: 6 },
          { kind: 'BUFF_SELF', label: '雄叫び', baseDamage: 8, shieldGain: 0, atkBuff: 0.25 },
          { kind: 'STRIKE', label: '打撃', baseDamage: 8, shieldGain: 0 },
        ],
      },
      null
    );

    // Turn 1: enemy raises shield 6 BEFORE player's 15 ATK -> deals 9 damage
    const r1 = stepCombat(combat, { kind: 'ATTACK' }, p, ACTIVE_BALANCE, 123);
    expect(r1.combat.enemy.hp).toBe(31);
    expect(r1.combat.enemy.shield).toBe(0); // reset at end of turn

    // Turn 2: enemy BUFF_SELF (+0.25) raises baseDamage 8 -> 10 before dealing damage
    const startHp = r1.combat.playerHp;
    const r2 = stepCombat(r1.combat, { kind: 'ATTACK' }, p, ACTIVE_BALANCE, r1.nextRngState);
    expect(startHp - r2.combat.playerHp).toBe(10);
  });

  it('keeps sabotage HP untouched and logs exact target loss vs actor gain', () => {
    const s = createInitialState({ seed: 606, maxRounds: 18, humanCharId: 'VARGAS', shuffleSeats: false });
    const p0 = s.players[0];
    const p1 = s.players[1];
    p1.posKey = p0.posKey;
    p0.gold = 50;
    p1.gold = 40;
    p1.contracts.push('C2_SHADOW_LEDGER'); // target loses +5G extra
    const hpBefore = p1.hp;

    const res = applyCommand(s, { type: 'SABOTAGE', targetPlayerId: p1.id });
    expect(res.ok).toBe(true);
    expect(res.nextState.players[1].hp).toBe(hpBefore);
    expect(res.nextState.players[1].gold).toBe(20); // -20G (15 + 5 extra)
    expect(res.nextState.players[0].gold).toBe(45); // 50 - 20 + 15 gain
    expect(res.nextState.log.at(-1)?.text).toContain('相手-20G・自分+15G');
  });
});
