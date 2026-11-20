# Workspace spec

Governs: `src/workspace.mjs`, `src/store.mjs` lifecycle
Sources: SECURITY.md, docs/protocol.md, README.md

## Purpose

The engine reads only regular UTF-8 files under the workspace root and keeps historical source in `.freshctx/` until `clean`.

## Rules

### WORK-1: Reads fail closed on traversal, symlinks, binary, and oversize files
A normal UTF-8 file is returned as text. `../` is `outside_workspace`. A symlink is `symlink_rejected`. A NUL byte is `binary_file`. A file of `512 KiB + 1` is `file_too_large`. A path containing a newline is `invalid_path`.
Check: test (keep bar 2: security). Test: `test/workspace.test.mjs › WORK-1`
Source: SECURITY.md

### WORK-2: A stable read preserves a UTF-8 BOM
The returned text and bytes equal the file, BOM included.
Check: test (keep bar 4: bytes). Test: `test/workspace.test.mjs › WORK-2`
Source: docs/protocol.md#observe-exact-tool-bytes

### WORK-3: Init writes only Git's local exclude, and clean deletes code state
`.git/info/exclude` gains `/.freshctx/`. `.gitignore` is not edited. A second exclude write is a no-op. `clean` removes session files and blobs and leaves `config.json` (`product: freshctx`, `version: 1`, `maxSourceBytes: 524288`).
Check: test (keep bar 2: data deletion and workspace mutation). Test: `test/workspace.test.mjs › WORK-3`
Source: SECURITY.md, docs/protocol.md

### WORK-4: An existing unowned `.freshctx` is never adopted
`init` and `clean` return `state_unsafe` and leave the foreign file in place.
Check: test (keep bar 2: data deletion). Test: `test/workspace.test.mjs › WORK-4`
Source: SECURITY.md (the directory is sensitive code data)

### WORK-5: Locks block a live process and reclaim a dead one
`clean` returns `state_active` while a session is open. A lifecycle lock whose pid is dead is reclaimed. A session lock whose pid is dead is replaced with this process; a second open returns `session_locked`. A live lifecycle lock returns `state_busy`.
Check: test (keep bar 3: concurrency). Test: `test/workspace.test.mjs › WORK-5`
Source: docs/protocol.md#freshness-boundary-retries-and-storage, SECURITY.md

### WORK-6: A worktree gitdir outside the workspace is not written
If `.git` is a `gitdir:` pointer, exclude is not updated and the external exclude file is unchanged.
Check: test (keep bar 2: writes outside the workspace). Test: `test/workspace.test.mjs › WORK-6`
Source: SECURITY.md (FreshCtx never edits the workspace `.gitignore`; exclude is local)

## Non-goals

- Immunity to a hostile process swapping parent directories. SECURITY.md says to run only where untrusted local users cannot write.
- Editing the project's `.gitignore`.

## Open questions

- WORK-3 pins `maxSourceBytes: 524288` because SECURITY.md says 512 KiB. The `product` and `version` fields of `config.json` are not named in the docs. Kept as the on-disk contract the existing test already guards. (testectomy pass, 2026-11-20)
