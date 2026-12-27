import React, { useState } from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';

export interface GlossaryItem {
  term: string;
  short: string;
  detail: string;
}

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  {
    term: 'SHD（シールド）',
    short: 'その手だけ有効なダメージ軽減値',
    detail: '防御や装備・スキルで獲得。実ダメージ＝max(0, floor(基礎×補正) - SHD)。その手の終了時に0へリセットされます。',
  },
  {
    term: '脆弱（ぜいじゃく）',
    short: `次に受けるダメージが ${ACTIVE_BALANCE.vulnerableMult}倍`,
    detail: '防御を崩された状態異常。残り手数が減るまで被ダメージが増加します。',
  },
  {
    term: '脱力（だつりょく）',
    short: `与えるダメージが ${ACTIVE_BALANCE.weakenedMult}倍`,
    detail: '攻撃力が削がれた状態異常。敵に付けると強撃を大きく抑えられます。',
  },
  {
    term: '毒',
    short: '手終了時にSHD無視の固定ダメージ',
    detail: 'シールドを貫通するため、3手制限バトルでは高耐久の敵にも有効です。',
  },
  {
    term: '工作強化中',
    short: `ヴァルガス専用：次回の解読+1pt または 都市系-${ACTIVE_BALANCE.vargasWorkBoostGoldDiscount}G`,
    detail: 'ヴァルガスが戦闘に勝利すると付与され、図書館解読または都市投資・強化・ロック・買収を1回使うと消費されます。',
  },
  {
    term: '聖印 / 奉納',
    short: `星霊儀式の鍵（${ACTIVE_BALANCE.ritualSealsRequired}つ必要）`,
    detail: '各祭壇で守護精霊に勝つか、ゴールドを奉納して獲得（各祭壇でプレイヤーごとに1回まで取得可）。',
  },
  {
    term: '盟約ロック',
    short: '自Lv.2都市の買収コストを2倍に保護',
    detail: '都市自体の連邦％は増えませんが、ライバルに買収されにくくなります。',
  },
  {
    term: '奥義',
    short: '第3章解放・1試合1回の切り札',
    detail: '1ターン使って事前チャージ宣言（全員に確定予告）し、次ターン以降に発動します。',
  },
  {
    term: 'リーチ',
    short: `いずれかの勝利ルート進捗 ${ACTIVE_BALANCE.reachThreshold}%以上`,
    detail: '達成すると上部バーが赤く点滅し、そのAIの次手予告が100%確定（実線矢印）になります。',
  },
  {
    term: '時代テーマ',
    short: '第2章・第3章開始時に発生する全体ルール変化',
    detail: '常に最新の1つのみ有効。特定1ルートだけの純粋な弱体化はありません（リリアは次章候補を2択まで先読み可能）。',
  },
  {
    term: '契約',
    short: '第2章・第3章開始時の大きな方針選択（計2回）',
    detail: '強いメリット＋小さな制約付き。通常Lvアップのスキル選択とは別枠の強化です。',
  },
  {
    term: '妨害 / 免疫',
    short: `距離0〜1の相手に${ACTIVE_BALANCE.sabotageCost}Gで減速＋奪取`,
    detail: '蓄積進捗やLvは絶対に減りません。既に目標達成済みの完了宣言（例：禁書18pt到達後の宣言）自体は止められません。一度受けると対象の次手番終了まで追加妨害を受けない「1R免疫」が付きます。',
  },
];

interface RulesModalProps {
  onClose: () => void;
  initialTab?: 'RULES' | 'GLOSSARY';
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose, initialTab = 'RULES' }) => {
  const [tab, setTab] = useState<'RULES' | 'GLOSSARY'>(initialTab);
  const b = ACTIVE_BALANCE;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{tab === 'RULES' ? 'ルール・4つの勝利条件ガイド' : '用語辞典（タップ確認用）'}</h2>
          <button type="button" onClick={onClose}>閉じる</button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={tab === 'RULES' ? 'pill-btn active' : ''}
            onClick={() => setTab('RULES')}
          >
            勝利条件・進行
          </button>
          <button
            type="button"
            className={tab === 'GLOSSARY' ? 'pill-btn active' : ''}
            onClick={() => setTab('GLOSSARY')}
          >
            用語辞典 ({GLOSSARY_ITEMS.length})
          </button>
        </div>

        {tab === 'RULES' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5, lineHeight: 1.55 }}>
            <div className="card">
              <strong style={{ color: '#f43f5e' }}>1. 武力制覇</strong>：第3章で解放される中央「魔王城」の魔王ゼノヴァを撃破。内周の「前哨砦」3箇所を制圧すると1箇所ごとに魔王が -{Math.round(b.outpostDebuffRate * 100)}% 弱体化します。
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                進捗換算：撃破100% / 未撃破 min(95, ⌊Lv/{b.maxLevel}×55⌋ + 前哨×15) ※Lv.1開始時は6%
              </div>
            </div>
            <div className="card">
              <strong style={{ color: '#38bdf8' }}>2. 禁書解読</strong>：図書館で解読ptを累計 <strong>{b.researchTargetPoints}pt</strong> 以上に到達させたあと、任意の図書館で「完了宣言」を実行（同じ図書館の連続利用は-{b.libraryRepeatPenalty}pt・最小1pt）。
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                進捗換算：宣言100% / 未宣言 min(95, ⌊解読pt/{b.researchTargetPoints}×95⌋)
              </div>
            </div>
            <div className="card">
              <strong style={{ color: '#f59e0b' }}>3. 連邦盟主</strong>：全6「自由都市」のうち <strong>{b.diplomacyTargetCities}都市以上</strong> を支持Lv.2にし、次の自分の手番開始まで維持。盟約ロックで買収コスト2倍化。都市の所有権は<strong>プレイヤー別</strong>で、ライバルに買収されると失います。
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                進捗換算：維持勝利100% / 途中 min(95, ⌊(Lv2×2 + min(Lv1, 4-Lv2)) / {b.diplomacyTargetCities * 2} × 95⌋)
              </div>
            </div>
            <div className="card">
              <strong style={{ color: '#a78bfa' }}>4. 星霊儀式</strong>：祭壇で聖印を <strong>{b.ritualSealsRequired}つ</strong> 収集（守護精霊戦または奉納）し、第3章の中央「大聖堂」で詠唱→次ターン完遂で勝利。
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                進捗換算：完了100% / 未完了 min(95, ⌊聖印/{b.ritualSealsRequired}×75⌋ + 3つで大聖堂滞在時+20)
              </div>
            </div>
            <div className="card">
              <strong>3章構成と時代変化</strong>：
              <br />・第1章（開拓期）：外周で育成。中央の魔王城・大聖堂は封印。
              <br />・第2章（動乱期）：時代テーマ発生＋契約ドラフト①＋遺跡の1つが「幻の祭壇」に変異。
              <br />・第3章（決戦期）：<strong>中央の封印が解除</strong>され魔王城・大聖堂・全キャラ奥義が全面解放＋新時代テーマ＋契約ドラフト②。
            </div>
            <div className="card">
              <strong>ターンの流れ &amp; 3手ミニ戦術バトル</strong>：
              <br />・1手番＝「移動1回（到達範囲から選択・0マス待機可）＋メイン行動1回」。移動前でもその場で行動可能です。
              <br />・誤操作防止の確認モーダルは上部「確認」ボタンで <strong>全部 → 重要のみ → OFF</strong> に切替できます。
              <br />・戦闘は最大3手。3手以内に倒すと勝利、3手経過は引き分け（押し返し・ペナルティなし）、HP0で敗北撤退（G-{Math.round(b.loseGoldRatio * 100)}%、進捗とLvは不変）。
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12 }}>
            {GLOSSARY_ITEMS.map((g) => (
              <div key={g.term} className="card" style={{ padding: '7px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ color: '#fde68a' }}>{g.term}</strong>
                  <span style={{ color: '#e2e8f0', fontSize: 11.5 }}>{g.short}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
                  {g.detail}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
