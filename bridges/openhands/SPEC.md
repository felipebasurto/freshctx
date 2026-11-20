# OpenHands bridge spec

Governs: `bridges/openhands/**`
Sources: bridges/openhands/README.md, README.md#integrations, docs/protocol.md

## Purpose

Node and Python clients that rewrite a Chat Completions-shaped request after the host has built it. Tests do not start a pinned OpenHands agent or its condenser. Saved events stay unchanged. A fact inside a summary is not refreshed.

## Rules

### OH-1: A ranged read refreshes only the observed span
Same failure mode as the Pi reader, through this bridge's `read` and `rewrite`: CRLF header, current rate, unread function absent, caller payload unchanged. `view_range` and list-shaped content blocks carry the same bytes.
Check: test (keep bar 6: this bridge's request shape). Test: `bridges/openhands/test/bridge.test.mjs › OH-1`
Source: bridges/openhands/README.md

### OH-2: A changed or duplicate tool result rejects the plan
The original messages are not mutated.
Check: test (keep bar 2: stale code). Test: `bridges/openhands/test/bridge.test.mjs › OH-2`
Source: bridges/openhands/README.md, docs/protocol.md

### OH-3: Budget and deletion do not emit the historical body
Default budget is 131072. Zero budget and a deleted file both omit `RATE = 10`.
Check: test (keep bar 2: stale code). Test: `bridges/openhands/test/bridge.test.mjs › OH-3`
Source: bridges/openhands/README.md

### OH-4: Symlinks and traversal fail before content is returned
Check: test (keep bar 2: security). Test: `bridges/openhands/test/bridge.test.mjs › OH-4`
Source: bridges/openhands/README.md, SECURITY.md

### OH-5: An edit between prepare and commit cancels, and resume refreshes
The caller keeps the original payload. A new bridge on the same session id projects the edited file.
Check: test (keep bar 3: freshness). Test: `bridges/openhands/test/bridge.test.mjs › OH-5`
Source: docs/protocol.md, bridges/openhands/README.md

### OH-6: Condensation leaves summaries stale until a new exact read
Order is condense, then FreshCtx. A forgotten read stays out of the projection and the summary still contains the old rate. A new `read_2` projects the current rate and does not revive `read_1`.
Check: test (keep bar 6: bridge contract). Test: `bridges/openhands/test/bridge.test.mjs › OH-6`, `bridges/openhands/test/with-without.test.mjs › OH-6`
Source: bridges/openhands/README.md

### OH-7: Fall-open is rejected
`FRESHCTX_FALL_OPEN=1` throws in Node and in Python. `FRESHCTX_ENABLED=0` is pass-through: the payload is unchanged after the file changes, and `read` fails because the bridge is disabled.
Check: test (keep bar 2: fail closed). Test: `bridges/openhands/test/bridge.test.mjs › OH-7`, `bridges/openhands/test/with-without.test.mjs › OH-7`, `bridges/openhands/test/test_hook.py › OH-7`
Source: bridges/openhands/README.md#configuration

### OH-8: The paired fixture shows current code with FreshCtx and stale code without it
The with-arm inserts a projection, replaces `read_1`, and does not include the unread function. The without-arm keeps the stale tool body. A condensed forgotten read stays stale until a new exact read. Compose order is `condense_then_freshctx`.
Check: test (keep bar 6: the demo contract the README describes). Test: `bridges/openhands/test/with-without.test.mjs › OH-8`
Source: bridges/openhands/README.md

### OH-9: The Python wrapper cancels instead of dispatching a bad plan
An altered tool result raises, and `completion` is not called. Deadlines cover a stalled child for an empty frame and a 2_000_000-byte frame, within 2 seconds, twice, so a late reply cannot satisfy the next call. The async wrapper runs blocking rewrite work off the event loop.
Check: test (keep bar 1: the Python client is a separate implementation). Test: `bridges/openhands/test/test_hook.py › OH-9`
Source: bridges/openhands/README.md

## Non-goals

- A real OpenHands release or its condenser. The README says they are not pinned.
- Inferring every OpenHands source-reading tool. Unknown tool results are allowed.
- Model accuracy, cost, or billed tokens.

## Open questions

- The README says the host must identify its own source reads. This package checks `file_editor` in the fixtures. Is that name part of the contract or only the fixture? (testectomy pass, 2026-11-20)
