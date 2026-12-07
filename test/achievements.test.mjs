import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Achievements"];

function rejection(code, message) {
  return Promise.reject(Object.assign(new Error(message), { code }));
}

// The achievement the SDK hands to the game.
function achievement(overrides = {}) {
  return {
    key: "first_clear",
    title: "First clear",
    description: "Clear stage 1.",
    icon: "flag",
    hidden: false,
    unlocked: true,
    unlockedAtMs: 1767225600000,
    ...overrides,
  };
}

// The achievement as the runtime answers it. It carries fields the SDK does not hand to the game.
function sent(overrides = {}) {
  return { ...achievement(overrides), rewardKind: "badge" };
}

function installRuntime(protocolVersion, answer) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: false }) };
  delete globalThis.GRushAchievements;
  if (answer) {
    globalThis.GRushAchievements = {
      unlock: (...args) => {
        calls.push(["unlock", args]);
        return answer("unlock", ...args);
      },
      list: (...args) => {
        calls.push(["list", args]);
        return answer("list", ...args);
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

test("achievements.unlock passes the key to the runtime and returns the unlock", async () => {
  const calls = installRuntime(19, (_name, key) =>
    Promise.resolve({ newlyUnlocked: true, achievement: sent({ key }), extra: 1 }),
  );
  // deepEqual also pins that only the documented fields of the achievement reach the game.
  assert.deepEqual(await sdk.achievements.unlock("first_clear"), {
    ok: true,
    value: { newlyUnlocked: true, achievement: achievement() },
    code: "",
    message: "",
  });
  assert.deepEqual(calls, [["unlock", ["first_clear"]]]);
});

test("achievements.list returns the achievements as an array", async () => {
  const calls = installRuntime(19, () =>
    Promise.resolve({
      achievements: [
        sent(),
        // A hidden achievement the player has not unlocked comes without its texts, and an icon this SDK does
        // not know is passed through.
        {
          key: "secret",
          title: null,
          icon: "comet",
          rewardKind: "title",
          hidden: true,
          unlocked: false,
        },
      ],
    }),
  );
  const listed = await sdk.achievements.list();
  assert.equal(listed.ok, true);
  assert.deepEqual(listed.value, [
    achievement(),
    {
      key: "secret",
      title: null,
      description: null,
      icon: "comet",
      hidden: true,
      unlocked: false,
      unlockedAtMs: null,
    },
  ]);
  assert.deepEqual(calls, [["list", []]]);
});

test("achievements keep the runtime's refusals and answer internal to an unreadable result", async () => {
  installRuntime(19, () => rejection("achievementNotFound", "No achievement."));
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "achievementNotFound");
  installRuntime(19, () => rejection("signInRequired", "Sign-in required."));
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "signInRequired");
  installRuntime(19, () => rejection("unavailable", "Preview."));
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "unavailable");

  installRuntime(19, () => Promise.resolve({ achievement: sent() }));
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "internal");
  installRuntime(19, () => Promise.resolve({ newlyUnlocked: true, achievement: { key: "a" } }));
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "internal");
  installRuntime(19, () => Promise.resolve({}));
  assert.equal((await sdk.achievements.list()).code, "internal");
});

test("achievements are unsupported below protocol 19 and when the runtime lacks them", async () => {
  const calls = installRuntime(18, () => Promise.resolve({ achievements: [] }));
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "unsupported");
  assert.equal((await sdk.achievements.list()).code, "unsupported");
  assert.deepEqual(calls, []);

  installRuntime(19);
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "unsupported");
  assert.equal((await sdk.achievements.list()).code, "unsupported");
});

test("the mock lists mock.config.achievements and unlocks only their keys", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  assert.deepEqual((await sdk.achievements.list()).value, []);
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "achievementNotFound");

  sdk.mock.config.achievements = [
    { key: "first_clear", title: "First clear", description: "Clear stage 1.", icon: "flag" },
    { key: "secret", title: "Secret room", hidden: true },
    { key: "Bad Key", title: "Dropped" },
    { key: "first_clear", title: "Dropped too" },
    "not-an-object",
  ];
  const before = (await sdk.achievements.list()).value;
  assert.deepEqual(before, [
    {
      key: "first_clear",
      title: "First clear",
      description: "Clear stage 1.",
      icon: "flag",
      hidden: false,
      unlocked: false,
      unlockedAtMs: null,
    },
    {
      key: "secret",
      title: null,
      description: null,
      icon: "trophy",
      hidden: true,
      unlocked: false,
      unlockedAtMs: null,
    },
  ]);

  const first = await sdk.achievements.unlock("secret");
  assert.equal(first.value.newlyUnlocked, true);
  assert.equal(first.value.achievement.title, "Secret room");
  assert.equal(first.value.achievement.unlocked, true);
  const at = first.value.achievement.unlockedAtMs;
  assert.equal(typeof at, "number");

  const again = await sdk.achievements.unlock("secret");
  assert.equal(again.value.newlyUnlocked, false);
  assert.equal(again.value.achievement.unlockedAtMs, at);

  const after = (await sdk.achievements.list()).value;
  assert.deepEqual(
    after.map((item) => [item.key, item.title, item.unlocked]),
    [
      ["first_clear", "First clear", false],
      ["secret", "Secret room", true],
    ],
  );
  sdk.mock.reset();
});

test("the mock refuses an unlock by the key's shape, then a guest, then an undefined key", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  sdk.mock.config.achievements = [{ key: "first_clear" }, { key: "secret", hidden: true }];
  assert.equal(
    (await sdk.achievements.unlock("first_clear")).value.achievement.title,
    "first_clear",
  );
  assert.equal((await sdk.achievements.unlock("secret")).value.newlyUnlocked, true);

  sdk.mock.config.signedIn = false;
  assert.equal((await sdk.achievements.unlock("First_Clear")).code, "invalidParams");
  assert.equal((await sdk.achievements.unlock()).code, "invalidParams");
  assert.equal((await sdk.achievements.unlock("first_clear")).code, "signInRequired");
  assert.equal((await sdk.achievements.unlock("missing")).code, "signInRequired");
  // A guest reads the list with nothing unlocked, and the hidden achievement is concealed again.
  assert.deepEqual(
    (await sdk.achievements.list()).value.map((item) => [item.key, item.title, item.unlocked]),
    [
      ["first_clear", "first_clear", false],
      ["secret", null, false],
    ],
  );

  sdk.mock.config.signedIn = true;
  assert.equal((await sdk.achievements.unlock("missing")).code, "achievementNotFound");
  sdk.mock.reset();
  assert.deepEqual(sdk.mock.config.achievements, []);
  sdk.mock.config.achievements = [{ key: "first_clear" }];
  assert.equal((await sdk.achievements.unlock("first_clear")).value.newlyUnlocked, true);
  sdk.mock.reset();
});
