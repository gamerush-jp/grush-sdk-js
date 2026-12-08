// Reads grush.json for the mock with the same rules GameRush applies on upload, so a mistake shows up
// while testing locally instead of failing the upload. The messages match the ones the upload shows.
export const MANIFEST_PATH = "grush.json";

const MAX_BYTES = 64 * 1024;
const MAX_LEADERBOARDS = 20;
const MAX_TITLE_LENGTH = 60;
const KEY_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

// GameRush also refuses "." and "..": in an API path they would point to another route.
export function isLeaderboardKey(key) {
  return typeof key === "string" && key !== "." && key !== ".." && KEY_PATTERN.test(key);
}
const LINE_BREAKING_OR_CONTROL = /[\p{Cc}\p{Zl}\p{Zp}\u202A-\u202E\u2066-\u2069]+/gu;
// A lone surrogate (half of a UTF-16 pair). With the u flag a whole pair is one code point, so only
// the unpaired halves match.
const LONE_SURROGATE = /\p{Cs}/gu;
const TOP_LEVEL_FIELDS = new Set(["$schema", "leaderboards", "achievements"]);
const ENTRY_FIELDS = new Set([
  "key",
  "title",
  "sort",
  "valueType",
  "aggregation",
  "period",
  "minValue",
  "maxValue",
  "enabled",
]);
const CHOICES = {
  sort: ["desc", "asc"],
  valueType: ["int", "float", "duration_ms"],
  aggregation: ["best", "last", "sum"],
  period: ["all_time", "daily", "weekly", "monthly"],
};

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalidField(field) {
  return { ok: false, error: `${MANIFEST_PATH} has an invalid value: ${field}` };
}

// GameRush measures the file in bytes and rejects bytes that are not UTF-8, so a fetched file is
// passed in as bytes. Like GameRush, the decoder drops a leading UTF-8 BOM and one more is dropped
// before JSON.parse, as some Windows editors add one.
function readSource(source) {
  if (typeof source !== "string" && !(source instanceof Uint8Array)) {
    return { ok: true, value: source };
  }
  const bytes = typeof source === "string" ? new TextEncoder().encode(source) : source;
  if (bytes.byteLength > MAX_BYTES) {
    return { ok: false, error: `${MANIFEST_PATH} is too large (${MAX_BYTES / 1024}KB at most).` };
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, error: `${MANIFEST_PATH} can't be read as a JSON object.` };
  }
}

// The checks run in the same order as on upload, so a file with several mistakes reports the same one.
function readEntry(item, at, seen) {
  if (!isPlainObject(item)) return invalidField(at);
  for (const field of Object.keys(item)) {
    if (!ENTRY_FIELDS.has(field)) {
      return { ok: false, error: `${MANIFEST_PATH} has an unknown field: ${at}.${field}` };
    }
  }
  if (!isLeaderboardKey(item.key)) return invalidField(`${at}.key`);
  if (seen.has(item.key)) {
    return {
      ok: false,
      error: `${MANIFEST_PATH} declares the leaderboard key more than once: ${item.key}`,
    };
  }
  seen.add(item.key);
  for (const field of ["minValue", "maxValue"]) {
    const value = item[field];
    if (value !== undefined && value !== null && !Number.isFinite(value)) {
      return invalidField(`${at}.${field}`);
    }
  }
  // Like GameRush, lone surrogates are dropped first, so control characters on both sides of one
  // collapse into a single space.
  const title =
    typeof item.title === "string"
      ? item.title.replace(LONE_SURROGATE, "").replace(LINE_BREAKING_OR_CONTROL, " ").trim()
      : "";
  if (title.length < 1 || title.length > MAX_TITLE_LENGTH) return invalidField(`${at}.title`);
  for (const [field, choices] of Object.entries(CHOICES)) {
    if (!choices.includes(item[field])) return invalidField(`${at}.${field}`);
  }
  if (item.enabled !== undefined && typeof item.enabled !== "boolean") {
    return invalidField(`${at}.enabled`);
  }
  const minValue = item.minValue ?? null;
  const maxValue = item.maxValue ?? null;
  if ((minValue === null) !== (maxValue === null) || (minValue !== null && minValue >= maxValue)) {
    return invalidField(`${at}.minValue / maxValue`);
  }
  return {
    ok: true,
    entry: {
      key: item.key,
      title,
      sort: item.sort,
      valueType: item.valueType,
      aggregation: item.aggregation,
      period: item.period,
      minValue,
      maxValue,
      enabled: item.enabled !== false,
    },
  };
}

// The achievements of grush.json, read with the same rules as on upload. The image of a reward is only
// checked by its path here: GameRush reads the file itself after the upload.
const MAX_ACHIEVEMENTS = 50;
const MAX_ACHIEVEMENT_TITLE_LENGTH = 60;
const MAX_ACHIEVEMENT_DESCRIPTION_LENGTH = 200;
export const ACHIEVEMENT_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
export const ACHIEVEMENT_ICONS = [
  "trophy",
  "medal",
  "star",
  "crown",
  "flag",
  "flame",
  "bolt",
  "gem",
  "shield",
  "target",
  "rocket",
  "heart",
  "puzzle",
  "key",
  "clock",
  "sparkles",
];
// The languages GameRush shows. A text in any other language is refused.
export const ACHIEVEMENT_LOCALES = [
  "ja",
  "en",
  "ko",
  "zh-Hans",
  "zh-Hant",
  "id",
  "fil",
  "vi",
  "th",
];
// Resolves a language tag ("ko-KR", "zh-TW", "tl-PH", "kr") to one of ACHIEVEMENT_LOCALES the way GameRush
// does, or null.
const LOCALE_ALIASES = new Map([
  ["kr", "ko"],
  ["kr-kr", "ko"],
]);
const PRIMARY_LANGUAGE_ALIASES = new Map([
  ["in", "id"],
  ["tl", "fil"],
]);
export function achievementLocaleOf(value) {
  if (typeof value !== "string") return null;
  const tag = value.trim().toLowerCase().replaceAll("_", "-");
  const alias = LOCALE_ALIASES.get(tag);
  if (alias) return alias;
  const [primary = "", ...subtags] = tag.split("-");
  if (primary === "zh") {
    if (subtags.includes("hant")) return "zh-Hant";
    if (subtags.includes("hans")) return "zh-Hans";
    return subtags.some((subtag) => ["tw", "hk", "mo"].includes(subtag)) ? "zh-Hant" : "zh-Hans";
  }
  const aliased = PRIMARY_LANGUAGE_ALIASES.get(primary);
  if (aliased) return aliased;
  return ACHIEVEMENT_LOCALES.includes(primary) ? primary : null;
}

const ACHIEVEMENT_FIELDS = new Set(["key", "texts", "icon", "hidden", "reward"]);
const REWARD_FIELDS = new Set(["kind", "image", "label"]);
// The rewards that name an image of the build.
export const IMAGE_REWARD_KINDS = ["frame", "background", "tag", "stamp"];
// The label of a tag (the badge next to the player's name): letters and digits, with the combining marks
// that go with them (tone and vowel marks). It may not start with a combining mark, and has no spaces,
// symbols, emoji, or characters drawn as nothing. Up to 6 characters, not counting the combining marks, and
// 12 code points with them.
export const TAG_LABEL_PATTERN =
  /^(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}](?:(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}\p{Mn}\p{Mc}])*$/u;
export const MAX_TAG_LABEL_LENGTH = 6;
export const MAX_TAG_LABEL_CODE_POINTS = 12;
// GameRush treats a text made only of these as empty: spaces, control and format characters, the
// characters drawn as nothing, and the Hangul fillers and Braille blank drawn as a space.
const VISIBLY_BLANK =
  /^[\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u115F\u1160\u3164\uFFA0\u2800]*$/u;

function invalidAchievementField(field) {
  return { ok: false, error: `${MANIFEST_PATH} has an invalid achievement value: ${field}` };
}

function unknownAchievementField(field) {
  return { ok: false, error: `${MANIFEST_PATH} has an unknown achievement field: ${field}` };
}

// One line of an achievement's text: null when it is not a string, "" when nothing visible is left.
function achievementLine(raw) {
  if (raw === null || raw === undefined) return "";
  if (typeof raw !== "string") return null;
  const text = raw.replace(LONE_SURROGATE, "").replace(LINE_BREAKING_OR_CONTROL, " ").trim();
  return VISIBLY_BLANK.test(text) ? "" : text;
}

// The label of a tag, in NFC, or null when it breaks the rules.
function tagLabel(value) {
  if (typeof value !== "string") return null;
  const label = value.normalize("NFC");
  if (!TAG_LABEL_PATTERN.test(label)) return null;
  const codePoints = [...label];
  if (codePoints.length > MAX_TAG_LABEL_CODE_POINTS) return null;
  const length = codePoints.filter((char) => !/\p{M}/u.test(char)).length;
  return length <= MAX_TAG_LABEL_LENGTH ? label : null;
}

// The texts per language. A language with neither a title nor a description is dropped, and at least
// one must be left. Lengths are counted in code points, and a text over the limit is refused, not cut.
function achievementTexts(value) {
  if (!isPlainObject(value)) return null;
  const texts = {};
  for (const [locale, raw] of Object.entries(value)) {
    if (!ACHIEVEMENT_LOCALES.includes(locale)) return null;
    if (raw === null || raw === undefined) continue;
    if (!isPlainObject(raw)) return null;
    const title = achievementLine(raw.title);
    const description = achievementLine(raw.description);
    if (title === null || description === null) return null;
    if (title === "" && description === "") continue;
    if (title === "" || [...title].length > MAX_ACHIEVEMENT_TITLE_LENGTH) return null;
    if ([...description].length > MAX_ACHIEVEMENT_DESCRIPTION_LENGTH) return null;
    texts[locale] = description === "" ? { title } : { title, description };
  }
  return Object.keys(texts).length > 0 ? texts : null;
}

function achievementReward(value, at) {
  if (value === undefined || value === null) return { ok: true, reward: { kind: "none" } };
  if (!isPlainObject(value)) return invalidAchievementField(at);
  for (const field of Object.keys(value)) {
    if (!REWARD_FIELDS.has(field)) return unknownAchievementField(`${at}.${field}`);
  }
  const kind = value.kind;
  if (kind === "none" || kind === "badge") {
    if (value.image !== undefined) return invalidAchievementField(`${at}.image`);
    if (value.label !== undefined) return invalidAchievementField(`${at}.label`);
    return { ok: true, reward: { kind } };
  }
  if (!IMAGE_REWARD_KINDS.includes(kind)) {
    return invalidAchievementField(`${at}.kind`);
  }
  if (typeof value.image !== "string") return invalidAchievementField(`${at}.image`);
  const image = value.image.replaceAll("\\", "/").replace(/^\/+/, "").trim();
  // The image is a GIF or WebP file of the build, named by its path from the top of the build.
  if (
    image === "" ||
    image === MANIFEST_PATH ||
    image.split("/").some((part) => part === ".." || part === ".") ||
    !/\.(gif|webp)$/i.test(image)
  ) {
    return invalidAchievementField(`${at}.image`);
  }
  if (kind !== "tag") {
    if (value.label !== undefined) return invalidAchievementField(`${at}.label`);
    return { ok: true, reward: { kind, image } };
  }
  // A tag is an icon and a short label shown together, so it needs both.
  const label = tagLabel(value.label);
  if (label === null) return invalidAchievementField(`${at}.label`);
  return { ok: true, reward: { kind, image, label } };
}

function readAchievements(parsed) {
  const list = parsed.achievements ?? [];
  if (!Array.isArray(list)) return invalidAchievementField("achievements");
  if (list.length > MAX_ACHIEVEMENTS) {
    return {
      ok: false,
      error: `${MANIFEST_PATH} can declare up to ${MAX_ACHIEVEMENTS} achievements.`,
    };
  }
  const achievements = [];
  const seen = new Set();
  for (const [index, item] of list.entries()) {
    const at = `achievements[${index}]`;
    if (!isPlainObject(item)) return invalidAchievementField(at);
    for (const field of Object.keys(item)) {
      if (!ACHIEVEMENT_FIELDS.has(field)) return unknownAchievementField(`${at}.${field}`);
    }
    if (typeof item.key !== "string" || !ACHIEVEMENT_KEY_PATTERN.test(item.key)) {
      return invalidAchievementField(`${at}.key`);
    }
    if (seen.has(item.key)) {
      return {
        ok: false,
        error: `${MANIFEST_PATH} declares the achievement key more than once: ${item.key}`,
      };
    }
    seen.add(item.key);
    const texts = achievementTexts(item.texts);
    if (!texts) return invalidAchievementField(`${at}.texts`);
    if (!ACHIEVEMENT_ICONS.includes(item.icon)) return invalidAchievementField(`${at}.icon`);
    if (item.hidden !== undefined && typeof item.hidden !== "boolean") {
      return invalidAchievementField(`${at}.hidden`);
    }
    const reward = achievementReward(item.reward, `${at}.reward`);
    if (!reward.ok) return reward;
    achievements.push({
      key: item.key,
      texts,
      icon: item.icon,
      hidden: item.hidden ?? false,
      reward: reward.reward,
    });
  }
  return { ok: true, achievements };
}

// source is the file's text, its bytes, or the already parsed object. Returns
// { ok: true, leaderboards, achievements } or { ok: false, error }. Like GameRush, the leaderboards are
// read first, then the achievements.
export function parseManifest(source) {
  const leaderboards = parseLeaderboardManifest(source);
  if (!leaderboards.ok) return leaderboards;
  const read = readSource(source);
  const achievements = readAchievements(read.value);
  if (!achievements.ok) return achievements;
  return {
    ok: true,
    leaderboards: leaderboards.leaderboards,
    achievements: achievements.achievements,
  };
}

// source is the file's text, its bytes, or the already parsed object. Returns
// { ok: true, leaderboards } or { ok: false, error }. The achievements are not read.
export function parseLeaderboardManifest(source) {
  const read = readSource(source);
  if (!read.ok) return read;
  const parsed = read.value;
  if (!isPlainObject(parsed)) {
    return { ok: false, error: `${MANIFEST_PATH} can't be read as a JSON object.` };
  }
  for (const field of Object.keys(parsed)) {
    if (!TOP_LEVEL_FIELDS.has(field)) {
      return { ok: false, error: `${MANIFEST_PATH} has an unknown field: ${field}` };
    }
  }
  const list = parsed.leaderboards ?? [];
  if (!Array.isArray(list)) return invalidField("leaderboards");
  if (list.length > MAX_LEADERBOARDS) {
    return {
      ok: false,
      error: `${MANIFEST_PATH} can declare up to ${MAX_LEADERBOARDS} leaderboards.`,
    };
  }
  const leaderboards = [];
  const seen = new Set();
  for (const [index, item] of list.entries()) {
    const read = readEntry(item, `leaderboards[${index}]`, seen);
    if (!read.ok) return read;
    leaderboards.push(read.entry);
  }
  return { ok: true, leaderboards };
}
