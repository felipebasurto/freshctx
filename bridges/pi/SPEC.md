# Pi bridge spec

Governs: `bridges/pi/**`
Sources: bridges/pi/README.md, docs/protocol.md, README.md#integrations

## Purpose

The reference host. It replaces Pi's `read`, talks `freshctx/1` to a child, and rewrites a copy of the final Chat Completions request. Saved Pi history is not modified. Tests pin Pi 0.85.0 and a scripted loopback provider. They are not a model-accuracy claim.

## Rules

### PI-1: A ranged read refreshes only the observed span
The default read is 200 lines. A two-line header read returns that UTF-8 text, including CRLF, and does not treat the unread function as absent. After the rate changes, the rewritten request contains the new rate, replaces the tool result with a marker, and leaves the caller's original payload untouched.
Check: test (keep bar 1: Pi and the filesystem). Test: `bridges/pi/test/bridge.test.mjs › PI-1`
Source: bridges/pi/README.md#boundaries-and-failure-behavior

### PI-2: A later ranged read reaches a function the header did not include
No whole-file workaround. A blank-line read does not become an implicit whole-file read.
Check: test (keep bar 6: bridge contract). Test: `bridges/pi/test/bridge.test.mjs › PI-2`
Source: bridges/pi/README.md

### PI-3: A changed or duplicate native result rejects the plan
The original payload is not mutated. An unobserved successful `read` blocks rewriting. A non-read tool result, and a read the host marks failed, pass through.
Check: test (keep bar 2: stale code must not ship). Test: `bridges/pi/test/bridge.test.mjs › PI-3`
Source: bridges/pi/README.md, docs/protocol.md#prepare-apply-commit-send

### PI-4: Budget and deletion replace the historical body
A zero-byte budget does not emit the old source. Deleting the file does not emit it either. The default budget is 128 KiB.
Check: test (keep bar 2: stale code). Test: `bridges/pi/test/bridge.test.mjs › PI-4`
Source: bridges/pi/README.md

### PI-5: Symlinks and traversal fail before content is returned
Check: test (keep bar 2: security). Test: `bridges/pi/test/bridge.test.mjs › PI-5`
Source: bridges/pi/README.md, SECURITY.md

### PI-6: An edit between prepare and commit cancels dispatch
The caller still holds the original payload. Commit returns `stale_plan`.
Check: test (keep bar 3: freshness). Test: `bridges/pi/test/bridge.test.mjs › PI-6`
Source: bridges/pi/README.md, docs/protocol.md

### PI-7: Resume uses persisted observations and current bytes
Closing the bridge and editing the file, then rewriting the same tool result, projects the new bytes. A moved function is followed. A request with no native read after compaction is unchanged until a new read.
Check: test (keep bar 2: persisted observations). Test: `bridges/pi/test/bridge.test.mjs › PI-7`
Source: bridges/pi/README.md#saved-session-task

### PI-8: Projection headers are byte lengths, not Pi line offsets
A symbol frame ends in `bytes`, contains `:symbol:`, and is not a trailing bare integer. The marker on the replaced result is 24 hex digits.
Check: test (keep bar 6: frame contract at the host). Test: `bridges/pi/test/bridge.test.mjs › PI-8`
Source: docs/protocol.md#frame-format-and-budget, bridges/pi/README.md

### PI-9: Real Pi HTTP fixtures
A scripted loopback provider and Pi 0.85.0: a mid-session header edit is current in the outgoing request; an altered result, a dead child, and a resume with lost observations cancel the turn without dispatch; a saved session follows a moved function and executes its current body. Saved history keeps the original read.
Check: test (keep bar 1: real Pi HTTP). Test: `bridges/pi/test/pi.test.mjs › PI-9`
Source: bridges/pi/README.md

## Non-goals

- OpenAI Responses and other request formats.
- Bash, grep, user quotes, assistant text, and compacted summaries. They are not refreshed.
- Model accuracy, cost, or SOTA. Frozen bench reports stay in freshctx-bench.

## Open questions

- None from this pass.
