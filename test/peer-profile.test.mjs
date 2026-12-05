import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Net"];
const PEER = "0b7e2a52-7c4f-4d3e-9a51-2f6c8d9e1a10";

function rejection(code, message) {
  return Promise.reject(Object.assign(new Error(message), { code }));
}

function installRuntime(protocolVersion, openPeerProfile) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: false }) };
  globalThis.GRushNet = {
    room: null,
    join: () => Promise.resolve(null),
    ...(openPeerProfile
      ? {
          openPeerProfile: (...args) => {
            calls.push(args);
            return openPeerProfile(...args);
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

test("net.openPeerProfile passes the pseudoId to the runtime and resolves closed", async () => {
  const calls = installRuntime(18, () => Promise.resolve({ status: "closed" }));
  assert.deepEqual(await sdk.net.openPeerProfile(PEER), {
    ok: true,
    value: { status: "closed" },
    code: "",
    message: "",
  });
  assert.deepEqual(calls, [[PEER]]);
});

test("net.openPeerProfile reads any object as closed and nothing else", async () => {
  for (const answer of [{}, { status: "followed" }, { status: "closed", followed: true }]) {
    installRuntime(18, () => Promise.resolve(answer));
    assert.deepEqual((await sdk.net.openPeerProfile(PEER)).value, { status: "closed" });
  }
});

test("net.openPeerProfile fails as internal when the runtime answers an unreadable value", async () => {
  for (const answer of [null, undefined, "closed", 1]) {
    installRuntime(18, () => Promise.resolve(answer));
    assert.equal((await sdk.net.openPeerProfile(PEER)).code, "internal");
  }
});

test("net.openPeerProfile passes the runtime's check of the pseudoId and its rejections on", async () => {
  const calls = installRuntime(18, () => rejection("invalidParams", "pseudoId"));
  assert.equal((await sdk.net.openPeerProfile("not-a-uuid")).code, "invalidParams");
  assert.deepEqual(calls, [["not-a-uuid"]]);
  for (const [runtimeCode, code] of [
    ["signInRequired", "signInRequired"],
    ["unavailable", "unavailable"],
    ["rateLimited", "rateLimited"],
    ["unsupportedMethod", "unsupported"],
  ]) {
    installRuntime(18, () => rejection(runtimeCode, "m"));
    assert.equal((await sdk.net.openPeerProfile(PEER)).code, code);
  }
});

test("net.openPeerProfile is unsupported below protocol 18 and without a runtime openPeerProfile", async () => {
  const calls = installRuntime(17, () => Promise.resolve({ status: "closed" }));
  assert.equal((await sdk.net.openPeerProfile(PEER)).code, "unsupported");
  assert.equal(calls.length, 0);
  installRuntime(18, null);
  assert.equal((await sdk.net.openPeerProfile(PEER)).code, "unsupported");
});

test("outside GameRush net.openPeerProfile degrades to unsupported", async () => {
  globalThis.location = { protocol: "https:", hostname: "example.com" };
  assert.equal((await sdk.net.openPeerProfile(PEER)).code, "unsupported");
});

test("the mock opens only the players that have been in a room with the game", async () => {
  globalThis.location = { protocol: "http:", hostname: "localhost" };
  sdk.mock.reset();
  const waiting = sdk.mock.addPeer("Waiting");
  // A bot waiting in the room before the game joins has not met the game yet.
  assert.equal((await sdk.net.openPeerProfile(waiting.pseudoId)).code, "unavailable");

  const joined = await sdk.net.join({ mode: "duel" });
  assert.equal(joined.ok, true);
  assert.deepEqual((await sdk.net.openPeerProfile(waiting.pseudoId)).value, { status: "closed" });
  const later = sdk.mock.addPeer("Later");
  assert.deepEqual((await sdk.net.openPeerProfile(later.pseudoId)).value, { status: "closed" });

  // The game's own pseudoId, and one nobody in the room has, cannot be opened.
  const self = joined.value.peers.find((peer) => peer.index === joined.value.localPeerId);
  assert.equal((await sdk.net.openPeerProfile(self.pseudoId)).code, "unavailable");
  assert.equal((await sdk.net.openPeerProfile(PEER)).code, "unavailable");
  for (const bad of ["", 42, null, undefined]) {
    assert.equal((await sdk.net.openPeerProfile(bad)).code, "invalidParams");
  }

  // A bot that left, and the bots of a room the game left, can still be opened from a result screen.
  sdk.mock.removePeer(later);
  assert.deepEqual((await sdk.net.openPeerProfile(later.pseudoId)).value, { status: "closed" });
  await sdk.net.room.leave();
  assert.deepEqual((await sdk.net.openPeerProfile(waiting.pseudoId)).value, { status: "closed" });

  sdk.mock.config.signedIn = false;
  assert.equal((await sdk.net.openPeerProfile(waiting.pseudoId)).code, "signInRequired");
  sdk.mock.config.signedIn = true;

  sdk.mock.reset();
  assert.equal((await sdk.net.openPeerProfile(waiting.pseudoId)).code, "unavailable");
});
