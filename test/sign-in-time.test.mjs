import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Net", "Time"];

function rejection(code, message, extra = {}) {
  return Promise.reject(Object.assign(new Error(message), { code, ...extra }));
}

function installRuntime(protocolVersion, { requestSignIn, getServerTime } = {}) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = {
    getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: true }),
    ...(requestSignIn
      ? {
          requestSignIn: (...args) => {
            calls.push(["requestSignIn", args]);
            return requestSignIn();
          },
        }
      : {}),
  };
  globalThis.GRushNet = { room: null, join: () => Promise.resolve(null) };
  delete globalThis.GRushTime;
  if (getServerTime) {
    globalThis.GRushTime = {
      getServerTime: (...args) => {
        calls.push(["getServerTime", args]);
        return getServerTime();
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
  delete globalThis.location;
});

test("player.requestSignIn asks the runtime without arguments and returns its status", async () => {
  for (const status of ["opened", "alreadySignedIn"]) {
    const calls = installRuntime(16, { requestSignIn: () => Promise.resolve({ status }) });
    assert.deepEqual(await sdk.player.requestSignIn(), {
      ok: true,
      value: { status },
      code: "",
      message: "",
    });
    assert.deepEqual(calls, [["requestSignIn", []]]);
  }
});

test("player.requestSignIn fails as internal on a status it does not know", async () => {
  installRuntime(16, { requestSignIn: () => Promise.resolve({ status: "signedIn" }) });
  assert.equal((await sdk.player.requestSignIn()).code, "internal");
});

test("player.requestSignIn keeps the wait of a refusal", async () => {
  installRuntime(16, {
    requestSignIn: () => rejection("rateLimited", "Dismissed.", { retryAfterMs: 1500 }),
  });
  const result = await sdk.player.requestSignIn();
  assert.equal(result.code, "rateLimited");
  assert.equal(result.retryAfterMs, 1500);
});

test("player.requestSignIn is unsupported below protocol 16 and on an old host", async () => {
  const calls = installRuntime(15, { requestSignIn: () => Promise.resolve({ status: "opened" }) });
  assert.equal((await sdk.player.requestSignIn()).code, "unsupported");
  assert.deepEqual(calls, []);

  installRuntime(16, {
    requestSignIn: () => rejection("unsupportedMethod", "Unsupported method."),
  });
  assert.equal((await sdk.player.requestSignIn()).code, "unsupported");
});

test("time.getServerTime returns the server time from the runtime", async () => {
  const calls = installRuntime(16, {
    getServerTime: () => Promise.resolve({ serverTimeMs: 1_800_000_000_000 }),
  });
  assert.deepEqual(await sdk.time.getServerTime(), {
    ok: true,
    value: { serverTimeMs: 1_800_000_000_000 },
    code: "",
    message: "",
  });
  assert.deepEqual(calls, [["getServerTime", []]]);
});

test("time.getServerTime never answers with the device clock", async () => {
  installRuntime(16, { getServerTime: () => Promise.resolve({}) });
  assert.equal((await sdk.time.getServerTime()).code, "internal");

  installRuntime(16, { getServerTime: () => rejection("unavailable", "No server time.") });
  assert.equal((await sdk.time.getServerTime()).code, "unavailable");

  installRuntime(16, {
    getServerTime: () => rejection("unsupportedMethod", "Unsupported method."),
  });
  assert.equal((await sdk.time.getServerTime()).code, "unsupported");
});

test("time.getServerTime is unsupported below protocol 16 and when the runtime lacks it", async () => {
  const calls = installRuntime(15, {
    getServerTime: () => Promise.resolve({ serverTimeMs: 1 }),
  });
  assert.equal((await sdk.time.getServerTime()).code, "unsupported");
  assert.deepEqual(calls, []);

  installRuntime(16);
  assert.equal((await sdk.time.getServerTime()).code, "unsupported");
});

test("the mock opens the sign-in sheet only for a guest and reads the device clock", async () => {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  assert.deepEqual((await sdk.player.requestSignIn()).value, { status: "alreadySignedIn" });
  sdk.mock.config.signedIn = false;
  assert.deepEqual((await sdk.player.requestSignIn()).value, { status: "opened" });

  const before = Date.now();
  const now = await sdk.time.getServerTime();
  assert.equal(now.ok, true);
  assert.ok(now.value.serverTimeMs >= before && now.value.serverTimeMs <= Date.now());
  sdk.mock.reset();
});
