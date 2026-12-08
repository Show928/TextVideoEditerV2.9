# GitHub Pages 自動公開

更新日：2026-12-08
対象：[Show928/TextVideoEditerV2.9](https://github.com/Show928/TextVideoEditerV2.9)

## 公開方針

- 公開元は `main` のみ。
- mainへのpushごとにGitHub Actionsを実行し、最新のアプリをGitHub Pagesへ公開する。
- 公開対象はルートの `index.html` と `mediabunny-1.65.2.gz.js` の2ファイル。
- `設計md/` と `開発履歴/` はPages公開物に含めない。
- 失敗したデプロイや未実行のデプロイは公開完了と扱わない。

## ワークフロー

`.github/workflows/deploy-pages.yml` が以下を行う。

1. mainをチェックアウトする。
2. GitHub Pagesを有効化・構成する。
3. 最新mainのindex.htmlとMediabunny companionだけをサイト成果物へコピーする。
4. Pages artifactをアップロードする。
5. GitHub Pagesへデプロイする。

トリガーはmainへのpushとworkflow_dispatch。並行実行は同じPagesグループにまとめ、古いデプロイが新しい公開を上書きしないようにする。

## 公開URL

[https://show928.github.io/TextVideoEditerV2.9/](https://show928.github.io/TextVideoEditerV2.9/)

## 初回公開の確認

今回の設定変更前にGitHub APIで確認したリポジトリ情報は `has_pages=false` で、Pagesは未有効化だった。ワークフローでは `actions/configure-pages@v5` の `enablement: true` を指定し、初回実行時にPagesの有効化を試みる。

初回ワークフローが成功するまでは、Pagesが公開済みとは扱わない。Actionsの実行結果と公開URLの応答を確認する。

## 公開後の確認

- ActionsのDeploy to GitHub Pagesジョブがsuccessである。
- workflowのdeployment URLを確認する。
- 公開URLからindex.htmlとMediabunny companionを取得できる。
- 公開内容がmainルートの正本と一致する。
- mainの次の更新後にも新しいデプロイが実行される。

## 参考

GitHub公式手順：[Webサイトを自動的にデプロイする](https://docs.github.com/ja/get-started/start-your-journey/deploying-your-website-automatically)
