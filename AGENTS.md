# FreshCtx

The product is the sidecar in this repository. Do not add host plugins,
installers, or compatibility shims. Do not `npm publish`.

No SOTA, Pass@1, dollar-savings, or “works in Cursor” claims.

`npm run check && npm test && npm run pack:check`.

## Verification

For protocol changes, send two JSONL requests over one process. Check response framing, error recovery and that diagnostics stay off stdout.
