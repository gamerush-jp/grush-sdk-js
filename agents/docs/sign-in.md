# サインインを促す

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#sign-in

<a id="sign-in"></a>
## サインインを促す

ゲストのプレイヤーに、GameRush のサインインのシートを出せます。「サインインして続ける」のような、プレイヤーが押したボタンに応えて呼んでください。

```csharp
// Unity
var self = await GRush.Player.GetSelfAsync();
if (self.Ok && self.Value.IsGuest)
{
    SaveProgress();
    var asked = await GRush.Player.RequestSignInAsync();
}
```

```gdscript
# Godot
var self_result: Dictionary = await GRush.player.get_self()
if self_result["ok"] and self_result["value"]["is_guest"]:
    save_progress()
    var asked: Dictionary = await GRush.player.request_sign_in()
```

```javascript
// JavaScript
const self = await GRush.player.getSelf();
if (self.ok && self.value.isGuest) {
  await saveProgress();
  const asked = await GRush.player.requestSignIn();
}
```

**サインインできたかは、呼び出しの結果では分かりません。プレイヤーがサインインすると GameRush はページを読み込み直し、ゲームは最初から起動し直します。次の起動で自分のプレイヤーを読み、ゲストかどうかを見てください。読み込み直す前にセーブしておいてください。**

| 結果 | 意味 |
|---|---|
| `opened` | ゲストにサインインのシートを出しました。シートの答えは待たずに返ります |
| `alreadySignedIn` | サインイン済みなので、シートを出しませんでした |

- ゲームのスライドが前面にないとき・プレイヤーが別の画面（閲覧など）を見ているとき・ほかのシートが出ているときは `Unavailable` です。
- プレイヤーがシートをサインインせずに閉じてから 3 分の間と、10 秒に 1 回より多く呼んだときは `RateLimited` です。断られた人へ何度も出さないでください。
- シートを出せない面（埋め込みなど）と、`protocolVersion` 16 未満の GameRush と、GameRush の外では `Unsupported` です。
- Unity `v1.24.0`・Godot `v1.21.0`・JavaScript `v0.25.0` 以降の SDK で呼べます。
- エディタのモックはシートを出さず、ゲストの設定（Unity は `GRushMock.SignedIn`、Godot は `GRushMock.signed_in`、JavaScript は `GRush.mock.config.signedIn`）が `false` なら `opened`、`true` なら `alreadySignedIn` を返します。

| 呼び出し | Unity | Godot | JavaScript |
|---|---|---|---|
| サインインのシートを出す | `Player.RequestSignInAsync()` | `player.request_sign_in()` | `player.requestSignIn()` |
| 結果 | `GRushSignInStatus.Opened / AlreadySignedIn` | `"opened" / "alreadySignedIn"` | `"opened" / "alreadySignedIn"` |
