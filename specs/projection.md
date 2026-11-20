# Projection spec

Governs: `src/projection.mjs`
Sources: docs/protocol.md#frame-format-and-budget, bridges/pi/README.md

## Purpose

`prepare` renders the selected units into one byte-budgeted projection. Hosts and models read that text. The engine does not parse it back.

## Rules

### PROJ-1: A frame is a header plus exactly N UTF-8 bytes
A file renders as `path:Nbytes` and a newline, then N bytes of body. A symbol or region inserts `:symbol` or `:region` before `:Nbytes`. The body is not scanned for another header. `Nbytes` is a byte length, never a read-tool line offset.
Check: test (keep bar 4: framed format). Test: `test/projection.test.mjs › PROJ-1`
Source: docs/protocol.md#frame-format-and-budget

### PROJ-2: A colon inside a path is part of the path
The kind label is only the last label when it is `symbol` or `region`. `foo:bar.py:3bytes` is a file named `foo:bar.py`.
Check: test (keep bar 4: framed format). Test: `test/projection.test.mjs › PROJ-2`
Source: docs/protocol.md#frame-format-and-budget

### PROJ-3: Admission is recency, then id; the rendered text is ordered by path, then id
Units rank by descending observation recency, then id. Overlapping candidates already admitted are omitted. A unit that does not fit the remaining budget is skipped whole, without truncation, and a smaller later unit may still fit. The admitted set is rendered by path, then id. The budget counts headers and bodies only.
Check: test (keep bar 3: ordering and budgets). Test: `test/projection.test.mjs › PROJ-3`
Source: docs/protocol.md#frame-format-and-budget

| Case | Budget | Admitted | Omitted |
|------|--------|----------|---------|
| Older `z.py`, newer `a.py`, both fit | 4096 | `a.py` then `z.py` in the text | none |
| Recent file overlaps a smaller symbol that fits alone | size of the symbol frame | the symbol | file, reason `budget` |
| Recent unit larger than the budget, older unit fits exactly | size of the older frame | the older unit | the recent unit, reason `budget` |
| Same older unit, budget one byte smaller | that size minus 1 | nothing | the unit, reason `budget` |

## Non-goals

- Task relevance, dependency order, or token counts.
- Historical markers. They are not part of the projection budget.

## Open questions

- None from this pass.
