### Note hierarchy

Eonic Notes automatically builds a hierarchy using the `parent` property of each note.

The `parent` property must contain a single Obsidian Wikilink pointing to the direct parent note. Notes without a parent are treated as root notes.

The `order` property determines the position of a note relative to its siblings.

Example:

```yaml
---
tags:
  - eonic
parent: "[[Cenozoic]]"
duration: 2.6
order: 1
color: "#36576a"
description: ""
---
```

### Column headings

The number of hierarchy columns is determined automatically.

Use the optional `columns` setting in an `eonic` code block to customize their headings:

```eonic
view: table
order: asc
columns:
  - Eon
  - Era
  - Period
  - Epoch
```

Missing headings default to "Level 1", "Level 2", etc. Excess headings are ignored.

Column headings are purely visual and do not affect the note hierarchy.
