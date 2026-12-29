import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { canonicalOrigin, messageForCode } from "../cli/api.mjs";
import { cardImageSize, readPublishAt } from "../cli/card.mjs";
import { credentialsPath, loadCredentials, saveCredentials } from "../cli/credentials.mjs";
import {
  LOGIN_SCOPES,
  authorizeUrl,
  codeChallenge,
  createState,
  createVerifier,
  login,
} from "../cli/login.mjs";
import { run } from "../cli/main.mjs";
import {
  MAX_BUILD_BYTES,
  MAX_BUILD_FILE_COUNT,
  MAX_BUILD_PATH_BYTES,
  stripSingleRootFolder,
  validateBuildFiles,
} from "../cli/rules.mjs";
import { collectBuild, precheckBuild } from "../cli/upload.mjs";
import { crc32, readZipEntries } from "../cli/zip.mjs";

const temporaryRoots = [];
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "grush-cli-"));
  temporaryRoots.push(dir);
  return dir;
}
after(() => {
  for (const dir of temporaryRoots) fs.rmSync(dir, { recursive: true, force: true });
});

/**
 * @param {{ name: string | Buffer, data?: Buffer, method?: number, flags?: number }[]} entries 名前をバイトで渡すと UTF-8 の印を付けない
 * @param {{ zip64Locator?: boolean, entryCount?: number }} [options]
 */
function makeZip(entries, options = {}) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const data = entry.data ?? Buffer.alloc(0);
    const method = entry.method ?? 8;
    const body = method === 8 ? deflateRawSync(data) : data;
    const raw = typeof entry.name !== "string";
    const name = typeof entry.name === "string" ? Buffer.from(entry.name, "utf8") : entry.name;
    const flags = (entry.flags ?? 0) | (raw ? 0 : 0x0800);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const centralBuffer = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  const count = options.entryCount ?? entries.length;
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  const parts = [...locals, centralBuffer];
  if (options.zip64Locator) {
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50, 0);
    parts.push(locator);
  }
  parts.push(eocd);
  return Buffer.concat(parts);
}

/** @param {string} dir @param {Record<string, string | Buffer>} files */
function writeTree(dir, files) {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

describe("PKCE", () => {
  test("verifier はサーバの受ける 43 文字の base64url", () => {
    const verifier = createVerifier();
    assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(verifier, createVerifier());
    assert.match(createState(), /^[A-Za-z0-9_-]{22}$/);
  });

  test("challenge は verifier の SHA-256 の base64url（S256）", async () => {
    const verifier = createVerifier();
    const digest = Buffer.from(
      await webcrypto.subtle.digest("SHA-256", Buffer.from(verifier, "ascii")),
    );
    assert.equal(codeChallenge(verifier), digest.toString("base64url"));
    assert.match(codeChallenge(verifier), /^[A-Za-z0-9_-]{43}$/);
  });

  test("承認の URL は Unity の Editor 拡張と同じパラメータを持つ", () => {
    const url = new URL(
      authorizeUrl("https://gamerush.jp", {
        redirectUri: "http://127.0.0.1:5000",
        challenge: "c".repeat(43),
        state: "s",
        clientName: "GameRush CLI",
        scopes: LOGIN_SCOPES,
      }),
    );
    assert.equal(url.pathname, "/studio/authorize");
    assert.equal(url.searchParams.get("redirect_uri"), "http://127.0.0.1:5000");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.get("client_name"), "GameRush CLI");
    assert.equal(
      url.searchParams.get("scopes"),
      "games:read,leaderboards:read,leaderboards:write,builds:write,games:create",
    );
    assert.equal(url.searchParams.get("state"), "s");
  });
});

describe("接続先", () => {
  test("以前の本番の接続先は今の本番に読み替える", () => {
    assert.equal(canonicalOrigin("https://gamerush.cc/"), "https://gamerush.jp");
    assert.equal(canonicalOrigin("http://127.0.0.1:8787"), "http://127.0.0.1:8787");
  });

  test("ループバック以外の http は断る", () => {
    assert.throws(() => canonicalOrigin("http://example.com"), /https/);
  });
});

describe("login", () => {
  /** @param {(redirect: URL) => string} query */
  async function loginWith(query, timeoutMs = 5000) {
    let browserStatus = 0;
    const pending = login({
      origin: "http://127.0.0.1:1",
      fetch: () => Promise.reject(new Error("呼ばれない")),
      log: () => {},
      timeoutMs,
      openBrowser: async (url) => {
        const redirect = new URL(String(new URL(url).searchParams.get("redirect_uri")));
        const state = String(new URL(url).searchParams.get("state"));
        const response = await fetch(
          `${redirect.origin}/?${query(new URL(url)).replace("{state}", state)}`,
        );
        browserStatus = response.status;
        await response.text();
      },
    });
    return { pending, status: () => browserStatus };
  }

  test("state が一致しない応答は断って捨て、本物の応答を待ち続ける", async () => {
    const statuses = [];
    const exchanged = [];
    const credentials = await login({
      origin: "http://127.0.0.1:1",
      fetch: async (input, init) => {
        exchanged.push({ input, body: JSON.parse(String(init?.body)) });
        return Response.json({
          token: {
            preview: "cccccc",
            clientName: "GameRush CLI",
            scopes: ["builds:write"],
            gameIds: null,
            expiresAt: "2099-01-01T00:00:00.000Z",
          },
          secret: `grush_pat_${"c".repeat(43)}`,
        });
      },
      log: () => {},
      timeoutMs: 5000,
      openBrowser: async (url) => {
        const params = new URL(url).searchParams;
        const redirect = String(params.get("redirect_uri"));
        for (const query of [
          `code=${"x".repeat(43)}&state=other`,
          "error=access_denied&state=other",
          `code=${"x".repeat(43)}`,
          `code=${"a".repeat(43)}&state=${params.get("state")}`,
        ]) {
          const response = await fetch(`${redirect}/?${query}`);
          statuses.push(response.status);
          await response.text();
        }
      },
    });
    assert.deepEqual(statuses, [400, 400, 400, 200]);
    assert.equal(exchanged.length, 1);
    assert.equal(exchanged[0].body.code, "a".repeat(43));
    assert.equal(credentials.token, `grush_pat_${"c".repeat(43)}`);
  });

  test("承認されなかった応答はエラーにする", async () => {
    const { pending, status } = await loginWith(() => "error=access_denied&state={state}");
    await assert.rejects(pending, /承認されませんでした（access_denied）/);
    assert.equal(status(), 400);
  });

  test("承認が来なければ時間切れになる", async () => {
    const pending = login({
      origin: "http://127.0.0.1:1",
      fetch: () => Promise.reject(new Error("呼ばれない")),
      log: () => {},
      timeoutMs: 50,
      openBrowser: () => {},
    });
    await assert.rejects(pending, /時間が切れました/);
  });
});

describe("zip", () => {
  test("stored と deflate を読み、ディレクトリのエントリを飛ばす", () => {
    const zip = makeZip([
      { name: "game/", method: 0 },
      { name: "game/index.html", data: Buffer.from("<html></html>"), method: 0 },
      { name: "game/main.js", data: Buffer.from("console.log(1);".repeat(100)) },
    ]);
    const entries = readZipEntries(zip);
    assert.deepEqual(
      entries.map((entry) => entry.path),
      ["game/index.html", "game/main.js"],
    );
    assert.equal(entries[0].read().toString(), "<html></html>");
    assert.equal(entries[1].read().toString(), "console.log(1);".repeat(100));
    assert.equal(entries[1].size, 1500);
  });

  test("UTF-8 の印の無い名前は、UTF-8 として読めれば読み、読めなければ断る", () => {
    const finder = makeZip([
      { name: Buffer.from("素材/画像.png", "utf8"), data: Buffer.from("x") },
    ]);
    assert.deepEqual(
      readZipEntries(finder).map((entry) => entry.path),
      ["素材/画像.png"],
    );
    // 「画像.png」の Shift_JIS のバイト。
    const shiftJis = Buffer.from([0x89, 0xe6, 0x91, 0x9c, 0x2e, 0x70, 0x6e, 0x67]);
    const zip = makeZip([{ name: shiftJis, data: Buffer.from("x") }]);
    assert.throws(() => readZipEntries(zip), /文字コードの分からない/);
  });

  test("パスワード付きのエントリは断る", () => {
    const zip = makeZip([{ name: "index.html", data: Buffer.from("x"), flags: 0x0001 }]);
    assert.throws(() => readZipEntries(zip), /パスワード付き/);
  });

  test("ZIP64 は断る", () => {
    const zip = makeZip([{ name: "index.html", data: Buffer.from("x") }], { zip64Locator: true });
    assert.throws(() => readZipEntries(zip), /ZIP64/);
    const counted = makeZip([{ name: "index.html", data: Buffer.from("x") }], {
      entryCount: 0xffff,
    });
    assert.throws(() => readZipEntries(counted), /ZIP64/);
  });

  test("壊れた中身は CRC で見つける", () => {
    const zip = makeZip([{ name: "index.html", data: Buffer.from("hello"), method: 0 }]);
    zip[30 + "index.html".length] ^= 0xff;
    const [entry] = readZipEntries(zip);
    assert.throws(() => entry.read(), /壊れています/);
  });

  test("zip でもない入力は断る", () => {
    assert.throws(
      () => readZipEntries(Buffer.from("not a zip at all, definitely not")),
      /zip として読めません/,
    );
  });

  test("Studio と同じく、1つのフォルダを剥がし、__MACOSX と .DS_Store を除く", () => {
    const dir = tempDir();
    const zipPath = path.join(dir, "build.zip");
    fs.writeFileSync(
      zipPath,
      makeZip([
        { name: "MyGame/index.html", data: Buffer.from("<html></html>") },
        { name: "MyGame/js/app.js", data: Buffer.from("1") },
        { name: "MyGame/js/app.js.map", data: Buffer.from("{}") },
        { name: "MyGame/.DS_Store", data: Buffer.from("x") },
        { name: "__MACOSX/MyGame/._index.html", data: Buffer.from("x") },
      ]),
    );
    const { files, skipped } = collectBuild(zipPath);
    assert.deepEqual(
      files.map((file) => file.path),
      ["index.html", "js/app.js"],
    );
    assert.deepEqual(skipped, ["js/app.js.map"]);
  });

  test("一番上に index.html があればフォルダを剥がさない", () => {
    assert.deepEqual(stripSingleRootFolder(["index.html"]), ["index.html"]);
    assert.deepEqual(stripSingleRootFolder(["a/index.html", "a/x.js"]), ["index.html", "x.js"]);
    assert.deepEqual(stripSingleRootFolder(["a/b/index.html"]), ["a/b/index.html"]);
    assert.deepEqual(stripSingleRootFolder(["a/x.js", "b/index.html"]), ["a/x.js", "b/index.html"]);
    // ロード設定だけでは剥がさない（Studio と同じ）。
    assert.deepEqual(stripSingleRootFolder(["a/__grush-player.json", "a/x.js"]), [
      "a/__grush-player.json",
      "a/x.js",
    ]);
    // 剥がすと Godot の書き出しになるときは剥がす。
    assert.deepEqual(stripSingleRootFolder(["a/game.pck", "a/game.wasm", "a/game.js"]), [
      "game.pck",
      "game.wasm",
      "game.js",
    ]);
    // 剥がす前が Unity のビルドなら剥がさない。
    const unity = [
      "a/Build/g.loader.js",
      "a/Build/g.framework.js",
      "a/Build/g.wasm",
      "a/Build/g.data",
      "a/x.pck",
      "a/x.wasm",
      "a/x.js",
    ];
    assert.deepEqual(stripSingleRootFolder(unity), unity);
  });
});

describe("上げる前の検査", () => {
  const ok = { path: "index.html", size: 10 };

  test("GameRush の規則で断る", () => {
    const cases = [
      [[], "build.noFiles"],
      [[ok, { path: "a.exe", size: 1 }], "build.unsupportedExtension"],
      [[ok, { path: "../a.js", size: 1 }], "build.unsafeSegment"],
      [[ok, { path: "a//b.js", size: 1 }], "build.unsafeSegment"],
      [[ok, { path: "a.js", size: 1 }, { path: "a.js", size: 1 }], "build.duplicatePath"],
      [[{ path: "main.js", size: 1 }], "build.missingEntry"],
      [[ok, { path: "__grush-player.json", size: 1 }], "build.conflictingEntry"],
      [[ok, { path: "a.js", size: MAX_BUILD_BYTES }], "build.tooLarge"],
      [[ok, { path: "sub/page.html.gz", size: 1 }], "build.compressedHtml"],
      [[ok, { path: "big.html", size: 5 * 1024 * 1024 + 1 }], "build.htmlTooLarge"],
      [[ok, { path: "grush.json", size: 64 * 1024 + 1 }], "build.leaderboardManifestTooLarge"],
    ];
    for (const [files, code] of cases) {
      const result = validateBuildFiles(/** @type {any} */ (files));
      assert.equal(result.ok ? "ok" : result.code, code, JSON.stringify(files));
    }
  });

  test("使えない文字と長すぎるパスは、上げる前に理由とファイルを添えて断る", () => {
    const check = (/** @type {string} */ name) => () =>
      precheckBuild([
        { path: "index.html", size: 4, read: () => Buffer.from("<p>x") },
        { path: name, size: 1, read: () => Buffer.from("x") },
      ]);
    assert.throws(check("img/a#1.png"), /使えない文字.*img\/a#1\.png/);
    // 端末に出ない文字は見える表記にする。
    assert.throws(check("img/a\nb.png"), /使えない文字.*img\/a\\u000ab\.png/);
    assert.throws(check(`${"a".repeat(MAX_BUILD_PATH_BYTES - 2)}.js`), /長すぎます.*512 バイト/);
    check(`${"a".repeat(MAX_BUILD_PATH_BYTES - 3)}.js`)();
    check("img/画像 (1)&'!.png")();
  });

  test("ファイル数の上限", () => {
    const files = [
      ok,
      ...Array.from({ length: MAX_BUILD_FILE_COUNT }, (_, i) => ({ path: `f${i}.js`, size: 1 })),
    ];
    assert.equal(
      validateBuildFiles(files).ok ? "ok" : /** @type {any} */ (validateBuildFiles(files)).code,
      "build.tooManyFiles",
    );
    assert.ok(validateBuildFiles(files.slice(0, MAX_BUILD_FILE_COUNT)).ok);
  });

  test("ロード設定だけを入口にでき、.br / .gz はその前の拡張子で決まる", () => {
    const result = validateBuildFiles([
      { path: "__grush-player.json", size: 100 },
      { path: "Build/x.wasm.br", size: 100 },
      { path: "Build/x.data.gz", size: 100 },
    ]);
    assert.deepEqual(result, { ok: true, totalBytes: 300 });
  });

  test("圧縮したファイルは展開せずにそのまま送る（サーバも encoding の無いファイルを展開しない）", () => {
    const notGzip = Buffer.from("not really gzip");
    const files = [
      { path: "index.html", size: 4, read: () => Buffer.from("<p>x") },
      { path: "a.data.gz", size: notGzip.length, read: () => notGzip },
    ];
    assert.deepEqual(precheckBuild(files), { totalBytes: 4 + notGzip.length });
  });

  test("index.html のルート絶対パスの参照を断る", () => {
    const html = Buffer.from('<script src="/assets/app.js"></script>');
    assert.throws(
      () => precheckBuild([{ path: "index.html", size: html.length, read: () => html }]),
      /ルート絶対パス/,
    );
  });

  test("フォルダの中のプレイに要らないファイルは除いて知らせる", () => {
    const dir = tempDir();
    writeTree(dir, {
      "index.html": "<p>hi</p>",
      "index.html.gz": "x",
      "__grush-canvas.json": "{}",
      "app.css.map": "{}",
      "Thumbs.db": "x",
      "img/a.png": "x",
    });
    const { files, skipped } = collectBuild(dir);
    assert.deepEqual(
      files.map((file) => file.path),
      ["img/a.png", "index.html"],
    );
    assert.deepEqual(skipped.sort(), ["__grush-canvas.json", "app.css.map", "index.html.gz"]);
  });
});

describe("保存したトークン", () => {
  test("Unity と同じフォルダの別ファイルに、本人だけが読める権限で書く", {
    skip: process.platform === "win32",
  }, () => {
    const home = tempDir();
    const host = {
      env: { XDG_CONFIG_HOME: path.join(home, "config") },
      platform: "linux",
      homedir: home,
    };
    const credentials = {
      origin: "https://gamerush.jp",
      token: `grush_pat_${"a".repeat(43)}`,
      preview: "aaaaaa",
      clientName: "GameRush CLI",
      expiresAt: "2099-01-01T00:00:00.000Z",
      scopes: ["builds:write"],
      gameIds: null,
    };
    saveCredentials(host, credentials);
    const file = credentialsPath(host);
    assert.equal(file, path.join(home, "config", "gamerush", "cli-token.json"));
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
    assert.deepEqual(loadCredentials(host), credentials);
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(file, "utf8"))), [
      "origin",
      "token",
      "preview",
      "clientName",
      "expiresAt",
      "scopes",
      "gameIds",
    ]);
  });

  test("保存に失敗しても、前に保存したトークンは消さない", {
    skip: process.platform === "win32",
  }, () => {
    const home = tempDir();
    const host = {
      env: { XDG_CONFIG_HOME: path.join(home, "config") },
      platform: "linux",
      homedir: home,
    };
    const base = {
      origin: "https://gamerush.jp",
      preview: "aaaaaa",
      clientName: "GameRush CLI",
      expiresAt: "2099-01-01T00:00:00.000Z",
      scopes: ["builds:write"],
      gameIds: null,
    };
    saveCredentials(host, { ...base, token: `grush_pat_${"a".repeat(43)}` });
    // 一時ファイルの場所を塞いで、書き込みを失敗させる。
    const blocker = `${credentialsPath(host)}.${process.pid}.tmp`;
    fs.mkdirSync(blocker);
    assert.throws(
      () => saveCredentials(host, { ...base, token: `grush_pat_${"b".repeat(43)}` }),
      /保存できませんでした/,
    );
    assert.equal(loadCredentials(host)?.token, `grush_pat_${"a".repeat(43)}`);
    assert.ok(fs.statSync(blocker).isDirectory());
  });

  test("macOS と Windows の場所", () => {
    assert.equal(
      credentialsPath({ env: {}, platform: "darwin", homedir: "/Users/a" }),
      "/Users/a/Library/Application Support/GameRush/cli-token.json",
    );
    assert.equal(
      credentialsPath({
        env: { APPDATA: "C:\\Users\\a\\AppData\\Roaming" },
        platform: "win32",
        homedir: "C:\\Users\\a",
      }),
      "C:\\Users\\a\\AppData\\Roaming\\GameRush\\cli-token.json",
    );
  });
});

/** GameRush の API の偽物。ブラウザの承認は、openBrowser の中で redirect_uri を叩いて代わりに行う。 */
async function startFakeGameRush() {
  const state = {
    challenge: "",
    redirectUri: "",
    secret: `grush_pat_${"b".repeat(43)}`,
    gameId: "11111111-2222-4333-8444-555555555555",
    buildId: "66666666-7777-4888-8999-000000000000",
    manifest: /** @type {{ path: string, size: number }[]} */ ([]),
    stored: /** @type {Map<string, Buffer>} */ (new Map()),
    failOnce: new Set(["js/app.js"]),
    requests: /** @type {string[]} */ ([]),
    createBodies: /** @type {any[]} */ ([]),
    cardBodies: /** @type {any[]} */ ([]),
    notifyCooldown: false,
    cardServerError: false,
    // カードの予約投稿を知っているサーバか。
    knowsSchedule: true,
    // カードの管理の一覧の応答。null なら成功を返す。
    manageResponse: /** @type {[number, any] | null} */ (null),
    cardImages:
      /** @type {{ cardId: string, contentType: string | undefined, bytes: Buffer }[]} */ ([]),
    // カードの画像の応答。前から順に返し、無くなれば成功を返す。
    cardImageResponses: /** @type {[number, any][]} */ ([]),
    // 確定の応答の公開の状態。undefined なら載せない（公開の状態を返さないサーバ）。
    completeState: /** @type {string | undefined} */ (undefined),
    builds: /** @type {any[]} */ ([]),
    publishBodies: /** @type {any[]} */ ([]),
    // 作成の本文の publish を読むサーバか。
    knowsPublish: true,
    // 公開の応答。前から順に返し、"drop" は応答を返さずに、"truncate" は 200 の本文の途中で切る。
    publishResponses: /** @type {("drop" | "truncate" | [number, any])[]} */ ([]),
  };
  const server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const url = new URL(request.url ?? "/", "http://x");
    state.requests.push(`${request.method} ${url.pathname}`);
    const json = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    const authorized = request.headers.authorization === `Bearer ${state.secret}`;

    if (request.method === "POST" && url.pathname === "/api/api-token-authorizations/exchange") {
      const body = JSON.parse(raw.toString());
      const expected = createHash("sha256").update(body.codeVerifier).digest("base64url");
      if (
        body.code !== "c".repeat(43) ||
        expected !== state.challenge ||
        body.redirectUri !== state.redirectUri
      ) {
        return json(400, { error: "Invalid authorization code." });
      }
      return json(200, {
        token: {
          id: "t",
          name: "GameRush CLI",
          preview: "bbbbbb",
          clientName: "GameRush CLI",
          scopes: LOGIN_SCOPES,
          gameIds: null,
          expiresAt: "2099-01-01T00:00:00.000Z",
          lastUsedAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        secret: state.secret,
      });
    }
    if (!authorized && url.pathname.startsWith("/api/"))
      return json(401, { error: "Unauthorized" });
    if (request.method === "POST" && url.pathname === "/api/games") {
      const body = JSON.parse(raw.toString());
      state.createBodies.push(body);
      if (body.confirmAssetRights !== true) return json(403, { code: "rights.confirmRequired" });
      return json(200, { game: { id: state.gameId, title: body.title }, mediaUploads: [] });
    }
    if (request.method === "POST" && url.pathname === `/api/games/${state.gameId}/builds`) {
      const body = JSON.parse(raw.toString());
      state.createBodies.push(body);
      state.manifest = body.files;
      const origin = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
      return json(200, {
        build: {
          id: state.buildId,
          status: "uploading",
          ...(state.knowsPublish ? { awaits_publish: body.publish === false } : {}),
        },
        uploadUrls: body.files.map((file) => ({
          path: file.path,
          key: `games/${state.gameId}/builds/${state.buildId}/${file.path}`,
          url: `${origin}/r2/${encodeURIComponent(file.path)}`,
          headers: { "If-None-Match": "*" },
        })),
        entryUrl: `https://${state.gameId}.example.test/${state.buildId}/index.html`,
      });
    }
    if (request.method === "POST" && url.pathname === `/api/games/${state.gameId}/event-cards`) {
      const body = JSON.parse(raw.toString());
      state.cardBodies.push(body);
      if (state.cardServerError) return json(500, { error: "Failed to create the event card." });
      if (body.notify && state.notifyCooldown)
        return json(409, { code: "eventCard.notifyCooldown" });
      return json(200, { card: { id: "card-1", kind: body.kind, title: body.title } });
    }
    if (
      request.method === "GET" &&
      url.pathname === `/api/games/${state.gameId}/event-cards/manage`
    ) {
      if (state.manageResponse) return json(state.manageResponse[0], state.manageResponse[1]);
      return json(200, { cards: [], ...(state.knowsSchedule ? { schedulable: true } : {}) });
    }
    const cardImage = /^\/api\/games\/([^/]+)\/event-cards\/([^/]+)\/image$/.exec(url.pathname);
    if (request.method === "PUT" && cardImage?.[1] === state.gameId) {
      const next = state.cardImageResponses.shift();
      if (next) return json(next[0], next[1]);
      state.cardImages.push({
        cardId: cardImage[2],
        contentType: request.headers["content-type"],
        bytes: raw,
      });
      return json(200, { card: { id: cardImage[2] } });
    }
    if (request.method === "GET" && url.pathname === `/api/games/${state.gameId}/builds`) {
      return json(200, { builds: state.builds });
    }
    if (request.method === "POST" && /^\/api\/builds\/[^/]+\/publish$/.test(url.pathname)) {
      state.publishBodies.push(JSON.parse(raw.toString()));
      const next = state.publishResponses.shift() ?? [200, { publishState: "published" }];
      if (next === "drop") return request.socket.destroy();
      if (next === "truncate") {
        response.writeHead(200, { "content-type": "application/json", "content-length": "100" });
        response.write("{");
        return setTimeout(() => request.socket.destroy(), 10);
      }
      return json(next[0], next[1]);
    }
    if (request.method === "PUT" && url.pathname.startsWith("/r2/")) {
      const filePath = decodeURIComponent(url.pathname.slice(4));
      if (request.headers["if-none-match"] !== "*") return json(400, {});
      if (state.failOnce.delete(filePath)) return json(500, {});
      if (state.stored.has(filePath)) {
        response.writeHead(412);
        return response.end();
      }
      state.stored.set(filePath, raw);
      response.writeHead(200);
      return response.end();
    }
    if (request.method === "POST" && url.pathname === `/api/builds/${state.buildId}/complete`) {
      const missing = state.manifest.filter(
        (file) => state.stored.get(file.path)?.length !== file.size,
      );
      if (missing.length > 0) return json(409, { error: "missing", details: { missing } });
      return json(200, {
        build: { id: state.buildId, status: "ready", version: 7 },
        ...(state.completeState === undefined ? {} : { publishState: state.completeState }),
        entryUrl: `https://${state.gameId}.example.test/${state.buildId}/index.html?v=1&t=x`,
        leaderboards: {
          failed: [{ key: "score", code: "build.leaderboardManifestSemanticsLocked" }],
        },
        achievements: {
          applied: ["first_clear"],
          unchanged: [],
          failed: [{ key: "boss", code: "build.achievementManifestLimit" }],
        },
      });
    }
    json(404, { error: "Not found" });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const origin = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  return { server, state, origin };
}

/** @param {Record<string, string>} env */
function cliDeps(env, extra = {}) {
  const home = tempDir();
  const out = [];
  const err = [];
  return {
    out,
    err,
    deps: {
      fetch: (input, init) => fetch(input, init),
      host: {
        env: { XDG_CONFIG_HOME: path.join(home, "config"), ...env },
        platform: "linux",
        homedir: home,
      },
      out: (line) => out.push(line),
      err: (line) => err.push(line),
      openBrowser: () => {},
      confirm: async () => true,
      isInteractive: false,
      sleep: async () => {},
      ...extra,
    },
  };
}

describe("通しの流れ（偽の GameRush）", () => {
  test("login から --new の upload と logout まで", {
    skip: process.platform === "win32",
  }, async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, out, err } = cliDeps(
        {},
        {
          openBrowser: async (/** @type {string} */ url) => {
            const params = new URL(url).searchParams;
            assert.equal(new URL(url).origin, fake.origin);
            fake.state.challenge = String(params.get("code_challenge"));
            fake.state.redirectUri = String(params.get("redirect_uri"));
            assert.match(fake.state.redirectUri, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
            const back = new URL(fake.state.redirectUri);
            back.searchParams.set("code", "c".repeat(43));
            back.searchParams.set("state", String(params.get("state")));
            const response = await fetch(back);
            assert.equal(response.status, 200);
            assert.match(await response.text(), /接続が完了しました/);
          },
        },
      );

      assert.equal(await run(["login", "--origin", fake.origin], deps), 0, err.join("\n"));
      const saved = loadCredentials(deps.host);
      assert.equal(saved?.token, fake.state.secret);
      assert.equal(saved?.origin, fake.origin);

      out.length = 0;
      assert.equal(await run(["whoami"], deps), 0);
      assert.ok(out.some((line) => line.includes("bbbbbb")));
      assert.ok(out.some((line) => line.includes("games:create")));

      const dir = tempDir();
      writeTree(dir, {
        "MyGame/index.html": '<!doctype html><script src="js/app.js"></script>',
        "MyGame/js/app.js": "console.log('hi');",
        "MyGame/grush.json": JSON.stringify({ leaderboards: {} }),
      });
      const zipPath = path.join(dir, "game.zip");
      fs.writeFileSync(
        zipPath,
        makeZip(
          ["index.html", "js/app.js", "grush.json"].map((name) => ({
            name: `MyGame/${name}`,
            data: fs.readFileSync(path.join(dir, "MyGame", name)),
          })),
        ),
      );

      // 対話できないところで --new を --yes なしに通さない。
      err.length = 0;
      assert.equal(await run(["upload", zipPath, "--new", "テストのゲーム"], deps), 1);
      assert.match(err.join("\n"), /--yes/);
      assert.equal(fake.state.requests.filter((r) => r === "POST /api/games").length, 0);

      out.length = 0;
      err.length = 0;
      assert.equal(
        await run(["upload", zipPath, "--new", "テストのゲーム", "--yes"], deps),
        0,
        err.join("\n"),
      );
      const [gameBody, buildBody] = fake.state.createBodies;
      assert.equal(gameBody.title, "テストのゲーム");
      assert.equal(gameBody.visibility, "private");
      assert.equal(gameBody.acceptTerms, true);
      assert.equal(gameBody.confirmAssetRights, true);
      assert.match(gameBody.operationId, /^[0-9a-f-]{36}$/);
      assert.match(buildBody.operationId, /^[0-9a-f-]{36}$/);
      assert.deepEqual(buildBody.files.map((/** @type {any} */ file) => file.path).sort(), [
        "grush.json",
        "index.html",
        "js/app.js",
      ]);
      assert.equal(fake.state.stored.get("js/app.js")?.toString(), "console.log('hi');");
      assert.ok(fake.state.requests.includes(`POST /api/builds/${fake.state.buildId}/complete`));
      const text = out.join("\n");
      assert.match(text, new RegExp(`ゲーム ID: ${fake.state.gameId}`));
      assert.match(text, new RegExp(`${fake.origin}/studio/games/${fake.state.gameId}`));
      assert.doesNotMatch(text, /example\.test/);
      assert.match(text, /スコアが投稿済み/);
      assert.match(text, /grush\.json のトロフィーの定義のうち次のものは書けませんでした/);
      assert.match(text, /・boss: 1つのゲームのトロフィーの上限を超えます/);

      // 既存のゲームへ、フォルダから。送り済みのファイルの 412 は成功に扱う。
      out.length = 0;
      err.length = 0;
      assert.equal(
        await run(["upload", path.join(dir, "MyGame"), "--game", fake.state.gameId], deps),
        0,
        err.join("\n"),
      );

      out.length = 0;
      assert.equal(await run(["logout"], deps), 0);
      assert.equal(loadCredentials(deps.host), null);
      assert.match(out.join("\n"), /失効させてください/);
    } finally {
      fake.server.close();
    }
  });

  test("GRUSH_TOKEN は保存したトークンより先に使う", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, out, err } = cliDeps({
        GRUSH_TOKEN: fake.state.secret,
        GRUSH_ORIGIN: fake.origin,
      });
      const dir = tempDir();
      writeTree(dir, { "index.html": "<p>hi</p>" });
      assert.equal(
        await run(["upload", dir, "--game", fake.state.gameId], deps),
        0,
        err.join("\n"),
      );
      assert.match(out.join("\n"), /アップロードが終わりました/);
    } finally {
      fake.server.close();
    }
  });

  test("期限の切れたトークンでは送らずにログインし直しを促す", {
    skip: process.platform === "win32",
  }, async () => {
    const { deps, err } = cliDeps({});
    saveCredentials(deps.host, {
      origin: "https://gamerush.jp",
      token: `grush_pat_${"a".repeat(43)}`,
      preview: "aaaaaa",
      clientName: "GameRush CLI",
      expiresAt: "2020-01-01T00:00:00.000Z",
      scopes: LOGIN_SCOPES,
      gameIds: null,
    });
    const dir = tempDir();
    writeTree(dir, { "index.html": "<p>hi</p>" });
    deps.fetch = () => {
      throw new Error("送らない");
    };
    assert.equal(
      await run(["upload", dir, "--game", "11111111-2222-4333-8444-555555555555"], deps),
      1,
    );
    assert.match(err.join("\n"), /期限が切れています.*grush login/);
  });

  test("API のエラーの code を日本語にする", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps({
        GRUSH_TOKEN: `grush_pat_${"z".repeat(43)}`,
        GRUSH_ORIGIN: fake.origin,
      });
      const dir = tempDir();
      writeTree(dir, { "index.html": "<p>hi</p>" });
      assert.equal(await run(["upload", dir, "--game", fake.state.gameId], deps), 1);
      assert.match(err.join("\n"), /grush login/);
    } finally {
      fake.server.close();
    }
  });
});

describe("上げてから公開する（偽の GameRush）", () => {
  const LIVE = "77777777-7777-4777-8777-777777777777";

  /**
   * @param {(fake: Awaited<ReturnType<typeof startFakeGameRush>>, cli: ReturnType<typeof cliDeps>) => Promise<void>} body
   */
  async function withFake(body) {
    const fake = await startFakeGameRush();
    try {
      await body(fake, cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin }));
    } finally {
      fake.server.close();
    }
  }

  function buildDir() {
    const dir = tempDir();
    writeTree(dir, { "index.html": "<p>hi</p>" });
    return dir;
  }

  test("--no-publish は publish: false を送り、公開の仕方を伝える", () =>
    withFake(async (fake, { deps, out, err }) => {
      fake.state.completeState = "unpublished";
      const args = ["upload", buildDir(), "--game", fake.state.gameId, "--no-publish"];
      assert.equal(await run(args, deps), 0, err.join("\n"));
      assert.equal(fake.state.createBodies[0].publish, false);
      const text = out.join("\n");
      assert.match(text, /版: +v7/);
      assert.match(text, /まだ公開していません/);
      assert.ok(text.includes(`grush publish ${fake.state.gameId} ${fake.state.buildId}`));
      assert.doesNotMatch(text, /公開の設定・申請は/);
    }));

  test("--no-publish に対応していないサーバでは、ファイルを送る前に止める", () =>
    withFake(async (fake, { deps, err }) => {
      fake.state.knowsPublish = false;
      const args = ["upload", buildDir(), "--game", fake.state.gameId, "--no-publish"];
      assert.equal(await run(args, deps), 1);
      assert.match(err.join("\n"), /--no-publish に対応していないため、何も公開せずに止めました/);
      assert.ok(!fake.state.requests.some((line) => /^PUT |\/complete$/.test(line)));
    }));

  test("--no-publish を付けない upload は、publish を送らず、前と同じ行を出す", () =>
    withFake(async (fake, { deps, out, err }) => {
      fake.state.completeState = "in_review";
      assert.equal(
        await run(["upload", buildDir(), "--game", fake.state.gameId], deps),
        0,
        err.join("\n"),
      );
      assert.ok(!("publish" in fake.state.createBodies[0]));
      assert.deepEqual(out.slice(out.indexOf("アップロードが終わりました。")), [
        "アップロードが終わりました。",
        `ゲーム ID: ${fake.state.gameId}`,
        `ビルド ID: ${fake.state.buildId}`,
        `Studio:    ${fake.origin}/studio/games/${fake.state.gameId}`,
        "試遊と公開の設定・申請は、上の Studio のゲームのページで行ってください。",
      ]);
    }));

  test("公開の状態ごとに、起きたことを伝える", () =>
    withFake(async (fake, { deps, out, err }) => {
      const { gameId, buildId } = fake.state;
      fake.state.builds = [{ id: buildId, version: 7, isLatest: false, isServed: false }];
      const again = `grush publish ${gameId} ${buildId}`;
      /** @type {[any, string[], RegExp][]} */
      const cases = [
        [{ publishState: "published" }, [], /ビルドを公開しました/],
        [{}, [], /ビルドを公開しました/],
        [{ publishState: "in_review" }, [], /審査.*待っています[\s\S]*承認されると切り替わります/],
        [
          { publishState: "in_review" },
          ["--wait-after-approval"],
          new RegExp(`承認されても切り替わりません。承認の後に ${again} をもう一度`),
        ],
        [
          { publishState: "awaiting_publish" },
          ["--wait-after-approval"],
          new RegExp(`承認済みですが、まだ公開していません。\n${again} をもう一度`),
        ],
        [{ publishState: "unpublished" }, [], /まだ公開していません/],
      ];
      for (const [response, flags, pattern] of cases) {
        out.length = 0;
        fake.state.publishBodies.length = 0;
        fake.state.publishResponses = [[200, response]];
        assert.equal(await run(["publish", gameId, buildId, ...flags], deps), 0, err.join("\n"));
        assert.match(out.join("\n"), pattern);
        assert.match(out.join("\n"), new RegExp(`v7（${buildId}）`));
        assert.deepEqual(fake.state.publishBodies, [
          flags.length > 0 ? { switchAfterApproval: false } : {},
        ]);
      }
    }));

  test("ビルド ID を省くと一番新しいビルドを公開し、もう公開か審査に出ていれば何も送らない", () =>
    withFake(async (fake, { deps, out, err }) => {
      const { gameId, buildId } = fake.state;
      const live = { id: LIVE, version: 6, isLatest: true, isServed: true, reviewApproved: true };
      const newest = { id: buildId, version: 7, isLatest: false, isServed: false };
      fake.state.builds = [newest, live];
      assert.equal(await run(["publish", gameId], deps), 0, err.join("\n"));
      assert.ok(fake.state.requests.includes(`POST /api/builds/${buildId}/publish`));

      /** @type {[any, RegExp][]} */
      const settled = [
        [{ ...newest, isLatest: true, isServed: true }, /もうゲームの使っているビルド/],
        [{ ...newest, isLatest: true }, /もう審査に出ているか、差し戻されています/],
      ];
      for (const [build, pattern] of settled) {
        fake.state.builds = [build, { ...live, isLatest: false }];
        fake.state.publishBodies.length = 0;
        out.length = 0;
        assert.equal(await run(["publish", gameId], deps), 0, err.join("\n"));
        assert.match(out.join("\n"), pattern);
        assert.equal(fake.state.publishBodies.length, 0);
      }

      // 審査に出し直す案内は、承認の後に自分で切り替える指定を落とさない。
      fake.state.builds = [{ ...newest, isLatest: true }];
      out.length = 0;
      assert.equal(await run(["publish", gameId, "--wait-after-approval"], deps), 0);
      assert.match(out.join("\n"), new RegExp(`${buildId} --wait-after-approval を実行`));

      // 一番新しいビルドを使っていても、先に公開を求めた古いビルドが残っていれば知らせる。
      fake.state.builds = [
        { ...newest, isServed: true, reviewApproved: true },
        { ...live, isServed: false, reviewApproved: false },
      ];
      out.length = 0;
      fake.state.publishBodies.length = 0;
      assert.equal(await run(["publish", gameId], deps), 0, err.join("\n"));
      assert.match(out.join("\n"), new RegExp(`先に公開を求めたビルド v6（${LIVE}）`));
      assert.equal(fake.state.publishBodies.length, 0);

      // 承認の後に公開を待っているビルドは、もう一度の公開で切り替わる。
      fake.state.builds = [{ ...newest, isLatest: true, reviewApproved: true }];
      assert.equal(await run(["publish", gameId], deps), 0, err.join("\n"));
      assert.equal(fake.state.publishBodies.length, 1);

      fake.state.builds = [];
      assert.equal(await run(["publish", gameId], deps), 1);
      assert.match(err.join("\n"), /公開できるビルドがありません/);
    }));

  test("ゲームのビルドの一覧に無いビルドは、送らずに断る", () =>
    withFake(async (fake, { deps, err }) => {
      fake.state.builds = [{ id: fake.state.buildId, version: 7 }];
      assert.equal(await run(["publish", fake.state.gameId, LIVE], deps), 1);
      assert.match(err.join("\n"), /このゲームの公開できるビルドの一覧に/);
      assert.equal(fake.state.publishBodies.length, 0);
    }));

  test("途中で状態が変わった 409 と一時的な失敗は送り直し、ほかの失敗は理由を伝える", () =>
    withFake(async (fake, { deps, err }) => {
      const { gameId, buildId } = fake.state;
      fake.state.builds = [{ id: buildId, version: 7 }];
      const conflict = { error: "Game state changed during upload. Please retry." };
      fake.state.publishResponses = [[409, conflict], [503, {}], "drop"];
      assert.equal(await run(["publish", gameId, buildId], deps), 1);
      assert.equal(fake.state.publishBodies.length, 3);
      assert.match(err.join("\n"), /公開されたかどうか分かりません.*Studio/);

      err.length = 0;
      fake.state.publishResponses = [
        [422, { code: "build.blockedHtml", params: { path: "a.html" } }],
      ];
      assert.equal(await run(["publish", gameId, buildId], deps), 1);
      assert.match(err.join("\n"), /公開できませんでした: この HTML は公開できません.*a\.html/);
    }));

  test("--wait-after-approval では、届いたか分からない公開を送り直さない", () =>
    withFake(async (fake, { deps, err }) => {
      const { gameId, buildId } = fake.state;
      fake.state.builds = [{ id: buildId, version: 7 }];
      const conflict = { error: "Game state changed during upload. Please retry." };
      fake.state.publishResponses = [[409, conflict], "drop"];
      assert.equal(await run(["publish", gameId, buildId, "--wait-after-approval"], deps), 1);
      assert.equal(fake.state.publishBodies.length, 2);
      assert.match(err.join("\n"), /公開されたかどうか分かりません/);

      // 届いたか分からない失敗の後に別の失敗が来ても、公開できなかったとは言わない。
      err.length = 0;
      fake.state.publishResponses = ["drop", [401, { error: "Sign-in required." }]];
      assert.equal(await run(["publish", gameId, buildId], deps), 1);
      assert.match(err.join("\n"), /公開されたかどうか分かりません/);

      // 成功の応答が途中で切れたときも、公開できなかったとは言わない。
      err.length = 0;
      fake.state.publishBodies.length = 0;
      fake.state.publishResponses = ["truncate"];
      assert.equal(await run(["publish", gameId, buildId, "--wait-after-approval"], deps), 1);
      assert.equal(fake.state.publishBodies.length, 1);
      assert.match(err.join("\n"), /公開されたかどうか分かりません/);
    }));

  test("送る前に、引数の誤りと保存したトークンの権限の不足を断る", {
    skip: process.platform === "win32",
  }, async () => {
    const { deps, err } = cliDeps({});
    deps.fetch = () => {
      throw new Error("送らない");
    };
    const gameId = "11111111-2222-4333-8444-555555555555";
    /** @type {[string[], RegExp][]} */
    const cases = [
      [["publish"], /grush publish <ゲーム ID>/],
      [["publish", gameId, LIVE, "x"], /grush publish <ゲーム ID>/],
      [["publish", "my-game"], /ゲーム ID の形ではありません/],
      [["publish", gameId, "v7"], /ビルド ID の形ではありません/],
      [["publish", gameId, "--wait-after-approval=false"], /値は付けられません/],
      [["upload", ".", "--game", gameId, "--no-publish=false"], /値は付けられません/],
    ];
    for (const [args, pattern] of cases) {
      err.length = 0;
      assert.equal(await run(args, deps), 1, String(args));
      assert.match(err.join("\n"), pattern);
    }
    saveCredentials(deps.host, {
      origin: "https://gamerush.jp",
      token: `grush_pat_${"a".repeat(43)}`,
      preview: "aaaaaa",
      clientName: "GameRush CLI",
      expiresAt: "2099-01-01T00:00:00.000Z",
      scopes: ["games:read"],
      gameIds: null,
    });
    err.length = 0;
    assert.equal(await run(["publish", gameId], deps), 1);
    assert.match(err.join("\n"), /builds:write.*grush login/);
  });
});

/** 形式ごとの先頭のバイトを持つ画像。 */
const CARD_IMAGES = /** @type {[string, Buffer][]} */ ([
  ["image/png", Buffer.from("\x89PNG\r\n\x1a\n\0\0\0\rIHDR", "latin1")],
  ["image/jpeg", Buffer.from("\xff\xd8\xff\xe0\0\x10JFIF", "latin1")],
  ["image/gif", Buffer.from("GIF89a\x01\0\x01\0", "latin1")],
  ["image/webp", Buffer.from("RIFF\x04\0\0\0WEBPVP8 ", "latin1")],
]);

test("カードの画像の縦横を、形式ごとのヘッダから読む", () => {
  const webp = (/** @type {string} */ chunk, /** @type {number[]} */ payload) =>
    Buffer.concat([
      Buffer.from(`RIFF\0\0\0\0WEBP${chunk}\0\0\0\0`, "latin1"),
      Buffer.from(payload),
    ]);
  // 640×360 を、それぞれの形式の書き方で持つ。
  const packed = (639 | (359 << 14)) >>> 0;
  const cases = /** @type {[string, Buffer][]} */ ([
    ["image/gif", Buffer.from([...Buffer.from("GIF89a"), 0x80, 0x02, 0x68, 0x01])],
    [
      "image/jpeg",
      Buffer.from([
        ...[0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00],
        ...[0xff, 0xff, 0xc4, 0x00, 0x03, 0x00],
        ...[0xff, 0xc2, 0x00, 0x11, 0x08, 0x01, 0x68, 0x02, 0x80],
      ]),
    ],
    ["image/webp", webp("VP8X", [0, 0, 0, 0, 0x7f, 0x02, 0, 0x67, 0x01, 0])],
    [
      "image/webp",
      webp("VP8L", [0x2f, ...[0, 8, 16, 24].map((shift) => (packed >>> shift) & 0xff)]),
    ],
    ["image/webp", webp("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, 0x80, 0x02, 0x68, 0x01])],
  ]);
  for (const [contentType, bytes] of cases) {
    assert.deepEqual(cardImageSize(bytes, contentType), { width: 640, height: 360 }, contentType);
  }
  // 途中で切れていれば読まない。
  assert.equal(cardImageSize(Buffer.from([0xff, 0xd8, 0xff]), "image/jpeg"), null);
});

describe("grush card（偽の GameRush）", () => {
  test("本文をファイルから読み、通知つきで投稿する", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, out, err } = cliDeps({
        GRUSH_TOKEN: fake.state.secret,
        GRUSH_ORIGIN: fake.origin,
      });
      const dir = tempDir();
      const bodyFile = path.join(dir, "notes.md");
      fs.writeFileSync(bodyFile, "\uFEFF新しいステージを足しました。\n- ボスを強くしました\n\n");
      const code = await run(
        [
          "card",
          "post",
          "--game",
          fake.state.gameId,
          "--title",
          " Ver 1.2 を公開しました ",
          "--body-file",
          bodyFile,
          "--notify",
        ],
        deps,
      );
      assert.equal(code, 0, err.join("\n"));
      assert.deepEqual(fake.state.cardBodies, [
        {
          kind: "update",
          title: "Ver 1.2 を公開しました",
          body: "新しいステージを足しました。\n- ボスを強くしました",
          notify: true,
        },
      ]);
      const text = out.join("\n");
      assert.match(text, /カード ID: card-1/);
      assert.match(text, new RegExp(`${fake.origin}/studio/games/${fake.state.gameId}`));
      assert.match(text, /通知を届けます/);
    } finally {
      fake.server.close();
    }
  });

  test("イベントの期間を送り、通知しないときは通知を省かずに false で送る", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const code = await run(
        [
          "card",
          "post",
          "--game",
          fake.state.gameId,
          "--kind",
          "event",
          "--title",
          "週末イベント",
          "--body",
          "スコア2倍",
          "--starts-at",
          "2027-01-10T12:00:00+09:00",
          "--ends-at=2027-01-12T23:59:00+09:00",
        ],
        deps,
      );
      assert.equal(code, 0, err.join("\n"));
      assert.deepEqual(fake.state.cardBodies[0], {
        kind: "event",
        title: "週末イベント",
        body: "スコア2倍",
        startsAt: "2027-01-10T12:00:00+09:00",
        endsAt: "2027-01-12T23:59:00+09:00",
        notify: false,
      });
    } finally {
      fake.server.close();
    }
  });

  test("--publish-at の日時で予約し、公開の日時と通知の時期を伝える", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, out, err } = cliDeps({
        GRUSH_TOKEN: fake.state.secret,
        GRUSH_ORIGIN: fake.origin,
      });
      const publishAt = `${new Date(Date.now() + 86_400_000).toISOString().slice(0, 19)}+09:00`;
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      assert.equal(
        await run([...args, "--publish-at", publishAt, "--notify"], deps),
        0,
        err.join("\n"),
      );
      assert.equal(fake.state.cardBodies[0].publishAt, publishAt);
      assert.equal(fake.state.cardBodies[0].notify, true);
      const text = out.join("\n");
      assert.ok(text.includes(`予約しました。${publishAt} に公開します`), text);
      assert.match(text, /公開したら、.*通知を届けます/);
      assert.doesNotMatch(text, /投稿しました/);
    } finally {
      fake.server.close();
    }
  });

  test("予約投稿を知らない GameRush へは、すぐに公開されないよう投稿の前に断る", async () => {
    const fake = await startFakeGameRush();
    fake.state.knowsSchedule = false;
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const publishAt = new Date(Date.now() + 86_400_000).toISOString();
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      assert.equal(await run([...args, "--publish-at", publishAt], deps), 1);
      assert.match(err.join("\n"), /まだ予約投稿に対応していません.*投稿していません/);
      assert.deepEqual(fake.state.cardBodies, []);
    } finally {
      fake.server.close();
    }
  });

  test("予約できるか確かめられないときは投稿せず、予約しないときは確かめない", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const publishAt = new Date(Date.now() + 86_400_000).toISOString();
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      fake.state.manageResponse = [403, { error: "API token is missing the games:read scope." }];
      assert.equal(await run([...args, "--publish-at", publishAt], deps), 1);
      assert.match(err.join("\n"), /games:read の両方.*投稿していません/);
      fake.state.manageResponse = [500, { error: "x" }];
      assert.equal(await run([...args, "--publish-at", publishAt], deps), 1);
      assert.deepEqual(fake.state.cardBodies, []);

      const before = fake.state.requests.length;
      assert.equal(await run(args, deps), 0);
      assert.deepEqual(fake.state.requests.slice(before), [
        `POST /api/games/${fake.state.gameId}/event-cards`,
      ]);
    } finally {
      fake.server.close();
    }
  });

  test("予約したカードに画像だけ付けられなければ、予約はできていることを伝える", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const file = path.join(tempDir(), "card.png");
      fs.writeFileSync(file, Buffer.from("\x89PNG\r\n\x1a\n0", "latin1"));
      fake.state.cardImageResponses = [[400, { code: "eventCard.imageCorrupt" }]];
      const publishAt = new Date(Date.now() + 86_400_000).toISOString();
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      assert.equal(await run([...args, "--publish-at", publishAt, "--image", file], deps), 1);
      assert.match(err.join("\n"), /予約しましたが、画像を付けられませんでした.*card image/);
    } finally {
      fake.server.close();
    }
  });

  test("--publish-at は、時差の無い日時・過ぎた日時・1 年より先を断る", () => {
    const now = Date.parse("2027-06-10T09:00:00Z");
    assert.equal(readPublishAt("2027-06-10T18:00:01+09:00", now), "2027-06-10T18:00:01+09:00");
    for (const value of [
      "2027-06-11T18:00:00",
      "2027-06-11",
      "soon",
      "2027-13-01T00:00:00Z",
      "2028-02-30T18:00:00+09:00",
    ]) {
      assert.throws(() => readPublishAt(value, now), /時差を付けた/, value);
    }
    for (const value of ["2027-06-10T09:00:00Z", "2028-06-10T09:00:00Z"]) {
      assert.throws(() => readPublishAt(value, now), /1 年以内/, value);
    }
  });

  test("通知の間隔が空いていないときは、カードを作っていないことを日本語で伝える", async () => {
    const fake = await startFakeGameRush();
    fake.state.notifyCooldown = true;
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      assert.equal(await run([...args, "--notify"], deps), 1);
      assert.match(err.join("\n"), /24 時間に 1 回.*カードは投稿していません/);
    } finally {
      fake.server.close();
    }
  });

  test("サーバの失敗では、流し直す前に Studio で確かめるよう案内する", async () => {
    const fake = await startFakeGameRush();
    fake.state.cardServerError = true;
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      assert.equal(await run(args, deps), 1);
      assert.match(err.join("\n"), /投稿されたかどうか分かりません.*Studio/);
      assert.equal(fake.state.cardBodies.length, 1);
    } finally {
      fake.server.close();
    }
  });

  test("--image の画像を、投稿したカードへそのままのバイト列で付ける", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, out, err } = cliDeps({
        GRUSH_TOKEN: fake.state.secret,
        GRUSH_ORIGIN: fake.origin,
      });
      const dir = tempDir();
      const post = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      for (const [contentType, bytes] of CARD_IMAGES) {
        // 形式は中身で決めるので、拡張子は合っていなくてよい。
        const file = path.join(dir, "card.bin");
        fs.writeFileSync(file, bytes);
        assert.equal(await run([...post, "--image", file], deps), 0, err.join("\n"));
        assert.deepEqual(fake.state.cardImages.pop(), { cardId: "card-1", contentType, bytes });
      }
      assert.match(out.join("\n"), /画像を付けました/);
    } finally {
      fake.server.close();
    }
  });

  test("使えない画像は、カードを投稿する前に断る", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const dir = tempDir();
      const svg = path.join(dir, "card.png");
      fs.writeFileSync(svg, "<svg></svg>");
      const large = path.join(dir, "large.png");
      fs.writeFileSync(large, Buffer.concat([CARD_IMAGES[0][1], Buffer.alloc(2 * 1024 * 1024)]));
      const post = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      const wide = path.join(dir, "wide.png");
      const header = Buffer.concat([CARD_IMAGES[0][1], Buffer.alloc(8)]);
      header.writeUInt32BE(4097, 16);
      header.writeUInt32BE(10, 20);
      fs.writeFileSync(wide, header);
      for (const [file, pattern] of /** @type {[string, RegExp][]} */ ([
        [wide, /4096px 以下.*4097×10/],
        [svg, /JPEG・PNG・WebP・GIF/],
        [large, /2MB 以下/],
        [path.join(dir, "missing.png"), /画像のファイルを読めません/],
      ])) {
        err.length = 0;
        assert.equal(await run([...post, "--image", file], deps), 1, file);
        assert.match(err.join("\n"), pattern);
      }
      assert.deepEqual(fake.state.requests, []);
    } finally {
      fake.server.close();
    }
  });

  test("画像だけ付けられなければ、流し直さずに card image で付けるよう案内する", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps({ GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin });
      const file = path.join(tempDir(), "card.png");
      fs.writeFileSync(file, CARD_IMAGES[0][1]);
      fake.state.cardImageResponses = [[400, { code: "eventCard.imageDimensionsTooLarge" }]];
      const args = ["card", "post", "--game", fake.state.gameId, "--title", "t", "--body", "b"];
      assert.equal(await run([...args, "--image", file], deps), 1);
      const text = err.join("\n");
      assert.match(text, /カードは投稿しました.*4096px 以下/);
      assert.match(text, /流し直さず、grush card image --game \S+ --card card-1/);
      assert.equal(fake.state.cardBodies.length, 1);
    } finally {
      fake.server.close();
    }
  });

  test("card image は、投稿してあるカードに画像を付け、一時的な失敗は送り直す", async () => {
    const fake = await startFakeGameRush();
    try {
      const { deps, err } = cliDeps(
        { GRUSH_TOKEN: fake.state.secret, GRUSH_ORIGIN: fake.origin },
        { sleep: async () => {} },
      );
      const file = path.join(tempDir(), "card.png");
      fs.writeFileSync(file, CARD_IMAGES[0][1]);
      const cardId = "77777777-2222-4333-8444-555555555555";
      const args = ["card", "image", "--game", fake.state.gameId, "--card", cardId];
      fake.state.cardImageResponses = [
        [503, { error: "disabled" }],
        [500, { error: "failed" }],
      ];
      assert.equal(await run([...args, "--image", file], deps), 0, err.join("\n"));
      assert.equal(fake.state.cardImages[0].cardId, cardId);
      assert.equal(fake.state.cardBodies.length, 0);

      fake.state.cardImageResponses = [[404, { code: "eventCard.notFound" }]];
      assert.equal(await run([...args, "--image", file], deps), 1);
      assert.match(err.join("\n"), /イベントカードが見つかりません/);

      fake.state.cardImageResponses = [[403, { error: "An API token can only post." }]];
      assert.equal(await run([...args, "--image", file], deps), 1);
      assert.match(err.join("\n"), /grush login --cards.*まだ対応していない/);
    } finally {
      fake.server.close();
    }
  });

  test("login --cards でだけ、イベントカードの投稿の権限を求める", {
    skip: process.platform === "win32",
  }, async () => {
    const fake = await startFakeGameRush();
    try {
      /** @type {string[]} */
      const requested = [];
      const { deps, err } = cliDeps(
        {},
        {
          openBrowser: async (/** @type {string} */ url) => {
            const params = new URL(url).searchParams;
            requested.push(String(params.get("scopes")));
            fake.state.challenge = String(params.get("code_challenge"));
            fake.state.redirectUri = String(params.get("redirect_uri"));
            const back = new URL(fake.state.redirectUri);
            back.searchParams.set("code", "c".repeat(43));
            back.searchParams.set("state", String(params.get("state")));
            await fetch(back);
          },
        },
      );
      assert.equal(await run(["login", "--origin", fake.origin], deps), 0, err.join("\n"));
      assert.equal(
        await run(["login", "--cards", "--origin", fake.origin], deps),
        0,
        err.join("\n"),
      );
      assert.deepEqual(requested, [
        LOGIN_SCOPES.join(","),
        [...LOGIN_SCOPES, "event-cards:write"].join(","),
      ]);
    } finally {
      fake.server.close();
    }
  });

  test("送る前に、引数の誤りと保存したトークンの権限の不足を断る", {
    skip: process.platform === "win32",
  }, async () => {
    const { deps, err } = cliDeps({});
    deps.fetch = () => {
      throw new Error("送らない");
    };
    const gameId = "11111111-2222-4333-8444-555555555555";
    const cases = [
      [["card"], /grush card post/],
      [["card", "image", "--game", gameId, "--image", "x.png"], /--card/],
      [["card", "image", "--game", gameId, "--card", gameId], /--image/],
      [["card", "post", "--title", "t", "--body", "b"], /--game/],
      [["card", "post", "--game", gameId, "--body", "b"], /--title/],
      [["card", "post", "--game", gameId, "--title", "t"], /--body/],
      [
        ["card", "post", "--game", gameId, "--title", "t", "--body", "b", "--body-file", "x"],
        /どちらか一方/,
      ],
      [
        ["card", "post", "--game", gameId, "--title", "t", "--body", "b", "--kind", "patch"],
        /--kind/,
      ],
      [
        ["card", "post", "--game", gameId, "--title", "t", "--body", "b", "--notify=false"],
        /--notify に値は付けられません/,
      ],
      [
        [
          "card",
          "post",
          "--game",
          gameId,
          "--title",
          "t",
          "--body",
          "b",
          "--starts-at",
          "2027-01-01",
        ],
        /--kind event/,
      ],
    ];
    for (const [args, pattern] of cases) {
      err.length = 0;
      assert.equal(await run(/** @type {string[]} */ (args), deps), 1, String(args));
      assert.match(err.join("\n"), /** @type {RegExp} */ (pattern));
    }

    saveCredentials(deps.host, {
      origin: "https://gamerush.jp",
      token: `grush_pat_${"a".repeat(43)}`,
      preview: "aaaaaa",
      clientName: "GameRush CLI",
      expiresAt: "2099-01-01T00:00:00.000Z",
      scopes: LOGIN_SCOPES,
      gameIds: null,
    });
    err.length = 0;
    assert.equal(
      await run(["card", "post", "--game", gameId, "--title", "t", "--body", "b"], deps),
      1,
    );
    assert.match(err.join("\n"), /event-cards:write.*grush login --cards/);
  });
});

test("the upload's grush.json achievement errors read in Japanese", () => {
  assert.equal(
    messageForCode("build.achievementManifestDuplicateKey", { key: "boss" }),
    "grush.json でトロフィーのキーが重複しています: boss",
  );
  assert.equal(
    messageForCode("build.achievementImageSize", { width: 512, height: 512, path: "f.gif" }),
    "トロフィーの報酬の画像は 512×512 ピクセルにしてください: f.gif",
  );
  // Every code the upload can answer for grush.json's achievements, with the params GameRush sends.
  const params = {
    field: "achievements[0].icon",
    limit: 50,
    key: "boss",
    path: "f.gif",
    maxKb: 1024,
    width: 512,
    height: 512,
  };
  for (const code of [
    "build.achievementManifestInvalidField",
    "build.achievementManifestUnknownField",
    "build.achievementManifestTooMany",
    "build.achievementManifestDuplicateKey",
    "build.achievementManifestLimit",
    "build.achievementImageMissing",
    "build.achievementImageCompressed",
    "build.achievementImageTooLarge",
    "build.achievementImageInvalid",
    "build.achievementImageSize",
  ]) {
    const message = messageForCode(code, params);
    assert.equal(typeof message, "string", code);
    assert.doesNotMatch(message, /[{}]/, code);
  }
});
