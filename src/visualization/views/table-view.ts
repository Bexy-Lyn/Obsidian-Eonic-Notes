import type { App } from "obsidian";
import { MarkdownRenderer, Component } from "obsidian";
import { renderEvents } from "./event-view";

import type {
  EonicEvent,
  EonicEventOptions,
  EonicNode,
  EonicSchema,
  EonicTimelineOptions,
} from "../types";

import {
  calculateTimeline,
  resolveTimelineColumn,
  insertTimelineCells,
} from "../timeline";

import { countRows, getLeafNodes } from "../hierarchy";
import { getContrastColor, withOpacity } from "../../utils/colors";
import { observeAdaptiveLabels } from "../adaptive-labels";

const MIN_ROW_HEIGHT = 28;
const CONTINUATION_OPACITY = 0.3;

export function renderTable(
  app: App,
  container: HTMLElement,
  roots: EonicNode[],
  schema: EonicSchema,
  timeline?: EonicTimelineOptions,
  events: EonicEvent[] = [],
  eventOptions?: EonicEventOptions,
): () => void {
  const { hierarchy, optionalProperties } = schema;

  const columnCount = hierarchy.length + optionalProperties.length;

  const markdownComponent = new Component();
  markdownComponent.load();

  const timelineIndex = timeline
    ? resolveTimelineColumn(timeline, columnCount)
    : -1;

  const wrapper = container.createDiv({
    cls: "eonic-notes-table-wrapper",
  });

  const table = wrapper.createEl("table", {
    cls: "eonic-notes-table",
  });

  // Define relative column widths.

  const colgroup = table.createEl("colgroup");

  for (let level = 0; level < hierarchy.length; level++) {
    const column = colgroup.createEl("col", {
      cls: "eonic-notes-hierarchy-column",
    });

    column.dataset.level = String(level);
  }

  for (let i = 0; i < optionalProperties.length; i++) {
    colgroup.createEl("col", {
      cls: "eonic-notes-property-column",
    });
  }

  if (timeline) {
    const timelineColumn = createEl("col");

    timelineColumn.addClass("eonic-notes-timeline-column");

    colgroup.insertBefore(
      timelineColumn,
      colgroup.children[timelineIndex] ?? null,
    );
  }

  // Table headings

  const thead = table.createEl("thead");
  const headerRow = thead.createEl("tr");

  for (const column of [...hierarchy, ...optionalProperties]) {
    headerRow.createEl("th", {
      text: column,
    });
  }

  if (timeline) {
    const header = createEl("th");

    header.addClass("eonic-notes-timeline-heading");

    header.setText(timeline.label);

    headerRow.insertBefore(header, headerRow.children[timelineIndex] ?? null);
  }

  const tbody = table.createEl("tbody");

  // Only terminal nodes create physical rows.
  const leaves = getLeafNodes(roots);

  const positiveDurations = leaves
    .map((node) => node.note?.duration ?? 0)
    .filter((duration) => duration > 0);

  const referenceDuration =
    positiveDurations.length > 0 ? Math.min(...positiveDurations) : 1;

  // Create all rows in advance.
  const rows = leaves.map((node) => {
    const row = tbody.createEl("tr");

    const duration = node.note?.duration ?? 0;

    if (duration > 0) {
      const height = MIN_ROW_HEIGHT * (duration / referenceDuration);

      row.style.height = `${height}px`;
    }

    return row;
  });

  let rowIndex = 0;

  function renderNode(node: EonicNode): void {
    const row = rows[rowIndex];

    if (!row) return;

    const hasChildren = node.children.length > 0;

    const cell = row.createEl("td", {
      cls: "eonic-notes-hierarchy-cell",
    });
    cell.dataset.level = String(node.level);
    cell.dataset.column = String(node.level);

    cell.rowSpan = countRows(node);
    cell.colSpan = 1;

    const content = cell.createDiv({
      cls: "eonic-notes-cell-content",
    });

    const label = content.createDiv({
      cls: "eonic-notes-cell-label",
    });

    if (node.note) {
      const note = node.note;

      cell.style.backgroundColor = note.color;
      cell.style.color = getContrastColor(note.color);

      const link = label.createEl("a", {
        text: node.title,
        cls: "eonic-notes-table-link",
      });

      link.setAttribute("href", note.file.path);

      link.addEventListener("click", (event) => {
        event.preventDefault();

        const newTab = event.ctrlKey || event.metaKey;

        void app.workspace.getLeaf(newTab ? "tab" : false).openFile(note.file);
      });

      // Optional subtitle.
      if (note.description) {
        label.createDiv({
          text: note.description,
          cls: "eonic-notes-cell-description",
        });
      }
    } else {
      label.setText(node.title);
      cell.addClass("eonic-notes-placeholder-cell");
    }

    if (hasChildren) {
      for (const child of node.children) {
        renderNode(child);
      }
    } else {
      const color = node.note?.color ?? "#80CFE8";

      const continuationColor = withOpacity(color, CONTINUATION_OPACITY);

      // Fill unused hierarchy columns.
      const remainingColumns = hierarchy.length - node.level - 1;

      if (remainingColumns > 0) {
        const continuation = row.createEl("td", {
          cls: "eonic-notes-continuation-cell",
        });

        continuation.colSpan = remainingColumns;
        continuation.style.backgroundColor = continuationColor;
        continuation.dataset.column = String(node.level + 1);
      }

      // Optional properties inherit the row's color.

      // Optional properties inherit the row's color.

      optionalProperties.forEach((property, index) => {
        const propertyCell = row.createEl("td", {
          cls: "eonic-notes-property-cell",
        });

        propertyCell.dataset.column = String(hierarchy.length + index);

        propertyCell.style.backgroundColor = continuationColor;

        if (node.note) {
          renderMarkdownCell(
            app,
            propertyCell,
            node.note.properties[property] ?? "",
            node.note.file.path,
            markdownComponent,
          );
        }
      });

      rowIndex++;
    }
  }

  for (const root of roots) {
    renderNode(root);
  }

  let cleanupEvents: (() => void) | undefined;

  if (timeline) {
    const intervals = calculateTimeline(leaves, timeline.start);

    insertTimelineCells(rows, intervals, timelineIndex);

    // Only include events within the displayed time range.
    const visibleEvents = events.filter((event) =>
      intervals.some((interval) => {
        const min = Math.min(interval.start, interval.end);
        const max = Math.max(interval.start, interval.end);

        return event.time >= min && event.time <= max;
      }),
    );

    const firstRow = rows[0];

    if (eventOptions && firstRow && visibleEvents.length > 0) {
      // Insert the event column definition.
      const eventColumn = createEl("col", {
        cls: "eonic-notes-event-column",
      });

      colgroup.prepend(eventColumn);

      // Insert the event column heading.
      const eventHeader = createEl("th", {
        cls: "eonic-notes-event-heading",
        text: eventOptions.label,
      });

      headerRow.prepend(eventHeader);

      // Insert one cell spanning all physical rows.
      const eventCell = createEl("td", {
        cls: "eonic-notes-event-cell",
      });

      eventCell.rowSpan = rows.length;

      firstRow.prepend(eventCell);

      // Render visible events.
      cleanupEvents = renderEvents(
        app,
        eventCell,
        rows,
        intervals,
        visibleEvents,
      );
    }
  }

  const cleanupAdaptiveLabels = observeAdaptiveLabels(table, wrapper);

  return () => {
    cleanupEvents?.();
    cleanupAdaptiveLabels();
    markdownComponent.unload();
  };
}

function renderMarkdownCell(
  app: App,
  container: HTMLElement,
  content: string,
  sourcePath: string,
  component: Component,
): void {
  if (!content.trim()) return;

  const markdownEl = container.createDiv({
    cls: "eonic-markdown-content",
  });

  void MarkdownRenderer.render(
    app,
    content,
    markdownEl,
    sourcePath,
    component,
  ).catch((error: unknown) => {
    console.error("Eonic Notes: Markdown rendering failed", error);

    markdownEl.setText(content);
  });
}
