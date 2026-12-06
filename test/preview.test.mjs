import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Preview"];

let sdk;

function installRuntime(preview, protocolVersion = 1) {
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: true }) };
  if (preview) globalThis.GRushPreview = preview;
}

function fakePreview(active = false) {
  const listeners = [];
  return {
    listeners,
    active,
    onChange(handler) {
      listeners.push(handler);
      return () => listeners.splice(listeners.indexOf(handler), 1);
    },
    set(next) {
      this.active = next;
      for (const handler of [...listeners]) handler(next);
    },
  };
}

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

test("preview.isActive reads the runtime at any protocol version", () => {
  const runtime = fakePreview(true);
  installRuntime(runtime);
  assert.equal(sdk.preview.isActive(), true);
  runtime.active = false;
  assert.equal(sdk.preview.isActive(), false);
  runtime.active = "yes";
  assert.equal(sdk.preview.isActive(), false);
});

test("preview needs no protocol version", () => {
  for (const version of [0, undefined, "2"]) {
    const runtime = fakePreview(true);
    installRuntime(runtime, version);
    const seen = [];
    const stop = sdk.preview.onChange((active) => seen.push(active));
    assert.equal(sdk.preview.isActive(), true);
    runtime.set(false);
    assert.deepEqual(seen, [false]);
    stop();
  }
});

test("preview.onChange forwards true and false and unsubscribes", () => {
  const runtime = fakePreview();
  installRuntime(runtime);
  const seen = [];
  const stop = sdk.preview.onChange((active) => seen.push(active));
  const stopSecond = sdk.preview.onChange((active) => seen.push(`second:${active}`));
  assert.equal(runtime.listeners.length, 1);
  assert.deepEqual(seen, []);
  runtime.set(true);
  runtime.set(false);
  runtime.listeners[0]("nope");
  assert.deepEqual(seen, [true, "second:true", false, "second:false"]);
  stop();
  assert.equal(runtime.listeners.length, 1);
  stopSecond();
  assert.equal(runtime.listeners.length, 0);
  assert.equal(typeof sdk.preview.onChange("nope"), "function");
});

test("a handler that throws does not stop the others", () => {
  const runtime = fakePreview();
  installRuntime(runtime);
  const seen = [];
  const deferred = [];
  const original = globalThis.queueMicrotask;
  globalThis.queueMicrotask = (task) => deferred.push(task);
  try {
    sdk.preview.onChange(() => {
      throw new Error("boom");
    });
    sdk.preview.onChange((active) => seen.push(active));
    runtime.set(true);
  } finally {
    globalThis.queueMicrotask = original;
  }
  assert.deepEqual(seen, [true]);
  assert.equal(deferred.length, 1);
  assert.throws(deferred[0], /boom/);
});

test("a runtime without GRushPreview is never previewed", async () => {
  installRuntime(null);
  assert.equal(sdk.preview.isActive(), false);
  sdk.preview.onChange(() => assert.fail("must not be called"))();
  assert.equal((await sdk.player.getSelf()).ok, true);
});

test("the GameRushPreview alias is accepted too", () => {
  installRuntime(null);
  globalThis.GameRushPreview = fakePreview(true);
  assert.equal(sdk.preview.isActive(), true);
});

test("outside GameRush the preview is always off", () => {
  assert.equal(sdk.backend, "none");
  assert.equal(sdk.preview.isActive(), false);
  sdk.preview.onChange(() => assert.fail("must not be called"))();
});

test("the mock flips the preview with mock.setPreview and resets it", () => {
  globalThis.location = { protocol: "http:", hostname: "localhost" };
  assert.equal(sdk.backend, "mock");
  const seen = [];
  const stop = sdk.preview.onChange((active) => seen.push(active));
  assert.equal(sdk.preview.isActive(), false);
  sdk.mock.setPreview(true);
  sdk.mock.setPreview(true);
  assert.equal(sdk.preview.isActive(), true);
  sdk.mock.reset();
  assert.equal(sdk.preview.isActive(), false);
  sdk.mock.setPreview("yes");
  assert.deepEqual(seen, [true, false]);
  stop();
  sdk.mock.setPreview(true);
  assert.deepEqual(seen, [true, false]);
});

test("a handler that flips the mock preview does not reorder what the others hear", () => {
  globalThis.location = { protocol: "http:", hostname: "localhost" };
  const first = [];
  const second = [];
  sdk.preview.onChange((active) => {
    first.push(active);
    if (active) sdk.mock.setPreview(false);
  });
  sdk.preview.onChange((active) => second.push(active));
  sdk.mock.setPreview(true);
  assert.deepEqual(first, [true, false]);
  assert.deepEqual(second, [true, false]);
  assert.equal(sdk.preview.isActive(), false);
});

test("mock.reset() ends the preview after everything else is reset", () => {
  globalThis.location = { protocol: "http:", hostname: "localhost" };
  sdk.mock.config.launchParams = { stage: "3" };
  sdk.mock.setPreview(true);
  const seen = [];
  sdk.preview.onChange((active) => {
    seen.push([active, sdk.launch.current().params]);
    sdk.analytics.logCustomEvent("preview_ended");
  });
  sdk.mock.reset();
  assert.deepEqual(seen, [[false, {}]]);
  assert.equal(sdk.mock.analyticsEvents().length, 1);
});

test("the subscription follows configure() to another backend", () => {
  const runtime = fakePreview();
  installRuntime(runtime);
  const seen = [];
  sdk.preview.onChange((active) => seen.push(active));
  assert.equal(runtime.listeners.length, 1);
  sdk.configure({ backend: "mock" });
  assert.equal(runtime.listeners.length, 0);
  sdk.mock.setPreview(true);
  assert.deepEqual(seen, [true]);
  assert.equal(sdk.preview.isActive(), true);
});
