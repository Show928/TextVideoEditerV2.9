# TextVideoEditer V2.9

このリポジトリをV2.9系の唯一の実装元とします。通常開発で使用するブランチは `main` のみです。

## 固定ルール

- 機能ブランチを新規作成せず、Pull Requestを通常の開発経路にしません。
- コードの正本はルートの `index.html` だけです。
- 作業開始時にGitHubの最新 `main` HEADと `index.html` のblob SHAを取得します。
- 古いHTMLや過去の会話の添付で最新ファイルを上書きしません。
- `index.html` と対応する設計・試験資料は同じコミットで更新します。
- README以外のMarkdownはすべて `設計md/` に配置します。
- DB_VERSION、保存形式、既存プロジェクト互換性は、移行設計と試験なしに変更しません。
- 実施していない試験は合格にしません。
- GitHub Pagesはmainへの更新を契機に自動公開します。

## 現在の正本（2026-12-08）

- 運用ブランチ：`main` のみ（旧featureブランチ削除済み）
- アプリ版数：V2.9.148
- 正本：ルートの `index.html`
- index.html：3,642,724 bytes
- index.html Git blob SHA：`eb7f7aa2092632745174c8b0079ca6237d6acc50`
- DB_VERSION：11（維持）
- 依存ファイル：`mediabunny-1.65.2.gz.js`（394,527 bytes）
- 依存ファイル Git blob SHA：`ac13613490d9b1b86c0edd1253637eb8332dcdff`
- 配布に必要な2ファイル合計：4,037,251 bytes
- Mediabunnyの版数、MPL-2.0表示、gzip遅延読み込み方式は維持

## ブランチ一本化

旧ブランチ `feature/v2.9.148-preview-transform` の内容は削除前に `開発履歴/` と `設計md/開発履歴/` へ保管しました。GitHub Actions Run ID `48025800820` でref削除に成功し、その後のブランチ一覧には `main` のみが残っています。Pull Request #1はmainへの直接取り込み後にクローズ（マージはしていません）。

## V2.9.148の実装内容

- 回転した要素の8方向リサイズで反対側の辺・角を保持
- Shiftによる縦横比固定を辺ハンドルにも対応
- Alt/Optionによる中心基準の対称リサイズ
- ±180度境界をまたぐ回転角の連続累積
- Escape、pointercancel、lostpointercapture、blur、visibilitychangeによる編集キャンセル

静的構文検査25/25と決定的ロジック試験の合格記録があります。実ブラウザー、IndexedDB、実メディア書き出し、音声・映像同期の受入試験は未実施です。

詳細：[V2.9.148 実装・検証記録](./設計md/V2.9.148_実装・検証記録.md)

## GitHub Pages

GitHub Pagesは `main` ブランチのルートを公開元として設定されており、mainへのpush時にGitHub標準の `pages build and deployment` が実行されます。最新の成功実行はRun ID `48026544750` で、main HEAD `87a6f6a56fa98d4bac9a37688aa89f36de2b06eb` のビルドとデプロイが成功しています。

公開物に設計MD・旧履歴HTMLを混在させないため、ルートの `_config.yml` で `設計md/`、`開発履歴/`、READMEをJekyllの出力対象から除外します。アプリの正本 `index.html` と依存ファイル `mediabunny-1.65.2.gz.js` はmainのルートに維持します。

失敗を繰り返していた独自のPagesデプロイworkflowは、GitHub標準のブランチ公開と二重になるため削除します。mainへのpushによる標準Pagesビルドを唯一の公開経路にします。

公開URL：[https://show928.github.io/TextVideoEditerV2.9/](https://show928.github.io/TextVideoEditerV2.9/)

## リポジトリ構成

```text
/
├── README.md
├── index.html
├── mediabunny-1.65.2.gz.js
├── _config.yml
├── 開発履歴/
│   └── feature-v2.9.148-preview-transform/
└── 設計md/
    ├── 00_ドキュメント索引.md
    ├── 開発運用ルール.md
    ├── 現状整理・再開手順.md
    ├── Pages自動公開.md
    └── V2.9.147 / V2.9.148 の仕様・検証資料
```

## 開発手順

1. 最新 `main` HEADとルート `index.html` を取得し、SHAを確認する。
2. 現行コードのデータ構造、DB_VERSION、保存・復元、Undo/Redo、プレビュー、書き出し経路を調査する。
3. 変更方針と互換性を `設計md/` に記録する。
4. `main` の最新版を基点に変更し、コードと設計・試験MDを同じコミットで更新する。
5. 静的検査、決定的ロジック試験、実ブラウザー試験、実メディア試験を区別して記録する。
6. `main` へ直接コミットし、GitHubから再取得してコミットSHA・blob SHA・内容を照合する。
7. Pagesの標準ビルド結果と公開内容を確認する。

詳細は [開発・Git運用ルール](./設計md/開発運用ルール.md) と [ドキュメント索引](./設計md/00_ドキュメント索引.md) を参照してください。
