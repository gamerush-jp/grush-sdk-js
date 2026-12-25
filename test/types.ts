import GRush, {
  createGRush,
  type GRushAchievement,
  type GRushJoinOptions,
  type GRushMessage,
  type GRushExperimentVariant,
  type GRushMockExperiment,
  type GRushMockReward,
  type GRushMotionPermission,
  type GRushMotionReading,
  type GRushRewardClaimResult,
  type GRushRewardClaimStatus,
  type GRushRewardStatus,
  type GRushRoom,
  type GRushRoomTopology,
  type GRushScreenAngle,
  type GRushShopDuplicatePolicy,
  type GRushShopItemType,
  type GRushShopOwnedGrant,
  type GRushScreenOrientation,
  type GRushSignInStatus,
  type JsonValue,
} from "../grush-sdk";

async function useSdk(): Promise<void> {
  const submitted = await GRush.leaderboards.submit("score", 10, { operationId: "run-1" });
  if (submitted.ok) {
    const rank: number | null = submitted.value.rank;
    void rank;
  } else {
    const code: string = submitted.code;
    void code;
  }

  const joined = await GRush.net.join({ mode: "duel", targetRoomSize: 4 });
  if (!joined.ok) return;
  const room: GRushRoom = joined.value;
  const options: GRushJoinOptions = {
    maxPeers: 12,
    topology: "hub",
    hostSelection: "auto",
    preferFriends: true,
  };
  // @ts-expect-error preferFriends is a boolean
  void GRush.net.join({ preferFriends: "yes" });
  void GRush.net.join(options);
  const maxPeers: number = room.maxPeers;
  const topology: GRushRoomTopology = room.topology;
  void maxPeers;
  void topology;
  // @ts-expect-error topology is mesh or hub
  void GRush.net.join({ topology: "star" });
  room.on("message", (message: GRushMessage) => {
    void message.json();
  });
  room.on("peerleave", (event) => {
    const index: number = event.index;
    void index;
  });
  room.on("error", (event) => {
    const code: string = event.code;
    const message: string = event.message;
    void code;
    void message;
  });
  room.send(new Uint8Array([1]), { channel: GRush.CHANNEL_UNRELIABLE, to: GRush.EVERYONE });

  if (await GRush.share.isAvailable()) {
    const shared = await GRush.share.share({ text: "Stage 3 clear", image: "screen" });
    const status: "opened" | "cancelled" | null = shared.ok ? shared.value.status : null;
    void status;
    await GRush.share.share({ image: { base64: "AAAA", mimeType: "image/png" } });
    await GRush.share.share({ image: new Uint8Array([1]) });
    await GRush.share.share({ text: "Stage 3 clear", launchParams: { stage: "3" } });
  }

  const language = await GRush.locale.get();
  const tag: string | null = language.ok ? language.value.locale : null;
  const langs: string[] = GRush.locale.current()?.languages ?? [];
  const stop: () => void = GRush.locale.onChange((next) => {
    const source: string = next.source;
    void source;
  });
  void tag;
  void langs;
  stop();

  const previewing: boolean = GRush.preview.isActive();
  const stopBrowsePreview: () => void = GRush.preview.onChange((active) => {
    const demo: boolean = active;
    void demo;
  });
  GRush.mock.setPreview(true);
  void previewing;
  stopBrowsePreview();

  const launched = await GRush.launch.get();
  const item: string | undefined = launched.ok ? launched.value.params.item : undefined;
  const params: Record<string, string> | undefined = GRush.launch.current()?.params;
  void item;
  void params;
  GRush.mock.config.launchParams = { item: "sword" };
  const invited = launched.ok ? launched.value.invite : null;
  if (invited) await GRush.net.join({ mode: invited.mode, roomCode: invited.roomCode });
  GRush.mock.config.launchInvite = { mode: "duel", roomCode: "ABCD23" };
  GRush.mock.config.inviteStatus = "cancelled";
  GRush.mock.config.inviteCount = 2;
  const sentInvite = await GRush.net.invite();
  const inviteCount: number =
    sentInvite.ok && sentInvite.value.status === "sent" ? sentInvite.value.count : 0;
  void inviteCount;
  // @ts-expect-error invite takes no room; GameRush invites to the room the player is in.
  await GRush.net.invite({ roomCode: "ABCD23" });
  const peer = GRush.net.room?.peers[0];
  if (peer) {
    const opened = await GRush.net.openPeerProfile(peer.pseudoId);
    const closed: "closed" | null = opened.ok ? opened.value.status : null;
    void closed;
  }
  // @ts-expect-error openPeerProfile takes the peer's pseudoId.
  await GRush.net.openPeerProfile();

  GRush.mock.config.lobby = { duel: { openRooms: 1, waitingPeers: 1 } };
  const lobby = await GRush.net.lobby([
    { mode: "duel", maxPeers: 2 },
    { mode: "coop", topology: "hub" },
  ]);
  const waiting: number = lobby.ok ? (lobby.value[0]?.waitingPeers ?? 0) : 0;
  const lobbyTopology: GRushRoomTopology | undefined = lobby.ok
    ? lobby.value[0]?.topology
    : undefined;
  void waiting;
  void lobbyTopology;
  // @ts-expect-error lobby takes the queries.
  await GRush.net.lobby();

  const turned = await GRush.screen.setOrientation("landscape");
  const orientation: GRushScreenOrientation | null = turned.ok ? turned.value.orientation : null;
  void orientation;
  // @ts-expect-error only "landscape" and "portrait" are orientations.
  await GRush.screen.setOrientation("auto");

  const asked = await GRush.player.requestSignIn();
  const signInStatus: GRushSignInStatus | null = asked.ok ? asked.value.status : null;
  const waitMs: number | undefined = asked.ok ? undefined : asked.retryAfterMs;
  void signInStatus;
  void waitMs;
  const serverNow = await GRush.time.getServerTime();
  const serverTimeMs: number = serverNow.ok ? serverNow.value.serverTimeMs : 0;
  void serverTimeMs;
  const scheduled = await GRush.notifications.schedule("daily");
  const isScheduled: boolean = scheduled.ok ? scheduled.value.scheduled : false;
  void isScheduled;
  const cancelled = await GRush.notifications.cancel("daily");
  if (!cancelled.ok && cancelled.code === "notificationNotFound") void cancelled.message;
  GRush.mock.config.achievements = [{ key: "first_clear", title: "First clear", icon: "flag" }];
  const unlocked = await GRush.achievements.unlock("first_clear");
  const newlyUnlocked: boolean = unlocked.ok ? unlocked.value.newlyUnlocked : false;
  const unlockedTitle: string | null = unlocked.ok ? unlocked.value.achievement.title : null;
  void newlyUnlocked;
  void unlockedTitle;
  if (!unlocked.ok && unlocked.code === "achievementNotFound") void unlocked.message;
  const achievements = await GRush.achievements.list();
  const listed: GRushAchievement[] = achievements.ok ? achievements.value : [];
  const unlockedAtMs: number | null = listed[0]?.unlockedAtMs ?? null;
  void unlockedAtMs;
  // @ts-expect-error an achievement carries only the fields the SDK documents.
  void listed[0]?.rewardKind;
  // @ts-expect-error unlock takes the key of the achievement.
  await GRush.achievements.unlock();
  const mockReward: GRushMockReward = { key: "daily-bonus", period: "daily", resetHour: 5 };
  GRush.mock.config.rewards = [mockReward, { key: "welcome", period: "once" }];
  const claimed = await GRush.rewards.claim("daily-bonus", { operationId: "op-1" });
  const claim: GRushRewardClaimResult | null = claimed.value;
  const claimStatus: GRushRewardClaimStatus | null = claim ? claim.status : null;
  const nextClaimAtMs: number | null = claimed.ok ? claimed.value.nextClaimAtMs : null;
  if (!claimed.ok && claimed.code === "rewardNotFound") void claimed.message;
  await GRush.rewards.claim("daily-bonus");
  const rewardStatus = await GRush.rewards.getStatus("daily-bonus");
  const status: GRushRewardStatus | null = rewardStatus.value;
  const claimable: boolean = rewardStatus.ok && rewardStatus.value.claimable;
  const rewardReset: boolean = GRush.mock.resetReward("daily-bonus");
  void [claimStatus, nextClaimAtMs, status, claimable, rewardReset];
  // @ts-expect-error claim takes the key of the login bonus.
  await GRush.rewards.claim();
  // @ts-expect-error a login bonus is claimed daily, weekly, monthly or once.
  GRush.mock.config.rewards = [{ key: "yearly", period: "yearly" }];

  const mockExperiment: GRushMockExperiment = {
    key: "onboarding",
    variants: [
      { key: "control", percent: 50 },
      { key: "short", percent: 50 },
    ],
    variant: "short",
  };
  GRush.mock.config.experiments = [mockExperiment];
  const tested = await GRush.experiments.getVariant("onboarding");
  const assigned: GRushExperimentVariant | null = tested.value;
  const variant: string = tested.ok ? tested.value.variant : "control";
  if (!tested.ok && tested.code === "experimentNotFound") void tested.message;
  void [assigned, variant];
  // @ts-expect-error the key is required.
  await GRush.experiments.getVariant();

  const loaded = await GRush.cloudSave.load("default", { fallback: "local" });
  if (loaded.ok && loaded.value) {
    const storage: "cloud" | "local" = loaded.value.storage;
    const synced: boolean = loaded.value.synced;
    void synced;
    void storage;
    await GRush.cloudSave.save(loaded.value.payload, "default", {
      baseRevision: loaded.value.revision,
      fallback: "local",
    });
  }
  await GRush.cloudSave.remove("default", { fallback: "local" });
  // @ts-expect-error fallback takes only "local".
  await GRush.cloudSave.load("default", { fallback: "cloud" });

  if (GRush.analytics.isAvailable()) {
    const logged: boolean = GRush.analytics.logOnboardingStep(1, "tutorial", {
      fields: { route: "a" },
    });
    void logged;
  }
  GRush.analytics.logFunnelStep("shop", null, 2, "open");
  GRush.analytics.logCustomEvent("boss_defeated");
  GRush.analytics.logCustomEvent("coins", 3, { fields: { stage: "1" } });
  GRush.analytics.logEconomyEvent("sink", "coin", 50, 120, "Shop", { itemSku: "sword" });
  GRush.analytics.logEconomyEvent("source", "gem", 1, 1, "daily_bonus");
  // @ts-expect-error flowType takes only "source" or "sink".
  GRush.analytics.logEconomyEvent("spend", "coin", 1, 0, "Shop");
  // @ts-expect-error field values are strings.
  GRush.analytics.logCustomEvent("x", 1, { fields: { level: 3 } });

  const sampled = await GRush.playerState.sample({ count: 5, minRating: 900, maxRating: 1100 });
  const ratings: (number | null)[] = sampled.ok ? sampled.value.map((state) => state.rating) : [];
  void ratings;
  await GRush.playerState.setMine({ level: 3 }, undefined, { rating: 1000 });
  await GRush.playerState.setMine({ level: 3 }, 2, { rating: null });
  const stopPreview: () => void = GRush.playerState.onPreview((state) => {
    const previewRating: number | null = state.rating;
    const previewPayload: JsonValue = state.payload;
    void previewRating;
    void previewPayload;
  });
  stopPreview();

  const sent = await GRush.inbox.send("p2", "result", { stage: 3, win: true, items: ["gem"] });
  const delivered: boolean = sent.ok && sent.value;
  void delivered;
  const page = await GRush.inbox.list({ unreadOnly: true, limit: 10 });
  if (page.ok) {
    const unread: number = page.value.unreadCount;
    const readAt: string | null = page.value.messages[0]?.readAt ?? null;
    const updated = await GRush.inbox.markRead(page.value.messages.map((message) => message.id));
    const count: number = updated.ok ? updated.value : 0;
    void unread;
    void readAt;
    void count;
  }

  const created = await GRush.trade.create({
    offer: { item: "sword", count: 1 },
    want: { item: "gem", count: 3 },
    offerKey: "sword",
    operationId: "listing-1",
  });
  const tradeId: string | null = created.ok ? created.value.id : null;
  void tradeId;
  // @ts-expect-error operationId is required.
  await GRush.trade.create({ offer: {}, want: {} });
  const mine = await GRush.trade.mine();
  if (mine.ok) {
    for (const pending of mine.value.pending) {
      const action: string = pending.action;
      const give = pending.give;
      void action;
      void give;
    }
    await GRush.trade.ack(mine.value.pending.map((trade) => trade.id));
  }
  const accepted = await GRush.trade.accept("t1", { item: "gem", count: 3 });
  if (accepted.ok && accepted.value.outcome === "matched") {
    const status: string = accepted.value.trade?.status ?? "";
    void status;
  }

  const shopProducts = await GRush.shop.products();
  const skus: string[] = shopProducts.ok ? shopProducts.value.products.map((p) => p.sku) : [];
  const priceJpy: number = shopProducts.ok ? (shopProducts.value.products[0]?.priceJpy ?? 0) : 0;
  void skus;
  void priceJpy;
  const itemType: GRushShopItemType | undefined = shopProducts.ok
    ? shopProducts.value.products[0]?.type
    : undefined;
  if (itemType === "consumable" || itemType === "permanent" || itemType === "lottery")
    void itemType;
  const lottery = shopProducts.ok
    ? shopProducts.value.products.find((p) => p.type === "lottery")
    : undefined;
  const percents: number[] = lottery?.odds?.map((entry) => entry.percent) ?? [];
  const policy: GRushShopDuplicatePolicy | undefined = lottery?.duplicatePolicy;
  const fallbackName: string | undefined = lottery?.fallback?.name;
  void percents;
  void policy;
  void fallbackName;
  const multiCount: number | undefined = lottery?.multi?.count;
  const multiPrice: number | undefined = lottery?.multi?.priceJpy;
  void multiCount;
  void multiPrice;
  const multi = await GRush.shop.purchaseMulti("box");
  if (multi.ok && multi.value.status === "purchased") {
    const drawn: string[] = multi.value.draws?.map((draw) => draw.drawnSku) ?? [];
    const substituted: boolean[] = multi.value.draws?.map((draw) => draw.fallback) ?? [];
    void drawn;
    void substituted;
  }
  // @ts-expect-error a multi-draw is never alreadyOwned's single result: it has no sku of its own.
  if (multi.ok) void multi.value.sku;
  const bought = await GRush.shop.purchase("gem_pack.100");
  // A status the type does not list (one an older GameRush returned, or a new one) still compares as a string.
  if (bought.ok && bought.value.status === "redirecting") void 0;
  if (bought.ok && (bought.value.status === "purchased" || bought.value.status === "pending"))
    void 0;
  const grants = await GRush.shop.pending();
  if (grants.ok) await GRush.shop.ack(grants.value.map((grant) => grant.id));
  const owned = await GRush.shop.owned();
  const ackedAll: boolean = owned.ok && owned.value.every((grant) => grant.acked);
  const counts: number[] = owned.ok ? owned.value.map((grant) => grant.count ?? 1) : [];
  // An owned grant written by hand without count (as before lotteries) still type-checks.
  const handMade: GRushShopOwnedGrant = { id: "g1", sku: "sword", createdAt: "c", acked: true };
  void handMade;
  void counts;
  if (bought.ok && bought.value.status === "purchased") {
    const granted: string | undefined = bought.value.sku;
    const drawn: string | undefined = bought.value.drawnSku;
    const substituted: boolean | undefined = bought.value.fallback;
    void granted;
    void drawn;
    void substituted;
  }
  void ackedAll;
  const stopShop: () => void = GRush.shop.onPending((event) => {
    const sku: string = event.sku;
    void sku;
  });
  stopShop();
  // @ts-expect-error ack takes grant ids.
  await GRush.shop.ack("g1");

  const local = createGRush({ backend: "mock" });
  local.mock.config.shopProducts = [
    { sku: "gem_pack", name: "Gems", priceJpy: 120 },
    { sku: "potion.heal", name: "Potion", priceJpy: 120, type: "consumable" },
    { sku: "big_pack", name: "Big", priceJpy: GRush.SHOP_PRICES_JPY[7] },
  ];
  // @ts-expect-error the price must be one GameRush lets authors set.
  local.mock.config.shopProducts = [{ sku: "odd", name: "Odd", priceJpy: 480 }];
  local.mock.config.shopProducts = [
    { sku: "sword", name: "Sword", priceJpy: 300 },
    { sku: "potion", name: "Potion", priceJpy: 120, type: "consumable" },
    {
      sku: "box",
      name: "Box",
      priceJpy: 120,
      type: "lottery",
      odds: [
        { sku: "sword", weightBp: 1000 },
        { sku: "potion", weightBp: 9000 },
      ],
      duplicatePolicy: "fallback",
      fallbackSku: "potion",
      multi: { count: 10, priceJpy: 1000 },
    },
  ];
  // A type this SDK does not know still type-checks, as before lotteries; the mock leaves the product out.
  local.mock.config.shopProducts = [
    { sku: "next", name: "Next", priceJpy: 120, type: "subscription" },
  ];
  local.mock.config.shopLotteryDraw = "sword";
  local.mock.config.shopLotteryDraw = ["sword", "potion"];
  local.mock.config.shopLotteryDraw = null;
  local.mock.config.shopPurchaseStatus = "cancelled";
  local.mock.config.shopPurchaseStatus = "purchased";
  local.mock.config.shopEnabled = false;
  for (const event of local.mock.analyticsEvents()) {
    if (event.kind === "economy") {
      const balance: number = event.endingBalance;
      void balance;
    }
  }
  const [rival] = local.mock.rivals;
  local.mock.receiveInbox(rival, "challenge", { stage: 1 });
  const listing = local.mock.offerTrade(rival, { item: "a" }, { item: "b" }, { toSelf: true });
  if (listing) local.mock.expireTrade(listing.id);
  local.mock.config.confirmTradeReport = false;
  local.mock.definePlayerState("p9", { level: 1 }, { rating: 1200 });
  const previewed: boolean = local.mock.previewPlayerState("p9", { level: 1 }, { rating: 1200 });
  void previewed;
  // @ts-expect-error a preview payload is an object.
  local.mock.previewPlayerState("p9", [1]);
  const raised: boolean = local.mock.raiseRoomError("rateLimited", "m");
  void raised;
  local.mock.config.shareStatus = "cancelled";
  local.mock.defineLeaderboard("score", { sort: "asc", minValue: 0 });
  local.mock.defineLeaderboard("daily", { period: "daily", enabled: false });
  const manifest = local.mock.loadLeaderboards({
    leaderboards: [
      {
        key: "high_score",
        title: "High score",
        sort: "desc",
        valueType: "int",
        aggregation: "best",
        period: "weekly",
        minValue: 0,
        maxValue: 1000,
      },
    ],
  });
  const keys: string[] = manifest.ok ? manifest.value : [];
  void keys;
  local.mock.loadLeaderboards("{}");
  const declared = local.mock.loadManifest({
    achievements: [
      {
        key: "first_clear",
        texts: { ja: { title: "初クリア", description: null }, "zh-Hant": { title: "首次通關" } },
        icon: "flag",
        hidden: false,
        reward: { kind: "frame", image: "decorations/frame.gif" },
      },
      { key: "boss", texts: { en: { title: "Boss" } }, icon: "crown", reward: { kind: "badge" } },
      {
        key: "gg",
        texts: { en: { title: "GG" } },
        icon: "star",
        reward: { kind: "stamp", image: "stamps/gg.gif" },
      },
    ],
  });
  const declaredKeys: { leaderboards: string[]; achievements: string[] } | null = declared.ok
    ? declared.value
    : null;
  void declaredKeys;
  local.mock.loadManifest("{}");
  local.mock.loadManifest({
    achievements: [
      // @ts-expect-error a frame reward names its image.
      { key: "a", texts: {}, icon: "star", reward: { kind: "frame" } },
    ],
  });
  local.mock.loadManifest({
    achievements: [
      // @ts-expect-error a stamp has no label.
      { key: "a", texts: {}, icon: "star", reward: { kind: "stamp", image: "s.gif", label: "GG" } },
    ],
  });
  local.mock.loadManifest({
    achievements: [
      // @ts-expect-error a preset is not a grush.json reward.
      { key: "a", texts: {}, icon: "star", reward: { kind: "frame", preset: "dusk" } },
    ],
  });
  local.mock.loadManifest({
    achievements: [
      // @ts-expect-error texts are keyed by GameRush's languages.
      { key: "a", texts: { fr: { title: "Bravo" } }, icon: "star" },
    ],
  });
  local.mock.config.unreliableDropRate = 0.2;
  window.GRush.configure({ backend: "auto" });
}

void useSdk;

async function useMotion(): Promise<void> {
  const permission: GRushMotionPermission = await GRush.motion.requestPermission();
  void permission;
  const angle: GRushScreenAngle = GRush.motion.screenAngle();
  void angle;
  const off = GRush.motion.onMotion((reading: GRushMotionReading) => {
    const tilt: number | undefined = reading.accelerationIncludingGravity?.x;
    void tilt;
  });
  off();
  GRush.motion.onOrientation((reading) => {
    const beta: number | null = reading.beta;
    void beta;
  });
  GRush.mock.emitMotion({ accelerationIncludingGravity: { x: 0, y: 9.8, z: 0 } });
  GRush.mock.setMotionPermission("prompt");
}
void useMotion;
