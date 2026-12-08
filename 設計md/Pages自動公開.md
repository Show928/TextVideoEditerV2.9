# GitHub Pages 自動公開

更新日：2026-12-08
対象：[Show928/TextVideoEditerV2.9](https://github.com/Show928/TextVideoEditerV2.9)

## 公開方式

- 公開元は `main` ブランチのルート（/`）。
- mainへのpushを契機に、GitHub標準の `pages build and deployment` が実行される。
- 公開URL：[https://show928.github.io/TextVideoEditerV2.9/](https://show928.github.io/TextVideoEditerV2.9/)
- ブランチを増やさず、mainだけで運用する。
- 独自のdeploy-pages workflowは標準ブランチ公開と二重になり、`configure-pages` が権限エラーになったため削除した。

## 成功確認

修正後の標準Pages workflow：

- Run ID：`48031083589`
- 対象main HEAD：`b5bd078d4c6934dd90e506b87a3f47249a670210`
- build job：success
- deploy job：success
- リポジトリAPI：`has_pages=true`
- deployment log：`https://show928.github.io/TextVideoEditerV2.9/`

[GitHub Actions実行結果](https://github.com/Show928/TextVideoEditerV2.9/actions/runs/48031083589)

## 公開内容の整理

初回の成功artifactを検査したところ、ルートの `index.html` とMediabunny companionだけでなく、README・設計Markdown・旧ブランチ保管HTMLもJekyllの公開artifactに含まれていた。

このため、ルートの `_config.yml` に以下の除外設定を追加した。

- `設計md/`
- `開発履歴/`
- `README.md`
- `.github/`

設定後のPages artifact（Artifact ID `16153994246`、Run ID `48031083589`）をダウンロードして内容を確認した。

| 公開artifact内ファイル | bytes | 状態 |
|---|---:|---|
| `index.html` | 3,642,724 | 含まれる |
| `mediabunny-1.65.2.gz.js` | 394,527 | 含まれる |
| `assets/css/style.css` | 76,559 | JekyllテーマCSS |
| `設計md/` | — | 除外済み |
| `開発履歴/` | — | 除外済み |
| README / Markdown | — | 除外済み |

これにより、設計資料・旧ブランチ履歴をPagesの配布artifactに含めず、mainのアプリ正本と依存ファイルを公開する構成を確認した。

## 今後の更新

mainへのpushのたびに標準Pages workflowがビルドとデプロイを実施する。Actionsの成功だけでなく、必要に応じてartifactのファイル一覧とmainの正本を照合する。失敗時は公開完了と扱わず、ログと結果を記録する。
