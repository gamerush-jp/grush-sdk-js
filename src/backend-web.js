import { failure, failureFromCloudSaveError, failureFromError, ok, unsupported } from "./result.js";

function runtimeApi(name) {
  return globalThis[`GRush${name}`] ?? globalThis[`GameRush${name}`] ?? null;
}

export function isRuntimePresent() {
  return runtimeApi("Info") !== null && runtimeApi("Player") !== null;
}

function describeRoom(room) {
  if (typeof room.describe === "function") return room.describe();
  return {
    roomId: room.roomId,
    roomCode: room.roomCode,
    epoch: room.roomEpoch,
    localPeerIndex: room.localPeerId,
    hostIndex: room.hostPeerId,
    maxPeers: room.maxPeers,
    topology: room.topology,
    peers: room.peers,
    transport: room.stats ? room.stats.transport : "ws",
    serverTimeMs: typeof room.serverTimeMs === "function" ? room.serverTimeMs() : Date.now(),
  };
}

function roomSourceOf(room) {
  return {
    on: (name, handler) => room.on(name, handler),
    send: (bytes, options) => room.send(bytes, options),
    leave: () => room.leave(),
  };
}

const INVOKERS = {
  "player.getSelf": (apis) => apis.Player?.getSelf(),
  "player.requestProfile": (apis) => apis.Player?.requestProfile(),
  "player.revokeProfile": (apis) => apis.Player?.revokeProfile(),
  "player.requestSignIn": (apis) => apis.Player?.requestSignIn?.(),
  "screen.setOrientation": (apis, p) => apis.Screen?.setOrientation?.(p.orientation),
  "app.getServerTime": (apis) => apis.Time?.getServerTime?.(),
  "notifications.schedule": (apis, p) => apis.Notifications?.schedule?.(p.key),
  "notifications.cancel": (apis, p) => apis.Notifications?.cancel?.(p.key),
  "achievements.unlock": (apis, p) => apis.Achievements?.unlock?.(p.key),
  "achievements.list": (apis) => apis.Achievements?.list?.(),
  // `operationId` is in the params only when the game gave one (see sdk.js).
  "rewards.claim": (apis, p) =>
    "operationId" in p
      ? apis.Rewards?.claim?.(p.key, { operationId: p.operationId })
      : apis.Rewards?.claim?.(p.key),
  "rewards.getStatus": (apis, p) => apis.Rewards?.getStatus?.(p.key),
  "experiments.getVariant": (apis, p) => apis.Experiments?.getVariant?.(p.key),
  "leaderboard.list": (apis) => apis.Leaderboards?.list(),
  "leaderboard.submit": (apis, p) =>
    apis.Leaderboards?.submit(p.key, p.value, p.metadata, p.operationId),
  "leaderboard.top": (apis, p) => apis.Leaderboards?.top(p.key, p),
  "leaderboard.aroundMe": (apis, p) => apis.Leaderboards?.aroundMe(p.key, p),
  "leaderboard.friends": (apis, p) => apis.Leaderboards?.friends(p.key, p),
  "playerState.getMine": (apis) => apis.PlayerState?.getMine(),
  // `rating` is in the params only when the runtime is new enough to read it (see sdk.js).
  "playerState.setMine": (apis, p) =>
    "rating" in p
      ? apis.PlayerState?.setMine(p.payload, p.baseRevision, { rating: p.rating })
      : apis.PlayerState?.setMine(p.payload, p.baseRevision),
  "playerState.get": (apis, p) => apis.PlayerState?.get(p.pseudoIds),
  "playerState.report": (apis, p) => apis.PlayerState?.report(p.pseudoId),
  "playerState.sample": (apis, p) => apis.PlayerState?.sample?.(p),
  "inbox.send": (apis, p) => apis.Inbox?.send?.(p.to, p.kind, p.payload),
  "inbox.list": (apis, p) => apis.Inbox?.list?.(p),
  "inbox.markRead": (apis, p) => apis.Inbox?.markRead?.(p.ids),
  "inbox.remove": (apis, p) => apis.Inbox?.remove?.(p.ids),
  "inbox.report": (apis, p) => apis.Inbox?.report?.(p.messageId),
  "trade.create": (apis, p) => apis.Trade?.create?.(p),
  "trade.list": (apis, p) => apis.Trade?.list?.(p),
  "trade.mine": (apis) => apis.Trade?.mine?.(),
  "trade.accept": (apis, p) => apis.Trade?.accept?.(p.tradeId, p.give),
  "trade.cancel": (apis, p) => apis.Trade?.cancel?.(p.tradeId),
  "trade.ack": (apis, p) => apis.Trade?.ack?.(p.ids),
  "trade.report": (apis, p) => apis.Trade?.report?.(p.tradeId),
  "shop.products": (apis) => apis.Shop?.products?.(),
  "shop.purchase": (apis, p) => apis.Shop?.purchase?.(p.sku),
  "shop.purchaseMulti": (apis, p) => apis.Shop?.purchaseMulti?.(p.sku),
  "shop.pending": (apis) => apis.Shop?.pending?.(),
  "shop.ack": (apis, p) => apis.Shop?.ack?.(p.ids),
  "shop.owned": (apis) => apis.Shop?.owned?.(),
  "share.open": (apis, p) => apis.Share?.share(p),
  "share.getAvailability": (apis) => apis.Share?.isAvailable(),
  "locale.get": (apis) => apis.Locale?.get(),
  "launch.get": (apis) => apis.Launch?.get(),
  "net.join": (apis, p) =>
    apis.Net?.join(p).then((room) =>
      room ? { source: roomSourceOf(room), info: describeRoom(room) } : null,
    ),
  "net.invite": (apis) => apis.Net?.invite?.(),
  "net.openPeerProfile": (apis, p) => apis.Net?.openPeerProfile?.(p.pseudoId),
  "net.lobby": (apis, p) => apis.Net?.lobby?.(p.queries),
};

// `fallback` is in the params only when the runtime is new enough to read it (see sdk.js).
function fallbackOptions(p) {
  return "fallback" in p ? { fallback: p.fallback } : {};
}

const CLOUD_SAVE_INVOKERS = {
  "cloudSave.load": (api, p) => api.loadWithMetadata(p.slot, fallbackOptions(p)),
  "cloudSave.save": (api, p) => {
    const options = fallbackOptions(p);
    if (typeof p.baseRevision === "number") options.baseRevision = p.baseRevision;
    return api.save(p.payload, p.slot, options);
  },
  "cloudSave.remove": (api, p) => api.remove(p.slot, fallbackOptions(p)),
};

function currentApis() {
  return {
    Player: runtimeApi("Player"),
    Time: runtimeApi("Time"),
    Notifications: runtimeApi("Notifications"),
    Achievements: runtimeApi("Achievements"),
    Rewards: runtimeApi("Rewards"),
    Experiments: runtimeApi("Experiments"),
    Leaderboards: runtimeApi("Leaderboards"),
    PlayerState: runtimeApi("PlayerState"),
    Net: runtimeApi("Net"),
    Share: runtimeApi("Share"),
    Locale: runtimeApi("Locale"),
    Launch: runtimeApi("Launch"),
    Inbox: runtimeApi("Inbox"),
    Trade: runtimeApi("Trade"),
    Shop: runtimeApi("Shop"),
    Screen: runtimeApi("Screen"),
  };
}

async function callCloudSave(method, params) {
  const api = runtimeApi("CloudSave");
  if (!api) return unsupported();
  try {
    return ok(await CLOUD_SAVE_INVOKERS[method](api, params));
  } catch (error) {
    return failureFromCloudSaveError(error);
  }
}

export function createWebBackend() {
  return {
    kind: "web",
    isAvailable: () => isRuntimePresent(),
    protocolVersion() {
      const version = runtimeApi("Info")?.protocolVersion;
      return typeof version === "number" ? version : 0;
    },
    localeCurrent: () => runtimeApi("Locale")?.current?.() ?? null,
    localeOnChange(handler) {
      const unsubscribe = runtimeApi("Locale")?.onChange?.(handler);
      return typeof unsubscribe === "function" ? unsubscribe : () => {};
    },
    // The runtime holds one handler and replaces it on the next call, so sdk.js registers only once.
    playerStateOnPreview(handler) {
      const unsubscribe = runtimeApi("PlayerState")?.onPreview?.(handler);
      return typeof unsubscribe === "function" ? unsubscribe : () => {};
    },
    shopOnPending(handler) {
      const unsubscribe = runtimeApi("Shop")?.onPending?.(handler);
      return typeof unsubscribe === "function" ? unsubscribe : () => {};
    },
    // Browse-mode preview is not a GameAPI call and has no protocol version: a runtime that lacks it has
    // no GRushPreview, and the game is never previewed there.
    previewActive: () => runtimeApi("Preview")?.active === true,
    previewOnChange(handler) {
      const unsubscribe = runtimeApi("Preview")?.onChange?.(handler);
      return typeof unsubscribe === "function" ? unsubscribe : () => {};
    },
    launchCurrent: () => runtimeApi("Launch")?.current?.() ?? null,
    // GRushMotion asks for the permission itself when the first handler subscribes.
    motionPermission: () => runtimeApi("Motion")?.permission,
    motionRequestPermission: () => runtimeApi("Motion")?.requestPermission?.(),
    motionScreenAngle: () => runtimeApi("Motion")?.screenAngle,
    motionOnMotion(handler) {
      const unsubscribe = runtimeApi("Motion")?.onMotion?.(handler);
      return typeof unsubscribe === "function" ? unsubscribe : () => {};
    },
    motionOnOrientation(handler) {
      const unsubscribe = runtimeApi("Motion")?.onOrientation?.(handler);
      return typeof unsubscribe === "function" ? unsubscribe : () => {};
    },
    analyticsAvailable: () => runtimeApi("Analytics")?.isAvailable?.() === true,
    logAnalytics: (kind, params) => runtimeApi("Analytics")?.log?.(kind, params) === true,
    async call(method, params = {}) {
      if (method in CLOUD_SAVE_INVOKERS) return callCloudSave(method, params);
      const invoke = INVOKERS[method];
      if (!invoke) return failure("unsupported", `GameRush does not expose ${method}.`);
      try {
        const pending = invoke(currentApis(), params);
        if (pending === undefined) return unsupported();
        return ok(await pending);
      } catch (error) {
        return failureFromError(error);
      }
    },
  };
}
