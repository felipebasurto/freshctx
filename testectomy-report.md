# testectomy: freshctx

Pass on `origin/main` (`c15f5ad`, "Audit: remove dead code, share the bridge client, drop redundant I/O"). Branch `testectomy-pass`. Not for merge. Production code was not changed.

Test changes: `cd8c5dc`. This file is the commit after that.

## Before → after

| Runner | Before | After |
| --- | --- | --- |
| `npm test` (root) | 92 pass, 0 fail, 0 skip, real 3.32s (`duration_ms` 3226) | 69 pass, 0 fail, 0 skip, real 3.42s (`duration_ms` 3315) |
| `npm test --prefix bridges/pi` | 17 pass, 0 fail, 0 skip, real 2.13s (`duration_ms` 2042) | 17 pass, 0 fail, 0 skip, real 2.41s (`duration_ms` 2311) |
| `npm test --prefix bridges/openhands` | 13 pass + Python 5 pass, real 1.75s (node `duration_ms` 845, Python 0.705s) | 12 pass + Python 5 pass, real 1.62s (node `duration_ms` 759, Python 0.669s) |
| **Declarations** | **127 pass, 0 fail, 0 skip** | **103 pass, 0 fail, 0 skip** |

`npm run check`, `npm run pack:check`, and both bridge `check` scripts were green before and after. `pack:check` is a script, not a `node --test` case: before real 0.95s, after real 1.08s. It still reports 29 allowlisted files and a passing packed CLI.

The three test commands together: real **7.20s → 7.45s**. The full first pass, including `npm ci` for both bridges, was real **13.57s** (Pi install 3.86s, OpenHands install 0.36s). The second pass did not reinstall.

Lines: tests 2451 → 2480. Production 2732 → 2732.

The suite did not get faster. The rows that left were assertions, not the slow work. Real Pi HTTP, the filesystem, and the relocation cases (now one table that still runs every row) dominate the clock.

## What was removed, and why

24 declarations gone. 103 remain. Deletion was not the goal: most of this suite already sits on the keep bar (wire protocol, security, storage, parsers, real Pi).

| Reason | Declarations | What happened |
| --- | --- | --- |
| Same contract, many hand-written cases | 19 net (20 → 1) | Region edits in `test/region-relocation.test.mjs` became one table, `MOVE-1`. The examples stayed. |
| Expected value computed by the function under test | 3 net (6 → 3) | `buildProjection` was compared to `renderUnit`, which `buildProjection` calls. Those equalities cannot fail if the helper changes. The cases now decode the frame and check path, content, and omission. |
| Private helper, expected offsets are the fixture arithmetic | 1 | `relocateRegion` called directly and expected `startByte: 9`, which is `length("# prefix\n")`. The table row "prepend comment" already fails if the projected bytes are the stale slice. |
| Same test, second package | 1 | OpenHands repeated the Pi test of `freshctx/client` timing out a stalled child. Kept once, as `PROTO-8` on the Pi bridge. |

Not in that 24, but fixed inside tests that stayed:

- `SESS-18` imported `MAX_PENDING_PLANS` and `PENDING_PLAN_TTL_MS` from `src/session.mjs`. Changing the constant could not fail the test. It now pins the documented 16 plans and 30 minutes.
- `PROTO-6` sized its frame with `MAX_JSONL_LINE_BYTES`. A 1 MiB frame and a 1 MiB + 1 frame are now literals, so the limit in the protocol is what the test checks.
- `SESS-1` compared `expected_sha256` to `revisionFor(symbol)`, the same function the engine uses. It now hashes with `node:crypto`.
- `SESS-11` reused one `request_id` and called that a reorder test. A new request id is what shows that result-id order does not change the projection.
- A few protocol asserts read `.error.code` and threw `TypeError` when the error was missing. They use `error?.code`, so a missing error is an assertion failure.
- The JSONL hang helper rejected with `Error`. It now rejects with `AssertionError`.

## Three deleted pieces

The colon-path test never called production. It only parsed a string with the test helper `decodeUnits`. A broken encoder stayed green. `PROJ-2` now renders `foo:bar.py` through `renderUnit` and decodes that.

```javascript
test("paths that contain colons stay file units unless the last label is symbol or region", () => {
  const content = "ok\n";
  const [decoded] = decodeUnits(`foo:bar.py:${Buffer.byteLength(content)}bytes\n${content}`);
  assert.equal(decoded.path, "foo:bar.py");
});
```

The projection compared its output to the helper that produced it:

```javascript
assert.equal(projection.text, renderUnit(second) + renderUnit(first));
assert.equal(projection.text, renderUnit(small));
```

The private relocator pinned the arithmetic of the fixture. `9` is the length of `"# prefix\n"`.

```javascript
test("relocateRegion never returns stale absolute offsets for shifted bytes", () => {
  const outcome = relocateRegion({
    snapshotBytes: Buffer.from("# prefix\nRATE = 10\n", "utf8"),
    referentBytes: Buffer.from("RATE = 10"),
    prevStart: 0,
    prevEnd: 9,
    previousOccurrences: 1,
  });
  assert.deepEqual(outcome, { status: "relocated", startByte: 9, endByte: 18 });
});
```

## Bugs

None. No kept test went red against the code on `c15f5ad`. Where the docs and the code could be read two ways, the rule is marked unconfirmed and listed under Open questions. Nothing was "fixed" in `src/` or the bridges.

## Bite check

Every remaining declaration was failed by a temporary production edit, then the edit was reverted. `git diff` on `src/`, `bin/`, and bridge source is empty.

The edit matched the rule: drop `rust` from the grammar list, accept a frame over 1 MiB, stop rejecting symlinks, return the historical symbol body, skip the stale-plan check, stop cancelling a stalled child, and so on. Failures were `AssertionError` (node) or `AssertionError` (Python).

One exception in the shape of the failure, not in the result: `test_OH_9_deadlines_cover_stalled_reads_and_writes_and_poison_the_client` runs the assert in a child process (`assert 'timed out' in str(error)`). After the timeout message changed, that assert failed and unittest reported `CalledProcessError`. The test did not stay green.

`MOVE-1` is one declaration. Breaking relocation failed it on the first row's content assertion. The 21 rows are still executed.

## Specs

68 rules, all `Check: test`. No `type` rules. Sources are `docs/protocol.md`, `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, and the two bridge READMEs.

- `specs/protocol.md`, `specs/projection.md`, `specs/parse.md`, `specs/relocation.md`, `specs/session.md`, `specs/workspace.md`, `specs/package.md`
- `bridges/pi/SPEC.md`, `bridges/openhands/SPEC.md`

`AGENTS.md` now says to read the spec and run `node --test --test-name-pattern RULE-ID`.

## Open questions

- `PROTO-4` / `SESS-6`: the protocol rejects inherited fields. It does not name `__proto__`, `constructor`, or `toString` as supported identities. Kept because a public identity that only the code and the existing test define is not deletable.
- `SESS-17`: nothing in the protocol says a committed record must stay under 2 KiB. The test uses that bound so a copied projection fails.
- `SESS-21`: the paths `src/file-32021.py` and `src/file-49465.py` share the prefix `77694816`. That pair is a fixture, not a documented identity. The rule is "an 8-hex collision does not merge two v2 ids".
- `WORK-3`: `product` and `version` inside `config.json` are not named in the docs. `maxSourceBytes: 524288` is the 512 KiB from `SECURITY.md`.
- `MOVE-4`: the direct `relocateRegion` ambiguous case was kept. No session fixture builds an empty prefix, a missing referent, and a suffix that matches twice. Is omission enough, or does this branch need a public example?
- OpenHands: the README says the host must name its own source reads. The fixtures use `file_editor`. Is that name part of the contract?

## What this pass did not do

- No production edits, including test-only exports. `MAX_PENDING_PLANS` and `PENDING_PLAN_TTL_MS` are still exported. The tests no longer import them. Removing the exports would be a production change and was left alone.
- No pull request. `main` was not checked out and was not updated.
- The branch was not pushed.
- Subagents were not used. The suite is 12 test files; one pass could read them.
- `npx skills add felipebasurto/testectomy -g` copied the skill to `~/.agents/skills/testectomy`. The same command reported that PromptScript does not support a global install. The pass followed `skills/testectomy/SKILL.md`.
