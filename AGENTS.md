# AGENTS.md

Engineering rules for `opencode-fs-plugin`. Read this before changing anything.

## Architecture (required)

- **Contracts first.** Define high-level interfaces, contracts, and data shapes
  before implementations. Introduce an interface for multiple implementations,
  an external/host/library boundary, an injected service port with meaningful
  substitution value, or a shared domain boundary across modules. Internal
  algorithm helpers stay concrete classes; do not add per-class ritual
  interfaces.
- **No exported dependency bags.** Do not create or export `*Dependencies`
  interfaces. Pass explicit constructor parameters or keep a local,
  non-exported parameter shape beside the implementation.
- **One export per file.** Every `.ts` file in `src/` and `test/support/`
  exports exactly one symbol. `.test.ts` files export nothing. Interface,
  type, and literal-constant modules are allowed; bundling multiple exports in
  one file is not.
- **No free-function services in `src/`.** Production behavior lives on
  instance classes. Do not export standalone functions or function-valued
  constants from `src/`; keep private helpers inside the class.
- **Name implementations by behavior or policy.** Do not use `Default*`,
  `*Impl`, or `I*` prefixes. Use names such as `PosixFileModeCodec`,
  `MagicFileTypeDetector`, `SymlinkAwareSandbox`, or
  `ConcurrentTreeWalker`. If no behavior distinguishes an implementation,
  reconsider the abstraction.
- **Name interfaces by capability.** Interface names describe the role or
  behavior (`ArchiveMemberExtracting`, `MountPointDetecting`), not the
  concrete tool using them. Put format-independent contracts in `src/core/`
  and keep a tool/format prefix only when that format is intrinsic to the
  contract. Data contracts use noun phrases.
- **Inject collaborators.** Pass dependencies through constructors as
  `Ro<T>` for interfaces and readonly data. Compose small focused classes
  instead of duplicating logic or reaching for global state.
- **Tool folder contract.** Every `src/tools/<tool>/` has `<tool>-input.ts`,
  `<tool>-schema.ts`, `<tool>-schema.json`, and `<tool>-handler.ts`. Input
  types keep readonly fields and extend the matching `src/core/input/`
  contract when they accept paths, sources, or files (`PathsInput`,
  `PathInput`, `FilesInput`, `SourcesInput`). Do not split input fields into
  `*-options.ts` unless helpers share that partial shape; name helper files
  after their behavior and keep shared logic in `src/core/`.
- **Tests stay functional.** The class/interface rule applies to `src/`.
  `.test.ts` files contain only simple constants and `it` blocks. Shared
  helpers and fixtures live in `test/support/` as single-export objects;
  test support may use functions and objects.

## Runtime rules

- Use async I/O only: `fs/promises`, streams, and async iterables. No `*Sync`
  filesystem calls, `child_process`, or shell. The permission-gated `command`
  tool starts processes only through `procage`.
- Concurrency follows the hardware via the concurrency resolver; never hardcode
  a limit or call `Promise.all` over unbounded input. Preserve output order,
  stable error codes, permission checks, and cancellation.
- Bound syscalls and memory. Long operations accept cancellation and stream
  large inputs instead of buffering unbounded bodies.
- Test isolation uses `withTestRuntime` and per-test cleanup from
  `test/support/`. Do not mutate `process.env` or share mutable module-level
  state across concurrent tests.

## Layout

- `src/core/contracts/` — shared interfaces and value types.
- `src/core/support/` — small services: errors, numbers, readonly helpers,
  bitwise, regex, text, truthiness.
- `src/core/runtime/` — system runtime, async scope, streams, concurrency.
- `src/core/fs/` — filesystem services: mode codec, identity, traversal, file
  type detection, paths, copy, output, path tools, mountinfo.
- `src/core/sandbox/` — sandbox path and target resolution services.
- `src/core/archive/` — shared archive extraction/creation services, with
  format-specific subfolders `zip/` and `gzip/`.
- `src/core/text/` — shared text input, line mapping, and result builders.
- `src/core/process/` — `/proc` process, signal, and passwd lookup services.
- `src/core/schema/`, `execution/`, `environment/`, `input/`, `jobs/`,
  `permissions/`, `catalog/` — domain contracts and implementations.
- `src/plugin/` — plugin integration.
- `src/tools/` — one `*-tool.ts` spec per tool plus its matching per-tool
  folder for tool-specific implementations; shared logic lives in `src/core/`.
- `test/unit/` — mirrors `src/core/`; `test/support/` — shared fixtures and
  lifecycle helpers; `test/setup-runtime.ts` — global test setup.
- `.config/` — ESLint, Vitest, jscpd, knip, and crowded-folders configuration.
- `skills/filesystem/SKILL.md` — shipped skill. Keep it byte-identical to
  `/var/home/marius/.config/opencode/skills/filesystem/SKILL.md`.

## TypeScript and style

- Strict TypeScript with explicit type annotations. Use `import type` for
  type-only imports, keep imports sorted, keep `.js` extensions on relative
  imports, and use the `@/` (`src/`) and `@support/` (`test/support/`)
  aliases.
- Write TSDoc on every named class, method, function, and assigned
  arrow/function expression in `src`, `test`, and config files.
- Follow the ESLint rules in `.config/eslint.ts`: the active `all` presets,
  max complexity 7, max function length 30 lines, no magic numbers, and no
  suppressions. `prefer-readonly-parameter-types` treats methods as
  readonly; data fields and inputs remain readonly. Keep `jscpd` at zero
  clones; factor repeated code instead of lowering thresholds.

## Validation

Run from the repository root before committing:

```bash
npm run code:all
```

`code:all` runs lint, typecheck, folder-shape standards, dead-code checks, pack
dry-run, dependency audit, tests, and clone checks. `code:test` enforces 100%
coverage. `code:standards` uses `crowded-folders` with
`.config/crowded-folders.json`; `crowded-folders-suppressions.json` is the
existing-debt baseline, so do not grow a suppressed folder or add a new crowded
one, and prune suppressions when a folder shrinks. Every behavior change or
bugfix needs focused regression tests and a final adversarial review of the
diff. Report the exact commands and results.

## Docs and commits

- Update `README.md`, `SPEC.md`, and the relevant skill in the same change as
  behavior changes.
- Commit messages follow Conventional Commits and remain signed. Do not push or
  publish unless explicitly requested.
- Docs or instruction-only commits do not require a version bump. Release
  bumps: new feature, option, or performance change is minor; fixes and docs
  are patch; major only for an architecture rewrite or incompatible public API.
