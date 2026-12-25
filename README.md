# 四覇の星図 — 多軸勝利・戦略RPG（v1.3）

「武力制覇」「禁書解読」「連邦盟主」「星霊儀式」の4つの勝利条件が並立する、1人プレイ専用（プレイヤー1人 vs ライバルAI 3体）のヘックス戦略RPGです。
**Vite + TypeScript + React + SVG** 構成で、外部CDN依存ゼロ・静的ホスティング完結（PLiCy互換）で動作します。

## 主な特徴
- **37ヘックス（`R=3`）同心円マップ**（`R=4`＝61マスへ拡張可能な座標設計）
- **3章構成 × 時代テーマ × 契約ドラフト**（第2章・第3章開始時にルールを曲げる契約＆時代イベント）
- **3手ミニ戦術バトル**（敵次手予告・`HP/ATK/SHD`・4コマンド・状態異常3種・掃討・敗北時軽微ペナルティ）
- **4キャラ × 4ルート＝16マスクリア記録**（`localStorage` 自動保存・`saveVersion` 検証・`try/catch` 安全設計）
- **Web Audio API 合成SE**（外部音声ファイル不要・ミュート切替付き）
- **厳密な責務分離**：`src/engine/` は DOM / React / localStorage / `Math.random` に完全非依存で、Mulberry32 による決定論再現に対応

## コマンド一覧

```bash
# 開発サーバー起動
npm run dev

# 型チェック＋本番ビルド（dist/ に出力）
npm run build

# ビルド済み dist/ のローカル確認
npm run preview

# 自動バランスシミュレーション（18R×100試合＋12R×10試合）
npm run sim

# エンジン単体テスト（Vitest）
npm test
```

※ Windows PowerShell でスクリプト実行ポリシーにより `npm` がブロックされる場合は `npm.cmd` / `npx.cmd` を使用してください。

## PLiCy 提出手順
1. `npm run build` を実行し、`dist/` フォルダを生成する。
2. `dist/index.html` のサイズが **500KB未満**、かつ参照パスが `./assets/...` の相対パスで外部CDNリクエストがないことを確認する。
3. **`dist/` の中身**（`index.html` と `assets/` フォルダがZIP直下に来るように）をZIP圧縮する。
4. PLiCy のHTML5ゲーム投稿画面へアップロードし、タイトル→ゲーム開始→戦闘→リロード復帰・スマホ表示を確認する。

## 今後のバランス・拡張調整ポイント
- バランス定数はすべて [`src/engine/balanceConfig.ts`](src/engine/balanceConfig.ts) に集約されています（初期 `v1.3` からの変更履歴と実測KPIは [`docs/step0_kpi_report.md`](docs/step0_kpi_report.md) を参照）。
- 装備・スキル・時代テーマ・契約のデータプールは [`src/engine/contentPools.ts`](src/engine/contentPools.ts) にまとまっています。
- 製品版（DX版）向けには、追加キャラクター・契約数拡充・`hexRadius: 4`（61マス）モード解放・高難易度AI等をエンジン無改造に近い形で追加可能です。
