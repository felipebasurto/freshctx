# Parse spec

Governs: `src/treesitter.mjs`
Sources: README.md#what-is-refreshed, docs/protocol.md#observe-exact-tool-bytes

## Purpose

Python, JavaScript, TypeScript, TSX, Go, and Rust are parsed with the vendored Tree-sitter grammars so a byte range can widen to one declaration. Anything else stays a file or a region.

## Rules

### TREE-1: The six vendored grammars load and parse a declaration
`doctor` and the asset check report `python`, `javascript`, `typescript`, `tsx`, `go`, `rust`, in that order. A small fixture of each language parses to at least one unit.
Check: test (keep bar 1: vendored parsers can change under the pin). Test: `test/treesitter.test.mjs › TREE-1`, `test/cli.test.mjs › CLI-1`
Source: README.md#what-is-refreshed

### TREE-2: Unsupported or broken input does not invent a symbol
A `.txt` file is `unsupported`. A Python file that does not parse is `broken`. Neither produces a symbol.
Check: test (keep bar 4: parser). Test: `test/treesitter.test.mjs › TREE-2`
Source: docs/protocol.md#observe-exact-tool-bytes

### TREE-3: Selectors name one declaration
Nested functions get a qualified selector (`function outer::function inner`). Two declarations with the same selector are not eligible as a symbol.
Check: test (keep bar 4: parser). Test: `test/treesitter.test.mjs › TREE-3`
Source: docs/protocol.md (a range resolves to the smallest unique enclosing declaration)

### TREE-4: Ranges are UTF-8 bytes, not UTF-16 indexes
A partial range inside a declaration resolves that declaration. Offsets stay aligned across a BOM, an emoji, and many declarations in one file.
Check: test (keep bar 4: parser, UTF-8). Test: `test/treesitter.test.mjs › TREE-4`
Source: docs/protocol.md#observe-exact-tool-bytes

## Non-goals

- Semantic identity across a rename. A lost symbol may fall back to the current file (see session spec).
- Languages outside the six.

## Open questions

- None from this pass.
