# HTTP API: イベントカード

> GameRush の開発者向け文書（https://gamerush.jp/developers）から生成した写しです。SDK を上げたら入れ直してください。
> 元のページ: https://gamerush.jp/developers/api#event-cards

<a id="event-cards"></a>
## イベントカード

ゲームの概要に載せるイベントカード（アップデート・イベント・お知らせ）を投稿する API です。投稿のときに `notify: true` を送ると、そのゲームをお気に入りに登録している人へ通知が届きます。リリースの CI から、ビルドを上げた後にアップデートのお知らせを出す、といった使い方ができます。

使えるのは、自分がオーナーか承諾済みの共同制作者のゲームです。トークンでできるのは投稿と、カードに画像を付けることです。文面の編集・カードの削除・画像を外すことは、Studio のゲームの「イベントカード」で行います。

| API | 権限 | 内容 |
|---|---|---|
| `POST /api/games/:id/event-cards` | `event-cards:write` | カードを投稿する。`notify: true` で、お気に入りに登録している人へ通知する |
| `PUT /api/games/:id/event-cards/:cardId/image` | `event-cards:write` | カードに画像を付ける。もう画像があれば差し替える |
| `GET /api/games/:id/event-cards/manage` | `games:read` | ゲームのカードの一覧（訳を含む）と、今通知できるかの状態（`notifyStatus`） |
| 編集・削除・画像を外す | Studio のログインだけ | API トークンでは scope によらず `403` |

```bash
curl -X POST "https://gamerush.jp/api/games/$GAME_ID/event-cards" \
  -H "Authorization: Bearer $GRUSH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"kind":"update","title":"Ver 1.2 を公開しました","body":"新しいステージを足しました。","notify":true}'
```

| フィールド | 必須 | 値 |
|---|---|---|
| `kind` | 必須 | `update`（アップデート）・`event`（イベント）・`news`（お知らせ）のどれか |
| `title` | 必須 | 1〜60 文字。改行は空白になる |
| `body` | 必須 | 1〜2,000 文字。改行を書ける |
| `startsAt` | 任意 | イベントの開始の日時（ISO 8601）。`kind` が `event` のときだけ使い、ほかの種類では捨てる |
| `endsAt` | 任意 | イベントの終了の日時（ISO 8601）。`startsAt` より前にはできない |
| `localizations` | 任意 | 言語ごとの訳。`{ "en": { "title": "...", "body": "..." } }` の形で、言語は `ja`・`en`・`ko`・`zh-Hans`・`zh-Hant`・`id`・`fil`・`vi`・`th`。タイトルと本文は対で書き、見る人の表示言語の訳が無ければ既定の `title` と `body` を出す |
| `notify` | 任意 | `true` で、お気に入りに登録している人へ通知する。省くと通知しない |
| `publishAt` | 任意 | 公開を予約する日時（時差の付いた ISO 8601）。今より後で 1 年以内。省くと、すぐ公開する |

応答は `{ card }` で、カードは上のフィールド（`notify` を除く）に加えて `id`・`image`・`createdAt`・`updatedAt` を持ちます。`createdAt` は公開の日時（予約したカードでは、これから公開する日時）です。`publishAt` も予約したカードの公開の日時で、もう公開したカードでは `null` です。

**`notify: true` で送る前に、タイトルと本文を確かめてください。届いたプッシュ通知は取り消せず、公開したカードを消しても次に通知できるまでの 24 時間は縮みません。**

- 通知できるのは、ゲームが一覧か限定公開で遊べるときだけで、ゲームごとに 24 時間に 1 回まで。予約した通知との間も 24 時間空ける。すぐ公開するカードでは、前の通知を全員へ届け終えるまでも通知できない。通知できないときは、カードを作らずに `409`（`eventCard.notifyUnavailable` か `eventCard.notifyCooldown`）を返す
- 1 ゲームに置けるカードは 50 枚まで。超えると `409`（`eventCard.limitReached`）
- フィールドの誤りは `400` で、`code` が `eventCard.kindInvalid`・`eventCard.titleInvalid`・`eventCard.bodyInvalid`・`eventCard.periodInvalid`・`eventCard.localizationsInvalid`・`eventCard.publishAtInvalid` のどれか
- 通知はトークンの持ち主から届く。予約したカードでは、公開までに持ち主がゲームの共同制作者でなくなっていれば、ゲームのオーナーから届く
- ゲームのオーナーのアカウントが運営に止められていると `403`（`post.banned`）

<a id="event-card-schedule"></a>
### 公開を予約する

`publishAt` に日時を入れて投稿すると、カードはその日時に公開されます。それまでは、ゲームの概要にも一覧にも出ません。日時には時差（`+09:00` や `Z`）を付けてください。無いと `400`（`eventCard.publishAtInvalid`）を返します。

```bash
curl -X POST "https://gamerush.jp/api/games/$GAME_ID/event-cards" \
  -H "Authorization: Bearer $GRUSH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"kind":"update","title":"Ver 1.3 を公開しました","body":"新しいキャラクターを足しました。","notify":true,"publishAt":"2027-04-01T18:00:00+09:00"}'
```

- `notify: true` も付けると、公開から 10 分ほどのうちに通知が届き始める。前の通知を届けている途中なら、それを終えてから届く
- 公開の日時に、ゲームが一覧か限定公開で遊べる状態でなければ、カードだけが公開され、通知は後からも届かない
- 画像は、公開の前に付けておける
- 公開の日時と通知は、公開されるまで Studio のゲームの「イベントカード」で変えられる。すぐに公開することと、取り消すこと（カードの削除）もできる。公開の前に取り消した通知は、24 時間に 1 回の数に入らない

<a id="event-card-image"></a>
### 画像を付ける

画像は投稿の JSON には入りません。投稿の応答の `card.id` を使って、画像のバイト列を本文にそのまま入れて送ります。応答は投稿と同じ `{ card }` で、`card.image` に既定の画像の `url`・`width`・`height` が入ります。

```bash
curl -X PUT "https://gamerush.jp/api/games/$GAME_ID/event-cards/$CARD_ID/image" \
  -H "Authorization: Bearer $GRUSH_TOKEN" \
  -H "Content-Type: image/png" \
  --data-binary @card.png
```

- JPEG・PNG・WebP・GIF の 2MB まで、縦横 4096px まで。`Content-Type` は中身に合わせる
- 同じ画像を何度送っても結果は同じなので、通信に失敗したら送り直してよい。カードの投稿を送り直すと 2 枚になる
- `?locale=en` のように付けると、その言語の訳の画像になり、応答では `card.localizations.en.image` に入る。その言語の訳（`localizations`）が無いカードには `409`（`eventCard.localizationMissing`）
- 画像の誤りは、大きすぎると `413`（`eventCard.imageTooLarge`）、ほかは `400` で、`code` が `eventCard.imageUnsupported`・`eventCard.imageTypeMismatch`・`eventCard.imageCorrupt`・`eventCard.imageDimensionsTooLarge` のどれか

[grush-sdk-js](https://github.com/gamerush-jp/grush-sdk-js) の `grush` コマンドなら、`grush card post … --image card.png` で投稿と画像をまとめて送れます。
