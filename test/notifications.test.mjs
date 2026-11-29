import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Notifications"];

function rejection(code, message) {
  return Promise.reject(Object.assign(new Error(message), { code }));
}

function installRuntime(protocolVersion, answer) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: false }) };
  delete globalThis.GRushNotifications;
  if (answer) {
    globalThis.GRushNotifications = {
      schedule: (...args) => {
        calls.push(["schedule", args]);
        return answer("schedule", ...args);
      },
      cancel: (...args) => {
        calls.push(["cancel", args]);
        return answer("cancel", ...args);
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

test("notifications.schedule and cancel pass the key to the runtime and return its state", async () => {
  const calls = installRuntime(17, (name, key) =>
    Promise.resolve({ key, scheduled: name === "schedule" }),
  );
  assert.deepEqual(await sdk.notifications.schedule("daily"), {
    ok: true,
    value: { key: "daily", scheduled: true },
    code: "",
    message: "",
  });
  assert.deepEqual((await sdk.notifications.cancel("daily")).value, {
    key: "daily",
    scheduled: false,
  });
  assert.deepEqual(calls, [
    ["schedule", ["daily"]],
    ["cancel", ["daily"]],
  ]);
});

test("notifications keep the runtime's refusals", async () => {
  installRuntime(17, () => rejection("notificationNotFound", "No notification."));
  assert.equal((await sdk.notifications.schedule("daily")).code, "notificationNotFound");
  installRuntime(17, () => rejection("signInRequired", "Sign-in required."));
  assert.equal((await sdk.notifications.cancel("daily")).code, "signInRequired");
  installRuntime(17, () => Promise.resolve({}));
  assert.equal((await sdk.notifications.schedule("daily")).code, "internal");
});

test("notifications are unsupported below protocol 17 and when the runtime lacks them", async () => {
  const calls = installRuntime(16, (_name, key) => Promise.resolve({ key, scheduled: true }));
  assert.equal((await sdk.notifications.schedule("daily")).code, "unsupported");
  assert.deepEqual(calls, []);

  installRuntime(17);
  assert.equal((await sdk.notifications.schedule("daily")).code, "unsupported");
});

test("the mock schedules only the keys of mock.config.notifications, for a signed-in player", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  assert.equal((await sdk.notifications.schedule("daily")).code, "notificationNotFound");
  sdk.mock.config.notifications = ["daily"];
  assert.deepEqual((await sdk.notifications.schedule("daily")).value, {
    key: "daily",
    scheduled: true,
  });
  assert.deepEqual((await sdk.notifications.cancel("daily")).value, {
    key: "daily",
    scheduled: false,
  });
  assert.equal((await sdk.notifications.schedule("Daily")).code, "invalidParams");
  sdk.mock.config.signedIn = false;
  assert.equal((await sdk.notifications.schedule("daily")).code, "signInRequired");
  sdk.mock.reset();
});
