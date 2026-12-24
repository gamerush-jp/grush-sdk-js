import { ApiError, CliError, requestJson } from "./api.mjs";
import {
  COMPLETE_TIMEOUT_MS,
  achievementWarnings,
  isStateConflict,
  isOutcomeUnknown,
  isTransient,
  leaderboardWarnings,
  publishStateOf,
  withRetry,
} from "./upload.mjs";

// 上げてあるビルドの公開（POST /api/builds/:id/publish）と、公開の状態の伝え方。

/** 公開に要るトークンの権限。games:read は、ビルドの一覧からゲームのビルドかを確かめるのに使う。 */
export const PUBLISH_SCOPES = ["builds:write", "games:read"];

/**
 * @typedef {{
 *   id: string,
 *   version: number | null,
 *   isLatest: boolean,
 *   isServed: boolean,
 *   reviewApproved: boolean,
 * }} ListedBuild
 *
 * @typedef {{
 *   kind: "published",
 *   build: ListedBuild,
 *   publishState: string | null,
 * } | { kind: "current", build: ListedBuild, pending: ListedBuild | null }
 *   | { kind: "waiting", build: ListedBuild }} PublishResult
 *   current は一番新しいビルドをゲームがもう使っていて、waiting は一番新しいビルドがもう審査に出ているか差し戻されていて、
 *   どちらも何も送っていない。pending は、公開を求めてあって、まだ使われていない別のビルド。
 */

/** @param {ListedBuild} build */
export function buildLabel(build) {
  return build.version === null ? build.id : `v${build.version}（${build.id}）`;
}

/**
 * ビルドの公開の状態（応答の publishState）を、起きたことを言う文にする。
 * @param {string | null} state 公開の状態を返さないサーバでは null
 * @param {{ gameId: string, buildId: string, waitAfterApproval?: boolean }} target
 * @returns {string[]}
 */
export function publishStateLines(state, { gameId, buildId, waitAfterApproval = false }) {
  const command = `grush publish ${gameId} ${buildId}`;
  switch (state) {
    // 公開の状態を返さないサーバは、いつも公開する。
    case null:
    case "published":
      return [
        "ビルドを公開しました。",
        "非公開（private）のゲームでは、試遊で開くビルドが切り替わっただけで、ゲームは非公開のままです。",
      ];
    case "in_review":
      return [
        "ビルドは、運営の審査か、公開の保留の確認を待っています。終わるまでは、遊ぶ人に配るビルドは変わりません。",
        waitAfterApproval
          ? `公開中のゲームでは、承認されても切り替わりません。承認の後に ${command} をもう一度実行すると切り替わります。`
          : "承認されると切り替わります。",
        "公開を申請している非公開（private）のゲームは、承認されると公開されます（--wait-after-approval を付けても同じです）。",
      ];
    case "awaiting_publish":
      return [
        "ビルドは承認済みですが、まだ公開していません。",
        `${command} をもう一度実行すると切り替わります。`,
      ];
    case "unpublished":
      return [
        "ビルドはまだ公開していません。",
        `${command} か、Studio のビルドの一覧から公開できます。`,
      ];
    default:
      return [`ビルドの公開の状態は ${state} です。Studio で確かめてください。`];
  }
}

/** @param {unknown} value @returns {ListedBuild | null} */
function readListedBuild(value) {
  const build = /** @type {any} */ (value);
  if (typeof build?.id !== "string") return null;
  return {
    id: build.id,
    version: typeof build.version === "number" ? build.version : null,
    isLatest: build.isLatest === true,
    isServed: build.isServed === true,
    reviewApproved: build.reviewApproved === true,
  };
}

/**
 * 上げてあるビルドを公開する。ビルド ID を省くと、ゲームの一番新しいビルドを選ぶ。
 * @param {{
 *   fetch: import("./api.mjs").FetchLike,
 *   origin: string,
 *   token: string,
 *   gameId: string,
 *   buildId: string | null,
 *   waitAfterApproval: boolean,
 *   log: (line: string) => void,
 *   sleep?: (ms: number) => Promise<void>,
 * }} input
 * @returns {Promise<PublishResult>}
 */
export async function publishBuild(input) {
  const { fetch, origin, token, gameId, buildId, waitAfterApproval, log } = input;
  const sleep = input.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const client = { fetch, origin, token };

  const listed = await withRetry(
    () => requestJson(client, "GET", `/api/games/${encodeURIComponent(gameId)}/builds`),
    sleep,
  );
  if (!Array.isArray(listed.builds)) {
    throw new CliError("ビルドの一覧の応答を読めませんでした。");
  }
  /** @type {ListedBuild[]} 新しい順 */
  const builds = listed.builds.map(readListedBuild).filter((/** @type {any} */ b) => b !== null);
  const build =
    buildId === null
      ? builds[0]
      : builds.find((candidate) => candidate.id === buildId.toLowerCase());
  if (!build) {
    // 公開の API はビルド ID だけで動く。一覧に無い ID を送ると、別のゲームのビルドを公開しうる。
    throw new CliError(
      buildId === null
        ? "公開できるビルドがありません。先に grush upload でビルドを上げてください。"
        : `このゲームの公開できるビルドの一覧に ${buildId} がありません。ゲーム ID とビルド ID を確かめてください。一覧に載るのは新しいものだけなので、古いビルドは Studio で確かめてください。`,
    );
  }
  if (buildId === null) {
    if (build.isServed) {
      const pending = builds.find((other) => other.isLatest && !other.isServed) ?? null;
      return { kind: "current", build, pending };
    }
    // 承認済みなら、作者の公開を待っているビルドなので公開へ進む。
    if (build.isLatest && !build.reviewApproved) return { kind: "waiting", build };
  }

  log(`ビルドを公開しています: ${buildLabel(build)}`);
  // 送り直しの途中に届いたか分からない失敗があれば、最後の失敗が何でも、公開が済んでいることがある。
  let outcomeUnknown = false;
  let response;
  try {
    response = await withRetry(
      () =>
        requestJson(
          client,
          "POST",
          `/api/builds/${encodeURIComponent(build.id)}/publish`,
          waitAfterApproval ? { switchAfterApproval: false } : {},
          { timeoutMs: COMPLETE_TIMEOUT_MS },
        ),
      sleep,
      // 承認の後に切り替えない指定では、届いたか分からない公開を送り直さない。最初の公開で承認まで済んでいると、
      // 2回目は承認済みのビルドの公開として、すぐに切り替わる。
      (error) => {
        outcomeUnknown ||= isOutcomeUnknown(error);
        return isStateConflict(error) || (!waitAfterApproval && isTransient(error));
      },
    );
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (outcomeUnknown) {
      throw new CliError(
        `${error.message} ビルドが公開されたかどうか分かりません。やり直す前に、Studio（${origin}/studio/games/${gameId}）のビルドの一覧で確かめてください。`,
      );
    }
    const where = typeof error.params.path === "string" ? error.params.path : "";
    throw new CliError(
      `ビルドを公開できませんでした: ${error.message}${where && !error.message.includes(where) ? `（${where}）` : ""}`,
    );
  }
  for (const line of leaderboardWarnings(response, "公開しました")) log(line);
  for (const line of achievementWarnings(response, "公開しました")) log(line);
  return { kind: "published", build, publishState: publishStateOf(response) };
}
