import { App, getAllTags } from "obsidian";

import type { RawEonicNote, EonicNote } from "./types";

function normalizeTag(tag: string): string {
  return "#" + tag.trim().replace(/^#+/, "").toLowerCase();
}

function readNumber(value: unknown, fallback: number): number {
  if (typeof value !== "number" && typeof value !== "string") {
    return fallback;
  }

  if (typeof value === "string" && !value.trim()) {
    return fallback;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

export function readText(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (Array.isArray(value)) {
    return value.map(readText).join(", ");
  }

  if (typeof value === "object") {
    return JSON.stringify(value) ?? "";
  }

  return String(value).trim();
}

// Collect notes without interpreting their properties.
export function collectRawEonicNotes(
  app: App,
  requiredTag: string,
  additionalTag?: string,
): RawEonicNote[] {
  if (!requiredTag.trim()) return [];

  const baseTag = normalizeTag(requiredTag);

  const filterTag = additionalTag?.trim()
    ? normalizeTag(additionalTag)
    : undefined;

  const notes: RawEonicNote[] = [];

  for (const file of app.vault.getMarkdownFiles()) {
    const cache = app.metadataCache.getFileCache(file);

    if (!cache) continue;

    const tags = (getAllTags(cache) ?? []).map(normalizeTag);

    if (!tags.includes(baseTag)) continue;

    if (filterTag && !tags.includes(filterTag)) {
      continue;
    }

    notes.push({
      file,
      title: file.basename,
      frontmatter: cache.frontmatter ?? {},
    });
  }

  return notes;
}

function resolveParent(app: App, raw: RawEonicNote): string | null {
  const value = raw.frontmatter.parent;

  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    console.warn(`Eonic Notes: Invalid parent property in "${raw.file.path}"`);
    return null;
  }

  const trimmed = value.trim();

  if (!trimmed) return null;

  // Accept a single Obsidian Wikilink.
  const match = /^\[\[([^\[\]]+)\]\]$/.exec(trimmed);

  const linkContent = match?.[1];

  if (!linkContent) {
    console.warn(`Eonic Notes: Invalid parent Wikilink in "${raw.file.path}"`);
    return null;
  }

  // Remove optional alias and heading references.
  const linkpath = linkContent.split("|")[0]?.split("#")[0]?.trim();

  if (!linkpath) return null;

  const parentFile = app.metadataCache.getFirstLinkpathDest(
    linkpath,
    raw.file.path,
  );

  if (!parentFile) {
    console.warn(
      `Eonic Notes: Parent "${linkpath}" not found for "${raw.file.path}"`,
    );
    return null;
  }

  return parentFile.path;
}

// Interpret the raw notes using a discovered schema.

export function normalizeEonicNotes(
  app: App,
  rawNotes: RawEonicNote[],
): EonicNote[] {
  return rawNotes.map((raw) => {
    const fm = raw.frontmatter;

    const properties: Record<string, string> = Object.create(null);

    for (const [key, value] of Object.entries(fm)) {
      properties[key] = readText(value);
    }

    const color =
      typeof fm.color === "string" && /^#[0-9a-fA-F]{6}$/.test(fm.color)
        ? fm.color
        : "#80CFE8";

    return {
      file: raw.file,
      title: raw.title,
      description: readText(fm.description),

      parent: resolveParent(app, raw),

      duration: Math.max(0, readNumber(fm.duration, 0)),
      order: readNumber(fm.order, 1),

      color,
      properties,
    };
  });
}
