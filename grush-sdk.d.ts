// Types for the GameRush SDK for JavaScript.
// Docs: https://gamerush.jp/sdk
// Source and issues: https://github.com/gamerush-jp/grush-sdk-js

export type GRushCode =
  | "unsupported"
  | "unavailable"
  | "timeout"
  | "rateLimited"
  | "signInRequired"
  | "consentDeclined"
  | "invalidParams"
  | "conflict"
  // 確認用の表示（GRush.playerState.onPreview）を購読していないので、他のプレイヤーの公開プレイヤー状態を読めない。
  | "previewRequired"
  // notifications.schedule・cancel の key の通知を、GameRush の Studio で定めていない。
  | "notificationNotFound"
  // achievements.unlock の key のトロフィーを、GameRush の Studio か grush.json で定めていないか、無効にしている。
  | "achievementNotFound"
  // rewards.claim・getStatus の key のログインボーナスを、GameRush の Studio で定めていない。
  | "rewardNotFound"
  // experiments.getVariant の key の A/B テストを、GameRush の Studio で作っていない。
  | "experimentNotFound"
  | "internal";

export type GRushResult<T> =
  | { ok: true; value: T; code: ""; message: "" }
  | { ok: false; value: null; code: GRushCode; message: string; retryAfterMs?: number };

export type GRushBackendKind = "web" | "mock" | "none";
export type GRushBackendSelection = "auto" | GRushBackendKind;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type GRushPlayer = {
  pseudoId: string;
  isGuest: boolean;
  profileConsent: boolean;
  /**
   * True when the player is this game's owner or an accepted collaborator. GameRush decides it on the
   * server. Use it to show developer-only UI such as a debug menu. It is not a permission: a player can
   * edit the game's JavaScript in their own browser, so anything that must stay protected has to be
   * checked by GameRush, like test purchases in the shop. Always false for guests.
   */
  isCreator: boolean;
  displayName: string | null;
  avatarUrl: string | null;
};

export type GRushLeaderboardDefinition = {
  key: string;
  title: string;
  sort: "asc" | "desc";
  valueType: string;
  aggregation: string;
  period: string;
  minValue: number | null;
  maxValue: number | null;
};

export type GRushLeaderboardManifestEntry = {
  key: string;
  title: string;
  sort: "asc" | "desc";
  valueType: "int" | "float" | "duration_ms";
  aggregation: "best" | "last" | "sum";
  period: "all_time" | "daily" | "weekly" | "monthly";
  minValue?: number | null;
  maxValue?: number | null;
  enabled?: boolean;
};

/** `grush.json` のトロフィーの文言。言語（`ja`・`en`・`ko`・`zh-Hans`・`zh-Hant`・`id`・`fil`・`vi`・`th`）ごとに書く。 */
export type GRushAchievementManifestTexts = Partial<
  Record<
    "ja" | "en" | "ko" | "zh-Hans" | "zh-Hant" | "id" | "fil" | "vi" | "th",
    { title: string; description?: string | null }
  >
>;

/**
 * `grush.json` のトロフィーの報酬。`frame`（アイコンのフレーム）と `background`（プロフィールの背景）と `tag`（名前の右の
 * バッジ）と `stamp`（コメント欄のスタンプ）は、ビルドに同梱した GIF か WebP の画像を、ビルドの最上位からのパスで名指す。
 * `tag` は、アイコンの画像と並べる文言 `label`（文字と数字で 6 文字まで）も書く。
 */
export type GRushAchievementManifestReward =
  | { kind: "none" }
  | { kind: "badge" }
  | { kind: "frame" | "background" | "stamp"; image: string }
  | { kind: "tag"; image: string; label: string };

export type GRushAchievementManifestEntry = {
  key: string;
  texts: GRushAchievementManifestTexts;
  icon: GRushAchievementIcon;
  /** 省くと `false`。 */
  hidden?: boolean;
  /** 省くと `{ kind: "none" }`。 */
  reward?: GRushAchievementManifestReward;
};

/** ビルドの最上位に置く `grush.json` の中身。アップロードでランキングとトロフィーの定義になる。 */
export type GRushManifest = {
  $schema?: string;
  leaderboards?: GRushLeaderboardManifestEntry[];
  achievements?: GRushAchievementManifestEntry[];
};

/** `GRushManifest` の古い名前。 */
export type GRushLeaderboardManifest = GRushManifest;

export type GRushSubmitResult = {
  accepted: boolean;
  updated: boolean;
  value: number;
  rank: number | null;
  verified: false;
};

export type GRushLeaderboardEntry = {
  rank: number;
  pseudoId: string;
  displayName: string | null;
  avatarUrl: string | null;
  isGuest: boolean;
  value: number;
  metadata: JsonValue | null;
  submittedAt: string;
  isSelf: boolean;
};

export type GRushLeaderboardPage = {
  key: string;
  title: string;
  sort: "asc" | "desc";
  valueType: string;
  period: string;
  periodKey: string;
  verified: false;
  entries: GRushLeaderboardEntry[];
  total: number;
};

export type GRushPlayerState = {
  pseudoId: string;
  payload: JsonValue;
  revision: number;
  /** 相手探しに使う任意の数値。書いていなければ `null`。 */
  rating: number | null;
  updatedAt: string;
};

export type GRushPlayerStateWriteOptions = {
  /**
   * 相手探しに使う数値（-1e9 より大きく 1e9 より小さい）。`null` で消し、省略すると今の値のまま。
   * `protocolVersion` 7 未満の GameRush では送らず、payload だけを書く。7 以上でも古い GameRush 本体では
   * rating が黙って捨てられるので、書けたかは返る状態の `rating` で確かめる。
   */
  rating?: number | null;
};

export type GRushSampleOptions = {
  /** 1〜20。省略すると 10。 */
  count?: number;
  /** `minRating` と `maxRating` は一緒に渡す。範囲を渡すと、rating の無い状態は返らない。 */
  minRating?: number;
  maxRating?: number;
};

/**
 * 受信箱のメッセージと交換所のアイテムで運べる値。文字列とオブジェクトのキーは
 * `^[A-Za-z0-9_.:-]{1,32}$` の識別子だけで、文章や画像は運べない。数値・真偽値・null と、
 * それらの配列とオブジェクト（最上位を 1 段目として 4 段まで、値は合計 64 個まで）。
 */
export type GRushPayloadValue =
  | string
  | number
  | boolean
  | null
  | GRushPayloadValue[]
  | { [key: string]: GRushPayloadValue };

export type GRushPayloadObject = { [key: string]: GRushPayloadValue };

export type GRushInboxMessage = {
  id: string;
  /** 送り手の疑似 ID。 */
  from: string;
  kind: string;
  payload: GRushPayloadObject;
  createdAt: string;
  /** 未読なら `null`。 */
  readAt: string | null;
};

export type GRushInboxPage = {
  /** 新しい順。 */
  messages: GRushInboxMessage[];
  /** 絞り込みによらない未読の数。 */
  unreadCount: number;
  /** 続きがあれば次の `list` の `cursor` に渡す。無ければ `null`。 */
  nextCursor: string | null;
};

export type GRushInboxListOptions = {
  unreadOnly?: boolean;
  /** 1〜50。省略すると 20。 */
  limit?: number;
  cursor?: string | null;
};

/** 知らない値が増えても読めるよう、文字列のまま渡す。 */
export type GRushTradeStatus = "open" | "matched" | "cancelled" | "expired" | (string & {});

export type GRushTrade = {
  id: string;
  /** 出品者の疑似 ID。消えた疑似 ID は `null`。 */
  from: string | null;
  /** 指名の出品の相手。公開の出品では `null`。 */
  to: string | null;
  /** 成立させた相手の疑似 ID。 */
  taker: string | null;
  offer: GRushPayloadObject;
  want: GRushPayloadObject;
  offerKey: string | null;
  wantKey: string | null;
  /** 受けた側が渡したもの。当事者（出品者と受けた側）にだけ入り、ほかの人には `null`。 */
  give: GRushPayloadObject | null;
  status: GRushTradeStatus;
  createdAt: string;
  expiresAt: string;
  settledAt: string | null;
};

export type GRushTradeRole = "offerer" | "taker" | (string & {});

/**
 * `receiveGive`: 出品者が `give` を受け取る。`returnOffer`: 出品者が `offer` を手元へ戻す
 * （取り下げ・期限切れ・運営の非表示）。`receiveOffer`: 受けた側が `offer` を受け取る。
 * 知らない値は反映せず、`ack` もしない。
 */
export type GRushTradeAction = "receiveGive" | "returnOffer" | "receiveOffer" | (string & {});

export type GRushPendingTrade = GRushTrade & { role: GRushTradeRole; action: GRushTradeAction };

export type GRushMyTrades = {
  /** 自分の受付中の出品。 */
  open: GRushTrade[];
  /** 終わったが、まだ `ack` していない取引（終わった順）。 */
  pending: GRushPendingTrade[];
};

export type GRushTradeOutcome = "matched" | "taken" | "expired" | "cancelled" | "notFound";

export type GRushTradeAcceptResult = {
  outcome: GRushTradeOutcome;
  /** `matched` のときの取引。 */
  trade: GRushTrade | null;
};

export type GRushTradeCreateOptions = {
  /** 出すもの。詰めた JSON で 2KB まで。 */
  offer: GRushPayloadObject;
  /** 欲しいもの。詰めた JSON で 1KB まで。 */
  want: GRushPayloadObject;
  /** 一覧の絞り込みに使う識別子（`^[A-Za-z0-9._:-]{1,32}$`）。 */
  offerKey?: string;
  wantKey?: string;
  /** 指名の出品の相手の疑似 ID。省略すると公開の出品。 */
  to?: string;
  /** 600〜604800 秒。省略すると 3 日。 */
  expiresInSec?: number;
  /**
   * 出品の識別子（`^[A-Za-z0-9._:-]{1,64}$`）。同じ値の再送は、中身によらず先に作った出品を返す。
   * 呼ぶ前にセーブへ保存し、応答が失われたら同じ値で呼び直す。
   */
  operationId: string;
};

export type GRushTradeListOptions = {
  offerKey?: string;
  wantKey?: string;
  /** 1〜50。省略すると 20。 */
  limit?: number;
  cursor?: string | null;
};

export type GRushTradePage = {
  /** 他人の公開の出品と自分宛ての指名の出品のうち、受付中のもの（新しい順）。 */
  trades: GRushTrade[];
  nextCursor: string | null;
};

/**
 * 商品の種類。`permanent`: 買い切り。同じプレイヤーは、返金されない限り 1 回だけ買え、`owned` に入る。
 * `consumable`: 消費。同じプレイヤーが何度でも買え、`owned` には入らない。
 * `lottery`: 抽選。同じプレイヤーが何度でも買え、買うたびに同じゲームの買い切りか消費のアイテムを 1 つ、確率（`odds`）に
 * 従って渡す。抽選の商品そのものは `owned` に入らない。`protocolVersion` 15 以上の GameRush だけが返す。
 * 消費のアイテムを、ゲーム内通貨（ほかのアイテムや機能と交換する対価）として使ってはならない。抽選の商品を作れるかは、
 * GameRush の販売に関する取り決めに従う。
 * 知らない値が増えても読めるよう、文字列のまま渡す。
 */
export type GRushShopItemType = "permanent" | "consumable" | "lottery" | (string & {});

/** 抽選の中身の 1 件。 */
export type GRushShopLotteryOdds = {
  /** 当たるアイテムの sku（同じゲームの買い切りか消費のアイテム）。 */
  sku: string;
  /** 当たるアイテムの名前。 */
  name: string;
  /** 当たる確率（%）。小数第 2 位まで。1 つの抽選の合計は 100。 */
  percent: number;
};

/**
 * 抽選で、持っている買い切りのアイテムが当たったときの扱い。`fallback`: 代わりに `fallback` のアイテムを渡す。
 * `stack`: 当たったアイテムをもう 1 つ渡し、`owned` の `count` が増える。
 */
export type GRushShopDuplicatePolicy = "fallback" | "stack";

/** アイテムの sku と名前。 */
export type GRushShopItemRef = { sku: string; name: string };

/**
 * 抽選の多連（1 回の購入でまとめて引く買い方）。作者が多連を足した抽選だけが持つ。`shop.purchaseMulti` で買う。
 */
export type GRushShopLotteryMulti = {
  /** 1 回の購入で引く回数（2〜11）。 */
  count: number;
  /** 多連の 1 回の購入の税込みの価格（円）。 */
  priceJpy: number;
};

/**
 * GameRush で作者が商品に付けられる価格（税込みの円）。Studio の価格の選択肢と同じ。
 * `GRush.SHOP_PRICES_JPY` に同じ値が並ぶ。
 */
export type GRushShopPriceJpy = 50 | 80 | 100 | 120 | 200 | 300 | 500 | 1000 | 2000 | 3000 | 5000;

export type GRushShopProduct = {
  /** 作者が付けた商品の識別子（`^[a-z0-9][a-z0-9_.-]{0,63}$`）。 */
  sku: string;
  /** 商品名（30 字まで）。 */
  name: string;
  /** 税込みの価格（円）。 */
  priceJpy: number;
  /**
   * 商品の種類。`products()` はいつも入れて返し、種類を返さない古い GameRush の商品は `"permanent"`。
   * モックの `shopProducts` では省けて、省くと `"permanent"`。
   */
  type?: GRushShopItemType;
  /** 抽選（`type` が `"lottery"`）だけが持つ、中身と確率。 */
  odds?: GRushShopLotteryOdds[];
  /** 抽選だけが持つ、持っている買い切りのアイテムが当たったときの扱い。 */
  duplicatePolicy?: GRushShopDuplicatePolicy;
  /** 抽選だけが持つ。`duplicatePolicy` が `"fallback"` のときに代わりに渡すアイテム（消費のアイテム）。`"stack"` では `null`。 */
  fallback?: GRushShopItemRef | null;
  /** 抽選のうち、作者が多連を足したものだけが持つ、多連の回数と価格。`protocolVersion` 20 以上の GameRush が返す。 */
  multi?: GRushShopLotteryMulti;
};

/**
 * モックに置く商品。価格は GameRush で付けられる価格（`GRushShopPriceJpy`）から選ぶ。`type` を省くと `"permanent"` で、
 * `"permanent"`・`"consumable"`・`"lottery"` のほかの値の商品はモックが外す。
 * 抽選（`type` が `"lottery"`）は、GameRush の Studio で登録するときと同じ形で `odds`・`duplicatePolicy`・`fallbackSku` を書く。
 * 中身と `fallbackSku` は同じ `shopProducts` の商品。
 */
export type GRushMockShopProduct = {
  sku: string;
  name: string;
  priceJpy: GRushShopPriceJpy;
  type?: GRushShopItemType;
  /**
   * 抽選だけ。中身と確率。2〜30 件の別々の sku（同じ `shopProducts` の買い切りか消費の商品）で、`weightBp` は 1 以上の
   * 整数のベーシスポイント（1 = 0.01%）、合計 10000。
   */
  odds?: { sku: string; weightBp: number }[];
  /** 抽選だけ。持っている買い切りのアイテムが当たったときの扱い。 */
  duplicatePolicy?: GRushShopDuplicatePolicy;
  /** 抽選だけ。`duplicatePolicy` が `"fallback"` のときに代わりに渡す、同じ `shopProducts` の消費の商品の sku。`"stack"` では省く。 */
  fallbackSku?: string | null;
  /**
   * 抽選だけ。多連の回数と価格。`count` は 2〜11 の整数、`priceJpy` は多連の 1 回の購入の価格で、単発の価格 × `count` を
   * 超えない。合わない設定の抽選はモックが外す。省くと多連の無い抽選。
   */
  multi?: { count: number; priceJpy: GRushShopPriceJpy };
};

export type GRushShopProducts = {
  /**
   * いま買えるか。Android のアプリと LINE、作者の販売が開いていないとき、販売を止めているときは `false` で、`products` は空。
   * iOS のアプリでは、App Store の価格（`GRushShopPriceJpy`）に合う商品だけが入る。
   */
  enabled: boolean;
  products: GRushShopProduct[];
};

/**
 * `purchased`: 買い終え、アイテムが `pending` に入った（iOS のアプリと、作者のテスト購入）。
 * `pending`: 支払いの確認や保護者の承認を待っている。済むと `pending` に入る（iOS のアプリ）。
 * `cancelled`: プレイヤーが購入をやめた。Web の GameRush で `purchase` を呼んだときも `cancelled`。
 * `alreadyOwned`: 同じ買い切りの商品をもう持っている（消費と抽選のアイテムでは返らない）。
 * 知らない値が増えても読めるよう、文字列のまま渡す。
 */
export type GRushShopPurchaseStatus =
  | "purchased"
  | "pending"
  | "cancelled"
  | "alreadyOwned"
  | (string & {});

export type GRushShopPurchaseResult = {
  status: GRushShopPurchaseStatus;
  /**
   * 渡したアイテムの sku。`purchased` のときだけ、GameRush が付与を知らせたら載る（`protocolVersion` 15 以上）。
   * 抽選では当たったアイテムか、かぶったときの代わりのアイテム。
   */
  sku?: string;
  /** 抽選だけ。当たったアイテムの sku。 */
  drawnSku?: string;
  /** 抽選だけ。持っている買い切りのアイテムが当たり、代わり（商品の `fallback`）を渡したとき `true`。 */
  fallback?: boolean;
};

/** 多連で引いた 1 回ぶんの結果。 */
export type GRushShopDraw = {
  /** 渡したアイテムの sku。当たったアイテムか、かぶったときの代わりのアイテム。`pending` の付与の `sku` と同じ。 */
  sku: string;
  /** 当たったアイテムの sku。 */
  drawnSku: string;
  /** 持っている買い切りのアイテムが当たり、代わり（商品の `fallback`）を渡したとき `true`。 */
  fallback: boolean;
};

/**
 * `purchased`: 買い終え、引いた回数ぶんのアイテムが `pending` に入った。
 * `pending`: 支払いの確認や保護者の承認を待っている。済むと `pending` に入る。
 * `cancelled`: プレイヤーが購入をやめた。Web の GameRush で `purchaseMulti` を呼んだときも `cancelled`。
 * 知らない値が増えても読めるよう、文字列のまま渡す。
 */
export type GRushShopPurchaseMultiStatus = "purchased" | "pending" | "cancelled" | (string & {});

export type GRushShopPurchaseMultiResult = {
  status: GRushShopPurchaseMultiStatus;
  /**
   * 引いた結果を、引いた順に。`purchased` のときだけ、GameRush が全件を知らせたら載る。載らないこともあるので、
   * 当たったアイテムを見せる演出に使い、セーブへの反映は `pending` の付与で行う。
   */
  draws?: GRushShopDraw[];
};

/** 支払いで届いたアイテム。 */
export type GRushShopGrant = {
  /** 付与の ID（uuid）。`ack` に渡す。 */
  id: string;
  sku: string;
  createdAt: string;
};

export type GRushShopOwnedGrant = GRushShopGrant & {
  /** ゲームが `ack` 済みか。 */
  acked: boolean;
  /**
   * 持っている数。抽選（`duplicatePolicy` が `"stack"`）で同じアイテムがまた当たると増える。`id`・`createdAt`・`acked` は
   * そのアイテムの最初の付与のもの。数を返さない古い GameRush では 1。`owned()` はいつも入れて返す。省略できるのは、
   * この欄が無かった版の型で手で作った値（テストの値など）を壊さないため。
   */
  count?: number;
};

/** `shop.onPending` の `handler` に渡る値。GameRush はこの合図を送らない。 */
export type GRushShopPendingEvent = { sku: string };

/**
 * セーブの置き場所。`"local"` は、GameRush がプレイヤーのサインインを確かめられず、端末
 * （ブラウザの保存領域）に置いたことを表す。`fallback: "local"` を渡したときだけ現れる。
 */
export type GRushCloudSaveStorage = "cloud" | "local";

export type GRushCloudSave = {
  slot: string;
  payload: JsonValue;
  /**
   * クラウドの版。1 から増える。端末のセーブは常に 0。`synced` が `false` の保存では、
   * クラウドに書けたときに付くと見込んだ版で、次の `save` の `baseRevision` にそのまま渡せる。
   */
  revision: number;
  createdAt: string;
  updatedAt: string;
  storage: GRushCloudSaveStorage;
  /**
   * クラウドに書けているか。サインインしているときの `save` は、GameRush が端末に控えた時点で
   * `false` のまま返り、クラウドへは後からまとめて送られる。届く前でも、同じ端末の `load` は
   * 最後に保存した中身を返す。端末のセーブ（`storage: "local"`）は常に `false`。
   */
  synced: boolean;
};

/**
 * `"local"` を渡すと、GameRush がサインインを確かめられないとき（クラウドなら `signInRequired`
 * になるとき）だけ、端末に読み書きする。ほかの失敗では切り替えない。端末のセーブはブラウザが
 * 消すことがある。`protocolVersion` 5 未満の GameRush では無視され、渡さないときと同じになる。
 */
export type GRushCloudSaveFallback = "local";

export type GRushCloudSaveOptions = { fallback?: GRushCloudSaveFallback };
export type GRushCloudSaveWriteOptions = GRushCloudSaveOptions & {
  /**
   * 前に読んだ `revision`。クラウドの版がこれと違えば `conflict` で書かない。`0` は「クラウドに
   * まだ無いときだけ書く」。端末への書き込みでは見ない（最後の書き込みが勝つ）。
   */
  baseRevision?: number;
};

export type GRushShareImage =
  | Blob
  | ArrayBuffer
  | ArrayBufferView
  | HTMLCanvasElement
  | string
  | { base64: string; mimeType: string }
  | "screen";

export type GRushShareOptions = {
  text?: string;
  image?: GRushShareImage;
  /**
   * 共有リンクに添える起動パラメータ。受け取った人がリンクを開くと、ゲームの `launch` に渡る
   * （`{ stage: "3" }` ならリンクに `?gp.stage=3` が付く）。キーは英数字と `_-` で 32 文字まで
   * （`__proto__` は使えない）、値は英数字と `._~:,-` で 128 文字まで（空も可）、8 個まで。1つでも
   * 合わなければ共有を開かずに `invalidParams`。空のオブジェクトは渡さないときと同じ。
   *
   * `protocolVersion` 9 未満の GameRush では、空でなければ共有を開かずに `unsupported` を返す。
   * パラメータを外して呼び直せば共有できる。
   *
   * リンクは誰にでも見え、そのまま転送されるので、プレイヤーを識別できる値（招待コードなど）を入れない。
   * 受け取る側のゲームは値を信用せず、確かめてから使う。
   */
  launchParams?: Record<string, string>;
};
export type GRushShareStatus = "opened" | "cancelled";
export type GRushShareResult = { status: GRushShareStatus };

export type GRushLocaleSource = "user" | "system" | "device" | (string & {});
export type GRushLocale = {
  locale: string;
  source: GRushLocaleSource;
  languages: string[];
};

/**
 * 起動パラメータ。GameRush の URL に `gp.` を付けて載せたキーと値（`?gp.item=sword` なら
 * `{ item: "sword" }`）。キーは英数字と `_-` で 32 文字まで（`__proto__` は使えない）、
 * 値は英数字と `._~:,-` で 128 文字まで、8 個まで。形の合わないものは GameRush が落とす。
 */
export type GRushLaunch = {
  params: Record<string, string>;
  /**
   * 招待から開いたときの、招いた人の部屋。この値で `net.join({ mode, roomCode })` を呼ぶと、その部屋へ入る。
   * 招待の通知から開いたスライドだけが持ち、ほかは `null`。`protocolVersion` 13 未満の GameRush でも `null`。
   */
  invite: GRushLaunchInvite | null;
};

/** 招待から開いたときの部屋。`net.join` へそのまま渡せる。 */
export type GRushLaunchInvite = { mode: string; roomCode: string };

/**
 * `net.invite` の結果。`"sent"` は1人以上へ招待を送った、`"cancelled"` は送らずに閉じた。`count` は送った人数で、
 * `"cancelled"` では 0。誰へ送ったかはゲームへ渡らない。
 */
export type GRushInviteStatus = "sent" | "cancelled";
export type GRushInviteResult = { status: GRushInviteStatus; count: number };

/**
 * `net.openPeerProfile` の結果。プレイヤーがシートを閉じると、いつも `"closed"`。フォロー・ブロック・通報をしたか、
 * 相手のプロフィールを出せたかはゲームへ渡らない。
 */
export type GRushPeerProfileResult = { status: "closed" };

/** `net.lobby` に渡す、数を知りたい mode と部屋の設定。読み方は `join` と同じで、省略すると `"default"` の 8 人の `mesh`。 */
export type GRushLobbyQuery = {
  mode?: string;
  maxPeers?: number;
  topology?: GRushRoomTopology;
};

/**
 * `net.lobby` の結果の1件。`openRooms` は、`roomCode` を渡さない `join` が今入りうる部屋のうち、人が待っていて席の
 * 空いている部屋の数（最大 8）。`waitingPeers` は、その部屋で待っている人の数の合計。
 */
export type GRushLobbyEntry = {
  mode: string;
  maxPeers: number;
  topology: GRushRoomTopology;
  openRooms: number;
  waitingPeers: number;
};

/**
 * `player.requestSignIn` の結果。`"opened"` はゲストにサインインのシートを出した、`"alreadySignedIn"` はサインイン済みで
 * シートを出さなかった。
 */
export type GRushSignInStatus = "opened" | "alreadySignedIn";
export type GRushSignInResult = { status: GRushSignInStatus };

/**
 * 端末の傾きと動きのセンサーの許可。`"granted"` は値が届く。`"prompt"` は iOS でまだ許可が無く、プレイヤーが
 * ゲームの画面を次にタップしたときに GameRush が求め直す。`"denied"` は断られた。`"unavailable"` はセンサーの API の
 * 無いブラウザ、`protocolVersion` 21 未満の GameRush、GameRush の外。
 */
export type GRushMotionPermission = "granted" | "prompt" | "denied" | "unavailable";

/** `screen.setOrientation` に渡す画面の向き。`"landscape"` は横向き、`"portrait"` は縦向き。 */
export type GRushScreenOrientation = "landscape" | "portrait";
export type GRushScreenOrientationResult = { orientation: GRushScreenOrientation };

/**
 * ゲームの画面の向き。端末の向きと、GameRush が横向きモードでゲームを回した角度を足した、時計回りの角度。
 * `motion.onMotion` の値はこの角度の分を直した後のもの。
 */
export type GRushScreenAngle = 0 | 90 | 180 | 270;

/** ゲームの画面の軸のベクトル。`x` は画面の右、`y` は画面の上、`z` は画面から手前。 */
export type GRushVector3 = { x: number; y: number; z: number };

/**
 * `motion.onMotion` に届く値。どれも端末ではなくゲームの画面の軸で、OS による向きの違いは GameRush がそろえる。
 * 測れない値は `null`（ジャイロの無い端末の `rotationRate` など）。
 */
export type GRushMotionReading = {
  /** 重力を除いた加速度（m/s²）。端末を右へ動かすと `x` が正。 */
  acceleration: GRushVector3 | null;
  /**
   * 重力を含む加速度（m/s²）。画面を上に向けて平らに置くと `z` が約 9.8、画面を立てると `y` が約 9.8。
   * 画面の右を下げると `x` が負、画面の上を下げると `y` が負。
   */
  accelerationIncludingGravity: GRushVector3 | null;
  /** 各軸の回りの回転の速さ（度/秒）。右手の向きが正。 */
  rotationRate: GRushVector3 | null;
  screenAngle: GRushScreenAngle;
};

/**
 * `motion.onOrientation` に届く値。`deviceorientation` の角度（度）を端末の軸のまま渡す。画面の向きに合わせるときは
 * `screenAngle` を使う。`absolute` は `alpha` が北を基準にしているか。
 */
export type GRushOrientationReading = {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute: boolean;
  screenAngle: GRushScreenAngle;
};

/** `time.getServerTime` の結果。`serverTimeMs` は GameRush のサーバの UNIX 時刻（ミリ秒）。 */
export type GRushServerTime = { serverTimeMs: number };

/** `notifications.schedule`・`cancel` の結果。`scheduled` は呼んだ後の、その通知の状態。 */
export type GRushNotificationScheduleResult = { key: string; scheduled: boolean };

/**
 * トロフィーの絵柄の名前。GameRush が用意した絵柄から、作者が Studio で選ぶ。知らない値が増えても読めるよう、文字列のまま渡す。
 */
export type GRushAchievementIcon =
  | "trophy"
  | "medal"
  | "star"
  | "crown"
  | "flag"
  | "flame"
  | "bolt"
  | "gem"
  | "shield"
  | "target"
  | "rocket"
  | "heart"
  | "puzzle"
  | "key"
  | "clock"
  | "sparkles"
  | (string & {});

/** 作者が GameRush の Studio か `grush.json` で定めたトロフィーと、このプレイヤーが獲得したか。 */
export type GRushAchievement = {
  /** トロフィーの名前。 */
  key: string;
  /**
   * プレイヤーの表示言語で選んだタイトル。隠しトロフィー（`hidden`）は、このプレイヤーが獲得するまで `null`。獲得する前に題を
   * 見せたいゲームは、自分で文言を持つ。
   */
  title: string | null;
  /** タイトルと同じ言語の説明。作者が説明を書いていないときと、獲得していない隠しトロフィーでは `null`。 */
  description: string | null;
  icon: GRushAchievementIcon;
  /** 獲得するまで中身を伏せるトロフィーか。 */
  hidden: boolean;
  /** このプレイヤーが獲得しているか。ゲストではいつも `false`。 */
  unlocked: boolean;
  /** 初めて獲得した時刻（UNIX 時刻のミリ秒）。獲得していなければ `null`。 */
  unlockedAtMs: number | null;
};

/** `achievements.unlock` の結果。 */
export type GRushAchievementUnlockResult = {
  /**
   * この呼び出しで初めて獲得したか。獲得済みのトロフィーでは `false`。GameRush の獲得のトーストは出ない面と見えない面が
   * あるので、獲得の演出はこの値を見てゲームの中で出す。
   */
  newlyUnlocked: boolean;
  /** 獲得したトロフィー。隠しトロフィーでもタイトルと説明が入る。 */
  achievement: GRushAchievement;
};

/**
 * ログインボーナスを受け取れる間隔。作者が Studio で選ぶ。`daily` は毎日、`weekly` は月曜から、`monthly` は1日から数え、`once` は
 * 一度だけ受け取れる。
 */
export type GRushRewardPeriod = "daily" | "weekly" | "monthly" | "once";

/** `claimed` は受け取れた、`alreadyClaimed` は今の期間の分を受け取り済み。 */
export type GRushRewardClaimStatus = "claimed" | "alreadyClaimed";

/** `rewards.claim` の結果。 */
export type GRushRewardClaimResult = {
  /** ログインボーナスの名前。 */
  key: string;
  /** `"claimed"` のときだけ、ゲームがボーナスを付与する。 */
  status: GRushRewardClaimStatus;
  /**
   * 期間の名前。`daily` は `YYYY-MM-DD`、`weekly` は `YYYY-Www`、`monthly` は `YYYY-MM`、`once` は `once`。`claimed` では受け取った
   * 期間、`alreadyClaimed` では今の期間。
   */
  periodKey: string;
  /** 次に受け取れるようになる時刻（UNIX 時刻のミリ秒）。`once` では `null`。 */
  nextClaimAtMs: number | null;
  /** 受け取った後の、これまでに受け取った回数。 */
  count: number;
  /** 受け取った後の、続けて受け取っている期間の数。途切れた後の最初の受け取りは 1。 */
  streak: number;
  /** GameRush のサーバの時刻（UNIX 時刻のミリ秒）。 */
  serverTimeMs: number;
};

/** `rewards.getStatus` の結果。 */
export type GRushRewardStatus = {
  /** ログインボーナスの名前。 */
  key: string;
  /** 今受け取れるか。 */
  claimable: boolean;
  /** 今の期間の名前。形は `GRushRewardClaimResult` の `periodKey` と同じ。 */
  periodKey: string;
  /** 次に受け取れるようになる時刻（UNIX 時刻のミリ秒）。今受け取れるときと、`once` を受け取り済みのときは `null`。 */
  nextClaimAtMs: number | null;
  /** これまでに受け取った回数。 */
  count: number;
  /** 続けて受け取っている期間の数。今の期間の分をまだ受け取っていなければ、それを含まない。途切れていれば 0。 */
  streak: number;
  /** GameRush のサーバの時刻（UNIX 時刻のミリ秒）。 */
  serverTimeMs: number;
};

/** モックに置くログインボーナス（`mock.config.rewards`）。 */
export type GRushMockReward = {
  key: string;
  period: GRushRewardPeriod;
  /** 期間が切り替わる時刻の時（0〜23 の整数）。端末の地域の時刻で数える。省くと 0。`once` では使わない。 */
  resetHour?: number;
};

/** `experiments.getVariant` の結果。 */
export type GRushExperimentVariant = {
  /** A/B テストの名前。 */
  key: string;
  /** このプレイヤーに出す変種の名前。ゲームはこれで内容を選ぶ。 */
  variant: string;
  /**
   * 結果に数える割り当てか。下書き・終わったテスト・対象でないプレイヤー・自分に固定した変種では `false`。内容は
   * これによらず `variant` で決める。
   */
  active: boolean;
};

/** モックに置く A/B テスト（`mock.config.experiments`）。 */
export type GRushMockExperiment = {
  key: string;
  /** 2〜4 個。最初が基準。`percent` は 1 以上の整数で、合計は 100。 */
  variants: { key: string; percent: number }[];
  /** いつも返す変種。Studio の「自分に出す変種」に当たり、`active` は `false`。省くと割合で決まる。 */
  variant?: string | null;
};

/** モックに置くトロフィー（`mock.config.achievements`）。`key` のほかは省ける。 */
export type GRushMockAchievement = {
  key: string;
  /** 省くと `key`。 */
  title?: string;
  description?: string | null;
  /** 省くと `"trophy"`。 */
  icon?: GRushAchievementIcon;
  /** 省くと `false`。 */
  hidden?: boolean;
};

/**
 * 分析イベントの custom field。3つまで。キーは英数字と `_` で 32 文字まで。値は1行のテキストで
 * 40 文字（コードポイント）まで。改行と制御文字は空白に直してから数え、直した結果が空の値は拒まれる。
 */
export type GRushAnalyticsFields = { [key: string]: string };
export type GRushAnalyticsOptions = { fields?: GRushAnalyticsFields };
export type GRushEconomyFlowType = "source" | "sink";
/** GameRush の標準の取引の種類。ほかの値（英数字と `._:-` で 32 文字まで）も受ける。 */
export type GRushEconomyTransactionType =
  | "TimedReward"
  | "Onboarding"
  | "Shop"
  | "Gameplay"
  | "ContextualPurchase"
  | (string & {});
export type GRushEconomyOptions = GRushAnalyticsOptions & {
  /** 品目。1行のテキストで 40 文字まで。 */
  itemSku?: string;
};

/** 確かめて作り直した分析イベント。`mock.analyticsEvents()` が返す。 */
export type GRushAnalyticsEvent =
  | { kind: "onboarding"; step: number; stepName?: string; fields?: GRushAnalyticsFields }
  | {
      kind: "funnel";
      funnel: string;
      funnelSessionId?: string;
      step: number;
      stepName?: string;
      fields?: GRushAnalyticsFields;
    }
  | { kind: "custom"; name: string; value: number; fields?: GRushAnalyticsFields }
  | {
      kind: "economy";
      flowType: GRushEconomyFlowType;
      currency: string;
      amount: number;
      endingBalance: number;
      transactionType: string;
      itemSku?: string;
      fields?: GRushAnalyticsFields;
    };

export type GRushPeer = {
  index: number;
  pseudoId: string;
  displayName: string | null;
  avatarUrl: string | null;
};

export type GRushChannel = "reliable" | "unreliable";
export type GRushPayload = ArrayBuffer | ArrayBufferView | string;
export type GRushSendOptions = { channel?: GRushChannel; to?: number };

export type GRushMessage = {
  from: number;
  channel: GRushChannel;
  seq: number;
  payload: ArrayBuffer;
  isStale: boolean;
  text(): string;
  json(): unknown;
};

export type GRushRoomEvents = {
  message: GRushMessage;
  peerjoin: GRushPeer;
  peerleave: { index: number };
  host: { index: number };
  transportchange: { transport: string };
  /** 部屋が1通を捨てたときに届く。部屋はつながったままで、続けて送れる。 */
  error: { code: GRushRoomErrorCode; message: string };
  close: { reason: string };
};

/**
 * 部屋が1通を捨てた理由。`targetNotAllowed` は、`hub` の部屋でホスト以外がホスト宛てと全員宛て以外へ送ったとき。
 * ここに無いコードが届くこともある。
 */
export type GRushRoomErrorCode =
  | "messageTooLarge"
  | "rateLimited"
  | "badFrame"
  | "targetNotAllowed"
  | (string & {});

/**
 * 部屋のつなぎ方。`mesh` は全員が全員へ送る（定員 16 まで）。`hub` はホストへ集め、ホスト以外が送れるのは
 * ホスト宛てと全員宛て（ホストにだけ届く）だけ。ホストには、ほかの参加者の送信が 50ms ごとにまとめて届き、
 * `message` で1件ずつ受ける。送り手ごとの順は保たれる。ホストは結果を全員へ配る。
 */
export type GRushRoomTopology = "mesh" | "hub";

/** `join` の引数。 */
export type GRushJoinOptions = {
  mode?: string;
  roomCode?: string;
  /** 部屋の目安の人数。1〜定員の整数。 */
  targetRoomSize?: number;
  /**
   * 部屋の定員。1〜100 の整数で、省略すると 8。`maxPeers`・`topology`・`hostSelection` のどれかを渡すと、
   * `protocolVersion` 11 未満の GameRush では `unsupported`。
   */
  maxPeers?: number;
  /** 部屋のつなぎ方。省略すると `mesh`。`mesh` で定員 17 以上は `invalidParams`。 */
  topology?: GRushRoomTopology;
  /**
   * `"auto"` で、GameRush が端末の性能と部屋までの遅延からホストを選ぶ。省略すると最初に入った参加者がホストになる。
   * どちらでもホストは替わることがあるので、`host` イベントを受け止める。
   */
  hostSelection?: "auto";
  /**
   * `true` で、自動の割り当てのときに相互フォローの相手が居る部屋を優先する。省略と `false` は通常の割り当て。
   * 相手の居る部屋が無いとき・ゲストのとき・プロフィールをゲームに見せない設定のとき・`roomCode` か招待で入るときは通常の割り当てになり、失敗にしない。
   * 誰が相手かはゲームへ返らない。フレンド優先を知らない古い GameRush は、この項目を無視して通常の割り当てで入る。
   */
  preferFriends?: boolean;
};

export interface GRushRoom {
  readonly roomId: string;
  readonly roomCode: string;
  readonly roomEpoch: number;
  readonly localPeerId: number;
  /** 部屋の定員。`protocolVersion` 11 未満の GameRush では 8。 */
  readonly maxPeers: number;
  /** 部屋のつなぎ方。`protocolVersion` 11 未満の GameRush では `mesh`。 */
  readonly topology: GRushRoomTopology;
  readonly peers: GRushPeer[];
  readonly hostPeerId: number;
  readonly transport: string;
  readonly isClosed: boolean;
  isHost(): boolean;
  serverTimeMs(): number;
  lastSeqFrom(peerId: number): number;
  on<K extends keyof GRushRoomEvents>(
    name: K,
    handler: (event: GRushRoomEvents[K]) => void,
  ): () => void;
  send(payload: GRushPayload, options?: GRushSendOptions): GRushResult<true>;
  sendJson(value: unknown, options?: GRushSendOptions): GRushResult<true>;
  leave(): Promise<GRushResult<true>>;
}

export type GRushMockConfig = {
  signedIn: boolean;
  displayName: string;
  avatarUrl: string | null;
  grantProfileConsent: boolean;
  confirmPlayerStateReport: boolean;
  /** 受信箱の通報の確認でプレイヤーが押す答え。 */
  confirmInboxReport: boolean;
  /** 交換所の通報の確認でプレイヤーが押す答え。 */
  confirmTradeReport: boolean;
  unreliableDropRate: number;
  /** 満員を試すための、モックの部屋の人数の上限。部屋の定員（`join` の `maxPeers`）より小さければこちらが効く。既定 100。 */
  maxPeers: number;
  shareAvailable: boolean;
  shareStatus: GRushShareStatus;
  locale: string | null;
  /** `launch` が返す起動パラメータ。モックは GameRush の制限で確かめずにそのまま返す。 */
  launchParams: Record<string, string>;
  /**
   * `launch` が返す招待の部屋。招待から開いたときを試すのに使う。`mode` と `roomCode` の形が `join` の規則に
   * 合わなければ `null` として返す。既定 `null`。
   */
  launchInvite: GRushLaunchInvite | null;
  /** `net.invite` の答え。`"cancelled"` のときだけ送らずに閉じたことにし、ほかの値では送ったことにする。既定 `"sent"`。 */
  inviteStatus: GRushInviteStatus;
  /**
   * `net.invite` で送ったことにする人数。部屋の空いた席の数と 30 の小さいほうまでに絞り、0 になれば
   * `"cancelled"` を返す。既定 1。
   */
  inviteCount: number;
  /**
   * `net.lobby` が返す数。mode ごとに `{ openRooms, waitingPeers }` を置く（例: `{ duel: { openRooms: 1, waitingPeers: 1 } }`）。
   * 置いていない mode は 0 と 0。部屋の設定によらず同じ数を返す。既定は空。
   */
  lobby: Record<string, { openRooms?: number; waitingPeers?: number }>;
  /** `false` にすると、`shop.products` が `enabled: false` の空を返し、`shop.purchase` が `unsupported` で失敗する（Android のアプリと LINE と同じ）。既定 `true`。 */
  shopEnabled: boolean;
  /**
   * `shop.products` が返す商品。sku・名前がそろわないものと、価格が `GRush.SHOP_PRICES_JPY` のどれでもないものと、
   * `type` が `"permanent"`・`"consumable"`・`"lottery"` のどれでもないものと、GameRush が受け付けない抽選は外す。
   * `type` を省くと `"permanent"`。既定は空。
   */
  shopProducts: GRushMockShopProduct[];
  /**
   * 抽選で必ず当てるアイテムの sku。その抽選の中身に無い sku と `null` では、確率どおりに引く。かぶったときの扱いを
   * 試すのに使う。配列にすると、多連の 1 回目・2 回目…に当てるアイテムを順に決める（単発は先頭を使い、配列に無い回と
   * 中身に無い sku の回は確率どおりに引く）。既定 `null`。
   */
  shopLotteryDraw: string | string[] | null;
  /**
   * `shop.purchase` の答え。`"purchased"` では、iOS のアプリと同じく付与を `pending` に積んで `purchased` と渡した `sku` を
   * 返す。`"cancelled"` と `"pending"` にすると付与せずにその値を返す。`"redirecting"` は非推奨で、GameRush はこの値を
   * 返さない（モックは付与を積んで `redirecting` を返し、`onPending` を呼ぶ）。既定 `"purchased"`。
   */
  shopPurchaseStatus: "purchased" | "pending" | "cancelled" | "redirecting";
  /**
   * GameRush で定めたトロフィーに見立てる並び。`achievements.list` はこの順に返し、`achievements.unlock` はここにある `key` と
   * `grush.json` で宣言した `key` だけを受ける。`key` の形が合わないものと、前のものと同じ `key` のものは外す。
   * 自動で読んだ `grush.json` の同じ `key` はこちらを使い、`loadManifest` で同じ `key` を宣言すると、そちらの定義で
   * 置き換わる。新しい `key` はこの並びの後ろに付く。獲得の記録は
   * モックが持ち、`reset()` で消える。既定は空。
   */
  achievements: GRushMockAchievement[];
  /**
   * Studio で定めたログインボーナスに見立てる並び。`rewards.claim` と `rewards.getStatus` は、ここにある `key` だけを受ける。
   * GameRush で作れないもの（`key`・`period`・`resetHour` の形が合わないもの、前のものと同じ `key` のもの、10 件を超えた
   * 分）は外す。受け取りの記録はモックが持ち、`resetReward(key)` と `reset()` で消える。ページを読み直しても消える。
   * 同じ `key` の `period` か `resetHour` を変えると、作り直したものとして扱い、前の記録を使わない。既定は空。
   */
  rewards: GRushMockReward[];
  /**
   * Studio で始めた A/B テストに見立てる並び。`experiments.getVariant` は、ここにある `key` だけを受ける。GameRush で作れない
   * もの（`key`・`variants`・`variant` の形が合わないもの、前のものと同じ `key` のもの、20 件を超えた分）は外す。割り当てた
   * 変種はページを読み直しても変わらず、`reset()` で引き直す。既定は空。
   */
  experiments: GRushMockExperiment[];
};

export interface GRushMockPeer {
  readonly index: number;
  readonly pseudoId: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  on(name: "message", handler: (message: GRushMessage) => void): () => void;
  send(payload: GRushPayload, options?: GRushSendOptions): void;
}

export interface GRushMock {
  config: GRushMockConfig;
  defineLeaderboard(
    key: string,
    options?: Partial<Omit<GRushLeaderboardDefinition, "key">> & { enabled?: boolean },
  ): void;
  /**
   * `grush.json` の中身（オブジェクトか JSON の文字列）でモックのランキングの枠とトロフィーを宣言し、宣言した key を返す。
   * アップロードと同じ規則で読み、誤りは `invalidParams` で返す。報酬の画像は、パスの形だけを確かめる。同じ key を
   * `defineLeaderboard` や `config.achievements` で置いてあっても、こちらの定義で置き換える。トロフィーの文言は、モックの
   * 言語、日本語、英語、GameRush の言語の並びの順で、書いてある最初の言語を選ぶ。トロフィーの宣言は足していき、前に宣言して
   * 今回書かなかったトロフィーは残る。
   * これを呼ぶと、ページの隣の `grush.json` は自動では読まない。v0.32.0 から。
   */
  loadManifest(
    manifest: GRushManifest | string,
  ): GRushResult<{ leaderboards: string[]; achievements: string[] }>;
  /**
   * `loadManifest` と同じく宣言し、ランキングの枠の key だけを返す。v0.32.0 からトロフィーも宣言する。
   */
  loadLeaderboards(manifest: GRushManifest | string): GRushResult<string[]>;
  addRival(
    key: string,
    displayName: string,
    value: number,
    options?: { avatarUrl?: string | null; isGuest?: boolean },
  ): void;
  definePlayerState(
    pseudoId: string,
    payload: JsonValue,
    options?: { hidden?: boolean; rating?: number | null },
  ): void;
  /**
   * `playerState.onPreview` の `handler` に、確認用の表示の状態を渡す。渡すのは呼び出しの後（非同期）で、
   * `handler` が無ければ次に登録したときに渡す。`revision` は省略すると 1、`rating` は省略すると `null`。
   * 形が合わなければ何もせず `false`。
   */
  previewPlayerState(
    pseudoId: string,
    payload: { [key: string]: JsonValue },
    options?: { revision?: number; rating?: number | null },
  ): boolean;
  /**
   * 閲覧中のプレビューを始める（`true`）・終える（`false`）。`preview.isActive()` が変わり、`preview.onChange`
   * の `handler` を呼ぶ。同じ値なら何もしない。`reset()` で `false` に戻る。
   * GameRush はプレビューの間、スコアの送信などを断るが、モックは断らない。
   */
  setPreview(active: boolean): void;
  /** `motion.permission()` が返す状態を決める。既定は `"granted"`。知らない値なら何もせず `false`。 */
  setMotionPermission(state: GRushMotionPermission): boolean;
  /** 届ける値の `screenAngle` の既定と `motion.screenAngle()` を決める。既定は `0`。 */
  setScreenAngle(angle: GRushScreenAngle): boolean;
  /**
   * `motion.onMotion` の `handler` に値を届ける。モックはセンサーを読まない。省いた `screenAngle` は `setScreenAngle` の値。
   * 読むのは知っている欄だけ。許可が `"granted"` でないときと、数の値が1つも無いときは届けず `false`。
   */
  emitMotion(
    reading: Partial<Omit<GRushMotionReading, "screenAngle">> & { screenAngle?: GRushScreenAngle },
  ): boolean;
  /** `motion.onOrientation` の `handler` に値を届ける。届け方は `emitMotion` と同じ。 */
  emitOrientation(
    reading: Partial<Omit<GRushOrientationReading, "screenAngle">> & {
      screenAngle?: GRushScreenAngle;
    },
  ): boolean;
  /**
   * モックの相手の疑似 ID。それぞれ rating 付きの公開プレイヤー状態を持ち、届いたメッセージを同じ
   * `kind` と `payload` で送り返す。`reset()` の後は、最初の相手からのメッセージ1通と、受付中の出品を2件持つ。
   */
  readonly rivals: readonly string[];
  /** `from` から自分の受信箱へメッセージを届ける。形が受信箱の縛りに合わなければ `false`。 */
  receiveInbox(from: string, kind: string, payload: GRushPayloadObject): boolean;
  /** `from` の出品を作る。`toSelf` で自分宛ての指名の出品になる。形が縛りに合わなければ `null`。 */
  offerTrade(
    from: string,
    offer: GRushPayloadObject,
    want: GRushPayloadObject,
    options?: { offerKey?: string; wantKey?: string; toSelf?: boolean; expiresInSec?: number },
  ): GRushTrade | null;
  /** 自分の出品を `by`（省略すると最初の相手）が受ける。結果は受諾の `outcome` と同じ。 */
  acceptTrade(tradeId: string, give: GRushPayloadObject, by?: string): GRushTradeOutcome;
  /** 受付中の出品をいま期限切れにする。 */
  expireTrade(tradeId: string): boolean;
  addPeer(displayName: string, avatarUrl?: string | null): GRushMockPeer | null;
  removePeer(peer: GRushMockPeer): void;
  /**
   * 自分がいる部屋に、部屋が1通を捨てたときの `error` を届ける。届け方は本番と同じく非同期で、
   * 部屋は閉じない。部屋にいなければ何もせず `false` を返す。
   */
  raiseRoomError(code: GRushRoomErrorCode, message: string): boolean;
  /**
   * `key` のログインボーナスの受け取りの記録を消し、もう一度受け取れるようにする。回数と連続も最初に戻る。Studio の
   * 「自分の受け取りを消す」に当たる。記録が無ければ `false`。
   */
  resetReward(key: string): boolean;
  /** モックが受けた分析イベントの写し。直近の 200 件を古い順に返す。`reset()` で空になる。 */
  analyticsEvents(): GRushAnalyticsEvent[];
  reset(): void;
}

export interface GRushSdk {
  readonly VERSION: string;
  readonly CODES: { readonly [K in GRushCode]: K };
  readonly CHANNEL_RELIABLE: "reliable";
  readonly CHANNEL_UNRELIABLE: "unreliable";
  readonly EVERYONE: -1;
  readonly MAX_MESSAGE_BYTES: number;
  /** GameRush で作者が商品に付けられる価格（税込みの円）。小さい順。 */
  readonly SHOP_PRICES_JPY: readonly GRushShopPriceJpy[];
  readonly backend: GRushBackendKind;
  configure(settings: { backend?: GRushBackendSelection }): void;
  isAvailable(): boolean;
  protocolVersion(): number;
  player: {
    getSelf(): Promise<GRushResult<GRushPlayer>>;
    requestProfile(): Promise<GRushResult<GRushPlayer>>;
    revokeProfile(): Promise<GRushResult<GRushPlayer>>;
    /**
     * ゲストに GameRush のサインインのシートを出す。シートを出したら `"opened"` で、サインイン済みならシートを出さずに
     * `"alreadySignedIn"` で、どちらもすぐ解決する。シートの答えは待たない。プレイヤーがサインインすると GameRush は
     * ページを読み込み直し、ゲームは最初から起動し直すので、サインインできたかはこの結果では分からない。次の起動で
     * `getSelf()` の `isGuest` を見る。呼ぶ前にセーブしておく。
     * プレイヤーの操作（「サインインして続ける」のボタンなど）に応えて呼ぶ。ゲームのスライドが前面にないとき・
     * プレイヤーが別の画面（閲覧など）を見ているとき・ほかのシートが出ているときは `unavailable`。プレイヤーがシートを
     * サインインせずに閉じてから 3 分の間と、10 秒に 1 回より多く呼んだときは `rateLimited` で、待つ時間が分かれば
     * `retryAfterMs` が入る。シートを出せない面（埋め込みなど）と `protocolVersion` 16 未満の GameRush と
     * GameRush の外では `unsupported`。
     */
    requestSignIn(): Promise<GRushResult<GRushSignInResult>>;
  };
  time: {
    /**
     * GameRush のサーバの今の時刻を読む。端末の時計を進めても変わらないので、日替わりの判定に使う。ログインボーナスは
     * `rewards.claim` を使うと、受け取り済みかの記録と判定も GameRush が持つ。
     * 呼ぶたびにサーバへ問い合わせ、往復の時間の半分を足した値を返す。誤差は往復の時間の半分まで。
     * 読めなかったときに端末の時計で答えることはしない。サーバへ届かないときは `unavailable`、2 秒に 1 回より多く
     * 呼ぶと（続けて 3 回までは通る）`rateLimited`、`protocolVersion` 16 未満の GameRush と GameRush の外では
     * `unsupported`。読んだ値と端末の時計（`performance.now()` など、端末の時計の変更で動かないもの）との差を持てば、
     * 毎回問い合わせずに今の時刻を見積もれる。
     */
    getServerTime(): Promise<GRushResult<GRushServerTime>>;
  };
  notifications: {
    /**
     * GameRush の Studio で定めた通知（`key` はその名前。英小文字・数字・`_`・`-` の 32 文字まで）を、このプレイヤーに
     * ついて予約する。予約すると、その通知の起点が今になり、定めた時機（遊んでから決まった時間の後・翌日の決まった
     * 時刻）に GameRush が通知を届ける。`cancel` で取り消した通知も、もう一度届くようになる。何度呼んでも、起点が
     * 呼んだ時刻に進むだけ。通知を受け取るのは、サインインしていて、アプリで通知を有効にしているプレイヤーだけで、
     * 届くかどうかと届いた時刻はゲームには分からない。
     * ゲストは `signInRequired`、Studio で定めていない `key` は `notificationNotFound`、形の合わない `key` は
     * `invalidParams`、2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`、`protocolVersion` 17 未満の
     * GameRush と GameRush の外では `unsupported`。
     */
    schedule(key: string): Promise<GRushResult<GRushNotificationScheduleResult>>;
    /**
     * このプレイヤーについて、Studio で定めた通知（`key`）を取り消す。取り消した通知は、次に `schedule` を呼ぶまで
     * このプレイヤーには届かない。失敗の `code` は `schedule` と同じ。
     */
    cancel(key: string): Promise<GRushResult<GRushNotificationScheduleResult>>;
  };
  achievements: {
    /**
     * GameRush の Studio か `grush.json` で定めたトロフィー（`key` はその名前。英小文字・数字・`_`・`-` の 32 文字まで）を、このプレイヤーに
     * ついて獲得する。何をしたら獲得かはゲームが決め、GameRush は獲得を記録する。
     *
     * 獲得を受けるのは、プレイヤーがこのゲームをプレイしている間だけ。フィードでカードを眺めている間（閲覧中の
     * プレビューの間と、プレイしてから閲覧へ戻った後を含む）は、獲得済みのトロフィーでも `unavailable`。起動した直後には
     * 呼ばず、プレイ中に条件を満たしたときに呼ぶ。
     *
     * 同じトロフィーは何度獲得しても失敗にならない。初めて獲得した呼び出しだけ `newlyUnlocked` が `true` で、獲得済みのトロフィー
     * では `false` と初めて獲得した時刻が返る。獲得は 2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`
     * なので、獲得済みかどうかをまとめて知りたいときは `list()` で読み、獲得していないトロフィーだけを、条件を満たした
     * ときに送る。
     *
     * 初めて獲得したとき、GameRush は獲得のトースト（定めたタイトルと絵柄。ゲームからは渡せない）を出す。
     * 埋め込みでは出ず、GameRush のアプリの一部では見えないことがある。獲得の演出は GameRush のトーストだけに頼らず、
     * `newlyUnlocked` を見てゲームの中で出す。
     *
     * ゲストは `signInRequired`、定めていないか無効にした `key` は `achievementNotFound`、形の合わない `key` は
     * `invalidParams`、GameRush が獲得を記録できないときは `unavailable`、`protocolVersion` 19 未満の GameRush と
     * GameRush の外では `unsupported`。
     */
    unlock(key: string): Promise<GRushResult<GRushAchievementUnlockResult>>;
    /**
     * 定めた有効なトロフィーを、Studio の並びの順で返す（`grush.json` で新しく足したトロフィーは後ろに付く）。それぞれ、このプレイヤーが獲得したか（`unlocked`）と、初めて
     * 獲得した時刻（`unlockedAtMs`）を持つ。ゲストにも返り、どれも `unlocked` が `false`。フィードでカードを眺めて
     * いる間も読める。5 秒に 1 回より多く呼ぶと（続けて 2 回までは通る）`rateLimited`、`protocolVersion` 19 未満の
     * GameRush と GameRush の外では `unsupported`。
     */
    list(): Promise<GRushResult<GRushAchievement[]>>;
  };
  rewards: {
    /**
     * GameRush の Studio で定めたログインボーナス（`key` はその名前。英小文字・数字・`_`・`-` の 32 文字まで）の、今の期間の
     * 分を受け取る。受け取り済みかは GameRush がサーバの時計で判定して記録するので、端末の時計を進めても同じ期間に
     * 2回は受け取れない。何を渡すか（コインなど）はゲームが決め、`status` が `"claimed"` のときにゲームが付与する。
     *
     * `operationId`（1〜100 文字）には、受け取りごとに作った ID を渡す。呼ぶ前に ID をセーブし、付与をセーブするときに
     * 一緒に消す。付与をセーブする前にゲームが落ちても、次の起動で同じ ID で呼び直せば、同じ期間の間はもう一度
     * `"claimed"` が返り、付与し損ねない。次の期間に入ってから呼び直すと、その期間の受け取りになる。渡さなければ、
     * 呼び直しは `"alreadyClaimed"` になる。同じ ID の呼び出しを重ねると、どれにも `"claimed"` が返る。二重に付与しない
     * よう、前の呼び出しが終わって付与をセーブするまで、次を呼ばない。
     *
     * 受け取れるのは、プレイヤーがこのゲームをプレイしている間だけ。フィードでカードを眺めている間（閲覧中の
     * プレビューの間と、プレイしてから閲覧へ戻った後を含む）は `unavailable`。
     *
     * ゲストは `signInRequired`、Studio で定めていない `key` は `rewardNotFound`、形の合わない `key` と `operationId` は
     * `invalidParams`、GameRush が受け取りを記録できないときは `unavailable`、2 秒に 1 回より多く呼ぶと（続けて 5 回までは
     * 通る）`rateLimited`、`protocolVersion` 24 未満の GameRush と GameRush の外では `unsupported`。`protocolVersion` が 24
     * 以上でも、GameRush のアプリ側が古いと `unsupported` が返るので、対応しているかは結果で見分ける。
     */
    claim(
      key: string,
      options?: { operationId?: string },
    ): Promise<GRushResult<GRushRewardClaimResult>>;
    /**
     * ログインボーナス（`key`）を、受け取らずに今受け取れるかを読む。次に受け取れる時刻・回数・連続の数も返る。フィードで
     * カードを眺めている間も読める。失敗の `code` は `claim` と同じで、呼べる回数は `claim` と別に数える。
     */
    getStatus(key: string): Promise<GRushResult<GRushRewardStatus>>;
  };
  experiments: {
    /**
     * GameRush の Studio で作った A/B テスト（`key` はその名前。英小文字・数字・`_`・`-` の 32 文字まで）で、この
     * プレイヤーに出す変種を読む。割り当ては GameRush が決めて覚え、同じプレイヤーには同じ変種を返す。変種ごとの
     * プレイ時間などは GameRush が数えて Studio に出すので、ゲームは内容を出し分けるだけでよい。
     *
     * 起動の時に 1 回呼び、結果を持っておく。フィードでカードを眺めている間も、ゲストにも返る。失敗したときは、
     * 最初の変種（基準）と同じ内容で始める。
     *
     * Studio で作っていない `key` は `experimentNotFound`、形の合わない `key` は `invalidParams`、GameRush が割り当てを
     * 返せないときは `unavailable`、2 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`、`protocolVersion` 25
     * 未満の GameRush と GameRush の外では `unsupported`。`protocolVersion` が 25 以上でも、GameRush のアプリ側が古いと
     * `unsupported` が返るので、対応しているかは結果で見分ける。
     */
    getVariant(key: string): Promise<GRushResult<GRushExperimentVariant>>;
  };
  leaderboards: {
    list(): Promise<GRushResult<GRushLeaderboardDefinition[]>>;
    submit(
      key: string,
      value: number,
      options?: { metadata?: JsonValue; operationId?: string },
    ): Promise<GRushResult<GRushSubmitResult>>;
    top(
      key: string,
      options?: { limit?: number; offset?: number },
    ): Promise<GRushResult<GRushLeaderboardPage>>;
    aroundMe(key: string, options?: { range?: number }): Promise<GRushResult<GRushLeaderboardPage>>;
    friends(key: string, options?: { limit?: number }): Promise<GRushResult<GRushLeaderboardPage>>;
  };
  playerState: {
    getMine(): Promise<GRushResult<GRushPlayerState | null>>;
    setMine(
      payload: { [key: string]: JsonValue },
      baseRevision?: number,
      options?: GRushPlayerStateWriteOptions,
    ): Promise<GRushResult<GRushPlayerState>>;
    /**
     * 他プレイヤーの状態を疑似 ID で引く。`onPreview` を購読していないと、GameRush は他プレイヤーの状態を
     * `previewRequired` で断ることがある。
     */
    get(pseudoIds: string[]): Promise<GRushResult<GRushPlayerState[]>>;
    report(pseudoId: string): Promise<GRushResult<boolean>>;
    /**
     * 相手探し。同じゲームの他プレイヤーの公開状態をランダムに返す。自分と運営が伏せた状態は返らず、
     * 名前も返らない。`protocolVersion` 7 未満の GameRush では `unsupported`。`onPreview` を購読していないと
     * `previewRequired` で断られることがある。
     */
    sample(options?: GRushSampleOptions): Promise<GRushResult<GRushPlayerState[]>>;
    /**
     * GameRush の確認用の表示で、ある公開プレイヤー状態がほかのプレイヤーにどう見えるかを描くよう頼まれたときに
     * `handler` を呼ぶ。他プレイヤーの状態を描くときと同じ見た目で描く。返り値は解除関数。
     *
     * 同じ状態は1回だけ渡る。登録より先に届いていた状態は、登録したときに渡る。それより後に足した `handler` には
     * 渡らないので、起動したらすぐ登録する。`handler` が例外を投げると、GameRush には描けなかったと伝わる。
     * ふだんのプレイでは呼ばれない。`protocolVersion` 10 未満の GameRush と GameRush の外では呼ばれない。
     * `configure({ backend })` でバックエンドを切り替えても購読は続く。
     */
    onPreview(handler: (state: GRushPlayerState) => void): () => void;
  };
  /**
   * 受信箱。同じゲームの疑似 ID 宛てに、小さい構造化メッセージ（非同期対戦の結果の通知など）を送り、
   * 受け取る。`payload` の文字列は識別子だけで、文章や画像は送れない（{@link GRushPayloadValue}）。
   * 利用者どうしの文章や画像のやりとりには使わない。`protocolVersion` 7 未満の GameRush では `unsupported`。
   */
  inbox: {
    /**
     * 詰めた JSON で 1KB までの `payload` を送る。`kind` は `^[A-Za-z0-9._:-]{1,32}$`。
     * 同じゲームの疑似 ID でない宛先は `invalidParams`、送りすぎ（毎時・毎日の上限）は `rateLimited` で、時間が経てば
     * 回復する。待つ時間が分かれば `retryAfterMs` が入る。
     */
    send(to: string, kind: string, payload: GRushPayloadObject): Promise<GRushResult<boolean>>;
    list(options?: GRushInboxListOptions): Promise<GRushResult<GRushInboxPage>>;
    /** 既読にし、更新した件数を返す（50 件まで）。 */
    markRead(ids: string[]): Promise<GRushResult<number>>;
    /** 消し、消した件数を返す（50 件まで）。 */
    remove(ids: string[]): Promise<GRushResult<number>>;
    /**
     * メッセージを通報する。確認は GameRush が出し、承諾されたら `true`。通報すると送り手を
     * ブロックし、その相手のメッセージと出品は見えなくなる。ゲストは `signInRequired`。
     */
    report(messageId: string): Promise<GRushResult<boolean>>;
  };
  /**
   * 交換所。プレイヤーがアイテムを出品し、同じゲームの別のプレイヤーが受ける。アイテムの正当性は
   * GameRush が確かめず、交換が片方だけ成立しないことと、終わった取引を取りこぼさないことだけを保証する。
   * `offer`・`want`・`give` の文字列は識別子だけで、文章や画像は送れない（{@link GRushPayloadValue}）。
   * 利用者どうしの文章や画像のやりとりには使わない。
   *
   * 取りこぼさないために、次の順で使う。
   * 1. 出品の前に、出すアイテムを手元のセーブで仮置き（使えない状態）にする。
   * 2. `operationId` をセーブに保存してから `create` する。
   * 3. 応答が失われたら、同じ `operationId` で `create` を呼び直す。
   * 4. `mine()` の `pending` をセーブに反映し、クラウドセーブに保存してから `ack` する。
   * 5. 反映済みの取引 ID をセーブに持ち、同じ取引を二度反映しない。
   *
   * `protocolVersion` 7 未満の GameRush では `unsupported`。
   */
  trade: {
    /**
     * 受付中の出品が 10 件あるときは `invalidParams`（待っても直らない。取り下げるか、成立・期限切れを待つ）。
     * 毎日 30 件の出品の上限は `rateLimited` で、時間が経てば回復する。待つ時間が分かれば `retryAfterMs` が入る。
     */
    create(options: GRushTradeCreateOptions): Promise<GRushResult<GRushTrade>>;
    list(options?: GRushTradeListOptions): Promise<GRushResult<GRushTradePage>>;
    mine(): Promise<GRushResult<GRushMyTrades>>;
    /**
     * 出品を受ける。先に取られた・期限切れ・取り下げ・見えない出品はエラーではなく `outcome` で返る。
     * 同じ取引への再送は `matched` を返す。`give` は詰めた JSON で 2KB まで。
     */
    accept(tradeId: string, give: GRushPayloadObject): Promise<GRushResult<GRushTradeAcceptResult>>;
    /** 自分の受付中の出品を取り下げる。終わっていれば今の状態を返す。 */
    cancel(tradeId: string): Promise<GRushResult<GRushTrade>>;
    /** `pending` の取引の受け取りを確かめ、記録した件数を返す（50 件まで）。 */
    ack(ids: string[]): Promise<GRushResult<number>>;
    /**
     * 出品を通報する。確認は GameRush が出し、承諾されたら `true`。通報すると出品者をブロックし、
     * その相手のメッセージと出品は見えなくなる。ゲストは `signInRequired`。
     */
    report(tradeId: string): Promise<GRushResult<boolean>>;
  };
  /**
   * 作者のアイテムの販売。作者が Studio か API キーで登録した商品を、プレイヤーが iOS のアプリで買う。Web の GameRush では
   * 商品の一覧と受け取り（`pending`・`ack`・`owned`）が使え、`purchase` はアイテムをアプリで買えることを出して `cancelled` を返す。
   * 商品の種類は買い切り（`permanent`）と消費（`consumable`）の 2 つ。消費のアイテムを、ゲーム内通貨（ほかのアイテムや
   * 機能と交換する対価）と抽選（偶然で中身が決まる仕組み）に使ってはならない。
   * サーバが保証するのは、払ったプレイヤーにアイテムが届くことまで。ゲームの中での使用は改ざんを防げない。
   *
   * 取りこぼさないために、次の順で使う。
   * 1. `purchase` を呼ぶ前にセーブしておく。
   * 2. 起動したときと、`purchase` が `purchased` を返したときに `pending` を読む。
   * 3. 届いたアイテムをセーブに反映して保存してから `ack` する。`ack` は「ゲームへ届けた」ことを表し、するまで `pending` に残る。
   * 4. 反映した付与の ID をセーブに持ち、同じ付与を二度反映しない。消費のアイテムは `owned` で組み直せないので、特に大事。
   *
   * `protocolVersion` 12 未満の GameRush と GameRush の外では、どれも `unsupported`。
   */
  shop: {
    /** 商品の一覧。Android のアプリと LINE では `enabled: false` の空。 */
    products(): Promise<GRushResult<GRushShopProducts>>;
    /**
     * 商品を買う。買えるのは iOS のアプリ。Web の GameRush では、アイテムをアプリで買えることを出して `cancelled` を返す
     * （作者のテスト購入は `purchased`）。Android のアプリと LINE では `unsupported`。
     * 消費と抽選の商品は何度でも買え、`alreadyOwned` にならない。sku の形が違えば GameRush へ
     * 送らずに `invalidParams`。iOS のアプリのゲストは `signInRequired`。
     */
    purchase(sku: string): Promise<GRushResult<GRushShopPurchaseResult>>;
    /**
     * 抽選を多連で買う。1 回の購入で、商品の `multi.count` 回を続けて引き、`multi.priceJpy` を支払う。引いた回数ぶんの
     * 付与が `pending` に入る（付与の ID は 1 回ごとに別）ので、`purchase` と同じく `pending` を読んで反映し `ack` する。
     * 多連の無い抽選と、抽選でない商品に呼ぶと `unavailable`。買える面と、sku の形・ゲストの扱いは `purchase` と同じ。
     * `protocolVersion` 20 未満の GameRush と GameRush の外では `unsupported`。
     */
    purchaseMulti(sku: string): Promise<GRushResult<GRushShopPurchaseMultiResult>>;
    /** 届いたが、まだ `ack` していない付与（古い順に、1 回に最大 100 件）。`ack` したら、残りがあればもう一度読む。 */
    pending(): Promise<GRushResult<GRushShopGrant[]>>;
    /**
     * 付与の受け取りを確かめ、記録した件数を返す。`ids` が 1〜100 件の付与 ID（uuid）でなければ、GameRush へ送らずに
     * `invalidParams`。
     */
    ack(ids: string[]): Promise<GRushResult<number>>;
    /**
     * このプレイヤーがこのゲームで持っている買い切りのアイテムを、アイテムごとに 1 件。返金された付与と、消費のアイテムの
     * 付与は入らない。
     */
    owned(): Promise<GRushResult<GRushShopOwnedGrant[]>>;
    /**
     * 付与の合図の受け口を登録する。返り値は解除関数。GameRush はこの合図を送らないので、`handler` は呼ばれない。
     * 登録しても失敗にはならない。
     * @deprecated 届いたアイテムは、起動したときと `purchase` が `purchased` を返したときに `pending` を読んで受け取る。
     */
    onPending(handler: (event: GRushShopPendingEvent) => void): () => void;
  };
  cloudSave: {
    /**
     * スロットのセーブを読む。無ければ `null`。`fallback: "local"` のとき、サインイン済みでクラウドに
     * 無ければ端末のセーブを返す。別のアカウントのものと分かっている端末のセーブは返さず、どのアカウントか
     * 分からないまま書いたものは返す。サインインを確かめられないときは、どのアカウントで書いたかに関係なく
     * 端末のセーブを返す。
     */
    load(
      slot?: string,
      options?: GRushCloudSaveOptions,
    ): Promise<GRushResult<GRushCloudSave | null>>;
    /**
     * スロットへ書く。`fallback: "local"` のとき、クラウドへ書けたら、同じスロットの、このプレイヤーの
     * 端末のセーブと、どのアカウントのものか分からない端末のセーブを消す。
     * サインイン後の書き込みが `conflict` になったら、`load` してから書き直す。
     */
    save(
      payload: JsonValue,
      slot?: string,
      options?: GRushCloudSaveWriteOptions,
    ): Promise<GRushResult<GRushCloudSave>>;
    /**
     * スロットを消す。`fallback: "local"` のとき、クラウドで消せたら、同じスロットの、このプレイヤーの
     * 端末のセーブと、どのアカウントのものか分からない端末のセーブも消す。サインインを確かめられない
     * ときは、どのアカウントで書いたかに関係なく端末のセーブを消す。
     */
    remove(slot?: string, options?: GRushCloudSaveOptions): Promise<GRushResult<true>>;
  };
  share: {
    share(options?: GRushShareOptions): Promise<GRushResult<GRushShareResult>>;
    isAvailable(): Promise<boolean>;
  };
  locale: {
    get(): Promise<GRushResult<GRushLocale>>;
    current(): GRushLocale | null;
    /**
     * 表示言語が変わったときに `handler` を呼ぶ。返り値は解除関数。
     * `configure({ backend })` でバックエンドを切り替えても購読は続く。
     */
    onChange(handler: (locale: GRushLocale) => void): () => void;
  };
  /**
   * 起動パラメータ。シェアしたリンクから特定のアイテムやステージへ飛ばすのに使う。
   *
   * 値は誰でも作れるリンクから来る。存在するか・持っているか・解放済みかをゲームの側で確かめてから使い、
   * 確かめられなければ無視する。
   *
   * 渡るのは、プレイヤーが最初に開いたスライドのゲームだけ。別のゲームへスワイプして戻ったときは空。
   * フィードではページを読み直すと空になるが、単体表示や埋め込みでは読み直すと同じ値がまた渡ることが
   * あるので、何度渡っても困らないように書く。`protocolVersion` 8 未満の GameRush と GameRush の外では、`get` は
   * `unsupported`、`current` は `null`。
   */
  launch: {
    /** 起動パラメータが届くまで待って返す。パラメータの無い起動では `params` が空。 */
    get(): Promise<GRushResult<GRushLaunch>>;
    /** 届いていれば起動パラメータ、まだなら `null`（同期。結果オブジェクトではない）。 */
    current(): GRushLaunch | null;
  };
  /**
   * 閲覧中のプレビュー。GameRush は、対応を名乗ったゲームを、閲覧モードのカードに出している間も止めずに
   * 音を消して動かすことがある。その間は、操作が無くても動くタイトルやデモを見せ、セーブしない。
   *
   * 対応を名乗るには、ゲームの HTML の `<head>` に `<meta name="grush-preview" content="on">` を置く。
   * 印の無いゲーム、プレビューを持たない GameRush、GameRush の外では、`isActive` はいつも `false` で、
   * `onChange` は呼ばれない。
   */
  preview: {
    /** 今がプレビューの間なら `true`（同期。結果オブジェクトではない）。 */
    isActive(): boolean;
    /**
     * プレビューが始まったとき（`true`）と、プレイヤーがプレイを始めたとき（`false`）に `handler` を呼ぶ。
     * 返り値は解除関数。登録した時点の状態では呼ばないので、最初の状態は `isActive()` で読む。
     * `configure({ backend })` でバックエンドを切り替えても購読は続く。
     */
    onChange(handler: (active: boolean) => void): () => void;
  };
  /**
   * 端末の傾きと動き（加速度センサーとジャイロ）。センサーの許可は GameRush 全体で求め、ゲームごとには聞かない。
   * 値はゲームの画面の軸で届くので、強制横画面のゲームや横に持った端末でも、画面の上が `y` の正になる。
   *
   * 値が届くのは、ゲームが前面で動いている間だけ。止めている間と閲覧中のプレビューの間は届かない。
   * `protocolVersion` 21 未満の GameRush と GameRush の外では、`permission()` は `"unavailable"` で、`handler` は呼ばれない。
   */
  motion: {
    /**
     * 今わかっている許可の状態（同期。結果オブジェクトではない）。iOS では、ほかのゲームで許可済みでも、
     * 購読するか `requestPermission()` を呼んで確かめ終わるまでは `"prompt"`。始めの判断には `requestPermission()` を使う。
     */
    permission(): GRushMotionPermission;
    /**
     * 許可を求めて状態を返す。GameRush のどこかで許可済みなら、タップの外でも `"granted"` になる。
     * iOS で許可がまだ無いと `"prompt"` を返し、プレイヤーがゲームの画面を次にタップしたときに GameRush が求め直す。
     * `onMotion`・`onOrientation` の登録でも同じことが起きるので、案内が要らなければ呼ばなくてもよい。
     */
    requestPermission(): Promise<GRushMotionPermission>;
    /** 今のゲームの画面の向き（同期）。 */
    screenAngle(): GRushScreenAngle;
    /**
     * 加速度と回転の速さを受ける。端末の多くは 1 秒に約 60 回届く。返り値は解除関数で、最後の `handler` を外すと
     * GameRush はセンサーを止める。`configure({ backend })` でバックエンドを切り替えても購読は続く。
     */
    onMotion(handler: (reading: GRushMotionReading) => void): () => void;
    /** 端末の向きの角度を受ける。届き方は `onMotion` と同じ。 */
    onOrientation(handler: (reading: GRushOrientationReading) => void): () => void;
  };
  screen: {
    /**
     * ゲームの画面を横向き（`"landscape"`）か縦向き（`"portrait"`）に切り替える。呼ぶまでの向きは、
     * 作品の基準解像度（Studio で入力した値。空欄なら、`index.html` で `width` と `height` の属性を
     * 書いた最初の `<canvas>` の値）が横長なら横向き、それ以外は縦向き。canvas の大きさを CSS か JavaScript で決めるゲームと、
     * HTML の部品で画面を組んだゲームは縦向きで始まるので、横長なら起動したらすぐ呼ぶ。
     * ゲームを開き直すと、その始めの向きに戻る。
     *
     * 横向きにすると、GameRush はゲームの画面を 90 度回して横長に見せ、スマートフォンを横に持って遊べるようにする。
     * 左右どちらの横向きに持っても、ゲームの下が地面の側に来る（画面の向きをロックした端末では、アプリは 1.17.0 から。
     * iOS のブラウザと LINE では、持つ向きに合わせられずに時計回りに回すことがある）。ゲームから見ると、画面の幅と高さが
     * 入れ替わって `resize` が届くだけなので、canvas の大きさは `resize` のたびに合わせ直す。左右の持ち替えでは、幅と高さが
     * 変わらないので届かない。端末を横に倒して画面がもう横長になっている間と、パソコンでは回さない。
     *
     * 結果は受け取った向きで、画面が回ったかどうかではない。画面の形は `innerWidth` と `innerHeight` で見る。
     * ほかの値は `invalidParams`、0.5 秒に 1 回より多く呼ぶと（続けて 5 回までは通る）`rateLimited`、
     * `protocolVersion` 23 未満の GameRush と GameRush の外では `unsupported`。`protocolVersion` が 23 以上でも、
     * アプリ側が古いと `unsupported` が返る。
     */
    setOrientation(
      orientation: GRushScreenOrientation,
    ): Promise<GRushResult<GRushScreenOrientationResult>>;
  };
  /**
   * 作者のアナリティクスへ送るイベント。ほかの API と違い、どれも同期で `boolean` を返し、例外を投げない。
   * `true` は GameRush へ渡したことで、保存されたことではない。形が不正なとき、`protocolVersion` 6 未満の
   * GameRush、GameRush の外では `false`。名前・値・field にプレイヤーを識別できる情報を入れない。
   *
   * `true` でも保存されないもの: 遊び始めるまでに溜めた 30 件を超えた分（これは `false`）のほか、遊び始めた後に
   * GameRush 本体が掛ける上限（500ms に1件、まとめて最大 30 件、送る前の列は合計 200 件）を超えた分、
   * セッションあたりの上限（オンボーディングを含むファネルのステップ 200 件・カスタムイベント 500 件・
   * エコノミー 500 件）を超えた分、送れなかった分。オンボーディングとファネルの同じステップは、1セッション
   * （ページを読み直しても続く）で最初の1回だけが残る。
   */
  analytics: {
    /** オンボーディングのステップ。`step` は 1〜100 の整数。 */
    logOnboardingStep(
      step: number,
      stepName?: string | null,
      options?: GRushAnalyticsOptions,
    ): boolean;
    /**
     * ファネルのステップ。`funnel` と `funnelSessionId` は英数字と `._:-` で 64 文字まで。同じファネルを
     * 1つのプレイで何度も通るなら、通るたびに別の `funnelSessionId` を渡す。
     */
    logFunnelStep(
      funnel: string,
      funnelSessionId: string | null | undefined,
      step: number,
      stepName?: string | null,
      options?: GRushAnalyticsOptions,
    ): boolean;
    /** カスタムイベント。`value` は省略で 1、絶対値 1e9 まで。 */
    logCustomEvent(name: string, value?: number, options?: GRushAnalyticsOptions): boolean;
    /**
     * 通貨の入手（`"source"`）と消費（`"sink"`）。`amount` は正の値、`endingBalance` はその後の残高で必須。
     * `currency` と `transactionType` は英数字と `._:-` で 32 文字まで。
     */
    logEconomyEvent(
      flowType: GRushEconomyFlowType,
      currency: string,
      amount: number,
      endingBalance: number,
      transactionType: GRushEconomyTransactionType,
      options?: GRushEconomyOptions,
    ): boolean;
    /** GameRush の中で動いていて、分析イベントを送れるか。 */
    isAvailable(): boolean;
  };
  net: {
    /**
     * 部屋へ入る。同じ `mode` と定員と形の部屋を選ぶ。`targetRoomSize` は部屋の目安の人数で、1〜定員の整数。
     * 渡すと、新しい部屋から最大 8 部屋を確かめ、目安に届いていない部屋のうち最も人数の少ない部屋へ入る。
     * 確かめた部屋がどれも目安以上なら新しい部屋ができる。範囲の外は `invalidParams`。`roomCode` で部屋を
     * 指定したときは、指定した部屋へ入り、その部屋が違う定員か形で既にあれば `invalidParams`。`roomCode` を渡した
     * `join` が作った部屋は、`roomCode` を渡さない `join` の候補にならない（部屋の数が上限のときも）。目安を知らない版の
     * GameRush では無視され、ゲームからは見分けられない。定員と形を知らない古い GameRush のアプリでは、定員と形が
     * 無視されて 8 人の `mesh` の部屋へ入るので、入った部屋は `room.maxPeers` と `room.topology` で確かめる。
     */
    join(options?: GRushJoinOptions): Promise<GRushResult<GRushRoom>>;
    readonly room: GRushRoom | null;
    /**
     * 今いる部屋へ、相互フォローの相手を招く。GameRush が相手を選ぶシートを出し、プレイヤーが送るか閉じると解決する。
     * 招く部屋は今入っている部屋で、ゲームは部屋も相手も選べず、送った人数だけを受け取る。招かれた人が通知から開くと、
     * `launch` の `invite` にこの部屋が入る。部屋に居なければ `unavailable`、ゲストなら `signInRequired`、
     * シートを出せない面（埋め込みなど）と `protocolVersion` 13 未満の GameRush と GameRush の外では `unsupported`。
     * 5 秒に 1 回より多く呼ぶと `rateLimited`。GameRush が送れなかったとき（招待の上限・空いた席の不足など）は
     * シートの中に理由が出て、閉じると `cancelled` で解決する。ゲームのスライドが前面にないとき・プレイヤーが別の画面
     * （閲覧など）を見ているとき、送らずに閉じたスライドで閉じてから 60 秒の間は、シートを出さずにすぐ `cancelled` で
     * 解決する。シートを出している間もゲームは止まらない。
     */
    invite(): Promise<GRushResult<GRushInviteResult>>;
    /**
     * 部屋の相手のプロフィールを GameRush のシートで見せ、プレイヤーがその場でフォローできるようにする。`pseudoId` は
     * 部屋の `peers` の `pseudoId`。開けるのは、今の部屋に居る相手と、最近 30 分以内に同じ部屋に居た相手（新しい順に
     * 32 人まで）。部屋を出た後のリザルト画面からも開ける。プレイヤーがシートを閉じると `{ status: "closed" }` で
     * 解決し、相手の名前・ハンドル・フォローの関係と、プレイヤーがシートでしたことはゲームへ渡らない。
     * 疑似 ID の形でない値は `invalidParams`、ゲストなら `signInRequired`、この範囲に入らない相手と
     * 自分は `unavailable`、3 秒に 1 回より多く呼ぶと（続けて 2 回までは通る）`rateLimited`。シートを出せない面（埋め込みなど）と
     * `protocolVersion` 18 未満の GameRush と GameRush の外では `unsupported`。ゲームのスライドが前面にないとき・
     * プレイヤーが別の画面（閲覧など）を見ているとき、シートを閉じた（時間切れと前面の替わりを含む）スライドで、閉じてから
     * 15 秒の間は、シートを出さずにすぐ `closed` で解決する。シートを出している間もゲームは止まらない。
     */
    openPeerProfile(pseudoId: string): Promise<GRushResult<GRushPeerProfileResult>>;
    /**
     * 部屋に入らずに、mode と部屋の設定ごとに、人が待っていて席の空いている部屋の数（`openRooms`）と、そこで待っている
     * 人の数（`waitingPeers`）を読む。結果は `queries` と同じ順。1 回に 4 件まで。数えるのは `roomCode` を渡さない
     * `join` が今入りうる部屋だけで、`openRooms` は 8 で頭打ちになる。`roomCode` で作った部屋・不在（ゲームを見せて
     * いない）の人しか居ない部屋・満員の部屋は数えず、不在の人は `waitingPeers` に入れない。数え方の詳細は SDK ガイド
     * （https://gamerush.jp/sdk#multiplayer）。数は最長 5 秒前の値。今いる部屋は替わらず、部屋も作らない。
     * `queries` の形の誤り（`join` と同じ規則）は `invalidParams`、5 秒に 1 回より多く呼ぶと（続けて 3 回までは通る）
     * `rateLimited`、マルチプレイを使えない面と閲覧中のプレビューでは `unavailable`、`protocolVersion` 22 未満の GameRush と
     * GameRush の外では `unsupported`。`protocolVersion` が 22 以上でも、アプリ側が古いと `unsupported` が返る。
     * `unsupported` のときは数の表示を隠す。
     */
    lobby(queries: GRushLobbyQuery[]): Promise<GRushResult<GRushLobbyEntry[]>>;
  };
  mock: GRushMock;
}

export declare const VERSION: string;
export declare const CODES: GRushSdk["CODES"];
export declare const SHOP_PRICES_JPY: GRushSdk["SHOP_PRICES_JPY"];
export declare function createGRush(options?: { backend?: GRushBackendSelection }): GRushSdk;
export declare const GRush: GRushSdk;
export default GRush;

declare global {
  interface Window {
    GRush: GRushSdk;
    GRushSdk: GRushSdk;
  }
}
