import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Screen"];

function installRuntime(protocolVersion, setOrientation) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: false }) };
  if (setOrientation) {
    globalThis.GRushScreen = {
      setOrientation: (...args) => {
        calls.push(args);
        return setOrientation(...args);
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
  for (const name of RUNTIME_NAMES) delete globalThis[`GRush${name}`];
});

test("screen.setOrientation passes the orientation on and returns the one GameRush took", async () => {
  for (const orientation of ["landscape", "portrait"]) {
    const calls = installRuntime(23, (value) => Promise.resolve({ orientation: value, extra: 1 }));
    assert.deepEqual(await sdk.screen.setOrientation(orientation), {
      ok: true,
      value: { orientation },
      code: "",
      message: "",
    });
    assert.deepEqual(calls, [[orientation]]);
  }
});

test("screen.setOrientation keeps GameRush's refusal and fails as internal on an unreadable result", async () => {
  installRuntime(23, () =>
    Promise.reject(Object.assign(new Error("Unknown orientation."), { code: "invalidParams" })),
  );
  assert.equal((await sdk.screen.setOrientation("auto")).code, "invalidParams");

  installRuntime(23, () => Promise.resolve({ orientation: "auto" }));
  assert.equal((await sdk.screen.setOrientation("landscape")).code, "internal");
});

test("screen.setOrientation is unsupported below protocol 23 and on an old host", async () => {
  const calls = installRuntime(22, () => Promise.resolve({ orientation: "landscape" }));
  assert.equal((await sdk.screen.setOrientation("landscape")).code, "unsupported");
  assert.deepEqual(calls, []);

  installRuntime(23, () =>
    Promise.reject(Object.assign(new Error("Unsupported."), { code: "unsupportedMethod" })),
  );
  assert.equal((await sdk.screen.setOrientation("landscape")).code, "unsupported");
});

test("the mock takes both orientations and refuses others", async () => {
  sdk.configure({ backend: "mock" });
  assert.deepEqual((await sdk.screen.setOrientation("landscape")).value, {
    orientation: "landscape",
  });
  assert.deepEqual((await sdk.screen.setOrientation("portrait")).value, {
    orientation: "portrait",
  });
  assert.equal((await sdk.screen.setOrientation("auto")).code, "invalidParams");
});
