import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  PACKAGE_NAME,
  formatOutput,
  planPublish,
  readPublishedVersions,
} from "../scripts/npm-publish-plan.mjs";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "89abcdef0123456789abcdef0123456789abcdef";

/** @param {Partial<import("../scripts/npm-publish-plan.mjs").PublishFacts>} overrides */
function facts(overrides = {}) {
  return {
    commit: COMMIT,
    pkg: { name: PACKAGE_NAME, version: "0.29.0" },
    tagCommit: COMMIT,
    onMain: true,
    publishedVersions: ["0.28.1"],
    ...overrides,
  };
}

describe("planPublish", () => {
  test("タグが run のコミットを指し、main に入っていて、npm の最新より新しければ公開する", () => {
    assert.deepEqual(planPublish(facts()), { publish: true, version: "0.29.0", commit: COMMIT });
  });

  test("npm にパッケージが無ければ、ほかを問わず公開しない", () => {
    const plan = planPublish(
      facts({
        pkg: { name: "grush-sdk-js", version: "0.28.0", private: true },
        tagCommit: OTHER,
        publishedVersions: null,
      }),
    );
    assert.equal(plan.publish, false);
  });

  test("公開済みの版と、npm の最新より古い版は公開しない", () => {
    for (const publishedVersions of [["0.28.1", "0.29.0"], ["0.30.0"]]) {
      const plan = planPublish(facts({ publishedVersions, tagCommit: null }));
      assert.equal(plan.publish, false);
    }
  });

  test("npm の最新は版の数の大小で決め、x.y.z でない版は見ない", () => {
    const older = planPublish(
      facts({
        pkg: { name: PACKAGE_NAME, version: "0.9.5" },
        publishedVersions: ["0.9.0", "0.10.0"],
      }),
    );
    assert.equal(older.publish, false);
    const plan = planPublish(facts({ publishedVersions: ["0.28.1", "1.0.0-beta.1"] }));
    assert.equal(plan.publish, true);
  });

  test("npm に版が 1 つも無いパッケージでも公開する", () => {
    assert.equal(planPublish(facts({ publishedVersions: [] })).publish, true);
  });

  test("npm の最新より新しいのに公開できないときは止める", () => {
    const cases = [
      [{ tagCommit: null }, /タグ v0\.29\.0 が無い/],
      [{ tagCommit: OTHER }, /この run のコミット/],
      [{ onMain: false }, /main に入っていない/],
      [{ pkg: { name: "grush-sdk-js", version: "0.29.0" } }, /公開できる形ではない/],
      [{ pkg: { name: PACKAGE_NAME, version: "0.29.0", private: true } }, /公開できる形ではない/],
      [{ pkg: { name: PACKAGE_NAME, version: "0.29.0-beta.1" } }, /x\.y\.z の形ではない/],
    ];
    for (const [overrides, message] of cases) {
      assert.throws(() => planPublish(facts(/** @type {any} */ (overrides))), message);
    }
  });
});

describe("readPublishedVersions", () => {
  /** @param {number} status @param {unknown} [body] */
  const respond = (status, body) => async () =>
    new Response(JSON.stringify(body ?? {}), { status });

  test("npm にある版を返す", async () => {
    const versions = await readPublishedVersions(
      /** @type {typeof fetch} */ (respond(200, { versions: { "0.29.0": {}, "0.30.0": {} } })),
    );
    assert.deepEqual(versions, ["0.29.0", "0.30.0"]);
  });

  test("404 はパッケージが無いとみなす", async () => {
    assert.equal(await readPublishedVersions(/** @type {typeof fetch} */ (respond(404))), null);
  });

  test("ほかの失敗は止める", async () => {
    await assert.rejects(readPublishedVersions(/** @type {typeof fetch} */ (respond(503))), /503/);
  });
});

test("GITHUB_OUTPUT には、公開するときだけコミットを書く", () => {
  assert.equal(
    formatOutput({ publish: true, version: "0.29.0", commit: COMMIT }),
    `publish=true\nversion=0.29.0\ncommit=${COMMIT}\n`,
  );
  assert.equal(
    formatOutput({ publish: false, version: "0.29.0", reason: "x" }),
    "publish=false\nversion=0.29.0\n",
  );
});
