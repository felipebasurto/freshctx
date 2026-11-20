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

## Four deleted tests

Each one is the whole test as it was. None of them needs the rest of the repo to see the problem.

### 1. It only tested the test

It built a string and parsed that string with `decodeUnits`, a function that lives in the test file. The program that writes frames was never called.

It could not fail because a bug in the program does not run here. The string is written by the test, and the test is the thing that reads it.

```javascript
test("paths that contain colons stay file units unless the last label is symbol or region", () => {
  const content = "ok\n";
  const [decoded] = decodeUnits(`foo:bar.py:${Buffer.byteLength(content)}bytes\n${content}`);
  assert.equal(decoded.path, "foo:bar.py");
  assert.equal(decoded.kind, "file");
  assert.equal(decoded.content, content);
});
```

### 2. The expected text was produced by the function under test

`buildProjection` renders each chosen piece by calling `renderUnit`. The test then called `renderUnit` again and checked that the two strings matched.

That line could not fail. If `renderUnit` prints the wrong text, both sides print the same wrong text.

```javascript
test("a recent oversized file does not overlap-drop a smaller unit that fits the budget", () => {
  const smallContent = "def top():\n    return 1\n";
  const small = unit({ id: "symbol", path: "a.py", kind: "symbol", content: smallContent, observedAt: 1 });
  const large = unit({ id: "file", path: "a.py", kind: "file", content: `${smallContent}\n${"x".repeat(400)}`, observedAt: 2 });
  const projection = buildProjection([large, small], Buffer.byteLength(renderUnit(small)));
  assert.equal(projection.text, renderUnit(small));
  assert.deepEqual(projection.selected.map((item) => item.id), ["symbol"]);
  assert.deepEqual(projection.omitted, [{ unitId: "file", reason: "budget" }]);
});
```

The other two of this shape were the same equality, `projection.text === renderUnit(...)`, on the recency test and on the UTF-8 budget test. Those checks were removed. The parts that name a path or an omitted unit stayed, inside `PROJ-3`.

### 3. The expected number was the length of the string in the test

The file is `"# prefix\nRATE = 10\n"`. `"# prefix\n"` is 9 bytes, and 9 plus the 9 bytes of `"RATE = 10"` is 18. The test asked a private helper where the phrase went, and required those two numbers.

It could not catch a bug a caller would see. Any search that finds `RATE = 10` in that string lands on byte 9. The check that the caller still receives the text `RATE = 10`, and not the old slice, was already another test.

```javascript
test("relocateRegion never returns stale absolute offsets for shifted bytes", () => {
  const snapshotBytes = Buffer.from("# prefix\nRATE = 10\n", "utf8");
  const outcome = relocateRegion({
    snapshotBytes,
    parsedOk: true,
    referentBytes: Buffer.from("RATE = 10"),
    suffixAnchor: Buffer.from("\n").toString("base64"),
    prevStart: 0,
    prevEnd: 9,
    previousOccurrences: 1,
  });
  assert.deepEqual(outcome, { status: "relocated", startByte: 9, endByte: 18 });
});
```

### 4. The same two lines, copied into a second package

OpenHands repeated the Pi test that points `freshctx/client` at a child which never answers. Same class, same script, same two asserts.

It could not fail for a reason of its own. A client that stops timing out fails the Pi copy and this copy together. The Pi copy stayed, named `PROTO-8`.

```javascript
test("dead or stalled child rejects promptly and remains closed", async (t) => {
  const client = new Client({ args: ["-e", "setInterval(() => {}, 1000)"], timeoutMs: 50 });
  t.after(() => client.close());
  await assert.rejects(client.request("status"), /timed out/);
  await assert.rejects(client.request("status"), /timed out/);
});
```

## Nineteen relocation tests became one table

Twenty tests did the same three steps: show a program a short span, edit the file, and check that the span came back as the current text, or not at all. Nineteen of those declarations are gone. The cases are rows of `MOVE-1`.

Before, each edit was its own test. These four are the pattern. The other sixteen were the same shape with a different string:

```javascript
test("prepend comment relocates the region instead of slicing stale offsets", async (t) => {
  const { root, session } = await observeRegion(t, "RATE = 10\n", "RATE = 10");
  const { plan, unit, status } = await prepareOne(session, root, "# prefix\nRATE = 10\n");
  assert.equal(status, "relocated");
  assert.equal(unit.content, "RATE = 10");
  await session.commit({ planId: plan.plan_id });
});

test("prepend 100 lines relocates", async (t) => {
  const { root, session } = await observeRegion(t, "RATE = 10\n", "RATE = 10");
  const prefix = Array.from({ length: 100 }, (_, i) => `# line ${i}`).join("\n");
  const { unit, status } = await prepareOne(session, root, `${prefix}\nRATE = 10\n`);
  assert.equal(status, "relocated");
  assert.equal(unit.content, "RATE = 10");
});

test("insert immediately before the region relocates", async (t) => {
  const { root, session } = await observeRegion(t, "A = 1\nRATE = 10\nB = 2\n", "RATE = 10");
  const { plan, unit, status } = await prepareOne(session, root, "A = 1\nNEW = 0\nRATE = 10\nB = 2\n");
  assert.equal(status, "relocated");
  assert.equal(unit.content, "RATE = 10");
  await session.commit({ planId: plan.plan_id });
});

test("in-place content edit refreshes as updated", async (t) => {
  const { root, session } = await observeRegion(t, "RATE = 10\n", "RATE = 10");
  const { plan, unit, status } = await prepareOne(session, root, "RATE = 12\n");
  assert.equal(status, "updated");
  assert.equal(unit.content, "RATE = 12");
  await session.commit({ planId: plan.plan_id });
});
```

After, one test walks this table. `observeRegion` and `prepareOne` are unchanged. A row with `omitted` expects no projection. Any other row expects `content`, and `status` or `kind` when the row sets them.

```javascript
const rows = [
  { name: "prepend comment", before: "RATE = 10\n", shown: "RATE = 10", after: "# prefix\nRATE = 10\n", status: "relocated", content: "RATE = 10", commit: true },
  { name: "prepend 100 lines", before: "RATE = 10\n", shown: "RATE = 10", after: `${Array.from({ length: 100 }, (_, index) => `# line ${index}`).join("\n")}\nRATE = 10\n`, status: "relocated", content: "RATE = 10" },
  { name: "insert immediately before", before: "A = 1\nRATE = 10\nB = 2\n", shown: "RATE = 10", after: "A = 1\nNEW = 0\nRATE = 10\nB = 2\n", status: "relocated", content: "RATE = 10", commit: true },
  { name: "delete immediately before", before: "A = 1\nRATE = 10\n", shown: "RATE = 10", after: "RATE = 10\n", status: "relocated", content: "RATE = 10" },
  { name: "insert immediately after", before: "RATE = 10\n", shown: "RATE = 10", after: "RATE = 10\nAFTER = 1\n", status: "stable", content: "RATE = 10" },
  { name: "delete immediately after", before: "RATE = 10\nB = 2\n", shown: "RATE = 10", after: "RATE = 10\n", status: "stable", content: "RATE = 10" },
  { name: "in-place edit", before: "RATE = 10\n", shown: "RATE = 10", after: "RATE = 12\n", status: "updated", content: "RATE = 12", commit: true },
  { name: "insert inside the span", before: "RATE = 1\nBASE = 10\nTOTAL = 11\n", shown: "BASE = 10\nTOTAL = 11", after: "RATE = 1\nBASE = 10\nFEE = 1\nTOTAL = 12\n", status: "updated", content: "BASE = 10\nFEE = 1\nTOTAL = 12" },
  { name: "delete inside the span", before: "RATE = 1\nBASE = 10\nFEE = 1\nTOTAL = 12\n", shown: "BASE = 10\nFEE = 1\nTOTAL = 12", after: "RATE = 1\nBASE = 10\nTOTAL = 12\n", status: "updated", content: "BASE = 10\nTOTAL = 12" },
  { name: "move within the parent", before: "HEAD = 0\nTAIL = 9\nVALUE = 2\nFOOT = 1\n", shown: "VALUE = 2", after: "HEAD = 0\nVALUE = 2\nTAIL = 9\nFOOT = 1\n", status: "relocated", content: "VALUE = 2" },
  { name: "read inside a function follows the symbol", before: "def price():\n    return 10\n\ndef other():\n    return 1\n", shown: "    return 10", after: "def other():\n    return 1\n\ndef price():\n    return 10\n", kind: "symbol", content: "def price():\n    return 10", commit: true },
  { name: "formatter whitespace", before: "RATE   =   10\n", shown: "RATE   =   10", after: "RATE = 10\n", status: "updated", content: "RATE = 10" },
  { name: "duplicated referent stays at the previous offset", before: "RATE = 10\n", shown: "RATE = 10", after: "RATE = 10\nRATE = 10\n", status: "stable", content: "RATE = 10", range: { startByte: 0, endByte: 9 } },
  { name: "duplicate anchor updates the edited span", before: "HEAD = 0\nVALUE = 1\nMID = 0\nVALUE = 1\nTAIL = 9\n", shown: "VALUE = 1", after: "HEAD = 0\nVALUE = 9\nMID = 0\nVALUE = 1\nTAIL = 9\n", status: "updated", content: "VALUE = 9", selected: 1 },
  { name: "both anchored copies changed", before: "HEAD = 0\nSEC_A = 1\nVALUE = 1\nEND = 1\nSEC_A = 2\nVALUE = 1\nEND = 2\nTAIL = 9\n", shown: "VALUE = 1", after: "HEAD = 0\nSEC_A = 1\nVALUE = 9\nEND = 1\nSEC_A = 2\nVALUE = 2\nEND = 2\nTAIL = 9\n", omitted: "referent_missing" },
  { name: "deleted referent", before: "RATE = 10\nOTHER = 1\n", shown: "RATE = 10", after: "OTHER = 1\n", omitted: "referent_missing" },
  { name: "referent replaced by unrelated code", before: "RATE = 10\n", shown: "RATE = 10", after: "UNRELATED = 'xyz'\n", omitted: "referent_missing" },
  { name: "rewrite keeps the surviving fragment", before: "KEEP = 1\nRATE = 10\n", shown: "KEEP = 1", after: "HEADER = 0\nKEEP = 1\nFOOTER = 2\n", status: "relocated", content: "KEEP = 1" },
  { name: "renaming the enclosing function falls back to the file", before: "def price():\n    rate = 10\n    return rate\n", shown: "    rate = 10", after: "def cost():\n    rate = 10\n    return rate\n", status: "updated", kind: "file", content: "def cost():\n    rate = 10\n    return rate\n" },
  { name: "wrapping in a class", before: "RATE = 10\n", shown: "RATE = 10", after: "class Config:\n    RATE = 10\n", status: "relocated", content: "RATE = 10" },
  { name: "an edit elsewhere in a large file", before: `${Array.from({ length: 200 }, (_, index) => `line${index} = ${index}`).join("\n")}\nRATE = 10\n`, shown: "RATE = 10", after: `${Array.from({ length: 200 }, (_, index) => `line${index} = ${index}`).join("\n")}\nRATE = 10\n`.replace("line100 = 100", "line100 = 999"), status: "stable", content: "RATE = 10" },
];

test("MOVE-1: region edits relocate, refresh, or omit the referent", async (t) => {
  for (const row of rows) {
    const { root, session } = await observeRegion(t, row.before, row.shown);
    if (row.omitted) {
      const { plan } = await prepareOne(session, root, row.after);
      assert.deepEqual(plan.selected, [], row.name);
      assert.equal(decodedProjection(plan), "", row.name);
      assert.deepEqual(plan.unresolved.map((entry) => entry.reason), [row.omitted], row.name);
      continue;
    }
    const { plan, unit, status } = await prepareOne(session, root, row.after);
    if (row.status) assert.equal(status, row.status, row.name);
    if (row.kind) assert.equal(unit.kind, row.kind, row.name);
    assert.equal(unit.content, row.content, row.name);
    if (row.selected) assert.equal(plan.selected.length, row.selected, row.name);
    if (row.range) assert.deepEqual(plan.unit_states[plan.selected[0]].currentRange, row.range, row.name);
    if (row.commit) await session.commit({ planId: plan.plan_id });
  }
});
```

The count is 20 tests folded into 1, which is 19 declarations removed. File granularity, the ambiguous helper case, and the two-offset identity test stayed as their own tests.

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
- `testectomy-pass` is pushed to `origin`. It does not update `main`.
- Subagents were not used. The suite is 12 test files; one pass could read them.
- `npx skills add felipebasurto/testectomy -g` copied the skill to `~/.agents/skills/testectomy`. The same command reported that PromptScript does not support a global install. The pass followed `skills/testectomy/SKILL.md`.
