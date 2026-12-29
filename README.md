# GameRush SDK for JavaScript

GameRush の GameAPI（ランキング・公開プレイヤー状態と相手探し・受信箱・交換所・ログインボーナス・アイテムの販売・クラウドセーブ・共有・表示言語・起動パラメータ・アナリティクス・リアルタイム対戦）を、素の `index.html` のゲームから呼ぶためのラッパー。バンドラ不要で、script タグ 1 行でも ES Modules の `import` でも使える。使い方の正（投稿が弾かれる条件とエラーコード・API トークン）は [SDK ガイド](https://gamerush.jp/sdk)。

GameRush はアップロードされた全ビルドへランタイム JS（`window.GRushPlayer` など）を注入している。この SDK はその上に薄く乗り、次の 3 つを足す。

- **例外を投げない。** すべての API が `{ ok, value, code, message }` を返す（アナリティクスと、表に書いた同期の呼び出しを除く）。GameRush の外では `code: "unsupported"` になるだけで、ゲームは止まらない
- **ローカルで動く。** `localhost` と `file://` では自動でモックに切り替わり、アップロードせずにランキングや対戦を試せる
- **形がそろう。** 名前・アバターは同意がある時だけ入り、`verified` は常に `false`（スコアは自己申告）

## 導入

どれか 1 つ。

```bash
git submodule add https://github.com/gamerush-jp/grush-sdk-js.git vendor/grush-sdk-js
```

```html
<script src="https://cdn.jsdelivr.net/gh/gamerush-jp/grush-sdk-js@v0.44.0/grush-sdk.js"></script>
```

CDN から読むときは版を固定すること（`@main` だと、アップロード済みのビルドの挙動が後から変わる）。

`grush-sdk.js`（グローバル版）か `grush-sdk.mjs`（ESM 版）をゲームのフォルダへコピーするだけでもよい。依存は無い。

## 使い方

### script タグ

```html
<script src="vendor/grush-sdk-js/grush-sdk.js"></script>
<script>
  GRush.leaderboards.submit("score", 1200).then((result) => {
    if (result.ok) console.log("rank", result.value.rank);
    else console.log("not sent", result.code);
  });
</script>
```

`window.GRush` に入る（同名のグローバルが既にあるときは上書きせず、`window.GRushSdk` だけに入る）。

### ES Modules

```html
<script type="module">
  import GRush from "./vendor/grush-sdk-js/grush-sdk.mjs";

  const self = await GRush.player.getSelf();
  if (self.ok) console.log(self.value.pseudoId);
</script>
```

### TypeScript

型（`grush-sdk.d.ts`）が入っているので、別のパッケージは要らない。npm には出していないので、GitHub から版を固定して入れる。

```bash
npm install github:gamerush-jp/grush-sdk-js#v0.44.0
```

```ts
import GRush, { type GRushCode } from "grush-sdk-js";

const result = await GRush.leaderboards.submit("score", 1200);
if (result.ok) {
  console.log("rank", result.value.rank); // number | null
} else {
  const code: GRushCode = result.code; // "rateLimited" など
  console.log("not sent", code);
}
```

Vite などのバンドラ（Phaser のテンプレートなど）でビルドすると、SDK はゲームのビルドに含まれる。結果は `ok` を確かめると `value` か `code` の型に絞り込まれる。`GRushResult`・`GRushCode` など、型の名前も import できる。

script タグで CDN から読むときは、同じ版を `npm install -D` で開発用に入れ、型の参照を 1 行書くと `window.GRush` に型が付く。

```ts
/// <reference types="grush-sdk-js" />

const self = await window.GRush.player.getSelf();
if (self.ok) console.log(self.value.pseudoId);
```

## API

| 呼び出し | 返る `value` |
|---|---|
| `GRush.player.getSelf()` / `requestProfile()` / `revokeProfile()` | `{ pseudoId, isGuest, profileConsent, isCreator, displayName, avatarUrl }`（`isCreator` は下記） |
| `GRush.player.requestSignIn()` | `{ status: "opened" \| "alreadySignedIn" }`（ゲストにサインインのシートを出す。下記） |
| `GRush.time.getServerTime()` | `{ serverTimeMs }`（サーバの時刻。下記） |
| `GRush.notifications.schedule(key)` / `cancel(key)` | `{ key, scheduled }`（Studio で定めた通知の予約と取り消し。下記） |
| `GRush.achievements.unlock(key)` | `{ newlyUnlocked, achievement }`（Studio か `grush.json` で定めたトロフィーの獲得。下記） |
| `GRush.achievements.list()` | トロフィー `{ key, title, description, icon, hidden, unlocked, unlockedAtMs }` の配列（下記） |
| `GRush.rewards.claim(key, { operationId })` | `{ key, status: "claimed" \| "alreadyClaimed", periodKey, nextClaimAtMs, count, streak, serverTimeMs }`（Studio で定めたログインボーナスの受け取り。下記） |
| `GRush.rewards.getStatus(key)` | `{ key, claimable, periodKey, nextClaimAtMs, count, streak, serverTimeMs }`（受け取らずに状態を読む。下記） |
| `GRush.experiments.getVariant(key)` | `{ key, variant, active }`（Studio で作った A/B テストで、このプレイヤーに割り当てた変種。下記） |
| `GRush.leaderboards.list()` | ランキング定義の配列（定義は Studio かビルドの `grush.json` で作者が宣言する） |
| `GRush.leaderboards.submit(key, value, { metadata, operationId })` | `{ accepted, updated, value, rank, verified }` |
| `GRush.leaderboards.top(key, { limit, offset })` / `aroundMe(key, { range })` / `friends(key, { limit })` | `{ key, title, entries, total, verified, ... }` |
| `GRush.playerState.getMine()` / `setMine(payload, baseRevision, { rating })` / `get(pseudoIds)` / `report(pseudoId)` | `{ pseudoId, payload, revision, rating, updatedAt }` など |
| `GRush.playerState.sample({ count, minRating, maxRating })` | 他プレイヤーの公開状態の配列（相手探し。下記） |
| `GRush.playerState.onPreview(handler)` | 解除関数（確認用の表示で、公開状態を描くよう頼まれたときに `handler` を呼ぶ。下記） |
| `GRush.inbox.send(to, kind, payload)` / `list({ unreadOnly, limit, cursor })` / `markRead(ids)` / `remove(ids)` / `report(messageId)` | `true` / `{ messages, unreadCount, nextCursor }` / 件数 / 件数 / 承諾されたか（下記） |
| `GRush.trade.create({ offer, want, offerKey, wantKey, to, expiresInSec, operationId })` / `list(...)` / `mine()` / `accept(tradeId, give)` / `cancel(tradeId)` / `ack(ids)` / `report(tradeId)` | 出品 / `{ trades, nextCursor }` / `{ open, pending }` / `{ outcome, trade }` / 出品 / 件数 / 承諾されたか（下記） |
| `GRush.shop.products()` / `purchase(sku)` / `pending()` / `ack(ids)` / `owned()` | `{ enabled, products }` / `{ status, sku?, drawnSku?, fallback? }` / 付与の配列 / 件数 / 付与の配列（アイテムの販売。下記） |
| `GRush.shop.purchaseMulti(sku)` | `{ status, draws? }`（抽選の多連。下記） |
| `GRush.shop.onPending(handler)` | 解除関数（非推奨。GameRush はこの合図を送らない。下記） |
| `GRush.cloudSave.load(slot, { fallback })` / `save(payload, slot, { baseRevision, fallback })` / `remove(slot, { fallback })` | `{ slot, payload, revision, createdAt, updatedAt, storage, synced }` など（下記） |
| `GRush.share.share({ text, image, launchParams })` | `{ status: "opened" \| "cancelled" }`（下記） |
| `GRush.share.isAvailable()` | `true` / `false`（結果オブジェクトではなく真偽値。失敗しない） |
| `GRush.locale.get()` | `{ locale, source, languages }`（下記） |
| `GRush.locale.current()` | 同じ形、または `null`（同期。結果オブジェクトではない） |
| `GRush.locale.onChange(handler)` | 解除関数（表示言語が決まったとき・変わったときに `handler` を呼ぶ） |
| `GRush.launch.get()` | `{ params, invite }`（起動パラメータと招待の部屋。下記） |
| `GRush.launch.current()` | 同じ形、または `null`（同期。結果オブジェクトではない） |
| `GRush.preview.isActive()` | `true` / `false`（同期。閲覧中のプレビューの間は `true`。下記） |
| `GRush.preview.onChange(handler)` | 解除関数（プレビューが始まったとき・プレイを始めたときに `handler` を呼ぶ） |
| `GRush.motion.onMotion(handler)` / `onOrientation(handler)` | 解除関数（端末の傾きと動きを `handler` に渡す。下記） |
| `GRush.motion.permission()` / `requestPermission()` | `"granted"` / `"prompt"` / `"denied"` / `"unavailable"`（結果オブジェクトではない。`requestPermission` は Promise。下記） |
| `GRush.motion.screenAngle()` | `0` / `90` / `180` / `270`（同期。ゲームの画面の向き。下記） |
| `GRush.screen.setOrientation("landscape" \| "portrait")` | `{ orientation }`（ゲームの画面を横向き・縦向きに切り替える。下記） |
| `GRush.analytics.logOnboardingStep(step, stepName, { fields })` | `true` / `false`（同期。下記） |
| `GRush.analytics.logFunnelStep(funnel, funnelSessionId, step, stepName, { fields })` | `true` / `false`（同期） |
| `GRush.analytics.logCustomEvent(name, value = 1, { fields })` | `true` / `false`（同期） |
| `GRush.analytics.logEconomyEvent(flowType, currency, amount, endingBalance, transactionType, { itemSku, fields })` | `true` / `false`（同期） |
| `GRush.analytics.isAvailable()` | `true` / `false`（同期） |
| `GRush.net.join({ mode, roomCode, targetRoomSize, maxPeers, topology, hostSelection, preferFriends })` | 部屋（下記） |
| `GRush.net.invite()` | `{ status: "sent" \| "cancelled", count }`（今いる部屋へフレンドを招く。下記） |
| `GRush.net.openPeerProfile(pseudoId)` | `{ status: "closed" }`（部屋の相手のプロフィールを見せてフォローできるようにする。下記） |
| `GRush.net.lobby([{ mode, maxPeers, topology }, ...])` | `[{ mode, maxPeers, topology, openRooms, waitingPeers }, ...]`（部屋に入る前に、待っている部屋と人の数を読む。下記） |

失敗時の `code` は `unsupported` / `unavailable` / `timeout` / `rateLimited`（`retryAfterMs` 付き）/ `signInRequired` / `consentDeclined` / `invalidParams` / `conflict`（クラウドセーブの版ずれ）/ `previewRequired`（`onPreview` を購読せずに他プレイヤーの公開状態を読んだ）/ `notificationNotFound`（Studio で定めていない通知の `key`）/ `achievementNotFound`（定めていないか無効にしたトロフィーの `key`）/ `rewardNotFound`（Studio で定めていないログインボーナスの `key`）/ `experimentNotFound`（Studio で作っていない A/B テストの `key`）/ `internal`。

集約が `sum` か `last` のランキングへ投稿を再送するときは、必ず同じ `operationId` を渡すこと。渡さないと、`sum` は二重に加算され、`last` は遅れて届いた再送で前の値へ戻る。同じ `operationId` の再送を弾くのは、最初の投稿から 30 日間で、期間のあるランキングでは同じ期間（UTC）の中だけ。

### 作者かどうか

`isCreator` は、遊んでいる人がこのゲームのオーナーか、承諾済みの共同制作者なら `true`。GameRush のサーバが決め、ゲームから変えられない。デバッグメニューのような、作者にだけ見せる表示の出し分けに使う。

```js
const self = await GRush.player.getSelf();
if (self.ok && self.value.isCreator) showDebugMenu();
```

- **権限ではない。** ゲームの JavaScript は遊ぶ人のブラウザで動くので、書き換えれば作者でなくても `true` に見せられる。アイテムの付与やスコアのように守りたいことを、このフラグだけで許さない。課金のテストは、GameRush が作者かどうかを確かめるテスト購入（下記「アイテムの販売」）を使う
- ゲストは常に `false`
- 共同制作者を承諾したとき・外したときは、反映に最大 30 秒ほどかかる
- モックは既定で `true`。`GRush.mock.config.isCreator = false` で作者でない人として試せる（`signedIn: false` では常に `false`）

### サインインを促す

ゲストに GameRush のサインインのシートを出す。「サインインして続ける」のような、プレイヤーが押したボタンに応えて呼ぶ。

```js
const self = await GRush.player.getSelf();
if (self.ok && self.value.isGuest) {
  await saveProgress();
  const asked = await GRush.player.requestSignIn();
  if (!asked.ok && asked.code === "rateLimited") showLater(asked.retryAfterMs);
}
```

- シートを出したら `"opened"`、サインイン済みならシートを出さずに `"alreadySignedIn"` で、どちらもすぐ返る。シートの答えは待たない
- **サインインできたかは結果では分からない。** プレイヤーがサインインすると GameRush はページを読み込み直し、ゲームは最初から起動し直す。次の起動で `getSelf()` の `isGuest` を見る。読み込み直す前にセーブしておく
- ゲームのスライドが前面にないとき・プレイヤーが別の画面（閲覧など）を見ているとき・ほかのシートが出ているときは `unavailable`
- プレイヤーがシートをサインインせずに閉じてから 3 分の間と、10 秒に 1 回より多く呼んだときは `rateLimited`（`retryAfterMs` 付き）。断られた人へ何度も出さない
- シートを出せない面（埋め込みなど）・古い GameRush（`protocolVersion` 16 未満）・GameRush の外では `unsupported`
- モックはシートを出さず、`GRush.mock.config.signedIn` が `false` なら `"opened"`、`true` なら `"alreadySignedIn"` を返す

### サーバの時刻

端末の時計を進めても変わらない、GameRush のサーバの時刻を読む。日替わりの問題やショップの品ぞろえの判定に使う。ログインボーナスは、受け取り済みかの記録と判定も GameRush が持つ `GRush.rewards`（下の「ログインボーナス」）を使う。

```js
const now = await GRush.time.getServerTime();
if (now.ok && isNewDay(lastPuzzleAt, now.value.serverTimeMs)) startDailyPuzzle(now.value.serverTimeMs);
```

- `serverTimeMs` は UNIX 時刻のミリ秒。呼ぶたびにサーバへ問い合わせ、往復の時間の半分を足して返す。誤差は往復の時間の半分まで
- 読めなかったときに端末の時計で答えることはしない。サーバへ届かないときは `unavailable`、古い GameRush（`protocolVersion` 16 未満）と GameRush の外では `unsupported`。判定を後回しにするか、時計を使わない遊び方へ切り替える
- 2 秒に 1 回より多く呼ぶと（続けて 3 回までは通る）`rateLimited`。毎フレーム読むなら、読んだ値と `performance.now()` の差を持って見積もる
- モックは端末の時計を返す

### 通知の予約

GameRush の Studio で定めた通知（決まった文面と、送る時機）を、ゲームの中から予約・取り消す。送る時機は「遊んでから N 時間後」「翌日の H 時（プレイヤーの地域の時刻）」「ランキングの順位が変わったとき」から選び、文面は言語ごとに 60 文字まで書ける。

```js
// スタミナを使い切ったら、回復する頃に知らせる（Studio で key "stamina"・「遊んでから 3 時間後」と定める）
await GRush.notifications.schedule("stamina");
// 回復を待たずに遊び直したら取り消す
await GRush.notifications.cancel("stamina");
```

- 時間の契機は、そのゲームを最後に遊んだ時刻と `schedule` を呼んだ時刻の遅いほうから数える。`schedule` を呼ばなくても、遊んだ人には定めた通知が届く。`schedule` は起点を今に進め、`cancel` で取り消した通知を戻す
- `cancel` した通知は、次に `schedule` を呼ぶまでそのプレイヤーへ届かない
- 届くのは、サインインしていてアプリで通知を有効にしている、直近 14 日以内に遊んだプレイヤーだけ。同じゲームからは 1 人に 24 時間で 1 通まで。届いたかどうかはゲームには分からない
- ゲストは `signInRequired`、Studio で定めていない `key` は `notificationNotFound`、形の合わない `key`（英小文字・数字・`_`・`-` の 32 文字まで）は `invalidParams`、古い GameRush（`protocolVersion` 17 未満）と GameRush の外では `unsupported`
- 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`
- モックは `GRush.mock.config.notifications`（既定は空）に置いた `key` だけを受け、通知は送らない

### トロフィー

GameRush の Studio か、ビルドの `grush.json` で定めたトロフィー（名前の `key`・言語ごとのタイトルと説明・絵柄・報酬）を、ゲームの中から獲得し、一覧を読む。何をしたら獲得かはゲームが決め、GameRush は誰がどのトロフィーを獲得したかを記録する。`grush.json` の書式は [SDK ガイドのトロフィー](https://gamerush.jp/sdk#achievements)。

```js
// 最初のステージをクリアしたら獲得する（Studio か grush.json で key "first_clear" を定める）
const unlocked = await GRush.achievements.unlock("first_clear");
if (unlocked.ok && unlocked.value.newlyUnlocked) playFanfare();

// トロフィーの画面を出す
const list = await GRush.achievements.list();
if (list.ok) {
  for (const item of list.value) drawAchievement(item.title ?? "???", item.icon, item.unlocked);
}
```

- `unlock` を受けるのは、プレイヤーがこのゲームをプレイしている間だけ。フィードでカードを眺めている間（閲覧中のプレビューの間と、プレイしてから閲覧へ戻った後を含む）は、獲得済みのトロフィーでも `unavailable`。起動した直後には呼ばず、プレイ中に条件を満たしたときに呼ぶ。`list` は、カードを眺めている間も読める
- `unlock` の値は `{ newlyUnlocked, achievement }`。同じトロフィーは何度獲得しても失敗にならず、初めて獲得した呼び出しだけ `newlyUnlocked` が `true`。獲得済みのトロフィーでは `newlyUnlocked: false` と初めて獲得した時刻が返る
- 獲得済みかどうかをまとめて知りたいときは `list` で読み、獲得していないトロフィーだけを、条件を満たしたときに `unlock` する。`unlock` を続けて呼べるのは 5 回までなので、獲得済みのトロフィーをまとめて送り直すと `rateLimited` になる
- 初めて獲得したとき、GameRush は獲得のトースト（定めたタイトルと絵柄）を出す。トーストの文言と絵柄はゲームから渡せない。埋め込みでは出ず、GameRush のアプリの一部では見えないことがある。獲得の演出は GameRush のトーストだけに頼らず、`newlyUnlocked` を見てゲームの中で出す
- `list` は、有効なトロフィーを Studio の並びの順で返す。トロフィーは `{ key, title, description, icon, hidden, unlocked, unlockedAtMs }`。`title` と `description` はプレイヤーの表示言語で選んだ文言、`unlockedAtMs` は初めて獲得した時刻（UNIX 時刻のミリ秒。獲得していなければ `null`）
- 隠しトロフィー（`hidden`）は、プレイヤーが獲得するまで `title` も `description` も `null`。獲得する前に題を見せたいゲームは、自分で文言を持つ。`description` は、作者が説明を書いていないときも `null`
- `icon` は GameRush が用意した絵柄の名前（`trophy`・`medal`・`star` など）。知らない値が増えても読めるよう文字列のまま渡す
- ゲストは `list` を読めるが、どれも `unlocked` が `false` で、`unlock` は `signInRequired`
- `unlock` は、定めていないか無効にした `key` が `achievementNotFound`、形の合わない `key`（英小文字・数字・`_`・`-` の 32 文字まで）が `invalidParams`、プレイ中でない間と GameRush が獲得を記録できないときが `unavailable`。2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`。`list` は 5 秒に 1 回より多く呼ぶと（続けて 2 回までは通る）`rateLimited`
- 古い GameRush（`protocolVersion` 19 未満）と GameRush の外では、どちらも `unsupported`
- モックは `GRush.mock.config.achievements`（既定は空）に置いたトロフィーと `grush.json` で宣言したトロフィーを返し、その `key` の獲得だけを受ける。トーストは出さない（下の「ローカルでの動作確認」）

### ログインボーナス

GameRush の Studio で定めたログインボーナス（名前の `key`・受け取れる間隔・切り替わる時刻）を、ゲームの中から受け取る。受け取り済みかは GameRush がプレイヤーごとにサーバの時計で判定して記録するので、端末の時計を進めても同じ期間に 2 回は受け取れない。渡すもの（コインなど）はゲームが付与する。

GameRush で受け取りが始まる日は [SDK ガイドのログインボーナス](https://gamerush.jp/sdk#rewards) にある。始まる前は `claim` も `getStatus` も `unavailable` が返る。Studio での用意と、モックでの動作確認は先にできる。

```js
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

- **付与するのは `status` が `"claimed"` のときだけ。** 今の期間の分を受け取り済みなら `"alreadyClaimed"` が返る（失敗ではなく `ok` は `true`）
- 受け取ってから付与をセーブするまでの間にゲームが落ちても、次の起動で保存した `operationId` で呼び直せば、同じ期間の間はもう一度 `"claimed"` が返る。`operationId` を渡さないか、違う値を渡すと `"alreadyClaimed"` になり、付与し損ねる
- 同じ `operationId` の呼び出しを重ねると、どれにも `"claimed"` が返る。二重に付与しないよう、前の呼び出しが終わって付与をセーブするまで、次を呼ばない
- 次の期間に入ってから呼び直すと、同じ `operationId` でも次の期間の受け取りになる。前の期間の分は戻らない
- 受け取れる間隔は毎日・毎週（月曜から）・毎月（1日から）・一度だけ。切り替わる時刻はプレイヤーの地域の時刻で数え、地域が分からなければ日本時間で数える
- `periodKey` は期間の名前（毎日は `2026-12-23`、毎週は `2026-W52`、毎月は `2026-12`、一度だけは `once`）、`nextClaimAtMs` は次に受け取れるようになる時刻（UNIX 時刻のミリ秒。一度だけのものは `null`）、`count` は受け取った回数、`streak` は続けて受け取っている期間の数。1 つ飛ばすと、`streak` は次の受け取りで 1 に戻る
- `getStatus` は受け取らずに読む。`claimable` は今受け取れるか。今受け取れるときの `nextClaimAtMs` は `null`、`count` と `streak` は受け取る前の値で、続きが途切れていれば `streak` は 0
- `claim` を受けるのは、プレイヤーがこのゲームをプレイしている間だけ。フィードでカードを眺めている間（閲覧中のプレビューの間と、プレイしてから閲覧へ戻った後を含む）は `unavailable`。起動した直後には呼ばず、プレイを始めてから呼ぶ。`getStatus` は、カードを眺めている間も読める
- どちらも、ゲストは `signInRequired`、Studio で定めていない `key` は `rewardNotFound`、形の合わない `key`（英小文字・数字・`_`・`-` の 32 文字まで）は `invalidParams`、それぞれ 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`。`operationId` は 1〜100 文字の文字列で、使えない値は無視せず `invalidParams` で断る
- 古い GameRush（`protocolVersion` 24 未満）と GameRush の外では `unsupported`。`protocolVersion` が 24 以上でも、GameRush のアプリ側が古いと `unsupported` が返るので、対応しているかは結果で見分ける
- モックは `GRush.mock.config.rewards`（既定は空）に置いたログインボーナスだけを受ける（下の「ローカルでの動作確認」）

### A/B テスト

オンボーディングの長さや難しさなどの内容をゲームの中に作り分けておき、どちらがよく遊ばれるかを比べる。GameRush の Studio で A/B テスト（名前の `key`・2〜4 個の変種・割合）を作ると、GameRush がプレイヤーごとに変種を割り当て、平均プレイ時間などを変種ごとに Studio に出す。

始められる日は [SDK ガイドの A/B テスト](https://gamerush.jp/sdk#experiments) にある。それより前は `unavailable` が返る。Studio での下書きと、モックでの動作確認は先にできる。

```js
const tested = await GRush.experiments.getVariant("onboarding");
// 読めなかったときは、基準の内容で始める
const variant = tested.ok ? tested.value.variant : "control";
if (variant === "short") startShortTutorial();
else startTutorial();
```

- **失敗したときの内容を必ず決めておく。** GameRush の外・古い GameRush・通信の失敗では変種が返らない。最初の変種（基準）と同じ内容にする
- 比べる内容を出す直前ではなく、起動の時に 1 回呼び、結果を持っておく。フィードでカードを眺めている間も、ゲストにも返る
- 同じプレイヤーには同じ変種が返る。ゲストで割り当てたものは、サインインした後も続く
- `active` は、結果に数える割り当てなら `true`。下書き・終わったテスト・対象でないプレイヤー・Studio の「自分に出す変種」で固定した変種では `false`。内容は `active` によらず `variant` で決める
- テストを終えると、終えるときに選んだ変種が全員に返る。選んだ内容だけを残したビルドを出したら、呼び出しごと消してよい
- 比べる値（プレイ時間・翌日も遊んだ人の割合）は GameRush が数えるので、ゲームは何も送らない。`GRush.analytics` のオンボーディングのステップを送っていれば、届いた人の割合も変種ごとに出る
- Studio で作っていない `key` は `experimentNotFound`、形の合わない `key`（英小文字・数字・`_`・`-` の 32 文字まで）は `invalidParams`、2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`、GameRush が割り当てを返せないときは `unavailable`
- 古い GameRush（`protocolVersion` 25 未満）と GameRush の外では `unsupported`。`protocolVersion` が 25 以上でも、GameRush のアプリ側が古いと `unsupported` が返るので、対応しているかは結果で見分ける
- モックは `GRush.mock.config.experiments`（既定は空）に置いた A/B テストだけを受ける（下の「ローカルでの動作確認」）

### クラウドセーブ

```js
const loaded = await GRush.cloudSave.load("default", { fallback: "local" });
if (loaded.ok) {
  const revision = loaded.value?.revision ?? 0;
  const saved = await GRush.cloudSave.save({ stage: 3 }, "default", {
    baseRevision: revision,
    fallback: "local",
  });
  if (saved.ok) console.log(saved.value.storage);
}
```

- payload は JSON にして 256KB まで。スロット名は英数字と `.` `_` `:` `-` の 1〜64 文字で、省略すると `default`。外れると `invalidParams`
- サインインしているときの `save` は、GameRush が端末に控えた時点で `synced: false` で返り、クラウドへは後からまとめて送られる。届く前でも、同じ端末の `load` は最後に保存した中身を返す。`revision` はクラウドに書けたときに付くと見込んだ版で、次の `save` の `baseRevision` にそのまま渡せる
- 別の端末の方が新しく、控えた保存をクラウドへ送れなかったときは、クラウドを上書きしない。そのスロットの次の `save` が `conflict` になるので、`load` してから書き直す
- `shop.purchase` / `shop.ack` / `trade.create` / `trade.accept` / `trade.ack` は、呼ぶ前に控えた保存をクラウドへ送り切る。送り切れなければ `unavailable` になるので、時間を置いて呼び直す
- 15 秒待っても GameRush から答えが無ければ `timeout` で返る。`load` / `save` / `remove` の Promise が答えを待ったまま止まることは無い。`timeout` の `save` は届いたかどうか分からないので、`load` で確かめてから書き直すか、`baseRevision` を付けて送り直す
- 保存の回数に GameRush が決めた上限は無い。それでも毎フレームは呼ばず、区切りのよいところで保存する
- `fallback: "local"` を渡すと、GameRush がプレイヤーのサインインを確かめられないとき（渡さなければ `signInRequired` になるとき）だけ、セーブを端末に読み書きする。そのとき返る項目は `storage: "local"`、`revision: 0`。クラウドに置けたときは `storage: "cloud"`
- 端末のセーブはその端末のそのアプリ（ブラウザ）にだけあり、ブラウザが消すことがある。サインインしても自動ではクラウドへ上がらない。サインイン後の `load` でクラウドに無ければ端末のセーブが返るので、それを `save` するとクラウドへ上がる。`fallback: "local"` 付きの `save`（`synced: true` で返ったもの）/ `remove` がクラウドで成功すると、同じスロットの、そのプレイヤーの端末のセーブと、どのアカウントのものか分からない端末のセーブが消える。別のアカウントのものは残る
- サインイン済みの `load` は、別のアカウントのものと分かっている端末のセーブを返さない。サインインを確かめられないときの `load` と `remove` は、どのアカウントで保存したかに関係なく、その端末のセーブを返し、消す。共用の端末では、前に使った人の端末のセーブが返ることがある
- サインインが戻るとクラウドのセーブが優先される。サインインを確かめられなかった間に端末へ保存した新しい分は、クラウドにセーブがあれば `load` で返らない。`fallback: "local"` 付きの保存がクラウドに書けて `synced: true` で返ると、そのプレイヤーの端末のセーブは消える
- 端末への書き込みでは `baseRevision` を見ない。端末のセーブの `revision`（`0`）をそのまま `baseRevision` に渡すと、クラウドが空なら書け、クラウドにあれば `conflict` になる
- サインイン直後の `save` が `conflict` になったら、`load` してから書き直す
- `fallback` に `"local"` と `null` 以外を渡すと `invalidParams`。`null` は渡さないときと同じ。古い GameRush（`protocolVersion` 5 未満）では `fallback` を無視し、渡さないときと同じ呼び出しになる

### 相手探し

```js
await GRush.playerState.setMine({ deck: "fire", level: 12 }, undefined, { rating: 1520 });
const found = await GRush.playerState.sample({ count: 5, minRating: 1400, maxRating: 1600 });
if (found.ok) for (const rival of found.value) console.log(rival.pseudoId, rival.rating, rival.payload);
```

- `sample` は同じゲームの他プレイヤーの公開状態をランダムに返す（`count` は 1〜20、既定 10）。自分と運営が伏せた状態は返らず、名前も返らない
- `minRating` と `maxRating` は一緒に渡す。範囲を渡すと、`rating` の無い状態は返らない
- `setMine` の第3引数の `rating` は -1e9 より大きく 1e9 より小さい数値。`null` で消し、省略すると今の値のまま
- 古い GameRush（`protocolVersion` 7 未満）では `sample` が `unsupported`。`setMine` は `rating` を送らずに payload だけを書く

### 確認用の表示

```js
GRush.playerState.onPreview((state) => {
  showRival(state.payload, state.rating); // 他プレイヤーの状態を描くときと同じ見た目で描く
});
```

- GameRush の確認用の表示で、ある公開プレイヤー状態がほかのプレイヤーにどう見えるかを描くよう頼まれたときに `handler` を呼ぶ。渡るのは `{ pseudoId, payload, revision, rating, updatedAt }`。返り値は解除関数
- 同じ状態は1回だけ渡る。登録より先に届いていた状態は、登録したときに渡る。それより後に足した `handler` には渡らないので、起動したらすぐ登録する
- `handler` が例外を投げると、GameRush には描けなかったと伝わる
- ふだんのプレイでは呼ばれない。古い GameRush（`protocolVersion` 10 未満）と GameRush の外でも呼ばれず、例外も投げない
- `handler` はそれぞれ別の複製を受け取る。`GRush.configure({ backend })` でバックエンドを切り替えても、購読は新しいバックエンドへ移って続く
- モックでは `GRush.mock.previewPlayerState(pseudoId, payload, { revision, rating })` で渡せる（下の「ローカルでの動作確認」）

### 受信箱

```js
await GRush.inbox.send(rivalPseudoId, "battleResult", { stage: 3, win: true, score: 1200 });
const inbox = await GRush.inbox.list({ unreadOnly: true });
if (inbox.ok) {
  for (const message of inbox.value.messages) console.log(message.from, message.kind, message.payload);
  await GRush.inbox.markRead(inbox.value.messages.map((message) => message.id));
}
```

- 同じゲームの疑似 ID 宛てに、小さい構造化メッセージ（非同期対戦の結果の通知など）を送る。ゲストも送受信できる
- **payload で文章や画像は送れない。** payload はオブジェクトで、文字列の値とキーは識別子（`^[A-Za-z0-9_.:-]{1,32}$`）だけ、ほかは数値・真偽値・null。入れ子は最上位を 1 段目として 4 段まで、値は合計 64 個まで、詰めた JSON で 1KB まで。`kind` は `^[A-Za-z0-9._:-]{1,32}$`。合わなければ `invalidParams`
- 利用者どうしの文章や画像のやりとりには使わない
- `list` は新しい順（`limit` は 1〜50、既定 20）。続きは `nextCursor` を `cursor` に渡す。`unreadCount` は絞り込みによらない未読の数。`markRead` / `remove` は 1 回 50 件まで
- 同じゲームの疑似 ID でない宛先は `invalidParams`。送りすぎ（毎時・毎日の上限）は `rateLimited` で、時間が経てば回復する。待つ時間が分かれば `retryAfterMs` が入る
- `report(messageId)` は GameRush が確認を出し、承諾されたら `true`。通報すると送り手をブロックし、その相手のメッセージと出品は見えなくなる。ゲストは `signInRequired`
- 古い GameRush（`protocolVersion` 7 未満）では `unsupported`

### 交換所

```js
// 1. 出すアイテムをセーブで仮置きにし、2. operationId と一緒に保存してから出品する。
save.escrow = { operationId: crypto.randomUUID(), item: "sword" };
await GRush.cloudSave.save(save);
const created = await GRush.trade.create({
  offer: { item: "sword", count: 1 },
  want: { item: "gem", count: 3 },
  offerKey: "sword",
  wantKey: "gem",
  operationId: save.escrow.operationId,
});
// 3. 応答が失われたら、同じ operationId で呼び直す。

// 4. 終わった取引をセーブへ反映し、保存してから ack する。5. 取引 ID で二度反映しない。
const KNOWN_ACTIONS = ["receiveGive", "returnOffer", "receiveOffer"];
const mine = await GRush.trade.mine();
if (mine.ok) {
  const done = mine.value.pending.filter((trade) => KNOWN_ACTIONS.includes(trade.action));
  for (const trade of done) {
    if (save.appliedTrades.includes(trade.id)) continue;
    applyTrade(save, trade); // action ごとにアイテムを足す・戻す
    save.appliedTrades.push(trade.id);
  }
  const saved = await GRush.cloudSave.save(save);
  if (saved.ok) {
    // ack に渡せるのは 1 回 50 件まで
    for (let i = 0; i < done.length; i += 50) {
      await GRush.trade.ack(done.slice(i, i + 50).map((trade) => trade.id));
    }
  }
}
```

- プレイヤーがアイテムを出品し、同じゲームの別のプレイヤーが `accept(tradeId, give)` で受ける。ゲストも出品・受諾できる。GameRush はアイテムの正当性を確かめず、交換が片方だけ成立しないことと、終わった取引を取りこぼさないことだけを保証する
- **取りこぼさない使い方**:
  1. 出品の前に、出すアイテムを手元のセーブで仮置き（使えない状態）にする
  2. `operationId`（`^[A-Za-z0-9._:-]{1,64}$`）をセーブに保存してから `create` する
  3. 応答が失われたら、同じ `operationId` で `create` を呼び直す。同じ `operationId` の再送は、中身によらず先に作った出品を返す
  4. `mine()` の `pending` をセーブに反映し、クラウドセーブに保存してから `ack` する
  5. 反映済みの取引 ID をセーブに持ち、同じ取引を二度反映しない
- `pending` の `action` は `receiveGive`（出品者が `give` を受け取る）・`returnOffer`（出品者が `offer` を戻す。取り下げ・期限切れ・運営の非表示）・`receiveOffer`（受けた側が `offer` を受け取る）。知らない値は反映せず、`ack` もしない
- **`offer`・`want`・`give` で文章や画像は送れない。** 形は受信箱の payload と同じで、大きさは詰めた JSON で offer 2KB・want 1KB・give 2KB まで。利用者どうしの文章や画像のやりとりには使わない
- `accept` は先に取られた・期限切れ・取り下げ・見えない出品をエラーにせず、`outcome`（`matched` / `taken` / `expired` / `cancelled` / `notFound`）で返す。`trade` は `matched` のときだけ入る。同じ取引への再送は `matched`
- `to` に疑似 ID を渡すと指名の出品になる。`expiresInSec` は 600〜604800（既定 3 日）。受付中の出品は 1 人 10 件まで
- 受付中の出品が 10 件あるときの `create` は `invalidParams` で、待っても直らない（取り下げるか、成立・期限切れを待つ）。毎日 30 件の出品と毎時 30 件の受諾の上限は `rateLimited` で、時間が経てば回復する。待つ時間が分かれば `retryAfterMs` が入る
- `list` は他人の公開の出品と自分宛ての指名の出品のうち、受付中のもの（新しい順）。`offerKey` / `wantKey` で絞る。`give` は当事者にだけ入る
- `report(tradeId)` は GameRush が確認を出し、承諾されたら `true`。通報すると出品者をブロックする。ゲストは `signInRequired`
- 古い GameRush（`protocolVersion` 7 未満）では `unsupported`

### アイテムの販売

```js
// 起動したときと、purchase が purchased を返したときに、届いたアイテムをセーブへ反映してから ack する。
// pending は 1 回に最大 100 件なので、ack したら残りが無くなるまで読み直す。
async function receiveItems() {
  for (;;) {
    const pending = await GRush.shop.pending();
    if (!pending.ok || pending.value.length === 0) return;
    const fresh = pending.value.filter((grant) => !save.appliedGrants.includes(grant.id));
    for (const grant of fresh) {
      giveItem(save, grant.sku);
      save.appliedGrants.push(grant.id);
    }
    const saved = await GRush.cloudSave.save(save);
    if (!saved.ok) return;
    const acked = await GRush.shop.ack(pending.value.map((grant) => grant.id)); // 1 回 100 件まで
    if (!acked.ok || pending.value.length < 100) return;
  }
}
receiveItems();

const shop = await GRush.shop.products();
if (shop.ok && shop.value.enabled) showShop(shop.value.products); // { sku, name, priceJpy, type }

// 買う前にセーブする。
await GRush.cloudSave.save(save);
const bought = await GRush.shop.purchase("potion.heal");
if (bought.ok && bought.value.status === "purchased") receiveItems(); // 買い終えると pending に入る

// 多連（作者が多連を足した抽選だけ）。商品の multi が回数と価格。
const multi = await GRush.shop.purchaseMulti("box");
if (multi.ok && multi.value.status === "purchased") {
  showDraws(multi.value.draws ?? []); // [{ sku, drawnSku, fallback }]。演出に使う
  receiveItems(); // 引いた回数ぶんの付与が pending に入る
}
```

- 作者が Studio か API キーで登録した商品（sku・商品名・税込みの価格・種類）を、プレイヤーが買う。ゲームは `products()` で一覧を読む
- 商品の種類（`type`）は 3 つ。種類を返さない古い GameRush の商品は `"permanent"` として返す

  | `type` | 買える回数 | `owned()` |
  |---|---|---|
  | `"permanent"`（買い切り） | 同じプレイヤーは、返金されない限り 1 回だけ | 入る |
  | `"consumable"`（消費） | 同じプレイヤーが何度でも | 入らない |
  | `"lottery"`（抽選） | 同じプレイヤーが何度でも。買うたびに、同じゲームの買い切りか消費のアイテムを 1 つ確率で引いて渡す | 抽選そのものは入らない。当たった買い切りのアイテムは入る |

- **消費のアイテムを、ゲーム内通貨（ほかのアイテムや機能と交換する対価）として使うことと、抽選（ガチャなど、偶然で中身が決まる仕組み）に使わせることはできない。** 販売に関する取り決めで禁じている。抽選の商品（`"lottery"`）を作れるかも、販売に関する取り決めに従う
- 抽選の商品は、中身と確率 `odds`（`[{ sku, name, percent }]`。`percent` は小数第 2 位までで合計 100）と、持っている買い切りのアイテムが当たったときの扱い `duplicatePolicy` を持つ。`"fallback"` は代わりに `fallback`（`{ sku, name }`。消費のアイテム）を渡し、`"stack"` は当たったアイテムをもう 1 つ渡して `owned()` の `count` を増やす（`fallback` は `null`）。抽選を返すのは `protocolVersion` 15 以上の GameRush だけで、それより古い GameRush では `products()` に出ない
- **買えるのは iOS のアプリ。** Web の GameRush では `products`・`pending`・`ack`・`owned` が使え、アプリで買ったアイテムも同じアカウントなら受け取れる。Web で `purchase` を呼ぶと、GameRush はアイテムを iPhone・iPad のアプリで買えることと App Store へのリンクを出し、`cancelled` を返す（サインインしていないプレイヤーにも出す）。Android のアプリと LINE では `purchase` が `unsupported`、`products` が `enabled: false` の空で、`pending`・`ack`・`owned` も `unsupported`。作者の販売が開いていないときも `enabled: false` の空。iOS のアプリでは App Store のアプリ内課金で買い、価格が `GRush.SHOP_PRICES_JPY` のどれかの商品だけが `products()` に出る
- `purchase(sku)` の `status` は `purchased`（買い終え、アイテムが `pending` に入った。iOS のアプリと、作者のテスト購入）・`pending`（支払いの確認や保護者の承認を待っている。済むと `pending` に入る。iOS のアプリ）・`cancelled`（プレイヤーがやめた。Web で `purchase` を呼んだとき）・`alreadyOwned`（同じ買い切りの商品をもう持っている。消費と抽選のアイテムでは返らない）。知らない値も文字列のまま返る。`purchased` のときは、渡したアイテムの `sku` が載る（GameRush が付与を知らせたとき。`protocolVersion` 15 以上）。抽選では、当たったアイテムの `drawnSku` と、持っている買い切りが当たって代わりを渡したかの `fallback`（`true` なら `sku` は代わりのアイテム）も載る。どちらも、届いたアイテムを見せる演出に使い、セーブへの反映は `pending` の付与で行う。**ゲームは `purchase` を呼ぶ前にセーブしておく。** sku が `^[a-z0-9][a-z0-9_.-]{0,63}$` に合わなければ GameRush へ送らずに `invalidParams`。iOS のアプリのゲストは `signInRequired`
- **多連（1 回の購入でまとめて引く買い方）は、作者が多連を足した抽選だけが持つ。** その抽選は `products()` で `multi`（`{ count, priceJpy }`。`count` は 1 回の購入で引く回数で 2〜11、`priceJpy` は多連の 1 回の購入の税込みの価格）を持ち、`purchaseMulti(sku)` で買う。`status` は `purchased`・`pending`・`cancelled`（意味は `purchase` と同じ。`alreadyOwned` は無い）。`purchased` のときは、引いた結果 `draws`（`[{ sku, drawnSku, fallback }]`。引いた順で、`sku` は渡したアイテム、`drawnSku` は当たったアイテム、`fallback` は持っている買い切りが当たって代わりを渡したか）が載る（GameRush が全件を知らせたとき）。載らないこともあるので、当たったアイテムを見せる演出に使い、セーブへの反映は `pending` の付与で行う。1 回の多連の購入は、引いた回数ぶんの付与を `pending` に入れる（付与の ID は 1 回ごとに別）。多連の無い抽選と、抽選でない商品に呼ぶと `unavailable`。買える面と、sku の形・ゲストの扱いは `purchase` と同じ。`protocolVersion` 20 以上の GameRush で使え、それより古い GameRush では `unsupported`
- **付与は `ack` するまで `pending` に残る。** `ack` は「ゲームへ届けた」ことを表す。アイテムをセーブに反映して保存してから `ack(ids)` する。`ids` は 1〜100 件の付与 ID で、合わなければ GameRush へ送らずに `invalidParams`。`pending` は 1 回に最大 100 件（古い順）なので、`ack` したら、残りがあればもう一度読む。保存の前に閉じても、次の起動の `pending` でまた届くので、起動時にも `pending` を読む
- **反映した付与の ID をセーブに持ち、同じ付与を二度反映しない。** 消費のアイテムは `owned()` で組み直せないので、買い切りのアイテムよりも大事。保存の前に `ack` すると、保存に失敗したときに買ったアイテムが失われる
- `onPending(handler)` は非推奨。GameRush はこの合図を送らず、`handler` は呼ばれない。届いたアイテムは、起動したときと `purchase` が `purchased` を返したときに `pending` を読んで受け取る。登録しても失敗にはならず、返り値は解除関数
- `owned()` は、このプレイヤーがこのゲームで持っている買い切りのアイテムを、アイテムごとに 1 件（`ack` 済みかを `acked`、持っている数を `count` で返す）。`count` は抽選の `"stack"` で同じアイテムがまた当たると増え、`id`・`createdAt`・`acked` はそのアイテムの最初の付与のもの。数を返さない古い GameRush では 1。返金された付与と、消費のアイテムの付与は入らない。機種を替えたときなど、セーブを組み直すときに読む
- サーバが保証するのは、払ったプレイヤーにアイテムが届くことまで。ゲームの中での使用は改ざんを防げない
- 呼びすぎは `rateLimited`（`retryAfterMs` 付き）。`purchase` は答えを最大 10 分待ち、過ぎると `timeout`
- 古い GameRush（`protocolVersion` 12 未満）では、どれも `unsupported` で、`onPending` の `handler` は呼ばれない

### 共有

```js
if (await GRush.share.isAvailable()) {
  const shared = await GRush.share.share({ text: "ステージ3をクリア", image: "screen" });
  if (shared.ok) console.log(shared.value.status);
}
```

- ゲームの呼び出しで共有が開くのではなく、GameRush の確認シートが出て、プレイヤーが送り先を押したときに開く。ゲームに返るのは `opened` / `cancelled` だけ
- `image` は `"screen"`（ゲームの canvas のスクショ）/ `Blob` / `ArrayBuffer` / 型付き配列 / data URL / `HTMLCanvasElement` / `{ base64, mimeType }`。4MB まで。**DOM で描いた文字は `"screen"` に写らない**
- 共有は 5 秒に 1 回まで。1 回のボタン操作で呼ぶのは 1 回にする。共有したことを条件に報酬を出さない
- 本文は 100 文字まで。URL と @メンションを含むと `invalidParams`。添付される URL は GameRush がゲームのページから作り、ゲームからは指定できない
- 古い GameRush（`protocolVersion` 3 未満）では `unsupported`

#### 起動パラメータを添える

```js
const shared = await GRush.share.share({ text: "ステージ3に挑戦", launchParams: { stage: "3" } });
if (!shared.ok && shared.code === "unsupported") await GRush.share.share({ text: "ステージ3に挑戦" });
```

- 添えた値は共有リンクに `?gp.stage=3` のように載り、リンクを開いた人のゲームの `GRush.launch` に渡る（下の「起動パラメータ」）
- キーと値の制限は「起動パラメータ」と同じ。1つでも合わなければ、共有を開かずに `invalidParams`。空のオブジェクトは渡さないときと同じ
- 古い GameRush（`protocolVersion` 9 未満）では、共有を開かずに `unsupported`。`launchParams` を外して呼び直せば共有できる
- **リンクは誰にでも見え、そのまま転送される。** プレイヤーを識別できる値（招待コードなど）を入れない。受け取る側のゲームは値を信用せず、確かめてから使う

### 表示言語

```js
const stop = GRush.locale.onChange((next) => console.log(next.locale));
const language = await GRush.locale.get();
if (language.ok) console.log(language.value.locale, language.value.source);
```

- `locale` は BCP 47 の言語タグ（例 `"ja"` / `"en-US"`）。`source` は `"user"`（GameRush の言語設定）/ `"system"` / `"device"`（端末の言語）で、今後増えても動くように書く。`languages` は優先順の一覧
- `source` は必ず入り、GameRush が渡さなければ `"device"`。`languages` は空にならず、GameRush が空の一覧を渡せば `[locale]`
- 返る配列は複製。`onChange` の `handler` もそれぞれ別の複製を受け取る。書き換えても GameRush 側には影響しない
- 古い GameRush（`protocolVersion` 4 未満）では `get()` が `unsupported`、`current()` が `null`、`onChange` の `handler` は呼ばれない
- `GRush.configure({ backend })` でバックエンドを切り替えても、`onChange` の購読は新しいバックエンドへ移って続く
- モックは `GRush.mock.config.locale`（既定 `null` = ブラウザの言語、`source: "device"`）で切り替える。`onChange` は呼ばれない

### 起動パラメータ

GameRush の URL に `gp.` を付けて載せたキーと値を読む。ゲームのページの URL が `/g/<コード>?gp.item=sword&gp.stage=3` なら `{ item: "sword", stage: "3" }`。シェアしたリンクから特定のアイテムやステージへ飛ばすのに使う。

```js
const launched = await GRush.launch.get();
const item = launched.ok ? launched.value.params.item : undefined;
if (item && ownsItem(item)) openItem(item);
```

- **値を信用しない。** リンクは誰でも作れる。アイテムが存在するか・プレイヤーが持っているか・ステージが解放済みかをゲームの側で確かめ、確かめられなければ無視する
- キーは英数字と `_-` で 32 文字まで（`__proto__` は使えない）、値は英数字と `._~:,-` で 128 文字まで（空も可）、8 個まで。形の合わない項目と、2回書かれたキーは GameRush が落とし、8 個を超えたら全部落とす
- 渡るのは、プレイヤーが最初に開いたスライドのゲームだけ。別のゲームへスワイプして戻ったときは `params` が空。フィードではページを読み直すと空になるが、単体表示や埋め込みでは読み直すと同じ値がまた渡ることがあるので、何度渡っても困らないように書く
- `get()` は GameRush から届くまで待つ。`current()` は届く前なら `null`
- 古い GameRush（`protocolVersion` 8 未満）と GameRush の外では `get()` が `unsupported`、`current()` が `null`。GameRush のアプリ側が古くて答えられないときは、`unsupported` ではなく空の `params` が返る
- モックは `GRush.mock.config.launchParams`（既定 `{}`）をそのまま返す。上の制限では確かめない
- `invite` は、フレンドの招待（下の「フレンドを部屋へ招く」）から開いたときの部屋 `{ mode, roomCode }` で、ほかは `null`

### 閲覧中のプレビュー

GameRush は、対応を名乗ったゲームを、閲覧モードのカードに出している間も止めずに、音を消して動かすことがある。カードには、サムネイルの代わりに動いているゲームが映る。その間は、操作が無くても動くタイトルやデモを見せる。

対応を名乗るには、ゲームの HTML の `<head>` に印を置く。

```html
<meta name="grush-preview" content="on">
```

```js
function applyPreview(active) {
  if (active) startDemo(); // 操作しなくても動くデモ。セーブしない
  else startGame(); // 本編
}
GRush.preview.onChange(applyPreview);
applyPreview(GRush.preview.isActive());
```

- `isActive()` はプレビューの間 `true`。`onChange` の `handler` は、プレビューが始まったときに `true`、プレイヤーがプレイを始めたときに `false` で呼ばれる。登録した時点の状態では呼ばれないので、最初の状態は `isActive()` で読む
- プレビューの間、プレイヤーの操作はゲームに届かず、音は鳴らない。プレイを始めると音が戻る
- プレビューはプレイではない。プレビューの間はセーブしない。アナリティクスのイベントは送られず、次の呼び出しは `unavailable` で断られる: スコアの送信・トロフィーの獲得・ログインボーナスの受け取り・公開プレイヤー状態の書き込みと通報・受信箱の送信と既読と削除・交換所の出品と成立と取り下げと受け取り・購入の受け取り（`shop.ack`）・部屋への参加・待っている人の数の読み取り（`net.lobby`）・通知の予約と取り消し・サインインの促し。受信箱と交換所の通報は、確認を出さずに `false` を返す。ランキングや受信箱などの読み取りは、プレビューの間もできる
- プレイを始めた後は、閲覧モードへ戻ってもプレビューにならず、遊んだ画面のまま止まる。別のカードへ送ってから戻ってゲームを読み込み直したときは、またプレビューになることがある
- 印の無いゲーム、プレビューを持たない GameRush、GameRush の外では、`isActive()` はいつも `false` で、`handler` は呼ばれない。プレビューが無くても、ふつうに遊べるように書く
- `GRush.configure({ backend })` でバックエンドを切り替えても、`onChange` の購読は新しいバックエンドへ移って続く
- モックは `GRush.mock.setPreview(true)` で始め、`GRush.mock.setPreview(false)` で終える（下の「ローカルでの動作確認」）。モックは、プレビューの間の送信を断らない

### 端末の傾きと動き

加速度センサーとジャイロの値を受ける。センサーの許可は GameRush 全体で求め、ゲームごとには聞かない。

```js
// 傾けた向きへ玉を転がす。canvas の y は下向きなので、y だけ符号をそろえる
const off = GRush.motion.onMotion((reading) => {
  const g = reading.accelerationIncludingGravity; // 重力を含む加速度（m/s²）
  if (!g) return;
  ball.vx -= g.x * 0.1; // 画面の右を下げると g.x が負
  ball.vy += g.y * 0.1; // 画面の上を下げると g.y が負
  hideHint();
});
// 使い終わったら off() でセンサーを止める

if ((await GRush.motion.requestPermission()) === "prompt") {
  showHint("画面をタップしてください"); // iOS で、まだ許可が無いとき
}
```

- `onMotion` の `reading` は `{ acceleration, accelerationIncludingGravity, rotationRate, screenAngle }`。3つのベクトルはどれも `{ x, y, z }` で、端末ではなくゲームの画面の軸（`x` は右、`y` は上、`z` は画面から手前）。`acceleration` と `accelerationIncludingGravity` は m/s²、`rotationRate` は度/秒。測れない値は `null`（ジャイロの無い端末の `rotationRate` など）
- 画面を上に向けて平らに置くと `accelerationIncludingGravity.z` が約 9.8、画面を立てて持つと `y` が約 9.8。画面の右を下げると `x` が負、画面の上を下げると `y` が負になる。iOS と Android で向きが逆になる違いは GameRush がそろえる。横向きモードで GameRush がゲームを回しているときと、端末を横に持ったときも、ゲームの画面の上が `y` の正になる
- `onOrientation` の `reading` は `deviceorientation` の角度 `{ alpha, beta, gamma, absolute, screenAngle }`（度）で、端末の軸のまま。画面の向きに合わせるときは `screenAngle`（ゲームの画面の向き。時計回りの角度）を使う
- 値が届くのはゲームが前面で動いている間だけで、止めている間と閲覧中のプレビューの間は届かない。端末の多くで 1 秒に約 60 回届く。最後の `handler` を外すと、GameRush はセンサーを止める
- 横向きモードのゲームでは、画面の上の側（持つ人から見て奥）を水平から 30 度ほど下げたままにすると、プレイヤーがスマートフォンを持ち替えたと見なして、GameRush が画面の上下を入れ替えることがある。そこまで傾けなくても遊べるようにする
- iOS のブラウザでは、どれかのゲームで一度許可すると、GameRush を開き直すまではどのゲームでも聞かれない。iOS のアプリでは、アプリ 1.15.0 から確認を出さない。まだ許可が無いと `requestPermission()` が `"prompt"` を返し、プレイヤーがゲームの画面を次にタップしたときに GameRush が許可を求める。タップを待たずに傾きだけで始まるゲームは、`"prompt"` の間「画面をタップしてください」のように案内する
- `requestPermission()` は許可を確かめた結果を返す（`onMotion`・`onOrientation` の登録でも同じく求めるので、案内が要らなければ呼ばなくてもよい）。`permission()` は今わかっている状態をすぐ返すだけで、iOS では、ほかのゲームで許可済みでも、購読するか `requestPermission()` を呼んで確かめ終わるまでは `"prompt"` を返す。始めの判断には `await requestPermission()` の結果を使う。`"granted"` は許された、`"denied"` は断られた、`"unavailable"` はセンサーの API の無いブラウザか、`protocolVersion` 21 未満の GameRush か、GameRush の外
- モックはセンサーを読まない。`GRush.mock.emitMotion(reading)`・`GRush.mock.emitOrientation(reading)` で値を届け、`GRush.mock.setMotionPermission(state)`（既定 `"granted"`）と `GRush.mock.setScreenAngle(angle)`（既定 `0`）で状態を決める。許可が `"granted"` でない間は届けない

### 画面の向き

ゲームの画面を横向きか縦向きに切り替える。

```js
function fit() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener("resize", fit); // 画面が回ると幅と高さが入れ替わり、resize が届く
fit();

await GRush.screen.setOrientation("landscape"); // 縦向きに戻すときは "portrait"
```

- 呼ぶまでの向きは、作品の基準解像度（Studio で入力した値。空欄なら、`index.html` で `width` と `height` の属性を書いた最初の `<canvas>` の値）が横長なら横向き、それ以外は縦向き。基準解像度が空欄で、canvas の大きさを CSS か JavaScript で決めるゲームと、見出しやボタンなどの HTML の部品で画面を組んだゲームは、縦向きで始まる。横長のゲームは、起動したらすぐ呼ぶか、Studio で基準解像度を入力すると確実
- 横向きにすると、GameRush はゲームの画面を 90 度回して横長に見せる。プレイヤーはスマートフォンを横に持って遊び、左右どちらの横向きに持っても、ゲームの下が地面の側に来る。画面の下にあった GameRush の帯は、縦に持ったときと同じ端に残る
- 回す向きは、スマートフォンを持つ向きに合わせる。画面の向きをロックしていても合わせる（アプリは 1.17.0 から）。iOS のブラウザと LINE では、持つ向きに合わせられずに時計回りに回すことがある
- 遊んでいる途中で左右を持ち替えたときは、画面の幅と高さが変わらないので `resize` は届かない。画面の端で隠れる辺は入れ替わることがある（[画面の端の余白](https://gamerush.jp/developers/optimization#safe-area)）
- 端末を横に倒して画面がもう横長になっている間と、パソコンでは回さない。パソコンの縦長の窓では、横長のゲームが窓の幅に合わせて小さく見える
- 結果の `orientation` は受け取った向きで、画面が回ったかどうかではない。画面の形は `innerWidth` と `innerHeight` で見る
- 向きを覚えるのはゲームが動いている間だけで、開き直すと始めの向きに戻る。遊びの途中で何度切り替えてもよい（メニューは縦、本編は横など）
- 閲覧中のプレビューの間も効き、カードの中のゲームが横向きになる
- タッチの座標・`innerWidth`・`GRush.motion` の値は、回った後の画面の軸で届くので、ゲームの側で直さない
- ほかの値は `invalidParams`、0.5 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`、`protocolVersion` 23 未満の GameRush と GameRush の外では `unsupported`。`protocolVersion` が 23 以上でも、GameRush のアプリ側が古いと `unsupported` が返るので、対応しているかは結果で見分ける
- モックは画面を回さず、受け取った向きを返す

### アナリティクス

```js
GRush.analytics.logOnboardingStep(1, "tutorial_start");
GRush.analytics.logFunnelStep("shop", "visit-1", 2, "item_selected", { fields: { tab: "weapons" } });
GRush.analytics.logCustomEvent("boss_defeated", 1, { fields: { stage: "3" } });
GRush.analytics.logEconomyEvent("sink", "coin", 50, 120, "Shop", { itemSku: "sword" });
```

作者のアナリティクスへ、オンボーディングとファネルのステップ・カスタムイベント・通貨の入手と消費を送る。

- **ほかの API と違い、どれも同期で `true` / `false` を返し、例外を投げない。** 待たずにどこからでも呼べる。`true` は GameRush へ渡したことで、保存されたことではない
- 形が不正なとき（下の制限）は `false` を返し、理由ごとに1回だけコンソールに警告が出る。古い GameRush（`protocolVersion` 6 未満）と GameRush の外では `false`
- `step` は 1〜100 の整数。`value` は省略で 1、絶対値 1e9 まで。`amount` は正の値で 1e12 まで、`endingBalance`（その後の残高）は必須で絶対値 1e15 まで
- `flowType` は `"source"`（入手）か `"sink"`（消費）。`transactionType` の標準の値は `"TimedReward"` / `"Onboarding"` / `"Shop"` / `"Gameplay"` / `"ContextualPurchase"` で、ほかの値も受ける
- イベント名・ファネル名・`funnelSessionId` は英数字と `._:-` で 64 文字まで、通貨と `transactionType` は 32 文字まで
- `stepName`・`itemSku`・`fields` の値は1行のテキストに直してから受ける。改行・制御文字・双方向の上書きと isolate は空白に直し、前後の空白を落としてから 40 文字（コードポイント）まで数える。直した結果が空（空白や見えない文字だけ）の `stepName` と `itemSku` は省略と同じに扱い、`fields` の値は拒む。`fields` は3つまで、キーは英数字と `_` で 32 文字まで
- オンボーディングとファネルの同じステップは、1セッションで最初の1回だけが残る。セッションはページを読み直しても続く。同じファネルを何度も通るなら、通るたびに別の `funnelSessionId` を渡す
- 名前・値・`fields` に、プレイヤーを識別できる情報を入れない
- GameRush の中でも、プレイヤーが遊び始めるまでの分は溜めてから送る。溜められるのは 30 件までで、超えた分は `false`。閲覧モードで見られただけで、遊ばれずに次のゲームへ送られたときは、溜めた分を送らない
- `true` を返しても、次の分は保存されない
  - 遊び始めた後に GameRush 本体が掛ける上限を超えた分。本体は 500ms に1件、まとめて最大 30 件まで受け、送る前の列は合計 200 件まで
  - セッションあたりの保存の上限を超えた分。オンボーディングを含むファネルのステップ 200 件・カスタムイベント 500 件・エコノミー 500 件
  - 送れなかった分（送り直さない）

### 対戦

```js
const joined = await GRush.net.join({ mode: "duel" });
if (joined.ok) {
  const room = joined.value;
  room.on("message", (message) => {
    if (message.isStale) return;
    console.log(message.from, message.json());
  });
  room.on("peerjoin", (peer) => console.log("joined", peer.index));
  room.on("error", ({ code, message }) => console.warn("dropped", code, message));
  room.on("close", ({ reason }) => console.log("closed", reason));
  room.sendJson({ x: 1, y: 2 }, { channel: GRush.CHANNEL_UNRELIABLE });
}
```

- 送れるのは `ArrayBuffer` / 型付き配列 / 文字列（`sendJson` は JSON 文字列）。1 通 8KB まで
- `channel: "unreliable"` は落ちる・順序が入れ替わる前提で書く。いまの中継では落ちないが、WebRTC へ切り替わった時点で落ち始める
- `to` に peer の `index` を渡すとその相手だけへ送る。省略すると全員
- `join` をもう一度呼ぶと、前の部屋は `close`（reason `"replaced"`）になる
- 部屋が1通を捨てると `error` が届く。`code` は `"messageTooLarge"`・`"rateLimited"`・`"badFrame"`・`"targetNotAllowed"` で、ほかの値が届くこともある。部屋はつながったままで、続けて送れる。部屋が閉じるときは `close` だけが届く
- 部屋のプロパティ: `peers` / `localPeerId` / `hostPeerId` / `isHost()` / `maxPeers` / `topology` / `transport` / `serverTimeMs()` / `lastSeqFrom(peerId)` / `isClosed`

#### 定員とつなぎ方

```js
const joined = await GRush.net.join({ mode: "arena", maxPeers: 12, topology: "hub", hostSelection: "auto" });
if (joined.ok && joined.value.topology !== "hub") {
  // 定員と形を知らない古いアプリでは、8 人の mesh の部屋に入る
}
```

- `join` は同じ `mode` と定員と形の部屋を選ぶ。`roomCode` を渡した `join` が作った部屋は、`roomCode` を渡さない `join` の候補にならない（部屋の数が上限のときも）
- `maxPeers` は部屋の定員で、1〜100 の整数。省略すると 8
- `topology` は `"mesh"`（全員が全員へ送る。定員 16 まで）か `"hub"`（ホストへ集める）。省略すると `"mesh"`。`"mesh"` で定員 17 以上は `invalidParams`
- `targetRoomSize` は 1〜定員の整数
- `hostSelection: "auto"` を渡すと、GameRush が端末の性能と部屋までの遅延からホストを選ぶ。渡さないと最初に入った参加者がホストになる。どちらでもホストは替わることがあるので、`host` を受け止める
- `hub` の部屋では、ホスト以外が送れるのはホスト宛てと全員宛て（ホストにだけ届く）だけ。ほかの宛先へは送られず、`error`（`code` は `"targetNotAllowed"`）が届く。ホストには、ほかの参加者の送信が 50ms ごとにまとめて届き、`message` で1件ずつ受ける。送り手ごとの順は保たれる。ホストは結果を全員へ配る
- `roomCode` で指定した部屋が違う定員か形で既にあるときは `invalidParams`
- `maxPeers`・`topology`・`hostSelection` のどれかを渡すと、古い GameRush（`protocolVersion` 11 未満）では `unsupported`。`room.maxPeers` と `room.topology` は、`protocolVersion` 11 未満では 8 と `"mesh"`
- 定員と形を知らない古い GameRush のアプリでは、定員と形が無視されて 8 人の `mesh` の部屋へ入る。このとき `targetRoomSize` に 9 以上を渡すと `invalidParams`。入った部屋は `room.maxPeers` と `room.topology` で確かめる

#### フレンドが居る部屋を優先する

```js
const joined = await GRush.net.join({ mode: "arena", preferFriends: true });
```

- `preferFriends: true` を渡すと、GameRush が相互フォローの相手が居る部屋を優先して選ぶ。同じ `mode` と定員と形の部屋の中から選ぶ。省略と `false` は通常の振り分け
- 相手の居る部屋が無いとき・ゲストのとき・プロフィールをゲームに見せない設定のとき・`roomCode` か招待を渡したときは、通常の振り分けで入る。どれも失敗にならない
- 誰が相手かはゲームへ返らない。`join` の結果にも `room` にも相手の情報は無く、ゲームが見るのは部屋の `peers` だけ
- 真偽値でない値は `invalidParams`。フレンド優先を知らない古い GameRush のアプリでは、通常の振り分けで入る

#### フレンドを部屋へ招く

```js
// 部屋に入った後、「フレンドを招く」ボタンから
const invited = await GRush.net.invite();
if (invited.ok && invited.value.status === "sent") showToast(`${invited.value.count} 人を招待しました`);

// 招待から開いたときは、起動の値に部屋が入っている
const launched = await GRush.launch.get();
if (launched.ok && launched.value.invite) {
  const joined = await GRush.net.join(launched.value.invite);
  if (!joined.ok) showMessage("部屋に入れませんでした"); // 招いた人が抜けた・満員・期限切れ
}
```

- `invite()` は引数を取らない。GameRush が相互フォローの相手を選ぶシートを出し、今入っている部屋へ招く。ゲームは部屋も相手も選べず、受け取るのは送った人数（`count`）だけ
- `status` は1人以上へ送ったら `"sent"`、送らずに閉じたら `"cancelled"`（`count` は 0）。選べるのは部屋の空いた席の数と 30 人の小さいほうまで
- 部屋に居なければ `unavailable`、ゲストなら `signInRequired`。5 秒に 1 回より多く呼ぶと `rateLimited`。シートを出せない面（埋め込みなど）と古い GameRush（`protocolVersion` 13 未満）と GameRush の外では `unsupported`
- GameRush が招待を送れなかったとき（GameRush のサーバの招待の上限・空いた席の不足・部屋を出たなど）は、シートの中に理由が出る。ゲームへエラーは返らず、閉じると `"cancelled"`
- シートを出している間もゲームは止まらず、部屋の相手との対戦は続く。結果はシートを閉じたときに返る
- シートを出せないときは、出さずにすぐ `"cancelled"` が返る。ゲームのスライドが前面にないとき・プレイヤーが別の画面（閲覧など）を見ているとき、送らずに閉じたスライドで閉じてから 60 秒の間がそう
- 招かれた人が通知から開くと、そのスライドの `GRush.launch` の `invite` に `{ mode, roomCode }` が入る。そのまま `join` に渡すと招いた人の部屋へ入る。招待の `mode` と `roomCode` の `join` は招待の部屋にだけ入り、招いた人が部屋を出た・満員・招待の期限（15 分）が切れたときは、新しい部屋を作らずに `unavailable`
- 招待の部屋への `join` は `maxPeers`・`topology` を見ず、部屋の定員と形で入る
- 招待で一度部屋に入った後の `join`（部屋の寿命や切断の後の入り直し）は招待の `join` にならず、部屋コードを渡した普通の `join` になる。別のゲームへスワイプしてから戻った後の `join` も同じ

#### 部屋の相手をフォローできるようにする

```js
// プレイヤー一覧やリザルト画面の「フォロー」ボタンから
const peer = GRush.net.room?.peers.find((p) => p.index === selectedIndex);
if (peer) await GRush.net.openPeerProfile(peer.pseudoId); // { status: "closed" }
```

- `openPeerProfile(pseudoId)` に部屋の `peers` の `pseudoId` を渡すと、GameRush がその相手のプロフィールのシートを出し、プレイヤーはその場でフォローできる。シートは GameRush が描き、相手の名前・ハンドル・フォローの関係はゲームへ渡らない
- 開けるのは、今の部屋に居る相手と、最近 30 分以内に同じ部屋に居た相手（新しい順に 32 人まで）。部屋を出た後のリザルト画面からも開ける。自分と、この範囲に入らない相手は `unavailable`
- 結果はプレイヤーがシートを閉じると返り、いつも `{ status: "closed" }`。フォロー・ブロック・通報をしたか、相手のプロフィールを出せたか（相手がゲストか、プロフィールをゲームに見せない設定か）は返らない
- 疑似 ID の形でない値は `invalidParams`、ゲストなら `signInRequired`。3 秒に 1 回より多く呼ぶと（続けて 2 回までは通る）`rateLimited`。シートを出せない面（埋め込みなど）と古い GameRush（`protocolVersion` 18 未満）と GameRush の外では `unsupported`
- シートを出せないときは、出さずにすぐ `"closed"` が返る。ゲームのスライドが前面にないとき・プレイヤーが別の画面（閲覧など）を見ているとき、シートを閉じた（時間切れと前面の替わりを含む）スライドで、閉じてから 15 秒の間がそう
- シートを出している間もゲームは止まらず、部屋の相手との対戦は続く

#### 入る前に待っている人の数を見る

```js
// ポータルの案内を出している間だけ、10 秒ごとに読む
const lobby = await GRush.net.lobby([
  { mode: "duel", maxPeers: 2 },
  { mode: "squad", maxPeers: 6 },
]);
if (lobby.ok) {
  for (const { mode, openRooms, waitingPeers } of lobby.value) {
    showPortal(mode, waitingPeers > 0 ? `待機中 ${waitingPeers} 人` : "CPU 戦がおすすめ");
  }
} else if (lobby.code === "unsupported") {
  hidePortalCounts(); // 数を読めない GameRush では表示を隠す
}
```

- 部屋に入らずに、mode と部屋の設定ごとに、人が待っていて席の空いている部屋の数（`openRooms`）と、そこで待っている人の数（`waitingPeers`）を読む。結果は渡した順で、1 回に 4 件まで。mode と設定の読み方は `join` と同じで、省略すると `"default"` の 8 人の `mesh`
- 数えるのは、`roomCode` を渡さない `join` が今入りうる部屋だけで、`openRooms` は 8 で頭打ちになる。`roomCode` で作った部屋・不在（ゲームを見せていない）の人しか居ない部屋・満員の部屋は数えず、不在の人は `waitingPeers` に入れない。フレンド優先とブロックは数に表れない。数え方の詳細は [SDK ガイドのマルチプレイ](https://gamerush.jp/sdk#multiplayer)
- 数は最長 5 秒前の値。返るのは数だけで、部屋コードや相手の情報は返らない。今いる部屋は替わらず、部屋も作らない
- `queries` の形の誤りは `invalidParams`。5 秒に 1 回より多く呼ぶと（続けて 3 回までは通る）`rateLimited`。マルチプレイを使えない面と閲覧中のプレビューでは `unavailable`、古い GameRush（`protocolVersion` 22 未満）と GameRush の外では `unsupported`。`protocolVersion` が 22 以上でも、GameRush のアプリ側が古いと `unsupported` が返るので、結果で見分ける

## ローカルでの動作確認

`localhost`・`127.0.0.1`・`[::1]`・`file://` では `GRush.backend` が `"mock"` になる（ESM 版は `file://` だとブラウザが読み込みを拒むので、ローカルサーバから開く）。GameRush 上では `"web"`、それ以外のサイトでは `"none"`。`GRush.configure({ backend: "mock" })` で強制もできる。

```js
if (GRush.backend === "mock") {
  GRush.mock.defineLeaderboard("score", { sort: "desc", minValue: 0, maxValue: 100000 });
  GRush.mock.addRival("score", "Rival", 900);
  GRush.mock.config.signedIn = true;
  GRush.mock.config.grantProfileConsent = false;
  GRush.mock.config.unreliableDropRate = 0.1;
  GRush.mock.config.shareStatus = "cancelled";

  const bot = GRush.mock.addPeer("Sparring Partner");
  bot.on("message", (message) => bot.send(message.payload));
}
```

`GRush.mock.raiseRoomError(code, message)` は、自分がいる部屋に `error` を届ける（本番と同じく非同期で、部屋は閉じない）。部屋にいなければ `false` を返す。

モックの `join` は GameRush と同じく、`mode`（英数字と `._:-` の1〜32文字）か `roomCode`（英数字の4〜12文字）の形が違うか、`maxPeers`・`topology` が上の規則に合わないか、`targetRoomSize` が 1〜定員の整数でなければ `invalidParams` で失敗する。部屋の人数の上限は、`join` の定員と `GRush.mock.config.maxPeers`（既定 100）の小さいほうで、部屋がその人数で埋まっていれば `unavailable` で失敗する。満員を試すときは `config.maxPeers` を小さくする。`addPeer` で作った相手は、最初の `join` の前なら、その `join` の定員と形の部屋に入る。`hub` の部屋では、ホスト以外の送信を GameRush と同じ宛先に限り、自分の送信がほかの宛先なら `error`（`"targetNotAllowed"`）を届ける（`addPeer` で作った相手の送信は黙って捨てる）。50ms ごとの束ねは再現せず、送信はすぐ届く。`hostSelection` は受け取るが、ホストはいつも番号の最も小さい参加者。`preferFriends` は真偽値かだけを確かめ、通常の振り分けで入る。

モックの部屋は1つなので、`roomCode` を渡さない `join` は次のように働く。今の部屋と定員か形が違うとき、今の部屋が `roomCode` を渡した `join` で作った部屋のとき（GameRush の自動の振り分けは、部屋コードで作った部屋を空きがあっても選ばない）、今の部屋の人数が `targetRoomSize`（部屋の人数の上限のほうが小さければその上限）以上のときは、`addPeer` で作った相手を外して `MOCKROOM2`、`MOCKROOM3` … の新しい部屋で始める。それ以外は今の部屋へ入る。`roomCode` を渡した `join` は、定員か形が今の部屋と違えば、`roomCode` が今の部屋の部屋コードなら `invalidParams`、ほかの部屋コードなら `addPeer` で作った相手を外して新しい部屋で始める。定員と形が同じなら、違う `roomCode` でも今の部屋へ入り、`addPeer` の相手も残る（GameRush では、違う部屋コードの部屋は相手の居ない別の部屋）。今の部屋と違う `roomCode` で入った部屋は、`roomCode` で作った部屋として扱う。外された相手の `send` はどこへも届かない。部屋数の上限は無いので、GameRush で新しい部屋を作れないときの振り分けは再現しない。

モックは実サーバと同じ縛り（宣言していない key への投稿・値域外・int の枠への小数・公開プレイヤー状態の 4KB と base64 らしい文字列・公開プレイヤー状態とクラウドへ保存するクラウドセーブの、3000 段を超える入れ子と対になっていないサロゲートと NUL（U+0000）・ランキングの metadata の同じ誤りと、対になっていないサロゲートか NUL を含む operationId・ゲストのクラウドセーブと通報・部屋コードの形式）で弾く。有効プレイ 10 秒未満の投稿と投稿頻度の上限は再現しない。`signedIn: false` のとき `fallback: "local"` 付きのクラウドセーブは、モックの中の端末の保存先に読み書きし（`reset()` で消える）、`signedIn` を `true` に戻すとクラウドへ書けるようになる。共有は確認シートを出さず、`shareStatus`（既定 `"opened"`）をそのまま返す。`launchParams` は GameRush と同じ制限で確かめ、合わなければ `invalidParams`。本文と画像の検査はしないので、弾かれる本文は GameRush 上で確かめる。

アナリティクスのモックは、GameRush と同じ検査をして、通ったイベントを1件ずつコンソールに出し、直近の 200 件を `GRush.mock.analyticsEvents()` で返す（`reset()` で空になる）。弾いたイベントは、GameRush と同じく理由ごとに1回だけコンソールに警告する（`reset()` でまた出る）。どこへも送らない。遊び始めるまでの 30 件の溜め・本体の上限・同じステップを最初の1回だけ残す扱い・セッションあたりの上限は再現しないので、モックでは `true` の分がすべて記録に残る。モックが名乗る `protocolVersion` は 24。

相手探し・受信箱・交換所のモックは、`GRush.mock.rivals` の 3 人の相手を持つ。相手はそれぞれ rating 付きの公開プレイヤー状態を持ち、届いたメッセージを同じ `kind` と `payload` で送り返す。はじめと `reset()` の後は、最初の相手からのメッセージ1通と、相手の受付中の出品を2件持つ。payload・offer・want・give の形、`operationId` での冪等、受付中の出品の上限、受諾の `outcome`、`pending` と `ack` は GameRush と同じ規則で動く。通報を承諾すると（`confirmInboxReport` / `confirmTradeReport`、既定 `true`）相手をブロックし、その相手のメッセージと出品は見えなくなる。

```js
const [rival] = GRush.mock.rivals;
GRush.mock.receiveInbox(rival, "battleResult", { stage: 3, win: false });
const listing = GRush.mock.offerTrade(rival, { item: "bow" }, { item: "gem" }, { toSelf: true });
const created = await GRush.trade.create({ offer: { item: "sword" }, want: { item: "gem" }, operationId: "op-1" });
GRush.mock.acceptTrade(created.value.id, { item: "gem" }); // 相手が受けて、自分の pending に receiveGive が載る
GRush.mock.expireTrade(listing.id);
GRush.mock.definePlayerState("custom-rival", { level: 3 }, { rating: 1300 });
GRush.mock.previewPlayerState("custom-rival", { level: 3 }, { rating: 1300 });
```

アイテムの販売のモックは、決済を飛ばす。`GRush.mock.config.shopProducts`（既定は空）に置いた商品を `products()` が返し、`purchase(sku)` は iOS のアプリと同じく、すぐ付与を `pending` に積んで `purchased` と渡した `sku` を返す。価格（`priceJpy`）は GameRush で付けられる価格（`GRush.SHOP_PRICES_JPY`。50・80・100・120・200・300・500・1000・2000・3000・5000 円）から選び、ほかの価格の商品は外す。50・80・200 円は v0.35.0 から（それより前のモックはこれらの価格の商品も外す）。TypeScript では型 `GRushShopPriceJpy` がほかの価格を弾く。商品の `type` は `"permanent"`・`"consumable"`・`"lottery"`（抽選。下記）のどれかで、省くと `"permanent"`（ほかの値の商品は外す）。持っている買い切りの sku は `alreadyOwned`。消費の sku は何度でも買え、そのたびに付与を積み、`owned()` には入らない。一覧に無い sku は `invalidParams`、`signedIn: false` では `signInRequired`。`config.shopPurchaseStatus`（既定 `"purchased"`）を `"cancelled"` にすると付与せずに `cancelled` を、`"pending"` にすると付与せずに `pending`（承認の待ち）を返す。`"redirecting"` は非推奨で、GameRush はこの値を返さない（モックは付与を積んで `redirecting` を返し、`onPending` の `handler` を呼ぶ）。`config.shopEnabled = false` で Android のアプリ・LINE と同じく `enabled: false` の空を返す（`purchase` も同じく `unsupported`）。`pending` は GameRush と同じく 1 回に最大 100 件を返す。呼び出しの間隔の上限は再現しない。付与は `reset()` で消える。

抽選は `type: "lottery"` の商品で、GameRush の Studio で登録するときと同じく、中身と確率を `odds: [{ sku, weightBp }]`（`weightBp` はベーシスポイント。1 = 0.01%、合計 10000、2〜30 件の別々の sku）、かぶりの扱いを `duplicatePolicy`（`"fallback"` か `"stack"`）、`"fallback"` のときの代わりを `fallbackSku` で書く。中身と `fallbackSku` は同じ `shopProducts` の商品で、中身は買い切りか消費、`fallbackSku` は消費の商品。合わない抽選は外す。`products()` は GameRush と同じく `odds` を名前と `percent` で返す。`purchase` は確率どおりに 1 つを引いて付与し、`"purchased"` では `sku`・`drawnSku`・`fallback` を返す。`config.shopLotteryDraw` に中身の sku を入れると、確率によらずそれを当てる（かぶりの扱いを試すとき）。

多連は、抽選の商品に `multi: { count, priceJpy }` で書く。`count` は 2〜11 の整数、`priceJpy` は多連の 1 回の購入の価格（`GRush.SHOP_PRICES_JPY` から選ぶ）で、単発の価格 × `count` を超えない。合わない設定の抽選は外す。`products()` はその抽選を `multi` 付きで返し、`purchaseMulti(sku)` は `count` 回を確率どおりに引いて、1 回ごとに付与を `pending` に積み、`draws` を返す。1 回引くたびに付与するので、同じ多連の中で同じ買い切りが 2 度当たると、2 度目はかぶりの扱いになる。`config.shopLotteryDraw` を配列にすると、1 回目・2 回目…に当てるアイテムを順に決められる（配列に無い回は確率どおりに引く。sku を 1 つ入れると、どの回もそれを当てる）。`multi` の無い抽選と抽選でない商品は `unavailable`。`config.shopPurchaseStatus` の `"cancelled"` と `"pending"` は `purchaseMulti` にも効く（`"redirecting"` は効かず、`purchased` を返す）。

```js
GRush.mock.config.shopProducts = [
  { sku: "stage.extra", name: "追加ステージ", priceJpy: 300 }, // type を省くと permanent
  { sku: "potion.heal", name: "回復薬", priceJpy: 120, type: "consumable" },
  {
    sku: "box",
    name: "ふくびき",
    priceJpy: 120,
    type: "lottery",
    odds: [
      { sku: "stage.extra", weightBp: 1000 }, // 10%
      { sku: "potion.heal", weightBp: 9000 }, // 90%
    ],
    duplicatePolicy: "fallback",
    fallbackSku: "potion.heal",
    multi: { count: 10, priceJpy: 1000 }, // 10 連を 1000 円で
  },
];
await GRush.shop.purchase("potion.heal"); // { status: "purchased", sku: "potion.heal" } を返し、pending に載る
await GRush.shop.purchase("potion.heal"); // 消費なので、もう 1 件積む

GRush.mock.config.shopLotteryDraw = "stage.extra";
await GRush.shop.purchase("box"); // { status: "purchased", sku: "stage.extra", drawnSku: "stage.extra", fallback: false }
await GRush.shop.purchase("box"); // 持っているので { status: "purchased", sku: "potion.heal", drawnSku: "stage.extra", fallback: true }

GRush.mock.config.shopLotteryDraw = ["potion.heal", "stage.extra"]; // 1 回目と 2 回目。残りは確率どおり
const multi = await GRush.shop.purchaseMulti("box"); // 10 回引いて、付与を 10 件 pending に積む
// multi.value.draws[1] は { sku: "potion.heal", drawnSku: "stage.extra", fallback: true }
```

トロフィーのモックは、`GRush.mock.config.achievements`（既定は空）に置いたトロフィーと、`grush.json` で宣言したトロフィー（下の「grush.json をモックで使う」）を、GameRush で定めたトロフィーに見立てる。`key` のほかは省け、`title` は省くと `key`、`icon` は `"trophy"`、`hidden` は `false`。`key` の形が合わないものと、前のものと同じ `key` のものは外す。`list()` は `config.achievements` の順に、続けて `grush.json` で足したトロフィーを返し、`unlock(key)` は GameRush と同じ順で、形の合わない `key` を `invalidParams`、`signedIn: false` を `signInRequired`、置いていない `key` を `achievementNotFound` で断る。初めての獲得だけ `newlyUnlocked` が `true` で、モックは獲得した時刻を持つ（`reset()` で消える）。`signedIn: false` の `list()` は、どれも `unlocked` が `false`。獲得していない隠しトロフィーは `title` と `description` が `null`。トーストは出さず、呼び出しの間隔の上限と、プレイ中でない間の `unavailable` は再現しない。

```js
GRush.mock.config.achievements = [
  { key: "first_clear", title: "はじめてのクリア", description: "ステージ 1 をクリアする", icon: "flag" },
  { key: "secret_room", title: "隠し部屋", hidden: true },
];
await GRush.achievements.unlock("first_clear"); // { newlyUnlocked: true, achievement: { key: "first_clear", unlocked: true, ... } }
await GRush.achievements.unlock("first_clear"); // 獲得済みなので { newlyUnlocked: false, ... }
await GRush.achievements.list(); // secret_room は獲得するまで title と description が null
```

ログインボーナスのモックは、`GRush.mock.config.rewards`（既定は空）に置いたものを、Studio で定めたログインボーナスに見立てる。`period` は `"daily"`・`"weekly"`・`"monthly"`・`"once"`、`resetHour` は期間が切り替わる時刻の時（0〜23 の整数）で、省くと 0。GameRush で作れないもの（形が合わないもの、前のものと同じ `key` のもの、10 件を超えた分）は外す。`claim` と `getStatus` は GameRush と同じ順で、形の合わない `key` と `operationId` を `invalidParams`、`signedIn: false` を `signInRequired`、置いていない `key` を `rewardNotFound` で断る。期間は端末の時計と端末の地域で数えるので、次の期間は端末の時計を進めて試せる（GameRush では、端末の時計を進めても変わらない）。受け取りの記録はページを読み直すか `reset()` で消え、`GRush.mock.resetReward(key)` で 1 つだけ消せる（Studio の「自分の受け取りを消す」に当たり、記録が無ければ `false`）。呼び出しの間隔の上限と、プレイ中でない間の `unavailable` は再現しない。

```js
GRush.mock.config.rewards = [
  { key: "daily-bonus", period: "daily", resetHour: 5 }, // 毎日 5 時に切り替え
  { key: "welcome", period: "once" }, // 一度だけ
];
await GRush.rewards.claim("daily-bonus", { operationId: "op-1" }); // { status: "claimed", count: 1, streak: 1, ... }
await GRush.rewards.claim("daily-bonus", { operationId: "op-1" }); // 同じ ID の呼び直しなので、もう一度 "claimed"
await GRush.rewards.claim("daily-bonus", { operationId: "op-2" }); // 受け取り済みなので "alreadyClaimed"
GRush.mock.resetReward("daily-bonus"); // もう一度受け取れる
```

A/B テストのモックは、`GRush.mock.config.experiments`（既定は空）に置いたものを、Studio で始めた A/B テストに見立てる。`variants` は 2〜4 個の `{ key, percent }` で、`percent` は 1 以上の整数、合計は 100。GameRush で作れないもの（形が合わないもの、前のものと同じ `key` のもの、20 件を超えた分）は外す。割り当てた変種はページを読み直しても変わらず、`reset()` で引き直す。`variant` を書くと、いつもその変種を返す（Studio の「自分に出す変種」に当たり、`active` は `false`）。呼び出しの間隔の上限・下書き・終了・対象の限定は再現しない。

```js
GRush.mock.config.experiments = [
  {
    key: "onboarding",
    variants: [
      { key: "control", percent: 50 },
      { key: "short", percent: 50 },
    ],
    variant: "short", // 省くと割合で決まる
  },
];
await GRush.experiments.getVariant("onboarding"); // { key: "onboarding", variant: "short", active: false }
```

`GRush.mock.setPreview(active)` は、閲覧中のプレビューを始める（`true`）・終える（`false`）。`GRush.preview.isActive()` が変わり、`GRush.preview.onChange` の `handler` を呼ぶ。同じ値なら何もしない。`reset()` で `false` に戻る。GameRush はプレビューの間、スコアの送信や受信箱の送信などを断り（断る呼び出しの一覧は上の「閲覧中のプレビュー」）、アナリティクスのイベントを送らないが、モックはどれも通す。

`GRush.mock.previewPlayerState(pseudoId, payload, { revision, rating })` は、`GRush.playerState.onPreview` の `handler` に確認用の表示の状態を渡す。渡すのは呼び出しの後（非同期）で、`handler` が無ければ次に登録したときに渡す。`revision` は省略すると 1、`rating` は省略すると `null`。形が合わなければ何もせず `false` を返す。

フレンドの招待のモックはシートを出さず、相手も持たない。`invite()` は、部屋に居なければ `unavailable`、`signedIn: false` なら `signInRequired` を返し、ほかは `GRush.mock.config.inviteCount`（既定 1）人へ送ったことにして `sent` を返す。人数は部屋の空いた席の数と 30 の小さいほうまでに絞り、0 になれば `cancelled`。`config.inviteStatus = "cancelled"` で送らずに閉じたことにする。招待から開いたときは `config.launchInvite` に `{ mode, roomCode }` を入れると、`launch` の `invite` に載る（形が `join` の規則に合わなければ `null`）。モックは招待の `join` を再現しない。`launchInvite` の部屋へ `join` すると、GameRush と違い、招いた人の居ない新しい部屋になる。

部屋の相手のプロフィールのモックはシートを出さない。`openPeerProfile(pseudoId)` は、空でない文字列でなければ `invalidParams`、`signedIn: false` なら `signInRequired`、ゲームと同じ部屋に居たことの無い相手（`GRush.mock.addPeer` の相手のうち、ゲームが部屋に居る間に居なかった相手）と自分は `unavailable` を返し、ほかは `{ status: "closed" }` を返す。モックは同じ部屋に居た相手を `GRush.mock.reset()` まで覚え、GameRush のような時間（30 分）と 32 人の区切りを持たない。モックの相手の疑似 ID（`mock-peer-1` など）は GameRush の疑似 ID の形ではないので、GameRush ではそのまま通らない。

待っている人の数のモックは、ほかのプレイヤーの部屋を持たない。`lobby(queries)` は `GRush.mock.config.lobby` に mode ごとに置いた `{ openRooms, waitingPeers }` を返し、置いていない mode は 0 と 0（既定は空）。部屋の設定によらず同じ数を返す。`queries` は GameRush と同じ規則で確かめる。

```js
GRush.mock.config.launchInvite = { mode: "duel", roomCode: "ABCD23" };
const launched = await GRush.launch.get(); // launched.value.invite は { mode: "duel", roomCode: "ABCD23" }
```

**`unreliableDropRate` は既定 0 だが、出荷前に必ず 0 より大きくして試すこと。** パケットが落ちる前提で書けているかを確かめられる場所はここだけになる。

### grush.json をモックで使う

ランキングとトロフィーの定義をビルドの最上位（`index.html` の隣）の `grush.json` に書いておくと、モックは最初のランキングかトロフィーの呼び出しの前にページと同じフォルダの `grush.json` を読み、その枠とトロフィーを宣言する。アップロードと手元の確認で同じファイルを使える。書式は [SDK ガイドのランキング](https://gamerush.jp/sdk#leaderboards) と [トロフィー](https://gamerush.jp/sdk#achievements)。

- 読むのは `http://localhost` などのローカルサーバから開いたときだけ。`file://` では読まないので、`GRush.mock.loadManifest(manifest)` に中身（オブジェクトか JSON の文字列）を渡す。`loadManifest` は宣言したランキングとトロフィーの key を、`loadLeaderboards` はランキングの key だけを返す
- ファイルが無いときと、3 秒以内に読めないときは何もしない。書式の誤りはアップロードと同じ文言でコンソールに警告し、その中身は使わない。`loadManifest` と `loadLeaderboards` は誤りを `invalidParams` で返す
- 自動で読むときは、同じ key を `defineLeaderboard` か `config.achievements` で置いてあればそちらを使う。`loadManifest` に渡した定義は、それらを置き換える。`loadManifest` か `loadLeaderboards` を呼んだら、自動では読まない
- トロフィーの宣言は足していく。後から同じ key を宣言すると定義が置き換わり、前に宣言して今回書かなかったトロフィーは残る（GameRush も `grush.json` に無いトロフィーを消さない）
- トロフィーの文言は、モックの言語（`config.locale`）、日本語、英語、GameRush の言語の並びの順で、書いてある最初の言語を選ぶ
- 報酬の画像は、パスの形だけを確かめる。画像の中身と大きさはアップロードで確かめる。名前の右のバッジ（`tag`）の文言は、アップロードと同じ規則で確かめる（v0.33.0 から。v0.32.0 と v0.32.1 のモックは `label` を知らない項目として断り、その `grush.json` のランキングとトロフィーの宣言をどれも使わない）。コメント欄のスタンプ（`stamp`）の報酬は v0.34.0 から読む（v0.32.0 から v0.33.1 は知らない種類として断り、同じく宣言をどれも使わない）
- 先に `addRival` で足した相手は、`grush.json` の定義の枠へ引き継ぐ
- `enabled: false` の枠は一覧に出ず、投稿と取得は宣言していない key と同じく `invalidParams` になる。grush.json で `minValue` / `maxValue` を書かなかった枠は、GameRush と同じく投稿を受けない
- `period` が `daily` / `weekly` / `monthly` の枠は、GameRush と同じ期間キー（UTC）を返し、期間が変わると空からやり直す
- `reset()` の後は、次のランキングの呼び出しで `grush.json` を読み直す

## CLI でアップロード

ターミナルから GameRush へビルドを上げ、イベントカードを投稿する `grush` コマンドが付いている。Node.js 20 以上で動き、依存は無い。npm には出していないので、GitHub から直接実行する（`-p` の後は版のタグでもよい）。

```bash
npx -p github:gamerush-jp/grush-sdk-js grush login
npx -p github:gamerush-jp/grush-sdk-js grush upload ./dist --game <ゲーム ID>
```

このリポジトリを submodule で入れているなら `node vendor/grush-sdk-js/bin/grush.mjs …` でも同じ。

| コマンド | 内容 |
|---|---|
| `grush login [--cards] [--origin URL]` | 既定のブラウザで GameRush の承認画面を開き、承認するとトークンを保存する。開かないときは表示された URL を開く。5 分で時間切れ。`--cards` でイベントカードの投稿の権限も求める |
| `grush upload <フォルダ\|zip> --game <ゲーム ID>` | 既存のゲームへビルドを上げる。ゲーム ID は Studio のゲームの URL の末尾 |
| `grush upload <フォルダ\|zip> --new <タイトル> [--yes]` | ゲームを `private` で作ってからビルドを上げる。作る前に、利用規約への同意と素材の権利の確認を聞く（CI など対話できないところでは、確認した上で `--yes` を付ける） |
| `grush upload … --no-publish` | 上げるだけにして、公開しない（下の「上げてから公開する」） |
| `grush publish <ゲーム ID> [ビルド ID] [--wait-after-approval]` | 上げてあるビルドを公開する。ビルド ID を省くと一番新しいビルド（下の「上げてから公開する」） |
| `grush card post --game <ゲーム ID> --title <タイトル> (--body <本文> \| --body-file <ファイル>) [--image <画像>] [--kind update\|event\|news] [--starts-at 日時] [--ends-at 日時] [--publish-at 日時] [--notify]` | ゲームの概要にイベントカードを投稿する（下の「イベントカードを投稿する」） |
| `grush card image --game <ゲーム ID> --card <カード ID> --image <画像>` | 投稿してあるカードに画像を付ける。あれば差し替える |
| `grush whoami`（`status`） | 使うトークンの接続先・権限・期限 |
| `grush logout` | 保存したトークンを消す |
| `grush agents [フォルダ]` | AI エージェント向けの文書をプロジェクトへ入れる（下の「AI エージェント向けの文書」） |
| `grush update [フォルダ] [--yes] [--to vX.Y.Z] [--dry-run]` | プロジェクトの GameRush SDK を最新のリリースへ上げる（下の「SDK を上げる」） |

- ログインで求める権限は Unity の Editor 拡張と同じ（`games:read`・`games:create`・`builds:write`・`leaderboards:read`・`leaderboards:write`）。`--cards` を付けると、イベントカードの投稿（`event-cards:write`）も求める。トークンの期限は 90 日で、切れたら `grush login` し直す
- トークンは `%APPDATA%\GameRush\cli-token.json` / `~/Library/Application Support/GameRush/cli-token.json` / `$XDG_CONFIG_HOME/gamerush/cli-token.json`（無ければ `~/.config/gamerush/`）に、本人だけが読める権限で置く。本人だけに絞れないときは保存しない
- `grush logout` は手元のファイルを消すだけで、トークンは期限まで有効なまま。もう使わないなら Studio の **API トークン** から失効させる
- 環境変数 `GRUSH_TOKEN` に Studio で発行した API トークン（`grush_pat_…`）を入れると、保存したトークンの代わりにそれを使う。CI はこちらを使う。`GRUSH_ORIGIN` で接続先を変えられる
- フォルダの中身をそのまま上げる。zip の中身が1つのフォルダに入っていて、剥がすと一番上に `index.html` が来るとき（と Godot の書き出しになるとき）は、Studio と同じくそのフォルダを剥がす。`__MACOSX` と `.DS_Store`、ソースマップ（`.js.map` / `.css.map`）、圧縮した HTML は除く。パスワード付きの zip と ZIP64、ファイル名を UTF-8 として読めない zip（Shift_JIS など）は読めない。ファイル名で断られたら、zip にせずフォルダのまま指定する
- 上げる前に、GameRush と同じ規則（合計 100MB・2000 ファイル・使える拡張子・パス・入口の `index.html`）で手元を検査する。パスに `?` `#` `%` `<` `>` `:` と制御文字は使えず、1つのパスは UTF-8 で 512 バイトまで
- 一番上の `grush.json` はビルドと一緒に上がり、ランキングとトロフィーの定義として反映される（書式は SDK ガイドのランキングとトロフィー）。反映できなかったトロフィーは、key と理由を表示する
- Unity と Godot のビルドを GameRush のプレイヤーで起動させるには、Unity の Editor 拡張か Studio から上げる。CLI は `index.html` をそのまま使う
- 公開範囲（公開・限定公開・非公開）の変更と、非公開のゲームの公開の申請は Studio で行う
- `grush upload`・`grush publish`・`grush card`・`grush agents`・`grush whoami`・`grush update` は、grush と使っている SDK が最新のリリースより古ければ、標準エラー出力に 1 行のお知らせを出す（コマンドは止めない）。SDK の版は、`upload` ではビルドの JavaScript に残る SDK の注記から、`agents` ではプロジェクトから読む。Unity と Godot の書き出しには SDK の版が残らないので、ビルドでは見ない。調べた最新の版はトークンと同じフォルダの `version-check.json` に 24 時間控え、調べられないときは何も出さない。環境変数 `GRUSH_NO_UPDATE_CHECK=1` で止められる

### 上げてから公開する

`grush upload` は、上げたビルドをそのままゲームの最新のビルドにする（公開中のゲームでは審査に出る）。`--no-publish` を付けると上げるだけになり、Studio で試遊してから `grush publish` で公開できる。接続先の GameRush が `--no-publish` に対応していなければ、ファイルを送る前に止まる。

```bash
grush upload ./dist --game <ゲーム ID> --no-publish
grush publish <ゲーム ID> <ビルド ID>
```

- 公開中のゲームでは、審査を通っていないビルドは審査に出て、承認されると切り替わる。`--wait-after-approval` を付けると、承認の後にもう一度 `grush publish` を実行するまで切り替わらない。前に審査を通ったビルドは、すぐに切り替わる（`--wait-after-approval` を付けても同じ）
- 限定公開のゲームではすぐ切り替わる。非公開のゲームでは、試遊で開くビルドが切り替わる
- 非公開のゲームでも、公開を申請していれば審査に出て、承認されるとゲームが公開になる。このときは `--wait-after-approval` を付けても待たない
- 一番新しいビルドがもう公開されているか、審査に出ているか、差し戻されているときは、ビルド ID を省くと何も変えずに知らせる。選べるのは、新しいほうから 50 件と、使っているビルドだけ
- トークンの権限 `builds:write` と `games:read` が要る（`grush.json` を含むビルドでは `leaderboards:write` も）
- 公開していないビルドも、新しいビルドが増えて日数が過ぎると消える

### イベントカードを投稿する

`grush card post` は、Studio のゲームの「イベントカード」と同じカードを投稿する。リリースの CI で、ビルドを上げた後にアップデートのお知らせを出すのに使える。

```bash
grush upload ./dist --game <ゲーム ID>
grush card post --game <ゲーム ID> --title "Ver 1.2 を公開しました" --body-file release-notes.txt --image card.png --notify
```

- `--kind` は `update`（アップデート。既定）・`event`（イベント）・`news`（お知らせ）。`--starts-at` と `--ends-at`（ISO 8601 の日時。どちらも任意）は `event` のときだけ
- タイトルは 60 文字、本文は 2000 文字まで。`--body-file` は UTF-8 で読み、末尾の改行を落とす
- `--image` で画像を1枚付けられる。JPEG・PNG・WebP・GIF の 2MB まで、縦横 4096px まで。大きさ・形式・縦横は投稿の前に手元で確かめる。画像はカードを投稿した後に送るので、画像だけ付けられなかったときは、`card post` を流し直さずに、表示されたカード ID で `grush card image --game <ゲーム ID> --card <カード ID> --image <画像>` を実行する。投稿してあるカードの画像も、同じコマンドで付けるか差し替えられる
- `--notify` を付けると、ゲームをお気に入りに登録している人へ通知する。通知できるのは一覧か限定公開で遊べるゲームだけで、ゲームごとに 24 時間に 1 回まで（予約した通知も数える）。通知できないときは、カードも投稿しない
- `--publish-at` に時差の付いた日時（例: `2027-04-01T18:00:00+09:00`）を渡すと、カードはその日時に公開される。それまではゲームの概要に出ず、`--notify` の通知も公開の後に届く。公開の日時に、ゲームが一覧か限定公開で遊べる状態でなければ、通知は届かない。予約できるのは 1 年先まで。投稿の前に接続先が予約に対応しているかを確かめるので、トークンの権限 `games:read` も要る（`grush login --cards` のトークンは持っている）
- カードの投稿は、失敗しても送り直さない（同じカードを2枚作らないため）。接続が切れたときやサーバの失敗では、カードができたか分からないので、流し直す前に Studio で確かめる
- トークンの権限 `event-cards:write` が要る。手元では `grush login --cards` でログインする。CI の `GRUSH_TOKEN` は、Studio の **API トークン** で `event-cards:write`（`--publish-at` を使うなら `games:read` も）を選んで発行する
- 文面の編集・予約の変更と取り消し・カードの削除・画像を外すことは Studio で行う

## SDK を上げる

```bash
npx -p github:gamerush-jp/grush-sdk-js grush update
```

今のフォルダ（引数で別のフォルダも指せる）から GameRush の SDK を探し、同じ SDK のリポジトリの最新のリリース（`--to vX.Y.Z` でほかの版）へ上げる。書き換える前に、ファイルごとに今の版と上げた後の版を並べて確認を求める。対話できないところでは、確かめた上で `--yes` を付ける。`--dry-run` は予定を出すだけで書き換えない。

| SDK | 見つけ方 | 上げ方 |
|---|---|---|
| Unity | `Packages/manifest.json` の `cc.gamerush.sdk` が `https://github.com/gamerush-jp/grush-sdk-unity.git#vX.Y.Z` | URL のタグだけを書き換える（字下げと改行はそのまま）。Unity でプロジェクトを開くと Package Manager が新しい版を取り込む |
| Godot | `addons/grush_sdk/plugin.cfg` の `version` | リリースの `addons/grush_sdk/`（と、プロジェクトにあれば `addons/grush_sdk_build/`）とフォルダごと入れ替える。Godot が作る `.uid` と `.import` は引き継ぐ |
| JavaScript | 先頭に `GameRush SDK for JavaScript vX.Y.Z` の注記がある `grush-sdk.js` / `grush-sdk.mjs` と、同じフォルダの `grush-sdk.d.ts`（ほかの名前のファイルは、注記があってもバンドルとみなして入れ替えない）。`.html` / `.js` の jsDelivr の URL | ファイルをリリースのものと入れ替え、jsDelivr の URL の版を書き換える |

- `node_modules/`、`.` で始まるフォルダ、Unity の `Library/` などの生成物、`build/`・`dist/`・`Build/` などの書き出し先は見ない
- 書き換える前の中身はプロジェクトの `.grush-backup-…/` に退避する。途中で失敗したら書き換えたものを元に戻し、退避先を残す。Godot のアドオンの入れ替えで、新しい版に無いファイル（自分で足したファイルなど）は予定に並べ、入れ替えた後も退避先に残す
- Unity でローカルのフォルダや `Packages/` の下に置いて入れている SDK、git のタグ以外で入れている SDK、シンボリックリンクの `addons/grush_sdk`、submodule などで入れた grush-sdk-js は書き換えず、上げ方を表示する
- `.gamerush/` があれば、上げた SDK の版の文書で入れ直す
- Unity・Godot・JavaScript の SDK は版の番号が別々なので、`--to` は SDK が 1 種類のプロジェクトでだけ使える
- GitHub の API を認証なしで呼ぶ回数には制限がある。足りないときは環境変数 `GITHUB_TOKEN` を設定する

## AI エージェント向けの文書

`agents/` に、AI エージェント（Claude Code・Codex など）が読むための GameRush の文書を同梱している。中身は [開発者向けページ](https://gamerush.jp/developers) と同じで、守ることと文書の地図を `agents/AGENTS.md` にまとめてある。

```bash
npx -p github:gamerush-jp/grush-sdk-js grush agents
```

- 今のフォルダ（引数で別のフォルダも指せる）の `.gamerush/` へ文書を写す。`.gamerush/AGENTS.md` には SDK の版が入る。前の版の `.gamerush/docs/` は消して入れ直す
- プロジェクトの `AGENTS.md`（無ければ作る）と、あれば `CLAUDE.md` に、`.gamerush/AGENTS.md` を指す段を `<!-- gamerush-agents:begin -->` と `<!-- gamerush-agents:end -->` で囲んで足す。もう一度実行すると、その段だけを書き換える
- SDK を上げたら、もう一度実行する

## サンプル

| サンプル | 内容 |
|---|---|
| [`examples/score-attack/`](examples/score-attack/index.html) | 10 秒タップ。ランキングへの投稿と上位表示。このリポジトリの直下で `npx serve` などを起動し、`http://localhost:3000/examples/score-attack/` を開くとモックで動く |

## 開発

`src/` が正で、`grush-sdk.js` / `grush-sdk.mjs` はそこからの生成物（コミットしてある）。`src/` を直したら生成し直してコミットする。

```bash
npm install
npm run build
npm test
```

`npm test` は生成物が `src/` と食い違っていると失敗する。
