# Package and CLI spec

Governs: `bin/freshctx.mjs`, `src/cli.mjs`, `package.json` `files` and `exports`
Sources: README.md, CONTRIBUTING.md, AGENTS.md, SECURITY.md

## Purpose

The product is the root package. `npm test` does not install dependencies. `pack:check` is the allowlist.

## Rules

### CLI-1: doctor loads the six grammars
`freshctx doctor` exits 0 and prints those languages.
Check: test (keep bar 6: CLI contract). Test: `test/cli.test.mjs › CLI-1`
Source: README.md#run-the-example, README.md#what-is-refreshed

### CLI-2: init, serve, and clean run over one workspace
`init` prints `initialized: true` and writes config version 1. `serve --stdio` answers hello and status for that session. `clean` prints `cleaned: true`.
Check: test (keep bar 6: CLI contract). Test: `test/cli.test.mjs › CLI-2`
Source: README.md#run-the-example, docs/protocol.md

### CLI-3: A host can observe, prepare, and commit through the client
The marker is 24 hex digits in brackets. The projection contains the observed function. Commit returns `applied: true`.
Check: test (keep bar 6: public client). Test: `test/cli.test.mjs › CLI-3`
Source: docs/protocol.md, examples/request-copy.mjs

### PACK-1: The tarball is the fixed allowlist, and the extracted CLI still refreshes
`private` stays true. There is no `dependencies` entry and no bench script. Exports are only `./client`, `./hash`, and `./workspace`. Vendored parser bytes match the manifest hashes. The packed tree contains no `test/`, `bridges/`, `docs/`, or `examples/` path. The extracted `doctor` is healthy, and observe-then-edit projects the new function. The example reports history preserved, the current symbol present, and the stale body removed.
Check: test (keep bar 6: package contents). Test: `npm run pack:check` (`test/package-contents.mjs`)
Source: CONTRIBUTING.md, AGENTS.md, README.md

## Non-goals

- Publishing to npm. AGENTS.md forbids it until Felipe says otherwise.
- Bridge dependencies in the root package.

## Open questions

- None from this pass.
