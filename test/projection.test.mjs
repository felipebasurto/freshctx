import assert from "node:assert/strict";
import test from "node:test";

import { buildProjection, renderUnit } from "../src/projection.mjs";
import { decodeUnits } from "./helpers.mjs";

function unit(fields) {
  return {
    observedAt: 1,
    startByte: 0,
    endByte: Buffer.byteLength(fields.content, "utf8"),
    ...fields,
  };
}

test("PROJ-1: length-prefixed frames keep a body that looks like another header", () => {
  const content = "a.py:12\nfake-header\n";
  const rendered = renderUnit(unit({ id: "u1", path: "a.py", kind: "file", content }));
  const [decoded] = decodeUnits(rendered);
  assert.deepEqual(decoded, { path: "a.py", kind: "file", contentBytes: Buffer.byteLength(content), content });

  const symbolBody = "def tax_base(amount):\n    return amount * 2\n#\n";
  const fileBody = `${symbolBody}${"#".repeat(76)}`;
  assert.equal(Buffer.byteLength(symbolBody, "utf8"), 46);
  assert.equal(Buffer.byteLength(fileBody, "utf8"), 122);
  const symbol = renderUnit(unit({ id: "moved", path: "moved.py", kind: "symbol", content: symbolBody }));
  const file = renderUnit(unit({ id: "tax", path: "tax.py", kind: "file", content: fileBody }));
  assert.match(symbol.slice(0, symbol.indexOf("\n")), /^moved\.py:symbol:46bytes$/u);
  assert.match(file.slice(0, file.indexOf("\n")), /^tax\.py:122bytes$/u);
  assert.deepEqual(decodeUnits(symbol + file).map((item) => item.contentBytes), [46, 122]);
});

test("PROJ-2: a colon in a path stays part of the path", () => {
  const content = "ok\n";
  const rendered = renderUnit(unit({ id: "c", path: "foo:bar.py", kind: "file", content }));
  const [decoded] = decodeUnits(rendered);
  assert.equal(decoded.path, "foo:bar.py");
  assert.equal(decoded.kind, "file");
  assert.equal(decoded.content, content);
});

test("PROJ-3: recency fills the budget and render order is path then id", () => {
  const first = unit({ id: "uz", path: "z.py", kind: "file", content: "z\n", observedAt: 1 });
  const second = unit({ id: "ua", path: "a.py", kind: "file", content: "a\n", observedAt: 2 });
  const projection = buildProjection([first, second], 4096);
  assert.deepEqual(decodeUnits(projection.text).map((item) => item.path), ["a.py", "z.py"]);
  assert.deepEqual(decodeUnits(projection.text).map((item) => item.content), ["a\n", "z\n"]);

  const smallContent = "def top():\n    return 1\n";
  const small = unit({ id: "symbol", path: "a.py", kind: "symbol", content: smallContent, observedAt: 1 });
  const large = unit({
    id: "file",
    path: "a.py",
    kind: "file",
    content: `${smallContent}\n${"x".repeat(400)}`,
    observedAt: 2,
  });
  const overlapped = buildProjection([large, small], Buffer.byteLength(renderUnit(small)));
  assert.equal(decodeUnits(overlapped.text)[0].content, smallContent);
  assert.deepEqual(overlapped.selected.map((item) => item.id), ["symbol"]);
  assert.deepEqual(overlapped.omitted, [{ unitId: "file", reason: "budget" }]);

  const cafe = unit({ id: "a", path: "café.py", kind: "file", content: "🙂\r\n", observedAt: 1 });
  const bigger = unit({ id: "b", path: "large.py", kind: "file", content: "x".repeat(100), observedAt: 2 });
  const exact = Buffer.byteLength(renderUnit(cafe));
  const fitted = buildProjection([bigger, cafe], exact);
  assert.equal(decodeUnits(fitted.text)[0].content, "🙂\r\n");
  assert.equal(fitted.bytes, exact);
  assert.deepEqual(fitted.omitted, [{ unitId: "b", reason: "budget" }]);
  assert.deepEqual(buildProjection([cafe], exact - 1), {
    text: "",
    bytes: 0,
    selected: [],
    omitted: [{ unitId: "a", reason: "budget" }],
  });
});
