# 端末の傾きと動き

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#motion

<a id="motion"></a>
## 端末の傾きと動き

加速度センサーとジャイロの値を受けて、傾けて遊ぶゲームを作れます。センサーの許可は GameRush 全体で求め、ゲームごとには聞きません。JavaScript `v0.36.0` 以降の SDK で使えます。

```javascript
// JavaScript
// 傾けた向きへ玉を転がす。canvas の y は下向きなので、y だけ符号をそろえる
const off = GRush.motion.onMotion((reading) => {
  const g = reading.accelerationIncludingGravity; // 重力を含む加速度（m/s²）
  if (!g) return;
  ball.vx -= g.x * 0.1; // 画面の右を下げると g.x が負
  ball.vy += g.y * 0.1; // 画面の上を下げると g.y が負
  hideHint();
});
// 使い終わったら off() でセンサーを止める

const state = await GRush.motion.requestPermission();
if (state === "prompt") {
  showHint("画面をタップしてください"); // iOS で、まだ許可が無いとき
}
```

値は端末ではなくゲームの画面の軸で届きます。`x` は画面の右、`y` は画面の上、`z` は画面から手前です。iOS と Android で向きが逆になる違いと、横向きモード（[画面の向き](screen.md#screen)）で GameRush がゲームを回しているときや端末を横に持ったときの軸の入れ替わりは、GameRush がそろえます。

- `onMotion` には `acceleration`（重力を除いた加速度、m/s²）・`accelerationIncludingGravity`（重力を含む加速度、m/s²）・`rotationRate`（各軸の回りの回転の速さ、度/秒）が届きます。画面を上に向けて平らに置くと `accelerationIncludingGravity.z` が約 9.8、画面を立てて持つと `y` が約 9.8 です。画面の右を下げると `x` が負、画面の上を下げると `y` が負になります。測れない値は `null` です（ジャイロの無い端末の `rotationRate` など）。
- `onOrientation` には `deviceorientation` の角度 `alpha`・`beta`・`gamma`（度）が端末の軸のまま届きます。画面の向きに合わせるときは、一緒に届く `screenAngle`（ゲームの画面の向き。時計回りの 0・90・180・270）を使ってください。
- 値が届くのは、ゲームが前面で動いている間だけです。一時停止の間と閲覧中のプレビューの間は届きません。端末の多くで 1 秒に約 60 回届きます。最後の購読を解除すると、GameRush はセンサーを止めます。
- 横向きモードのゲームでは、画面の上の側（持つ人から見て奥）を水平から 30 度ほど下げたままにすると、プレイヤーがスマートフォンを持ち替えたと見なして、GameRush が画面の上下を入れ替えることがあります。そこまで傾けなくても遊べるようにしてください。
- iOS のアプリでは確認は出ません（アプリ 1.15.0 から）。iOS のブラウザでは、どれかのゲームで一度許可すると、GameRush を開き直すまではどのゲームでも聞かれません。まだ許可が無いと `requestPermission()` が `"prompt"` を返し、プレイヤーがゲームの画面を次にタップしたときに GameRush が許可を求めます。タップせずに傾きだけで始まるゲームは、`"prompt"` の間はタップを促してください。
- `permission()` は今わかっている状態をすぐ返します。iOS では、ほかのゲームで許可済みでも、購読するか `requestPermission()` を呼んで確かめ終わるまでは `"prompt"` を返します。始めの判断には `await requestPermission()` の結果を使ってください。
- `"denied"` は許可が断られた、`"unavailable"` はセンサーの API の無いブラウザか、`protocolVersion` 21 未満の GameRush か、GameRush の外です。センサーが無くても遊べるように、タッチやキーの操作も用意してください。
- ローカルのモックはセンサーを読みません。`GRush.mock.emitMotion(reading)` と `GRush.mock.emitOrientation(reading)` で値を届け、`GRush.mock.setMotionPermission(state)` で許可の状態を、`GRush.mock.setScreenAngle(angle)` で画面の向きを試せます。
- Unity と Godot の SDK にはありません。Web の `devicemotion`・`deviceorientation` を自分で読むこともできますが、そのときは iOS の許可・向き・符号の違いをゲームが扱います。

| 呼び出し | JavaScript |
|---|---|
| 加速度と回転の速さを受ける | `motion.onMotion(handler)` |
| 端末の向きの角度を受ける | `motion.onOrientation(handler)` |
| 許可の状態 | `motion.permission() / motion.requestPermission()` |
| ゲームの画面の向き | `motion.screenAngle()` |
