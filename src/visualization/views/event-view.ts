import { setIcon, getIcon } from "obsidian";
import type { App } from "obsidian";
import type { EonicEvent } from "../types";

export interface EventInterval {
  start: number;
  end: number;
}

export function renderEvents(
  app: App,
  cell: HTMLTableCellElement,
  rows: HTMLTableRowElement[],
  intervals: EventInterval[],
  events: EonicEvent[],
): () => void {
  const layer = cell.createDiv({
    cls: "eonic-notes-event-layer",
  });

  const markers = events.map((event) => {
    const marker = layer.createDiv({
      cls: "eonic-notes-event-marker",
    });

    const label = marker.createDiv({
      cls: "eonic-notes-event-label",
    });

    if (event.icon) {
      if (getIcon(event.icon)) {
        const iconEl = label.createDiv({
          cls: "eonic-notes-event-icon",
        });

        setIcon(iconEl, event.icon);
      } else {
        console.warn(
          `Eonic Notes: Unknown icon "${event.icon}" ` +
            `in "${event.file.path}"`,
        );
      }
    }

    const link = label.createEl("a", {
      text: event.title,
      cls: "eonic-notes-event-link",
    });

    link.setAttribute("href", event.file.path);

    link.addEventListener("click", (e) => {
      e.preventDefault();

      const newTab = e.ctrlKey || e.metaKey;

      void app.workspace.getLeaf(newTab ? "tab" : false).openFile(event.file);
    });

    if (event.subtitle) {
      label.createDiv({
        text: event.subtitle,
        cls: "eonic-notes-event-subtitle",
      });
    }

    marker.createDiv({
      cls: "eonic-notes-event-dot",
    });

    marker.hidden = true;

    return { event, marker };
  });

  function updatePositions(): void {
    const layerRect = layer.getBoundingClientRect();

    for (const { event, marker } of markers) {
      const index = intervals.findIndex((interval) => {
        const min = Math.min(interval.start, interval.end);

        const max = Math.max(interval.start, interval.end);

        return event.time >= min && event.time <= max;
      });

      const row = rows[index];
      const interval = intervals[index];

      if (!row || !interval) {
        marker.hidden = true;
        continue;
      }

      const duration = interval.end - interval.start;

      const fraction =
        duration === 0 ? 0 : (event.time - interval.start) / duration;

      const rowRect = row.getBoundingClientRect();

      const position = rowRect.top - layerRect.top + fraction * rowRect.height;

      marker.style.top = `${position}px`;

      marker.hidden = false;
    }
  }

  let frame: number | null = null;

  function scheduleUpdate(): void {
    if (frame !== null) {
      cancelAnimationFrame(frame);
    }

    frame = window.requestAnimationFrame(() => {
      frame = null;
      updatePositions();
    });
  }

  const observer = new ResizeObserver(scheduleUpdate);

  observer.observe(cell);

  for (const row of rows) {
    observer.observe(row);
  }

  scheduleUpdate();

  return () => {
    observer.disconnect();

    if (frame !== null) {
      cancelAnimationFrame(frame);
    }
  };
}
