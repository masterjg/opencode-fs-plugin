# opencode-fs-plugin

<p align="center">
  <img src="assets/icon.webp" width="144" alt="opencode-fs-plugin icon">
</p>

A Linux-style filesystem, text, archive, process, system, and HTTP(S) toolkit
for OpenCode, exposed under the `fs` namespace. Call tools as
`tools.fs.<name>` in Code Mode or as direct `fs_<name>` tools when direct tools
are available. A maintained fork of
[`kiu345/opencode-fs-plugin`](https://github.com/kiu345/opencode-fs-plugin).

## Requirements

- Linux on x64 or arm64 with glibc 2.28 or newer.
- Node.js 22.22.2 or newer.
- Linux kernel 5.14 or newer with permission to supervise child processes for
  `fs.command` (for example `CAP_SYS_PTRACE` in Docker).
- `fs.command` runs only allowlisted executables, without a shell.

## Installation

Install from npm and add the plugin to OpenCode:

```bash
opencode plugin add opencode-fs-plugin
```

Or add it directly to `opencode.jsonc`:

```jsonc
{
  "plugins": ["opencode-fs-plugin"]
}
```

See [INSTALL.md](https://github.com/masterjg/opencode-fs-plugin/blob/main/INSTALL.md)
for the filesystem skill symlink and minimal setup steps.

## General behavior

- Every option is a named field; there are no positional arguments or `-`
  flags, and enum values are exact lowercase strings.
- Every tool except `fs.job` accepts `background?: bool` (see
  [Background jobs](#background-jobs)). Pipe-stage arguments do not accept
  `background`.
- Relative paths resolve against the active project root. External paths
  require `external_directory` permission.
- Path aliases are listed with the tools that accept them. Prefer the canonical
  field names.
- Normal tool failures are returned as `ERROR:` or `BLOCKED:` text; permission
  denials are thrown. Non-zero `fs.diff`/`fs.grep`/`fs.pgrep`/`fs.mountpoint`
  results are normal results, not tool failures.

## Tools

### Paths, metadata, and links

| Tool | What it does | Options |
|---|---|---|
| `fs.stat` | Show file or filesystem status, including mode, owner, size, timestamps, and mount details. Supports printf-style `format` tokens (`%n %N %s %F %a %A %f %u %U %g %G %d %D %i %h %b %B %o %m %r %x %X %y %Y %z %Z %w %W %t %T %C %L` and escapes). Requires `paths` or `path`. | `paths? str[]`, `path? str`, `follow? bool`, `format? str`, `terse? bool`, `filesystem? bool` |
| `fs.ls` | List directory contents, metadata, and sorted or classified names. | `paths? str[]` (default `["."]`), `path? str`, `all? bool`, `almostAll? bool`, `long? bool`, `human? bool`, `recursive? bool`, `directory? bool`, `inode? bool`, `classify? bool`, `size? bool`, `numericIds? bool`, `noGroup? bool`, `noOwner? bool`, `slash? bool`, `quote? bool`, `versionSort? bool`, `extensionSort? bool`, `fullTime? bool`, `timeStyle? enum(full-iso, long-iso, iso, locale)`, `hide? str[]`, `ignore? str[]`, `groupDirectoriesFirst? bool`, `sortBy? enum(name, size, time, none)`, `reverse? bool`, `onePerLine? bool` |
| `fs.file` | Detect file type from content magic and optionally print MIME type. | `paths str[]` (min 1), `mime? bool` |
| `fs.find` | Find paths by name, path pattern, type, metadata, ownership, size, time, links, or filesystem. `action: "delete"` or `"trash"` removes matches; `recursive: true` is required only for deleting/trashing matched directories, and the starting directory is never removed. `newerXY` uses `XY:path` (for example `mm:/tmp/ref`). | `paths? str[]` (default `["."]`), `path? str`, `name? str`, `iname? str`, `pathPattern? str`, `lname? str`, `ilname? str`, `regex? str`, `iregex? str`, `type? enum(f, d, l, p, s)`, `size? str`, `mtime? str`, `mmin? str`, `maxDepth? int` (min 0), `minDepth? int` (min 0), `empty? bool`, `perm? str`, `uid? int`, `gid? int`, `user? str`, `group? str`, `links? str`, `inum? int`, `samefile? str`, `fstype? str`, `newer? str`, `newerXY? str`, `printf? str`, `follow? bool`, `print0? bool`, `sort? bool` (default true), `action? enum(print, delete, trash)`, `recursive? bool` |
| `fs.du` | Report allocated disk usage. `maxDepth` limits printed rows without changing totals. Use `fs.stat %s` for apparent bytes. Symlink roots are not traversed unless `follow` is true. | `paths? str[]` (default `["."]`), `summarize? bool`, `all? bool`, `human? bool`, `total? bool`, `maxDepth? int` (min 0), `follow? bool`, `oneFileSystem? bool` |
| `fs.df` | Report filesystem space or inode usage. With `all: true` and no explicit `paths`, lists every mounted filesystem including pseudo filesystems. | `paths? str[]` (default `["."]`), `human? bool`, `inodes? bool`, `printType? bool`, `all? bool` |
| `fs.findmnt` | List mounted filesystems, optionally filtered by paths or filesystem type. | `paths? str[]`, `fsType? str`, `noHeader? bool` |
| `fs.mountpoint` | Check whether each path is a mount point. Returns exit code 1 when a path is not a mount point. | `paths str[]` (min 1), `quiet? bool` |
| `fs.readlink` | Print symlink targets or canonical paths. Modes: `raw` (default), `canonical` (`-f`), `existing` (`-e`), `missing` (`-m`). | `paths str[]` (min 1), `mode? enum(raw, canonical, existing, missing)`, `noNewline? bool` |
| `fs.sync` | Flush file data and metadata (`fsync`) for files or directories. | `paths? str[]` (default `["."]`) |

### Files, directories, permissions, and times

| Tool | What it does | Options |
|---|---|---|
| `fs.cp` | Copy files or directories. Directory sources need `recursive` or `archive`; `archive` implies recursive, preserve, and keep symlinks. Multiple sources need an existing directory destination. | `sources? str[]`, `source? str`, `destination str`, `recursive? bool`, `archive? bool`, `force? bool`, `noClobber? bool`, `update? bool`, `preserve? bool`, `dereference? bool` (default true), `verbose? bool` |
| `fs.mv` | Move or rename files or directories. Multiple sources need an existing directory destination. | `sources? str[]`, `source? str`, `destination str`, `force? bool`, `noClobber? bool`, `update? bool`, `verbose? bool` |
| `fs.ln` | Create hard links, or symbolic links with `symbolic: true`. | `sources? str[]`, `source? str`, `destination str`, `symbolic? bool`, `force? bool`, `noDereference? bool`, `relative? bool`, `verbose? bool` |
| `fs.mkdir` | Create directories. Use `path` or `paths`, not both. An existing directory is an error unless `parents: true`. | `path? str`, `paths? str[]` (min 1), `parents? bool` (default false), `mode? str`, `verbose? bool` |
| `fs.mktemp` | Create a temporary file or directory and print its path. The template must end with at least three `X`; `suffix` is one path component; an explicit `tmpdir` must already exist. | `template? str` (default `tmp.XXXXXXXXXX`), `directory? bool`, `tmpdir? str`, `suffix? str` |
| `fs.rm` | Remove files or directories permanently. Directories need `recursive` (or `dir` for empty directories). | `paths str[]` (min 1), `recursive? bool`, `force? bool`, `dir? bool`, `verbose? bool` |
| `fs.rmdir` | Remove empty directories. | `paths str[]` (min 1), `parents? bool`, `ignoreNonEmpty? bool`, `verbose? bool` |
| `fs.trash` | Move paths to the XDG home trash. Refuses cross-device moves. | `paths str[]` (min 1), `force? bool` |
| `fs.chmod` | Change file modes with octal (`755`) or symbolic (`u=rwx,go=rx`) syntax. `mode` or `reference` is required. `noDereference` leaves symlinks unchanged; `silent` suppresses per-path errors. | `paths str[]` (min 1), `mode? str`, `reference? str`, `recursive? bool`, `noDereference? bool`, `verbose? bool`, `changes? bool`, `silent? bool` |
| `fs.chown` | Change file ownership by name or numeric ID. `user`/`uid` are mutually exclusive, as are `group`/`gid`; at least one user or group is required. | `paths str[]` (min 1), `user? str`, `uid? int` (min 0), `group? str`, `gid? int` (min 0), `recursive? bool`, `noDereference? bool` |
| `fs.touch` | Create files or update access/modification times. `date` is parsed date text or `@epoch`; `timestamp` accepts GNU `[[CC]YY]MMDDhhmm[.ss]`; `reference` copies times from another file. | `paths str[]` (min 1), `accessOnly? bool`, `modifyOnly? bool`, `noCreate? bool`, `date? str`, `timestamp? str`, `reference? str`, `noDereference? bool` |
| `fs.truncate` | Set file size. `size` or `reference` is required. `size` accepts values such as `10M` or relative `+1K`/`-1K`; `noDereference` leaves symlinks unchanged. | `paths str[]` (min 1), `size? str`, `reference? str`, `noCreate? bool`, `noDereference? bool` |

### Text processing

| Tool | What it does | Options |
|---|---|---|
| `fs.cat` | Print file contents or pipe stdin with optional line numbering, tab, and control-character formatting. | `paths? str[]`, `path? str`, `number? bool`, `numberNonBlank? bool`, `squeezeBlank? bool`, `showEnds? bool`, `showTabs? bool`, `showNonPrinting? bool` |
| `fs.head` | Print the beginning of files or stdin. `lines` and `bytes` are mutually exclusive; `skip` applies to lines only. | `paths? str[]`, `lines? int` (min 1, default 10), `skip? int` (min 0, default 0), `bytes? int` (min 1), `quiet? bool`, `verbose? bool` |
| `fs.tail` | Print the end of files or stdin, or follow a single file with bounded timeout and size. `lines` and `bytes` are mutually exclusive. | `paths? str[]`, `lines? int` (min 1, default 10), `bytes? int` (min 1), `fromStart? bool`, `quiet? bool`, `verbose? bool`, `follow? bool`, `timeoutMs? int` (100–600000, default 10000), `intervalMs? int` (50–10000, default 250), `maxBytes? int` (min 1, default 1048576) |
| `fs.nl` | Number lines, optionally including blank lines, with configurable start, width, and separator. | `paths? str[]`, `all? bool`, `start? int` (min 1, default 1), `width? int` (1–20, default 6), `separator? str` (default tab) |
| `fs.tac` | Reverse line order. | `paths? str[]` |
| `fs.rev` | Reverse characters in each line. | `paths? str[]` |
| `fs.fold` | Wrap lines at a width, optionally breaking at spaces. | `paths? str[]`, `width? int` (1–10000, default 80), `spaces? bool` |
| `fs.cut` | Select fields, characters, or bytes from each line. Provide exactly one of `fields`, `characters`, or `bytes`. | `paths? str[]`, `fields? str`, `characters? str`, `bytes? str`, `delimiter? str` (default tab), `outputDelimiter? str`, `complement? bool`, `onlyDelimited? bool` |
| `fs.paste` | Merge lines from multiple files. | `paths? str[]`, `delimiters? str` (default tab), `serial? bool` |
| `fs.comm` | Compare two sorted files, optionally suppressing columns and changing the output delimiter. | `left str`, `right str`, `suppress1? bool`, `suppress2? bool`, `suppress3? bool`, `outputDelimiter? str` (default tab) |
| `fs.tr` | Translate, delete, or squeeze characters with ranges and character classes. `set2` is required unless deleting or squeezing. | `paths? str[]`, `set1 str`, `set2? str`, `delete? bool`, `squeeze? bool`, `complement? bool` |
| `fs.sed` | Apply `s/pattern/replacement/flags` substitutions. Flags are `g`, `i`, and `p`; `extendedRegexp: false` uses POSIX basic regular expressions, `true` uses extended expressions. `inPlace` requires `paths`. | `script? str`, `expression? str`, `expressions? str[]`, `paths? str[]`, `path? str`, `inPlace? bool`, `extendedRegexp? bool`, `quiet? bool` |
| `fs.sort` | Sort lines with numeric, human, version, unique, check, key, and field options. `keys` use GNU `-k` syntax (for example `2,2n`). | `paths? str[]`, `numeric? bool`, `generalNumeric? bool`, `humanNumeric? bool`, `version? bool`, `reverse? bool`, `unique? bool`, `ignoreCase? bool`, `dictionary? bool`, `ignoreNonPrinting? bool`, `ignoreLeadingBlanks? bool`, `stable? bool`, `check? bool`, `checkQuiet? bool`, `zeroTerminated? bool`, `keys? str[]`, `field? int` (min 1), `separator? str` |
| `fs.uniq` | Filter adjacent duplicate or unique lines. Sort first for global uniqueness. | `paths? str[]`, `count? bool`, `repeated? bool`, `uniqueOnly? bool`, `ignoreCase? bool`, `skipFields? int` (min 0), `skipChars? int` (min 0) |
| `fs.shuf` | Randomize line order, optionally printing only a leading count. | `paths? str[]`, `headCount? int` (min 1), `zeroTerminated? bool` |
| `fs.wc` | Count lines, words, bytes, or characters, or report maximum line length. | `paths? str[]`, `lines? bool`, `words? bool`, `bytes? bool`, `chars? bool`, `maxLineLength? bool` |
| `fs.grep` | Search text or files with optional regex, fixed-string, line, word, context, count, and filename options. Directory paths need `recursive: true`; no matches returns exit code 1. | `pattern str`, `paths? str[]`, `path? str`, `recursive? bool`, `include? str[]`, `exclude? str[]`, `ignoreCase? bool`, `invert? bool`, `lineNumbers? bool`, `withFilename? bool`, `noFilename? bool`, `filesWithMatches? bool`, `filesWithoutMatch? bool`, `count? bool`, `onlyMatching? bool`, `word? bool`, `line? bool`, `fixed? bool`, `extended? bool`, `context? int` (min 0), `before? int` (min 0), `after? int` (min 0), `maxCount? int` (min 1), `limit? int` (min 1), `noMessages? bool` |
| `fs.tee` | Write stdin or `content` to files and pass it through. Needs `paths`, `content`, or stdin. | `paths? str[]`, `path? str`, `append? bool`, `content? str` |
| `fs.strings` | Extract printable ASCII strings from files or stdin. | `paths? str[]`, `minLength? int` (1–255, default 4) |
| `fs.base64` | Encode or decode base64 text, with optional wrapping and garbage tolerance when decoding. `wrap: 0` disables wrapping. | `paths? str[]`, `decode? bool`, `wrap? int` (0–4096, default 76), `ignoreGarbage? bool` |
| `fs.od` | Display a hex and ASCII dump with offset, length, and width. | `paths? str[]`, `offset? int` (min 0, default 0), `length? int` (min 1), `width? int` (1–64, default 16) |
| `fs.split` | Split input into chunks by lines or bytes. Exactly one of `lines` or `bytes` is required. | `input? str`, `prefix? str` (default `x`), `lines? int` (min 1), `bytes? int` (min 1), `suffixLength? int` (1–16, default 2), `numeric? bool`, `additionalSuffix? str` |
| `fs.dd` | Copy bytes with configurable block size, count, skip, and seek. Needs `input` or stdin; omit `output` to write stdout. | `input? str`, `output? str`, `blockSize? int` (1–16777216, default 512), `count? int` (min 1), `skip? int` (min 0), `seek? int` (min 0), `status? bool` |
| `fs.diff` | Compare files or directories in unified or brief form. Returns exit code 1 when inputs differ. Directory comparison can recurse and ignore whitespace or case. | `left str`, `right str`, `unified? int` (min 0, default 3), `brief? bool`, `recursive? bool`, `ignoreWhitespace? bool`, `ignoreCase? bool`, `exclude? str[]` |

### Archives and hashing

| Tool | What it does | Options |
|---|---|---|
| `fs.tar` | Create, extract, or list tar archives, optionally with gzip. Create needs `paths`, `input`, or stdin; gzip is inferred from `.gz`/`.tgz`. | `mode enum(create, extract, list)`, `archive str`, `paths? str[]`, `directory? str`, `gzip? bool`, `stripComponents? int` (min 0), `exclude? str[]`, `verbose? bool`, `input? str`, `member? str` |
| `fs.zip` | Create, extract, or list ZIP archives. | `mode enum(create, extract, list)`, `archive str`, `paths? str[]`, `directory? str`, `level? int` (0–9), `input? str`, `member? str` |
| `fs.unzip` | Extract or list ZIP archives. `mode` defaults to `extract`. | `archive str`, `mode? enum(extract, list)`, `directory? str`, `overwrite? bool`, `noOverwrite? bool` |
| `fs.cpio` | Create, extract, or list newc cpio archives. Create needs `paths`, `input`, or stdin. | `mode enum(create, list, extract)`, `archive str`, `paths? str[]`, `directory? str`, `members? str[]`, `input? str`, `member? str`, `verbose? bool` |
| `fs.ar` | Create, extract, or list ar archives. Create needs `paths`; GNU short names support up to 16 bytes. | `mode enum(create, list, extract)`, `archive str`, `paths? str[]`, `directory? str`, `members? str[]` |
| `fs.gzip` | Gzip-compress files. In file mode, writes `<name>.gz` and removes the source unless `keep`. | `paths? str[]`, `keep? bool`, `force? bool`, `stdout? bool`, `level? int` (0–9, default 6) |
| `fs.gunzip` | Decompress gzip files. Input must end with `suffix`; removes the source unless `keep`. | `paths? str[]`, `keep? bool`, `force? bool`, `stdout? bool`, `suffix? str` (default `.gz`) |
| `fs.hash` | Hash files or stdin with md5, sha1, sha256, or sha512; `algorithm` defaults to `sha256`. Canonical file field is `files`; `paths` and `path` are aliases. Omit files to hash stdin. | `files? str[]`, `paths? str[]`, `path? str`, `algorithm? enum(md5, sha1, sha256, sha512)`, `tag? bool` |

### Processes, system, and network

| Tool | What it does | Options |
|---|---|---|
| `fs.ps` | List processes with optional filtering, sorting, limits, JSON output, or no header. `command` is a regular expression. | `pids? int[]` (min 1), `user? str`, `command? str`, `sortBy? enum(pid, rss, start)`, `limit? int` (min 1), `noHeader? bool`, `format? enum(table, json)` |
| `fs.pgrep` | Find processes by pattern. Returns exit code 1 when nothing matches. `delimiter` defaults to newline. | `pattern str`, `full? bool`, `ignoreCase? bool`, `user? str`, `newest? bool`, `oldest? bool`, `count? bool`, `delimiter? str` |
| `fs.kill` | Send a signal to processes by PID. PIDs 0 and 1 and process groups are rejected; `dryRun` previews. `signal` defaults to `TERM`. | `pids int[]` (min 2), `signal? enum(HUP, INT, QUIT, KILL, TERM, USR1, USR2, STOP, CONT, CHLD)`, `dryRun? bool` |
| `fs.id` | Print user, group, or supplemental group identity. | `only? enum(user, group, groups)` |
| `fs.uname` | Print kernel, hostname, release, version, or machine information. | `kernel? bool`, `nodename? bool`, `release? bool`, `version? bool`, `machine? bool` |
| `fs.uptime` | Print system uptime and optional load averages. | `pretty? bool`, `loadAverage? bool` |
| `fs.date` | Format the current date or a supplied date. `value` accepts parsed date text or `@epoch`; `format` defaults to `iso`. | `value? str`, `utc? bool`, `format? enum(iso, unix, rfc, date)` |
| `fs.curl` | Make HTTP(S) requests. Supports methods, headers, body, JSON, file download, checksum validation, size limits, timeouts, error handling, and redirects. `body` and `json` are mutually exclusive; checksums use `md5:`, `sha1:`, `sha256:`, or `sha512:` prefixed hex, or bare SHA-256 hex. | `url str`, `method? enum(GET, POST, PUT, PATCH, DELETE, HEAD)`, `headers? obj`, `body? str`, `json? any`, `output? str`, `checksum? str`, `maxBytes? int` (min 1), `timeoutMs? int` (100–600000, default 30000), `failOnError? bool` (default true), `followRedirects? bool` (default true), `maxRedirects? int` (0–20, default 10) |

### Commands, pipes, and jobs

| Tool | What it does | Options |
|---|---|---|
| `fs.command` | Run one allowlisted executable without a shell. `command` is a bare executable name; `args` are literal argv; `cwd` defaults to the project root; `timeoutMs` defaults to 120000; `envVars` overlays configured environment values for this call. | `command str`, `args? str[]`, `cwd? str`, `stdin? str`, `timeoutMs? int` (100–600000, default 120000), `envVars? obj` |
| `fs.pipe` | Run registered `fs` tools sequentially as a byte pipeline. Stage names are short (`cat`, not `fs.cat`); `output` and `append` act as a final `tee`. | `stages` 1–50 × `{ tool str, args? obj }`, `input? str`, `output? str`, `append? bool` |
| `fs.job` | Inspect, wait for, cancel, or list background jobs. Needs `id` or `list`; `list` cannot combine with `id`/`wait`/`cancel`, and `cancel` and `wait` are mutually exclusive. | `id? str`, `wait? bool`, `cancel? bool`, `list? bool`, `timeoutMs? int` (1–600000, default 600000) |

### Using `fs.pipe`

`fs.pipe` passes sequential buffers between registered tools. The first stage
must be a source or receive `input`. Available stages:

- **Sources:** `base64`, `cat`, `curl`, `fold`, `nl`, `od`, `paste`, `rev`,
  `shuf`, `strings`, `tac`
- **Filters:** `command`, `cut`, `dd`, `grep`, `gzip`, `gunzip`, `head`, `sed`,
  `sort`, `tail`, `tee`, `tr`, `uniq`
- **Sinks:** `cpio`, `hash`, `tar`, `wc`, `zip`

```js
await tools.fs.pipe({
  stages: [
    { tool: "cat", args: { paths: ["app.log"] } },
    { tool: "grep", args: { pattern: "ERROR", lineNumbers: true } },
    { tool: "sort", args: { unique: true } },
  ],
  output: "errors.txt",
})
```

Use `maxBytes` for large HTTP responses; prefer `fs.curl({ output })` for large
downloads. A stage with no stdout produces an empty buffer and writes an empty
output file. There is no shell, redirection, nested pipe, or arbitrary
`find -exec`. `fs.pipe` is sequential; use `Promise.all` or multi-path calls
for independent work.

### Using `fs.command`

`fs.command` runs one allowlisted executable without a shell. Deny `*` for
`fs_command` and allow only the bare executable names you trust:

```jsonc
{
  "permissions": [
    { "action": "fs_command", "resource": "*", "effect": "deny" },
    { "action": "fs_command", "resource": "npm", "effect": "allow" },
    { "action": "fs_command", "resource": "uv", "effect": "allow" }
  ]
}
```

Plugin options configure command lookup and default environments. Per-call
`envVars` overlays them for one invocation only.

| Option | Scope | Behavior |
|---|---|---|
| `commandPaths: string[]` | Executable lookup and child `PATH` | Absolute existing directories prepended to lookup and `PATH`. Entries are canonicalized, deduplicated, and cannot be the filesystem root or project root/inside it. Each entry grants read and execute access for its directory tree, never write. Prefer narrow trusted directories. |
| `commandEnvVars: Record<string, string>` | Every `fs.command` child | Fixed environment entries. Names must match `[A-Za-z_][A-Za-z0-9_]*`; values must be strings without NUL bytes. `PATH` and `TMPDIR` are refused. Empty strings are preserved. |
| `commandEnvFiles: string[]` | Every `fs.command` child | Ordered `.env` files read on each command call; later files override earlier files. Relative paths resolve from the project root. Files are limited to 1 MiB and use strict `.env` syntax; `PATH` and `TMPDIR` are refused. Invalid or unreadable files fail the call. |
| `envVars: Record<string, string>` (per call) | One command call | Shallow overlay with the same name/value validation; same-named values replace configured or file-derived values. `PATH` and `TMPDIR` are refused. |

Precedence is `commandEnvVars`, then `commandEnvFiles` in listed order, then
per-call `envVars`. OpenCode's `{env:NAME}` substitution is applied by OpenCode
before plugin setup; the plugin itself performs no variable expansion.

`.env` files are strict data, never shell source: UTF-8 with LF or CRLF, optional
leading BOM, blank lines and `#` comments, optional `export ` text, `KEY=VALUE`,
single-quoted literal values, and double-quoted values supporting `\n`, `\r`,
`\t`, `\\`, and `\"` only. No interpolation, command substitution, or execution
occurs. A line without `=`, invalid names, unterminated quotes, unsupported
escapes, NUL bytes, invalid UTF-8, or files over 1 MiB fail closed.

Keep `.env` files outside writable workspaces when they contain credentials:
file-derived environment values persist into later commands and background jobs,
and a writable file can inject variables such as `NODE_OPTIONS` or `LD_PRELOAD`.

`command` output is returned as JSON with `exitCode`, `stdout`, `stderr`,
`violations`, `network`, `networkMode`, `networkHosts`, `externalPaths`, and
`networkReason` when networking is disabled. Non-zero exit codes are normal
results. Pipe stages receive raw stdout. Use `stdin` only outside pipes.

Network egress is permissioned with `fs_command_network` using only the
canonical host or IP literal; there is no direct-IP fallback. Loopback, private,
and unique-local literals and `localhost` can be decided explicitly, while names
resolving to local/cloud-metadata addresses are refused. When networking cannot
be used, a command retries with networking disabled and reports
`networkMode: "disabled"` plus `networkReason`. `fs_command` runs only with a
per-session proxy; unsupported protocols such as arbitrary non-DNS UDP/QUIC may
fail or fall back to TCP.

### Background jobs

Every tool except `fs.job` accepts `background: true`. The call returns
immediately with a job id and status-file path:

```js
const started = JSON.parse(
  await tools.fs.cp({
    sources: ["large-tree"],
    destination: "backup",
    recursive: true,
    background: true,
  }),
)
```

Wait for completion with `fs.job` or inspect/cancel/list later:

```js
await tools.fs.job({ id: started.jobId, wait: true, timeoutMs: 600000 })
await tools.fs.job({ id: started.jobId })
await tools.fs.job({ id: started.jobId, cancel: true })
await tools.fs.job({ list: true })
```

Jobs are process-local and lost on an OpenCode restart. The default status-file
directory is `/tmp/opencode/fs-jobs/<server-pid>/`; configure `jobDir` to move
it. At most 8 jobs run at once and up to 64 are retained; finished jobs are
cleaned after one hour. Jobs are visible only to the session that started them.
Permission prompts can appear after a background call returns, and a denied
permission fails the job. Results stay in memory and are capped at 1 MiB per
result; longer text is truncated with a `[truncated]` marker, and oversized
binary results become empty content.

### Plugin options

| Option | Type | Description |
|---|---|---|
| `commandPaths` | `string[]` | Trusted absolute directories prepended to executable lookup and child `PATH`, as described above. |
| `commandEnvVars` | `Record<string, string>` | Fixed environment entries added to every `fs.command` child. |
| `commandEnvFiles` | `string[]` | Ordered `.env` files read on each `fs.command` call. |
| `concurrency` | `number` | Maximum parallel I/O operations. Defaults to available CPU parallelism; `OPENCODE_FS_CONCURRENCY` supplies a fallback, and this option wins. |
| `jobDir` | `string` | Directory for background-job status files. Defaults to `/tmp/opencode/fs-jobs/<server-pid>/`. |

## Permissions

Each tool asserts an action named `fs_<tool>` except `fs.curl`, which reuses
OpenCode's `webfetch` action with the requested URL as the resource. External
paths require `external_directory` on their canonical boundary. `fs.pipe`
stages assert their own tool permissions.

`fs.command` uses `fs_command` for executable names and `fs_command_network`
for each network host or IP. With no matching rule, OpenCode's base allow applies;
deny `*` and explicitly allow trusted entries when you want a closed set:

```jsonc
{
  "permissions": [
    { "action": "fs_command", "resource": "*", "effect": "deny" },
    { "action": "fs_command", "resource": "npm", "effect": "allow" },
    { "action": "fs_command", "resource": "uv", "effect": "allow" },
    { "action": "external_directory", "resource": "$HOME/.npm/**", "effect": "ask" },
    { "action": "fs_command_network", "resource": "*", "effect": "deny" },
    { "action": "fs_command_network", "resource": "registry.npmjs.org", "effect": "allow" }
  ]
}
```

`fs.curl` shares the `webfetch` rule set:

```jsonc
{
  "permissions": [
    { "action": "webfetch", "resource": "*", "effect": "deny" },
    { "action": "webfetch", "resource": "https://api.github.com/*", "effect": "allow" }
  ]
}
```

Redirects re-assert the `webfetch` permission for each hop. Wildcards such as
`fs_*` can deny or allow tool groups. To direct agents away from the built-in
shell toward this toolkit, deny `shell` globally or for selected agents.

## Safety

- Destructive operations refuse the sandbox root, its ancestors, `/`, `$HOME`,
  and core system directories.
- Paths are resolved to their canonical targets before permissions are checked,
  so a symlink escaping the project asks `external_directory` for the real
  location. Removing or renaming a link stays internal.
- `cp` follows a top-level destination symlink but refuses writing through
  existing nested symlinks; `mv` refuses moving a directory into itself and
  refuses destination symlinks in cross-device fallbacks. `chown` refuses the
  sandbox root and system directories and skips traversal symlinks.
- Archive extraction plans and permission-checks every target before writing,
  rejects absolute/traversing paths and unsafe symlink targets, and applies
  umask with setuid/setgid stripped. Archive creation and extraction buffer
  entire archives in memory, so large archives can use substantial memory.
- `tar`/`zip` store files, directories, and symlinks only (no hard links,
  devices, ACLs, or xattrs). `fs.split` checks suffix capacity before writing.
- `fs.curl` accepts only HTTP(S), verifies TLS, and rechecks permissions on every
  redirect. Cross-origin redirects are refused unless they are bodyless
  `GET`/`HEAD` requests with safe caller headers; credentials, custom headers,
  bodies, and embedded URL credentials are refused rather than stripped.
  HTTPS-to-HTTP redirects are always refused.
- `fs.rm` is permanent. `fs.trash` uses the XDG home trash and refuses
  cross-device moves instead of copying.
- The sandbox is a guardrail, not a kernel security boundary. Parent-directory
  and hard-link races, partial writes, and failed or interrupted operations can
  still leave partial output.

## License

EPL-2.0.
