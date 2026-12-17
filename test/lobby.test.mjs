import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Net"];
const DUEL = { mode: "duel", maxPeers: 2, topology: "mesh" };

function rejection(code, message) {
  return Promise.reject(Object.assign(new Error(message), { code }));
}

function installRuntime(protocolVersion, lobby) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: false }) };
  globalThis.GRushNet = {
    room: null,
    join: () => Promise.resolve(null),
    ...(lobby
      ? {
          lobby: (...args) => {
            calls.push(args);
            return lobby(...args);
          },
        }
      : {}),
  };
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

test("net.lobby passes the queries to the runtime and returns the counts in their order", async () => {
  const calls = installRuntime(22, () =>
    Promise.resolve([
      { mode: "duel", maxPeers: 2, topology: "mesh", openRooms: 1, waitingPeers: 1 },
      { mode: "coop", maxPeers: 3, topology: "mesh", openRooms: 0, waitingPeers: 0 },
    ]),
  );
  const queries = [DUEL, { mode: "coop", maxPeers: 3 }];
  assert.deepEqual(await sdk.net.lobby(queries), {
    ok: true,
    value: [
      { mode: "duel", maxPeers: 2, topology: "mesh", openRooms: 1, waitingPeers: 1 },
      { mode: "coop", maxPeers: 3, topology: "mesh", openRooms: 0, waitingPeers: 0 },
    ],
    code: "",
    message: "",
  });
  assert.deepEqual(calls, [[queries]]);
  assert.equal(sdk.net.room, null);
});

test("net.lobby reads counts that are not whole numbers of 0 or more as 0", async () => {
  installRuntime(22, () => Promise.resolve([{ mode: "a", openRooms: -1, waitingPeers: 1.5 }]));
  assert.deepEqual((await sdk.net.lobby([{ mode: "a" }])).value, [
    { mode: "a", maxPeers: 8, topology: "mesh", openRooms: 0, waitingPeers: 0 },
  ]);
});

test("net.lobby fails as internal on an unreadable entry or a count of entries other than the queries'", async () => {
  for (const answer of [
    [{ mode: "a" }, null],
    [{ mode: "a" }, { openRooms: 1 }],
    [{ mode: "a" }],
    [{ mode: "a" }, { mode: "b" }, { mode: "c" }],
    { mode: "a" },
  ]) {
    installRuntime(22, () => Promise.resolve(answer));
    assert.equal((await sdk.net.lobby([{ mode: "a" }, { mode: "b" }])).code, "internal");
  }
});

test("net.lobby passes the runtime's rejections on, and an older GameRush as unsupported", async () => {
  for (const [runtimeCode, code] of [
    ["invalidParams", "invalidParams"],
    ["unavailable", "unavailable"],
    ["rateLimited", "rateLimited"],
    ["unsupportedMethod", "unsupported"],
  ]) {
    installRuntime(22, () => rejection(runtimeCode, "m"));
    assert.equal((await sdk.net.lobby([DUEL])).code, code);
  }
});

test("net.lobby is unsupported below protocol 22, without a runtime lobby and outside GameRush", async () => {
  const calls = installRuntime(21, () => Promise.resolve([]));
  assert.equal((await sdk.net.lobby([DUEL])).code, "unsupported");
  assert.equal(calls.length, 0);
  installRuntime(22, null);
  assert.equal((await sdk.net.lobby([DUEL])).code, "unsupported");
  for (const name of RUNTIME_NAMES) delete globalThis[`GRush${name}`];
  globalThis.location = { protocol: "https:", hostname: "example.com" };
  assert.equal((await sdk.net.lobby([DUEL])).code, "unsupported");
});

test("the mock answers config.lobby by mode and checks the queries like GameRush", async () => {
  globalThis.location = { protocol: "http:", hostname: "localhost" };
  sdk.mock.reset();
  assert.deepEqual((await sdk.net.lobby([DUEL])).value, [
    { mode: "duel", maxPeers: 2, topology: "mesh", openRooms: 0, waitingPeers: 0 },
  ]);
  sdk.mock.config.lobby = { duel: { openRooms: 1, waitingPeers: 1 } };
  assert.deepEqual((await sdk.net.lobby([DUEL, { mode: "squad", maxPeers: 6 }])).value, [
    { mode: "duel", maxPeers: 2, topology: "mesh", openRooms: 1, waitingPeers: 1 },
    { mode: "squad", maxPeers: 6, topology: "mesh", openRooms: 0, waitingPeers: 0 },
  ]);
  for (const bad of [
    undefined,
    [],
    [DUEL, DUEL, DUEL, DUEL, DUEL],
    [{ mode: "bad mode" }],
    [{ mode: "duel", maxPeers: 17 }],
    [{ mode: "duel", topology: "star" }],
    ["duel"],
  ]) {
    assert.equal((await sdk.net.lobby(bad)).code, "invalidParams");
  }
  // A mode left out or null is "default", as join reads it.
  assert.deepEqual((await sdk.net.lobby([{}, { mode: null }])).value, [
    { mode: "default", maxPeers: 8, topology: "mesh", openRooms: 0, waitingPeers: 0 },
    { mode: "default", maxPeers: 8, topology: "mesh", openRooms: 0, waitingPeers: 0 },
  ]);
  // Only the mock's own keys count: a mode named like an Object.prototype member reads 0 and 0.
  assert.deepEqual((await sdk.net.lobby([{ mode: "constructor" }])).value, [
    { mode: "constructor", maxPeers: 8, topology: "mesh", openRooms: 0, waitingPeers: 0 },
  ]);
  // Reading the counts neither joins nor leaves a room.
  const joined = await sdk.net.join({ mode: "duel", maxPeers: 2 });
  assert.equal(joined.ok, true);
  assert.equal((await sdk.net.lobby([DUEL])).ok, true);
  assert.equal(sdk.net.room, joined.value);
  sdk.mock.reset();
  assert.deepEqual(sdk.mock.config.lobby, {});
});
