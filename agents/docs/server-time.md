# サーバの時刻

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#server-time

<a id="server-time"></a>
## サーバの時刻

GameRush のサーバの今の時刻を読めます。端末の時計を進めても変わらないので、ログインボーナスや日替わりの判定に使えます。

```csharp
// Unity
var now = await GRush.Time.GetServerTimeAsync();
if (now.Ok && IsNewDay(lastBonusAt, now.Value.ServerTime))
{
    GiveDailyBonus(now.Value.ServerTimeMs);
}
```

```gdscript
# Godot
var now: Dictionary = await GRush.time.get_server_time()
if now["ok"] and is_new_day(last_bonus_at, now["value"]["server_time_ms"]):
    give_daily_bonus(now["value"]["server_time_ms"])
```

```javascript
// JavaScript
const now = await GRush.time.getServerTime();
if (now.ok && isNewDay(lastBonusAt, now.value.serverTimeMs)) {
  giveDailyBonus(now.value.serverTimeMs);
}
```

値は UNIX 時刻のミリ秒です。呼ぶたびにサーバへ問い合わせ、往復の時間の半分を足して返します。誤差は往復の時間の半分までです。

**読めなかったときに端末の時計で答えることはしません。サーバへ届かないときは `Unavailable`、`protocolVersion` 16 未満の GameRush と GameRush の外では `Unsupported` です。そのときは判定を後回しにするか、時計を使わない遊び方へ切り替えてください。**

- 2 秒に 1 回より多く呼ぶと（続けて 3 回までは通ります）`RateLimited` です。毎フレーム時刻が要るときは、読んだ値と端末の単調な時計（Unity は `Time.realtimeSinceStartupAsDouble`、Godot は `Time.get_ticks_msec()`、JavaScript は `performance.now()`）の差を持って見積もってください。
- Unity `v1.24.0`・Godot `v1.21.0`・JavaScript `v0.25.0` 以降の SDK で呼べます。
- エディタのモックは端末の時計を返します。

| 呼び出し | Unity | Godot | JavaScript |
|---|---|---|---|
| サーバの時刻を読む | `Time.GetServerTimeAsync()` | `time.get_server_time()` | `time.getServerTime()` |
| 値 | `ServerTimeMs（long）・ServerTime（DateTimeOffset）` | `value["server_time_ms"]（int）` | `value.serverTimeMs` |
