import { CODES, failure, ok } from "./result.js";

// The same rules GameRush applies to an A/B test the author creates in the Studio. A variant's key has the
// same form as the test's.
const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const MAX_PER_GAME = 20;
const MIN_VARIANTS = 2;
const MAX_VARIANTS = 4;

const keyValid = (value) => typeof value === "string" && KEY_PATTERN.test(value);

function variantsOf(raw) {
  if (!Array.isArray(raw) || raw.length < MIN_VARIANTS || raw.length > MAX_VARIANTS) return null;
  const variants = new Map();
  let total = 0;
  for (const entry of raw) {
    if (!entry || !keyValid(entry.key) || variants.has(entry.key)) return null;
    if (!Number.isInteger(entry.percent) || entry.percent < 1) return null;
    variants.set(entry.key, entry.percent);
    total += entry.percent;
  }
  return total === 100 ? variants : null;
}

// The A/B tests of config.experiments stand for the ones started in the Studio. An entry GameRush would not have
// let the author create is left out: a wrong key or variants, a variant to fix that is not one of them, a key
// an earlier entry already has, and an entry past the most a game can have.
function definitionOf(config, key) {
  const list = Array.isArray(config.experiments) ? config.experiments : [];
  const definitions = new Map();
  for (const entry of list) {
    if (!entry || typeof entry !== "object" || definitions.size >= MAX_PER_GAME) continue;
    if (!keyValid(entry.key) || definitions.has(entry.key)) continue;
    const variants = variantsOf(entry.variants);
    const fixed = entry.variant ?? null;
    if (!variants || (fixed !== null && !variants.has(fixed))) continue;
    definitions.set(entry.key, { variants, fixed });
  }
  return definitions.get(key) ?? null;
}

function draw(variants) {
  let rest = Math.random() * 100;
  for (const [key, percent] of variants) {
    rest -= percent;
    if (rest < 0) return key;
  }
  return variants.keys().next().value;
}

// `readAssigned` and `writeAssigned` keep the variants over a reload of the page, as GameRush does.
export function createMockExperiments({ config, readAssigned, writeAssigned }) {
  function assigned() {
    const stored = readAssigned();
    return stored && typeof stored === "object" ? stored : {};
  }

  async function getVariant({ key }) {
    if (!keyValid(key)) {
      return failure(
        CODES.invalidParams,
        "key must be an A/B test key created in the GameRush Studio.",
      );
    }
    const definition = definitionOf(config, key);
    if (!definition) {
      return failure(CODES.experimentNotFound, `No A/B test is created for key "${key}".`);
    }
    if (definition.fixed !== null) return ok({ key, variant: definition.fixed, active: false });
    const current = assigned();
    const kept = Object.hasOwn(current, key) ? current[key] : null;
    if (definition.variants.has(kept)) return ok({ key, variant: kept, active: true });
    const variant = draw(definition.variants);
    writeAssigned({ ...current, [key]: variant });
    return ok({ key, variant, active: true });
  }

  return { handlers: { getVariant }, reset: () => writeAssigned({}) };
}
