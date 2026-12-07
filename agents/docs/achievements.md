# 実績

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#achievements

<a id="achievements"></a>
## 実績

Studio のゲーム管理ページの「実績」で、そのゲームの実績を 50 件まで定められます。決めるのは、名前（英小文字か数字で始まり、英小文字・数字・`_`・`-` の 32 文字まで）、言語ごとのタイトル（60 文字まで）と説明（200 文字まで。省けます）、アイコン（用意された 16 種から選びます）、解除するまで中身を伏せるか（隠し実績）、解除の報酬（「解除の報酬」で、「なし」「バッジ」「アイコンのフレーム」「プロフィールの背景」から選びます）です。名前は作った後は変えられません。実績は、ゲームから呼ぶ前に Studio で作っておいてください。

プレイヤーが GameRush のプロフィールの編集の画面で「実績をプロフィールに公開する」をオンにしていると、そのプレイヤーが解除した実績のタイトル・説明・アイコンが、そのプレイヤーの公開プロフィールにゲームごとに並び、誰でも見られます。報酬に「バッジ」を選んだ実績は、プロフィールのバッジの欄にも並びます。並ぶのは、公開しているゲームの有効な実績です。隠し実績は、解除していても並びません。

報酬に飾り（「アイコンのフレーム」「プロフィールの背景」）を選んだときは、もらえる飾りも選びます。飾りは GameRush が用意したものから選び、画像は置けません。名前のスタイルと、GameRush Plus の特典の飾りは、報酬にできません。その実績を解除したプレイヤーは、その飾りを手に入れます。手に入るのは、公開しているゲームの有効な実績の解除です。どのゲームの実績で手に入れた飾りかは、プレイヤーのプロフィールに出ません。ただし、飾りの種類から、プレイヤーがそのゲームを遊んだことが推測されることがあります。

何をしたら解除になるかは、ゲームが決めます。ゲームは条件を満たしたときに名前を渡して解除を呼び、GameRush はプレイヤーごとに解除を記録します。

```csharp
// Unity
// 最初のステージをクリアしたら解除する（Studio で名前 "first_clear" の実績を定める）
var unlocked = await GRush.Achievements.UnlockAsync("first_clear");
if (unlocked.Ok && unlocked.Value.NewlyUnlocked) PlayFanfare();

// 実績の画面を出す
var list = await GRush.Achievements.ListAsync();
if (list.Ok)
{
    foreach (var achievement in list.Value)
    {
        // 隠し実績は、解除するまで Title が null
        AddRow(achievement.Title ?? "？？？", achievement.Icon, achievement.Unlocked);
    }
}
```

```gdscript
# Godot
var unlocked: Dictionary = await GRush.achievements.unlock("first_clear")
if unlocked["ok"] and unlocked["value"]["newly_unlocked"]:
    play_fanfare()

var list: Dictionary = await GRush.achievements.list()
if list["ok"]:
    for achievement in list["value"]:
        # 隠し実績は、解除するまで title が null
        var title = achievement["title"] if achievement["title"] != null else "？？？"
        add_row(title, achievement["icon"], achievement["unlocked"])
```

```javascript
// JavaScript
const unlocked = await GRush.achievements.unlock("first_clear");
if (unlocked.ok && unlocked.value.newlyUnlocked) playFanfare();

const list = await GRush.achievements.list();
if (list.ok) {
  for (const achievement of list.value) {
    // 隠し実績は、解除するまで title が null
    addRow(achievement.title ?? "？？？", achievement.icon, achievement.unlocked);
  }
}
```

- 解除を受けるのは、プレイヤーがそのゲームをプレイしている間だけです。フィードの閲覧モードの間（[閲覧中のプレビュー](pause-and-touch.md#pause-preview)の間と、プレイしてから閲覧モードへ戻った後を含みます）は、解除済みの実績でも、解除は `Unavailable` です。起動した直後（プレイヤーがプレイを始める前）には解除を呼ばず、プレイ中に条件を満たしたときに呼んでください。一覧は、閲覧モードの間も読めます。
- 解除は、同じ実績に何度呼んでも失敗しません。初めて解除した呼び出しだけ、結果の `newlyUnlocked`（Unity は `NewlyUnlocked`、Godot は `newly_unlocked`）が真になります。解除済みの実績では偽になり、初めて解除した時刻が返ります。解除済みかどうかをまとめて知りたいときは、一覧で読み、解除していない実績だけを、条件を満たしたときに解除してください。解除済みの実績をまとめて解除し直すと、[呼び出しの回数の上限](sdk-basics.md#rate-limits)に当たります。
- 新しく解除できたとき、GameRush はフィードの上端に、その実績のタイトルとアイコンのトーストを出します。出すのは Studio で定めたタイトルとアイコンで、ゲームからは渡せません。解除で飾りが手に入ったときは、トーストの見出しが「アイコンのフレームを獲得」のように手に入れた飾りの種類になります。公開していないゲームでの解除のように飾りが手に入らないときは、見出しは「実績を解除」です。解除済みの実績の解除と、失敗した解除では出しません。埋め込みでは、解除を記録して結果を返し、トーストは出しません。iOS のアプリでは、トーストがゲームの画面に隠れて見えないことがあります。解除を必ず伝えたい演出は、`newlyUnlocked` を見てゲームの中で出してください。
- 一覧は、有効な実績を Studio の並びの順で返します。タイトルと説明はプレイヤーの言語で選び、無ければゲームの既定の言語・日本語・英語・ほかの言語の順で選びます。選んだ言語に説明が無ければ、説明は `null` です。
- 隠し実績は、プレイヤーが解除するまで、一覧のタイトルと説明が `null` です。名前・アイコン・隠し実績かどうかは返ります。解除する前に見せたい文言は、ゲームの側で用意してください。解除の結果の実績には、隠し実績でもタイトルと説明が入ります。
- アイコンは絵柄の名前で返ります（`trophy`・`medal`・`star`・`crown`・`flag`・`flame`・`bolt`・`gem`・`shield`・`target`・`rocket`・`heart`・`puzzle`・`key`・`clock`・`sparkles`）。

**解除が記録されるのは、サインインしたプレイヤーだけです。ゲストの解除は `SignInRequired` で、記録されません。一覧はゲストにも返り、どの実績も解除していない状態です。**

- Studio で定めていない名前と、無効にした実績の名前は `AchievementNotFound`、形の合わない名前は `InvalidParams` です。
- 解除は 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）、一覧は 5 秒に 1 回より多く呼ぶと（続けて 2 回までは通ります）`RateLimited` です（[呼び出しの回数の上限](sdk-basics.md#rate-limits)）。一覧は実績の画面を開いたときに読み、結果を手元に持って使い回してください。
- プレイヤーがプレイしていない間のほか、GameRush がプレイのセッションを確かめられないときも、解除は `Unavailable` です。
- `protocolVersion` 19 未満の GameRush と GameRush の外では、解除も一覧も `Unsupported` です。Unity は `GRush.IsAchievementsAvailable` で前もって確かめられます。
- Unity `v1.28.0`・Godot `v1.25.0`・JavaScript `v0.30.0` 以降の SDK で呼べます。
- ゲームの作者は、Studio の実績の一覧の「自分の解除を消す」で、解除する前の状態に戻して試し直せます。
- エディタのモックは、Unity の `GRushMock.Achievements`・Godot の `GRushMock.achievements`・JavaScript の `GRush.mock.config.achievements` に置いた実績を一覧で返し、その名前の解除だけを受けます。トーストは出さず、プレイしていない間の解除も断りません。

| 呼び出し | Unity | Godot | JavaScript |
|---|---|---|---|
| 解除する | `Achievements.UnlockAsync(key)` | `achievements.unlock(key)` | `achievements.unlock(key)` |
| 解除の値 | `NewlyUnlocked（bool）・Achievement` | `value["newly_unlocked"]（bool）・value["achievement"]` | `value.newlyUnlocked・value.achievement` |
| 一覧を読む | `Achievements.ListAsync()` | `achievements.list()` | `achievements.list()` |
| 実績の値 | `Key・Title・Description・Icon・Hidden・Unlocked・UnlockedAtMs・UnlockedAt` | `key・title・description・icon・hidden・unlocked・unlocked_at_ms` | `key・title・description・icon・hidden・unlocked・unlockedAtMs` |

解除した時刻は、初めて解除した時刻の UNIX 時刻のミリ秒です。解除していない実績では、Unity は 0、Godot と JavaScript は `null` です。Unity の `UnlockedAt` は、同じ時刻の `DateTimeOffset?` で、解除していない実績では `null` です。一覧の値は実績の配列で、解除の値の実績も同じ形です。
