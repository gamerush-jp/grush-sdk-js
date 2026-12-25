import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Experiments"];
const VARIANT = { key: "onboarding", variant: "short", active: true };
const HALVES = [
  { key: "control", percent: 50 },
  { key: "short", percent: 50 },
];

function rejection(code, message) {
  return Promise.reject(Object.assign(new Error(message), { code }));
}

function installRuntime(protocolVersion, answer) {
  const calls = [];
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1", isGuest: true }) };
  delete globalThis.GRushExperiments;
  if (answer) {
    globalThis.GRushExperiments = {
      getVariant: (...args) => {
        calls.push(args);
        return answer();
      },
    };
  }
  return calls;
}

let sdk;
const random = Math.random;

beforeEach(() => {
  sdk = createGRush();
});

afterEach(() => {
  Math.random = random;
  for (const name of RUNTIME_NAMES) delete globalThis[`GRush${name}`];
});

function useMock(experiments) {
  sdk.configure({ backend: "mock" });
  sdk.mock.reset();
  sdk.mock.config.experiments = experiments;
}

test("getVariant passes the key to the runtime and returns only the documented fields", async () => {
  const calls = installRuntime(25, () => Promise.resolve({ ...VARIANT, extra: 1 }));
  assert.deepEqual(await sdk.experiments.getVariant("onboarding"), {
    ok: true,
    value: VARIANT,
    code: "",
    message: "",
  });
  assert.deepEqual(calls, [["onboarding"]]);
});

test("getVariant keeps the runtime's refusals and answers internal to an unreadable result", async () => {
  for (const code of ["experimentNotFound", "unavailable", "invalidParams", "rateLimited"]) {
    installRuntime(25, () => rejection(code, "Refused."));
    assert.equal((await sdk.experiments.getVariant("onboarding")).code, code);
  }
  assert.equal(sdk.CODES.experimentNotFound, "experimentNotFound");
  for (const patch of [{ key: 1 }, { variant: "" }, { variant: null }, { active: "yes" }]) {
    installRuntime(25, () => Promise.resolve({ ...VARIANT, ...patch }));
    const label = JSON.stringify(patch);
    assert.equal((await sdk.experiments.getVariant("onboarding")).code, "internal", label);
  }
});

test("getVariant is unsupported below protocol 25, without the runtime API and on an old host", async () => {
  const calls = installRuntime(24, () => Promise.resolve(VARIANT));
  assert.equal((await sdk.experiments.getVariant("onboarding")).code, "unsupported");
  assert.deepEqual(calls, []);
  installRuntime(25);
  assert.equal((await sdk.experiments.getVariant("onboarding")).code, "unsupported");
  installRuntime(25, () => rejection("unsupportedMethod", "Unknown method."));
  assert.equal((await sdk.experiments.getVariant("onboarding")).code, "unsupported");
});

test("the mock draws by percent, keeps the variant and draws again after a reset", async () => {
  useMock([]);
  assert.equal((await sdk.experiments.getVariant("onboarding")).code, "experimentNotFound");
  assert.equal((await sdk.experiments.getVariant("Onboarding!")).code, "invalidParams");
  assert.equal((await sdk.experiments.getVariant()).code, "invalidParams");

  sdk.mock.config.experiments = [{ key: "onboarding", variants: HALVES }];
  Math.random = () => 0.5;
  assert.deepEqual((await sdk.experiments.getVariant("onboarding")).value, VARIANT);
  Math.random = () => 0.49;
  assert.deepEqual((await sdk.experiments.getVariant("onboarding")).value, VARIANT);

  useMock([{ key: "onboarding", variants: HALVES }]);
  assert.equal((await sdk.experiments.getVariant("onboarding")).value.variant, "control");
  // A variant that is no longer in the test is drawn again.
  sdk.mock.config.experiments = [
    { key: "onboarding", variants: [HALVES[1], { key: "long", percent: 50 }] },
  ];
  assert.equal((await sdk.experiments.getVariant("onboarding")).value.variant, "short");
});

test("the mock answers a fixed variant as not counted", async () => {
  useMock([{ key: "onboarding", variants: HALVES, variant: "short" }]);
  assert.deepEqual((await sdk.experiments.getVariant("onboarding")).value, {
    ...VARIANT,
    active: false,
  });
});

test("the mock leaves out an A/B test GameRush would not let the author create", async () => {
  const wrong = [
    { variants: HALVES.slice(0, 1) },
    { variants: [HALVES[0], HALVES[0]] },
    { variants: [HALVES[0], { key: "short", percent: 40 }] },
    {
      variants: [
        { key: "control", percent: 100 },
        { key: "short", percent: 0 },
      ],
    },
    { variants: [HALVES[0], { key: "Short", percent: 50 }] },
    { variants: [1, 2, 3, 4, 5].map((n) => ({ key: `v${n}`, percent: 20 })) },
    { variants: HALVES, variant: "long" },
    { variants: null },
  ];
  for (const entry of wrong) {
    useMock([{ key: "onboarding", ...entry }]);
    const label = JSON.stringify(entry);
    assert.equal(
      (await sdk.experiments.getVariant("onboarding")).code,
      "experimentNotFound",
      label,
    );
  }
  useMock(Array.from({ length: 21 }, (_, i) => ({ key: `t${i}`, variants: HALVES })));
  assert.equal((await sdk.experiments.getVariant("t19")).ok, true);
  assert.equal((await sdk.experiments.getVariant("t20")).code, "experimentNotFound");
});
