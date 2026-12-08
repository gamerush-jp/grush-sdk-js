import { ACHIEVEMENT_KEY_PATTERN as KEY, ACHIEVEMENT_LOCALES } from "./mock-manifest.js";
import { CODES, failure, ok } from "./result.js";

const DEFAULT_ICON = "trophy";

const textOr = (value, fallback) => (typeof value === "string" && value ? value : fallback);

// The achievements of config.achievements stand for the ones defined in the Studio, in the order they are
// written. An entry without a usable key, or with a key an earlier entry already has, is left out, since
// GameRush would not have let the author define it.
function configDefinitions(config) {
  const list = Array.isArray(config.achievements) ? config.achievements : [];
  const seen = new Set();
  const definitions = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    if (typeof entry.key !== "string" || !KEY.test(entry.key) || seen.has(entry.key)) continue;
    seen.add(entry.key);
    definitions.push({
      key: entry.key,
      // GameRush always has a title. The key stands in for one the mock was not given.
      title: textOr(entry.title, entry.key),
      description: textOr(entry.description, null),
      icon: textOr(entry.icon, DEFAULT_ICON),
      hidden: entry.hidden === true,
    });
  }
  return definitions;
}

// The text of an achievement declared in grush.json, in the player's language. Like GameRush (without the
// game's own default language, which the mock does not know), a language without a text falls back to
// Japanese, English, then the languages in GameRush's order.
function declaredDefinition(entry, locale) {
  const texts = entry.texts;
  const order = [...(locale ? [locale] : []), "ja", "en", ...ACHIEVEMENT_LOCALES];
  const text = texts[order.find((candidate) => texts[candidate])];
  return {
    key: entry.key,
    title: text.title,
    description: text.description ?? null,
    icon: entry.icon,
    hidden: entry.hidden,
  };
}

// Like GameRush applying grush.json, a declared key replaces the one of the same key in
// config.achievements, and a new key is added after them. A key declared by loadManifest replaces the one
// in config.achievements; a key only the grush.json the mock read by itself declares keeps what the game's
// test code put in config.achievements, like the leaderboards do.
function definitionsOf(config, declared, locale) {
  const definitions = configDefinitions(config);
  for (const { entry, fromFile } of declared.values()) {
    const definition = declaredDefinition(entry, locale);
    const index = definitions.findIndex((existing) => existing.key === entry.key);
    if (index === -1) definitions.push(definition);
    else if (!fromFile) definitions[index] = definition;
  }
  return definitions;
}

// The achievements of the mock. Like GameRush, an unlock is refused in this order: the shape of the key, a
// guest, a key the author did not define. The first unlock keeps its time, and unlocking again answers
// newlyUnlocked: false with that time. A guest reads the list with nothing unlocked, and a hidden achievement
// has no title and no description until the player unlocks it. The mock shows no toast.
// locale returns the player's language, used to pick the text of an achievement declared in grush.json.
export function createMockAchievements({ config, locale = () => "ja", now = () => Date.now() }) {
  const unlockedAt = new Map();
  // The achievements declared in grush.json, as mock-manifest.js reads them, by key in the order first
  // declared.
  const declared = new Map();
  const definitions = () => definitionsOf(config, declared, locale());

  function wire(definition) {
    const at = config.signedIn ? (unlockedAt.get(definition.key) ?? null) : null;
    const concealed = definition.hidden && at === null;
    return {
      key: definition.key,
      title: concealed ? null : definition.title,
      description: concealed ? null : definition.description,
      icon: definition.icon,
      hidden: definition.hidden,
      unlocked: at !== null,
      unlockedAtMs: at,
    };
  }

  function unlock({ key }) {
    if (typeof key !== "string" || !KEY.test(key)) {
      return failure(
        CODES.invalidParams,
        "key must be an achievement key defined in the GameRush Studio.",
      );
    }
    if (!config.signedIn) {
      return failure(CODES.signInRequired, "Sign-in is required to unlock achievements.");
    }
    const definition = definitions().find((entry) => entry.key === key);
    if (!definition) {
      return failure(CODES.achievementNotFound, `No achievement is defined for key "${key}".`);
    }
    const newlyUnlocked = !unlockedAt.has(key);
    if (newlyUnlocked) unlockedAt.set(key, now());
    return ok({ newlyUnlocked, achievement: wire(definition) });
  }

  const list = () => ok({ achievements: definitions().map(wire) });

  return {
    handlers: { unlock, list },
    // Declares the achievements of grush.json and returns their keys. Like GameRush, a key declared before
    // and left out of this declaration stays. fromFile is true for the file the mock read by itself.
    load(entries, fromFile) {
      for (const entry of entries) declared.set(entry.key, { entry, fromFile });
      return entries.map((entry) => entry.key);
    },
    reset() {
      unlockedAt.clear();
      declared.clear();
    },
  };
}
