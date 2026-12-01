import type { TFile } from "obsidian";

export interface EonicBlockOptions {
  view: string;
  tag?: string;
  order: EonicSortOrder;
  columns?: string[];
  properties?: string[];
  timeline?: EonicTimelineOptions;
  events?: EonicEventOptions;
}

export interface EonicNote {
  file: TFile;
  title: string;
  description: string;

  parent: string | null;

  duration: number;
  order: number;
  color: string;

  properties: Record<string, string>;
}

export interface EonicNode {
  title: string;
  level: number;
  note?: EonicNote;
  children: EonicNode[];
}

export type EonicSortOrder = "asc" | "desc";

export interface RawEonicNote {
  file: TFile;
  title: string;
  frontmatter: Record<string, unknown>;
}

export interface EonicSchema {
  hierarchy: string[];
  optionalProperties: string[];
}

export interface EonicTimelineOptions {
  label: string;
  start: number;
  column: number;
}

export interface EonicEvent {
  file: TFile;
  title: string;
  subtitle: string;
  time: number;
  icon?: string;
}

export interface EonicEventOptions {
  label: string;
}
