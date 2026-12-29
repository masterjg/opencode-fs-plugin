# Compatibility specification

This fork targets Linux only (the package declares `os: ["linux"]`, x64/arm64,
glibc 2.28+) and requires Node.js >=22.22.2. `fs.command`'s procage path
decider requires Linux 5.14+ with permission to supervise child processes.
Tool names follow native commands; option
fields follow the native long options. The model-facing tools are grouped under
the `fs` namespace (`tools.fs.cp`, direct `fs_cp`).

Aliases are accepted only where noted: `path` for one `paths` element (`stat`,
`ls`, `cat`, `find`, `tee`, `grep`, `sed`), `source` for `sources` (`cp`, `mv`,
`ln`), `expression` for `expressions` (`sed`), and `limit` for `maxCount`
(`grep`). `mkdir` accepts `paths` beside `path`, and `hash` accepts
`paths`/`path` beside `files`; the canonical names remain preferred.

## Principles

- Every tool is async and uses `fs/promises`; no synchronous filesystem calls.
- Independent I/O runs with bounded parallelism. The limit defaults to
  `os.availableParallelism()` and can be set with the plugin `concurrency`
  option or `OPENCODE_FS_CONCURRENCY`.
- Parallel paths: `cp`/`mv` trees, `hash`, `gzip`/`gunzip`, `grep` reads,
  `find`/`du`/`grep -r`/`chmod -R` traversal, `diff -r`, and `ls` formatting.
- CPU-bound JS (`sort`, `sed`, text diffing) stays single-threaded; worker
  threads are a deliberate gap.
- Every mutating tool asserts `fs_<tool>` permission before touching the disk.
- External targets require `external_directory` first.
- Output is native-style text plus structured metadata; errors are `ERROR:` or
  `BLOCKED:` with a stable code.
- Unsupported options fail with `unsupported` rather than being ignored.
- No tool invokes a shell or `child_process`.

## Background jobs

- Every tool accepts `background: true`; it returns a job id and an atomic
  status-file path instead of waiting.
- `fs.job` exposes `status`, `wait`, `cancel`, and `list`. Access is scoped to
  the originating session; another session's id is reported as `not-found`.
  Cancelling a running job marks it `cancelled` immediately and aborts its
  signal.
- Jobs are process-local and are lost on server restart. Status files live under
  `/tmp/opencode/fs-jobs/<server-pid>/`; finished jobs are cleaned after one hour.
- The caps are global to one plugin instance (one server), not per session. At
  most eight jobs run concurrently. Excess starts fail with `busy`.
- Up to 64 jobs are retained: admitting a new job evicts the oldest finished one
  and deletes its status file; if no finished job is available to evict, the
  start fails with `busy`.
- A background start or `fs.job` call requires a non-empty host session id and
  fails with `invalid` otherwise.
- The `jobDir` path is validated component by component: an existing symlink, a
  non-directory component, or the filesystem root is refused; missing components
  are created `0700` and the final directory is `0700`. This is deliberately
  fail-closed: a benign path through a host symlink such as `/home` is rejected,
  while the default `/tmp/opencode/fs-jobs/<pid>` path is unaffected. A
  component swapped after validation remains a TOCTOU gap. Each status file is
  `0600` and holds only id, tool, state, timing, and `hasResult`; it omits the
  result, the raw error, and the absolute status path.
- Results stay in memory and are returned by `fs.job`, capped at 1 MiB each.
  Longer text is truncated with `[truncated]` and
  `truncated`/`originalBytes` metadata; an oversized base64/binary result
  becomes empty content. Retaining 64 such results can hold roughly 64 MiB in
  the server process until eviction. Permission checks still apply to
  background work.

## Paths and links

- A path is resolved to its canonical target before the permission resource is
  derived, so a link that leaves the project asserts its real boundary.
  Single-file output tools open the resolved final component with `O_NOFOLLOW`;
  a link swapped in after resolution fails with a stable error instead of being
  followed. `cp` rejects an existing symlink at a nested entry but its final copy
  call is not no-follow.
- Node has no `openat`, so a parent directory swapped between resolution and the
  syscall remains a TOCTOU gap. The sandbox is a guardrail, not a kernel
  boundary.
- `cp` follows a top-level destination symlink and gates its canonical target.
  A recursive copy refuses to write through an existing symlink at any entry
  (directory or file) and fails closed; an archived symlink replaces the
  destination link itself. Hard-link aliases of the source are rejected.
- `mv` falls back to copy-then-remove on EXDEV and first refuses a directory
  destination under the source. The fallback refuses a destination symlink and
  copies with `preserve`; the source is removed only after every entry was
  copied. No copied entry or a skipped `noClobber`/`update` destination raises
  `cross-device` and keeps the source, leaving a partial destination in place.
- `chown` refuses the sandbox root, its ancestors, `/`, `$HOME`, and core system
  directories before asserting permission or changing ownership. Recursive chown
  skips traversal symlinks. With `noDereference`, the parent chain resolves to
  its canonical directory while the final component is left as a link, so a
  parent symlink is gated at its real location and `lchown` changes a final
  symlink itself.

## Batch 1 tools

- `ps`, `pgrep`, and `kill` read `/proc` and use `process.kill`; no process can
  be started or wrapped, so `nohup`, `setsid`, and `timeout` are out of scope.
- `kill` rejects pid 0, pid 1, and negative process groups.
- `file` reads the first 1 KiB and detects ELF, images, archives, compression,
  SQLite, wasm, text, and generic data.
- `base64` encodes with optional wrapping and validates decoded input; decoded
  bytes may be binary and are base64-encoded again by the renderer.
- `od` is an xxd-style hex/ASCII dump with offset, length, and width.
- `strings` extracts printable ASCII runs.
- `id`, `uname`, `uptime`, `date`, `findmnt`, and `mountpoint` read OS data;
  `findmnt` parses `/proc/self/mountinfo`.
- `tac`, `rev`, `nl`, `paste`, `comm`, `split`, `shuf`, and `fold` cover text
  primitives that `pipe` could not express. `comm` expects sorted input.
  `split` takes 1-16 suffix characters; the chunk count must fit `26^n` with
  alphabetic suffixes or `10^n` with `numeric`, checked before any chunk file is
  written.
- `chown` uses `fs.chown`/`fs.lchown`, accepts names or ids, and walks
  recursively with the shared concurrency limit. `noDereference` uses `lchown`
  on the resolved parent plus the final component, so parent symlinks are
  canonicalized and a final symlink itself is changed.
- `sync` calls `fsync` per path; Node has no global sync syscall.
- `dd` supports `bs`, `count`, `skip`, `seek`, and `status`; it does not
  implement conversions or `iflag`/`oflag`.
- `cpio` reads and writes newc archives; the writer uses GNU 4-byte padding and
  the decoder also accepts the prior 3.x plugin padding. Strict decode rejects
  nonzero trailing data and concatenated archives. `ar` uses GNU short names
  (max 16 bytes). Both reject traversal and unsafe member names. Create resolves
  archive-output writes through a no-follow final open; extraction plans and
  gates every member before writing. `cpio` writes 8-hex-digit fields and rejects
  values outside `0..0xffffffff`.

## HTTP requests

- `fs.curl` supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, and `HEAD`
  over `http:`/`https:` only; other schemes fail with `unsupported`.
- Requests are allowed by default. `fs.curl` asserts the built-in
  `webfetch` action with the requested URL as the resource; there is no separate
  `fs_curl` action. Every redirect hop re-asserts it for the new URL.
- Redirects are followed manually. 303 rewrites `POST` to a bodyless `GET`
  before the cross-origin policy; 301/302 rewrite `POST` to `GET` after the
  policy; 307/308 keep the method and body. The hop count is bounded by
  `maxRedirects`.
- A same-origin redirect keeps the request unchanged. A cross-origin redirect is
  refused unless it is a bodyless `GET`/`HEAD` and every caller header is in
  `accept`, `accept-language`, `cache-control`, `pragma`, `range`, or
  `user-agent`. Credentials, custom headers, other methods, a request body, and
  embedded URL credentials are refused rather than stripped. An HTTPS to HTTP
  redirect is always refused before the next request is sent.
- `output` streams the response to a temporary file in the target's containing
  directory, which is also the `external_directory` boundary, and renames it only
  after the body and checksum are complete.
- `checksum` accepts `<md5|sha1|sha256|sha512>:<hex>`; a bare digest means
  SHA-256. Mismatches fail with `checksum` and leave no partial file.
- `maxBytes` is enforced while reading, for buffered and downloaded bodies.
- Pipe use is a buffered source; whole bodies pass between stages.

## Process execution

- `fs.command` is the only tool that starts processes, through `procage`; it never
  uses `child_process`, `spawn`, or a shell.
- `command` must be a bare executable name. The executable allowlist is the
  `fs_command` permission: the tool asserts that action with the bare name as its
  resource. With no rule the base allow applies to every executable; a `*` deny
  plus name allows closes the set.
- The plugin option `commandPaths` accepts absolute existing directory paths.
  Each entry is canonicalized (a configuration symlink is trusted at its real
  target), deduplicated in configured order, and rejected if it is the
  filesystem root, the project root, or inside the project. A project rooted at
  `/` therefore has no eligible entry: every absolute directory is inside the
  workspace, so setup fails closed by design. Configured roots are
  prepended, in order, to executable resolution and to the child `PATH`; the
  existing PATH follows. Each root grants procage `read` and `exec` for its
  whole directory tree and never pre-grants `write`; a later write denial still
  goes through the normal `external_directory` prompt. No other filesystem root
  is granted implicitly; `commandPaths` is the only mechanism that adds read or
  exec roots. The existing exec rules also grant `exec` on the resolved binary's
  directory and its parent; this
  option adds no read or write there. The option is config-level only: there is
  no per-call path or arbitrary `env`/PATH field; the only invocation-level
  environment input is the validated `envVars` overlay below. It never adds
  names to the `fs_command` allowlist. Prepend only narrow, trusted directories:
  a broad ancestor such as `$HOME` or its parent grants broad read+exec, and
  prepending can shadow a same-named binary. An executable symlink inside a
  configured directory is resolved before execution under the same rules.
  Omitting or emptying the option leaves resolution, policy, and the child
  environment unchanged.
- The plugin option `commandEnvVars` is a closed object of POSIX-style
  environment variable names (`[A-Za-z_][A-Za-z0-9_]*`) to string values. Each
  entry is added to every `fs.command` child, including `fs.pipe` command stages
  and background jobs, and overrides a same-named value from procage's preset
  allowlist. Procage owns `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` and their
  lowercase forms when its per-run proxy is active, overwriting configured
  values. The plugin does not explicitly forward
  arbitrary caller `process.env` entries; procage's baseline allowlist still
  supplies its normal variables. Empty strings set the variable to the empty
  string; they do not unset or remove it. Values are literal: the plugin does no
  interpolation or implicit forwarding of unrelated host variables. OpenCode's
  own `{env:VARIABLE_NAME}` config substitution may apply before plugin setup,
  and an unset variable becomes the empty string. Non-string
  values, NUL bytes, invalid names, arrays or non-objects are rejected, and
  `PATH` and `TMPDIR` are refused
  because `commandPaths` owns lookup/PATH and the tool owns each child's private
  temp directory. Invalid configuration fails plugin setup.
- The plugin option `commandEnvFiles` is an ordered array of `.env` file paths.
  An absolute path is used as given; a relative path resolves against the
  sandbox/project root at setup. The option is trusted configuration and is not
  confined to the project: an absolute path, or a relative path using `..`, may
  name a file outside it. OpenCode's `{env:NAME}` substitution has
  already run, so a path receives the expanded text; an unset variable becomes
  the empty string, and an entry that is empty after substitution is rejected at
  setup as a non-empty-string violation. The plugin expands no `~`
  or `$HOME` and performs no substitution. Every file is read once per
  `fs.command` call, before the first spawn attempt; a networking-off fallback
  retry reuses that snapshot, so rotation applies without a reload. Existence is
  checked per call, not at setup, and identical resolved paths are read once,
  retaining the first configured index for diagnostics. The option list is
  trusted configuration, but file content is only as trustworthy as the file: a
  workspace-relative path can be modified by the model or a build step, and its
  values persist into every later command, so a writable file can inject names
  such as `NODE_OPTIONS` or `LD_PRELOAD`. Keep credentials in absolute paths
  outside the writable workspace. This is not a new per-command capability
  (per-call `envVars` already sets arbitrary names except `PATH` and `TMPDIR`),
  but persistence across calls is the distinct risk. Precedence is
  `commandEnvVars`, then the files in listed order (later overrides earlier),
  then per-call `envVars`. Entries use the `commandEnvVars` validator, including
  its name rule and its refusal of `PATH` and `TMPDIR`. The format is strict
  `.env` data, never shell source: UTF-8 with LF/CRLF, one optional leading BOM,
  blank and `#` comment lines, optional `export ` as plain text, `KEY=VALUE`
  with whitespace trimmed around the key and an unquoted value, an unquoted `#`
  comment only at the value start or after whitespace, literal single-quoted
  values (which cannot contain a single quote), double-quoted `\n`, `\r`, `\t`,
  `\\`, and `\"` escapes only, and the
  last duplicate key wins. Empty values are accepted. There is no interpolation
  or execution. Invalid names, NUL bytes, invalid UTF-8, unterminated quotes,
  text after a quoted value, unsupported escapes, a line without `=`, a file
  over 1 MiB, `PATH`, and `TMPDIR` fail closed. A missing, unreadable, or
  non-regular file also fails the call before executable resolution, temp
  directory creation, or spawn; the first configured file's error wins in list
  order, and an abort stops scheduling further reads. The resolved final
  component is opened
  no-follow and non-blocking, so a final symlink swapped in after resolution
  fails instead of being followed, and a directory, FIFO, or device is refused
  instead of read. A FIFO uses the same non-blocking open and regular-file
  check; no deterministic FIFO fixture exists in the test suite, while
  directories, a character device, and a Unix socket are covered. A configured
  symlink itself is followed at its real target.
  The read is bounded to 1 MiB + 1 byte, so a file that grows after the size
  check, or a pseudo-file that reports a zero size, cannot make the read
  unbounded. The host-side resolve/open/read is not governed by
  `fs.command.timeoutMs`, and an in-flight read is not cancelled by abort; a
  stalled remote or FUSE mount can stall the call. The cap bounds memory, not
  elapsed time. A hard link reads the regular file it names; only the configured path is
  opened. A parent-directory swap, or a replacement of the final regular file
  after resolution, remains a TOCTOU gap. The plugin applies no
  ownership or mode policy of its own; the OS read permission for the plugin's
  user decides. This is a host read outside the child sandbox: it adds no
  procage read rule and raises no `external_directory` prompt. Errors name the
  file index/path; parse errors add a line number, while read, size, and
  `PATH`/`TMPDIR` validation errors do not. Errors never include file content
  or entry values, and file-derived values are not added to result metadata.
- `fs.command` also accepts an optional per-invocation `envVars` object with the
  same shape, validation, and failure behavior. It is a shallow overlay on
  `commandEnvVars` and the file-derived entries: a same-named value wins, unspecified configured entries
  remain, and an empty string sets the variable to the empty string. It applies
  to direct calls, `fs.pipe` command stages, and background jobs. It never
  changes executable lookup or `PATH` and adds no filesystem or network
  permission. Invalid input fails the call before that command runs.
- `commandEnvVars` and `envVars` are config/caller-controlled trusted input and
  can change what the
  allowlisted executable and its descendants do. File-derived entries reach the
  child the same way once parsed, but their content may be writable by the model
  or build steps, so they are not equivalent config. The plugin does not
  automatically add any of these values to its own errors or result metadata,
  but the executable and its descendants can read them and may print or write
  them; stdout and stderr are returned normally. Treat every configured,
  file-derived, or per-call value as visible to that executable and its
  descendants.
- The policy is procage 0.17's `agent_workspace` preset (policy format version
  2): the project is read/write/exec. External paths are denied by default and
  there are no per-call grants.
- Network egress uses procage's per-run HTTP/SOCKS proxy via
  `Policy.withProxy([])` and a plugin `decide` callback. There is no direct
  route and no static procage host allowlist; procage asks the callback once per
  host, port, and run with `{ host, port, protocol, run }`. The host is
  canonicalized (lowercase, no trailing dot, A-labels, bare IPv6 literal).
- Only `flow.host` is asserted with `fs_command_network`; the port, protocol,
  URL, headers, and payload never reach the permission. The permission rules are
  the only network allowlist; there is no plugin option for it. Approved host
  strings are recorded in `networkHosts`, deduplicated in approval order.
- The cage passes `decideLocal: true`, so loopback, RFC 1918, and unique-local
  (ULA) literals and `localhost` are offered to the decider as well. Names
  resolving to local addresses and link-local or cloud-metadata addresses are
  refused without asking. `127.0.0.1` and `localhost` are distinct resources.
- **Migration from `fs_exec_network`:** replace every old rule with
  `fs_command_network` before upgrading. Old rules are ignored; an unlisted
  `fs_command_network` resource can fall back to the base allow unless another
  matching rule applies, so an old `fs_exec_network` `deny *` no longer closes
  egress.
- The decider fails closed: a false result, a permission rejection or exception,
  or no answer within 60 seconds denies the flow and closes the connection. No
  direct-route fallback exists.
- On Linux tier T1 procage routes proxy-unaware TCP through the same proxy and
  answers DNS locally with per-name IPv4 run addresses; decisions happen at
  connect with the real port, not at DNS lookup. On other supported targets
  programs must use the proxy variables procage sets (`HTTP_PROXY`,
  `HTTPS_PROXY`, `ALL_PROXY`, and lowercase forms). Procage owns those variables
  and overwrites caller values; the plugin does not forward external proxy
  variables.
- Egress supports IPv4 TCP (public and permitted local literals) and IPv6 TCP
  through the proxy. Procage 0.17 does not support arbitrary non-DNS UDP/QUIC
  transparent egress on T1 (UDP fails at once so HTTP/3 falls back to TCP),
  IPv6 `AAAA` answers for transparent T1 egress, or TLS/QUIC SNI or ECH
  inspection. DNS over TCP or DoH to a resolver is an ordinary connection
  decided by the resolver host or IP; later connections are decided by IP.
- Beyond procage's proxy variables and plugin-managed `TMPDIR` (and `PATH` when
  `commandPaths` is set), the only caller-supplied entries passed explicitly are
  the validated `commandEnvVars`, entries parsed from configured
  `commandEnvFiles`, and per-call `envVars`; arbitrary caller `process.env`
  entries are not. The preset's own allowlist still applies.
- When procage reports a `net-proxy` capability gap (for example Linux T2
  without `pidfd_getfd`) or otherwise cannot build the proxied policy, the run
  retries once with networking off (`net: "none"`), no proxy or resolver
  sockets, and reports `networkMode: "disabled"` plus `networkReason`. Other
  policy errors still fail as unsupported.
- Effective agent and session permission rules are read through the plugin host
  (`agent.get` with the session location and `session.get`). Concrete
  `external_directory` allow roots from `/path/*`, `/path/**`, or `*` become
  procage `read`, `write`, and `exec` subpath rules for existing canonical
  directories; mid-path wildcard allow rules become procage glob targets
  (whole-component OpenCode `*` becomes procage `**`; `?` remains one
  component byte). A later overlapping deny or ask rule invalidates an allow
  target. Non-canonical or symlinked roots, non-directories, and `ask` rules
  are not pre-granted. An allow-all `*` root adds `/` and accepts procage's
  `proc-other-processes` approximation on Linux T1 so the broad permission does
  not fail spawn.
- Procage's `decidePath` callback is always installed and pauses each
  ungranted open until the plugin asserts `external_directory` for the real
  path (directory boundaries use the directory itself; file and creation
  boundaries use its parent), letting OpenCode resolve combined allow/ask/deny
  rules. Only `allow` or an approved prompt permits the open; rejections,
  timeouts, and errors deny it. This covers opens only; execute, delete, rename,
  mkdir, and hard-link writes still require policy rules, and `decidePath`
  requires Linux 5.14 with child supervision.
- Procage records file refusals (`fileViolations`). Denied paths ask
  `external_directory` on their containing directory (or the nearest existing
  ancestor for a missing or redacted path) only when procage reports a
  structured **write** violation (`kind: "write"`; on Linux `operation` is the
  syscall). Read, exec, network, and unknown operations never add a write rule;
  without a write violation no path grant is inferred and access stays denied —
  pre-grant the path or configure a rule. Child stdout/stderr is never parsed
  for paths. Access handling is bounded to twelve attempts.
- If a path or socket stays blocked after approval, the result reports
  `violations` plus a `hint`; stderr containing EACCES/EPERM/EROFS marks
  `sandboxBlocked`. Results carry `network`, `networkMode` (`"proxy"` or
  `"disabled"`), `networkHosts`, `networkReason` when networking fell back off,
  and `externalPaths`.
- `args` are passed verbatim. `cwd` resolves inside the sandbox and asserts
  `external_directory` when it leaves the project; the action is `fs_command`.
- Timeout defaults to 120000 ms, capped at 600000. Procage ends the run and kills
  every process it started, including detached descendants; `timedOut: true`
  and exit code 124 are returned.
- Captured stdout/stderr are returned in full; the host's `tool_output` setting bounds what the model sees.
- Direct calls return JSON with `exitCode`, `stdout`, `stderr`, `violations`, and
  the sandbox decision. In `fs.pipe`, the stage returns raw stdout and composes as
  a source or filter.
- A non-zero exit is a normal result, not a tool error.
- `procage` 0.17 is lazy-loaded; if the host cannot load it, `fs.command` fails
  with `unsupported` while the other fs tools continue to work. Requires Linux
  x64/arm64, glibc 2.28+, and Node 22.12+ (this package requires Node 22.22.2+).
  On Linux T2 the proxy requires `pidfd_getfd`; without it networking falls back
  off. On kernels before Landlock ABI 6, signals are relaxed from
  self-and-children to same-user, as procage requires. All procage hard-deny
  classes are waived in the policy document so no hidden deny tier overrides
  authorization from `opencode.jsonc` (`fs_command`, `fs_command_network`,
  `external_directory`) and the sandbox rules built from it (including allowed
  external directory roots). This lets package tools update workspace files
  such as `.git/hooks` and avoids procage's 200,000-entry hard-deny walk limit
  on large workspaces such as a session rooted at `$HOME`.

## Deliberate gaps

These are not implemented:

- `xz`, `zstd`, `7z`, `rar`
- `awk`, full `sed` command language, arbitrary `find -exec`; `find action` covers
  delete/trash only
- `chgrp`, `chattr`, `rsync`
- ACL and xattr preservation in `cp -a`
- archive hard links, device nodes, and ACL/xattr metadata
- remaining GNU edge-flag parity for `ls`, `stat`, `sort`, `find`
- symlink-race-proof sandboxing
- unbounded `tail -f`; use bounded `follow` or the wait plugin
- archive extraction from arbitrary streams; create accepts text/stdin stream input
- cross-filesystem `trash`; use `rm` or a mount-trash helper
- curl protocols beyond HTTP(S), cookie jars, client certificates, proxies,
  multipart uploads, and resumable/range downloads
- true streaming through pipe stages; `curl` buffers unless `output` is set
- worker threads for CPU-bound stages (`sort`, `sed`, text diffing)
- parallel member reads inside a single `tar`/`zip` archive; member order is fixed
- process start beyond the permission-gated `command` tool; `nohup`, `setsid`, and
  `timeout` wrappers are unavailable
- ICMP `ping` (raw sockets) and `ip`/netlink configuration
- `rsync`, `scp`, and other transfer protocols; use the SSH MCP for remote work
- ACLs, xattrs, and `chattr`/`lsattr`
- `jq`/`yq`
- `7z`, `rar`, `xz`, `zstd`, and `bzip2`; batch 2 may add pure-JS or native deps
- `fallocate`, `mkfifo`, `mknod`, `flock`, and mount operations

## Format details

- `stat` supports `%n %N %s %F %a %A %f %u %U %g %G %d %D %i %h %b %B %o %m
  %r %x %X %y %Y %z %Z %w %W %t %T %C %L`, plus `\n`, `\t`, `\\` and `%%`.
  `%C` returns `?` because Node does not expose the SELinux file context.
  Format strings are emitted verbatim per target and concatenated; include
  `\n` for line breaks.
- `chmod` supports octal modes and symbolic `[ugoa]*[-+=][rwxXst]*` clauses.
  With `noDereference`, a symlink is left unchanged without error.
- `stat -f` renders filesystem type names and supports the standard `-f`
  tokens (`%n %i %l %t %T %b %f %a %s %S %c %d`).
- `df -T` prints filesystem type names; mount source and mount point come from
  `/proc/self/mountinfo`, falling back to the requested path and statfs magic.
- `diff` compares with `ignoreCase`/`ignoreWhitespace` line normalization while
  still emitting the original line text and correct no-newline markers. A
  non-recursive directory diff compares top-level files, reports missing entries,
  and prints `Common subdirectories` lines without marking those lines alone as
  differences.
- `touch -t` validates calendar days and clock ranges.
- `find -lname`/`-ilname` globs match across `/` in symlink targets.
- `du` does not traverse a symlink operand unless `follow` is set.
- `sort` deduplicates `unique` rows by the active primary key and value-mode
  comparison, not by exact byte equality.
- `mktemp` requires an existing explicit `tmpdir`; it does not create the
  directory.
- `tr` requires `set2` unless `delete` or `squeeze` is active.
- `chmod -f`/`silent` suppresses per-path errors, and `truncate --no-dereference`
  leaves a symlink unchanged.
- `find -size` accepts `c` (bytes), `w` (2-byte words), `b` (512-byte blocks),
  and binary `K`/`M`/`G`/... suffixes; `-mtime`/`-mmin` accept `+N` (older),
  `-N` (newer), and exact `N`. `newerXY` uses `XY:path`.
- `head skip` selects a line range: `skip: 19, lines: 21` is `sed -n '20,40p'`.
- `find action: "delete"|"trash"` reuses the `fs_rm`/`fs_trash` gates, removes
  deepest matches first, and never removes the starting directory itself.
- `sort -k` accepts field/character ranges with modifiers `bdfghiMnrV`.
- Archive create writes the output through its resolved target with a no-follow
  final open; an abort before the write leaves no archive file.
- `tar` and `cpio` create resolve relative `paths` under `directory`; an absolute
  source is named relative to `directory`, then the project, and otherwise by
  basename. A traversing source also falls back to its basename.
- Extraction plans every member before writing: each target is resolved in its
  canonical parent, an existing final symlink is refused, and one bulk
  permission check covers every target plus the extraction root. A denial
  therefore writes no archive members. A symlink member is refused over any
  existing destination; absolute names, `..`, and absolute or traversing link
  targets are rejected.
- Extracted file modes apply the process umask and strip setuid/setgid;
  directory modes also preserve the sticky bit. ZIP entries without a Unix mode
  default to `0644` files and `0755` directories before the umask.
  Directory modes are deduplicated by canonical target (last entry wins) and
  applied deepest-first. Ordinary file and directory mode changes use opened
  `O_NOFOLLOW` handles; an `EACCES` fallback for an unreadable existing
  directory uses a guarded pathname `chmod`, keeping a final-component TOCTOU
  race. Parent-directory races remain.
- A parent directory swapped after planning can still redirect a write, an
  existing hardlink at a destination is written through, and an OS error or
  abort can leave earlier members or a truncated file.
- Archive create and extraction buffer the whole archive in memory (extraction
  also buffers each member) and enforce no global archive-size cap; large
  archives can consume substantial memory.
- `tar`/`zip` store files, directories, and symlinks. Hard links, device nodes,
  and ACL/xattr metadata are not preserved.
- `pipe` passes raw bytes and only accepts registered pipeable stages; `tar` and
  `zip` are sink stages. Each stage asserts its own `fs_<tool>` action before it
  runs, so per-tool denial also applies inside a pipe. A stage that yields no
  stdout produces an empty buffer, so `output` still writes an empty file; the
  signal is checked before every stage and before the final write. It is
  sequential and not a batch primitive: independent
  calls fan out with `Promise.all` in `execute`.

## Coverage policy

`npm run code:test` enforces 100% on `src/**` and writes its reports under
`tmp/coverage/`. Tests run concurrently inside each file and the suite is
shuffled, so per-test state comes from the runtime in `test/setup-runtime.ts`
rather than `process.env`, module-level cleanup arrays or global stubs.
`/* v8 ignore next */` is used only
for OS-error branches that cannot be produced deterministically in the test
environment; those paths remain in the source and are still exercised by the
type checker and integration tests where possible.
