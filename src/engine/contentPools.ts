import { ACTIVE_BALANCE, type BalanceConfig } from './balanceConfig';
import type {
  CharId,
  ConsumableDef,
  ConsumableId,
  ContractDef,
  ContractId,
  EquipmentDef,
  EraThemeDef,
  EraThemeId,
  SkillDef,
  SkillId,
  VictoryRoute,
} from './types';

function pctGainLabel(mult: number): string {
  const diff = Math.round((mult - 1) * 100);
  if (diff > 0) return `+${diff}%`;
  if (diff < 0) return `${diff}%`;
  return '±0%';
}

export function buildCharMeta(balance: BalanceConfig): Record<CharId, CharacterMeta> {
  const v = balance.chars.VARGAS;
  const l = balance.chars.LILIA;
  const g = balance.chars.GARDE;
  const c = balance.chars.CELESTIA;
  return {
    VARGAS: {
      id: 'VARGAS',
      name: 'ヴァルガス',
      title: '歴戦の紅騎士',
      color: '#f43f5e',
      shortGlyph: 'V',
      passiveName: '戦利品の威光',
      passiveDesc: `戦闘勝利G${pctGainLabel(v.winGoldMult)}。勝利後、次回の解読+1ptまたは都市系-${balance.vargasWorkBoostGoldDiscount}G。`,
      weaknessName: '不退転',
      weaknessDesc: `戦闘逃走に${balance.vargasFleeGoldCost}G消費＋${Math.round(balance.vargasFleeHitChance * 100)}%で敵追撃を受ける。`,
      ultName: '一騎当千',
      ultDesc: 'HP35%回復＋再移動2＋このターンの戦闘ATK+12・初期SHD+15で強襲。',
      signatureSkillId: 'CHAR_VARGAS_CLEAVE',
      recommendedRoute: 'CONQUEST',
    },
    LILIA: {
      id: 'LILIA',
      name: 'リリア',
      title: '星見の魔導師',
      color: '#38bdf8',
      shortGlyph: 'L',
      passiveName: '星見の千里眼',
      passiveDesc: '通常AIの確定移動先を先読み＋次章時代テーマを2択に絞る。',
      weaknessName: '華奢な体躯',
      weaknessDesc: `最大HPが低め（初期${l.hp} / 成長+${l.hpGain}）。`,
      ultName: '真理の跳躍',
      ultDesc: '解放済み任意マスへ転移し、解読+4pt（到達済み図書館なら即完了可）。',
      signatureSkillId: 'CHAR_LILIA_PULSE',
      recommendedRoute: 'RESEARCH',
    },
    GARDE: {
      id: 'GARDE',
      name: 'ガルド',
      title: '黄金の大商会主',
      color: '#f59e0b',
      shortGlyph: 'G',
      passiveName: '黄金の融通',
      passiveDesc: `都市通過/滞在で+${g.cityPassGold}G（1T上限${g.cityPassGold}G）・全資金消費-${Math.round(g.discountRate * 100)}%。`,
      weaknessName: '傭兵頼み',
      weaknessDesc: `基礎攻撃の伸びが控えめ（成長+${g.atkGain}）。`,
      ultName: '大資本投下',
      ultDesc: '+35G獲得＋距離2以内の都市1つをロック無視・無料で自Lv.2(ロック付)化。',
      signatureSkillId: 'CHAR_GARDE_BRIBE',
      recommendedRoute: 'DIPLOMACY',
    },
    CELESTIA: {
      id: 'CELESTIA',
      name: 'セレスティア',
      title: '蒼穹の巡礼者',
      color: '#a78bfa',
      shortGlyph: 'C',
      passiveName: '追い風の加護',
      passiveDesc: `基本移動力${c.move}、森コスト無視、敗北時の移動ペナルティ免除。`,
      weaknessName: '清貧の戒律',
      weaknessDesc: `戦闘勝利Gが${pctGainLabel(c.winGoldMult)}。`,
      ultName: '神速の巡礼',
      ultDesc: `大聖堂へ転移し、聖印<${balance.ritualSealsRequired}なら+1獲得、到達済みなら即座に儀式詠唱完了。`,
      signatureSkillId: 'CHAR_CELESTIA_GALE',
      recommendedRoute: 'RITUAL',
    },
  };
}

export interface CharacterMeta {
  id: CharId;
  name: string;
  title: string;
  color: string;
  shortGlyph: string;
  passiveName: string;
  passiveDesc: string;
  weaknessName: string;
  weaknessDesc: string;
  ultName: string;
  ultDesc: string;
  signatureSkillId: SkillId;
  recommendedRoute: VictoryRoute;
}

export const CHAR_META: Record<CharId, CharacterMeta> = buildCharMeta(ACTIVE_BALANCE);

export const CHAR_ORDER: readonly CharId[] = ['VARGAS', 'LILIA', 'GARDE', 'CELESTIA'];

export const ROUTE_META: Record<VictoryRoute, { name: string; color: string; shortName: string }> = {
  CONQUEST: { name: '武力制覇', color: '#f43f5e', shortName: '武力' },
  RESEARCH: { name: '禁書解読', color: '#38bdf8', shortName: '禁書' },
  DIPLOMACY: { name: '連邦盟主', color: '#f59e0b', shortName: '連邦' },
  RITUAL: { name: '星霊儀式', color: '#a78bfa', shortName: '儀式' },
};

export const ROUTE_ORDER: readonly VictoryRoute[] = ['CONQUEST', 'RESEARCH', 'DIPLOMACY', 'RITUAL'];

export const SKILL_POOL: Record<SkillId, SkillDef> = {
  CHAR_VARGAS_CLEAVE: {
    id: 'CHAR_VARGAS_CLEAVE',
    name: '紅蓮烈斬',
    kind: 'ACTIVE',
    description: '1.45倍ダメージ＋敵を脆弱(1手)にする。',
    maxCooldown: 0,
    oncePerCombat: true,
    tag: 'COMBAT',
  },
  CHAR_LILIA_PULSE: {
    id: 'CHAR_LILIA_PULSE',
    name: '星辰の脈動',
    kind: 'ACTIVE',
    description: 'SHD無視の1.15倍ダメージ＋自身SHDをATK×0.6獲得。',
    maxCooldown: 0,
    oncePerCombat: true,
    tag: 'COMBAT',
  },
  CHAR_GARDE_BRIBE: {
    id: 'CHAR_GARDE_BRIBE',
    name: '黄金の撹乱',
    kind: 'ACTIVE',
    description: '1.0倍ダメージ＋敵を脱力(2手)＋勝利時追加10G。',
    maxCooldown: 0,
    oncePerCombat: true,
    tag: 'ECON',
  },
  CHAR_CELESTIA_GALE: {
    id: 'CHAR_CELESTIA_GALE',
    name: '疾風聖光',
    kind: 'ACTIVE',
    description: '1.2倍ダメージ＋自身のHPをATK×0.8回復。',
    maxCooldown: 0,
    oncePerCombat: true,
    tag: 'RITUAL',
  },
  SK_POISON_BLADE: {
    id: 'SK_POISON_BLADE',
    name: '毒牙の一撃',
    kind: 'ACTIVE',
    description: '0.9倍ダメージ＋毒(毎手6固定ダメ)を付与。',
    maxCooldown: 2,
    oncePerCombat: false,
    tag: 'COMBAT',
  },
  SK_WEAKEN_STRIKE: {
    id: 'SK_WEAKEN_STRIKE',
    name: '威圧の構え',
    kind: 'ACTIVE',
    description: '0.95倍ダメージ＋敵を脱力(2手)にする。',
    maxCooldown: 2,
    oncePerCombat: false,
    tag: 'COMBAT',
  },
  SK_SHIELD_PIERCE: {
    id: 'SK_SHIELD_PIERCE',
    name: '破盾貫通撃',
    kind: 'ACTIVE',
    description: '敵SHDを完全に無視して1.25倍ダメージ。',
    maxCooldown: 0,
    oncePerCombat: true,
    tag: 'COMBAT',
  },
  SK_HEAVY_RUSH: {
    id: 'SK_HEAVY_RUSH',
    name: '剛力強襲',
    kind: 'ACTIVE',
    description: '1.65倍ダメージ（1戦闘1回）。',
    maxCooldown: 0,
    oncePerCombat: true,
    tag: 'COMBAT',
  },
  SK_BATTLE_MEND: {
    id: 'SK_BATTLE_MEND',
    name: '戦陣の活法',
    kind: 'PASSIVE',
    description: '戦闘勝利時に最大HPの20%を自動回復。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'COMBAT',
  },
  SK_IRON_WALL: {
    id: 'SK_IRON_WALL',
    name: '鉄壁の初動',
    kind: 'PASSIVE',
    description: '毎戦闘の開始時にSHD+8を得る。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'COMBAT',
  },
  SK_SCHOLAR_INVEST: {
    id: 'SK_SCHOLAR_INVEST',
    name: '文化後援',
    kind: 'PASSIVE',
    description: '都市への投資・強化・買収成功時に解読+1pt。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'RESEARCH',
  },
  SK_LIBRARY_MASTER: {
    id: 'SK_LIBRARY_MASTER',
    name: '速読の極意',
    kind: 'PASSIVE',
    description: '同じ図書館の連続利用ペナルティを無効化（pt減なし）。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'RESEARCH',
  },
  SK_SWIFT_STEP: {
    id: 'SK_SWIFT_STEP',
    name: '健脚の踏破',
    kind: 'PASSIVE',
    description: '移動力+1、さらに森の移動コストを無視。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'MOVE',
  },
  SK_MERC_CAPTAIN: {
    id: 'SK_MERC_CAPTAIN',
    name: '兵站掌握',
    kind: 'PASSIVE',
    description: '全ゴールド消費が-10%（他割引と加算、上限45%）。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'ECON',
  },
  SK_ALTAR_BLESS: {
    id: 'SK_ALTAR_BLESS',
    name: '星霊の加護',
    kind: 'PASSIVE',
    description: '聖印取得時にHP全回復＋15G獲得。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'RITUAL',
  },
  SK_WAR_SPOILS: {
    id: 'SK_WAR_SPOILS',
    name: '略奪の才覚',
    kind: 'PASSIVE',
    description: '戦闘勝利時の獲得G+25%。',
    maxCooldown: 0,
    oncePerCombat: false,
    tag: 'ECON',
  },
};

export const DRAFTABLE_SKILL_IDS: readonly SkillId[] = [
  'SK_POISON_BLADE',
  'SK_WEAKEN_STRIKE',
  'SK_SHIELD_PIERCE',
  'SK_HEAVY_RUSH',
  'SK_BATTLE_MEND',
  'SK_IRON_WALL',
  'SK_SCHOLAR_INVEST',
  'SK_LIBRARY_MASTER',
  'SK_SWIFT_STEP',
  'SK_MERC_CAPTAIN',
  'SK_ALTAR_BLESS',
  'SK_WAR_SPOILS',
];

export const EQUIPMENT_POOL: Record<string, EquipmentDef> = {
  WPN_IRON_BLADE: {
    id: 'WPN_IRON_BLADE',
    name: '鍛鋼の長剣',
    slot: 'WEAPON',
    price: 35,
    atkBonus: 3,
    hpBonus: 0,
    startShield: 0,
    description: 'ATK+3。',
  },
  WPN_VENOM_DAGGER: {
    id: 'WPN_VENOM_DAGGER',
    name: '瘴気の短剣',
    slot: 'WEAPON',
    price: 45,
    atkBonus: 2,
    hpBonus: 0,
    startShield: 0,
    description: 'ATK+2。攻撃時に毒(4)を付与。',
    passiveTag: 'POISON_EDGE',
  },
  WPN_SAGE_ROD: {
    id: 'WPN_SAGE_ROD',
    name: '賢者の錫杖',
    slot: 'WEAPON',
    price: 50,
    atkBonus: 2,
    hpBonus: 0,
    startShield: 0,
    description: 'ATK+2。図書館の解読+1pt(1/2確率で追加)。',
    passiveTag: 'RESEARCH_UP',
  },
  WPN_STORM_HALBERD: {
    id: 'WPN_STORM_HALBERD',
    name: '竜討ちの戟',
    slot: 'WEAPON',
    price: 70,
    atkBonus: 6,
    hpBonus: 0,
    startShield: 0,
    description: 'ATK+6。',
  },
  WPN_MERCHANT_SEAL: {
    id: 'WPN_MERCHANT_SEAL',
    name: '黄金の戦槌',
    slot: 'WEAPON',
    price: 55,
    atkBonus: 4,
    hpBonus: 0,
    startShield: 0,
    description: 'ATK+4。戦闘勝利G+15%。',
    passiveTag: 'GOLD_BONUS',
  },
  ARM_LEATHER_MAIL: {
    id: 'ARM_LEATHER_MAIL',
    name: '旅人の革鎧',
    slot: 'ARMOR',
    price: 32,
    atkBonus: 0,
    hpBonus: 8,
    startShield: 4,
    description: '最大HP+8・戦闘開始SHD+4。',
  },
  ARM_GUARD_PLATE: {
    id: 'ARM_GUARD_PLATE',
    name: '蒼銀の胸当て',
    slot: 'ARMOR',
    price: 55,
    atkBonus: 0,
    hpBonus: 14,
    startShield: 8,
    description: '最大HP+14・戦闘開始SHD+8。',
    passiveTag: 'GUARD_UP',
  },
  ARM_WIND_CLOAK: {
    id: 'ARM_WIND_CLOAK',
    name: '風切りの外套',
    slot: 'ARMOR',
    price: 48,
    atkBonus: 0,
    hpBonus: 6,
    startShield: 4,
    description: '最大HP+6・開始SHD+4・森コスト無視。',
    passiveTag: 'FOREST_FREE',
  },
  ARM_THORN_VEST: {
    id: 'ARM_THORN_VEST',
    name: '棘の呪鎧',
    slot: 'ARMOR',
    price: 52,
    atkBonus: 0,
    hpBonus: 10,
    startShield: 5,
    description: '最大HP+10・開始SHD+5・被弾時敵に4反射。',
    passiveTag: 'THORNS',
  },
};

export const EQUIPMENT_ORDER: readonly string[] = Object.keys(EQUIPMENT_POOL);

export const CONSUMABLE_POOL: Record<ConsumableId, ConsumableDef> = {
  POTION: {
    id: 'POTION',
    name: '回復薬',
    price: 18,
    description: 'HPを最大HPの40%回復する。',
    usableInCombat: true,
    usableOnMap: true,
  },
  SMOKE_BOMB: {
    id: 'SMOKE_BOMB',
    name: '煙玉',
    price: 20,
    description: '戦闘からペナルティなしで確実に逃走。',
    usableInCombat: true,
    usableOnMap: false,
  },
  POISON_FLASK: {
    id: 'POISON_FLASK',
    name: '毒瓶',
    price: 22,
    description: '敵に毒(8)を即時付与。',
    usableInCombat: true,
    usableOnMap: false,
  },
  SWIFT_FEATHER: {
    id: 'SWIFT_FEATHER',
    name: '迅速の羽',
    price: 24,
    description: 'このターンの移動力+2（移動前に使用可）。',
    usableInCombat: false,
    usableOnMap: true,
  },
  SCROLL_FRAGMENT: {
    id: 'SCROLL_FRAGMENT',
    name: '古文書片',
    price: 38,
    description: 'どこでも禁書解読+1pt。',
    usableInCombat: false,
    usableOnMap: true,
  },
};

export const CONSUMABLE_ORDER: readonly ConsumableId[] = [
  'POTION',
  'SMOKE_BOMB',
  'POISON_FLASK',
  'SWIFT_FEATHER',
  'SCROLL_FRAGMENT',
];

export const ERA_THEMES: Record<EraThemeId, EraThemeDef> = {
  CH2_DEMON_TIDE: {
    id: 'CH2_DEMON_TIDE',
    chapter: 2,
    name: '魔潮の時代',
    shortDesc: '敵HP/ATK+10%・勝利G+35%',
    detailDesc: '魔物が活性化する代わりに戦利品が豪華になる。',
  },
  CH2_GOLDEN_VOYAGE: {
    id: 'CH2_GOLDEN_VOYAGE',
    chapter: 2,
    name: '黄金の航海期',
    shortDesc: '市場/都市収益+10G・買収+15%',
    detailDesc: '交易が盛んになり、市場・休息と都市通過収益が上昇。',
  },
  CH2_FORBIDDEN_FLOOD: {
    id: 'CH2_FORBIDDEN_FLOOD',
    chapter: 2,
    name: '禁書の氾濫',
    shortDesc: '図書館連用ペナ解除・解読+1pt(1/3)',
    detailDesc: '各地に写本が溢れ、同じ図書館でも減点されない。',
  },
  CH2_STAR_FESTIVAL: {
    id: 'CH2_STAR_FESTIVAL',
    chapter: 2,
    name: '星巡りの祝祭',
    shortDesc: '全員移動力+1・森無料・幻祭壇-10G',
    detailDesc: '星々の追い風により大陸全体の踏破速度が加速する。',
  },
  CH3_BLOOD_MOON: {
    id: 'CH3_BLOOD_MOON',
    chapter: 3,
    name: '終末の血月',
    shortDesc: '全員の与ダメ+15%・ボスG+50',
    detailDesc: '決戦の月が昇り、魔王城・前哨戦の決着が早まる。',
  },
  CH3_GRAND_COUNCIL: {
    id: 'CH3_GRAND_COUNCIL',
    chapter: 3,
    name: '大評議会の令',
    shortDesc: 'ゴールド変換・都市コスト-20%',
    detailDesc: '王家の特例令で傭兵雇用・古文書・都市外交が加速。',
  },
  CH3_SEAL_COLLAPSE: {
    id: 'CH3_SEAL_COLLAPSE',
    chapter: 3,
    name: '封印の崩壊',
    shortDesc: '儀式詠唱0G・解読+1pt・奥義強化',
    detailDesc: '中央の封印が砕け、最終儀式と奥義・解読が勢いづく。',
  },
};

export const CH2_THEME_IDS: readonly EraThemeId[] = [
  'CH2_DEMON_TIDE',
  'CH2_GOLDEN_VOYAGE',
  'CH2_FORBIDDEN_FLOOD',
  'CH2_STAR_FESTIVAL',
];

export const CH3_THEME_IDS: readonly EraThemeId[] = [
  'CH3_BLOOD_MOON',
  'CH3_GRAND_COUNCIL',
  'CH3_SEAL_COLLAPSE',
];

export const CONTRACTS: Record<ContractId, ContractDef> = {
  C2_BLOOD_OATH: {
    id: 'C2_BLOOD_OATH',
    chapter: 2,
    name: '血戦の誓約',
    merit: 'ATK+4・勝利G+20%',
    constraint: '休息の回復量が半減',
    routeHint: 'CONQUEST',
  },
  C2_GUILD_CHARTER: {
    id: 'C2_GUILD_CHARTER',
    chapter: 2,
    name: '商団の特権状',
    merit: '即+35G・都市投資/買収-15%',
    constraint: '最大HP-4',
    routeHint: 'DIPLOMACY',
  },
  C2_FORBIDDEN_PACT: {
    id: 'C2_FORBIDDEN_PACT',
    chapter: 2,
    name: '禁書院の密約',
    merit: '即解読+2pt・図書館解読+1pt',
    constraint: '即-15G（所持分まで）',
    routeHint: 'RESEARCH',
  },
  C2_PILGRIM_VOW: {
    id: 'C2_PILGRIM_VOW',
    chapter: 2,
    name: '星霊の誓言',
    merit: '移動力+1・奉納コスト-20G',
    constraint: '勝利G-10%',
    routeHint: 'RITUAL',
  },
  C2_SHADOW_LEDGER: {
    id: 'C2_SHADOW_LEDGER',
    chapter: 2,
    name: '裏街の帳簿',
    merit: '妨害無料＆奪取+10G・即+20G',
    constraint: '妨害を受けると追加-5G',
    routeHint: 'ALL',
  },
  C3_SLAYER_DECREE: {
    id: 'C3_SLAYER_DECREE',
    chapter: 3,
    name: '討魔の勅令',
    merit: 'ATK+6・戦闘開始SHD+10',
    constraint: '全資金消費+15%',
    routeHint: 'CONQUEST',
  },
  C3_ARCHIVIST_ASCENT: {
    id: 'C3_ARCHIVIST_ASCENT',
    chapter: 3,
    name: '大書庫の覚醒',
    merit: '即解読+3pt・古文書+1pt追加',
    constraint: '戦闘ATK-2',
    routeHint: 'RESEARCH',
  },
  C3_IRON_MONOPOLY: {
    id: 'C3_IRON_MONOPOLY',
    chapter: 3,
    name: '鉄血の独占',
    merit: '即+55G・盟約ロック無料',
    constraint: '休息時G+0',
    routeHint: 'DIPLOMACY',
  },
  C3_ASTRAL_CONVERGENCE: {
    id: 'C3_ASTRAL_CONVERGENCE',
    chapter: 3,
    name: '星辰収束',
    merit: '奉納コスト-30G・儀式詠唱0G',
    constraint: '即-15G（所持分まで）',
    routeHint: 'RITUAL',
  },
  C3_GAMBLER_CROWN: {
    id: 'C3_GAMBLER_CROWN',
    chapter: 3,
    name: '覇者の賭け',
    merit: '移動力+1・即+30G・全アクション報酬UP',
    constraint: '敗北時追加-10%G',
    routeHint: 'ALL',
  },
};

export const CH2_CONTRACT_IDS: readonly ContractId[] = [
  'C2_BLOOD_OATH',
  'C2_GUILD_CHARTER',
  'C2_FORBIDDEN_PACT',
  'C2_PILGRIM_VOW',
  'C2_SHADOW_LEDGER',
];

export const CH3_CONTRACT_IDS: readonly ContractId[] = [
  'C3_SLAYER_DECREE',
  'C3_ARCHIVIST_ASCENT',
  'C3_IRON_MONOPOLY',
  'C3_ASTRAL_CONVERGENCE',
  'C3_GAMBLER_CROWN',
];

export function buildTileMeta(
  balance: BalanceConfig
): Record<
  import('./types').TileKind,
  { label: string; shortLabel: string; color: string; bg: string; desc: string }
> {
  const debuffPct = Math.round(balance.outpostDebuffRate * 100);
  const lowMin = balance.huntingLow[0].gold;
  const lowMax = balance.huntingLow[2].gold;
  const midMin = balance.huntingMid[0].gold;
  const midMax = balance.huntingMid[2].gold;
  return {
    DEMON_CASTLE: {
      label: '魔王城',
      shortLabel: '魔王城',
      color: '#fb7185',
      bg: '#3f1520',
      desc: `第3章解放。魔王を撃破すると「武力制覇」で即時勝利。前哨制圧ごとに弱体化(-${debuffPct}%)。`,
    },
    GRAND_CATHEDRAL: {
      label: '大聖堂',
      shortLabel: '大聖堂',
      color: '#c4b5fd',
      bg: '#2b1e42',
      desc: `第3章解放。聖印${balance.ritualSealsRequired}つを集めて詠唱→次ターン完遂で「星霊儀式」勝利。`,
    },
    OUTPOST: {
      label: '前哨砦',
      shortLabel: '前哨',
      color: '#f43f5e',
      bg: '#341a24',
      desc: `中ボス拠点。撃破で+2pt・${balance.outpostGold}G・確定ドロップ＆魔王のHP/ATKを-${debuffPct}%弱体化。`,
    },
    RUINS: {
      label: '遺跡',
      shortLabel: '遺跡',
      color: '#94a3b8',
      bg: '#1e293b',
      desc: `探索で+${balance.ruinsGold}G＆解読+${balance.ruinsResearchPoints}pt。第2章開始時にいずれか1箇所が「幻の祭壇」に変化。`,
    },
    PHANTOM_ALTAR: {
      label: '幻の祭壇',
      shortLabel: '幻祭壇',
      color: '#e879f9',
      bg: '#351c3d',
      desc: `第2章に出現した特別な祭壇。守護精霊戦または割安奉納(-${balance.phantomAltarDiscount}G優遇)で聖印を獲得。`,
    },
    CITY: {
      label: '自由都市',
      shortLabel: '都市',
      color: '#f59e0b',
      bg: '#332817',
      desc: `投資Lv.1(${balance.cityLv1Cost}G)→強化Lv.2(${balance.cityLv2Cost}G)→盟約ロック(${balance.cityLockCost}G)。${balance.diplomacyTargetCities}都市をLv.2で手番開始まで維持すると勝利。`,
    },
    LIBRARY: {
      label: '図書館',
      shortLabel: '図書館',
      color: '#38bdf8',
      bg: '#162b3d',
      desc: `禁書解読でpt獲得（章ごとに${balance.libraryPointsByChapter.join('/')}pt）。連用-${balance.libraryRepeatPenalty}pt。${balance.researchTargetPoints}pt到達後の完了宣言で勝利。`,
    },
    HUNTING_MID: {
      label: '中級狩場',
      shortLabel: '中獣',
      color: '#fb923c',
      bg: '#2f2018',
      desc: `中級魔獣と戦闘。勝利で+1pt・${midMin}〜${midMax}G・装備/消耗品ドロップ。`,
    },
    HUNTING_LOW: {
      label: '初級狩場',
      shortLabel: '低獣',
      color: '#34d399',
      bg: '#182b27',
      desc: `初級魔獣と戦闘。勝利で+1pt・${lowMin}〜${lowMax}G・消耗品ドロップ。`,
    },
    ALTAR: {
      label: '祭壇',
      shortLabel: '祭壇',
      color: '#a78bfa',
      bg: '#241e38',
      desc: `守護精霊戦または${balance.altarPayGold}G奉納で聖印を取得（各祭壇1回ずつ、+1pt）。`,
    },
    MARKET: {
      label: '市場',
      shortLabel: '市場',
      color: '#fbbf24',
      bg: '#2d2619',
      desc: `取引(+${balance.marketGold}G＆HP${Math.round(balance.marketHealRatio * 100)}%回復)、または装備・消耗品の購入が可能。`,
    },
    FOREST: {
      label: '深森',
      shortLabel: '森',
      color: '#4ade80',
      bg: '#15291e',
      desc: '移動コスト2（セレスティア等は1）。平穏な休憩地。',
    },
    SPAWN: {
      label: '拠点',
      shortLabel: '拠点',
      color: '#94a3b8',
      bg: '#1d2735',
      desc: '各キャラクターの初期出発拠点・敗北時撤退先。',
    },
  };
}

export const TILE_META: Record<
  import('./types').TileKind,
  { label: string; shortLabel: string; color: string; bg: string; desc: string }
> = buildTileMeta(ACTIVE_BALANCE);
