import { ACTIVE_BALANCE } from '../engine/balanceConfig';
import { getTileShortName, isTileSealed } from '../engine/hex';
import { countPlayerCities, countTotalOutpostsDefeated } from '../engine/progress';
import type { GameState, PlayerState } from '../engine/types';

export interface NextStepHint {
  routeLabel: string;
  text: string;
  color: string;
}

/**
 * Pure UI helper computing a concise 1-line recommended next move
 * from the player's current best victory route and gap.
 */
export function computeNextStepHint(state: GameState, human: PlayerState): NextStepHint {
  const b = ACTIVE_BALANCE;
  const myCities = countPlayerCities(state, human.id);

  // Ready-to-win / victory-declaration checks take highest priority
  if (human.researchPoints >= b.researchTargetPoints) {
    return {
      routeLabel: '禁書',
      text: `禁書達成！図書館で完了宣言すると勝利`,
      color: '#38bdf8',
    };
  }
  if (human.seals >= b.ritualSealsRequired) {
    if (state.chapter < 3) {
      return {
        routeLabel: '儀式',
        text: `聖印${b.ritualSealsRequired}個達成！第3章解放後に大聖堂へ`,
        color: '#a78bfa',
      };
    }
    return {
      routeLabel: '儀式',
      text: human.ritualChanted
        ? '準備完了！大聖堂で最終儀式を完遂すると勝利'
        : `聖印${b.ritualSealsRequired}個達成！大聖堂で最終儀式を詠唱`,
      color: '#a78bfa',
    };
  }
  if (myCities.lv2 >= b.diplomacyTargetCities) {
    return {
      routeLabel: '連邦',
      text: `Lv.2を${myCities.lv2}都市確保！次手番開始まで維持で勝利`,
      color: '#f59e0b',
    };
  }

  switch (human.progress.bestRoute) {
    case 'RESEARCH': {
      const gap = Math.max(1, b.researchTargetPoints - human.researchPoints);
      const onLib = state.tiles[human.posKey]?.kind === 'LIBRARY';
      return {
        routeLabel: '禁書',
        text: onLib
          ? `禁書あと${gap}pt：この図書館で解読`
          : `禁書あと${gap}pt：${human.lastLibraryKey ? '別の図書館か古文書' : '図書館で解読'}`,
        color: '#38bdf8',
      };
    }
    case 'DIPLOMACY': {
      const need = Math.max(1, b.diplomacyTargetCities - myCities.lv2);
      const tiles = state.tileOrder.map((k) => state.tiles[k]).filter((t) => t.kind === 'CITY');
      const unlockedLv2 = tiles.find(
        (t) => t.cityOwnerId === human.id && t.cityLevel === 2 && !t.cityLocked
      );
      const lv1City = tiles.find((t) => t.cityOwnerId === human.id && t.cityLevel === 1);
      if (lv1City) {
        return {
          routeLabel: '連邦',
          text: `連邦あと${need}都市：${getTileShortName(lv1City)}をLv.2化`,
          color: '#f59e0b',
        };
      }
      if (unlockedLv2) {
        return {
          routeLabel: '連邦',
          text: `連邦あと${need}都市：${getTileShortName(unlockedLv2)}ロックか新規投資`,
          color: '#f59e0b',
        };
      }
      return {
        routeLabel: '連邦',
        text: `連邦あと${need}都市：自由都市へ投資・買収`,
        color: '#f59e0b',
      };
    }
    case 'RITUAL': {
      const need = Math.max(1, b.ritualSealsRequired - human.seals);
      const altar = state.tileOrder
        .map((k) => state.tiles[k])
        .find(
          (t) =>
            (t.kind === 'ALTAR' || t.kind === 'PHANTOM_ALTAR') &&
            !isTileSealed(t, state.chapter) &&
            !t.altarClaimedBy.includes(human.id)
        );
      return {
        routeLabel: '儀式',
        text: altar
          ? `儀式あと${need}印：未取得の祭壇で奉納/守護戦`
          : `儀式あと${need}印：第3章の幻影祭壇に備える`,
        color: '#a78bfa',
      };
    }
    case 'CONQUEST':
    default: {
      const outposts = countTotalOutpostsDefeated(state);
      const debuffPct = Math.min(3, outposts) * Math.round(b.outpostDebuffRate * 100);
      if (state.chapter < 3) {
        return {
          routeLabel: '武力',
          text: `武力Lv.${human.level}/${b.maxLevel}：狩場・前哨砦で強化`,
          color: '#f43f5e',
        };
      }
      return {
        routeLabel: '武力',
        text:
          outposts < 3
            ? `武力：魔王城(弱体-${debuffPct}%)または前哨砦へ`
            : `武力：弱体-${debuffPct}%の魔王城を討伐`,
        color: '#f43f5e',
      };
    }
  }
}
