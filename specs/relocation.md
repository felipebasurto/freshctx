# Relocation spec

Governs: region tracking inside `prepare` (`src/relocate.mjs` is an implementation detail)
Sources: README.md#what-is-refreshed, docs/protocol.md#observe-exact-tool-bytes, bridges/pi/README.md

## Purpose

A region is a byte span that did not resolve to one unique declaration. After the file changes, prepare either projects the current referent, widens to the current file, or omits the region. It does not project the bytes that used to sit at the old offsets.

## Rules

### MOVE-1: Edits move, refresh, or drop the referent
Textual anchors and similarity track a region. An edit outside the referent keeps or relocates the same text. An edit inside it projects the current text. A missing, replaced, or ambiguous referent is omitted, not replaced by neighbouring bytes. A range inside a function follows that function. Renaming the function falls back to the current file. A declaration read can widen to the whole function.

Check: test (keep bar 4: large input space of a heuristic). Test: `test/region-relocation.test.mjs › MOVE-1`
Source: README.md#what-is-refreshed, docs/protocol.md#observe-exact-tool-bytes

| Edit | Shown | Result |
|------|-------|--------|
| Comment prepended, or 100 lines prepended | `RATE = 10` | relocated, same text |
| Line inserted or deleted immediately before | `RATE = 10` | relocated, same text |
| Line inserted or deleted immediately after | `RATE = 10` | stable, same text |
| Value edited in place, or whitespace normalized | `RATE = 10` | updated, current text |
| Lines inserted or deleted inside the span | the old span | updated, the surviving span |
| Span moved within the same parent | `VALUE = 2` | relocated, same text |
| Read of `return 10` inside `price`, then `price` moved below `other` | the return line | the current `price` function |
| Same text appended again | `RATE = 10` | stays on the previous offset |
| Two anchored copies, only the first edited | `VALUE = 1` | the edited copy |
| Two anchored copies, both edited | `VALUE = 1` | omitted |
| Referent deleted, or replaced by unrelated code | `RATE = 10` | omitted, reason `referent_missing` |
| File rewritten, one fragment kept | `KEEP = 1` | relocated to that fragment |
| Enclosing function renamed | a line inside it | the current whole file |
| Span wrapped in a class | `RATE = 10` | relocated, same text |
| An unrelated line in a 200-line file changes | `RATE = 10` | stable, same text |

### MOVE-2: File granularity widens before the budget
`selection_granularity: "file"` projects the whole file. The default, and an omitted mode, is `region`. `region` also reports `whole_file_equivalent` for the selected paths. `file` does not. An unknown mode is rejected. The saved request is not dispatched with a partial claim.
Check: test (keep bar 6: prepare request contract). Test: `test/region-relocation.test.mjs › MOVE-2`
Source: docs/protocol.md#prepare-apply-commit-send

### MOVE-3: Two regions with the same text at different offsets stay distinct
Reopening the session keeps both. After a prepend that makes the two occurrences indistinguishable, both are omitted.
Check: test (keep bar 4: identity). Test: `test/region-relocation.test.mjs › MOVE-3`
Source: docs/protocol.md (ambiguous occurrences must not be represented as a proven current region)

### MOVE-4: An empty prefix and a suffix that matches twice is ambiguous
When the referent is gone, the previous range is past the end, and the suffix newline occurs more than once, relocation reports `ambiguous` rather than a span.
Check: test (keep bar 4: heuristic branch the session fixtures do not build). Test: `test/region-relocation.test.mjs › MOVE-4`
Source: docs/protocol.md#observe-exact-tool-bytes

## Non-goals

- Semantic identity across an arbitrary refactor.
- Proving that unread code is absent.

## Open questions

- MOVE-4 is kept because no session-level fixture reaches this branch. Should ambiguous-vs-invalidated for a missing referent be specified with a public example, or is omission enough? (testectomy pass, 2026-11-20)
