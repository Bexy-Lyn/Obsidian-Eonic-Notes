import type { RawEonicNote, EonicEvent } from "./types";

export function isEventNote(note: RawEonicNote): boolean {
  const value = note.frontmatter.tags;

  const tags = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\s,]+/)
      : [];

  return tags.some(
    (tag) =>
      typeof tag === "string" &&
      tag.trim().replace(/^#/, "").toLowerCase() === "event",
  );
}

export function normalizeEonicEvents(rawNotes: RawEonicNote[]): EonicEvent[] {
  const events: EonicEvent[] = [];

  for (const raw of rawNotes) {
    if (!isEventNote(raw)) continue;

    const value = raw.frontmatter.time;

    const time =
      typeof value === "number"
        ? value
        : typeof value === "string" && value.trim() !== ""
          ? Number(value)
          : NaN;

    if (!Number.isFinite(time)) {
      console.warn(`Eonic Notes: Invalid event time in "${raw.file.path}"`);

      continue;
    }

    events.push({
      file: raw.file,
      title: raw.title,

      subtitle:
        typeof raw.frontmatter.subtitle === "string"
          ? raw.frontmatter.subtitle
          : "",

      time,

      icon:
        typeof raw.frontmatter.icon === "string"
          ? raw.frontmatter.icon.trim() || undefined
          : undefined,
    });
  }

  return events.sort((a, b) => a.time - b.time);
}
