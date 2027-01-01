# opencode-fs-plugin

<p align="center">
  <img src="assets/icon.png" width="520" alt="OpenCode FS Plugin logo">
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

## Tools

Every tool is exposed as `tools.fs.<name>` or `fs_<name>`. See the
[filesystem skill](skills/filesystem/SKILL.md) for complete arguments and usage details.

| Tool | Area | Description |
|---|---|---|
| `fs.ar` | Archives & hashing | Create, extract, or list ar archives. |
| `fs.base64` | Text | Encode or decode base64 text, with optional wrapping and garbage tolerance when decoding. |
| `fs.cat` | Text | Print file contents or pipe stdin with optional line numbering, tab, and control-character formatting. |
| `fs.chmod` | Files & permissions | Change file modes with octal (`755`) or symbolic (`u=rwx,go=rx`) syntax. |
| `fs.chown` | Files & permissions | Change file ownership by name or numeric ID. |
| `fs.comm` | Text | Compare two sorted files, optionally suppressing columns and changing the output delimiter. |
| `fs.command` | Commands & jobs | Run one allowlisted executable without a shell. |
| `fs.cp` | Files & permissions | Copy files or directories. |
| `fs.cpio` | Archives & hashing | Create, extract, or list newc cpio archives. |
| `fs.curl` | System & network | Make HTTP(S) requests. |
| `fs.cut` | Text | Select fields, characters, or bytes from each line. |
| `fs.date` | System & network | Format the current date or a supplied date. |
| `fs.dd` | Text | Copy bytes with configurable block size, count, skip, and seek. |
| `fs.df` | Paths & metadata | Report filesystem space or inode usage. |
| `fs.diff` | Text | Compare files or directories in unified or brief form. |
| `fs.du` | Paths & metadata | Report allocated disk usage. |
| `fs.file` | Paths & metadata | Detect file type from content magic and optionally print MIME type. |
| `fs.find` | Paths & metadata | Find paths by name, path pattern, type, metadata, ownership, size, time, links, or filesystem. |
| `fs.findmnt` | Paths & metadata | List mounted filesystems, optionally filtered by paths or filesystem type. |
| `fs.fold` | Text | Wrap lines at a width, optionally breaking at spaces. |
| `fs.grep` | Text | Search text or files with optional regex, fixed-string, line, word, context, count, and filename options. |
| `fs.gunzip` | Archives & hashing | Decompress gzip files. |
| `fs.gzip` | Archives & hashing | Gzip-compress files. |
| `fs.hash` | Archives & hashing | Hash files or stdin with md5, sha1, sha256, or sha512; `algorithm` defaults to `sha256`. |
| `fs.head` | Text | Print the beginning of files or stdin. |
| `fs.id` | System & network | Print user, group, or supplemental group identity. |
| `fs.job` | Commands & jobs | Inspect, wait for, cancel, or list background jobs. |
| `fs.kill` | System & network | Send a signal to processes by PID. |
| `fs.ln` | Files & permissions | Create hard links, or symbolic links with `symbolic: true`. |
| `fs.ls` | Paths & metadata | List directory contents, metadata, and sorted or classified names. |
| `fs.mkdir` | Files & permissions | Create directories. |
| `fs.mktemp` | Files & permissions | Create a temporary file or directory and print its path. |
| `fs.mountpoint` | Paths & metadata | Check whether each path is a mount point. |
| `fs.mv` | Files & permissions | Move or rename files or directories. |
| `fs.nl` | Text | Number lines, optionally including blank lines, with configurable start, width, and separator. |
| `fs.od` | Text | Display a hex and ASCII dump with offset, length, and width. |
| `fs.paste` | Text | Merge lines from multiple files. |
| `fs.pgrep` | System & network | Find processes by pattern. |
| `fs.pipe` | Commands & jobs | Run registered `fs` tools sequentially as a byte pipeline. |
| `fs.ps` | System & network | List processes with optional filtering, sorting, limits, JSON output, or no header. |
| `fs.readlink` | Paths & metadata | Print symlink targets or canonical paths. |
| `fs.rev` | Text | Reverse characters in each line. |
| `fs.rm` | Files & permissions | Remove files or directories permanently. |
| `fs.rmdir` | Files & permissions | Remove empty directories. |
| `fs.sed` | Text | Apply `s/pattern/replacement/flags` substitutions. |
| `fs.shuf` | Text | Randomize line order, optionally printing only a leading count. |
| `fs.sort` | Text | Sort lines with numeric, human, version, unique, check, key, and field options. |
| `fs.split` | Text | Split input into chunks by lines or bytes. |
| `fs.stat` | Paths & metadata | Show file or filesystem status, including mode, owner, size, timestamps, and mount details. |
| `fs.strings` | Text | Extract printable ASCII strings from files or stdin. |
| `fs.sync` | Paths & metadata | Flush file data and metadata (`fsync`) for files or directories. |
| `fs.tac` | Text | Reverse line order. |
| `fs.tail` | Text | Print the end of files or stdin, or follow a single file with bounded timeout and size. |
| `fs.tar` | Archives & hashing | Create, extract, or list tar archives, optionally with gzip. |
| `fs.tee` | Text | Write stdin or `content` to files and pass it through. |
| `fs.touch` | Files & permissions | Create files or update access/modification times. |
| `fs.tr` | Text | Translate, delete, or squeeze characters with ranges and character classes. |
| `fs.trash` | Files & permissions | Move paths to the XDG home trash. |
| `fs.truncate` | Files & permissions | Set file size. |
| `fs.uname` | System & network | Print kernel, hostname, release, version, or machine information. |
| `fs.uniq` | Text | Filter adjacent duplicate or unique lines. |
| `fs.unzip` | Archives & hashing | Extract or list ZIP archives. |
| `fs.uptime` | System & network | Print system uptime and optional load averages. |
| `fs.wc` | Text | Count lines, words, bytes, or characters, or report maximum line length. |
| `fs.zip` | Archives & hashing | Create ZIP archives. |

## Using `fs.pipe`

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

## Using `fs.command`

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

## Background jobs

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

## Plugin options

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

