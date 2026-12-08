# GitHub Pages 自動公開

更新日：2026-12-08
対象：[Show928/TextVideoEditerV2.9](https://github.com/Show928/TextVideoEditerV2.9)

## 公開方式

- 公開元は `main` ブランチのルート（/`）。
- mainへのpushを契機に、GitHub標準の `pages build and deployment` が実行される。
- 公開URL：[https://show928.github.io/TextVideoEditerV2.9/](https://show928.github.io/TextVideoEditerV2.9/)
- ブランチを増やさず、mainだけで運用する。
- 独自のdeploy-pages workflowは標準ブランチ公開と二重になり、`configure-pages` が権限エラーになったため削除する。

## 現在の公開設定・実行結果

- リポジトリAPI：`has_pages=true` を確認。
- 標準Pages workflow：Run ID `48026544750`。
- 対象main HEAD：`87a6f6a56fa98d4bac9a37688aa89f36de2b06eb`。
- build job：success。
- deploy job：success。
- deployment logが返したURL：`https://show928.github.io/TextVideoEditerV2.9/`。

## 公開内容の整理

初回の成功artifactを検査したところ、ルートの `index.html` とMediabunny companionだけでなく、README・設計Markdown・旧ブランチ保管HTMLもJekyllの公開artifactに含まれていた。

これを避けるため、ルートの `_config.yml` に次の除外を設定する。

- `設計md/`
- `開発履歴/`
- `README.md`
- `.github/`

これによりコードの正本と履歴・設計資料を分離し、Pagesにはアプリ本体を中心に公開する。設定後のartifactを再取得して、不要な資料が含まれないことを確認する。

## 初回以降の動作

mainへのpushのたびに標準Pages workflowがビルドとデプロイを実施する。Actionsの成功だけでなく、artifactのファイル一覧と最新mainの内容を照合する。失敗時は公開完了と扱わず、ログと結果を記録する。
