import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Motion"];

let sdk;

function installRuntime(motion, protocolVersion = 21) {
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: true }) };
  if (motion) globalThis.GRushMotion = motion;
}

function fakeMotion({ permission = "granted", screenAngle = 0, answer = "granted" } = {}) {
  const motion = [];
  const orientation = [];
  return {
    motion,
    orientation,
    permission,
    screenAngle,
    requestPermission: async () => answer,
    onMotion(handler) {
      motion.push(handler);
      return () => motion.splice(motion.indexOf(handler), 1);
    },
    onOrientation(handler) {
      orientation.push(handler);
      return () => orientation.splice(orientation.indexOf(handler), 1);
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

test("motion reads the runtime's permission, angle and readings", async () => {
  const runtime = fakeMotion({ permission: "prompt", screenAngle: 90 });
  installRuntime(runtime);
  assert.equal(sdk.motion.permission(), "prompt");
  assert.equal(sdk.motion.screenAngle(), 90);
  assert.equal(await sdk.motion.requestPermission(), "granted");

  const seen = [];
  const stop = sdk.motion.onMotion((reading) => seen.push(reading));
  assert.equal(runtime.motion.length, 1);
  runtime.motion[0]({
    acceleration: null,
    accelerationIncludingGravity: { x: 1, y: 9.8, z: 0 },
    rotationRate: { x: 1, y: Number.NaN, z: 0 },
    screenAngle: 90,
  });
  assert.deepEqual(seen, [
    {
      acceleration: null,
      accelerationIncludingGravity: { x: 1, y: 9.8, z: 0 },
      rotationRate: null,
      screenAngle: 90,
    },
  ]);
  stop();
  assert.equal(runtime.motion.length, 0);
});

test("motion drops readings without a value and gives each handler its own copy", () => {
  const runtime = fakeMotion();
  installRuntime(runtime);
  const first = [];
  const second = [];
  sdk.motion.onMotion((reading) => {
    reading.accelerationIncludingGravity.x = 100;
    first.push(reading);
  });
  sdk.motion.onMotion((reading) => second.push(reading));
  assert.equal(runtime.motion.length, 1);

  runtime.motion[0]({ acceleration: null, screenAngle: 0 });
  runtime.motion[0]({ accelerationIncludingGravity: { x: 1, y: 2, z: 3 }, screenAngle: 45 });

  assert.equal(first.length, 1);
  assert.deepEqual(second, [
    {
      acceleration: null,
      accelerationIncludingGravity: { x: 1, y: 2, z: 3 },
      rotationRate: null,
      screenAngle: 0,
    },
  ]);
});

test("onOrientation passes the device angles", () => {
  const runtime = fakeMotion();
  installRuntime(runtime);
  const seen = [];
  sdk.motion.onOrientation((reading) => seen.push(reading));
  runtime.orientation[0]({ alpha: null, beta: null, gamma: null, screenAngle: 0 });
  runtime.orientation[0]({ alpha: 10, beta: 20, gamma: null, absolute: true, screenAngle: 270 });
  assert.deepEqual(seen, [{ alpha: 10, beta: 20, gamma: null, absolute: true, screenAngle: 270 }]);
});

test("motion is unavailable below protocol 21 and outside GameRush", async () => {
  const runtime = fakeMotion();
  installRuntime(runtime, 20);
  assert.equal(sdk.motion.permission(), "unavailable");
  assert.equal(await sdk.motion.requestPermission(), "unavailable");
  sdk.motion.onMotion(() => {});
  assert.equal(runtime.motion.length, 0);

  delete globalThis.GRushInfo;
  globalThis.location = { protocol: "https:", hostname: "example.com" };
  assert.equal(sdk.motion.permission(), "unavailable");
  assert.equal(sdk.motion.screenAngle(), 0);
});

test("an unknown permission from the runtime reads as unavailable", async () => {
  installRuntime(fakeMotion({ permission: "maybe", answer: "later" }));
  assert.equal(sdk.motion.permission(), "unavailable");
  assert.equal(await sdk.motion.requestPermission(), "unavailable");
});

test("the mock hands readings over only while the permission is granted", async () => {
  sdk.configure({ backend: "mock" });
  const seen = [];
  const orientations = [];
  sdk.motion.onMotion((reading) => seen.push(reading));
  sdk.motion.onOrientation((reading) => orientations.push(reading));

  assert.equal(sdk.motion.permission(), "granted");
  assert.equal(sdk.mock.setScreenAngle(90), true);
  assert.equal(sdk.motion.screenAngle(), 90);
  assert.equal(sdk.mock.emitMotion({ accelerationIncludingGravity: { x: 0, y: 9.8, z: 0 } }), true);
  assert.equal(sdk.mock.emitOrientation({ alpha: 1, beta: 2, gamma: 3 }), true);
  assert.deepEqual(seen, [
    {
      acceleration: null,
      accelerationIncludingGravity: { x: 0, y: 9.8, z: 0 },
      rotationRate: null,
      screenAngle: 90,
    },
  ]);
  assert.deepEqual(orientations, [
    { alpha: 1, beta: 2, gamma: 3, absolute: false, screenAngle: 90 },
  ]);

  assert.equal(sdk.mock.setMotionPermission("denied"), true);
  assert.equal(await sdk.motion.requestPermission(), "denied");
  assert.equal(
    sdk.mock.emitMotion({ accelerationIncludingGravity: { x: 0, y: 9.8, z: 0 } }),
    false,
  );
  assert.equal(seen.length, 1);
  assert.equal(sdk.mock.setMotionPermission("maybe"), false);

  sdk.mock.reset();
  assert.equal(sdk.motion.permission(), "granted");
  assert.equal(sdk.motion.screenAngle(), 0);
});

test("the mock reads only the known fields of a reading", () => {
  sdk.configure({ backend: "mock" });
  const seen = [];
  sdk.motion.onMotion((reading) => seen.push(reading));
  sdk.mock.setScreenAngle(270);

  assert.equal(
    sdk.mock.emitMotion({
      rotationRate: { x: 1, y: 2, z: 3 },
      screenAngle: undefined,
      extra: () => {},
    }),
    true,
  );
  assert.equal(sdk.mock.emitMotion({ acceleration: { x: 1, y: Number.NaN, z: 0 } }), false);
  assert.deepEqual(seen, [
    {
      acceleration: null,
      accelerationIncludingGravity: null,
      rotationRate: { x: 1, y: 2, z: 3 },
      screenAngle: 270,
    },
  ]);
  sdk.mock.reset();
});
