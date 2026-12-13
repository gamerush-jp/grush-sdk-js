import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { createGRush } from "../src/sdk.js";

const RUNTIME_NAMES = ["Info", "Player", "Shop"];
const GRANT_ID = "0b6f3d2e-6a4b-4c1e-9f7a-2d5c8e1a3b4f";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  for (const name of RUNTIME_NAMES) {
    delete globalThis[`GRush${name}`];
    delete globalThis[`GameRush${name}`];
  }
  delete globalThis.location;
});

// Like the runtime, it holds one onPending handler and replaces it on the next registration.
function installRuntime(protocolVersion, results) {
  const calls = [];
  const shop = {
    handler: null,
    registrations: 0,
    onPending(handler) {
      shop.registrations += 1;
      shop.handler = handler;
      return () => {
        if (shop.handler === handler) shop.handler = null;
      };
    },
  };
  for (const name of ["products", "purchase", "pending", "ack", "owned"]) {
    shop[name] = (...args) => {
      calls.push([name, ...args]);
      return Promise.resolve(results[name]);
    };
  }
  globalThis.GRushInfo = { protocolVersion };
  globalThis.GRushPlayer = { getSelf: () => Promise.resolve({ pseudoId: "p1" }) };
  globalThis.GRushShop = shop;
  return { calls, shop };
}

const RESULTS = {
  products: {
    enabled: true,
    products: [{ sku: "gem_pack", name: "Gems", priceJpy: 120 }, { name: "no sku" }],
  },
  purchase: { status: "cancelled" },
  pending: { grants: [{ id: GRANT_ID, sku: "gem_pack", createdAt: "c" }, { sku: "no id" }] },
  ack: { acked: 1 },
  owned: { grants: [{ id: GRANT_ID, sku: "gem_pack", createdAt: "c", acked: true }] },
};

test("shop calls GRushShop from protocol 12 and reads its results", async () => {
  const { calls } = installRuntime(12, RESULTS);
  const sdk = createGRush();

  const products = await sdk.shop.products();
  assert.deepEqual(products.value, {
    enabled: true,
    products: [{ sku: "gem_pack", name: "Gems", priceJpy: 120, type: "permanent" }],
  });
  assert.deepEqual((await sdk.shop.purchase("gem_pack")).value, { status: "cancelled" });
  assert.deepEqual((await sdk.shop.pending()).value, [
    { id: GRANT_ID, sku: "gem_pack", createdAt: "c" },
  ]);
  assert.equal((await sdk.shop.ack([GRANT_ID])).value, 1);
  assert.deepEqual((await sdk.shop.owned()).value, [
    { id: GRANT_ID, sku: "gem_pack", createdAt: "c", acked: true, count: 1 },
  ]);
  assert.deepEqual(calls, [
    ["products"],
    ["purchase", "gem_pack"],
    ["pending"],
    ["ack", [GRANT_ID]],
    ["owned"],
  ]);
});

test("shop reads bare results too", async () => {
  installRuntime(12, {
    ...RESULTS,
    pending: [{ id: GRANT_ID, sku: "gem_pack", createdAt: "c" }],
    ack: 2,
    owned: [{ id: GRANT_ID, sku: "gem_pack", createdAt: "c" }],
  });
  const sdk = createGRush();
  assert.equal((await sdk.shop.pending()).value.length, 1);
  assert.equal((await sdk.shop.ack([GRANT_ID])).value, 2);
  assert.equal((await sdk.shop.owned()).value[0].acked, false);
});

test("shop keeps the item type and reads a missing one as permanent", async () => {
  installRuntime(12, {
    products: {
      enabled: true,
      products: [
        { sku: "stage.extra", name: "Stage", priceJpy: 300, type: "permanent" },
        { sku: "potion.heal", name: "Potion", priceJpy: 120, type: "consumable" },
        { sku: "old", name: "Old", priceJpy: 100 },
        { sku: "odd", name: "Odd", priceJpy: 100, type: 3 },
        { sku: "next", name: "Next", priceJpy: 100, type: "subscription" },
      ],
    },
  });
  const result = await createGRush().shop.products();
  assert.deepEqual(
    result.value.products.map((product) => [product.sku, product.type]),
    [
      ["stage.extra", "permanent"],
      ["potion.heal", "consumable"],
      ["old", "permanent"],
      ["odd", "permanent"],
      ["next", "subscription"],
    ],
  );
});

test("purchase passes through the statuses of the iOS app", async () => {
  for (const status of ["purchased", "pending", "alreadyOwned", "somethingNew"]) {
    installRuntime(12, { ...RESULTS, purchase: { status } });
    assert.deepEqual((await createGRush().shop.purchase("gem_pack")).value, { status });
  }
});

const ODDS = [
  { sku: "sword", name: "Sword", percent: 12.5 },
  { sku: "potion", name: "Potion", percent: 87.5 },
];

test("shop reads a lottery's odds from protocol 15", async () => {
  installRuntime(15, {
    products: {
      enabled: true,
      products: [
        {
          sku: "box",
          name: "Box",
          priceJpy: 120,
          type: "lottery",
          odds: ODDS.map((entry) => ({ ...entry, extra: 1 })),
          duplicatePolicy: "fallback",
          fallback: { sku: "potion", name: "Potion" },
        },
        {
          sku: "box.stack",
          name: "Stack",
          priceJpy: 300,
          type: "lottery",
          odds: ODDS,
          duplicatePolicy: "stack",
          fallback: { sku: "potion", name: "Potion" },
        },
        { sku: "no_odds", name: "x", priceJpy: 120, type: "lottery", duplicatePolicy: "stack" },
        { sku: "bad_odds", name: "x", priceJpy: 120, type: "lottery", odds: [{ sku: "a" }] },
        {
          sku: "no_fallback",
          name: "x",
          priceJpy: 120,
          type: "lottery",
          odds: ODDS,
          duplicatePolicy: "fallback",
          fallback: null,
        },
        { sku: "odd_policy", name: "x", priceJpy: 120, type: "lottery", odds: ODDS },
      ],
    },
  });
  const result = await createGRush().shop.products();
  assert.deepEqual(result.value.products, [
    {
      sku: "box",
      name: "Box",
      priceJpy: 120,
      type: "lottery",
      odds: ODDS,
      duplicatePolicy: "fallback",
      fallback: { sku: "potion", name: "Potion" },
    },
    {
      sku: "box.stack",
      name: "Stack",
      priceJpy: 300,
      type: "lottery",
      odds: ODDS,
      duplicatePolicy: "stack",
      fallback: null,
    },
  ]);
});

test("a lottery from a runtime older than protocol 15 is left out", async () => {
  installRuntime(14, {
    products: {
      enabled: true,
      products: [
        { sku: "gem", name: "Gem", priceJpy: 120 },
        {
          sku: "box",
          name: "Box",
          priceJpy: 120,
          type: "lottery",
          odds: ODDS,
          duplicatePolicy: "stack",
        },
      ],
    },
  });
  const result = await createGRush().shop.products();
  assert.deepEqual(
    result.value.products.map((product) => product.sku),
    ["gem"],
  );
});

test("purchase reads the granted item and a lottery's draw", async () => {
  const cases = [
    [
      { status: "purchased", sku: "gem" },
      { status: "purchased", sku: "gem" },
    ],
    [
      { status: "purchased", sku: "potion", drawnSku: "sword", fallback: true },
      { status: "purchased", sku: "potion", drawnSku: "sword", fallback: true },
    ],
    // A draw without its fallback flag is half a draw, and only the granted item is kept.
    [
      { status: "purchased", sku: "sword", drawnSku: "sword" },
      { status: "purchased", sku: "sword" },
    ],
    [{ status: "purchased", sku: "", drawnSku: "sword", fallback: false }, { status: "purchased" }],
    // pending has not granted anything yet.
    [{ status: "pending", sku: "gem" }, { status: "pending" }],
  ];
  for (const [raw, expected] of cases) {
    installRuntime(15, { ...RESULTS, purchase: raw });
    assert.deepEqual((await createGRush().shop.purchase("gem")).value, expected);
  }
});

test("owned reads the count and fills 1 where GameRush sends none", async () => {
  installRuntime(15, {
    ...RESULTS,
    owned: {
      grants: [
        { id: GRANT_ID, sku: "sword", createdAt: "c", acked: true, count: 3 },
        { id: GRANT_ID, sku: "shield", createdAt: "c", acked: false, count: 0 },
        { id: GRANT_ID, sku: "helm", createdAt: "c", acked: false, count: 1.5 },
      ],
    },
  });
  assert.deepEqual(
    (await createGRush().shop.owned()).value.map((grant) => [grant.sku, grant.count]),
    [
      ["sword", 3],
      ["shield", 1],
      ["helm", 1],
    ],
  );
});

test("a closed shop lists no products", async () => {
  installRuntime(12, { products: { enabled: false, products: [{ sku: "a", name: "A" }] } });
  const result = await createGRush().shop.products();
  assert.deepEqual(result.value, { enabled: false, products: [] });
});

test("an unreadable result is internal", async () => {
  installRuntime(12, { products: null, purchase: {} });
  const sdk = createGRush();
  assert.equal((await sdk.shop.products()).code, "internal");
  assert.equal((await sdk.shop.purchase("gem")).code, "internal");
});

test("a malformed sku is invalidParams and never reaches GameRush", async () => {
  const { calls } = installRuntime(12, RESULTS);
  const sdk = createGRush();
  for (const sku of ["", "Gem", "_gem", "gem|1", "a".repeat(65), 3, undefined]) {
    const result = await sdk.shop.purchase(sku);
    assert.equal(result.code, "invalidParams", String(sku));
  }
  assert.equal((await sdk.shop.purchase("a".repeat(64))).ok, true);
  assert.equal(calls.length, 1);
});

test("a malformed ack list is invalidParams and never reaches GameRush", async () => {
  const { calls } = installRuntime(12, RESULTS);
  const sdk = createGRush();
  for (const ids of [
    undefined,
    "g1",
    [],
    ["not-a-uuid"],
    [GRANT_ID, 3],
    Array(101).fill(GRANT_ID),
  ]) {
    assert.equal((await sdk.shop.ack(ids)).code, "invalidParams", JSON.stringify(ids));
  }
  assert.equal((await sdk.shop.ack(Array(100).fill(GRANT_ID.toUpperCase()))).ok, true);
  assert.equal(calls.length, 1);
});

test("every shop call is unsupported below protocol 12", async () => {
  const { calls, shop } = installRuntime(11, RESULTS);
  const sdk = createGRush();
  for (const result of [
    await sdk.shop.products(),
    await sdk.shop.purchase("gem_pack"),
    await sdk.shop.purchase("Bad sku"),
    await sdk.shop.pending(),
    await sdk.shop.ack([GRANT_ID]),
    await sdk.shop.ack([]),
    await sdk.shop.owned(),
  ]) {
    assert.equal(result.code, "unsupported");
  }
  sdk.shop.onPending(() => {});
  assert.equal(shop.registrations, 0);
  assert.equal(calls.length, 0);
});

test("errors from GRushShop keep their code", async () => {
  installRuntime(12, RESULTS);
  globalThis.GRushShop.purchase = () =>
    Promise.reject(Object.assign(new Error("not here"), { code: "unsupportedMethod" }));
  globalThis.GRushShop.pending = () =>
    Promise.reject(Object.assign(new Error("slow"), { code: "rateLimited", retryAfterMs: 2000 }));
  const sdk = createGRush();
  assert.equal((await sdk.shop.purchase("gem")).code, "unsupported");
  const limited = await sdk.shop.pending();
  assert.equal(limited.code, "rateLimited");
  assert.equal(limited.retryAfterMs, 2000);
});

test("onPending registers once on GRushShop and hands each handler a copy", () => {
  const { shop } = installRuntime(12, RESULTS);
  const sdk = createGRush();
  const first = [];
  const second = [];
  const stopFirst = sdk.shop.onPending((event) => {
    event.sku = "changed";
    first.push(event);
  });
  const stopSecond = sdk.shop.onPending((event) => second.push(event));
  assert.equal(shop.registrations, 1);

  shop.handler({ sku: "gem_pack", extra: 1 });
  shop.handler({ nope: true });
  assert.deepEqual(first, [{ sku: "changed" }]);
  assert.deepEqual(second, [{ sku: "gem_pack" }]);

  stopFirst();
  stopSecond();
  assert.equal(shop.handler, null);
});

function mockSdk() {
  globalThis.location = { protocol: "http:", hostname: "localhost" };
  const sdk = createGRush();
  sdk.mock.reset();
  return sdk;
}

test("the mock sells the configured products and grants at once", async () => {
  const sdk = mockSdk();
  assert.deepEqual((await sdk.shop.products()).value, { enabled: true, products: [] });
  sdk.mock.config.shopProducts = [
    { sku: "gem_pack", name: "Gems", priceJpy: 120 },
    { sku: "Bad", name: "Bad", priceJpy: 100 },
    { sku: "odd_price", name: "Odd", priceJpy: 480 },
  ];
  assert.deepEqual((await sdk.shop.products()).value.products, [
    { sku: "gem_pack", name: "Gems", priceJpy: 120, type: "permanent" },
  ]);

  // Like the iOS app by default: the grant is in pending when the purchase returns, and no signal follows.
  const signals = [];
  sdk.shop.onPending((event) => signals.push(event));
  assert.deepEqual((await sdk.shop.purchase("gem_pack")).value, {
    status: "purchased",
    sku: "gem_pack",
  });
  await flush();
  assert.deepEqual(signals, []);

  const pending = (await sdk.shop.pending()).value;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].sku, "gem_pack");
  assert.match(pending[0].id, /^[0-9a-f-]{36}$/);
  assert.deepEqual((await sdk.shop.purchase("gem_pack")).value, { status: "alreadyOwned" });

  assert.equal((await sdk.shop.ack([pending[0].id.toUpperCase()])).value, 1);
  assert.equal((await sdk.shop.ack([pending[0].id])).value, 0);
  assert.deepEqual((await sdk.shop.pending()).value, []);
  assert.deepEqual(
    (await sdk.shop.owned()).value.map((grant) => [grant.sku, grant.acked]),
    [["gem_pack", true]],
  );

  sdk.mock.reset();
  assert.deepEqual((await sdk.shop.owned()).value, []);
  assert.deepEqual(sdk.mock.config.shopProducts, []);
});

test("the mock sells a consumable item again and leaves it out of owned", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = [
    { sku: "stage.extra", name: "Stage", priceJpy: 300, type: "permanent" },
    { sku: "potion.heal", name: "Potion", priceJpy: 120, type: "consumable" },
    { sku: "odd", name: "Odd", priceJpy: 100, type: "subscription" },
  ];
  assert.deepEqual(
    (await sdk.shop.products()).value.products.map((product) => [product.sku, product.type]),
    [
      ["stage.extra", "permanent"],
      ["potion.heal", "consumable"],
    ],
  );
  assert.equal((await sdk.shop.purchase("odd")).code, "invalidParams");

  const potion = { status: "purchased", sku: "potion.heal" };
  assert.deepEqual((await sdk.shop.purchase("potion.heal")).value, potion);
  assert.deepEqual((await sdk.shop.purchase("potion.heal")).value, potion);
  assert.deepEqual((await sdk.shop.purchase("stage.extra")).value, {
    status: "purchased",
    sku: "stage.extra",
  });
  assert.deepEqual((await sdk.shop.purchase("stage.extra")).value, { status: "alreadyOwned" });

  const pending = (await sdk.shop.pending()).value;
  assert.deepEqual(
    pending.map((grant) => grant.sku),
    ["potion.heal", "potion.heal", "stage.extra"],
  );
  assert.notEqual(pending[0].id, pending[1].id);
  assert.equal((await sdk.shop.ack(pending.map((grant) => grant.id))).value, 3);
  assert.deepEqual((await sdk.shop.pending()).value, []);
  assert.deepEqual(
    (await sdk.shop.owned()).value.map((grant) => [grant.sku, grant.acked]),
    [["stage.extra", true]],
  );

  // After an ack the consumable item can still be bought, and the new grant waits in pending.
  assert.deepEqual((await sdk.shop.purchase("potion.heal")).value, potion);
  assert.deepEqual(
    (await sdk.shop.pending()).value.map((grant) => grant.sku),
    ["potion.heal"],
  );
});

test("the mock still signals onPending for the deprecated redirecting status", async () => {
  const sdk = mockSdk();
  assert.equal(sdk.mock.config.shopPurchaseStatus, "purchased");
  sdk.mock.config.shopProducts = [{ sku: "gem_pack", name: "Gems", priceJpy: 120 }];
  sdk.mock.config.shopPurchaseStatus = "redirecting";
  const signals = [];
  sdk.shop.onPending((event) => signals.push(event));
  assert.deepEqual((await sdk.shop.purchase("gem_pack")).value, { status: "redirecting" });
  await flush();
  assert.deepEqual(signals, [{ sku: "gem_pack" }]);
  assert.deepEqual(
    (await sdk.shop.pending()).value.map((grant) => grant.sku),
    ["gem_pack"],
  );
});

test("the mock hands over a signal that arrived before onPending once", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = [{ sku: "gem_pack", name: "Gems", priceJpy: 120 }];
  sdk.mock.config.shopPurchaseStatus = "redirecting";
  await sdk.shop.purchase("gem_pack");
  await flush();
  const signals = [];
  sdk.shop.onPending((event) => signals.push(event));
  await flush();
  assert.deepEqual(signals, [{ sku: "gem_pack" }]);
  const later = [];
  sdk.shop.onPending((event) => later.push(event));
  await flush();
  assert.deepEqual(later, []);
});

test("the mock refuses what GameRush refuses", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = [{ sku: "gem_pack", name: "Gems", priceJpy: 120 }];
  assert.equal((await sdk.shop.purchase("other")).code, "invalidParams");
  assert.equal((await sdk.shop.ack([])).code, "invalidParams");
  assert.equal((await sdk.shop.ack(["not-a-uuid"])).code, "invalidParams");
  assert.equal((await sdk.shop.ack(Array(101).fill(GRANT_ID))).code, "invalidParams");

  sdk.mock.config.shopPurchaseStatus = "cancelled";
  assert.deepEqual((await sdk.shop.purchase("gem_pack")).value, { status: "cancelled" });
  assert.deepEqual((await sdk.shop.pending()).value, []);

  sdk.mock.config.signedIn = false;
  sdk.mock.config.shopPurchaseStatus = "purchased";
  assert.equal((await sdk.shop.purchase("gem_pack")).code, "signInRequired");
  assert.equal((await sdk.shop.pending()).ok, true);

  sdk.mock.config.shopEnabled = false;
  assert.deepEqual((await sdk.shop.products()).value, { enabled: false, products: [] });
  assert.equal((await sdk.shop.purchase("gem_pack")).code, "unsupported");
});

test("the mock answers like the iOS app when asked to", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = [
    { sku: "potion.heal", name: "Potion", priceJpy: 120, type: "consumable" },
  ];
  const signals = [];
  sdk.shop.onPending((event) => signals.push(event));

  sdk.mock.config.shopPurchaseStatus = "pending";
  assert.deepEqual((await sdk.shop.purchase("potion.heal")).value, { status: "pending" });
  assert.deepEqual((await sdk.shop.pending()).value, []);

  sdk.mock.config.shopPurchaseStatus = "purchased";
  assert.deepEqual((await sdk.shop.purchase("potion.heal")).value, {
    status: "purchased",
    sku: "potion.heal",
  });
  await flush();
  assert.deepEqual(signals, []);
  assert.deepEqual(
    (await sdk.shop.pending()).value.map((grant) => grant.sku),
    ["potion.heal"],
  );
});

test("the mock hands over at most 100 pending grants, oldest first", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = Array.from({ length: 101 }, (_, index) => ({
    sku: `item${index}`,
    name: "Item",
    priceJpy: 100,
  }));
  for (let index = 0; index < 101; index += 1) await sdk.shop.purchase(`item${index}`);
  const first = (await sdk.shop.pending()).value;
  assert.equal(first.length, 100);
  assert.equal(first[0].sku, "item0");
  assert.equal((await sdk.shop.ack(first.map((grant) => grant.id))).value, 100);
  assert.deepEqual(
    (await sdk.shop.pending()).value.map((grant) => grant.sku),
    ["item100"],
  );
});

test("the mock sells items at the 50, 80 and 200 JPY prices and drops 30 JPY", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = [
    { sku: "p50", name: "Item", priceJpy: 50 },
    { sku: "p80", name: "Item", priceJpy: 80 },
    { sku: "p200", name: "Item", priceJpy: 200 },
    { sku: "p30", name: "Item", priceJpy: 30 },
  ];
  assert.deepEqual(
    (await sdk.shop.products()).value.products.map((product) => product.sku),
    ["p50", "p80", "p200"],
  );
  assert.equal((await sdk.shop.purchase("p50")).value.status, "purchased");
});

test("the prices an author can set are the GameRush price list", () => {
  const sdk = mockSdk();
  assert.deepEqual(sdk.SHOP_PRICES_JPY, [50, 80, 100, 120, 200, 300, 500, 1000, 2000, 3000, 5000]);
  assert.ok(Object.isFrozen(sdk.SHOP_PRICES_JPY));
});

const LOTTERY_CONFIG = [
  { sku: "sword", name: "Sword", priceJpy: 300 },
  { sku: "potion", name: "Potion", priceJpy: 120, type: "consumable" },
  {
    sku: "box",
    name: "Box",
    priceJpy: 120,
    type: "lottery",
    odds: [
      { sku: "sword", weightBp: 1250 },
      { sku: "potion", weightBp: 8750 },
    ],
    duplicatePolicy: "fallback",
    fallbackSku: "potion",
  },
  {
    sku: "box.stack",
    name: "Stack",
    priceJpy: 300,
    type: "lottery",
    odds: [
      { sku: "sword", weightBp: 5000 },
      { sku: "potion", weightBp: 5000 },
    ],
    duplicatePolicy: "stack",
  },
];

test("the mock lists a lottery with names and percentages, and leaves out one GameRush refuses", async () => {
  const sdk = mockSdk();
  const lottery = (fields) => ({
    sku: "bad",
    name: "Bad",
    priceJpy: 120,
    type: "lottery",
    ...fields,
  });
  const odds = [
    { sku: "sword", weightBp: 5000 },
    { sku: "potion", weightBp: 5000 },
  ];
  sdk.mock.config.shopProducts = [
    ...LOTTERY_CONFIG,
    lottery({
      sku: "bad.total",
      odds: [
        { sku: "sword", weightBp: 5000 },
        { sku: "potion", weightBp: 4999 },
      ],
      duplicatePolicy: "stack",
    }),
    lottery({
      sku: "bad.one",
      odds: [{ sku: "sword", weightBp: 10000 }],
      duplicatePolicy: "stack",
    }),
    lottery({
      sku: "bad.twice",
      odds: [
        { sku: "sword", weightBp: 5000 },
        { sku: "sword", weightBp: 5000 },
      ],
      duplicatePolicy: "stack",
    }),
    lottery({
      sku: "bad.unknown",
      odds: [
        { sku: "sword", weightBp: 5000 },
        { sku: "nope", weightBp: 5000 },
      ],
      duplicatePolicy: "stack",
    }),
    lottery({
      sku: "bad.nested",
      odds: [
        { sku: "sword", weightBp: 5000 },
        { sku: "box", weightBp: 5000 },
      ],
      duplicatePolicy: "stack",
    }),
    lottery({
      sku: "bad.fraction",
      odds: [
        { sku: "sword", weightBp: 5000.5 },
        { sku: "potion", weightBp: 4999.5 },
      ],
      duplicatePolicy: "stack",
    }),
    lottery({ sku: "bad.policy", odds, duplicatePolicy: "other" }),
    lottery({ sku: "bad.fallback", odds, duplicatePolicy: "fallback", fallbackSku: "sword" }),
    lottery({ sku: "bad.stack", odds, duplicatePolicy: "stack", fallbackSku: "potion" }),
  ];
  assert.deepEqual((await sdk.shop.products()).value.products, [
    { sku: "sword", name: "Sword", priceJpy: 300, type: "permanent" },
    { sku: "potion", name: "Potion", priceJpy: 120, type: "consumable" },
    {
      sku: "box",
      name: "Box",
      priceJpy: 120,
      type: "lottery",
      odds: [
        { sku: "sword", name: "Sword", percent: 12.5 },
        { sku: "potion", name: "Potion", percent: 87.5 },
      ],
      duplicatePolicy: "fallback",
      fallback: { sku: "potion", name: "Potion" },
    },
    {
      sku: "box.stack",
      name: "Stack",
      priceJpy: 300,
      type: "lottery",
      odds: [
        { sku: "sword", name: "Sword", percent: 50 },
        { sku: "potion", name: "Potion", percent: 50 },
      ],
      duplicatePolicy: "stack",
      fallback: null,
    },
  ]);
  assert.equal((await sdk.shop.purchase("bad.total")).code, "invalidParams");
});

test("the mock draws a lottery by its odds", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = LOTTERY_CONFIG;
  sdk.mock.config.shopPurchaseStatus = "purchased";
  const random = Math.random;
  const draws = {};
  try {
    // 12.5% sword: the draws below 0.125 hit it.
    for (let step = 0; step < 1000; step += 1) {
      Math.random = () => step / 1000;
      sdk.mock.reset();
      sdk.mock.config.shopProducts = LOTTERY_CONFIG;
      sdk.mock.config.shopPurchaseStatus = "purchased";
      const { drawnSku } = (await sdk.shop.purchase("box")).value;
      draws[drawnSku] = (draws[drawnSku] ?? 0) + 1;
    }
  } finally {
    Math.random = random;
  }
  assert.deepEqual(draws, { sword: 125, potion: 875 });
});

test("the mock hands over the substitute when a fallback lottery draws an owned item", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = LOTTERY_CONFIG;
  sdk.mock.config.shopPurchaseStatus = "purchased";
  sdk.mock.config.shopLotteryDraw = "sword";
  assert.deepEqual((await sdk.shop.purchase("box")).value, {
    status: "purchased",
    sku: "sword",
    drawnSku: "sword",
    fallback: false,
  });
  assert.deepEqual((await sdk.shop.purchase("box")).value, {
    status: "purchased",
    sku: "potion",
    drawnSku: "sword",
    fallback: true,
  });
  // A lottery is bought again and again; the permanent item drawn is still alreadyOwned on its own.
  assert.deepEqual((await sdk.shop.purchase("sword")).value, { status: "alreadyOwned" });
  assert.deepEqual(
    (await sdk.shop.pending()).value.map((grant) => grant.sku),
    ["sword", "potion"],
  );
  assert.deepEqual(
    (await sdk.shop.owned()).value.map((grant) => [grant.sku, grant.count]),
    [["sword", 1]],
  );

  sdk.mock.config.shopLotteryDraw = "potion";
  assert.deepEqual((await sdk.shop.purchase("box")).value, {
    status: "purchased",
    sku: "potion",
    drawnSku: "potion",
    fallback: false,
  });
});

test("the mock stacks an owned item a stack lottery draws, and owned counts it", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = LOTTERY_CONFIG;
  sdk.mock.config.shopLotteryDraw = "sword";
  sdk.mock.config.shopPurchaseStatus = "redirecting";
  const signals = [];
  sdk.shop.onPending((event) => signals.push(event));
  assert.deepEqual((await sdk.shop.purchase("box.stack")).value, { status: "redirecting" });
  await flush();
  assert.deepEqual(signals, [{ sku: "sword" }]);

  sdk.mock.config.shopPurchaseStatus = "purchased";
  assert.deepEqual((await sdk.shop.purchase("box.stack")).value, {
    status: "purchased",
    sku: "sword",
    drawnSku: "sword",
    fallback: false,
  });
  const pending = (await sdk.shop.pending()).value;
  assert.deepEqual(
    pending.map((grant) => grant.sku),
    ["sword", "sword"],
  );
  await sdk.shop.ack([pending[1].id]);
  const owned = (await sdk.shop.owned()).value;
  assert.equal(owned.length, 1);
  assert.deepEqual(owned[0], {
    id: pending[0].id,
    sku: "sword",
    createdAt: pending[0].createdAt,
    acked: false,
    count: 2,
  });

  sdk.mock.config.shopPurchaseStatus = "pending";
  assert.deepEqual((await sdk.shop.purchase("box.stack")).value, { status: "pending" });
  sdk.mock.reset();
  assert.equal(sdk.mock.config.shopLotteryDraw, null);
});

function installMulti(protocolVersion, result) {
  const installed = installRuntime(protocolVersion, {
    ...RESULTS,
    products: {
      enabled: true,
      products: [
        {
          sku: "box",
          name: "Box",
          priceJpy: 120,
          type: "lottery",
          odds: ODDS,
          duplicatePolicy: "stack",
          multi: { count: 10, priceJpy: 1000, extra: 1 },
        },
        {
          sku: "box.single",
          name: "Single",
          priceJpy: 120,
          type: "lottery",
          odds: ODDS,
          duplicatePolicy: "stack",
          multi: { count: 1, priceJpy: 120 },
        },
      ],
    },
  });
  installed.shop.purchaseMulti = (...args) => {
    installed.calls.push(["purchaseMulti", ...args]);
    return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
  };
  return installed;
}

test("shop reads a lottery's multi-draw and leaves out one it cannot read", async () => {
  installMulti(20, { status: "cancelled" });
  const { products } = (await createGRush().shop.products()).value;
  assert.deepEqual(products[0].multi, { count: 10, priceJpy: 1000 });
  assert.equal(products[1].sku, "box.single");
  assert.equal("multi" in products[1], false);
});

test("purchaseMulti calls GRushShop from protocol 20 and reads the draws in order", async () => {
  const draws = [
    { sku: "sword", drawnSku: "sword", fallback: false, extra: 1 },
    { sku: "potion", drawnSku: "sword", fallback: true },
  ];
  const { calls } = installMulti(20, { status: "purchased", draws });
  const sdk = createGRush();
  assert.deepEqual(await sdk.shop.purchaseMulti("box"), {
    ok: true,
    value: {
      status: "purchased",
      draws: [
        { sku: "sword", drawnSku: "sword", fallback: false },
        { sku: "potion", drawnSku: "sword", fallback: true },
      ],
    },
    code: "",
    message: "",
  });
  assert.deepEqual(calls, [["purchaseMulti", "box"]]);
});

test("purchaseMulti leaves out draws GameRush did not send whole", async () => {
  for (const [raw, value] of [
    [{ status: "purchased" }, { status: "purchased" }],
    [{ status: "purchased", draws: [] }, { status: "purchased" }],
    [
      { status: "purchased", draws: [{ sku: "sword", drawnSku: "sword", fallback: false }, {}] },
      { status: "purchased" },
    ],
    [
      { status: "pending", draws: [{ sku: "sword", drawnSku: "sword", fallback: false }] },
      { status: "pending" },
    ],
    [{ status: "cancelled" }, { status: "cancelled" }],
    [{ status: "later" }, { status: "later" }],
  ]) {
    installMulti(20, raw);
    assert.deepEqual((await createGRush().shop.purchaseMulti("box")).value, value);
  }
  installMulti(20, { draws: [] });
  assert.equal((await createGRush().shop.purchaseMulti("box")).code, "internal");
});

test("purchaseMulti is unsupported below protocol 20 while the rest of the shop works", async () => {
  const { calls } = installMulti(19, { status: "purchased" });
  const sdk = createGRush();
  assert.equal((await sdk.shop.purchaseMulti("box")).code, "unsupported");
  assert.equal((await sdk.shop.purchaseMulti("Bad sku")).code, "unsupported");
  assert.equal(calls.length, 0);
  assert.equal((await sdk.shop.purchase("box")).ok, true);
});

test("purchaseMulti checks the sku and keeps the codes of GRushShop", async () => {
  const { calls } = installMulti(
    20,
    Object.assign(new Error("no multi-draw"), { code: "unavailable" }),
  );
  const sdk = createGRush();
  for (const sku of ["Bad sku", "", 1, undefined]) {
    assert.equal((await sdk.shop.purchaseMulti(sku)).code, "invalidParams");
  }
  assert.equal(calls.length, 0);
  assert.equal((await sdk.shop.purchaseMulti("box")).code, "unavailable");
  // A runtime that reports protocol 20 but has no purchaseMulti answers unsupported.
  delete globalThis.GRushShop.purchaseMulti;
  assert.equal((await sdk.shop.purchaseMulti("box")).code, "unsupported");
});

const MULTI_CONFIG = [
  LOTTERY_CONFIG[0],
  LOTTERY_CONFIG[1],
  { ...LOTTERY_CONFIG[2], multi: { count: 10, priceJpy: 1000 } },
  { ...LOTTERY_CONFIG[3], multi: { count: 3, priceJpy: 500 } },
  { ...LOTTERY_CONFIG[2], sku: "box.plain" },
];

test("the mock lists a lottery's multi-draw and leaves out a lottery whose multi-draw GameRush refuses", async () => {
  const sdk = mockSdk();
  const bad = (sku, multi) => ({ ...LOTTERY_CONFIG[2], sku, multi });
  sdk.mock.config.shopProducts = [
    ...MULTI_CONFIG,
    bad("bad.one", { count: 1, priceJpy: 120 }),
    bad("bad.twelve", { count: 12, priceJpy: 1000 }),
    bad("bad.half", { count: 2.5, priceJpy: 120 }),
    bad("bad.price", { count: 10, priceJpy: 980 }),
    // 2 single draws cost 240: a multi-draw may not cost more than that.
    bad("bad.over", { count: 2, priceJpy: 300 }),
    bad("bad.shape", 10),
    bad("ok.equal", { count: 10, priceJpy: 1000, extra: 1 }),
    bad("ok.null", null),
  ];
  const { products } = (await sdk.shop.products()).value;
  assert.deepEqual(
    products.map((product) => [product.sku, product.multi]),
    [
      ["sword", undefined],
      ["potion", undefined],
      ["box", { count: 10, priceJpy: 1000 }],
      ["box.stack", { count: 3, priceJpy: 500 }],
      ["box.plain", undefined],
      ["ok.equal", { count: 10, priceJpy: 1000 }],
      ["ok.null", undefined],
    ],
  );
  assert.equal("multi" in products[4], false);
  assert.equal((await sdk.shop.purchaseMulti("bad.over")).code, "invalidParams");
});

test("the mock draws a multi-draw its count of times and grants each draw", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = MULTI_CONFIG;
  // The same permanent item twice in one purchase: its second draw is a duplicate.
  sdk.mock.config.shopLotteryDraw = ["sword", "potion", "sword"];
  const random = Math.random;
  let result;
  try {
    // The draws the list does not name go by the odds: 0.5 is past the sword's 12.5%.
    Math.random = () => 0.5;
    result = (await sdk.shop.purchaseMulti("box")).value;
  } finally {
    Math.random = random;
  }
  assert.equal(result.status, "purchased");
  assert.deepEqual(result.draws.slice(0, 3), [
    { sku: "sword", drawnSku: "sword", fallback: false },
    { sku: "potion", drawnSku: "potion", fallback: false },
    { sku: "potion", drawnSku: "sword", fallback: true },
  ]);
  assert.deepEqual(
    result.draws.slice(3),
    Array(7).fill({ sku: "potion", drawnSku: "potion", fallback: false }),
  );
  const pending = (await sdk.shop.pending()).value;
  assert.deepEqual(
    pending.map((grant) => grant.sku),
    result.draws.map((draw) => draw.sku),
  );
  assert.equal(new Set(pending.map((grant) => grant.id)).size, 10);
  assert.deepEqual(
    (await sdk.shop.owned()).value.map((grant) => [grant.sku, grant.count]),
    [["sword", 1]],
  );
  assert.equal((await sdk.shop.ack(pending.map((grant) => grant.id))).value, 10);

  // One sku names every draw. A stack lottery hands the owned item over again.
  sdk.mock.config.shopLotteryDraw = "sword";
  assert.deepEqual(
    (await sdk.shop.purchaseMulti("box.stack")).value.draws,
    Array(3).fill({ sku: "sword", drawnSku: "sword", fallback: false }),
  );
  assert.deepEqual(
    (await sdk.shop.owned()).value.map((grant) => [grant.sku, grant.count]),
    [["sword", 4]],
  );
  // A single draw takes the first of a list.
  sdk.mock.config.shopLotteryDraw = ["potion", "sword"];
  assert.equal((await sdk.shop.purchase("box.stack")).value.drawnSku, "potion");
});

test("the mock draws each draw of a multi-draw by the odds", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = MULTI_CONFIG;
  const random = Math.random;
  let step = 0;
  let draws;
  try {
    Math.random = () => (step++ % 10) / 10;
    draws = (await sdk.shop.purchaseMulti("box")).value.draws;
  } finally {
    Math.random = random;
  }
  // 12.5% sword: of 0, 0.1 … 0.9, the draws at 0 and 0.1 hit it, and the second is a duplicate.
  assert.deepEqual(
    draws.map((draw) => [draw.sku, draw.drawnSku, draw.fallback]),
    [
      ["sword", "sword", false],
      ["potion", "sword", true],
      ...Array(8).fill(["potion", "potion", false]),
    ],
  );
});

test("the mock refuses a multi-draw where GameRush refuses it", async () => {
  const sdk = mockSdk();
  sdk.mock.config.shopProducts = MULTI_CONFIG;
  assert.equal((await sdk.shop.purchaseMulti("box.plain")).code, "unavailable");
  assert.equal((await sdk.shop.purchaseMulti("sword")).code, "unavailable");
  assert.equal((await sdk.shop.purchaseMulti("nope")).code, "invalidParams");
  assert.equal((await sdk.shop.purchaseMulti("Bad sku")).code, "invalidParams");

  for (const status of ["cancelled", "pending"]) {
    sdk.mock.config.shopPurchaseStatus = status;
    assert.deepEqual((await sdk.shop.purchaseMulti("box")).value, { status });
  }
  sdk.mock.config.shopPurchaseStatus = "purchased";
  sdk.mock.config.signedIn = false;
  assert.equal((await sdk.shop.purchaseMulti("box")).code, "signInRequired");
  sdk.mock.config.signedIn = true;
  sdk.mock.config.shopEnabled = false;
  assert.equal((await sdk.shop.purchaseMulti("box")).code, "unsupported");
  assert.deepEqual((await sdk.shop.pending()).value, []);
});
