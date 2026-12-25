# A/B テスト

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#experiments

<a id="experiments"></a>
## A/B テスト

オンボーディングの長さや難しさなどの内容をゲームの中に作り分けておき、どちらがよく遊ばれるかを比べられます。GameRush がプレイヤーごとに変種を割り当て、平均プレイ時間や翌日も遊んだ人の割合を、変種ごとに Studio に出します。JavaScript `v0.42.0` 以降の SDK で使えます。

Studio のゲーム管理ページの「A/B テスト」で、20 件まで作れます。決めるのは、キー（英小文字か数字で始まり、英小文字・数字・`_`・`-` の 32 文字まで）、対象（全員か、はじめて遊ぶ人だけ）、2〜4 個の変種と割合です。先頭の変種が基準です。同時に 3 件まで始められ、始めた後は変えられません。始めてから 90 日で自動で終わります。

**A/B テストは 2027年1月12日（日本時間）から始められます。それより前は `Unavailable` が返ります。Studio での下書きと、モックでの動作確認は先にできます。日付を変えるときは [SDK ガイド](https://gamerush.jp/sdk#experiments) に載せます。**

```javascript
// JavaScript（起動の時に 1 回呼ぶ）
const tested = await GRush.experiments.getVariant("onboarding");
// 読めなかったときは、基準の内容で始める
const variant = tested.ok ? tested.value.variant : "control";
if (variant === "short") startShortTutorial();
else startTutorial();
```

**失敗したときの内容を必ず決めておき、基準と同じにしてください。GameRush の外・古い GameRush・通信の失敗では、変種が返りません。**

- 起動の時に 1 回呼び、結果を持っておいてください。フィードの閲覧モードの間も、ゲストにも返ります。遊ばずに通り過ぎた人は、結果に数えません。
- 同じプレイヤーには同じ変種が返ります。ゲストのときに割り当てた変種は、サインインした後も続きます。
- `active` は、結果に数える割り当てなら真です。下書き・終わったテスト・対象でないプレイヤー・自分に固定した変種では偽です。内容は `active` によらず `variant` で決めてください。
- 作者は、Studio の「自分に出す変種」で、自分に出る変種を固定できます。下書きでも効くので、始める前に、本番の配信で全部の変種を確かめられます。
- テストを終えると、終えるときに選んだ変種が全員に返ります。選んだ内容だけを残したビルドを出した後は、呼び出しごと消せます。
- 比べる値は GameRush が数えるので、ゲームは何も送りません。オンボーディングのステップをアナリティクスで送っていれば、ステップに届いた人の割合も変種ごとに出ます。
- 変種ごとに 20 人が遊ぶまで、平均や割合は出ません。

- Studio で作っていないキーは `ExperimentNotFound`、形の合わないキーは `InvalidParams` です。
- 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）`RateLimited` です（[呼び出しの回数の上限](sdk-basics.md#rate-limits)）。
- `protocolVersion` 25 未満の GameRush と GameRush の外では `Unsupported` です。`protocolVersion` が 25 以上でも、GameRush のアプリ側が古いと `Unsupported` が返るので、対応しているかは `protocolVersion` ではなく結果で見分けてください。
- ローカルのモックは、`GRush.mock.config.experiments` に置いた A/B テストだけを受けます（[エディタでの動作確認](testing.md#testing)）。
- Unity と Godot の SDK にはありません。

| 呼び出し | JavaScript |
|---|---|
| 変種を読む | `experiments.getVariant(key)` |
| 変種の値 | `key・variant・active` |
