# 画面の向き

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#screen

<a id="screen"></a>
## 画面の向き

ゲームの画面を横向きモードと縦向きモードで切り替えられます。横向きモードでは、スマートフォンを縦に持っている間、GameRush がゲームの画面を時計回りに 90 度回し、プレイヤーは横に持って遊びます。JavaScript `v0.39.0` 以降の SDK で使えます。

```javascript
// JavaScript
function fit() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener("resize", fit); // 画面が回ると幅と高さが入れ替わり、resize が届く
fit();

await GRush.screen.setOrientation("landscape"); // 縦向きに戻すときは "portrait"
```

**呼ぶまでの向きは、作品の基準解像度で決まります。横長なら横向きモード、縦長なら縦向きモードで始まります。**

- 基準解像度は、Studio で入力した値です。Unity と Godot・GDevelop 以外のビルドで空欄なら、`index.html` で `width` と `height` の属性を書いた最初の `<canvas>` の値を、Godot と GDevelop では書き出しの解像度を使います。大きさを CSS か JavaScript で決める canvas は読めず、縦向きモードで始まります。見出しやボタンなどの HTML の部品で画面を組んだゲームも同じです。横長のゲームは、起動したらすぐ `setOrientation` を呼ぶか、Studio で基準解像度を入力すると確実です。
- ゲームに届くのは、ふつうの `resize` だけです。canvas の大きさは、起動したときの1回だけでなく `resize` のたびに合わせ直してください。
- 端末を横に倒して画面がもう横長になっている間と、パソコンでは回しません。結果の `orientation` は受け取った向きで、画面が回ったかどうかではありません。画面の形は `innerWidth` と `innerHeight` で見てください。
- 画面の下にある GameRush の帯は、横向きモードでも、端末を縦に持ったときと同じ端に残ります。
- 向きを覚えるのはゲームが動いている間だけで、ゲームを開き直すと始めの向きに戻ります。メニューは縦、本編は横のように、遊びの途中で切り替えることもできます。
- タッチの座標と `GRush.motion` の値は、回った後の画面の軸で届きます。ゲームの側で直す必要はありません。
- `landscape` と `portrait` のほかの値は `InvalidParams`、0.5 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）`RateLimited`、`protocolVersion` 23 未満の GameRush と GameRush の外では `Unsupported` です。`protocolVersion` が 23 以上でも、GameRush のアプリ側が古いと `Unsupported` が返るので、対応しているかは `protocolVersion` ではなく結果で見分けてください。
- ローカルのモックは画面を回さず、受け取った向きを返します。
- Unity と Godot の SDK にはありません。

| 呼び出し | JavaScript |
|---|---|
| 横向きモードにする | `screen.setOrientation("landscape")` |
| 縦向きモードにする | `screen.setOrientation("portrait")` |
