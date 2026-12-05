import { execFileSync } from "node:child_process";
import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { compareVersions, normalizeVersion } from "../cli/releases.mjs";

// npm へ公開する workflow（.github/workflows/npm-publish.yml）が、この run のコミットを公開するかを決める。
// 公開するのは、タグ v<版> が指すコミットそのもので、main に入ったものだけ。
// - リリースのタグは main に入る前に付け、付け直すこともある。npm に出した版は後から差し替えられない
// - provenance は run のコミットを出所として記録するので、run のコミットとタグのコミットが違えば公開しない

export const PACKAGE_NAME = "@gamerush/sdk";
const REGISTRY_URL = `https://registry.npmjs.org/${PACKAGE_NAME.replace("/", "%2f")}`;

/**
 * @typedef {{ name?: unknown, version?: unknown, private?: unknown }} PackageJson
 * @typedef {{
 *   commit: string,
 *   pkg: PackageJson,
 *   tagCommit: string | null,
 *   onMain: boolean,
 *   publishedVersions: string[] | null,
 * }} PublishFacts
 *   commit は run のコミット（GITHUB_SHA）、pkg はそのコミットの package.json。tagCommit はタグ v<版> が指すコミットで、
 *   タグが無ければ null。onMain は commit が main に入っているか。publishedVersions は npm にある版で、パッケージが無ければ null。
 * @typedef {{ publish: true, version: string, commit: string } | { publish: false, version: string, reason: string }} PublishPlan
 */

/** @param {string[]} versions @returns {string | null} */
function latestVersion(versions) {
  /** @type {string | null} */
  let latest = null;
  for (const value of versions) {
    const version = normalizeVersion(value);
    if (version !== null && (latest === null || compareVersions(version, latest) > 0))
      latest = version;
  }
  return latest;
}

/**
 * 公開しないときは理由を返す。npm の最新より新しい版なのに公開できないときは、版の抜けに気付けるよう例外にする。
 * @param {PublishFacts} facts
 * @returns {PublishPlan}
 */
export function planPublish(facts) {
  const version = String(facts.pkg.version);
  const tag = `v${version}`;
  // trusted publisher は npm のパッケージの設定に登録するので、パッケージが npm に無い間は CI から公開できない。
  // 最初の版は手で公開する。
  if (facts.publishedVersions === null) {
    return {
      publish: false,
      version,
      reason: `npm に ${PACKAGE_NAME} が無いので公開しない。最初の版は手で公開する。`,
    };
  }
  const latest = latestVersion(facts.publishedVersions);
  if (latest !== null && compareVersions(version, latest) <= 0) {
    return {
      publish: false,
      version,
      reason: `${version} は npm の最新（${latest}）より新しくないので公開しない。`,
    };
  }
  if (normalizeVersion(version) !== version) {
    throw new Error(`package.json の版 ${version} は x.y.z の形ではない。`);
  }
  if (facts.tagCommit === null) {
    throw new Error(
      `${version} は npm に無いが、タグ ${tag} が無い。タグを付けてから、そのタグでこの workflow を実行する。`,
    );
  }
  if (facts.tagCommit !== facts.commit) {
    throw new Error(
      `${version} は npm に無いが、タグ ${tag}（${facts.tagCommit}）はこの run のコミット（${facts.commit}）を指していない。タグのコミットが main に入っていれば、そのタグでこの workflow を実行する。`,
    );
  }
  if (!facts.onMain) {
    throw new Error(`タグ ${tag} のコミットが main に入っていない。main に入ってから公開する。`);
  }
  if (facts.pkg.name !== PACKAGE_NAME || facts.pkg.private === true) {
    throw new Error(
      `タグ ${tag} の package.json が公開できる形ではない（name: ${String(facts.pkg.name)}、private: ${String(facts.pkg.private)}）。`,
    );
  }
  return { publish: true, version, commit: facts.commit };
}

/**
 * npm にある版を読む。パッケージが無ければ null。ほかの失敗は、公開済みかを判断できないので例外にする。
 * @param {typeof fetch} fetchImpl
 * @returns {Promise<string[] | null>}
 */
export async function readPublishedVersions(fetchImpl) {
  const response = await fetchImpl(REGISTRY_URL, {
    headers: { accept: "application/vnd.npm.install-v1+json" },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${REGISTRY_URL} が ${response.status} を返した。`);
  const body = /** @type {{ versions?: Record<string, unknown> }} */ (await response.json());
  return Object.keys(body.versions ?? {});
}

/** @param {PublishPlan} plan @returns {string} GITHUB_OUTPUT に足す行 */
export function formatOutput(plan) {
  return plan.publish
    ? `publish=true\nversion=${plan.version}\ncommit=${plan.commit}\n`
    : `publish=false\nversion=${plan.version}\n`;
}

/** @param {string[]} args */
function git(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

/**
 * git の終了コード 1 だけを「無い」「祖先ではない」とみなす。ほかは git の失敗なので止める。
 * @param {string[]} args
 */
function gitTest(args) {
  try {
    execFileSync("git", args, { stdio: "ignore" });
    return true;
  } catch (error) {
    if (/** @type {{ status?: number }} */ (error).status === 1) return false;
    throw error;
  }
}

/** @param {string} tag @returns {string | null} */
function tagCommit(tag) {
  const ref = `refs/tags/${tag}^{commit}`;
  return gitTest(["rev-parse", "--verify", "--quiet", ref]) ? git(["rev-parse", ref]) : null;
}

async function main() {
  const commit = git(["rev-parse", "HEAD"]);
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const plan = planPublish({
    commit,
    pkg,
    tagCommit: tagCommit(`v${pkg.version}`),
    onMain: gitTest(["merge-base", "--is-ancestor", commit, "refs/remotes/origin/main"]),
    publishedVersions: await readPublishedVersions(fetch),
  });
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, formatOutput(plan));
  console.log(
    plan.publish
      ? `::notice::${PACKAGE_NAME}@${plan.version} を ${plan.commit} から公開する。`
      : `::notice::${plan.reason}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
