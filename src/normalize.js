const text = (value, fallback = "") => (typeof value === "string" ? value : fallback);
const number = (value, fallback = 0) => (typeof value === "number" ? value : fallback);
const nullableText = (value) => (typeof value === "string" ? value : null);

export function playerOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const source = raw;
  const consent = source.profileConsent === true;
  const profile =
    consent && source.profile && typeof source.profile === "object" ? source.profile : {};
  return {
    pseudoId: text(source.pseudoId),
    isGuest: source.isGuest !== false,
    profileConsent: consent,
    isCreator: source.isCreator === true,
    displayName: nullableText(profile.displayName),
    avatarUrl: nullableText(profile.avatarUrl),
  };
}

export function peerOf(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    index: number(source.index, -1),
    pseudoId: text(source.pseudoId),
    displayName: nullableText(source.displayName),
    avatarUrl: nullableText(source.avatarUrl),
  };
}

export function leaderboardDefinitionOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const source = raw;
  return {
    key: text(source.key),
    title: text(source.title),
    sort: source.sort === "asc" ? "asc" : "desc",
    valueType: text(source.valueType, "int"),
    aggregation: text(source.aggregation, "best"),
    period: text(source.period, "all_time"),
    minValue: typeof source.minValue === "number" ? source.minValue : null,
    maxValue: typeof source.maxValue === "number" ? source.maxValue : null,
  };
}

export function submitResultOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    accepted: raw.accepted === true,
    updated: raw.updated === true,
    value: number(raw.value),
    rank: typeof raw.rank === "number" ? raw.rank : null,
    verified: false,
  };
}

function entryOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const source = raw;
  return {
    rank: number(source.rank),
    pseudoId: text(source.pseudoId),
    displayName: nullableText(source.displayName),
    avatarUrl: nullableText(source.avatarUrl),
    isGuest: source.isGuest !== false,
    value: number(source.value),
    metadata: source.metadata ?? null,
    submittedAt: text(source.submittedAt),
    isSelf: source.isSelf === true,
  };
}

export function leaderboardPageOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    key: text(raw.key),
    title: text(raw.title),
    sort: raw.sort === "asc" ? "asc" : "desc",
    valueType: text(raw.valueType, "int"),
    period: text(raw.period, "all_time"),
    periodKey: text(raw.periodKey),
    verified: false,
    entries: Array.isArray(raw.entries)
      ? raw.entries.map(entryOf).filter((entry) => entry !== null)
      : [],
    total: number(raw.total),
  };
}

export function playerStateOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    pseudoId: text(raw.pseudoId),
    payload: raw.payload ?? {},
    revision: number(raw.revision),
    rating: typeof raw.rating === "number" ? raw.rating : null,
    updatedAt: text(raw.updatedAt),
  };
}

// The runtime may hand back either the bare value or the RPC result that wraps it ({ states }, { sent }…).
export function unwrap(raw, key) {
  return raw && typeof raw === "object" && !Array.isArray(raw) && key in raw ? raw[key] : raw;
}

export function countOf(raw, key) {
  const value = unwrap(raw, key);
  return typeof value === "number" ? value : undefined;
}

export function flagOf(raw, key) {
  return unwrap(raw, key) === true;
}

function payloadOf(raw) {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

export function inboxMessageOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !raw.id) return null;
  return {
    id: raw.id,
    from: text(raw.from),
    kind: text(raw.kind),
    payload: payloadOf(raw.payload),
    createdAt: text(raw.createdAt),
    readAt: nullableText(raw.readAt),
  };
}

export function inboxPageOf(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.messages)) return null;
  return {
    messages: raw.messages.map(inboxMessageOf).filter((message) => message !== null),
    unreadCount: number(raw.unreadCount),
    nextCursor: nullableText(raw.nextCursor),
  };
}

const TRADE_OUTCOMES = new Set(["matched", "taken", "expired", "cancelled", "notFound"]);

export function tradeOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !raw.id) return null;
  return {
    id: raw.id,
    from: nullableText(raw.from),
    to: nullableText(raw.to),
    taker: nullableText(raw.taker),
    offer: payloadOf(raw.offer),
    want: payloadOf(raw.want),
    offerKey: nullableText(raw.offerKey),
    wantKey: nullableText(raw.wantKey),
    give: raw.give && typeof raw.give === "object" && !Array.isArray(raw.give) ? raw.give : null,
    // A status this SDK does not know yet is passed through as is, so a newer GameRush still reads.
    status: text(raw.status),
    createdAt: text(raw.createdAt),
    expiresAt: text(raw.expiresAt),
    settledAt: nullableText(raw.settledAt),
  };
}

function pendingTradeOf(raw) {
  const trade = tradeOf(raw);
  if (!trade) return null;
  return { ...trade, role: text(raw.role), action: text(raw.action) };
}

export function tradePageOf(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.trades)) return null;
  return {
    trades: raw.trades.map(tradeOf).filter((trade) => trade !== null),
    nextCursor: nullableText(raw.nextCursor),
  };
}

export function myTradesOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (!Array.isArray(raw.open) || !Array.isArray(raw.pending)) return null;
  return {
    open: raw.open.map(tradeOf).filter((trade) => trade !== null),
    pending: raw.pending.map(pendingTradeOf).filter((trade) => trade !== null),
  };
}

export function acceptResultOf(raw) {
  if (!raw || typeof raw !== "object" || !TRADE_OUTCOMES.has(raw.outcome)) return null;
  return { outcome: raw.outcome, trade: tradeOf(raw.trade) };
}

export function cloudSaveOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    slot: text(raw.slot, "default"),
    payload: raw.payload ?? null,
    revision: number(raw.revision),
    createdAt: text(raw.createdAt),
    updatedAt: text(raw.updatedAt),
    storage: raw.storage === "local" ? "local" : "cloud",
    // Only a cloud save that GameRush has written is synced. Older GameRush versions omit the
    // field and only answer after the write, so a missing value means synced.
    synced: raw.storage !== "local" && raw.synced !== false,
  };
}

export function shareResultOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return { status: raw.status === "opened" ? "opened" : "cancelled" };
}

export function localeOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.locale !== "string" || !raw.locale) return null;
  const languages = Array.isArray(raw.languages)
    ? raw.languages.filter((tag) => typeof tag === "string" && tag)
    : [];
  return {
    locale: raw.locale,
    source: typeof raw.source === "string" && raw.source ? raw.source : "device",
    languages: languages.length ? languages : [raw.locale],
  };
}

// GameRush has already checked the keys and values, so only the shape is kept here. Object.fromEntries
// keeps a "__proto__" key as an own property instead of changing the prototype.
export function launchOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const params = raw.params;
  if (!params || typeof params !== "object" || Array.isArray(params)) return null;
  return {
    params: Object.fromEntries(
      Object.entries(params).filter(([, value]) => typeof value === "string"),
    ),
    invite: launchInviteOf(raw.invite),
  };
}

// The room an invite opened the game for. GameRush has already checked the mode and the room code, so only
// the shape is kept. Runtimes older than protocol 13 send none, which reads as null.
function launchInviteOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const { mode, roomCode } = raw;
  if (typeof mode !== "string" || !mode || typeof roomCode !== "string" || !roomCode) return null;
  return { mode, roomCode };
}

// Only the two statuses GameRush answers with are read. Anything else is unreadable rather than guessed.
export function signInResultOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return raw.status === "opened" || raw.status === "alreadySignedIn"
    ? { status: raw.status }
    : null;
}

export function screenOrientationResultOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return raw.orientation === "landscape" || raw.orientation === "portrait"
    ? { orientation: raw.orientation }
    : null;
}

export function notificationScheduleOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return typeof raw.key === "string" && typeof raw.scheduled === "boolean"
    ? { key: raw.key, scheduled: raw.scheduled }
    : null;
}

// Read the way GameRush hands an achievement over: the key, the icon and whether it is unlocked must be there.
// The title and the description are null for a hidden achievement the player has not unlocked, and the
// description also when the author wrote none. An icon this SDK does not know yet is passed through as is, so a
// newer GameRush still reads. Only the fields below are handed to the game; anything else GameRush sends is
// left out.
export function achievementOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.key !== "string" || typeof raw.icon !== "string") return null;
  if (typeof raw.unlocked !== "boolean") return null;
  const at = raw.unlockedAtMs;
  return {
    key: raw.key,
    title: typeof raw.title === "string" ? raw.title : null,
    description: typeof raw.description === "string" ? raw.description : null,
    icon: raw.icon,
    hidden: raw.hidden === true,
    unlocked: raw.unlocked,
    unlockedAtMs: typeof at === "number" && Number.isFinite(at) ? at : null,
  };
}

export function achievementUnlockOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.newlyUnlocked !== "boolean") return null;
  const achievement = achievementOf(raw.achievement);
  return achievement ? { newlyUnlocked: raw.newlyUnlocked, achievement } : null;
}

const REWARD_CLAIM_STATUSES = new Set(["claimed", "alreadyClaimed"]);

// What a claim and a status have in common. The game grants the bonus and times the next one from these, so an
// answer with a field that cannot be read is unreadable as a whole rather than filled in.
function rewardPeriodOf(raw) {
  if (typeof raw.key !== "string" || typeof raw.periodKey !== "string") return null;
  const next = raw.nextClaimAtMs;
  if (next !== null && !Number.isFinite(next)) return null;
  if (!Number.isInteger(raw.count) || !Number.isInteger(raw.streak)) return null;
  if (!Number.isFinite(raw.serverTimeMs)) return null;
  return {
    periodKey: raw.periodKey,
    nextClaimAtMs: next,
    count: raw.count,
    streak: raw.streak,
    serverTimeMs: raw.serverTimeMs,
  };
}

export function rewardClaimOf(raw) {
  if (!raw || typeof raw !== "object" || !REWARD_CLAIM_STATUSES.has(raw.status)) return null;
  const period = rewardPeriodOf(raw);
  return period ? { key: raw.key, status: raw.status, ...period } : null;
}

export function rewardStatusOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.claimable !== "boolean") return null;
  const period = rewardPeriodOf(raw);
  return period ? { key: raw.key, claimable: raw.claimable, ...period } : null;
}

// The game picks its content by `variant`, so an answer without one is unreadable rather than filled in.
export function experimentVariantOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.key !== "string") return null;
  if (typeof raw.variant !== "string" || !raw.variant || typeof raw.active !== "boolean")
    return null;
  return { key: raw.key, variant: raw.variant, active: raw.active };
}

export function serverTimeOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const value = raw.serverTimeMs;
  // Same reading as the Unity and Godot SDKs: a positive time, rounded to whole milliseconds.
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? { serverTimeMs: Math.round(value) }
    : null;
}

// Sent only when the status is "sent" and the count is a positive integer; any other object reads as cancelled,
// as in the Unity and Godot SDKs. A non-object answer is unreadable (internal).
export function inviteResultOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const sent = raw.status === "sent" && Number.isInteger(raw.count) && raw.count > 0;
  return sent ? { status: "sent", count: raw.count } : { status: "cancelled", count: 0 };
}

// One mode's counts from net.lobby. GameRush answers in the order of the queries; a count that is not a whole
// number of 0 or more reads as 0.
export function lobbyEntryOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.mode !== "string") return null;
  const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
  return {
    mode: raw.mode,
    maxPeers: Number.isInteger(raw.maxPeers) ? raw.maxPeers : 8,
    topology: raw.topology === "hub" ? "hub" : "mesh",
    openRooms: count(raw.openRooms),
    waitingPeers: count(raw.waitingPeers),
  };
}

// The sheet only ever closes: GameRush never tells the game whether the player followed, blocked or reported, so
// any object reads as closed. A non-object answer is unreadable (internal), as in the Unity and Godot SDKs.
export function peerProfileResultOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  return { status: "closed" };
}

// GameRush checks the sku, name, price and type when the author registers a product, so only the shape is
// kept. A runtime that sends no type predates consumable items, so its products are all permanent. A type this
// SDK does not know yet is passed through as is, so a newer GameRush still reads.
function shopProductOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.sku !== "string" || !raw.sku) return null;
  const product = {
    sku: raw.sku,
    name: text(raw.name),
    priceJpy: number(raw.priceJpy),
    type: text(raw.type) || "permanent",
  };
  return product.type === "lottery" ? shopLotteryOf(raw, product) : product;
}

// The runtime checks a lottery's odds before handing it over, and leaves out a lottery whose odds are broken.
// A lottery without readable odds is left out here too: it is never sold without its odds.
function shopLotteryOf(raw, product) {
  if (!Array.isArray(raw.odds)) return null;
  const odds = [];
  for (const entry of raw.odds) {
    if (!entry || typeof entry !== "object" || typeof entry.sku !== "string" || !entry.sku) {
      return null;
    }
    if (typeof entry.percent !== "number") return null;
    odds.push({ sku: entry.sku, name: text(entry.name), percent: entry.percent });
  }
  if (odds.length === 0) return null;
  const multi = shopMultiOf(raw.multi);
  if (raw.duplicatePolicy === "stack") {
    return { ...product, odds, duplicatePolicy: "stack", fallback: null, ...multi };
  }
  const fallback = raw.fallback;
  if (raw.duplicatePolicy !== "fallback" || !fallback || typeof fallback.sku !== "string")
    return null;
  if (!fallback.sku) return null;
  return {
    ...product,
    odds,
    duplicatePolicy: "fallback",
    fallback: { sku: fallback.sku, name: text(fallback.name) },
    ...multi,
  };
}

// A lottery's multi-draw, as { multi } to spread into the product. A lottery without one, or with one that
// cannot be read, is still sold by the single draw, so it stays in the list without multi.
function shopMultiOf(raw) {
  if (!raw || typeof raw !== "object") return {};
  if (!Number.isInteger(raw.count) || raw.count < 2) return {};
  if (typeof raw.priceJpy !== "number" || !(raw.priceJpy > 0)) return {};
  return { multi: { count: raw.count, priceJpy: raw.priceJpy } };
}

export function shopProductsOf(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.products)) return null;
  const enabled = raw.enabled === true;
  // A shop that is not open sells nothing, so its list is empty even if the runtime sent one.
  return {
    enabled,
    products: enabled ? raw.products.map(shopProductOf).filter((product) => product !== null) : [],
  };
}

// sku is the item granted, sent with "purchased" only when GameRush knows it. A lottery adds the item drawn
// (drawnSku) and whether a substitute was granted because the player already owned it (fallback).
export function shopPurchaseOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.status !== "string" || !raw.status) return null;
  // A status this SDK does not know yet is passed through as is, so a newer GameRush still reads.
  const result = { status: raw.status };
  if (raw.status !== "purchased" || typeof raw.sku !== "string" || !raw.sku) return result;
  result.sku = raw.sku;
  if (typeof raw.drawnSku === "string" && raw.drawnSku && typeof raw.fallback === "boolean") {
    result.drawnSku = raw.drawnSku;
    result.fallback = raw.fallback;
  }
  return result;
}

function shopDrawOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.sku !== "string" || !raw.sku) return null;
  if (typeof raw.drawnSku !== "string" || !raw.drawnSku) return null;
  if (typeof raw.fallback !== "boolean") return null;
  return { sku: raw.sku, drawnSku: raw.drawnSku, fallback: raw.fallback };
}

// draws lists every draw of the purchase in order, sent with "purchased" only when GameRush knows them all. A
// list with a draw that cannot be read is left out whole: part of a multi-draw is not its result.
export function shopPurchaseMultiOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.status !== "string" || !raw.status) return null;
  const result = { status: raw.status };
  if (raw.status !== "purchased" || !Array.isArray(raw.draws) || raw.draws.length === 0) {
    return result;
  }
  const draws = raw.draws.map(shopDrawOf);
  if (draws.every((draw) => draw !== null)) result.draws = draws;
  return result;
}

export function shopGrantOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !raw.id) return null;
  if (typeof raw.sku !== "string" || !raw.sku) return null;
  return { id: raw.id, sku: raw.sku, createdAt: text(raw.createdAt) };
}

// count grows only when a lottery that stacks hands over an item the player already owns. A GameRush older
// than protocol 15 sends no count, and the player owns one.
export function ownedShopGrantOf(raw) {
  const grant = shopGrantOf(raw);
  if (!grant) return null;
  const count = Number.isInteger(raw.count) && raw.count >= 1 ? raw.count : 1;
  return { ...grant, acked: raw.acked === true, count };
}

export function shopPendingEventOf(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.sku !== "string" || !raw.sku) return null;
  return { sku: raw.sku };
}

const MOTION_PERMISSIONS = new Set(["granted", "prompt", "denied", "unavailable"]);
const SCREEN_ANGLES = new Set([0, 90, 180, 270]);

export function motionPermissionOf(raw) {
  return MOTION_PERMISSIONS.has(raw) ? raw : "unavailable";
}

export function screenAngleOf(raw) {
  return SCREEN_ANGLES.has(raw) ? raw : 0;
}

function finiteOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function vectorOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const x = finiteOrNull(raw.x);
  const y = finiteOrNull(raw.y);
  const z = finiteOrNull(raw.z);
  return x === null || y === null || z === null ? null : { x, y, z };
}

export function motionReadingOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const reading = {
    acceleration: vectorOf(raw.acceleration),
    accelerationIncludingGravity: vectorOf(raw.accelerationIncludingGravity),
    rotationRate: vectorOf(raw.rotationRate),
    screenAngle: screenAngleOf(raw.screenAngle),
  };
  if (!reading.acceleration && !reading.accelerationIncludingGravity && !reading.rotationRate) {
    return null;
  }
  return reading;
}

export function orientationReadingOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  const alpha = finiteOrNull(raw.alpha);
  const beta = finiteOrNull(raw.beta);
  const gamma = finiteOrNull(raw.gamma);
  if (alpha === null && beta === null && gamma === null) return null;
  return {
    alpha,
    beta,
    gamma,
    absolute: raw.absolute === true,
    screenAngle: screenAngleOf(raw.screenAngle),
  };
}
