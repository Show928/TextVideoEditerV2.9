# TextVideoEditer V2.9

このリポジトリをV2.9系の唯一の実装元とします。コードの更新先は常に `main` です。

## 固定ルール

- 作業ブランチは `main` のみとし、機能ブランチを作成しません。
- コードの正本はルートの `index.html` だけです。
- 作業開始時にGitHubの最新 `main` HEADと `index.html` のblob SHAを取得します。
- 古いHTMLや過去の会話の添付で最新ファイルを上書きしません。
- `index.html` と対応する設計・試験資料は同じコミットで更新します。
- README以外のMarkdownはすべて `設計md/` に配置します。
- DB_VERSION、保存形式、既存プロジェクト互換性は、移行設計と試験なしに変更しません。
- 実施していない試験は合格にしません。
- GitHub Pagesは `main` への更新を契機に自動公開します。

## 現在の正本（2026-12-08）

- ブランチ：`main` のみを運用対象とする
- アプリ版数：V2.9.148
- 正本：ルートの `index.html`
- index.html：3,642,724 bytes
- index.html Git blob SHA：`eb7f7aa2092632745174c8b0079ca6237d6acc50`
- DB_VERSION：11（維持）
- 依存ファイル：`mediabunny-1.65.2.gz.js`（394,527 bytes）
- 依存ファイル Git blob SHA：`ac13613490d9b1b86c0edd1253637eb8332dcdff`
- 配布に必要な2ファイル合計：4,037,251 bytes
- Mediabunnyの版数、MPL-2.0表示、gzip遅延読み込み方式は維持

V2.9.148は、以前の作業ブランチ `feature/v2.9.148-preview-transform` の変更をmainの正本へ取り込みました。元ブランチの差分ファイルは履歴保管フォルダーにも保存しています。現在の作業ではブランチやPull Requestを使いません。

## V2.9.148の実装内容

- 回転した要素の8方向リサイズで反対側の辺・角を保持
- Shiftによる縦横比固定を辺ハンドルにも対応
- Alt/Optionによる中心基準の対称リサイズ
- ±180度境界をまたぐ回転角の連続累積
- Escape、pointercancel、lostpointercapture、blur、visibilitychangeによる編集キャンセル

静的構文検査25/25と決定的ロジック試験の合格記録があります。実ブラウザー、IndexedDB、実メディア書き出し、音声・映像同期の受入試験は未実施です。

詳細：[V2.9.148 実装・検証記録](./設計md/V2.9.148_実装・検証記録.md)

## GitHub Pages

`.github/workflows/deploy-pages.yml` により、`main` へのpushごとにルートの `index.html` と `mediabunny-1.65.2.gz.js` をGitHub Pagesへ公開します。公開対象はアプリ本体の2ファイルに限定し、設計資料と履歴保管ファイルはサイトに含めません。

公開URL：[https://show928.github.io/TextVideoEditerV2.9/](https://show928.github.io/TextVideoEditerV2.9/)

Pagesの初回有効化と初回デプロイは、今回追加したワークフローの実行結果で最終確認します。確認前に公開完了とは扱いません。

## リポジトリ構成

```text
/
├── README.md
├── index.html
├── mediabunny-1.65.2.gz.js
├── .github/
│   └── workflows/
│       └── deploy-pages.yml
├── 開発履歴/
│   └── feature-v2.9.148-preview-transform/
│       ├── index.html
│       └── branch-info.txt
└── 設計md/
    ├── 00_ドキュメント索引.md
    ├── 開発運用ルール.md
    ├── 現状整理・再開手順.md
    ├── Pages自動公開.md
    ├── V2.9.147_正本初期登録記録.md
    ├── V2.9.147_軽量化・配布構成.md
    ├── V2.9.148_プレビュー変形操作仕様.md
    ├── V2.9.148_受入テスト計画.md
    ├── V2.9.148_実装・検証記録.md
    └── 開発履歴/
        └── feature-v2.9.148-preview-transform/
            └── 以前のブランチ設計資料一式
```

## 開発手順

1. 最新 `main` HEADとルート `index.html` を取得し、SHAを確認する。
2. 現行コードのデータ構造、DB_VERSION、保存・復元、Undo/Redo、プレビュー、書き出し経路を調査する。
3. 変更方針と互換性を `設計md/` に記録する。
4. `main` の最新版を基点に変更し、コードと設計・試験MDを同じコミットで更新する。
5. 静的検査、決定的ロジック試験、実ブラウザー試験、実メディア試験を区別して記録する。
6. `main` へ直接コミットし、GitHubから再取得してコミットSHA・blob SHA・内容を照合する。
7. PagesのActions実行結果と公開内容を確認する。

詳細は [開発・Git運用ルール](./設計md/開発運用ルール.md) と [ドキュメント索引](./設計md/00_ドキュメント索引.md) を参照してください。
