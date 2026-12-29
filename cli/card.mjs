import fs from "node:fs";
import { ApiError, CliError, messageForCode, requestJson } from "./api.mjs";
import { isOutcomeUnknown, withRetry } from "./upload.mjs";

// イベントカード（アップデート・イベント・お知らせ）の投稿と、カードの画像。API トークンの event-cards:write で通る。

export const CARD_KINDS = ["update", "event", "news"];

/** 投稿に要るトークンの権限。 */
export const CARD_SCOPE = "event-cards:write";

/** カードの画像の上限（バイト）。GameRush が受ける上限の写し。 */
export const CARD_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** カードの画像の縦横の上限（px）。GameRush が受ける上限の写し。 */
export const CARD_IMAGE_MAX_DIMENSION = 4096;
// 遅い回線でも上限の大きさの画像を送り切れる長さ。
const CARD_IMAGE_TIMEOUT_MS = 180_000;

/** 予約できる先の長さ（ミリ秒）。GameRush が受ける上限の写し。 */
export const CARD_MAX_SCHEDULE_MS = 365 * 24 * 60 * 60 * 1000;

/** @typedef {{ bytes: Uint8Array, contentType: string }} CardImage */

/**
 * @typedef {{
 *   kind: string,
 *   title: string,
 *   body: string,
 *   startsAt?: string,
 *   endsAt?: string,
 *   notify: boolean,
 *   publishAt?: string,
 * }} CardDraft
 */

/**
 * 公開を予約する日時を確かめる。時差の無い日時は、読む場所の時間帯でずれるので受けない（GameRush も断る）。
 * @param {string} value
 * @param {number} [now]
 * @returns {string}
 */
export function readPublishAt(value, now = Date.now()) {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.exec(value);
  const at = match ? Date.parse(value) : Number.NaN;
  // Date.parse は 2 月 30 日のような無い日付を翌月へ繰り越すので、年月日があるかも確かめる。
  const day = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : null;
  if (Number.isNaN(at) || day?.getUTCDate() !== Number(match?.[3])) {
    throw new CliError(
      "--publish-at を読めません。時差を付けた ISO 8601 の日時（例: 2027-04-01T18:00:00+09:00）で指定してください。",
    );
  }
  if (at <= now || at > now + CARD_MAX_SCHEDULE_MS) {
    throw new CliError("--publish-at は、今より後で 1 年以内の日時にしてください。");
  }
  return value;
}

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
 * 先頭のバイトから画像の形式を決める。拡張子は見ない（GameRush も中身で決める）。
 * @param {Buffer} bytes
 * @returns {string | null}
 */
function imageContentType(bytes) {
  const ascii = (/** @type {number} */ start, /** @type {number} */ end) =>
    bytes.toString("latin1", start, end);
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 3) === "\xff\xd8\xff") return "image/jpeg";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * ヘッダから縦横を読む。読めない形なら null（壊れているかは GameRush が決める）。
 * @param {Buffer} bytes
 * @param {string} contentType
 * @returns {{ width: number, height: number } | null}
 */
export function cardImageSize(bytes, contentType) {
  try {
    if (contentType === "image/png") {
      return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    }
    if (contentType === "image/gif") {
      return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
    }
    if (contentType === "image/webp") return webpSize(bytes);
    return jpegSize(bytes);
  } catch (error) {
    // 途中で切れたファイルでは、Buffer の読み取りが範囲の外で投げる。
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** @param {Buffer} bytes */
function webpSize(bytes) {
  const chunk = bytes.toString("latin1", 12, 16);
  if (chunk === "VP8X") {
    return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  }
  if (chunk === "VP8L") {
    const packed = bytes.readUInt32LE(21);
    return { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8 ") {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

/** @param {Buffer} bytes */
function jpegSize(bytes) {
  let offset = 2;
  while (bytes.readUInt8(offset) === 0xff) {
    const marker = bytes.readUInt8(offset + 1);
    // 0xff はマーカーの前の詰め物。
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // SOF0〜SOF15。DHT(c4)・JPG(c8)・DAC(cc) は同じ範囲にある別のマーカー。
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
    }
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  return null;
}

/**
 * カードの画像を読み、大きさと形式と縦横を手元で確かめる。カードを投稿した後に画像だけ断られるのを減らすため、投稿の前に呼ぶ。
 * @param {string} file
 * @returns {CardImage}
 */
export function readCardImage(file) {
  let bytes;
  try {
    // 上限を超えるファイルは、中身を読み込む前に断る。
    if (fs.statSync(file).size > CARD_IMAGE_MAX_BYTES) {
      throw new CliError(`${messageForCode("eventCard.imageTooLarge")}（${file}）`);
    }
    bytes = fs.readFileSync(file);
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw new CliError(`画像のファイルを読めません: ${file}`);
  }
  const contentType = imageContentType(bytes);
  if (!contentType) {
    throw new CliError(`${messageForCode("eventCard.imageUnsupported")}（${file}）`);
  }
  const size = cardImageSize(bytes, contentType);
  if (size && Math.max(size.width, size.height) > CARD_IMAGE_MAX_DIMENSION) {
    throw new CliError(
      `${messageForCode("eventCard.imageDimensionsTooLarge")}（${file}: ${size.width}×${size.height}）`,
    );
  }
  return { bytes, contentType };
}

/**
 * カードに画像を載せる。もう画像があれば差し替える。何度送っても結果は同じなので、一時的な失敗は送り直す。
 * @param {{
 *   fetch: import("./api.mjs").FetchLike,
 *   origin: string,
 *   token: string,
 *   gameId: string,
 *   cardId: string,
 *   image: CardImage,
 *   sleep?: (ms: number) => Promise<void>,
 * }} input
 * @returns {Promise<void>}
 */
export async function putCardImage(input) {
  const { fetch, origin, token, gameId, cardId, image } = input;
  const sleep = input.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  try {
    await withRetry(
      () =>
        requestJson(
          { fetch, origin, token },
          "PUT",
          `/api/games/${encodeURIComponent(gameId)}/event-cards/${encodeURIComponent(cardId)}/image`,
          image.bytes,
          { contentType: image.contentType, timeoutMs: CARD_IMAGE_TIMEOUT_MS },
        ),
      sleep,
      isOutcomeUnknown,
    );
  } catch (error) {
    // code の無い 403 は、権限の不足か、トークンで画像を受けない版の GameRush。
    if (error instanceof ApiError && error.status === 403 && error.code === null) {
      throw new CliError(
        `画像を付ける権限がありません（${error.serverError ?? "403"}）。トークンに ${CARD_SCOPE} があるか確かめてください（手元では grush login --cards）。権限があるのに断られるときは、接続先の GameRush がまだ対応していないので、Studio で付けてください。`,
      );
    }
    throw error;
  }
}

/**
 * 接続先の GameRush が予約投稿を受けるか確かめ、受けなければ投稿の前に断る。予約を知らない版は publishAt を読み飛ばし、
 * カードをすぐに公開して通知も送ってしまう。
 * @param {{
 *   fetch: import("./api.mjs").FetchLike,
 *   origin: string,
 *   token: string,
 *   gameId: string,
 * }} input
 * @returns {Promise<void>}
 */
export async function requireSchedulable(input) {
  const { fetch, origin, token, gameId } = input;
  let response;
  try {
    response = await requestJson(
      { fetch, origin, token },
      "GET",
      `/api/games/${encodeURIComponent(gameId)}/event-cards/manage`,
    );
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const reason =
      error.status === 403 && error.code === null
        ? `トークンに権限 games:read がありません（${error.serverError ?? "403"}）。--publish-at には ${CARD_SCOPE} と games:read の両方が要ります。grush login --cards で保存したトークンか、両方を選んで発行した API トークンを使ってください。`
        : error.message;
    throw new CliError(
      `予約投稿を受け付けられるか確かめられませんでした: ${reason} カードは投稿していません。`,
    );
  }
  if (response.schedulable !== true) {
    throw new CliError(
      "接続先の GameRush は、まだ予約投稿に対応していません。カードは投稿していません。",
    );
  }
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
        ...(draft.publishAt === undefined ? {} : { publishAt: draft.publishAt }),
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
