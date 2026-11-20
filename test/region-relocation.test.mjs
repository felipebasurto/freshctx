import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { relocateRegion } from "../src/relocate.mjs";
import { content, decodedProjection, projectedUnits, sessionFor, workspaceFor } from "./helpers.mjs";

async function observeRegion(t, file, shown) {
  const root = await workspaceFor(t, { "f.py": file });
  const session = await sessionFor(t, root);
  const startByte = Buffer.from(file).indexOf(shown);
  await session.observe({
    resultId: "r1",
    path: "f.py",
    content: content(shown),
    range: { startByte, endByte: startByte + Buffer.byteLength(shown) },
    turn: 1,
  });
  return { root, session };
}

async function prepareOne(session, root, mutated) {
  await writeFile(path.join(root, "f.py"), mutated);
  const plan = await session.prepare({ requestId: "q", resultIds: ["r1"], budgetBytes: 131072 });
  const [unit] = projectedUnits(plan);
  return { plan, unit, status: plan.unit_states[plan.selected[0]]?.status };
}

const rows = [
  {
    name: "prepend comment",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: "# prefix\nRATE = 10\n",
    status: "relocated",
    content: "RATE = 10",
    commit: true,
  },
  {
    name: "prepend 100 lines",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: `${Array.from({ length: 100 }, (_, index) => `# line ${index}`).join("\n")}\nRATE = 10\n`,
    status: "relocated",
    content: "RATE = 10",
  },
  {
    name: "insert immediately before",
    before: "A = 1\nRATE = 10\nB = 2\n",
    shown: "RATE = 10",
    after: "A = 1\nNEW = 0\nRATE = 10\nB = 2\n",
    status: "relocated",
    content: "RATE = 10",
    commit: true,
  },
  {
    name: "delete immediately before",
    before: "A = 1\nRATE = 10\n",
    shown: "RATE = 10",
    after: "RATE = 10\n",
    status: "relocated",
    content: "RATE = 10",
  },
  {
    name: "insert immediately after",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: "RATE = 10\nAFTER = 1\n",
    status: "stable",
    content: "RATE = 10",
  },
  {
    name: "delete immediately after",
    before: "RATE = 10\nB = 2\n",
    shown: "RATE = 10",
    after: "RATE = 10\n",
    status: "stable",
    content: "RATE = 10",
  },
  {
    name: "in-place edit",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: "RATE = 12\n",
    status: "updated",
    content: "RATE = 12",
    commit: true,
  },
  {
    name: "insert inside the span",
    before: "RATE = 1\nBASE = 10\nTOTAL = 11\n",
    shown: "BASE = 10\nTOTAL = 11",
    after: "RATE = 1\nBASE = 10\nFEE = 1\nTOTAL = 12\n",
    status: "updated",
    content: "BASE = 10\nFEE = 1\nTOTAL = 12",
  },
  {
    name: "delete inside the span",
    before: "RATE = 1\nBASE = 10\nFEE = 1\nTOTAL = 12\n",
    shown: "BASE = 10\nFEE = 1\nTOTAL = 12",
    after: "RATE = 1\nBASE = 10\nTOTAL = 12\n",
    status: "updated",
    content: "BASE = 10\nTOTAL = 12",
  },
  {
    name: "move within the parent",
    before: "HEAD = 0\nTAIL = 9\nVALUE = 2\nFOOT = 1\n",
    shown: "VALUE = 2",
    after: "HEAD = 0\nVALUE = 2\nTAIL = 9\nFOOT = 1\n",
    status: "relocated",
    content: "VALUE = 2",
  },
  {
    name: "read inside a function follows the symbol",
    before: "def price():\n    return 10\n\ndef other():\n    return 1\n",
    shown: "    return 10",
    after: "def other():\n    return 1\n\ndef price():\n    return 10\n",
    kind: "symbol",
    content: "def price():\n    return 10",
    commit: true,
  },
  {
    name: "formatter whitespace",
    before: "RATE   =   10\n",
    shown: "RATE   =   10",
    after: "RATE = 10\n",
    status: "updated",
    content: "RATE = 10",
  },
  {
    name: "duplicated referent stays at the previous offset",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: "RATE = 10\nRATE = 10\n",
    status: "stable",
    content: "RATE = 10",
    range: { startByte: 0, endByte: 9 },
  },
  {
    name: "duplicate anchor updates the edited span",
    before: "HEAD = 0\nVALUE = 1\nMID = 0\nVALUE = 1\nTAIL = 9\n",
    shown: "VALUE = 1",
    after: "HEAD = 0\nVALUE = 9\nMID = 0\nVALUE = 1\nTAIL = 9\n",
    status: "updated",
    content: "VALUE = 9",
    selected: 1,
  },
  {
    name: "both anchored copies changed",
    before: "HEAD = 0\nSEC_A = 1\nVALUE = 1\nEND = 1\nSEC_A = 2\nVALUE = 1\nEND = 2\nTAIL = 9\n",
    shown: "VALUE = 1",
    after: "HEAD = 0\nSEC_A = 1\nVALUE = 9\nEND = 1\nSEC_A = 2\nVALUE = 2\nEND = 2\nTAIL = 9\n",
    omitted: "referent_missing",
  },
  {
    name: "deleted referent",
    before: "RATE = 10\nOTHER = 1\n",
    shown: "RATE = 10",
    after: "OTHER = 1\n",
    omitted: "referent_missing",
  },
  {
    name: "referent replaced by unrelated code",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: "UNRELATED = 'xyz'\n",
    omitted: "referent_missing",
  },
  {
    name: "rewrite keeps the surviving fragment",
    before: "KEEP = 1\nRATE = 10\n",
    shown: "KEEP = 1",
    after: "HEADER = 0\nKEEP = 1\nFOOTER = 2\n",
    status: "relocated",
    content: "KEEP = 1",
  },
  {
    name: "renaming the enclosing function falls back to the file",
    before: "def price():\n    rate = 10\n    return rate\n",
    shown: "    rate = 10",
    after: "def cost():\n    rate = 10\n    return rate\n",
    status: "updated",
    kind: "file",
    content: "def cost():\n    rate = 10\n    return rate\n",
  },
  {
    name: "wrapping in a class",
    before: "RATE = 10\n",
    shown: "RATE = 10",
    after: "class Config:\n    RATE = 10\n",
    status: "relocated",
    content: "RATE = 10",
  },
  {
    name: "an edit elsewhere in a large file",
    before: `${Array.from({ length: 200 }, (_, index) => `line${index} = ${index}`).join("\n")}\nRATE = 10\n`,
    shown: "RATE = 10",
    after: `${Array.from({ length: 200 }, (_, index) => `line${index} = ${index}`).join("\n")}\nRATE = 10\n`.replace("line100 = 100", "line100 = 999"),
    status: "stable",
    content: "RATE = 10",
  },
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

test("MOVE-2: file granularity widens the same selection to synchronized whole files", async (t) => {
  const before = "/**\n * header\n */\n\nexport type M = \"a\";\n\nexport function f() {\n  return 1;\n}\n";
  const header = before.slice(0, before.indexOf("export function f"));
  const root = await workspaceFor(t, { "s.ts": before });
  const session = await sessionFor(t, root);
  await session.observe({
    resultId: "r1",
    path: "s.ts",
    content: content(header),
    range: { startByte: 0, endByte: Buffer.byteLength(header) },
    turn: 1,
  });
  await writeFile(path.join(root, "s.ts"), before.replace('"a"', '"a" | "b"'));
  const region = await session.prepare({ requestId: "q-region", resultIds: ["r1"], budgetBytes: 8192 });
  const file = await session.prepare({ requestId: "q-file", resultIds: ["r1"], budgetBytes: 8192, granularity: "file" });
  assert.deepEqual(file.selected, region.selected);
  assert.equal(file.selection_granularity, "file");
  assert.equal(region.selection_granularity, "region");
  const regionText = decodedProjection(region);
  const fileText = decodedProjection(file);
  assert.match(regionText, /"a" \| "b"/u);
  assert.doesNotMatch(regionText, /return 1/u);
  assert.match(fileText, /"a" \| "b"/u);
  assert.match(fileText, /return 1/u);
  assert.ok(region.whole_file_equivalent.whole_file_bytes >= Buffer.byteLength(fileText, "utf8") - 64);
  assert.deepEqual(region.whole_file_equivalent.files.map((entry) => entry.path), ["s.ts"]);
  assert.equal(file.whole_file_equivalent, undefined);
  await session.commit({ planId: file.plan_id });
});

test("MOVE-2: file granularity defaults to region when absent and rejects unknown modes", async (t) => {
  const { session } = await observeRegion(t, "RATE = 10\n", "RATE = 10");
  const plan = await session.prepare({ requestId: "q-default", resultIds: ["r1"], budgetBytes: 131072 });
  assert.equal(plan.selection_granularity, "region");
  await assert.rejects(
    session.prepare({ requestId: "q-bad", resultIds: ["r1"], budgetBytes: 131072, granularity: "paragraph" }),
    /selection_granularity/u,
  );
  await session.commit({ planId: plan.plan_id });
});

test("MOVE-4: an empty prefix and a repeated suffix is ambiguous", () => {
  const outcome = relocateRegion({
    snapshotBytes: Buffer.from("A=1\nB=2\n", "utf8"),
    parsedOk: true,
    referentBytes: Buffer.from("ZZZ"),
    suffixAnchor: Buffer.from("\n").toString("base64"),
    prevStart: 20,
    prevEnd: 23,
  });
  assert.deepEqual(outcome, { status: "ambiguous" });
});

test("MOVE-3: identical region fingerprints at different offsets keep distinct identities across reopen", async (t) => {
  const pad = `# ${"Y".repeat(125)}\n`;
  assert.equal(Buffer.byteLength(pad), 128);
  const shown = "VALUE = 1";
  const before = `${pad}${shown}\n${pad}${shown}\n${pad}`;
  const root = await workspaceFor(t, { "f.py": before });
  const first = await sessionFor(t, root);
  const ids = [];
  for (const startByte of [Buffer.byteLength(pad), Buffer.byteLength(`${pad}${shown}\n${pad}`)]) {
    const observed = await first.observe({
      resultId: String(startByte),
      path: "f.py",
      content: content(shown),
      range: { startByte, endByte: startByte + Buffer.byteLength(shown) },
      turn: 1,
    });
    ids.push(observed.unit_id);
  }
  assert.notEqual(ids[0], ids[1]);
  await first.store.close();

  const second = await sessionFor(t, root);
  const resultIds = Object.keys(second.store.state.observations);
  const plan = await second.prepare({ requestId: "both", resultIds, budgetBytes: 4096 });
  assert.deepEqual([...plan.selected].sort(), [...ids].sort());
  assert.notDeepEqual(plan.unit_states[ids[0]].currentRange, plan.unit_states[ids[1]].currentRange);

  await writeFile(path.join(root, "f.py"), `# changed\n${before}`);
  const moved = await second.prepare({ requestId: "moved", resultIds, budgetBytes: 4096 });
  assert.deepEqual(moved.selected, [], "indistinguishable moved occurrences must be omitted");
  assert.equal(moved.unresolved.length, 2);
});
