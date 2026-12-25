import React from 'react';
import { ACTIVE_BALANCE } from '../../engine/balanceConfig';

export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>ルール・4つの勝利条件ガイド</h2>
          <button type="button" onClick={onClose}>閉じる</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 12.5, lineHeight: 1.55 }}>
          <div className="card">
            <strong style={{ color: '#f43f5e' }}>1. 武力制覇</strong>：第3章で解放される中央「魔王城」の魔王ゼノヴァを撃破。内周の「前哨砦」3箇所を制圧すると1箇所ごとに魔王が -{Math.round(ACTIVE_BALANCE.outpostDebuffRate * 100)}% 弱体化します。
          </div>
          <div className="card">
            <strong style={{ color: '#38bdf8' }}>2. 禁書解読</strong>：図書館で解読ptを累計 <strong>{ACTIVE_BALANCE.researchTargetPoints}pt</strong> 以上に到達させたあと、任意の図書館で「完了宣言」を実行（同じ図書館の連続利用は-1pt）。
          </div>
          <div className="card">
            <strong style={{ color: '#f59e0b' }}>3. 連邦盟主</strong>：全6「自由都市」のうち <strong>{ACTIVE_BALANCE.diplomacyTargetCities}都市以上</strong> を支持Lv.2にし、次の自分の手番開始まで維持。盟約ロックで買収コスト2倍化。
          </div>
          <div className="card">
            <strong style={{ color: '#a78bfa' }}>4. 星霊儀式</strong>：祭壇で聖印を <strong>{ACTIVE_BALANCE.ritualSealsRequired}つ</strong> 収集（守護精霊戦または奉納）し、第3章の中央「大聖堂」で詠唱→次ターン完遂で勝利。
          </div>
          <div className="card">
            <strong>3章構成と時代変化</strong>：
            <br />・第1章（開拓期）：外周で育成。中央の魔王城・大聖堂は封印。
            <br />・第2章（動乱期）：時代テーマ発生＋契約ドラフト①＋遺跡の1つが「幻の祭壇」に変異。
            <br />・第3章（決戦期）：中央封印・全キャラ奥義が全面解放＋新時代テーマ＋契約ドラフト②。
          </div>
          <div className="card">
            <strong>3手ミニ戦術バトル &amp; 妨害</strong>：
            <br />・戦闘は最大3手。敵の次手予告を見て「攻撃 / 防御(SHD獲得+次手ATK+20%) / スキル / アイテム・逃走」で駆け引き。
            <br />・直接妨害は距離0〜1のライバルに20G消費。受けると<strong>次の手番終了まで妨害免疫</strong>がつき、蓄積進捗・Lvは減りません。
          </div>
        </div>
      </div>
    </div>
  );
};
