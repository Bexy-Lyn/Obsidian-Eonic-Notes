import type { RawEonicNote, EonicSchema } from "./types";
import { t } from "../i18n";

const RESERVED_PROPERTIES = new Set([
  "tags",
  "tag",
  "aliases",
  "alias",
  "cssclasses",
  "cssclass",
  "position",
  "parent",
  "duration",
  "order",
  "color",
  "description",
]);

export function detectSchema(
  notes: RawEonicNote[],
  depth: number,
  columns?: string[],
  selectedProperties?: string[],
): EonicSchema {
  // Generate one heading for each hierarchy level.
  const hierarchy = Array.from(
    { length: depth },
    (_, index) =>
      columns?.[index]?.trim() || `${t("visualization.level")} ${index + 1}`,
  );

  const allKeys = new Set<string>();
  const populatedKeys = new Set<string>();

  const isReserved = (key: string): boolean =>
    RESERVED_PROPERTIES.has(key.toLowerCase());

  // Collect secondary properties.
  for (const note of notes) {
    for (const [key, value] of Object.entries(note.frontmatter)) {
      if (isReserved(key)) continue;

      allKeys.add(key);

      if (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        !(Array.isArray(value) && value.length === 0)
      ) {
        populatedKeys.add(key);
      }
    }
  }

  const optionalProperties =
    selectedProperties !== undefined
      ? [...new Set(selectedProperties)].filter(
          (key) => allKeys.has(key) && !isReserved(key),
        )
      : [...allKeys].filter((key) => populatedKeys.has(key));

  return {
    hierarchy,
    optionalProperties,
  };
}
