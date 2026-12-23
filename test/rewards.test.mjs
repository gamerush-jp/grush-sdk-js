import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createMockRewards } from "../src/mock-rewards.js";
import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Rewards"];

function rejection(code, message) {
  return Promise.reject(Object.assign(new Error(message), { code }));
}

const CLAIM = {
  key: "daily-bonus",
  status: "claimed",
  periodKey: "2026-12-23",
  nextClaimAtMs: 1798038000000,
  count: 3,
  streak: 2,
  serverTimeMs: 1797980400000,
};
const STATUS = {
  key: "daily-bonus",
  claimable: true,
  periodKey: "2026-12-23",
  nextClaimAtMs: null,
  count: 2,
  streak: 1,
  serverTimeMs: 1797980400000,
};

function installRuntime(protocolVersion, answer) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: false }) };
  delete globalThis.GRushRewards;
  if (answer) {
    globalThis.GRushRewards = {
      claim: (...args) => {
        calls.push(["claim", args]);
        return answer("claim");
      },
      getStatus: (...args) => {
        calls.push(["getStatus", args]);
        return answer("getStatus");
      },
    };
  }
  return calls;
}

let sdk;

beforeEach(() => {
  sdk = createGRush();
});

afterEach(() => {
  for (const name of RUNTIME_NAMES) {
    delete globalThis[`GRush${name}`];
    delete globalThis[`GameRush${name}`];
  }
});

test("rewards pass the key and the operationId to the runtime and return only the documented fields", async () => {
  const calls = installRuntime(24, (name) =>
    Promise.resolve({ ...(name === "claim" ? CLAIM : STATUS), extra: 1 }),
  );
  assert.deepEqual(await sdk.rewards.claim("daily-bonus", { operationId: "op-1" }), {
    ok: true,
    value: CLAIM,
    code: "",
    message: "",
  });
  assert.equal((await sdk.rewards.claim("daily-bonus")).ok, true);
  assert.equal((await sdk.rewards.claim("daily-bonus", { operationId: null })).ok, true);
  // A value the runtime refuses reaches it, so the claim does not go out without its operationId.
  assert.equal((await sdk.rewards.claim("daily-bonus", { operationId: 5 })).ok, true);
  assert.deepEqual((await sdk.rewards.getStatus("daily-bonus")).value, STATUS);
  assert.deepEqual(calls, [
    ["claim", ["daily-bonus", { operationId: "op-1" }]],
    ["claim", ["daily-bonus"]],
    ["claim", ["daily-bonus"]],
    ["claim", ["daily-bonus", { operationId: 5 }]],
    ["getStatus", ["daily-bonus"]],
  ]);
  assert.equal((await sdk.rewards.claim("daily-bonus", "op-1")).code, "invalidParams");
  assert.equal(calls.length, 5);
});

test("rewards keep the runtime's refusals and answer internal to an unreadable result", async () => {
  for (const code of ["rewardNotFound", "signInRequired", "unavailable", "invalidParams"]) {
    installRuntime(24, () => rejection(code, "Refused."));
    assert.equal((await sdk.rewards.claim("daily-bonus")).code, code);
    assert.equal((await sdk.rewards.getStatus("daily-bonus")).code, code);
  }
  assert.equal(sdk.CODES.rewardNotFound, "rewardNotFound");

  const broken = [
    { key: 1 },
    { status: "expired", claimable: "yes" },
    { periodKey: null },
    { nextClaimAtMs: undefined },
    { nextClaimAtMs: "soon" },
    { count: 1.5 },
    { streak: null },
    { serverTimeMs: Number.NaN },
  ];
  for (const patch of broken) {
    installRuntime(24, (name) =>
      Promise.resolve({ ...(name === "claim" ? CLAIM : STATUS), ...patch }),
    );
    const label = JSON.stringify(patch);
    assert.equal((await sdk.rewards.claim("daily-bonus")).code, "internal", label);
    assert.equal((await sdk.rewards.getStatus("daily-bonus")).code, "internal", label);
  }
});

test("rewards are unsupported below protocol 24, without the runtime API and on an old host", async () => {
  const calls = installRuntime(23, () => Promise.resolve(CLAIM));
  assert.equal((await sdk.rewards.claim("daily-bonus")).code, "unsupported");
  assert.equal((await sdk.rewards.getStatus("daily-bonus")).code, "unsupported");
  assert.deepEqual(calls, []);

  installRuntime(24);
  assert.equal((await sdk.rewards.claim("daily-bonus")).code, "unsupported");
  assert.equal((await sdk.rewards.getStatus("daily-bonus")).code, "unsupported");

  installRuntime(24, () => rejection("unsupportedMethod", "Unknown method."));
  assert.equal((await sdk.rewards.claim("daily-bonus")).code, "unsupported");
  assert.equal((await sdk.rewards.getStatus("daily-bonus")).code, "unsupported");
});

test("the mock claims a login bonus once a period and answers a resend with the same operationId", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  assert.deepEqual(sdk.mock.config.rewards, []);
  sdk.mock.config.rewards = [{ key: "daily-bonus", period: "daily" }];

  const before = (await sdk.rewards.getStatus("daily-bonus")).value;
  assert.equal(before.claimable, true);
  assert.equal(before.nextClaimAtMs, null);
  assert.deepEqual([before.count, before.streak], [0, 0]);

  const first = (await sdk.rewards.claim("daily-bonus", { operationId: "op-1" })).value;
  assert.equal(first.status, "claimed");
  assert.deepEqual([first.count, first.streak], [1, 1]);
  assert.ok(first.nextClaimAtMs > first.serverTimeMs);

  const again = (await sdk.rewards.claim("daily-bonus", { operationId: "op-1" })).value;
  assert.deepEqual([again.status, again.count], ["claimed", 1]);
  for (const options of [undefined, { operationId: "op-2" }]) {
    const refused = (await sdk.rewards.claim("daily-bonus", options)).value;
    assert.deepEqual([refused.status, refused.count, refused.streak], ["alreadyClaimed", 1, 1]);
    assert.equal(refused.nextClaimAtMs, first.nextClaimAtMs);
  }
  const after = (await sdk.rewards.getStatus("daily-bonus")).value;
  assert.deepEqual(
    [after.claimable, after.count, after.streak, after.nextClaimAtMs],
    [false, 1, 1, first.nextClaimAtMs],
  );

  assert.equal(sdk.mock.resetReward("missing"), false);
  assert.equal(sdk.mock.resetReward("daily-bonus"), true);
  assert.equal(sdk.mock.resetReward("daily-bonus"), false);
  assert.equal((await sdk.rewards.claim("daily-bonus")).value.count, 1);
  sdk.mock.reset();
  assert.deepEqual(sdk.mock.config.rewards, []);
  sdk.mock.config.rewards = [{ key: "daily-bonus", period: "daily" }];
  assert.equal((await sdk.rewards.getStatus("daily-bonus")).value.claimable, true);
  sdk.mock.reset();
});

test("the mock refuses by the key's shape, then the operationId, then a guest, then an undefined key", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  sdk.mock.config.rewards = [{ key: "daily-bonus", period: "daily" }];
  sdk.mock.config.signedIn = false;
  const refused = async (key, options) => {
    const result = await sdk.rewards.claim(key, options);
    return [result.code, result.message];
  };
  const KEY = "key must be a login bonus key defined in the GameRush Studio.";
  const OPERATION_ID = "operationId must be a string of 1 to 100 characters.";
  for (const key of [undefined, 1, "", "Daily", "-daily", "a".repeat(33)]) {
    assert.deepEqual(await refused(key, { operationId: "" }), ["invalidParams", KEY]);
    assert.equal((await sdk.rewards.getStatus(key)).message, KEY);
  }
  for (const operationId of ["", 5, "o".repeat(101), String.fromCharCode(0xd83d), "op-\0"]) {
    assert.deepEqual(await refused("missing", { operationId }), ["invalidParams", OPERATION_ID]);
  }
  for (const operationId of [undefined, null, "o".repeat(100)]) {
    assert.equal((await refused("missing", { operationId }))[0], "signInRequired");
  }
  assert.equal((await sdk.rewards.getStatus("missing")).code, "signInRequired");

  sdk.mock.config.signedIn = true;
  assert.deepEqual(await refused("missing"), [
    "rewardNotFound",
    'No reward is defined for key "missing".',
  ]);
  assert.equal((await sdk.rewards.getStatus("missing")).code, "rewardNotFound");
  sdk.mock.reset();
});

test("the mock leaves out login bonuses GameRush would not have let the author define", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  const found = async (key) => (await sdk.rewards.getStatus(key)).ok;
  sdk.mock.config.rewards = [
    null,
    { key: "Bad Key", period: "daily" },
    { key: "yearly", period: "yearly" },
    { key: "hour", period: "daily", resetHour: 24 },
    { key: "half", period: "daily", resetHour: 1.5 },
    { key: "first", period: "once" },
    { key: "first", period: "daily" },
    ...Array.from({ length: 10 }, (_, index) => ({ key: `r${index}`, period: "daily" })),
  ];
  for (const key of ["yearly", "hour", "half", "r9"]) assert.equal(await found(key), false, key);
  assert.equal(await found("r8"), true);
  assert.equal((await sdk.rewards.getStatus("first")).value.periodKey, "once");
  sdk.mock.config.rewards = "not-an-array";
  assert.equal((await sdk.rewards.getStatus("first")).code, "rewardNotFound");
  sdk.mock.reset();
});

// Local times, so the test reads the same in every time zone.
const at = (day, hour) => new Date(2026, 11, day, hour).getTime();

function clockedMock(definition) {
  const clock = { now: 0 };
  const config = { signedIn: true, rewards: [{ key: "bonus", ...definition }] };
  const mock = createMockRewards({ config, now: () => clock.now });
  return {
    config,
    claim(nowMs, operationId) {
      clock.now = nowMs;
      return mock.handlers.claim({ key: "bonus", operationId }).value;
    },
    status(nowMs) {
      clock.now = nowMs;
      return mock.handlers.getStatus({ key: "bonus" }).value;
    },
  };
}

test("the mock counts days from the reset hour and keeps the streak while no day is missed", () => {
  const mock = clockedMock({ period: "daily", resetHour: 5 });
  const first = mock.claim(at(23, 4), "op-1");
  assert.deepEqual([first.periodKey, first.nextClaimAtMs], ["2026-12-22", at(23, 5)]);
  assert.equal(mock.claim(at(23, 4)).status, "alreadyClaimed");

  // Sent again after the reset hour, the same operationId claims the next period.
  const second = mock.claim(at(23, 5), "op-1");
  assert.deepEqual(
    [second.status, second.periodKey, second.count, second.streak],
    ["claimed", "2026-12-23", 2, 2],
  );
  const next = mock.status(at(24, 6));
  assert.deepEqual([next.claimable, next.count, next.streak], [true, 2, 2]);
  const missed = mock.status(at(25, 6));
  assert.deepEqual([missed.claimable, missed.count, missed.streak], [true, 2, 0]);
  const third = mock.claim(at(25, 6));
  assert.deepEqual([third.count, third.streak], [3, 1]);
  // With the clock set back, the claimed period still blocks.
  assert.equal(mock.claim(at(23, 6)).status, "alreadyClaimed");
});

test("the mock counts weeks from Monday, months from the 1st, and claims once only once", () => {
  const weekly = clockedMock({ period: "weekly" });
  const week = weekly.claim(at(27, 23));
  assert.deepEqual([week.periodKey, week.nextClaimAtMs], ["2026-W52", at(28, 0)]);
  assert.equal(weekly.claim(at(28, 0)).periodKey, "2026-W53");

  const monthly = clockedMock({ period: "monthly", resetHour: 5 });
  const month = monthly.claim(at(1, 4));
  assert.deepEqual([month.periodKey, month.nextClaimAtMs], ["2026-11", at(1, 5)]);
  assert.equal(monthly.claim(at(31, 23)).nextClaimAtMs, at(32, 5));

  const once = clockedMock({ period: "once" });
  const only = once.claim(at(23, 0), "op-1");
  assert.deepEqual([only.status, only.periodKey, only.nextClaimAtMs], ["claimed", "once", null]);
  assert.equal(once.claim(at(400, 0)).status, "alreadyClaimed");
  assert.equal(once.claim(at(400, 0), "op-1").status, "claimed");
  assert.deepEqual(
    [once.status(at(400, 0)).claimable, once.status(at(400, 0)).nextClaimAtMs],
    [false, null],
  );

  // A login bonus with another period stands for one deleted and created again.
  once.config.rewards = [{ key: "bonus", period: "daily" }];
  assert.equal(once.status(at(23, 0)).count, 0);
  assert.equal(once.claim(at(23, 0)).count, 1);
});
