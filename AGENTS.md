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
  exports exactly one symbol, and the filename is the kebab-case form of that
  symbol (`TypeBoxSchemaBuilder` in `type-box-schema-builder.ts`, `NO_VALUE`
  in `no-value.ts`). `src/index.ts` is the default-export entrypoint exception.
  `.test.ts` files export nothing. Interface, type, and literal-constant
  modules are allowed; bundling multiple exports in one file is not.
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
- **Tool folder contract.** Tools live under `src/tools/<category>/<tool>/`
  with `handler.ts`, `input.ts`, `schema.ts`, and `schema.json`; the matching
  `src/tools/<category>/<tool>-tool.ts` is the spec. Input types keep readonly
  fields and extend the matching `src/core/input/` contract when they accept
  paths, sources, or files (`PathsInput`, `PathInput`, `FilesInput`,
  `SourcesInput`). Do not split input fields into `*-options.ts` unless
  helpers share that partial shape; name helper files after their behavior
  without repeating the tool or folder name, and keep shared logic in
  `src/core/`.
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
- `src/core/` root — shared semantic constant containers
  (`SequenceIndexes`, `CollectionSizes`, `ExitCodes`, `NumberRadices`,
  `ByteUnits`, `TimeUnits`) and small primitives (bitwise operations,
  Unicode text utilities, absent sentinel), alongside `errors/`, `readonly/`,
  and `regex/`. Domain constants live in container classes or local constants
  named for their meaning, never generic numeric names.
- `src/core/runtime/` — system runtime, async scope, streams, concurrency.
- `src/core/fs/` — filesystem services grouped by mode, paths, copy, output,
  traversal, mountinfo, trash, identity, and path tools.
- `src/core/sandbox/` — sandbox lifecycle, workspace roots, and target
  resolution services.
- `src/core/archive/` — shared archive services grouped into members,
  extraction, safe, mode, inline, checks, shared, and format folders `zip/`
  and `gzip/`.
- `src/core/text/` — shared text input, line mapping, and result builders.
- `src/core/process/` — `/proc` process, signal, and passwd lookup services.
- `src/core/contracts/`, `schema/`, `execution/`, `environment/`, `input/`,
  `jobs/`, `permissions/` — domain contracts and implementations grouped by
  concern (for example `contracts/tool/`, `permissions/gate/`).
- `src/plugin/` — plugin integration, including `host/` and `tool/` adapters.
- `src/tools/` — tool specs and implementations grouped by category:
  `archive/`, `text/{read,transform,compare}/`,
  `filesystem/{inspect,create,modify}/`, `search/`, and `system/`; shared
  logic lives in `src/core/`.
- `test/unit/` — tests for `src/core/`, `src/plugin/`, and tool categories;
  `test/support/` — shared fixtures and lifecycle helpers;
  `test/setup-runtime.ts` — global test setup.
- `.config/` — ESLint, Vitest, jscpd, knip, and crowded-folders configuration.
- `skills/filesystem/SKILL.md` — shipped skill. Keep it byte-identical to the
  same file in the parent OpenCode configuration repository.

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

Run from the repository root before committing only when changes may affect
code (source, tests, config, dependencies, build, or package metadata):

```bash
npm run code:all
```

Docs-only changes (`README.md`, `AGENTS.md`, `skills/`) do not require
`code:all`.

`code:all` runs lint, typecheck, folder-shape standards, dead-code checks, pack
dry-run, dependency audit, tests, and clone checks. `code:test` enforces 100%
coverage. `code:standards` runs `crowded-folders` with
`.config/crowded-folders.json`. Every behavior change or bugfix needs focused
regression tests and a final adversarial review of the diff. Report the exact
commands and results.

## Docs and commits

- Update `README.md` and the relevant skill in the same change as behavior
  changes.
- Commit messages follow Conventional Commits and remain signed. Do not push or
  publish unless explicitly requested.
- Docs or instruction-only commits do not require a version bump. Release
  bumps: new feature, option, or performance change is minor; fixes and docs
  are patch; major only for an architecture rewrite or incompatible public API.
