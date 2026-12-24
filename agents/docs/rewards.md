# ログインボーナス

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/sdk#rewards

<a id="rewards"></a>
## ログインボーナス

Studio のゲーム管理ページの「ログインボーナス」で、そのゲームのログインボーナスを 10 件まで定められます。決めるのは、名前（英小文字か数字で始まり、英小文字・数字・`_`・`-` の 32 文字まで）、受け取れる間隔（毎日・毎週・毎月・一度だけ）、切り替わる時刻（0〜23 時）です。作った後は変えられません。変えたいときは、別の名前で作り直してください。

受け取り済みかは、GameRush がプレイヤーごとにサーバの時計で判定して記録します。端末の時計を進めても、同じ期間に 2 回は受け取れません。渡すもの（コインなど）はゲームが決めて、ゲームが付与します。JavaScript `v0.40.0` 以降の SDK で使えます。

**受け取りは 2027年1月12日（日本時間）に始まります。それより前は、受け取りも状態の読み取りも `Unavailable` が返ります。Studio での用意と、モックでの動作確認は先にできます。日付を変えるときは [SDK ガイド](https://gamerush.jp/sdk#rewards) に載せます。**

```javascript
// JavaScript
// save はゲームのセーブの中身、store はそれを保存して成否を返す関数（クラウドセーブなど）
let claiming = null; // 受け取りの途中なら、その Promise
function claimDailyBonus() {
  // 重ねて呼ばれても、受け取りは1つだけ動かす。同じ ID で重ねて呼ぶと、どちらにも claimed が返る
  claiming ??= claimAndGrant().finally(() => {
    claiming = null;
  });
  return claiming;
}

async function claimAndGrant() {
  // 1. 受け取りの ID を作り、受け取る前にセーブする
  save.bonusOperationId ??= crypto.randomUUID();
  if (!(await store(save))) return;

  // 2. 受け取る。失敗したら ID を残し、後で同じ ID で呼び直す
  const claimed = await GRush.rewards.claim("daily-bonus", { operationId: save.bonusOperationId });
  if (!claimed.ok) return;

  // 3. 付与して、ID を消した状態と一緒にセーブする
  if (claimed.value.status === "claimed") save.coins += 100;
  save.bonusOperationId = null;
  await store(save);
}
```

**付与するのは、結果の `status` が `claimed` のときだけです。今の期間の分を受け取り済みなら `alreadyClaimed` が返ります。これは失敗ではなく、`ok` は真です。**

- `operationId` は、受け取りごとに作る ID です（1〜100 文字）。受け取ってから付与をセーブするまでの間にゲームが落ちても、次の起動で、保存した ID で呼び直せば、同じ期間の間はもう一度 `claimed` が返ります。省くか、違う ID で呼び直すと `alreadyClaimed` になり、付与し損ねます。
- 同じ ID の呼び出しを重ねると、どれにも `claimed` が返ります。受け取りのボタンを続けて押されても二重に付与しないよう、前の呼び出しが終わって付与をセーブするまで、次を呼ばないでください。
- 次の期間に入ってから呼び直すと、同じ ID でも、次の期間の受け取りになります。前の期間の分は戻りません。
- 毎週は月曜、毎月は 1 日の、定めた時刻に切り替わります。時刻はプレイヤーの地域の時刻で数え、地域が分からなければ日本時間で数えます。
- 続けて受け取っている期間の数が `streak`、受け取った回数が `count` です。期間を 1 つ飛ばすと、`streak` は次の受け取りで 1 に戻ります。7 日続けたら豪華にするような出し分けは、`streak` を見てゲームが決めてください。
- `nextClaimAtMs` は、次に受け取れるようになる時刻です。一度だけのものを受け取った後は `null` です。

```javascript
// JavaScript（受け取らずに、受け取れるかと次の時刻を読む）
const bonus = await GRush.rewards.getStatus("daily-bonus");
if (bonus.ok && bonus.value.claimable) {
  showBonusButton(bonus.value.streak);
} else if (bonus.ok && bonus.value.nextClaimAtMs !== null) {
  showNextBonusIn(bonus.value.nextClaimAtMs - bonus.value.serverTimeMs);
}
```

`getStatus` は、受け取らずに今の状態を読みます。`count` と `streak` は受け取る前の値で、続きが途切れていれば `streak` は 0 です。`nextClaimAtMs` は、今受け取れるときは `null` です。

**受け取れるのは、サインインしたプレイヤーが、そのゲームをプレイしている間だけです。フィードの閲覧モードの間（[閲覧中のプレビュー](pause-and-touch.md#pause-preview)の間と、プレイしてから閲覧モードへ戻った後を含みます）は、受け取りの呼び出しは `Unavailable` です。起動した直後には呼ばず、プレイヤーがプレイを始めてから呼んでください。`getStatus` は、閲覧モードの間も読めます。**

- ゲストは、受け取りも状態の読み取りも `SignInRequired` です。サインインを勧めるときは [サインインを促す](sign-in.md#sign-in) を使ってください。
- Studio で定めていない名前は `RewardNotFound`、形の合わない名前と `operationId` は `InvalidParams` です。
- 受け取りと状態の読み取りは、それぞれ 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通ります）`RateLimited` です（[呼び出しの回数の上限](sdk-basics.md#rate-limits)）。
- GameRush が受け取りを記録できなかったときも `Unavailable` です。ID を残しておき、時間を置いて同じ ID で呼び直してください。
- `protocolVersion` 24 未満の GameRush と GameRush の外では `Unsupported` です。`protocolVersion` が 24 以上でも、GameRush のアプリ側が古いと `Unsupported` が返るので、対応しているかは `protocolVersion` ではなく結果で見分けてください。
- ゲームの作者は、Studio のログインボーナスの一覧の「自分の受け取りを消す」で、受け取る前の状態に戻して試し直せます。
- ローカルのモックは、`GRush.mock.config.rewards` に置いたログインボーナスだけを受けます（[エディタでの動作確認](testing.md#testing)）。
- Unity と Godot の SDK にはありません。

| 呼び出し | JavaScript |
|---|---|
| 受け取る | `rewards.claim(key, { operationId })` |
| 受け取りの値 | `key・status・periodKey・nextClaimAtMs・count・streak・serverTimeMs` |
| 受け取らずに状態を読む | `rewards.getStatus(key)` |
| 状態の値 | `key・claimable・periodKey・nextClaimAtMs・count・streak・serverTimeMs` |

`periodKey` は期間の名前です。毎日は `2026-12-23`、毎週は `2026-W52`、毎月は `2026-12` の形で、一度だけのものは `once` です。時刻はどれも UNIX 時刻のミリ秒です。
