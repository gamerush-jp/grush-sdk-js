# トロフィー

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#achievements

<a id="achievements"></a>
## トロフィー

Studio のゲーム管理ページの「トロフィー」か、ビルドに同梱する `grush.json`（下の「grush.json で宣言する」）で、そのゲームのトロフィーを 50 件まで定められます。決めるのは、名前（英小文字か数字で始まり、英小文字・数字・`_`・`-` の 32 文字まで）、言語ごとのタイトル（60 文字まで）と説明（200 文字まで。省けます）、アイコン（用意された 16 種から選びます）、獲得するまで中身を伏せるか（隠しトロフィー）、獲得の報酬です。Studio では、報酬を「獲得の報酬」で「なし」「ショーケース」から選びます。アイコンのフレーム・プロフィールの背景・名前の右のバッジ・コメント欄のスタンプは、`grush.json` で画像を名指して報酬にします。名前は作った後は変えられません。トロフィーは、ゲームから呼ぶ前に Studio か `grush.json` で作っておいてください。

プレイヤーが GameRush のプロフィールの編集の画面で「トロフィーをプロフィールに公開する」をオンにしていると、そのプレイヤーが獲得したトロフィーのタイトル・説明・アイコンが、そのプレイヤーの公開プロフィールにゲームごとに並び、誰でも見られます。報酬に「ショーケース」を選んだトロフィーは、プロフィールのショーケースにも並びます。並ぶのは、公開しているゲームの有効なトロフィーです。隠しトロフィーは、獲得していても並びません。

報酬を飾り（「アイコンのフレーム」「プロフィールの背景」）にしたトロフィーを獲得したプレイヤーは、`grush.json` で名指した画像を、飾りとして自分のプロフィールに付けられます。手に入るのは、公開しているゲームの有効なトロフィーの獲得で、画像が審査で承認されたビルドのものになった後です。画像の飾りはゲームごとの絵柄なので、付けると、どのゲームで手に入れたかがほかのプレイヤーに分かります。名前のスタイルは報酬にできません。GameRush が用意した飾りは、全員が持つものか GameRush Plus の特典なので、新しく報酬にできません。GameRush が用意した飾りを報酬にしているトロフィーは、作者が報酬を選び直すまでその報酬のままです。その飾りを GameRush Plus に入っていないプレイヤーが使えるのは、GameRush が定めた境の時刻より前にそのトロフィーを獲得した場合だけです。報酬を選び直すと、その飾りは前に獲得したプレイヤーも使えなくなります。

報酬をバッジ（`tag`）にしたトロフィーを獲得したプレイヤーは、`grush.json` で名指したアイコンの画像と文言を組にしたバッジを、自分の名前の右に付けられます。バッジはプロフィール・コメント欄・ゲームの中で開くプロフィールに出て、押すと入手元のゲームを開けます。手に入る条件は画像の飾りと同じです。名前の右に出る文言は、審査で承認されたビルドの文言だけです。限定公開と非公開のゲームのビルドで文言を変えても、公開の審査で承認されるまで、前に承認された文言のまま出ます。

報酬をスタンプ（`stamp`）にしたトロフィーを獲得したプレイヤーは、`grush.json` で名指した画像を、どのゲームのコメント欄でもコメントに載せられます。1 つのコメントに載せられるスタンプは 1 つで、本文は省けます。手に入る条件は画像の飾りと同じです。スタンプはゲームごとの絵柄なので、載せると、どのゲームで手に入れたかがほかのプレイヤーに分かります。ゲームを公開でなくする・トロフィーを無効にする・報酬を選び直す・トロフィーを消すと、そのスタンプは、もう載せたコメントからも見えなくなります。

何をしたら獲得になるかは、ゲームが決めます。ゲームは条件を満たしたときに名前を渡して `unlock` を呼び、GameRush はプレイヤーごとに獲得を記録します。

```csharp
// Unity
// 最初のステージをクリアしたらトロフィーを獲得させる（Studio で名前 "first_clear" のトロフィーを定める）
var unlocked = await GRush.Achievements.UnlockAsync("first_clear");
if (unlocked.Ok && unlocked.Value.NewlyUnlocked) PlayFanfare();

// トロフィーの画面を出す
var list = await GRush.Achievements.ListAsync();
if (list.Ok)
{
    foreach (var achievement in list.Value)
    {
        // 隠しトロフィーは、獲得するまで Title が null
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
        # 隠しトロフィーは、獲得するまで title が null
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
    // 隠しトロフィーは、獲得するまで title が null
    addRow(achievement.title ?? "？？？", achievement.icon, achievement.unlocked);
  }
}
```

- 獲得を受けるのは、プレイヤーがそのゲームをプレイしている間だけです。フィードの閲覧モードの間（[閲覧中のプレビュー](pause-and-touch.md#pause-preview)の間と、プレイしてから閲覧モードへ戻った後を含みます）は、獲得済みのトロフィーでも、獲得の呼び出しは `Unavailable` です。起動した直後（プレイヤーがプレイを始める前）には獲得を呼ばず、プレイ中に条件を満たしたときに呼んでください。一覧は、閲覧モードの間も読めます。
- 獲得の呼び出しは、同じトロフィーに何度呼んでも失敗しません。初めて獲得した呼び出しだけ、結果の `newlyUnlocked`（Unity は `NewlyUnlocked`、Godot は `newly_unlocked`）が真になります。獲得済みのトロフィーでは偽になり、初めて獲得した時刻が返ります。獲得済みかどうかをまとめて知りたいときは、一覧で読み、獲得していないトロフィーだけを、条件を満たしたときに獲得してください。獲得済みのトロフィーの獲得をまとめて呼び直すと、[呼び出しの回数の上限](sdk-basics.md#rate-limits)に当たります。
- 新しく獲得できたとき、GameRush はフィードの上端に、そのトロフィーのタイトルとアイコンのトーストを出します。出すのは Studio か `grush.json` で定めたタイトルとアイコンで、ゲームからは渡せません。獲得で飾りやスタンプが手に入ったときは、トーストの見出しが「アイコンのフレームを獲得」のように手に入れた報酬の種類になります。公開していないゲームでの獲得や、画像が審査を待っている間のように報酬が手に入らないときは、見出しは「トロフィーを獲得」です。獲得済みのトロフィーの呼び直しと、失敗した呼び出しでは出しません。埋め込みでは、獲得を記録して結果を返し、トーストは出しません。iOS のアプリでは、トーストがゲームの画面に隠れて見えないことがあります。獲得を必ず伝えたい演出は、`newlyUnlocked` を見てゲームの中で出してください。
- 一覧は、有効なトロフィーを Studio の並びの順で返します。タイトルと説明はプレイヤーの言語で選び、無ければゲームの既定の言語・日本語・英語・ほかの言語の順で選びます。選んだ言語に説明が無ければ、説明は `null` です。
- 隠しトロフィーは、プレイヤーが獲得するまで、一覧のタイトルと説明が `null` です。名前・アイコン・隠しトロフィーかどうかは返ります。獲得する前に見せたい文言は、ゲームの側で用意してください。獲得の結果のトロフィーには、隠しトロフィーでもタイトルと説明が入ります。
- アイコンは絵柄の名前で返ります（`trophy`・`medal`・`star`・`crown`・`flag`・`flame`・`bolt`・`gem`・`shield`・`target`・`rocket`・`heart`・`puzzle`・`key`・`clock`・`sparkles`）。

**獲得が記録されるのは、サインインしたプレイヤーだけです。ゲストの獲得は `SignInRequired` で、記録されません。一覧はゲストにも返り、どのトロフィーも獲得していない状態です。**

- Studio か `grush.json` で定めていない名前と、無効にしたトロフィーの名前は `AchievementNotFound`、形の合わない名前は `InvalidParams` です。
- 獲得の呼び出しは 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）、一覧は 5 秒に 1 回より多く呼ぶと（続けて 2 回までは通ります）`RateLimited` です（[呼び出しの回数の上限](sdk-basics.md#rate-limits)）。一覧はトロフィーの画面を開いたときに読み、結果を手元に持って使い回してください。
- プレイヤーがプレイしていない間のほか、GameRush がプレイのセッションを確かめられないときも、獲得は `Unavailable` です。
- `protocolVersion` 19 未満の GameRush と GameRush の外では、獲得も一覧も `Unsupported` です。Unity は `GRush.IsAchievementsAvailable` で前もって確かめられます。
- Unity `v1.28.0`・Godot `v1.25.0`・JavaScript `v0.30.0` 以降の SDK で呼べます。
- ゲームの作者は、Studio のトロフィーの一覧の「自分の獲得を消す」で、獲得する前の状態に戻して試し直せます。
- エディタのモックは、Unity の `GRushMock.Achievements`・Godot の `GRushMock.achievements`・JavaScript の `GRush.mock.config.achievements` に置いたトロフィーを一覧で返し、その名前の獲得だけを受けます。トーストは出さず、プレイしていない間の獲得も断りません。
- JavaScript のモックは `v0.32.0` から、`grush.json` のトロフィーも、ランキングと同じ読み方（[ランキング](leaderboards.md#leaderboards)の「grush.json で宣言する」）で読み、`GRush.mock.config.achievements` の後ろに足します。`GRush.mock.loadManifest(manifest)` に中身を渡すと、同じ名前の `GRush.mock.config.achievements` のトロフィーを置き換えます。宣言は足していき、後の宣言に書かなかったトロフィーも残ります。文言は、モックの表示言語・日本語・英語・GameRush の言語の並びの順で、書いてある最初の言語を選びます。報酬の画像は、パスの形だけを確かめます。バッジの文言は、JavaScript `v0.33.0` からアップロードと同じ規則で確かめます。`v0.32.0` と `v0.32.1` のモックは `tag` の報酬の `label` を知らない項目として断り、その `grush.json` のランキングとトロフィーの宣言をどれも使いません（`GRush.mock.loadManifest` は誤りを返します）。`stamp` の報酬は JavaScript `v0.34.0` から読みます。`v0.32.0` から `v0.33.1` のモックは知らない種類として断り、同じく宣言をどれも使いません。Unity と Godot のモックは `grush.json` のトロフィーを読みません。`achievements` を書いた `grush.json` をそのモックで読むには、Unity `v1.29.1`・Godot `v1.26.1` 以降が要ります（それより前の版は、知らない項目として警告し、ランキングの宣言も使いません）。

| 呼び出し | Unity | Godot | JavaScript |
|---|---|---|---|
| 獲得する | `Achievements.UnlockAsync(key)` | `achievements.unlock(key)` | `achievements.unlock(key)` |
| 獲得の値 | `NewlyUnlocked（bool）・Achievement` | `value["newly_unlocked"]（bool）・value["achievement"]` | `value.newlyUnlocked・value.achievement` |
| 一覧を読む | `Achievements.ListAsync()` | `achievements.list()` | `achievements.list()` |
| トロフィーの値 | `Key・Title・Description・Icon・Hidden・Unlocked・UnlockedAtMs・UnlockedAt` | `key・title・description・icon・hidden・unlocked・unlocked_at_ms` | `key・title・description・icon・hidden・unlocked・unlockedAtMs` |

獲得した時刻は、初めて獲得した時刻の UNIX 時刻のミリ秒です。獲得していないトロフィーでは、Unity は 0、Godot と JavaScript は `null` です。Unity の `UnlockedAt` は、同じ時刻の `DateTimeOffset?` で、獲得していないトロフィーでは `null` です。一覧の値はトロフィーの配列で、獲得の値のトロフィーも同じ形です。

### grush.json で宣言する

ランキングと同じ `grush.json`（[ランキング](leaderboards.md#leaderboards)の「grush.json で宣言する」。置く場所・大きさの上限・反映の時点も同じです）の `achievements` に、トロフィーを宣言できます。アイコンのフレーム・プロフィールの背景・名前の右のバッジ・コメント欄のスタンプの報酬には、ビルドに同梱した画像を名指します。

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
    },
    {
      "key": "champion",
      "texts": { "ja": { "title": "全ステージ制覇" } },
      "icon": "trophy",
      "reward": { "kind": "tag", "image": "decorations/champion-tag.gif", "label": "制覇" }
    },
    {
      "key": "speedrun",
      "texts": { "ja": { "title": "3 分以内にクリア" } },
      "icon": "bolt",
      "reward": { "kind": "stamp", "image": "decorations/gg-stamp.gif" }
    }
  ]
}
```

| 項目 | 必須 | 値 |
|---|---|---|
| `key` | 必須 | トロフィーの名前。ゲームから獲得するときの識別子 |
| `texts` | 必須 | 言語（`ja`・`en`・`ko`・`zh-Hans`・`zh-Hant`・`id`・`fil`・`vi`・`th`）ごとの `title` と `description`（省けます）。1 言語以上 |
| `icon` | 必須 | アイコンの絵柄の名前 |
| `hidden` | 任意 | 省くと `false`。`true` で隠しトロフィー |
| `reward` | 任意 | 省くと `{ "kind": "none" }`。`{ "kind": "badge" }`（ショーケース。名前の右のバッジは `tag` です）か、`{ "kind": "frame" \| "background", "image": "<ビルドの最上位からのパス>" }`、`{ "kind": "tag", "image": "<ビルドの最上位からのパス>", "label": "<バッジの文言>" }`、`{ "kind": "stamp", "image": "<ビルドの最上位からのパス>" }` |

| 報酬の種類 | 画像の大きさ（ピクセル） | 上限 |
|---|---|---|
| `frame`（アイコンのフレーム。中央を透明にします） | 512×512 | 1MB |
| `background`（プロフィールの背景） | 1500×500 | 3MB |
| `tag`（名前の右のバッジのアイコン） | 128×128 | 256KB |
| `stamp`（コメント欄のスタンプ） | 320×320 | 512KB |

- 画像は GIF か WebP で、動く絵も使えます。ほかの形式・拡張子と中身の形式が違うもの・大きさが表と違うもの・圧縮して上げたもの・ビルドに無いものがあると、アップロードは失敗します。Studio はアップロードの前に同じ規則で確かめます。動きを減らす設定のプレイヤーには、1 コマ目の静止画で出します。
- バッジの文言（`label`）は、文字と数字（声調記号のように、その文字に付く記号を含みます）だけで 6 文字まで、付く記号も 1 字と数えて 12 字までです。空白・記号・絵文字は使えません。言語ごとには分けず、どの言語のプレイヤーにも同じ文言で出ます。
- 画像の審査は、ビルドの審査とまとめて行います。画像は、そのビルドが審査で承認されて配信されるビルドになった後に、報酬として配られます。限定公開と非公開のゲームの画像は、公開の審査で承認されるまで配られません。承認の後、GameRush は画像の中を読み、コマ数が 300 までであることと、絵として読めることを確かめます。通らなかった画像は配られず、Studio のトロフィーにその理由が出ます。
- 反映は `key` ごとです。`grush.json` に書かなかった `key` のトロフィーは、消えも止まりもしません。止めるときと並びを変えるときは、Studio の画面で行ってください。`grush.json` には `enabled` を書けません。Studio で止めたトロフィーは、ビルドを上げ直しても止まったままです。
- `grush.json` に書いた `key` の文言・アイコン・隠しトロフィーかどうか・報酬は、`grush.json` を含むビルドを次に上げたときにファイルの値へ戻ります。GameRush が用意した飾りを報酬にしているトロフィーを `grush.json` で宣言すると、その報酬は宣言の報酬に置き換わり、前に獲得したプレイヤーもその飾りを使えなくなります。
- 今あるトロフィーと合わせて 1 ゲーム 50 件を超える宣言は、アップロードが失敗します。確かめた後に Studio でトロフィーを足したときのように、反映の時点で書けなかったトロフィーは、ビルドを配信したまま書かれず、アップロードの結果で知らせます。審査を待つビルドは承認の時点で反映し、そのとき書けなかったトロフィーはアップロードの結果に出ないので、承認の後に Studio のトロフィーで確かめてください。
- API トークンで `grush.json` を含むビルドを上げるときは、ランキングと同じく `builds:write` に加えて `leaderboards:write` が要ります。
