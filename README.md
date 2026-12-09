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
- index.html：3,644,606 bytes
- index.html Git blob SHA：`7f80ab02d640328d3d47aa62951c7301f38d16d4`
- DB_VERSION：11（維持）
- 依存ファイル：`mediabunny-1.65.2.gz.js`（394,527 bytes）
- 依存ファイル Git blob SHA：`ac13613490d9b1b86c0edd1253637eb8332dcdff`
- 配布に必要な2ファイル合計：4,038,202 bytes
- Mediabunnyの版数、MPL-2.0表示、gzip遅延読み込み方式は維持

## ブランチ一本化

旧ブランチ `feature/v2.9.148-preview-transform` の内容は削除前に `開発履歴/` と `設計md/開発履歴/` へ保管しました。GitHub Actions Run ID `48025800820` でref削除に成功し、その後のブランチ一覧には `main` のみが残っています。Pull Request #1はmainへの直接取り込み後にクローズ（マージはしていません）。

## V2.9.148の実装内容

- 回転した要素の8方向リサイズで反対側の辺・角を保持
- Shiftによる縦横比固定を辺ハンドルにも対応
- Alt/Optionによる中心基準の対称リサイズ
- ±180度境界をまたぐ回転角の連続累積
- Escape、pointercancel、lostpointercapture、blur、visibilitychangeによる編集キャンセル

静的構文検査25/25と決定的ロジック試験の合格記録があります。2026-12-08には旧モーション拡張のIIFEスコープ境界を修正し、V2.9.142〜147を含む19診断群377/377件を制限付きChromiumインメモリ実行で確認しました。実ブラウザー、実IndexedDB保存、実メディア書き出し、音声・映像同期の受入試験は未完了です。

詳細：[V2.9.148 実装・検証記録](./設計md/V2.9.148_実装・検証記録.md)

## GitHub Pages

GitHub Pagesは `main` ブランチのルートを公開元として設定され、mainへのpush時にGitHub標準の `pages build and deployment` が実行されます。

- Pages有効化：確認済み（`has_pages=true`）
- 公開URL：[https://show928.github.io/TextVideoEditerV2.9/](https://show928.github.io/TextVideoEditerV2.9/)
- `_config.yml` で `設計md/`、`開発履歴/`、README、.githubを出力対象から除外
- 修正後artifact確認：アプリ本体2ファイルとJekyllテーマCSSのみ
- 修正後artifact：設計Markdown、旧履歴HTML、READMEなし
- 修正後の標準Pagesビルド・デプロイ：Run ID `48031083589`、HEAD `b5bd078d4c6934dd90e506b87a3f47249a670210`、build/deployともsuccess

Pages用artifactを調査し、除外設定が反映されたことを確認しました。独自のdeploy-pages workflowはGitHub標準のmainブランチ公開と二重になり、権限エラーを起こしていたため削除済みです。今後は標準Pagesビルドを唯一の公開経路とします。

## ブラウザー確認

Playwright/ChromiumでPages artifact由来HTMLをインメモリDOMへ読み込み、タイトル・363個のbutton要素・2個のcanvasを確認しました。親IIFE内でモーション拡張の登録関数を作成し、元のscript位置で実行する修正により、以前の2件のReferenceErrorは再現しなくなりました。19診断群377/377件、pageerror 0件、console.error 0件、warning 0件です。ただしoriginがnullのため実IndexedDB永続化試験ではありません。実サイト・localhost・file URLへの遷移も実行環境の管理ポリシーで拒否されており、実ブラウザー受入は未完了です。詳細は [受入テスト計画](./設計md/V2.9.148_受入テスト計画.md) を参照してください。

## 開発手順

1. 最新 `main` HEADとルート `index.html` を取得し、SHAを確認する。
2. 現行コードのデータ構造、DB_VERSION、保存・復元、Undo/Redo、プレビュー、書き出し経路を調査する。
3. 変更方針と互換性を `設計md/` に記録する。
4. `main` の最新版を基点に変更し、コードと設計・試験MDを同じコミットで更新する。
5. 静的検査、決定的ロジック試験、実ブラウザー試験、実メディア試験を区別して記録する。
6. `main` へ直接コミットし、GitHubから再取得してコミットSHA・blob SHA・内容を照合する。
7. Pagesの標準ビルド結果と公開内容を確認する。

詳細は [開発・Git運用ルール](./設計md/開発運用ルール.md) と [ドキュメント索引](./設計md/00_ドキュメント索引.md) を参照してください。


## 実ブラウザー受入CI

- `.github/workflows/browser-acceptance.yml` は `main` へのpushと手動実行で起動します。作業ブランチは作成しません。
- GitHub Actions上のChromium（Playwright 1.64.1）から `http://127.0.0.1` でアプリを開き、Secure Context上で既存のPhase 1診断、IndexedDB保存・復元、Undo履歴の自己試験、合成メディア、利用可能なMP4/WebM実エンコード検査を実行します。
- 別ページインスタンスへの再読み込みを挟んだIndexedDB読み戻しも確認します。
- 結果JSONと失敗時スクリーンショットは `browser-acceptance-evidence` artifactに14日間保存します。
- 物理ポインター操作、実画面のUndo/Redoボタン、ブラウザー完全再起動、外部プレーヤー再生、Firefox/Safari相当の確認は手動受入項目として残します。CIの合格だけで全受入完了とはしません。


### 最初のSecure Context実行で確認できた範囲

2026-12-09の初回Chromium実行（Actions Run ID `48099523706`）で、ProjectData V2の実IndexedDB往復、native保存・復元、同一originの別コンテキスト7/7、合成メディア4/4、Timeline変形65/65、Phase 2 Motion 25/25、ページ再読込後のIndexedDB読み戻しが成功した。ページ例外とconsole errorは0件。

同じ実行でVideoExportEngineの環境依存セルフテスト1件とWebM実エンコードE2Eが失敗し、総合ゲートは未合格。現在、セルフテストがOPFSなしの環境を正しく模擬するよう修正し、WebM失敗の段階とエラー詳細を受入JSONに保存する。


### 2回目のSecure Context実行（2026-12-09）

Run ID `48100652963` では、IndexedDB保存・復元、別コンテキスト7/7、ページ再読込後のIndexedDB読み戻し、Timeline 65/65、Motion 25/25、合成メディア4/4を再確認した。WebMはOPFS書き込み、再読込、映像／音声デコード後の音声シーク検査で失敗した。書き込み・再デコードまでは成功しているが、A/Vシーク合格には未到達。次のCIでは音声3点の取得値を記録する。また、OPFSなしの大容量E2E自己テストと、IndexedDB別コンテキストprimitiveの失敗段階も記録して修正する。


### 3回目のSecure Context実行（2026-12-09）

Run ID `48101593135` で、エンジン自己試験840/840、ProjectData V2実IndexedDB往復、native storage、backup/restore、旧cross-tab 7/7、合成メディア4/4、Timeline 65/65、Phase 2 Motion 25/25、再読み込み後IndexedDB読み戻し、page error 0を確認した。

失敗したWebMの音声先頭probeはOpusプリロールにより要求時刻が-0.007秒となり、サンプル取得できていない。probe開始を0秒に制限し、3点シークの範囲判定自体は変更しない。また、専用の同一オリジンlease試験でabout:blank iframeのoriginがnullと返ったため、親originを継承するsrcdoc文書へ変更する。


### CI実行環境の安定化（2026-12-09）

最新のBrowser acceptance Run ID `48102722251` は、`Install Chromium` ステップでOS依存パッケージをapt経由で導入中に20分のジョブ上限へ達し、Chromium起動前にcancelledとなった。アプリの受入試験は開始されておらず、合否データはない。

このボトルネックを避けるため、Playwright公式のバージョン固定済みコンテナ `mcr.microsoft.com/playwright:v1.64.1-noble` を利用する。Chromiumとシステム依存関係はイメージに含まれるため、CIでは一致するPlaywright npmパッケージのみを導入し、同梱Chromiumの実在を検査してから受入スクリプトを実行する。ブラウザーの再ダウンロードとaptによる依存導入は行わない。

コンテナ環境にPython実行環境が存在することへ依存しないよう、受入スクリプトのlocalhost静的サーバーもNode.js標準のHTTPサーバーへ置き換えた。配信対象はリポジトリ内ファイルに限定し、GET/HEAD、Content-Type、Content-Lengthを設定する。

この変更はCIの起動環境を改善するものであり、WebM音声シーク・cross-context lease・実UI操作・MP4/WebM受入の合格を意味しない。変更後のBrowser acceptance再実行結果を新たな証跡として記録する。


### 同一オリジン判定の実アクセス証明へ変更（2026-12-09）

srcdocの `location.origin` 文字列だけで親と子の同一オリジンを判定すると、シリアライズ値 `null` を返す環境で偽陰性になり得る。専用lease診断では、子フレームの `document` と親側の `contentDocument` が同一オブジェクトとして取得でき、かつ子フレームのIndexedDB `open` APIへアクセスできることを確認する方式へ変更した。これは同一オリジンポリシーによる実アクセス判定であり、文字列比較だけで成功扱いにしない。その後のlease競合、所有者読戻し、stale release拒否、DB削除の各検査は従来どおり実行し、基準値は緩和しない。

 
## 2026-12-09 4回目 Secure Context Chromium受入結果

**Browser acceptance:** [Run 48262162350](https://github.com/Show928/TextVideoEditerV2.9/actions/runs/48262162350) — success  
**Pages build / deploy:** [Run 48262161310](https://github.com/Show928/TextVideoEditerV2.9/actions/runs/48262161310) — success  
**対象HEAD:** `ccad81cd85e25a188ab2c55a76a04a55d8678491`

Playwright 1.64.1公式コンテナ、Chromium、Node.js 22、`http://127.0.0.1:4173`（Secure Context）で実行。

成功した自動試験：
- VideoExportEngine engine self-test：840/840。
- ProjectData V2実IndexedDB roundtrip：3,710 bytes、約10.2 ms。
- Native IndexedDB storage／backup／restore：合格。
- Native cross-tab：7/7。
- Native cross-context lease primitive：6/6。子フレームのDocumentアクセスとIndexedDB open APIで同一オリジン性を確認し、2者の同時claimで一方のみ取得、所有者読戻し、stale owner release拒否、一時DB削除まで確認。
- Synthetic media：4/4。
- Timeline transform：65/65。
- Phase 2 Motion：25/25。
- IndexedDB page reload readback：別ページインスタンスで読み戻し、cleanup確認。
- JavaScript page errors：0、console errors：0。

実メディアE2E：
- WebM VP9/Opus：60,746 bytesをOPFS temporary targetへ出力し、完成ファイルの再読込・映像／音声デコードに成功。
- 映像尺2.000秒、音声尺2.013秒、A/V duration差0.013秒、開始時刻差0.007秒。
- 映像seek coverage 3/3、音声seek coverage 3/3。
- このrunのformat結果はWebMのみ。MP4は合格として記録しない。外部プレーヤー再生も未実施。

受入ゲート：
- Workflow preflight：22 OK / 1 WARN / 0 FAIL。
- 唯一のWARNは `storage-persisted`。ブラウザーの保存領域永続化許可は未取得。自動で許可要求は行っていないため、容量圧迫時にブラウザーがデータを整理する可能性がある。
- 自動受入の全チェックはpass、hard failures=0。ただし `phase1Status=environment-limited`、`phase1ReleaseReady=false`。Canvas2Dの `getImageData` に関するperformance warningも記録（console errorではない）。
- 実UIのドラッグ／8方向変形／Shift・Alt・Escape、画面上のUndo/Redo、物理別タブ・ブラウザー完全再起動、外部プレーヤー再生、Firefox/Safari相当環境は引き続き手動受入待ち。

したがって、**自動受入CIとWebM E2Eは合格したが、V2.9.148全体の正式リリース判定は未完了**とする。
