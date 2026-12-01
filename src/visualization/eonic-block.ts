import { App, MarkdownRenderChild, parseYaml, debounce } from "obsidian";

import type { EonicNotesSettings } from "../settings";
import type { EonicBlockOptions, EonicTimelineOptions } from "./types";
import { collectRawEonicNotes, normalizeEonicNotes } from "./note-collector";

import { detectSchema } from "./schema-detector";
import { buildHierarchy, getHierarchyDepth } from "./hierarchy";
import { renderTable } from "./views/table-view";
import { isEventNote, normalizeEonicEvents } from "./event-collector";

import type { EonicEventOptions } from "./types";
import { t } from "../i18n";

export class EonicBlock extends MarkdownRenderChild {
  constructor(
    containerEl: HTMLElement,
    private app: App,
    private source: string,
    private getSettings: () => EonicNotesSettings,
    private cleanupView?: () => void,
  ) {
    super(containerEl);
  }

  onload(): void {
    this.render();

    const refresh = debounce(() => this.render(), 200, true);

    this.registerEvent(this.app.metadataCache.on("changed", () => refresh()));

    this.registerEvent(this.app.vault.on("delete", () => refresh()));

    this.registerEvent(this.app.vault.on("rename", () => refresh()));

    this.registerEvent(this.app.metadataCache.on("resolved", () => refresh()));

    this.register(() => refresh.cancel());
  }

  onunload(): void {
    this.cleanupView?.();
    this.cleanupView = undefined;
  }

  private parseEvents(value: unknown): EonicEventOptions | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error("Invalid events options");
    }

    const data = value as Record<string, unknown>;

    const label = data.label ?? "Events";

    if (typeof label !== "string") {
      throw new Error("Invalid events label");
    }

    return { label };
  }

  private parseTimeline(value: unknown): EonicTimelineOptions | undefined {
    // Timeline is disabled when omitted.
    if (value === undefined) {
      return undefined;
    }

    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Invalid timeline options");
    }

    const data = value as Record<string, unknown>;

    const label =
      typeof data.label === "string" && data.label.trim().length > 0
        ? data.label.trim()
        : t("visualization.duration");

    const start =
      typeof data.start === "number" && Number.isFinite(data.start)
        ? data.start
        : 0;

    const column =
      typeof data.column === "number" &&
      Number.isInteger(data.column) &&
      data.column >= 1
        ? data.column
        : 1;

    return {
      label,
      start,
      column,
    };
  }

  private parseOptions(): EonicBlockOptions {
    const parsed = this.source.trim() ? parseYaml(this.source) : {};

    const data = parsed ?? {};

    if (
      data.columns !== undefined &&
      (!Array.isArray(data.columns) ||
        !data.columns.every(
          (value: unknown) =>
            typeof value === "string" && value.trim().length > 0,
        ))
    ) {
      throw new Error("Invalid columns");
    }

    if (typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Invalid options");
    }

    if (data.view !== undefined && typeof data.view !== "string") {
      throw new Error("Invalid view");
    }

    if (data.tag !== undefined && typeof data.tag !== "string") {
      throw new Error("Invalid tag");
    }

    if (
      data.order !== undefined &&
      data.order !== "asc" &&
      data.order !== "desc"
    ) {
      throw new Error("Invalid order");
    }

    if (
      data.properties !== undefined &&
      (!Array.isArray(data.properties) ||
        !data.properties.every(
          (value: unknown) =>
            typeof value === "string" && value.trim().length > 0,
        ))
    ) {
      throw new Error("Invalid properties");
    }

    return {
      view: data.view ?? "table",
      tag: data.tag,
      order: data.order ?? "asc",

      columns: data.columns?.map((key: string) => key.trim()),

      properties: data.properties?.map((key: string) => key.trim()),
      events: this.parseEvents(data.events),
      timeline: this.parseTimeline(data.timeline),
    };
  }

  private render(): void {
    this.cleanupView?.();
    this.cleanupView = undefined;

    this.containerEl.empty();

    let options: EonicBlockOptions;

    try {
      options = this.parseOptions();
    } catch {
      this.showMessage(t("visualization.invalidOptions"));
      return;
    }

    const settings = this.getSettings();

    // 1. Collect matching notes.
    const rawNotes = collectRawEonicNotes(this.app, settings.tag, options.tag);

    if (rawNotes.length === 0) {
      this.showMessage(t("visualization.noNotes"));
      return;
    }

    // 2. Normalize notes and resolve parent links.

    const rawEvents = rawNotes.filter(isEventNote);

    const rawPeriods = rawNotes.filter((note) => !isEventNote(note));

    const events = normalizeEonicEvents(rawEvents);

    const notes = normalizeEonicNotes(this.app, rawPeriods);

    // 3. Build and sort the hierarchy.
    const hierarchy = buildHierarchy(notes, options.order);

    if (hierarchy.length === 0) {
      this.showMessage(t("visualization.noNotes"));
      return;
    }

    // 4. Determine the required hierarchy depth.
    const depth = getHierarchyDepth(hierarchy);

    // 5. Discover the visualization's schema.
    const schema = detectSchema(
      rawNotes,
      depth,
      options.columns,
      options.properties,
    );

    // 6. Render the selected visualization.
    switch (options.view) {
      case "table":
        this.cleanupView = renderTable(
          this.app,
          this.containerEl,
          hierarchy,
          schema,
          options.timeline,
          events,
          options.events,
        );

        break;

      default:
        this.showMessage(`${t("visualization.unknownView")} (${options.view})`);
    }
  }

  private showMessage(message: string): void {
    this.containerEl.createDiv({
      cls: "eonic-notes-message",
      text: message,
    });
  }
}
