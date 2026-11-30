import type { EonicNote, EonicNode, EonicSortOrder } from "./types";

export function buildHierarchy(
  notes: EonicNote[],
  order: EonicSortOrder = "asc",
): EonicNode[] {
  const roots: EonicNode[] = [];
  const nodes = new Map<string, EonicNode>();
  const parents = new Map<string, string | null>();

  // 1. Create a node for every note.
  for (const note of notes) {
    nodes.set(note.file.path, {
      title: note.title,
      level: 0,
      note,
      children: [],
    });

    parents.set(note.file.path, note.parent);
  }

  // 2. Validate parent relationships.
  for (const [path, parent] of parents) {
    if (!parent) continue;

    if (parent === path) {
      console.warn(`Eonic Notes: Self-referencing parent in "${path}"`);

      parents.set(path, null);
      continue;
    }

    if (!nodes.has(parent)) {
      // Parent is not part of the current visualization.
      parents.set(path, null);
    }
  }

  // 3. Detect and break circular parent relationships.
  const visited = new Set<string>();

  for (const path of nodes.keys()) {
    const chain = new Set<string>();
    let current: string | null = path;

    while (current && !visited.has(current)) {
      if (chain.has(current)) {
        console.warn(
          `Eonic Notes: Circular parent relationship at "${current}"`,
        );

        parents.set(current, null);
        break;
      }

      chain.add(current);
      current = parents.get(current) ?? null;
    }

    for (const entry of chain) {
      visited.add(entry);
    }
  }

  // 4. Attach nodes to their direct parents.
  for (const [path, node] of nodes) {
    const parentPath = parents.get(path);

    const parent = parentPath ? nodes.get(parentPath) : undefined;

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  // 5. Calculate levels from the resulting tree.
  assignLevels(roots);

  // 6. Sort siblings recursively.
  sortHierarchy(roots, order);

  return roots;
}

function assignLevels(nodes: EonicNode[], level = 0): void {
  for (const node of nodes) {
    node.level = level;

    assignLevels(node.children, level + 1);
  }
}

function sortHierarchy(nodes: EonicNode[], order: EonicSortOrder): void {
  const direction = order === "desc" ? -1 : 1;

  nodes.sort((a, b) => {
    const orderA = a.note?.order ?? 0;
    const orderB = b.note?.order ?? 0;

    if (orderA !== orderB) {
      return (orderA - orderB) * direction;
    }

    const titleComparison = a.title.localeCompare(b.title);

    if (titleComparison !== 0) {
      return titleComparison * direction;
    }

    return (
      (a.note?.file.path ?? "").localeCompare(b.note?.file.path ?? "") *
      direction
    );
  });

  for (const node of nodes) {
    sortHierarchy(node.children, order);
  }
}

// Number of hierarchy columns required by the tree.
export function getHierarchyDepth(nodes: EonicNode[]): number {
  return nodes.reduce(
    (max, node) => Math.max(max, 1 + getHierarchyDepth(node.children)),
    0,
  );
}

// Number of physical rows occupied by a node.
export function countRows(node: EonicNode): number {
  if (node.children.length === 0) {
    return 1;
  }

  return node.children.reduce((sum, child) => sum + countRows(child), 0);
}

// Collect all terminal nodes in display order.
export function getLeafNodes(nodes: EonicNode[]): EonicNode[] {
  return nodes.flatMap((node) =>
    node.children.length === 0 ? [node] : getLeafNodes(node.children),
  );
}
