# 実績

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#achievements

<a id="achievements"></a>
## 実績

Studio のゲーム管理ページの「実績」か、ビルドに同梱する `grush.json`（下の「grush.json で宣言する」）で、そのゲームの実績を 50 件まで定められます。決めるのは、名前（英小文字か数字で始まり、英小文字・数字・`_`・`-` の 32 文字まで）、言語ごとのタイトル（60 文字まで）と説明（200 文字まで。省けます）、アイコン（用意された 16 種から選びます）、解除するまで中身を伏せるか（隠し実績）、解除の報酬です。Studio では、報酬を「解除の報酬」で「なし」「バッジ」から選びます。アイコンのフレームとプロフィールの背景は、`grush.json` で画像を名指して報酬にします。名前は作った後は変えられません。実績は、ゲームから呼ぶ前に Studio か `grush.json` で作っておいてください。

プレイヤーが GameRush のプロフィールの編集の画面で「実績をプロフィールに公開する」をオンにしていると、そのプレイヤーが解除した実績のタイトル・説明・アイコンが、そのプレイヤーの公開プロフィールにゲームごとに並び、誰でも見られます。報酬に「バッジ」を選んだ実績は、プロフィールのバッジの欄にも並びます。並ぶのは、公開しているゲームの有効な実績です。隠し実績は、解除していても並びません。

報酬を飾り（「アイコンのフレーム」「プロフィールの背景」）にした実績を解除したプレイヤーは、`grush.json` で名指した画像を、飾りとして自分のプロフィールに付けられます。手に入るのは、公開しているゲームの有効な実績の解除で、画像が審査で承認されたビルドのものになった後です。画像の飾りはゲームごとの絵柄なので、付けると、どのゲームで手に入れたかがほかのプレイヤーに分かります。名前のスタイルは報酬にできません。GameRush が用意した飾りは、全員が持つものか GameRush Plus の特典なので、新しく報酬にできません。GameRush が用意した飾りを報酬にしている実績は、作者が報酬を選び直すまでその報酬のままです。その飾りを GameRush Plus に入っていないプレイヤーが使えるのは、GameRush が定めた境の時刻より前にその実績を解除した場合だけです。報酬を選び直すと、その飾りは前に解除したプレイヤーも使えなくなります。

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
- 新しく解除できたとき、GameRush はフィードの上端に、その実績のタイトルとアイコンのトーストを出します。出すのは Studio か `grush.json` で定めたタイトルとアイコンで、ゲームからは渡せません。解除で飾りが手に入ったときは、トーストの見出しが「アイコンのフレームを獲得」のように手に入れた飾りの種類になります。公開していないゲームでの解除や、画像が審査を待っている間のように飾りが手に入らないときは、見出しは「実績を解除」です。解除済みの実績の解除と、失敗した解除では出しません。埋め込みでは、解除を記録して結果を返し、トーストは出しません。iOS のアプリでは、トーストがゲームの画面に隠れて見えないことがあります。解除を必ず伝えたい演出は、`newlyUnlocked` を見てゲームの中で出してください。
- 一覧は、有効な実績を Studio の並びの順で返します。タイトルと説明はプレイヤーの言語で選び、無ければゲームの既定の言語・日本語・英語・ほかの言語の順で選びます。選んだ言語に説明が無ければ、説明は `null` です。
- 隠し実績は、プレイヤーが解除するまで、一覧のタイトルと説明が `null` です。名前・アイコン・隠し実績かどうかは返ります。解除する前に見せたい文言は、ゲームの側で用意してください。解除の結果の実績には、隠し実績でもタイトルと説明が入ります。
- アイコンは絵柄の名前で返ります（`trophy`・`medal`・`star`・`crown`・`flag`・`flame`・`bolt`・`gem`・`shield`・`target`・`rocket`・`heart`・`puzzle`・`key`・`clock`・`sparkles`）。

**解除が記録されるのは、サインインしたプレイヤーだけです。ゲストの解除は `SignInRequired` で、記録されません。一覧はゲストにも返り、どの実績も解除していない状態です。**

- Studio か `grush.json` で定めていない名前と、無効にした実績の名前は `AchievementNotFound`、形の合わない名前は `InvalidParams` です。
- 解除は 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）、一覧は 5 秒に 1 回より多く呼ぶと（続けて 2 回までは通ります）`RateLimited` です（[呼び出しの回数の上限](sdk-basics.md#rate-limits)）。一覧は実績の画面を開いたときに読み、結果を手元に持って使い回してください。
- プレイヤーがプレイしていない間のほか、GameRush がプレイのセッションを確かめられないときも、解除は `Unavailable` です。
- `protocolVersion` 19 未満の GameRush と GameRush の外では、解除も一覧も `Unsupported` です。Unity は `GRush.IsAchievementsAvailable` で前もって確かめられます。
- Unity `v1.28.0`・Godot `v1.25.0`・JavaScript `v0.30.0` 以降の SDK で呼べます。
- ゲームの作者は、Studio の実績の一覧の「自分の解除を消す」で、解除する前の状態に戻して試し直せます。
- エディタのモックは、Unity の `GRushMock.Achievements`・Godot の `GRushMock.achievements`・JavaScript の `GRush.mock.config.achievements` に置いた実績を一覧で返し、その名前の解除だけを受けます。トーストは出さず、プレイしていない間の解除も断りません。
- JavaScript のモックは `v0.32.0` から、`grush.json` の実績も、ランキングと同じ読み方（[ランキング](leaderboards.md#leaderboards)の「grush.json で宣言する」）で読み、`GRush.mock.config.achievements` の後ろに足します。`GRush.mock.loadManifest(manifest)` に中身を渡すと、同じ名前の `GRush.mock.config.achievements` の実績を置き換えます。宣言は足していき、後の宣言に書かなかった実績も残ります。文言は、モックの表示言語・日本語・英語・GameRush の言語の並びの順で、書いてある最初の言語を選びます。報酬の画像は、パスの形だけを確かめます。Unity と Godot のモックは `grush.json` の実績を読みません。`achievements` を書いた `grush.json` をそのモックで読むには、Unity `v1.29.1`・Godot `v1.26.1` 以降が要ります（それより前の版は、知らない項目として警告し、ランキングの宣言も使いません）。

| 呼び出し | Unity | Godot | JavaScript |
|---|---|---|---|
| 解除する | `Achievements.UnlockAsync(key)` | `achievements.unlock(key)` | `achievements.unlock(key)` |
| 解除の値 | `NewlyUnlocked（bool）・Achievement` | `value["newly_unlocked"]（bool）・value["achievement"]` | `value.newlyUnlocked・value.achievement` |
| 一覧を読む | `Achievements.ListAsync()` | `achievements.list()` | `achievements.list()` |
| 実績の値 | `Key・Title・Description・Icon・Hidden・Unlocked・UnlockedAtMs・UnlockedAt` | `key・title・description・icon・hidden・unlocked・unlocked_at_ms` | `key・title・description・icon・hidden・unlocked・unlockedAtMs` |

解除した時刻は、初めて解除した時刻の UNIX 時刻のミリ秒です。解除していない実績では、Unity は 0、Godot と JavaScript は `null` です。Unity の `UnlockedAt` は、同じ時刻の `DateTimeOffset?` で、解除していない実績では `null` です。一覧の値は実績の配列で、解除の値の実績も同じ形です。

### grush.json で宣言する

ランキングと同じ `grush.json`（[ランキング](leaderboards.md#leaderboards)の「grush.json で宣言する」。置く場所・大きさの上限・反映の時点も同じです）の `achievements` に、実績を宣言できます。アイコンのフレームとプロフィールの背景の報酬には、ビルドに同梱した画像を名指します。

```json
{
  "achievements": [
    {
      "key": "first_clear",
      "texts": {
        "ja": { "title": "はじめてのクリア", "description": "ステージ1をクリアする" },
        "en": { "title": "First clear", "description": "Clear stage 1." }
      },
      "icon": "flag",
      "reward": { "kind": "badge" }
    },
    {
      "key": "boss",
      "texts": { "ja": { "title": "ボスを倒す" } },
      "icon": "crown",
      "hidden": true,
      "reward": { "kind": "frame", "image": "decorations/boss-frame.gif" }
    }
  ]
}
```

| 項目 | 必須 | 値 |
|---|---|---|
| `key` | 必須 | 実績の名前。ゲームから解除するときの識別子 |
| `texts` | 必須 | 言語（`ja`・`en`・`ko`・`zh-Hans`・`zh-Hant`・`id`・`fil`・`vi`・`th`）ごとの `title` と `description`（省けます）。1 言語以上 |
| `icon` | 必須 | アイコンの絵柄の名前 |
| `hidden` | 任意 | 省くと `false`。`true` で隠し実績 |
| `reward` | 任意 | 省くと `{ "kind": "none" }`。`{ "kind": "badge" }` か、`{ "kind": "frame" \| "background", "image": "<ビルドの最上位からのパス>" }` |

| 報酬の種類 | 画像の大きさ（ピクセル） | 上限 |
|---|---|---|
| `frame`（アイコンのフレーム。中央を透明にします） | 512×512 | 1MB |
| `background`（プロフィールの背景） | 1500×500 | 3MB |

- 画像は GIF か WebP で、動く絵も使えます。ほかの形式・拡張子と中身の形式が違うもの・大きさが表と違うもの・圧縮して上げたもの・ビルドに無いものがあると、アップロードは失敗します。Studio はアップロードの前に同じ規則で確かめます。動きを減らす設定のプレイヤーには、1 コマ目の静止画で出します。
- 画像の審査は、ビルドの審査とまとめて行います。画像は、そのビルドが審査で承認されて配信されるビルドになった後に、飾りとして配られます。限定公開と非公開のゲームの画像は、公開の審査で承認されるまで配られません。承認の後、GameRush は画像の中を読み、コマ数が 300 までであることと、絵として読めることを確かめます。通らなかった画像は配られず、Studio の実績にその理由が出ます。
- 反映は `key` ごとです。`grush.json` に書かなかった `key` の実績は、消えも止まりもしません。止めるときと並びを変えるときは、Studio の画面で行ってください。`grush.json` には `enabled` を書けません。Studio で止めた実績は、ビルドを上げ直しても止まったままです。
- `grush.json` に書いた `key` の文言・アイコン・隠し実績かどうか・報酬は、`grush.json` を含むビルドを次に上げたときにファイルの値へ戻ります。GameRush が用意した飾りを報酬にしている実績を `grush.json` で宣言すると、その報酬は宣言の報酬に置き換わり、前に解除したプレイヤーもその飾りを使えなくなります。
- 今ある実績と合わせて 1 ゲーム 50 件を超える宣言は、アップロードが失敗します。確かめた後に Studio で実績を足したときのように、反映の時点で書けなかった実績は、ビルドを配信したまま書かれず、アップロードの結果で知らせます。審査を待つビルドは承認の時点で反映し、そのとき書けなかった実績はアップロードの結果に出ないので、承認の後に Studio の実績で確かめてください。
- API トークンで `grush.json` を含むビルドを上げるときは、ランキングと同じく `builds:write` に加えて `leaderboards:write` が要ります。
