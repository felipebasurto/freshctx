# FreshCtx development policy

This repository is the maintained engine. The technical article lives on
Felipe's site and is not stored here. Measurements stay in freshctx-research,
which may be read publicly. freshctx-bench stays private. Do not publish npm
packages, make additional repositories public, or distribute further
promotional material without Felipe's explicit authorization. Existing tags
and release history are preserved.

The product is the root package. Maintain host integrations under `bridges/<host>`
with separate manifests and tests. Do not create a repository per harness.
Do not add bridge dependencies to the root package or weaken `pack:check`.
Keep `private: true` in product and bridge manifests until publication is authorized.

Benchmarks remain in freshctx-bench and research remains in freshctx-research.
Do not change frozen reports, research counts, or claims to improve appearances.
No unmeasured SOTA, Pass@1, dollar savings, or closed-host compatibility claims.

For changes, run the relevant actual artifact or host test. Core changes require
`npm run check`, `npm test`, and `npm run pack:check`. Pi changes additionally
require `npm ci --prefix bridges/pi`, `npm run check --prefix bridges/pi`, and
`npm test --prefix bridges/pi`. OpenHands changes additionally require
`npm ci --prefix bridges/openhands`, `npm run check --prefix bridges/openhands`,
and `npm test --prefix bridges/openhands`. HTTP fixture tests need loopback
access, not provider credentials. Leave pre-existing untracked bench logs alone.

## Tests and specs

- Each area's intent lives in its spec: `specs/*.md`, `bridges/pi/SPEC.md`, `bridges/openhands/SPEC.md`. Read it before changing that area.
- After a change, check every rule the diff touches. For `Check: read` rules, say in the summary that you re-checked them. For `Check: test` rules, run only the tests that cite those rule IDs (`node --test --test-name-pattern SESS-4`, or `python3 test/test_hook.py` for `OH-9`).
- A new test needs a `Check: test` rule that meets at least one of: external boundary, money/auth/data-loss/security, concurrency/time/ordering, large input space (parsers, formatters), a real past regression, or a public contract others depend on. Everything else is checked by reading. No tests for private helpers, restated constants, or mock call arguments.
- A bug-fix regression test must fail on the code before the fix.
- Removing or moving code needs no test that it's gone.
- No sleeps, retries, or raised timeouts in tests. Await the operation or its signal, and fake the network so unexpected requests fail.
- Behavior changes start in the spec: update the rule, then the code.
- If code and spec disagree, stop and ask. Don't edit the spec to match the code.
