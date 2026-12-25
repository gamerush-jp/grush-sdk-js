# GameRush 向けのゲームを作るときの決まり

> AI エージェント向けの文書です。GameRush の JavaScript SDK（{{GRUSH_SDK_VERSION}}）に同梱された写しで、中身は GameRush の開発者向け文書（https://gamerush.jp/developers）と同じです。手で直さないでください。入れ直すには、プロジェクトの根で `npx -p github:gamerush-jp/grush-sdk-js grush agents` を実行する。

GameRush（https://gamerush.jp）は、ブラウザで動くゲームを縦のフィードで次々に遊ぶサービスです。ゲームは作者が上げたビルドから配信します。

## 必ず守ること

1. ビルドの合計は 100MB まで、ファイル数は 2000 までです。HTML は1ファイル 5MB までです。
2. 上げられるファイルの拡張子は次だけです（後ろに `.br` / `.gz` が付いた名前は、その前の拡張子で決まります）: `.html` `.js` `.wasm` `.data` `.json` `.png` `.jpg` `.jpeg` `.gif` `.bmp` `.css` `.unityweb` `.pck` `.ico` `.svg` `.webp` `.mp3` `.m4a` `.aac` `.ogg` `.wav` `.mp4` `.txt` `.csv` `.xml` `.yml` `.yaml` `.ttf` `.woff` `.woff2` `.webmanifest` `.bytes` `.bundle` `.assetbundle` `.bin` `.dat` `.bank` `.ress` `.resource` `.fnt` `.atlas` `.skel` `.glsl` `.frag` `.vert` `.tmx` `.tsx` `.tmj` `.tsj` `.otf` `.webm` `.ktx` `.pvr` `.ktx2` `.basis` `.glb` `.ldtk`。Studio の画面で上げて Unity と判別されたビルドでは、表に無いファイルを黙って除きます（`StreamingAssets` の下を除く）。
3. HTML は圧縮せずに入れます。圧縮した HTML（`.html.gz` / `.html.br`）は、Studio の画面と JavaScript SDK の `grush upload` では黙って除かれ、HTTP API ではビルドごと受け付けません。
4. Studio の画面で上げたビルドは中身からエンジンを判別し、Unity・Godot・GDevelop と判別されたものは、書き出した HTML の代わりに GameRush 側のプレイヤーで起動します。Phaser と Web（その他のツール）は最上位の `index.html` をそのまま使います。HTTP API と JavaScript SDK の `grush upload` で上げたビルドは判別を通らず、送ったファイルをそのまま使い、最上位の `index.html` が入口です（[engines.md](docs/engines.md#formats)）。
5. HTML にパスワードの入力欄（`<input type="password">`）や、外のサイトへ自動で移る `<meta http-equiv="refresh">` があると、ビルドごと受け付けません。
6. ランキングの枠は作者が宣言し、ゲームからは作れません。宣言はビルドの最上位の `grush.json`・Studio の画面・HTTP API のどれでもできます。宣言していない key への投稿は `invalidParams` です（[leaderboards.md](docs/leaderboards.md)）。
7. ゲームは GameRush 本体と別のオリジン（`{ゲームの ID}.g-rush.org`）の、sandbox 付きの iframe の中で動きます。ページ全体の移動（`window.top` の書き換え）はできず、`alert` / `confirm` / `prompt` は出ません。
8. ゲームが通信できるのは、ゲーム自身のオリジンと、[engines.md](docs/engines.md#network) の表の先だけです。自分のサーバー・外部のサービス・CDN とは `fetch` / `XMLHttpRequest` / WebSocket のどれでも通信できず、外部のスクリプト・画像・音声・フォントも読めません。要るファイルはビルドに含め、セーブ・ランキング・マルチプレイは SDK の機能を使います。
9. アプリ版の GameRush でも、ゲームに端末のネイティブ API は渡りません。Web 標準の API と SDK の機能だけを使います。
10. SDK の呼び出しは例外を投げず、結果の `ok` と `code` を返します（アナリティクスだけは真偽値）。必ず `ok` を確かめてから `value` を使います。GameRush の外で動かすと `unsupported` が返ります（[sdk-basics.md](docs/sdk-basics.md)）。
11. SDK の呼び出しには回数の上限があります。毎フレーム呼ばず、結果を手元に持って使い回します。
12. 次のゲームへ送られると、ゲームは止まって `visibilitychange`（`hidden`）が届き、まもなく閉じられます。セーブはこのときに送ります（[pause-and-touch.md](docs/pause-and-touch.md)）。

## JavaScript で気をつけること

- 最上位に `index.html` を置き、`index.html` から読むファイルは相対パスで参照する（`/assets/...` のようなルート絶対パスが `src` / `href` にあるとアップロードできない）。
- SDK は `<script src="https://cdn.jsdelivr.net/gh/gamerush-jp/grush-sdk-js@v<版>/grush-sdk.js">` か、ビルドに含めた `grush-sdk.mjs` の import で読む。ほかの CDN からは読めない（[setup-javascript.md](docs/setup-javascript.md)）。
- ビルドは `grush upload <フォルダ|zip> --game <ゲーム ID>` で上げられる（`grush help`）。
- クラウドセーブ（`GRush.cloudSave`）は JavaScript の SDK だけにある。

## 文書の地図

| ファイル | 読むとき |
|---|---|
| [sdk-basics.md](docs/sdk-basics.md) | SDK を初めて呼ぶとき。結果の `ok` と `code`・エラーコード・呼び出しの回数の上限・一時停止 |
| [setup-unity.md](docs/setup-unity.md) | Unity の SDK を入れるとき・C# の型を調べるとき |
| [setup-godot.md](docs/setup-godot.md) | Godot の SDK を入れるとき・GDScript の戻り値の形を調べるとき |
| [setup-javascript.md](docs/setup-javascript.md) | 素の `index.html` のゲームに SDK を入れるとき・クラウドセーブを使うとき |
| [engines.md](docs/engines.md) | ビルドを書き出す・zip にするとき。受け取れるファイル・上限・通信できる先・弾かれたときの確認 |
| [optimization.md](docs/optimization.md) | ロードが遅い・重い・スマホで落ちるとき。エンジンごとのおすすめのビルド設定 |
| [pause-and-touch.md](docs/pause-and-touch.md) | フィードで止められたときの振る舞い・セーブの時機・タッチ操作・画面の端に隠れる分の避け方・スクショの撮られ方を決めるとき |
| [leaderboards.md](docs/leaderboards.md) | スコアを送る・ランキングを出すとき。`grush.json` での宣言 |
| [player-state.md](docs/player-state.md) | ほかのプレイヤーに見せる状態（クラウドに置く公開のセーブ）・相手探し・通報を使うとき |
| [multiplayer.md](docs/multiplayer.md) | 部屋に入って対戦・協力するとき・フレンドを部屋へ招くとき |
| [inbox.md](docs/inbox.md) | プレイヤーどうしでメッセージや贈り物を送るとき |
| [trade.md](docs/trade.md) | プレイヤーどうしでアイテムを交換するとき |
| [analytics.md](docs/analytics.md) | ゲームの中の進み具合や離脱をイベントで送るとき |
| [share.md](docs/share.md) | スクショや画像を添えて共有するとき・共有リンクに起動パラメータを載せるとき |
| [locale.md](docs/locale.md) | ゲームの文言をプレイヤーの言語に合わせるとき |
| [launch-params.md](docs/launch-params.md) | 共有リンクや招待から開かれたときに渡る値を読むとき |
| [server-time.md](docs/server-time.md) | 日替わりの問題のように、端末の時計を進めても変わらない時刻で判定するとき |
| [creator.md](docs/creator.md) | 遊んでいるのがゲームの作者本人かで振る舞いを変えるとき |
| [sign-in.md](docs/sign-in.md) | ゲストのプレイヤーにサインインを勧めるとき |
| [notifications.md](docs/notifications.md) | Studio で定めた通知（決まった文面と送る時機）を、ゲームの中から予約・取り消すとき |
| [achievements.md](docs/achievements.md) | Studio で定めたトロフィーを、ゲームの中から獲得させる・トロフィーの一覧を出すとき |
| [rewards.md](docs/rewards.md) | ログインボーナスを配るとき。Studio で定めたログインボーナスを、毎日・毎週・毎月・一度だけ受け取らせる |
| [experiments.md](docs/experiments.md) | オンボーディングや難しさなどの内容を作り分けて、プレイ時間などをプレイヤーの群で比べるとき |
| [shop.md](docs/shop.md) | ゲーム内アイテムを売る・購入を受け取るとき |
| [motion.md](docs/motion.md) | 加速度センサーやジャイロで、端末を傾けて遊ぶ操作を作るとき |
| [screen.md](docs/screen.md) | 横長のゲームを作るとき。スマートフォンでゲームの画面を横向き・縦向きに切り替えるとき |
| [testing.md](docs/testing.md) | GameRush の外（エディタ・手元のサーバ）で SDK の呼び出しを試すとき。モックの振る舞い |
| [build-settings.md](docs/build-settings.md) | Unity・Godot の SDK のメニューやコマンドラインで、推奨設定のビルドを作るとき |
| [editor-upload.md](docs/editor-upload.md) | Unity のメニューからログインしてビルドを上げるとき |
| [api-tokens.md](docs/api-tokens.md) | CI や自分のツールから HTTP API を呼ぶためのトークンを発行・取得するとき |
| [http-api.md](docs/http-api.md) | 作者の手元や CI から HTTP API を呼ぶとき。認証・エラーの形 |
| [http-api-games.md](docs/http-api-games.md) | ゲームの作成・設定変更・多言語の訳・公開設定・サムネイルを API で行うとき |
| [http-api-builds.md](docs/http-api-builds.md) | ビルドを API で上げるとき（ファイルの一覧・送信・完了） |
| [http-api-leaderboards-analytics.md](docs/http-api-leaderboards-analytics.md) | ランキングの定義を API で宣言するとき・アナリティクスの数字を API で読むとき |
| [http-api-shop.md](docs/http-api-shop.md) | 販売するアイテムの商品を API で登録・変更するとき |
| [http-api-event-cards.md](docs/http-api-event-cards.md) | アップデートやイベントのお知らせのカードを API や grush card post で投稿するとき |

載せられるゲームと審査の考え方は、ゲーム掲載ポリシー（https://gamerush.jp/import-policy）にあります。
