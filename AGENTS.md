# AGENTS.md

Engineering rules for `opencode-fs-plugin`. Read this before adding or changing
a tool.

## Non-negotiable goals

1. **Async-only I/O.** Use `fs/promises`, streams, and async iterables. No
   `*Sync` filesystem calls, no `child_process`, no shell. The permission-gated
   `command` tool starts processes only through `procage`, never `spawn` or a
   shell. The `fs_command` permission decides which executables may run.
2. **Concurrency follows the hardware.** The default is
   `os.availableParallelism()`; the plugin option `concurrency` and
   `OPENCODE_FS_CONCURRENCY` override it. Never hardcode a limit.
3. **Use every core that the work allows.** Any independent, per-item I/O must
   run in bounded parallel. Do not add sequential loops over files, entries, or
   directories when the results do not depend on each other.
4. **Keep command semantics.** Parallel work must preserve output order, stable
   error codes, permission checks, and cancellation. Speed never justifies a
   behavior change.

## Concurrency rules

- Take the limit from `ctx.concurrency`; never call `Promise.all` over
  user-sized input without a bound.
- Use `mapLimit` for arrays, `createLimiter` for recursive work, and `walkAll`
  for tree traversal. Do not add a new sequential `walk` loop in a tool.
- Pass `ctx.signal` through so aborts stop scheduling new work.
- Preserve input order in output, even when work completes out of order.
- Bound syscalls, not memory: a limiter slot must not be held while awaiting a
  nested traversal.

## Performance rules

- CPU-bound JavaScript (`sort`, `sed`, text diffing) stays single-threaded.
  Add worker threads only with a measured, documented reason.
- `tar`/`zip` member order is fixed by the format; do not reorder members for
  speed.
- Long operations must accept cancellation and must not buffer unbounded bodies
  in memory; prefer streams or a file sink.
- When changing traversal, hashing, copying, or archive code, measure with a
  synthetic tree (thousands of files, multiple directories) at concurrency 1
  versus the default before claiming an improvement.

## Layout

- `src/core/` — `parallel`, `fsutil` (`walkAll`), `stream`, `sandbox`,
  `permissions`, `jobs`.
- `src/tools/` — one tool per file, exporting a `ToolSpec`.
- `test/unit` and `test/e2e` — coverage is enforced at 100%. Use
  `/* v8 ignore next */` only for OS-error branches that cannot be produced
  deterministically.
- `skills/filesystem/SKILL.md` — shipped skill. Keep it byte-identical to
  `/var/home/marius/.config/opencode/skills/filesystem/SKILL.md`.

## TypeScript style

TSDoc is required on every named function, class, method, and assigned
arrow/function expression in `src`, `test` and the config files; anonymous
callbacks are exempt. Tags use the TSDoc form (`@param name - description`,
`@returns description`) with no `{Type}` annotations, because TypeScript carries
the types. ESLint enforces `tsdoc/syntax` plus JSDoc presence, parameter names,
alignment and indentation. Explicit type annotations are the project style.

Formatting, blank lines, trailing commas, spacing, and collection layout are
enforced by the ESLint rules in `.config/eslint.ts`. typescript-eslint runs
`strictTypeChecked` and `stylisticTypeChecked` over `src` with type information;
`test` uses the same rules without type-aware checks, preserving fast test
iteration. Configuration files (`.config/eslint.ts`, `.config/vitest.ts`) are
included in ESLint with type information, `tsc`, and knip. The knip
configuration lives in `.config/knip.json`.
When configuring a rule in `.config/eslint.ts`, check against the active
`all` presets: `js.configs.all` enables every core rule, while
`tseslint.configs.all` (base, bundled `eslint-recommended` and `all` entries)
may supersede a core rule with an `@typescript-eslint/*` replacement or
disable it. Override the superseding rule with equivalent options (check
option mapping, such as `max-params` `countThis` to `countVoidThis`) rather
than re-enabling the core rule. Add only settings that are not default values:
leave default option values implicit and omit overrides that merely restate
defaults.
Complexity above 7 is enforced per function with no suppressions. jscpd scans
the tree, excluding `.gitignore` entries, and compares every TypeScript and
JavaScript file at four lines and 20 tokens with `mode: "weak"`, import
statements stripped, and identifiers, literals and case normalized.
`ignoreIdentifiers: true` is consistent renaming, `ignoreLiterals` makes every
string and number equal, and `ignoreCase` compares tokens case-insensitively. It
fails on any clone (`exitCode: 1`). This goes beyond the eToro `arid` gate,
which only ignores comments, docstrings, imports and signatures: the
normalization reports renamed and structurally similar code, so the current tree
shows 5323 clones and 82.42% duplicated lines. `similarity: 0.75` adds
whole-function near-miss pairs on top of the token clones; `minNodes` stays at
the default 20. `code:dry` is red until the code is factored into shared
helpers; fix the clones instead of lowering the floor.

## Test isolation

Vitest runs tests concurrently inside each file (`sequence.concurrent`) and
shuffles the suite. Module-level cleanup arrays, `process.env` mutation,
`vi.stubGlobal`, fake timers and process-global spies leak across concurrent
tests. Use `test/setup-runtime.ts` instead:

- `runtimeRoots()` collects temporary paths; they are removed after the test.
- `runtimeCleanups()` collects LIFO teardown for servers, managers and plugins.
- `runtimeEnv()` is the per-test environment copy; never mutate `process.env`.
- `withRuntime({ ...getRuntime(), ... })` overrides fs, fetch, clock,
  `randomBytes`, `tmpdir` and `homedir` for one test.

`vi.mock` is per-file, so mutable mock state must live on the runtime, as the
command and procage suites do. Tests that need the real default runtime can
capture `getRuntime()` at module scope, outside the per-test hook.

Repetitive tool-invocation tests use the case tables in `test/cases.ts`
(`defineToolCases` and `toolCase`) and the shared permission-gated runner in
`test/gated.ts`. Keep each case on one line and register one table per suite;
multiple small tables reproduce the same `it` boundary shape that jscpd flags.

Plugin conformance cases live in `test/conformance/`: JSON manifests under
`manifests/`, named assertions in `checks.ts`, and the real registration
`execute` path in `harness.ts`. The JSON matrix rows are generated data and are
not linted or typechecked; `gate.test.ts` derives the live schema and fails when
a registered tool has no manifest, or when a schema field, boolean state,
boundary, field pair, pipe stage, background run, or permission denial has no
case. Every registered tool must have a manifest before it lands.
`pairwise.test.ts` derives boolean and enum factors from the live schema and
executes a 2-wise value matrix for every tool, so adding a flag or enum literal
automatically expands it. Property tests use `fast-check` for sandbox
containment, parser round-trips, and archive round-trips. The HTTPS fixture uses
a committed test-only self-signed certificate added to the test process trust
store; TLS verification stays on and plugin code is unchanged.

## Validation and self-review

CI (`.github/workflows/ci.yml`) runs Node 22, 24 and 26 on Ubuntu and is the
floor, not proof. Reproduce it locally before declaring complete:

```bash
npm ci
npm run code:all
```

`code:all` runs the fast static and packaging gates first: `code:lint`,
`code:types`, `code:dead`, `code:build`, and `code:security`. The heavier
`code:test` suite runs next with the 100% coverage thresholds, and `code:dry`
runs last.
`code:dry` runs last so its current clone backlog does not hide the other
gates. `code:types` checks the single strict project in `tsconfig.json`, which
covers source, tests and configuration files, so editor diagnostics and CI
agree on every file.
`code:build` is `npm pack --dry-run`, the truthful package check for a
source-exporting TypeScript package. `code:security` is
`npm audit --omit=dev --audit-level=info`, the production dependency audit at
every severity; dev-only advisories are checked on demand. `code:dead` runs
knip with `.config/knip.json` and `jscpd --dead-code` at `minConfidence: 0`:
knip honors `@public` on an exported declaration for intentional external entry
points, but jscpd ignores that tag and fails on any production-dead export,
including one only tests reference; remove the export or use it in production.
`code:standards` and `code:upgrade` are reserved placeholders: they print a
notice and exit 1, and are not part of `code:all`.

The test harness derives the install prefix that owns `process.execPath` and
adds it as a command root, so the same Node the plugin runs can load its runtime
libraries from a split install (Homebrew) instead of only the standard sibling
`bin/` and `lib/` layout. Tests that only inspect the spawn environment pass
`grantNode: false`.

- Every behavior change or bugfix needs focused regression tests: the reported
  failure, the successful path, and the relevant rejection/boundary cases. 100%
  coverage does not establish correctness; a test that mirrors the
  implementation's own assumption proves nothing.
- Security-sensitive changes (paths, permissions, archives, symlinks): inspect
  path components and canonicalization, symlink and hardlink cases,
  permission-check ordering, absence of side effects on denial, partial writes,
  cancellation, and races. Fail closed; document any residual.
- Formats and protocols: check interoperability against independent known-good
  fixtures or oracles in both directions. A writer→reader roundtrip through the
  same code can hide shared bugs such as wrong cpio padding.
- Before declaring complete, adversarially review the entire final diff against
  the base commit: trace failure paths and invariants, look for semantic
  regressions, and confirm the tests hit real branches rather than a shared-bug
  assumption. Document unresolved limitations.
- Report the exact commands and results. Check new tools manually through real
  calls in foreground, `background: true` with `fs.job`, and as a `pipe` stage
  where applicable.

Tests reduce risk; they do not replace judgment about what is untested.

## Commits and releases

- Conventional Commits, signed. Do not push or publish unless explicitly
  requested.
- Update `README.md`, `SPEC.md`, and the skill in the same change as behavior.
- Docs or instruction-only commits (including this file) do not by themselves
  imply a release.
- Version bumps for release-bound changes: a feature, new option or tool, or
  performance change → minor; fixes or docs only → patch. Major only for a
  complete rewrite, a new architecture, or a fully new or incompatible public
  API; never for a single option removal, a rename, or a `!` by itself. Release
  CI publishes npm and creates the GitHub tag; npm processing can lag a few
  minutes.
