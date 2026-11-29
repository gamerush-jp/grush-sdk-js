# 通知を予約する

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#notifications

<a id="notifications"></a>
## 通知を予約する

Studio のゲーム管理ページの「通知」で、そのゲームを遊んだ人へ届く通知を 5 件まで定められます。決めるのは、名前（英小文字・数字・`_`・`-` の 32 文字まで）、送る時機、言語ごとの文面（各 60 文字まで）です。送る時機は「ランキングの順位が変わったとき」「遊んでから N 時間後」（1〜168）「翌日の H 時」（プレイヤーの地域の時刻で 0〜23 時）から選びます。

定めた通知は、SDK を呼ばなくても届きます。時間の契機は、そのゲームを最後に遊んだ時刻から数えます。ゲームからは、プレイヤーごとに通知を予約し直したり取り消したりできます。

```csharp
// Unity
// スタミナを使い切ったら、回復する頃に知らせる（Studio で名前 "stamina"・「遊んでから 3 時間後」と定める）
await GRush.Notifications.ScheduleAsync("stamina");
// 回復を待たずに遊び直したら取り消す
await GRush.Notifications.CancelAsync("stamina");
```

```gdscript
# Godot
var scheduled: Dictionary = await GRush.notifications.schedule("stamina")
var cancelled: Dictionary = await GRush.notifications.cancel("stamina")
```

```javascript
// JavaScript
await GRush.notifications.schedule("stamina");
await GRush.notifications.cancel("stamina");
```

- 予約すると、時間の契機の起点が今になります。起点は、最後に遊んだ時刻と予約した時刻の遅いほうです。取り消した通知も、もう一度届くようになります。
- 取り消した通知は、次に予約するまでそのプレイヤーには届きません。
- 結果は通知の名前と、呼んだ後の状態（予約していれば真）です。

**届くのは、サインインしていて、アプリで通知を有効にしている、直近 14 日以内に遊んだプレイヤーだけです。同じゲームからは 1 人に 24 時間で 1 通までで、送る時刻を 24 時間より過ぎた通知は送りません。届いたかどうかはゲームには分かりません。**

- 通知のタイトルはゲームの名前で、本文は定めた文面です。文面はプレイヤーの言語で選び、無ければゲームの既定の言語・日本語・英語・ほかの言語の順で選びます。
- 「ランキングの順位が変わったとき」の通知は、GameRush がランキングの順位の通知を送るときに、そのプッシュ通知の本文をこの文面にします。
- プレイヤーは通知の一覧から、そのゲームの通知を止められます。
- ゲストは `SignInRequired`、Studio で定めていない名前は `NotificationNotFound`、形の合わない名前は `InvalidParams`、2 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）`RateLimited`、`protocolVersion` 17 未満の GameRush と GameRush の外では `Unsupported` です。
- Unity `v1.25.0`・Godot `v1.22.0`・JavaScript `v0.26.0` 以降の SDK で呼べます。
- エディタのモックは、Unity の `GRushMock.Notifications`・Godot の `GRushMock.notifications`・JavaScript の `GRush.mock.config.notifications` に置いた名前だけを受け、通知は送りません。

| 呼び出し | Unity | Godot | JavaScript |
|---|---|---|---|
| 予約する | `Notifications.ScheduleAsync(key)` | `notifications.schedule(key)` | `notifications.schedule(key)` |
| 取り消す | `Notifications.CancelAsync(key)` | `notifications.cancel(key)` | `notifications.cancel(key)` |
| 値 | `Key・Scheduled（bool）` | `value["key"]・value["scheduled"]（bool）` | `value.key・value.scheduled` |
