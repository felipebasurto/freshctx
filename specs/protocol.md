# Protocol spec

Governs: `src/protocol.mjs`, `src/jsonl.mjs`, `src/server.mjs`, `src/client.mjs`
Sources: docs/protocol.md, SECURITY.md, CONTRIBUTING.md

## Purpose

Hosts speak `freshctx/1` to one persistent local child. The wire protocol is the integration boundary. Only `freshctx/client`, `freshctx/hash`, and `freshctx/workspace` are package exports.

## Rules

### PROTO-1: Hello accepts only a host that declares every required capability
All four of `request_rewrite`, `stable_result_identity`, `projection_insertion`, and `shared_workspace` must be true. Otherwise hello returns `host_incompatible`. These are declarations, not features the engine can verify.
Check: test (keep bar 6: public contract). Test: `test/protocol.test.mjs › PROTO-1`
Source: docs/protocol.md#establish-a-session

### PROTO-2: Every operation except hello needs an established session
`status` before hello returns `hello_required`. An unknown `op` returns `unknown_operation`.
Check: test (keep bar 6: public contract). Test: `test/protocol.test.mjs › PROTO-2`
Source: docs/protocol.md#establish-a-session

### PROTO-3: The same hello is idempotent, and status never returns source
A repeated hello reports `idempotent`. `status` reports health and counts and does not contain `content_utf8_base64`.
Check: test (keep bar 2: archived source must not leak). Test: `test/protocol.test.mjs › PROTO-3`
Source: docs/protocol.md#freshness-boundary-retries-and-storage

### PROTO-4: Host identities are own properties, including names JavaScript inherits
`__proto__`, `constructor`, and `toString` are valid request ids and result ids. A capabilities object or request whose fields live on the prototype is rejected.
Check: test (keep bar 2: security). Test: `test/protocol.test.mjs › PROTO-4`
Source: docs/protocol.md (runtime validator; JavaScript safe-integer bounds and cross-field constraints). The reserved-name examples are current behavior of that validator, unconfirmed as a documented list.

### PROTO-5: Observation bytes are exact UTF-8, including an empty payload and a BOM
Base64 and base64url decode to the same bytes the host sent. A leading BOM is kept. Empty input decodes to empty.
Check: test (keep bar 4: wire codec). Test: `test/protocol.test.mjs › PROTO-5`
Source: docs/protocol.md#observe-exact-tool-bytes

### PROTO-6: An incoming frame is at most 1 MiB, counted before trimming
The limit includes whitespace and excludes the newline. An oversized frame is discarded through its newline. The next frame still runs. A frame of exactly 1 MiB is accepted.
Check: test (keep bar 1: wire protocol). Test: `test/protocol.test.mjs › PROTO-6`
Source: docs/protocol.md#transport

### PROTO-7: Several frames may arrive in one chunk, and writes wait for drain
Frames are processed in order. The server does not write the next response until the previous write drains. If the output closes while a write is waiting, the server stops.
Check: test (keep bar 3: ordering and backpressure). Test: `test/protocol.test.mjs › PROTO-7`
Source: docs/protocol.md#transport

### PROTO-8: A stalled child cannot satisfy a later call
A transport timeout makes that child unusable. A second request on the same client fails closed instead of pairing a late reply with a new call.
Check: test (keep bar 3: timeouts). Test: `bridges/pi/test/bridge.test.mjs › PROTO-8`
Source: docs/protocol.md#transport

## Non-goals

- Provider connections. The engine does not call a model.
- Verifying that a host really implements the four capabilities.

## Open questions

- PROTO-4: the protocol says the validator rejects inherited fields. It does not name `__proto__`, `constructor`, or `toString` as supported identities. Kept because a public identity that only the code and the existing test define is not deletable. (testectomy pass, 2026-11-20)
