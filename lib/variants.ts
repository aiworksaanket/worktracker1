/**
 * Variant constants and helpers — shared across client and server.
 *
 * A "variant" is an optional creative sub-type within a tactic.
 * Today only the Social tactic uses multiple variants.
 * All other tactics implicitly use DEFAULT_VARIANT ("Regular").
 *
 * The composite variant key  "tacticId::variant"  is used as a map key
 * wherever a single tactic can have multiple independent nameplate sets.
 */

export const DEFAULT_VARIANT = "Regular";
export const SOCIAL_TACTIC_NAME = "Social";

/** All creative variants available for the Social tactic. */
export const SOCIAL_VARIANTS = [
  "Regular",
  "Animated",
  "Video",
  "Carousel",
] as const;

export type SocialVariant = (typeof SOCIAL_VARIANTS)[number];

/**
 * Returns the ordered list of variants for a tactic by name.
 * Non-Social tactics have exactly one variant: Regular.
 */
export function variantsForTactic(tacticName: string): readonly string[] {
  return tacticName === SOCIAL_TACTIC_NAME ? SOCIAL_VARIANTS : [DEFAULT_VARIANT];
}

/**
 * Composite map key that uniquely identifies a (tactic, variant) pair.
 * Example: "abc-123::Regular"
 */
export function variantKey(tacticId: string, variant: string): string {
  return `${tacticId}::${variant}`;
}

/**
 * Parse a composite variant key back into its parts.
 * Returns null if the key does not contain "::".
 */
export function parseVariantKey(
  key: string
): { tacticId: string; variant: string } | null {
  const sep = key.indexOf("::");
  if (sep === -1) return null;
  return { tacticId: key.slice(0, sep), variant: key.slice(sep + 2) };
}
