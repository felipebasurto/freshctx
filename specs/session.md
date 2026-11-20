# Session spec

Governs: `src/session.mjs`, `src/store.mjs`, `src/hash.mjs`
Sources: docs/protocol.md, README.md, SECURITY.md

## Purpose

A session remembers exact observations, prepares a plan for one provider attempt, and commits only if the selected files still match. Historical bytes live under `.freshctx/` until `clean`.

## Rules

### SESS-1: A partial read projects the current symbol, never the historical body
A range that sits inside one declaration widens to that declaration. After the body changes, the projection contains the new text and not the old text. The replacement hash is the SHA-256 of the observed bytes (`sha256:` plus 64 hex digits), computed over those bytes, not over the widened symbol. If the declaration is renamed away, prepare falls back to the current file and still marks the old result.
Check: test (keep bar 6: public contract). Test: `test/session.test.mjs › SESS-1`
Source: docs/protocol.md#observe-exact-tool-bytes, README.md#what-is-refreshed

### SESS-2: A newer symbol wins over an older overlapping file
The file is omitted with reason `overlap`. Its bytes are not rendered twice.
Check: test (keep bar 3: ordering). Test: `test/session.test.mjs › SESS-2`
Source: docs/protocol.md#frame-format-and-budget

### SESS-3: The same membership renders the same bytes when only recency changes
Re-observing the same files in the opposite order, under a new request id, produces the same projection. Render order is path order.
Check: test (keep bar 3: ordering). Test: `test/session.test.mjs › SESS-3`
Source: docs/protocol.md#frame-format-and-budget

### SESS-4: Commit rejects a stale plan and is otherwise idempotent
The same `request_id` returns the same plan even after the file changes. Commit of that plan returns `stale_plan`. A new `request_id` sees the disk. Committing that plan twice reports `idempotent` only the second time.
Check: test (keep bar 3: retries). Test: `test/session.test.mjs › SESS-4`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

### SESS-5: Recover returns archived bytes and survives a restart
`recover` of `unit_id` plus `sha256:<64 hex>` returns the archived UTF-8. A fragment that was widened to a symbol is not recoverable as if it were the whole symbol. The symbol's own revision is.
Check: test (keep bar 2: storage). Test: `test/session.test.mjs › SESS-5`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

### SESS-6: Reserved JavaScript names stay stable identities across restart
Observing, preparing, and committing under `toString`, `constructor`, and `__proto__` works, is idempotent, and still resolves after the store is reopened. Session maps do not inherit `Object.prototype`.
Check: test (keep bar 2: security). Test: `test/session.test.mjs › SESS-6`
Source: docs/protocol.md (identities are host strings). See the open question on PROTO-4.

### SESS-7: Deleted, broken, and binary files do not revive stale code
A deleted file is unresolved as `deleted` and contributes no projection. A file that no longer parses is projected as the current file, not the old symbol. A file that becomes binary is unresolved as `binary_file`.
Check: test (keep bar 2: stale source). Test: `test/session.test.mjs › SESS-7`
Source: README.md#what-is-refreshed, SECURITY.md

### SESS-8: An unsupported language falls back to the current file
A range inside a `.txt` file projects the whole current file after an edit.
Check: test (keep bar 6: public contract). Test: `test/session.test.mjs › SESS-8`
Source: docs/protocol.md#observe-exact-tool-bytes

### SESS-9: Reusing a result id for different bytes is an idempotency conflict
The same id, path, range, and bytes is idempotent. Different bytes with that id return `idempotency_conflict`.
Check: test (keep bar 6: public contract). Test: `test/session.test.mjs › SESS-9`
Source: docs/protocol.md#observe-exact-tool-bytes

### SESS-10: A zero-byte budget selects nothing
The projection is empty. The historical result still receives an unavailable marker that names `budget`.
Check: test (keep bar 6: public contract). Test: `test/session.test.mjs › SESS-10`
Source: docs/protocol.md#prepare-apply-commit-send

### SESS-11: A budget one byte under the projection omits rather than truncates
Result-id order does not change the plan of a new request. A budget of `length - 1` returns a shorter projection.
Check: test (keep bar 3: budgets). Test: `test/session.test.mjs › SESS-11`
Source: docs/protocol.md#frame-format-and-budget

### SESS-12: Every vendored language refreshes a symbol from the current file
A one-token edit inside a declaration in each of the six languages projects the current token, as a symbol.
Check: test (keep bar 1: parsers). Test: `test/session.test.mjs › SESS-12`
Source: README.md#what-is-refreshed

### SESS-13: A body that looks like a frame header is still the body
The projected content equals the observed file, including a string that resembles `path:Nbytes`.
Check: test (keep bar 4: framing). Test: `test/session.test.mjs › SESS-13`
Source: docs/protocol.md#frame-format-and-budget

### SESS-14: A header read does not claim the unread file is absent
The projection is a region and does not contain a later function the host did not read. A second read of that function projects it as a symbol.
Check: test (keep bar 6: public contract). Test: `test/session.test.mjs › SESS-14`
Source: README.md#what-is-refreshed, bridges/pi/README.md

### SESS-15: Reopening the store refreshes from disk
After restart, prepare of a new request projects the current file, including a file that was missing at observe time and exists now.
Check: test (keep bar 2: storage). Test: `test/session.test.mjs › SESS-15`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

### SESS-16: A symbol falling back to the file does not forget its sibling
The file observation and the symbol observation keep different unit ids. While the symbol is unresolved, one file projection is emitted and the archived original file is still recoverable. Restoring the declaration projects the symbol again, without the sibling function.
Check: test (keep bar 6: public contract). Test: `test/session.test.mjs › SESS-16`
Source: docs/protocol.md#observe-exact-tool-bytes

### SESS-17: Repeated prepares do not copy projections into session state
Identical retries do not grow the session file. Distinct request ids add compact records, under 2 KiB each, and do not add another blob. The session JSON does not contain `projection_utf8_base64`.
Check: test (keep bar 2: storage growth). Test: `test/session.test.mjs › SESS-17`
Source: docs/protocol.md (committed records remain; there is no online blob GC)

### SESS-18: At most 16 pending plans, kept for 30 minutes
A seventeenth pending plan evicts the oldest. Commit of an evicted plan returns `unknown_plan`. A plan older than 30 minutes is dropped on the next status or prepare. Its blob stays until `clean`. Two prepares of the same file may be committed in either order while both are pending.
Check: test (keep bar 3: time and bounds). Test: `test/session.test.mjs › SESS-18`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

### SESS-19: One file can refresh several symbols, and commit is per file
Three declarations in one file all project. Editing the file makes commit return `stale_plan`.
Check: test (keep bar 3: freshness). Test: `test/session.test.mjs › SESS-19`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

### SESS-20: A corrupt region does not block its sibling
A region whose revision is not a revision, or whose blob bytes do not match the name, is unresolved (`unknown_revision` or `blob_corrupt`). Another file in the same prepare still projects.
Check: test (keep bar 2: storage integrity). Test: `test/session.test.mjs › SESS-20`
Source: SECURITY.md, docs/protocol.md (historical blobs are content-addressed)

### SESS-21: v2 unit ids are 24 hex digits, and v1 state migrates or quarantines
Two new observations whose first 8 hex digits collide stay distinct and both project. Opening v1 state migrates a provable unit, keeps a recover alias for the old id, discards cached plans, and does not rewrite state on a second open. A fingerprinted v1 region still relocates. An offset-only v1 region is unresolved as `legacy_region` while a sibling file prepares. Two v1 observations forced onto one unit id are unresolved as `identity_collision`; an unaffected file still projects.
Check: test (keep bar 2: migration). Test: `test/session-migration.test.mjs › SESS-21`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

## Non-goals

- Freezing the workspace through the provider call.
- Refreshing user text, assistant text, shell output, or summaries.
- Online garbage collection of blobs.

## Open questions

- SESS-17: the protocol does not state a 2 KiB per-record cap. The test uses that bound so a copied projection fails. Is a tighter or looser cap intended? (testectomy pass, 2026-11-20)
- SESS-21: the two paths that share an 8-hex prefix (`src/file-32021.py`, `src/file-49465.py`, prefix `77694816`) are a fixture, not a documented identity. The rule is the collision behavior. (testectomy pass, 2026-11-20)
