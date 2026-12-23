import { CODES, failure, ok } from "./result.js";

// The same rules GameRush applies to a login bonus the author defines in the Studio, and to the operationId
// of a claim.
const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const PERIODS = new Set(["daily", "weekly", "monthly", "once"]);
const MAX_PER_GAME = 10;
const OPERATION_ID_MAX_LENGTH = 100;
const LONE_SURROGATE_OR_NUL = /[\p{Cs}\0]/u;

// The login bonuses of config.rewards stand for the ones defined in the Studio. An entry GameRush would not
// have let the author define is left out: a wrong key, period or resetHour, a key an earlier entry already
// has, and an entry past the most a game can have.
function definitionOf(config, key) {
  const list = Array.isArray(config.rewards) ? config.rewards : [];
  const definitions = new Map();
  for (const entry of list) {
    if (!entry || typeof entry !== "object" || definitions.size >= MAX_PER_GAME) continue;
    const resetHour = entry.resetHour ?? 0;
    if (typeof entry.key !== "string" || !KEY_PATTERN.test(entry.key)) continue;
    if (!PERIODS.has(entry.period) || definitions.has(entry.key)) continue;
    if (!Number.isInteger(resetHour) || resetHour < 0 || resetHour > 23) continue;
    definitions.set(entry.key, { period: entry.period, resetHour });
  }
  return definitions.get(key) ?? null;
}

// A calendar date is held as the UTC midnight of that date, so adding days and months needs no time zone.
const dateOf = (year, month, day) => new Date(Date.UTC(year, month, day));
const addDays = (date, days) =>
  dateOf(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days);
const pad = (value) => String(value).padStart(2, "0");

function firstDayOf(period, date) {
  if (period === "daily") return date;
  if (period === "monthly") return dateOf(date.getUTCFullYear(), date.getUTCMonth(), 1);
  return addDays(date, -((date.getUTCDay() + 6) % 7));
}

function shiftFirstDay(period, first, step) {
  if (period === "daily") return addDays(first, step);
  if (period === "weekly") return addDays(first, 7 * step);
  return dateOf(first.getUTCFullYear(), first.getUTCMonth() + step, 1);
}

function periodKeyOf(period, first) {
  const year = first.getUTCFullYear();
  const month = `${year}-${pad(first.getUTCMonth() + 1)}`;
  if (period === "daily") return `${month}-${pad(first.getUTCDate())}`;
  if (period === "monthly") return month;
  // ISO 8601: a week belongs to the year its Thursday is in.
  const thursday = addDays(first, 3);
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = Math.floor((thursday.getTime() - yearStart) / 86_400_000 / 7) + 1;
  return `${thursday.getUTCFullYear()}-W${pad(week)}`;
}

// When a period starts, in the time zone of this device. Like GameRush, an hour the clock skips becomes the one
// after the skip, and an hour the clock shows twice is the earlier one; new Date() reads local times the same way.
function startOf(definition, first) {
  return new Date(
    first.getUTCFullYear(),
    first.getUTCMonth(),
    first.getUTCDate(),
    definition.resetHour,
  ).getTime();
}

const ONCE = { startMs: Number.NEGATIVE_INFINITY, endMs: Number.POSITIVE_INFINITY, key: "once" };

// The period that holds atMs, counted as GameRush counts it but in the time zone of this device.
function periodAt(definition, atMs) {
  const { period, resetHour } = definition;
  if (period === "once") return ONCE;
  const at = new Date(atMs);
  const today = dateOf(at.getFullYear(), at.getMonth(), at.getDate());
  let first = firstDayOf(period, at.getHours() < resetHour ? addDays(today, -1) : today);
  // Where the clock changes at the reset hour, the hour alone can pick a neighbouring period.
  for (let i = 0; i < 2 && atMs < startOf(definition, first); i += 1) {
    first = shiftFirstDay(period, first, -1);
  }
  for (let i = 0; i < 2 && atMs >= startOf(definition, shiftFirstDay(period, first, 1)); i += 1) {
    first = shiftFirstDay(period, first, 1);
  }
  return {
    startMs: startOf(definition, first),
    endMs: startOf(definition, shiftFirstDay(period, first, 1)),
    key: periodKeyOf(period, first),
  };
}

function nextClaimAt(definition, periodEndMs) {
  if (definition.period === "once") return null;
  const window = periodAt(definition, periodEndMs);
  return window.startMs >= periodEndMs ? window.startMs : window.endMs;
}

function evaluate(definition, claim, nowMs) {
  const current = periodAt(definition, nowMs);
  if (!claim) return { current, claimable: true, streak: 0 };
  const claimable = current.startMs >= claim.endMs;
  if (!claimable) return { current, claimable, streak: claim.streak };
  // The streak goes on while the claimed period overlaps the one just before the current period. The time zone
  // of the device can change between claims, so the two are compared by time, not by date.
  const previous = periodAt(definition, current.startMs - 1);
  const alive = previous.startMs < claim.endMs && claim.startMs < previous.endMs;
  return { current, claimable, streak: alive ? claim.streak : 0 };
}

// Unlike the operationId of a score, one that cannot be used is refused instead of ignored: without it, a claim
// sent again would answer alreadyClaimed and the game would not grant the bonus.
function operationIdUsable(value) {
  if (value === undefined || value === null) return true;
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= OPERATION_ID_MAX_LENGTH &&
    !LONE_SURROGATE_OR_NUL.test(value)
  );
}

// The login bonuses of the mock. Like GameRush, a call is refused in this order: the shape of the key, the
// operationId, a guest, a key the author did not define. Periods are counted with the clock and the time zone of
// this device, so changing the device clock lets the author try the next period; GameRush counts them with its
// own clock.
export function createMockRewards({ config, now = () => Date.now() }) {
  const claims = new Map();

  function subjectOf(key, operationId) {
    if (typeof key !== "string" || !KEY_PATTERN.test(key)) {
      return {
        error: failure(
          CODES.invalidParams,
          "key must be a login bonus key defined in the GameRush Studio.",
        ),
      };
    }
    if (!operationIdUsable(operationId)) {
      return {
        error: failure(
          CODES.invalidParams,
          `operationId must be a string of 1 to ${OPERATION_ID_MAX_LENGTH} characters.`,
        ),
      };
    }
    if (!config.signedIn) {
      return { error: failure(CODES.signInRequired, "Sign-in is required for login bonuses.") };
    }
    const definition = definitionOf(config, key);
    if (!definition) {
      return {
        error: failure(CODES.rewardNotFound, `No reward is defined for key "${key}".`),
      };
    }
    // GameRush lets the author change a login bonus only by deleting it and creating another, which also deletes
    // its claims. So a claim made under another period or reset hour does not count.
    const claim = claims.get(key);
    const same =
      claim?.period === definition.period && claim.resetHour === definition.resetHour
        ? claim
        : null;
    return { definition, claim: same };
  }

  function getStatus({ key }) {
    const { error, definition, claim } = subjectOf(key);
    if (error) return error;
    const nowMs = now();
    const { current, claimable, streak } = evaluate(definition, claim, nowMs);
    return ok({
      key,
      claimable,
      periodKey: current.key,
      nextClaimAtMs: claimable ? null : nextClaimAt(definition, claim.endMs),
      count: claim?.count ?? 0,
      streak,
      serverTimeMs: nowMs,
    });
  }

  function claim({ key, operationId }) {
    const subject = subjectOf(key, operationId);
    if (subject.error) return subject.error;
    const { definition } = subject;
    const nowMs = now();
    const { current, claimable, streak } = evaluate(definition, subject.claim, nowMs);
    let record = subject.claim;
    // Sending the same operationId again while the bonus cannot be claimed answers claimed once more.
    const claimed = claimable || (operationId != null && record.operationId === operationId);
    if (claimable) {
      record = {
        ...definition,
        startMs: current.startMs,
        endMs: current.endMs,
        periodKey: current.key,
        count: (record?.count ?? 0) + 1,
        streak: streak + 1,
        operationId: operationId ?? null,
      };
      claims.set(key, record);
    }
    return ok({
      key,
      status: claimed ? "claimed" : "alreadyClaimed",
      periodKey: claimed ? record.periodKey : current.key,
      nextClaimAtMs: nextClaimAt(definition, record.endMs),
      count: record.count,
      streak: record.streak,
      serverTimeMs: nowMs,
    });
  }

  return {
    handlers: { claim, getStatus },
    // Stands for clearing the author's own claim in the Studio.
    resetReward: (key) => claims.delete(key),
    reset: () => claims.clear(),
  };
}
