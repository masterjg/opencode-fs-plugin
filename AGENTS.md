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

## TypeScript standards

`npm run code:standards` runs `scripts/check-standards.mjs` through the
TypeScript compiler API. It is a separate gate from ESLint because these rules
need whole-file structure:

- Every local `const`/`let`, every function parameter and return, every
  callback, every class/instance field, and every module binding has an
  explicit type. TypeBox builder constants use their full `TObject`/`TArray`
  generic types so `Static<>` remains exact. The only syntax exception is a
  `for`/`for await` binding, which TypeScript does not allow annotating: its
  iterable is a typed identifier or a narrow `Iterable<T>`/`AsyncIterable<T>`
  assertion. An `as unknown as` bridge is rejected for a loop source; declare a
  typed local when a wider expression needs narrowing.
- TSDoc is required on every named function, class, method, and assigned
  arrow/function expression in `src`, `test` and `scripts`; anonymous callbacks
  are exempt. Tags use the TSDoc form (`@param name - description`, `@returns
  description`) with no `{Type}` annotations, because TypeScript carries the
  types. ESLint enforces `tsdoc/syntax` plus JSDoc presence, parameter names,
  alignment and indentation; there is no separate JSDoc type checker.
- Per-file budgets: 950 lines (test 2800), 30 named functions (test 30), summed
  function complexity 180 (test 210), 25 exports (test 12), 1 primary export
  (2 for `src/tools` only where a compressor/decompressor pair shares a
  module). Anonymous callbacks count toward complexity but not the named
  function budget. The Python reference is 200 lines, 10 functions, complexity
  40, 10 exports, 1 class; the larger caps fit the measured command
  implementations and security matrices without splitting either.
- A module's primary is an exported class, default export (including a default
  function), `ToolSpec`, or the single exported function carrying the
  `@primary` JSDoc tag. Exports through `export { ... }` clauses count after the
  local declaration is resolved; default aliases are primary. Supporting
  helpers/types/constants stay unmarked. Directory budgets: 20 TypeScript files
  except `src/tools` (65) and `test/e2e` (40).
- Nested function declarations are forbidden; use a named arrow/function
  expression or move the helper to the module.
- Imports stay above executable statements and follow external, `node:`, then
  relative order. Type-only imports use `import type`/inline `type`.
- Sync filesystem APIs are rejected by `n/no-sync` in `src` and a
  `*Sync`-selector in tests/scripts.
- Calls and collections with more than two arguments/items put each argument
  or item on its own line, indented exactly two spaces past the line that opens
  the list, with the closing delimiter at the opener's indentation. The checker
  reports the exact AST position.

Formatting, blank lines, trailing commas, spacing, and collection layout are
enforced by the ESLint rules in `eslint.config.js`. typescript-eslint runs
`strictTypeChecked` and `stylisticTypeChecked` over `src` with type information;
`test` and `scripts` use the same rules without type-aware checks, preserving
fast test iteration. Root config files (`eslint.config.js`,
`eslint.refurb.config.js`, `.config/vitest.config.ts`) are included in ESLint
with type information, `tsc`, knip, standards, jscpd and the refurb gate. The
knip configuration lives in `.config/knip.json`. Complexity above 7 is enforced per
function with no suppressions. jscpd scans the tree, excluding `.gitignore`
entries, and compares every TypeScript and JavaScript file at four lines and 20
tokens with `mode: "weak"`, import statements stripped, and
identifiers, literals and case normalized. `ignoreIdentifiers: true` is
consistent renaming, `ignoreLiterals` makes every string and number equal, and
`ignoreCase` compares tokens case-insensitively. It fails on any clone
(`exitCode: 1`). This goes beyond the eToro `arid` gate, which only ignores
comments, docstrings, imports and signatures: the normalization reports renamed
and structurally similar code, so the current tree shows 5387 clones and 81.03%
duplicated lines. `similarity: 0.75` adds whole-function near-miss pairs on top
of the token clones; `minNodes` stays at the default 20. `code:dry` is red until
the code is factored into shared helpers; fix the clones instead of lowering the
floor.

## Validation and self-review

CI (`.github/workflows/ci.yml`) runs Node 22, 24 and 26 on Ubuntu and is the
floor, not proof. Reproduce it locally before declaring complete:

```bash
npm ci
npm run code:all
```

`code:all` runs `code:lint`, `code:types`, `code:test`, `code:dead`,
`code:standards`, `code:build`, `code:security`,
`code:refurb`, `code:upgrade`, and `code:dry` last; `code:test` is the single
test gate and runs with the 100% coverage thresholds.
`code:dry` runs last so its current clone backlog does not hide the other
gates.
`code:build` is `npm pack --dry-run`, the truthful package check for a
source-exporting TypeScript package. `code:security` is
`npm audit --omit=dev --audit-level=info`, the production dependency audit at
every severity; dev-only advisories are checked on demand. `code:dead` runs
knip with `.config/knip.json` and `jscpd --dead-code` at `minConfidence: 0`:
knip checks entry exports as well, so mark intentional external entry points
with the `@public` JSDoc tag, and jscpd fails on any production-dead export,
including one only tests reference.
`code:refurb` runs the Unicorn modernization subset and fails on any violation.
`code:upgrade` is a non-mutating fixable-only check over the same config: it
fails when a source still has an auto-fixable modernization change without
writing it. Both gates remain in `code:all` even though `code:refurb` is a
superset.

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
