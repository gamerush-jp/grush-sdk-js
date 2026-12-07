import { CODES, failure, ok } from "./result.js";

// The same rule GameRush applies to the key of an achievement the author defines in the Studio.
const KEY = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const DEFAULT_ICON = "trophy";
const DEFAULT_REWARD_KIND = "none";

const textOr = (value, fallback) => (typeof value === "string" && value ? value : fallback);

// The achievements of config.achievements stand for the ones defined in the Studio, in the order they are
// written. An entry without a usable key, or with a key an earlier entry already has, is left out, since
// GameRush would not have let the author define it.
function definitionsOf(config) {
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
      rewardKind: textOr(entry.rewardKind, DEFAULT_REWARD_KIND),
      hidden: entry.hidden === true,
    });
  }
  return definitions;
}

// The achievements of the mock. Like GameRush, an unlock is refused in this order: the shape of the key, a
// guest, a key the author did not define. The first unlock keeps its time, and unlocking again answers
// newlyUnlocked: false with that time. A guest reads the list with nothing unlocked, and a hidden achievement
// has no title and no description until the player unlocks it. The mock shows no toast.
export function createMockAchievements({ config, now = () => Date.now() }) {
  const unlockedAt = new Map();

  function wire(definition) {
    const at = config.signedIn ? (unlockedAt.get(definition.key) ?? null) : null;
    const concealed = definition.hidden && at === null;
    return {
      key: definition.key,
      title: concealed ? null : definition.title,
      description: concealed ? null : definition.description,
      icon: definition.icon,
      rewardKind: definition.rewardKind,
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
    const definition = definitionsOf(config).find((entry) => entry.key === key);
    if (!definition) {
      return failure(CODES.achievementNotFound, `No achievement is defined for key "${key}".`);
    }
    const newlyUnlocked = !unlockedAt.has(key);
    if (newlyUnlocked) unlockedAt.set(key, now());
    return ok({ newlyUnlocked, achievement: wire(definition) });
  }

  const list = () => ok({ achievements: definitionsOf(config).map(wire) });

  return {
    handlers: { unlock, list },
    reset() {
      unlockedAt.clear();
    },
  };
}
