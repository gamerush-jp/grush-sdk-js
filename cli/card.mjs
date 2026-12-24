import fs from "node:fs";
import { ApiError, CliError, requestJson } from "./api.mjs";
import { isOutcomeUnknown } from "./upload.mjs";

// イベントカード（アップデート・イベント・お知らせ）の投稿。API トークンの event-cards:write で通る。

export const CARD_KINDS = ["update", "event", "news"];

/** 投稿に要るトークンの権限。 */
export const CARD_SCOPE = "event-cards:write";

/**
 * @typedef {{
 *   kind: string,
 *   title: string,
 *   body: string,
 *   startsAt?: string,
 *   endsAt?: string,
 *   notify: boolean,
 * }} CardDraft
 */

/**
 * 本文を --body か --body-file から読む。ファイルは UTF-8 で読み、先頭の BOM と末尾の改行を落とす。
 * @param {{ body?: string | boolean, "body-file"?: string | boolean }} options
 * @returns {string}
 */
export function readCardBody(options) {
  const hasBody = typeof options.body === "string";
  const hasFile = typeof options["body-file"] === "string";
  if (hasBody === hasFile) {
    throw new CliError(
      "本文は --body <本文> か --body-file <ファイル> のどちらか一方で指定してください。",
    );
  }
  if (hasBody) return String(options.body);
  const file = String(options["body-file"]);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new CliError(`本文のファイルを読めません: ${file}`);
  }
  return text.replace(/^\uFEFF/, "").replace(/\s+$/, "");
}

/**
 * イベントカードを投稿する。通知を伴いうるので、失敗しても送り直さない（同じカードを2枚作らないため）。
 * @param {{
 *   fetch: import("./api.mjs").FetchLike,
 *   origin: string,
 *   token: string,
 *   gameId: string,
 *   draft: CardDraft,
 * }} input
 * @returns {Promise<{ cardId: string, studioUrl: string }>}
 */
export async function postCard(input) {
  const { fetch, origin, token, gameId, draft } = input;
  const studioUrl = `${origin}/studio/games/${gameId}`;
  let response;
  try {
    response = await requestJson(
      { fetch, origin, token },
      "POST",
      `/api/games/${encodeURIComponent(gameId)}/event-cards`,
      {
        kind: draft.kind,
        title: draft.title,
        body: draft.body,
        ...(draft.startsAt === undefined ? {} : { startsAt: draft.startsAt }),
        ...(draft.endsAt === undefined ? {} : { endsAt: draft.endsAt }),
        notify: draft.notify,
      },
    );
  } catch (error) {
    // 接続や応答が途中で切れたときとサーバの失敗では、カードができたかどうか分からない。そのまま流し直すと2枚になる。
    if (error instanceof ApiError && isOutcomeUnknown(error)) {
      throw new CliError(
        `${error.message} カードが投稿されたかどうか分かりません。流し直す前に、Studio（${studioUrl}）の「イベントカード」で確かめてください。`,
      );
    }
    throw error;
  }
  const cardId = typeof response.card?.id === "string" ? response.card.id : "";
  if (!cardId) {
    throw new CliError(
      "投稿の応答を読めませんでした。Studio のゲームの「イベントカード」で投稿されたか確かめてください。",
    );
  }
  return { cardId, studioUrl };
}
