---
name: filesystem
description: "IMPORTANT: Load this skill alone before any other tool call; do not call inspection, read, or execute tools in the same turn. Then run the entire task in exactly one `execute` script. Use when a task needs Linux-style filesystem, text, network, process, or system operations through the `fs` namespace - call `tools.fs.*` under `execute` or direct `fs_*` tools for paths, metadata, copy/move/remove, permissions, text filters and pipes, archives, hashing, comparing files/directories (`fs.diff`/`fs.comm`), HTTP(S) fetches, process listing, or the sandboxed `command` runner; includes `commandPaths`/`commandEnvVars`/`commandEnvFiles`/per-call `envVars`, background jobs, and exact per-tool argument schemas, field types, bounds, required/optional fields, returns, and exit codes."
---

# Filesystem

The `opencode-fs-plugin` exposes a Linux-style toolkit under the `fs` namespace.
With `execute` allowed, call it as `tools.fs.<command>`; agents without
`execute` get direct `fs_<command>` tools.

## Work in one step

Plan the whole task before calling a tool, then put every known read, transform,
write, and verification step into one `execute` script. Treat that one
`execute` call as the whole task: discover inputs, process them, write
artifacts, compute metadata, and verify inside it. Do not return to the model
between steps when the next call can be computed in JavaScript. Do not make
standalone preliminary `fs.ls`/`fs.find`/`fs.cat`/built-in `read` calls just to
inspect inputs before that script, and do not add a separate verification call
afterward. Split only when a call actually fails or the task needs a user
decision that cannot be computed in JavaScript. Use exactly one `execute` call
for the task. Do not issue `fs.find`, `fs.ls`, `fs.cat`, built-in `read`, or any
other inspection tool before that script, and do not issue a read-back or
verification tool after it. Return the script's computed results and
verification booleans directly.

- Discover and process in the same script: use `fs.find` or `fs.ls`, calculate
  the paths, and pass them straight into `fs.pipe`, `fs.tar`, or `fs.tee`.
- Use one multi-path call when several paths go to the same tool.
- Use `Promise.all` for independent calls and a small bounded worker pool for
  very large fan-outs.
- **Prefer `fs.pipe` for line or byte transformations.** Use it whenever one
  stage's stdout feeds the next stage's stdin, including filtering, excluding,
  deduplicating, sorting, cutting, translating, or counting lines. Do not call
  `fs.cat` and reimplement those stages with JavaScript `.split()`/`.filter()`/
  `new Set()`/`.sort()`.
- Use `await` and ordinary JavaScript for dependent steps and after a pipe:
  parse the returned text, build the next call's arguments, branch on values,
  or aggregate metadata the pipe stages cannot compute, then keep going.
- Verify the effect in the same script with `fs.stat`, `fs.ls`, `fs.hash`,
  `fs.diff`, or `fs.cat`.
- Return only the final result or a compact summary; do not dump intermediate
  data unless the task asks for it.

Avoid one model turn per tool:

1. `fs.cat` -> model receives the text.
2. `fs.grep` -> model receives the matches.
3. `fs.sort` -> model receives the sorted result.

Do it in one `execute` call instead:

```js
const result = await tools.fs.pipe({
  stages: [
    { tool: "cat", args: { paths: ["app.log"] } },
    { tool: "grep", args: { pattern: "ERROR", lineNumbers: true } },
    { tool: "sort", args: { unique: true } },
  ],
})
return result
```

Dependent calls stay in the same script too. Use the first result to compute the
next call, process it with JavaScript, and branch without another turn:

```js
const found = String(await tools.fs.find({ paths: ["."], name: "*.log" }))
const paths = found.split("\n").filter(Boolean)
const rows = await Promise.all(paths.map(async (p) => {
  const text = String(await tools.fs.cat({ paths: [p] }))
  return { path: p, lines: text ? text.split("\n").length : 0 }
}))
return rows
```

## Choose the right tool

| Task | Use |
|---|---|
| Read file text or directory names | built-in `read` |
| Create or overwrite text | built-in `write` |
| Exact text replacement | built-in `edit` |
| Find paths by name | built-in `glob` |
| Ordinary content search | built-in `grep` |
| Create, extract, or list ar archives. | `fs.ar` |
| Encode or decode base64 text, with optional wrapping and garbage tolerance when decoding. | `fs.base64` |
| Print file contents or pipe stdin with optional line numbering, tab, and control-character formatting. | `fs.cat` |
| Change file modes with octal (`755`) or symbolic (`u=rwx,go=rx`) syntax. | `fs.chmod` |
| Change file ownership by name or numeric ID. | `fs.chown` |
| Compare two sorted files, optionally suppressing columns and changing the output delimiter. | `fs.comm` |
| Run one allowlisted executable without a shell. | `fs.command` |
| Copy files or directories. | `fs.cp` |
| Create, extract, or list newc cpio archives. | `fs.cpio` |
| Make HTTP(S) requests. | `fs.curl` |
| Select fields, characters, or bytes from each line. | `fs.cut` |
| Format the current date or a supplied date. | `fs.date` |
| Copy bytes with configurable block size, count, skip, and seek. | `fs.dd` |
| Report filesystem space or inode usage. | `fs.df` |
| Compare files or directories in unified or brief form. | `fs.diff` |
| Report allocated disk usage. | `fs.du` |
| Detect file type from content magic and optionally print MIME type. | `fs.file` |
| Find paths by name, path pattern, type, metadata, ownership, size, time, links, or filesystem. | `fs.find` |
| List mounted filesystems, optionally filtered by paths or filesystem type. | `fs.findmnt` |
| Wrap lines at a width, optionally breaking at spaces. | `fs.fold` |
| Search text or files with optional regex, fixed-string, line, word, context, count, and filename options. | `fs.grep` |
| Decompress gzip files. | `fs.gunzip` |
| Gzip-compress files. | `fs.gzip` |
| Hash files or stdin with md5, sha1, sha256, or sha512; `algorithm` defaults to `sha256`. | `fs.hash` |
| Print the beginning of files or stdin. | `fs.head` |
| Print user, group, or supplemental group identity. | `fs.id` |
| Inspect, wait for, cancel, or list background jobs. | `fs.job` |
| Send a signal to processes by PID. | `fs.kill` |
| Create hard links, or symbolic links with `symbolic: true`. | `fs.ln` |
| List directory contents, metadata, and sorted or classified names. | `fs.ls` |
| Create directories. | `fs.mkdir` |
| Create a temporary file or directory and print its path. | `fs.mktemp` |
| Check whether each path is a mount point. | `fs.mountpoint` |
| Move or rename files or directories. | `fs.mv` |
| Number lines, optionally including blank lines, with configurable start, width, and separator. | `fs.nl` |
| Display a hex and ASCII dump with offset, length, and width. | `fs.od` |
| Merge lines from multiple files. | `fs.paste` |
| Find processes by pattern. | `fs.pgrep` |
| Chain text filters or byte transforms in one step (e.g. cat, grep, sort, uniq). | `fs.pipe` |
| List processes with optional filtering, sorting, limits, JSON output, or no header. | `fs.ps` |
| Print symlink targets or canonical paths. | `fs.readlink` |
| Reverse characters in each line. | `fs.rev` |
| Remove files or directories permanently. | `fs.rm` |
| Remove empty directories. | `fs.rmdir` |
| Apply `s/pattern/replacement/flags` substitutions. | `fs.sed` |
| Randomize line order, optionally printing only a leading count. | `fs.shuf` |
| Sort lines with numeric, human, version, unique, check, key, and field options. | `fs.sort` |
| Split input into chunks by lines or bytes. | `fs.split` |
| Show file or filesystem status, including mode, owner, size, timestamps, and mount details. | `fs.stat` |
| Extract printable ASCII strings from files or stdin. | `fs.strings` |
| Flush file data and metadata (`fsync`) for files or directories. | `fs.sync` |
| Reverse line order. | `fs.tac` |
| Print the end of files or stdin, or follow a single file with bounded timeout and size. | `fs.tail` |
| Create, extract, or list tar archives, optionally with gzip. | `fs.tar` |
| Write stdin or `content` to files and pass it through. | `fs.tee` |
| Create files or update access/modification times. | `fs.touch` |
| Translate, delete, or squeeze characters with ranges and character classes. | `fs.tr` |
| Move paths to the XDG home trash. | `fs.trash` |
| Set file size. | `fs.truncate` |
| Print kernel, hostname, release, version, or machine information. | `fs.uname` |
| Filter adjacent duplicate or unique lines. | `fs.uniq` |
| Extract or list ZIP archives. | `fs.unzip` |
| Print system uptime and optional load averages. | `fs.uptime` |
| Count lines, words, bytes, or characters, or report maximum line length. | `fs.wc` |
| Create ZIP archives. | `fs.zip` |
| Many independent fs calls | one multi-path call, else `Promise.all` in one `execute` script |
| Known multi-step fs workflow | all awaits, branches, and verification in one `execute` script |

Do not duplicate a built-in when it already covers the job. `fs` exists for the
operations the built-ins do not cover, and for composable text/archive work.

Use the matching `fs` tool for both the operation and its verification. Do not
route an `fs` operation through an external command, and do not verify with one
when `fs.stat`, `fs.ls`, `fs.hash`, `fs.diff`, or `fs.cat` can confirm the result.

## Tools

Every registered tool is listed below with its full argument table. Tables show
the Type, whether the argument is Required or Optional, and the Description,
including allowed values, defaults, bounds, and aliases.

Canonical names are the schema names. These aliases exist and no others: `path`
for one `paths` element (`fs.stat`, `fs.ls`, `fs.cat`, `fs.find`, `fs.tee`,
`fs.grep`, `fs.sed`), `source` for one `sources` element (`fs.cp`, `fs.mv`,
`fs.ln`), `expression` for one `expressions` element (`fs.sed`), `limit` for
`maxCount` (`fs.grep`), and `paths`/`path` for `files` (`fs.hash`). `fs.mkdir`
accepts `path` or `paths`, but not both.

- There are no positional arguments and no `-` flags; every option is a named
  field, and enum values are exact lowercase strings.
- The host drops unknown fields, so a misspelled field silently runs the call
  without that option. Check the exact name here instead of guessing.
- Every tool except `fs.job` also accepts `background` (included in the tables); a
  pipe stage's `args` does not (see Background jobs).

### fs.ar

Create, extract, or list ar archives. Create needs `paths`; GNU short names support up to 16 bytes.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | Archive path. (min length: 1) |
| `directory` | `string` | Optional | Extraction directory. Default: current. |
| `members` | `string[]` | Optional | Only these members. |
| `mode` | `enum(create, list, extract)` | Required | Operation. |
| `paths` | `string[]` | Optional | Files to archive (create). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.base64

Encode or decode base64 text, with optional wrapping and garbage tolerance when decoding. `wrap: 0` disables wrapping.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `decode` | `boolean` | Optional | Decode base64 instead of encoding (`-d`). |
| `ignoreGarbage` | `boolean` | Optional | Drop non-base64 characters while decoding (`-i`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `wrap` | `integer` | Optional | Encoded line width; 0 disables wrapping. Default: 76. (min 0, max 4096) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.cat

Print file contents or pipe stdin with optional line numbering, tab, and control-character formatting.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `number` | `boolean` | Optional | Number all output lines (`-n`). |
| `numberNonBlank` | `boolean` | Optional | Number only non-blank lines (`-b`). |
| `path` | `string` | Optional | Alias for a single element of `paths`. (min length: 1) |
| `paths` | `string[]` | Optional | Files to concatenate. Omit to read stdin. |
| `showEnds` | `boolean` | Optional | Show line ends as `$` (`-E`). |
| `showNonPrinting` | `boolean` | Optional | Show non-printing characters (`-v`). |
| `showTabs` | `boolean` | Optional | Show tabs as `^I` (`-T`). |
| `squeezeBlank` | `boolean` | Optional | Collapse repeated blank lines (`-s`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.chmod

Change file modes with octal (`755`) or symbolic (`u=rwx,go=rx`) syntax. `mode` or `reference` is required. `noDereference` leaves symlinks unchanged; `silent` suppresses per-path errors.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `changes` | `boolean` | Optional | Report only actual changes (`-c`). |
| `mode` | `string` | Optional | Octal or symbolic mode, e.g. `755` or `u=rwx,go=rx`. |
| `noDereference` | `boolean` | Optional | Do not follow symlinks (`-h`); symlinks are left unchanged. |
| `paths` | `string[]` | Required | Paths whose modes to change. (min items: 1) |
| `recursive` | `boolean` | Optional | Change modes recursively (`-R`). |
| `reference` | `string` | Optional | Use another file's mode (`--reference`). |
| `silent` | `boolean` | Optional | Suppress most errors (`-f`). |
| `verbose` | `boolean` | Optional | Report every changed path (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.chown

Change file ownership by name or numeric ID. `user`/`uid` are mutually exclusive, as are `group`/`gid`; at least one user or group is required.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `gid` | `integer` | Optional | New numeric group gid. (min 0) |
| `group` | `string` | Optional | Group name or numeric gid. |
| `noDereference` | `boolean` | Optional | Affect symlinks themselves (`-h`). |
| `paths` | `string[]` | Required | Paths to change. (min items: 1) |
| `recursive` | `boolean` | Optional | Descend into directories (`-R`). |
| `uid` | `integer` | Optional | New numeric owner uid. (min 0) |
| `user` | `string` | Optional | Owner name or numeric uid. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.comm

Compare two sorted files, optionally suppressing columns and changing the output delimiter.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `left` | `string` | Required | First sorted file. (min length: 1) |
| `outputDelimiter` | `string` | Optional | Column separator. Default: tab. |
| `right` | `string` | Required | Second sorted file. (min length: 1) |
| `suppress1` | `boolean` | Optional | Suppress column 1 (`-1`). |
| `suppress2` | `boolean` | Optional | Suppress column 2 (`-2`). |
| `suppress3` | `boolean` | Optional | Suppress column 3 (`-3`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.command

Run one allowlisted executable without a shell. `command` is a bare executable name; `args` are literal argv; `cwd` defaults to the project root; `timeoutMs` defaults to 120000, bounds child runtime, and pauses while a permission ask is pending; `envVars` overlays configured environment values for this call.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `args` | `string[]` | Optional | Arguments passed verbatim to the executable. |
| `command` | `string` | Required | Allowlisted executable name, without a path or shell syntax. (min length: 1) |
| `cwd` | `string` | Optional | Working directory inside the project; default project root. (min length: 1) |
| `envVars` | `object` | Optional | Per-call environment overlay: object mapping names to string values. Same validation as plugin options; `PATH` and `TMPDIR` are refused. |
| `stdin` | `string` | Optional | Text for stdin when the tool is not used in a pipe. |
| `timeoutMs` | `integer` | Optional | Timeout in milliseconds; default 120000. (min 100, max 600000) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.cp

Copy files or directories. Directory sources need `recursive` or `archive`; `archive` implies recursive, preserve, and keep symlinks. Multiple sources need an existing directory destination.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `boolean` | Optional | Archive mode (`-a`): recursive, preserve, keep symlinks. |
| `dereference` | `boolean` | Optional | Follow source symlinks (`-L`); default true. |
| `destination` | `string` | Required | Destination path. (min length: 1) |
| `force` | `boolean` | Optional | Overwrite existing destinations (`-f`). |
| `noClobber` | `boolean` | Optional | Never overwrite existing files (`-n`). |
| `preserve` | `boolean` | Optional | Preserve mode and timestamps (`-p`). |
| `recursive` | `boolean` | Optional | Copy directories recursively (`-r`, `-R`). |
| `source` | `string` | Optional | Alias for a single element of `sources`. (min length: 1) |
| `sources` | `string[]` | Optional | Source paths to copy. Provide `sources` or `source`. (min items: 1) |
| `update` | `boolean` | Optional | Copy only when the source is newer (`-u`). |
| `verbose` | `boolean` | Optional | Report copied paths (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.cpio

Create, extract, or list newc cpio archives. Create needs `paths`, `input`, or stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | Archive path (`-F`). (min length: 1) |
| `directory` | `string` | Optional | Base directory for member names or extraction. |
| `input` | `string` | Optional | Text data to archive when paths are omitted. |
| `member` | `string` | Optional | Archive member name for stream input. |
| `members` | `string[]` | Optional | Only these members. |
| `mode` | `enum(create, list, extract)` | Required | Operation (`-o`, `-t`, `-i`). |
| `paths` | `string[]` | Optional | Members to create. |
| `verbose` | `boolean` | Optional | List processed members (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.curl

Make HTTP(S) requests. Supports methods, headers, body, JSON, file download, checksum validation, size limits, timeouts, error handling, and redirects. `body` and `json` are mutually exclusive; checksums use `md5:`, `sha1:`, `sha256:`, or `sha512:` prefixed hex, or bare SHA-256 hex.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `body` | `string` | Optional | Raw request body text. |
| `checksum` | `string` | Optional | Expected checksum as `md5:<hex>`, `sha1:<hex>`, `sha256:<hex>`, or `sha512:<hex>`; bare hex means SHA-256. |
| `failOnError` | `boolean` | Optional | Treat HTTP 4xx/5xx as an error; default true. |
| `followRedirects` | `boolean` | Optional | Follow 3xx redirects; default true. |
| `headers` | `object` | Optional | Request headers as an object mapping header names to string values. |
| `json` | `any` | Optional | JSON request body; sets content-type: application/json. |
| `maxBytes` | `integer` | Optional | Maximum response body bytes; default unlimited. (min 1) |
| `maxRedirects` | `integer` | Optional | Maximum redirects; default 10. (min 0, max 20) |
| `method` | `enum(GET, POST, PUT, PATCH, DELETE, HEAD)` | Optional | HTTP method; default GET. |
| `output` | `string` | Optional | Download the response body to this file, streaming to a temporary file and renaming on success. |
| `timeoutMs` | `integer` | Optional | Total request timeout in milliseconds; default 30000. (min 100, max 600000) |
| `url` | `string` | Required | Absolute http:// or https:// URL. (min length: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.cut

Select fields, characters, or bytes from each line. Provide exactly one of `fields`, `characters`, or `bytes`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `bytes` | `string` | Optional | Byte list. Provide exactly one of `fields`, `characters`, or `bytes`. |
| `characters` | `string` | Optional | Character list. Provide exactly one of `fields`, `characters`, or `bytes`. |
| `complement` | `boolean` | Optional | Select the complement (`--complement`). |
| `delimiter` | `string` | Optional | Input field delimiter (`-d`). Default: tab. |
| `fields` | `string` | Optional | Field list (e.g. `1,3-5`). Provide exactly one of `fields`, `characters`, or `bytes`. |
| `onlyDelimited` | `boolean` | Optional | Print lines without the delimiter unchanged (`-s`). |
| `outputDelimiter` | `string` | Optional | Output field delimiter (`--output-delimiter`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.date

Format the current date or a supplied date. `value` accepts parsed date text or `@epoch`; `format` defaults to `iso`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `format` | `enum(iso, unix, rfc, date)` | Optional | Output style. Default: iso. |
| `utc` | `boolean` | Optional | Use UTC (`-u`). |
| `value` | `string` | Optional | Date string parsed by Date.parse, or @epoch seconds (`-d`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.dd

Copy bytes with configurable block size, count, skip, and seek. Needs `input` or stdin; omit `output` to write stdout.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `blockSize` | `integer` | Optional | Block size in bytes (`bs=`). Default: 512. (min 1, max 16777216) |
| `count` | `integer` | Optional | Copy at most this many blocks (`count=`). (min 1) |
| `input` | `string` | Optional | Input file. Omit to read stdin (`if=`). |
| `output` | `string` | Optional | Output file. Omit to write stdout (`of=`). |
| `seek` | `integer` | Optional | Seek this many output blocks (`seek=`). (min 0) |
| `skip` | `integer` | Optional | Skip this many input blocks (`skip=`). (min 0) |
| `status` | `boolean` | Optional | Print a transfer summary (`status=progress`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.df

Report filesystem space or inode usage. With `all: true` and no explicit `paths`, lists every mounted filesystem including pseudo filesystems.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `all` | `boolean` | Optional | List all mounted filesystems, including pseudo filesystems, when `paths` is omitted (`-a`). |
| `human` | `boolean` | Optional | Human-readable sizes (`-h`). |
| `inodes` | `boolean` | Optional | Report inode usage (`-i`). |
| `paths` | `string[]` | Optional | Filesystems to report. Default: ['.']. |
| `printType` | `boolean` | Optional | Print the filesystem type (`-T`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.diff

Compare files or directories in unified or brief form. Returns exit code 1 when inputs differ. Directory comparison can recurse and ignore whitespace or case.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `brief` | `boolean` | Optional | Only report whether files differ (`-q`). |
| `exclude` | `string[]` | Optional | Exclude globs for directories. |
| `ignoreCase` | `boolean` | Optional | Ignore case (`-i`). |
| `ignoreWhitespace` | `boolean` | Optional | Ignore whitespace changes (`-w`). |
| `left` | `string` | Required | Left file or directory to compare. (min length: 1) |
| `recursive` | `boolean` | Optional | Compare directories recursively (`-r`). |
| `right` | `string` | Required | Right file or directory to compare. (min length: 1) |
| `unified` | `integer` | Optional | Context lines (`-U`). Default: 3. (min 0) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.du

Report allocated disk usage. `maxDepth` limits printed rows without changing totals. Use `fs.stat %s` for apparent bytes. Symlink roots are not traversed unless `follow` is true.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `all` | `boolean` | Optional | Print every file, not just directories (`-a`). |
| `follow` | `boolean` | Optional | Follow symlinks (`-L`). |
| `human` | `boolean` | Optional | Human-readable sizes (`-h`). |
| `maxDepth` | `integer` | Optional | Maximum displayed depth (`-d`); limits printed rows only and does not change totals. (min 0) |
| `oneFileSystem` | `boolean` | Optional | Stay on the starting filesystem (`-x`). |
| `paths` | `string[]` | Optional | Paths to measure. Default: ['.']. |
| `summarize` | `boolean` | Optional | Only print a total per argument (`-s`). |
| `total` | `boolean` | Optional | Print a grand total (`-c`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.file

Detect file type from content magic and optionally print MIME type.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `mime` | `boolean` | Optional | Print MIME types instead of descriptions. |
| `paths` | `string[]` | Required | Files to inspect. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.find

Find paths by name, path pattern, type, metadata, ownership, size, time, links, or filesystem. `action: "delete"` or `"trash"` removes matches; `recursive: true` is required only for deleting/trashing matched directories, and the starting directory is never removed. `newerXY` uses `XY:path` (for example `mm:/tmp/ref`).

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `action` | `enum(print, delete, trash)` | Optional | What to do with matches. Default `print`. `delete`/`trash` are destructive and assert `fs_rm`/`fs_trash`; the starting directory itself is never removed. |
| `empty` | `boolean` | Optional | Empty files or directories (`-empty`). |
| `follow` | `boolean` | Optional | Follow symlinks (`-L`). |
| `fstype` | `string` | Optional | Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`). |
| `gid` | `integer` | Optional | Numeric group gid (`-gid`). (min 0) |
| `group` | `string` | Optional | Group name or gid (`-group`). |
| `ilname` | `string` | Optional | Case-insensitive symlink target glob (`-ilname`). |
| `iname` | `string` | Optional | Case-insensitive filename glob (`-iname`). |
| `inum` | `integer` | Optional | Exact inode number (`-inum`). (min 0) |
| `iregex` | `string` | Optional | Case-insensitive full-path regex (`-iregex`). |
| `links` | `string` | Optional | Hard-link count expression, e.g. +1 (`-links`). |
| `lname` | `string` | Optional | Symlink target glob (`-lname`). |
| `maxDepth` | `integer` | Optional | Maximum depth (`-maxdepth`). (min 0) |
| `minDepth` | `integer` | Optional | Minimum depth (`-mindepth`). (min 0) |
| `mmin` | `string` | Optional | Modification age in minutes. |
| `mtime` | `string` | Optional | Modification age in days, e.g. `+7` older or `-1` newer. |
| `name` | `string` | Optional | Filename glob (`-name`). |
| `newer` | `string` | Optional | Only entries newer than this file (`-newer`). |
| `newerXY` | `string` | Optional | GNU `-newerXY` expression as `XY:path`, e.g. `mm:/tmp/ref`. |
| `path` | `string` | Optional | Alias for a single element of `paths`. |
| `pathPattern` | `string` | Optional | Path glob (`-path`). |
| `paths` | `string[]` | Optional | Starting paths. Default: ['.']. |
| `perm` | `string` | Optional | Octal permission mode. |
| `print0` | `boolean` | Optional | NUL-separated output (`-print0`). |
| `printf` | `string` | Optional | Per-match format string (`-printf`). |
| `recursive` | `boolean` | Optional | Legal only with `action: "delete"` and needed to remove matched directories; it is not a general traversal option. |
| `regex` | `string` | Optional | Full-path regular expression (`-regex`). |
| `samefile` | `string` | Optional | Same device and inode as this path (`-samefile`). |
| `size` | `string` | Optional | Size expression such as `+10k` (or `c` bytes, `w` 2-byte words, `b` 512-byte blocks). |
| `sort` | `boolean` | Optional | Sort results lexically. Default: true. |
| `type` | `enum(f, d, l, p, s)` | Optional | File type: `f` regular file, `d` directory, `l` symlink, `p` FIFO, `s` socket. |
| `uid` | `integer` | Optional | Numeric owner uid (`-uid`). (min 0) |
| `user` | `string` | Optional | Owner name or uid (`-user`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.findmnt

List mounted filesystems, optionally filtered by paths or filesystem type.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `fsType` | `string` | Optional | Only this filesystem type. |
| `noHeader` | `boolean` | Optional | Omit the header row. |
| `paths` | `string[]` | Optional | Only mounts containing these paths. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.fold

Wrap lines at a width, optionally breaking at spaces.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files to wrap. Omit to read stdin. |
| `spaces` | `boolean` | Optional | Break at spaces when possible (`-s`). |
| `width` | `integer` | Optional | Maximum line width. Default: 80 (`-w`). (min 1, max 10000) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.grep

Search text or files with optional regex, fixed-string, line, word, context, count, and filename options. Directory paths need `recursive: true`; no matches returns exit code 1.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `after` | `integer` | Optional | Lines after (`-A`). (min 0) |
| `before` | `integer` | Optional | Lines before (`-B`). (min 0) |
| `context` | `integer` | Optional | Lines of context (`-C`). (min 0) |
| `count` | `boolean` | Optional | Print match counts (`-c`). |
| `exclude` | `string[]` | Optional | Skip matching globs (`--exclude`). |
| `extended` | `boolean` | Optional | Extended regular expressions (`-E`). |
| `filesWithMatches` | `boolean` | Optional | Only print matching filenames (`-l`). |
| `filesWithoutMatch` | `boolean` | Optional | Only print non-matching filenames (`-L`). |
| `fixed` | `boolean` | Optional | Treat the pattern as literal text (`-F`). |
| `ignoreCase` | `boolean` | Optional | Case-insensitive search (`-i`). |
| `include` | `string[]` | Optional | Only search matching globs (`--include`). |
| `invert` | `boolean` | Optional | Select non-matching lines (`-v`). |
| `limit` | `integer` | Optional | Alias for `maxCount`. (min 1) |
| `line` | `boolean` | Optional | Match whole lines (`-x`). |
| `lineNumbers` | `boolean` | Optional | Print line numbers (`-n`). |
| `maxCount` | `integer` | Optional | Maximum matches per file (`-m`). (min 1) |
| `noFilename` | `boolean` | Optional | Never print filenames (`-h`). |
| `noMessages` | `boolean` | Optional | Suppress error messages (`-s`). |
| `onlyMatching` | `boolean` | Optional | Print only the matching parts (`-o`). |
| `path` | `string` | Optional | Alias for a single element of `paths`. |
| `paths` | `string[]` | Optional | Files or directories. Omit to read stdin. |
| `pattern` | `string` | Required | Search pattern; a regular expression by default, or literal text with `fixed: true`. |
| `recursive` | `boolean` | Optional | Search directories recursively (`-r`). |
| `withFilename` | `boolean` | Optional | Prefix matches with filenames (`-H`). |
| `word` | `boolean` | Optional | Match whole words (`-w`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.gunzip

Decompress gzip files. Input must end with `suffix`; removes the source unless `keep`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `force` | `boolean` | Optional | Overwrite existing output (`-f`). |
| `keep` | `boolean` | Optional | Keep the input file (`-k`). |
| `paths` | `string[]` | Optional | Files to decompress. Omit to read stdin. |
| `stdout` | `boolean` | Optional | Write decompressed data to stdout (`-c`). |
| `suffix` | `string` | Optional | Expected compressed suffix; default `.gz`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.gzip

Gzip-compress files. In file mode, writes `<name>.gz` and removes the source unless `keep`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `force` | `boolean` | Optional | Overwrite existing output (`-f`). |
| `keep` | `boolean` | Optional | Keep the input file (`-k`). |
| `level` | `integer` | Optional | Compression level 0–9; default 6. (min 0, max 9) |
| `paths` | `string[]` | Optional | Files to compress. Omit to read stdin. |
| `stdout` | `boolean` | Optional | Write compressed data to stdout (`-c`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.hash

Hash files or stdin with md5, sha1, sha256, or sha512; `algorithm` defaults to `sha256`. Canonical file field is `files`; `paths` and `path` are aliases. Omit files to hash stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `algorithm` | `enum(md5, sha1, sha256, sha512)` | Optional | Hash algorithm. Default: sha256. |
| `files` | `string[]` | Optional | Files to hash. Canonical file field; `paths` and `path` are aliases. Omit to hash stdin. |
| `path` | `string` | Optional | Alias for a single element of `files`. (min length: 1) |
| `paths` | `string[]` | Optional | Alias for `files`. |
| `tag` | `boolean` | Optional | Use BSD-style tagged output (`--tag`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.head

Print the beginning of files or stdin. `lines` and `bytes` are mutually exclusive; `skip` applies to lines only.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `bytes` | `integer` | Optional | Number of bytes to print; mutually exclusive with `lines`. (min 1) |
| `lines` | `integer` | Optional | Number of lines to print; mutually exclusive with `bytes`. (min 1) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `quiet` | `boolean` | Optional | Never print file headers (`-q`). |
| `skip` | `integer` | Optional | Skip this many leading lines before output (`sed -n 'a,bp'` ranges). (min 0) |
| `verbose` | `boolean` | Optional | Always print file headers (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.id

Print user, group, or supplemental group identity.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `only` | `enum(user, group, groups)` | Optional | Print only uid, gid, or group list (`-u`, `-g`, `-G`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.job

Inspect, wait for, cancel, or list background jobs. Needs `id` or `list`; `list` cannot combine with `id`/`wait`/`cancel`, and `cancel` and `wait` are mutually exclusive.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `cancel` | `boolean` | Optional | Abort a running job. |
| `id` | `string` | Optional | Background job id. |
| `list` | `boolean` | Optional | List all jobs, newest first. |
| `timeoutMs` | `integer` | Optional | Maximum wait in milliseconds; default 600000. (min 1, max 600000) |
| `wait` | `boolean` | Optional | Wait for the job to finish. |

### fs.kill

Send a signal to processes by PID. PIDs 0 and 1 and process groups are rejected; `dryRun` previews. `signal` defaults to `TERM`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `dryRun` | `boolean` | Optional | Report targets without signalling them. |
| `pids` | `integer[]` | Required | Process ids to signal. Pid 0, 1, and negative groups are rejected. (min items: 1) |
| `signal` | `enum(CHLD, CONT, HUP, INT, KILL, QUIT, STOP, TERM, USR1, USR2)` | Optional | Signal name. Default: TERM. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.ln

Create hard links, or symbolic links with `symbolic: true`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `destination` | `string` | Required | Link path, or an existing directory for multiple sources. (min length: 1) |
| `force` | `boolean` | Optional | Replace existing destinations (`-f`). |
| `noDereference` | `boolean` | Optional | Hard-link a symlink itself (`-P`). |
| `relative` | `boolean` | Optional | Create relative symbolic links (`-r`). |
| `source` | `string` | Optional | Alias for a single element of `sources`. (min length: 1) |
| `sources` | `string[]` | Optional | Source paths to link. Provide `sources` or `source`. (min items: 1) |
| `symbolic` | `boolean` | Optional | Create symbolic links (`-s`). |
| `verbose` | `boolean` | Optional | Report created links (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.ls

List directory contents, metadata, and sorted or classified names.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `all` | `boolean` | Optional | Include hidden entries and `.`/`..` (`-a`). |
| `almostAll` | `boolean` | Optional | Include hidden entries but not `.`/`..` (`-A`). |
| `classify` | `boolean` | Optional | Append file type indicators (`-F`). |
| `directory` | `boolean` | Optional | List directories themselves, not their contents (`-d`). |
| `extensionSort` | `boolean` | Optional | Sort by extension (`-X`). |
| `fullTime` | `boolean` | Optional | Full ISO timestamps (`--full-time`). |
| `groupDirectoriesFirst` | `boolean` | Optional | List directories before files (`--group-directories-first`). |
| `hide` | `string[]` | Optional | Hide matching names (`--hide`). |
| `human` | `boolean` | Optional | Human-readable sizes (`-h`). |
| `ignore` | `string[]` | Optional | Ignore matching names (`--ignore`). |
| `inode` | `boolean` | Optional | Print inode numbers (`-i`). |
| `long` | `boolean` | Optional | Long listing (`-l`). |
| `noGroup` | `boolean` | Optional | Long format without group (`-g`). |
| `noOwner` | `boolean` | Optional | Long format without owner (`-o`). |
| `numericIds` | `boolean` | Optional | Use numeric uid/gid and long format (`-n`). |
| `onePerLine` | `boolean` | Optional | One entry per line (`-1`). |
| `path` | `string` | Optional | Alias for a single element of `paths`. |
| `paths` | `string[]` | Optional | Paths to list. Default: ['.']. |
| `quote` | `boolean` | Optional | Quote names with C-style escapes (`-Q`). |
| `recursive` | `boolean` | Optional | List subdirectories recursively (`-R`). |
| `reverse` | `boolean` | Optional | Reverse the sort order (`-r`). |
| `size` | `boolean` | Optional | Print allocated block counts (`-s`). |
| `slash` | `boolean` | Optional | Append `/` to directories (`-p`). |
| `sortBy` | `enum(name, size, time, none)` | Optional | Sort key. Default: name. |
| `timeStyle` | `enum(full-iso, long-iso, iso, locale)` | Optional | Timestamp style (`--time-style`). |
| `versionSort` | `boolean` | Optional | Natural version sort (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.mkdir

Create directories. Use `path` or `paths`, not both. An existing directory is an error unless `parents: true`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `mode` | `string` | Optional | Permission mode, like `755` or `u=rwx,go=rx`. |
| `parents` | `boolean` | Optional | Create missing parents like `mkdir -p`. Default: false. |
| `path` | `string` | Optional | Directory path. Use `path` or `paths`, not both. (min length: 1) |
| `paths` | `string[]` | Optional | Directory paths (min 1). Use `path` or `paths`, not both. (min items: 1) |
| `verbose` | `boolean` | Optional | Report the created directory like `mkdir -v`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.mktemp

Create a temporary file or directory and print its path. The template must end with at least three `X`; `suffix` is one path component; an explicit `tmpdir` must already exist.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `directory` | `boolean` | Optional | Create a directory instead of a file (`-d`). |
| `suffix` | `string` | Optional | Suffix to append. |
| `template` | `string` | Optional | Template containing at least 3 X characters. Default: tmp.XXXXXXXXXX. |
| `tmpdir` | `string` | Optional | Directory for the temporary path (`-p`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.mountpoint

Check whether each path is a mount point. Returns exit code 1 when a path is not a mount point.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Required | Paths to test. (min items: 1) |
| `quiet` | `boolean` | Optional | Print nothing; use the exit code (`-q`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.mv

Move or rename files or directories. Multiple sources need an existing directory destination.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `destination` | `string` | Required | Destination path. (min length: 1) |
| `force` | `boolean` | Optional | Overwrite existing destinations (`-f`). |
| `noClobber` | `boolean` | Optional | Never overwrite (`-n`). |
| `source` | `string` | Optional | Alias for a single element of `sources`. (min length: 1) |
| `sources` | `string[]` | Optional | Source paths to move. Provide `sources` or `source`. (min items: 1) |
| `update` | `boolean` | Optional | Move only when the source is newer (`-u`). |
| `verbose` | `boolean` | Optional | Report moved paths (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.nl

Number lines, optionally including blank lines, with configurable start, width, and separator.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `all` | `boolean` | Optional | Number blank lines too (`-ba`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `separator` | `string` | Optional | Number separator (`-s`). Default: tab. |
| `start` | `integer` | Optional | First line number (`-v`). Default: 1. (min 1) |
| `width` | `integer` | Optional | Number width (`-w`). Default: 6. (min 1, max 20) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.od

Display a hex and ASCII dump with offset, length, and width.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `length` | `integer` | Optional | Maximum bytes to dump. (min 1) |
| `offset` | `integer` | Optional | Start byte offset. Default: 0. (min 0) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `width` | `integer` | Optional | Bytes per line. Default: 16. (min 1, max 64) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.paste

Merge lines from multiple files.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `delimiters` | `string` | Optional | Delimiter cycle. Default: tab. |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `serial` | `boolean` | Optional | Paste one file at a time (`-s`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.pgrep

Find processes by pattern. Returns exit code 1 when nothing matches. `delimiter` defaults to newline.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `count` | `boolean` | Optional | Print only the match count. |
| `delimiter` | `string` | Optional | Separator between pids. Default: newline. |
| `full` | `boolean` | Optional | Match the full command line instead of the name. |
| `ignoreCase` | `boolean` | Optional | Case-insensitive match. |
| `newest` | `boolean` | Optional | Return only the newest match. |
| `oldest` | `boolean` | Optional | Return only the oldest match. |
| `pattern` | `string` | Required | Process name or command-line regex. (min length: 1) |
| `user` | `string` | Optional | Only processes owned by this user name or uid. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.pipe

Run registered `fs` tools sequentially as a byte pipeline. Stage names are short (`cat`, not `fs.cat`); `output` and `append` act as a final `tee`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `append` | `boolean` | Optional | Append to output instead of overwriting, like `>> file`. |
| `input` | `string` | Optional | Initial stdin text when the first stage reads from stdin. |
| `output` | `string` | Optional | Write final stdout to this file, like `> file`. |
| `stages` | `object[]` | Required | Ordered pipeline stages, each an object with `tool` (short tool name) and optional `args` matching that tool's schema. (min items: 1, max items: 50) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.ps

List processes with optional filtering, sorting, limits, JSON output, or no header. `command` is a regular expression.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `command` | `string` | Optional | Only processes whose command line matches this regex. |
| `format` | `enum(table, json)` | Optional | Output format. Default: table. |
| `limit` | `integer` | Optional | Maximum rows. (min 1) |
| `noHeader` | `boolean` | Optional | Omit the header row. |
| `pids` | `integer[]` | Optional | Only these process ids. |
| `sortBy` | `enum(pid, rss, start)` | Optional | Sort key. Default: pid. |
| `user` | `string` | Optional | Only processes owned by this user name or uid. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.readlink

Print symlink targets or canonical paths. Modes: `raw` (default), `canonical` (`-f`), `existing` (`-e`), `missing` (`-m`).

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `mode` | `enum(raw, canonical, existing, missing)` | Optional | Resolution mode: `raw` prints the symlink target; `canonical` resolves existing paths (`-f`); `existing` requires the target to exist (`-e`); `missing` canonicalizes even when components are missing (`-m`). Default: `raw`. |
| `noNewline` | `boolean` | Optional | Do not append a newline (`-n`). |
| `paths` | `string[]` | Required | Paths whose symlink targets or canonical paths to print. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.rev

Reverse characters in each line.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.rm

Remove files or directories permanently. Directories need `recursive` (or `dir` for empty directories).

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `dir` | `boolean` | Optional | Remove empty directories like `rm -d`. |
| `force` | `boolean` | Optional | Ignore missing files and never prompt (`-f`). |
| `paths` | `string[]` | Required | Files, symlinks or directories to remove, like `rm FILE...`. (min items: 1) |
| `recursive` | `boolean` | Optional | Remove directories and their contents recursively (`-r`, `-R`). |
| `verbose` | `boolean` | Optional | Report each removed path like `rm -v`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.rmdir

Remove empty directories.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `ignoreNonEmpty` | `boolean` | Optional | Ignore non-empty directories like `--ignore-fail-on-non-empty`. |
| `parents` | `boolean` | Optional | Remove now-empty parent directories like `rmdir -p`. |
| `paths` | `string[]` | Required | Empty directories to remove, like `rmdir DIR...`. (min items: 1) |
| `verbose` | `boolean` | Optional | Report each removed directory like `rmdir -v`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.sed

Apply `s/pattern/replacement/flags` substitutions. Flags are `g`, `i`, and `p`; `extendedRegexp: false` uses POSIX basic regular expressions, `true` uses extended expressions. `inPlace` requires `paths`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `expression` | `string` | Optional | Alias for one entry in `expressions`. (min length: 1) |
| `expressions` | `string[]` | Optional | Additional -e expressions. |
| `extendedRegexp` | `boolean` | Optional | Use POSIX extended regular expressions (`-E`); false uses basic regular expressions. |
| `inPlace` | `boolean` | Optional | Edit files in place (`-i`). |
| `path` | `string` | Optional | Alias for one entry in `paths`. (min length: 1) |
| `paths` | `string[]` | Optional | Files to process. Omit to read stdin. |
| `quiet` | `boolean` | Optional | Suppress automatic output (`-n`). |
| `script` | `string` | Optional | Substitution script, e.g. `s/old/new/g`; supported flags are `g`, `i`, and `p`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.shuf

Randomize line order, optionally printing only a leading count.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `headCount` | `integer` | Optional | Print only this many lines (`-n`). (min 1) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `zeroTerminated` | `boolean` | Optional | NUL-separated records (`-z`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.sort

Sort lines with numeric, human, version, unique, check, key, and field options. `keys` use GNU `-k` syntax (for example `2,2n`).

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `check` | `boolean` | Optional | Check whether input is sorted (`-c`). |
| `checkQuiet` | `boolean` | Optional | Check sortedness without output (`-C`). |
| `dictionary` | `boolean` | Optional | Consider only blanks and alphanumerics (`-d`). |
| `field` | `integer` | Optional | Sort by this 1-based field (`-k`). (min 1) |
| `generalNumeric` | `boolean` | Optional | Compare general numeric values, including exponents (`-g`). |
| `humanNumeric` | `boolean` | Optional | Compare human-readable sizes such as 1K, 2M (`-h`). |
| `ignoreCase` | `boolean` | Optional | Fold case (`-f`). |
| `ignoreLeadingBlanks` | `boolean` | Optional | Ignore leading blanks (`-b`). |
| `ignoreNonPrinting` | `boolean` | Optional | Ignore non-printing characters (`-i`). |
| `keys` | `string[]` | Optional | GNU `-k` sort key specifications, e.g. `2,2n`. |
| `numeric` | `boolean` | Optional | Compare numerically (`-n`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `reverse` | `boolean` | Optional | Reverse the result (`-r`). |
| `separator` | `string` | Optional | Field separator (`-t`). Default: whitespace. |
| `stable` | `boolean` | Optional | Disable the last-resort whole-line comparison (`-s`). |
| `unique` | `boolean` | Optional | Remove duplicate lines (`-u`). |
| `version` | `boolean` | Optional | Natural version sort (`-V`). |
| `zeroTerminated` | `boolean` | Optional | NUL-separated records (`-z`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.split

Split input into chunks by lines or bytes. Exactly one of `lines` or `bytes` is required.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `additionalSuffix` | `string` | Optional | Extra suffix appended to every name (`--additional-suffix`). |
| `bytes` | `integer` | Optional | Split every this many bytes; provide exactly one of `lines` or `bytes`. (min 1) |
| `input` | `string` | Optional | File to split. Omit to read stdin. |
| `lines` | `integer` | Optional | Split after this many lines; provide exactly one of `lines` or `bytes`. (min 1) |
| `numeric` | `boolean` | Optional | Numeric suffixes (`-d`). |
| `prefix` | `string` | Optional | Output name prefix. Default: x. |
| `suffixLength` | `integer` | Optional | Suffix length (`-a`). Default: 2. (min 1, max 16) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.stat

Show file or filesystem status, including mode, owner, size, timestamps, and mount details. Supports printf-style `format` tokens (`%n %N %s %F %a %A %f %u %U %g %G %d %D %i %h %b %B %o %m %r %x %X %y %Y %z %Z %w %W %t %T %C %L` and escapes). Requires `paths` or `path`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `filesystem` | `boolean` | Optional | Show filesystem status (`-f`). |
| `follow` | `boolean` | Optional | Follow symlinks (`-L`). |
| `format` | `string` | Optional | printf-style format string (`-c`, `--printf`). |
| `path` | `string` | Optional | Alias for a single element of `paths`. |
| `paths` | `string[]` | Optional | Files or filesystem paths to inspect. Runtime requires `paths` or `path`. (min items: 1) |
| `terse` | `boolean` | Optional | Terse single-line output (`-t`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.strings

Extract printable ASCII strings from files or stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `minLength` | `integer` | Optional | Minimum printable run length. Default: 4. (min 1, max 255) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.sync

Flush file data and metadata (`fsync`) for files or directories.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files or directories to fsync. Default: ['.']. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.tac

Reverse line order.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.tail

Print the end of files or stdin, or follow a single file with bounded timeout and size. `lines` and `bytes` are mutually exclusive.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `bytes` | `integer` | Optional | Number of bytes to print; mutually exclusive with `lines`. (min 1) |
| `follow` | `boolean` | Optional | Follow appended data for a bounded interval (`-f`). |
| `fromStart` | `boolean` | Optional | Treat lines as a 1-based starting line (`-n +N`). |
| `intervalMs` | `integer` | Optional | Follow poll interval. Default: 250. (min 50, max 10000) |
| `lines` | `integer` | Optional | Number of lines to print; mutually exclusive with `bytes`. (min 1) |
| `maxBytes` | `integer` | Optional | Maximum appended bytes to return. Default: 1048576. (min 1) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `quiet` | `boolean` | Optional | Never print file headers (`-q`). |
| `timeoutMs` | `integer` | Optional | Follow duration. Default: 10000. (min 100, max 600000) |
| `verbose` | `boolean` | Optional | Always print file headers (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.tar

Create, extract, or list tar archives, optionally with gzip. Create needs `paths`, `input`, or stdin; gzip is inferred from `.gz`/`.tgz`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | Archive path (`-f`). (min length: 1) |
| `directory` | `string` | Optional | Working directory (`-C`). |
| `exclude` | `string[]` | Optional | Exclude globs. |
| `gzip` | `boolean` | Optional | Use gzip compression (`-z`). Inferred from .gz/.tgz. |
| `input` | `string` | Optional | Text data to archive when paths are omitted. |
| `member` | `string` | Optional | Archive member name for stream input. |
| `mode` | `enum(create, list, extract)` | Required | Tar operation (`-c`, `-x`, `-t`). |
| `paths` | `string[]` | Optional | Members to create, or paths to list/extract. |
| `stripComponents` | `integer` | Optional | Strip leading path components (`--strip-components`). (min 0) |
| `verbose` | `boolean` | Optional | List processed members (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.tee

Write stdin or `content` to files and pass it through. Needs `paths`, `content`, or stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `append` | `boolean` | Optional | Append instead of overwriting (`-a`). |
| `content` | `string` | Optional | Text to write when no stdin is available. |
| `path` | `string` | Optional | Alias for a single element of `paths`. (min length: 1) |
| `paths` | `string[]` | Optional | Files to write. Empty means pass through only. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.touch

Create files or update access/modification times. `date` is parsed date text or `@epoch`; `timestamp` accepts GNU `[[CC]YY]MMDDhhmm[.ss]`; `reference` copies times from another file.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `accessOnly` | `boolean` | Optional | Change only access time (`-a`). |
| `date` | `string` | Optional | Date text accepted by `Date.parse`, or `@epoch` seconds. |
| `modifyOnly` | `boolean` | Optional | Change only modification time (`-m`). |
| `noCreate` | `boolean` | Optional | Do not create missing files (`-c`). |
| `noDereference` | `boolean` | Optional | Affect a symlink itself (`-h`). |
| `paths` | `string[]` | Required | Paths to create or update. (min items: 1) |
| `reference` | `string` | Optional | Copy timestamps from this reference file. |
| `timestamp` | `string` | Optional | GNU timestamp `[[CC]YY]MMDDhhmm[.ss]`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.tr

Translate, delete, or squeeze characters with ranges and character classes. `set2` is required unless deleting or squeezing.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `complement` | `boolean` | Optional | Use the complement of set1 (`-c`). |
| `delete` | `boolean` | Optional | Delete characters in set1 (`-d`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `set1` | `string` | Required | Source character set. |
| `set2` | `string` | Optional | Replacement set; required unless `delete` or `squeeze` is active. |
| `squeeze` | `boolean` | Optional | Squeeze repeated characters (`-s`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.trash

Move paths to the XDG home trash. Refuses cross-device moves.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `force` | `boolean` | Optional | Trash even when a target looks unusual. |
| `paths` | `string[]` | Required | Paths to move to the XDG home trash. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.truncate

Set file size. `size` or `reference` is required. `size` accepts values such as `10M` or relative `+1K`/`-1K`; `noDereference` leaves symlinks unchanged.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `noCreate` | `boolean` | Optional | Do not create missing files (`-c`). |
| `noDereference` | `boolean` | Optional | Do not follow a final symlink (`-o`); symlinks are left unchanged. |
| `paths` | `string[]` | Required | Paths whose size to change. (min items: 1) |
| `reference` | `string` | Optional | Use another file's size (`-r`). |
| `size` | `string` | Optional | Target size, optionally relative with a leading `+` or `-`, e.g. `10M`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.uname

Print kernel, hostname, release, version, or machine information.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `kernel` | `boolean` | Optional | Print the kernel name (`-s`). |
| `machine` | `boolean` | Optional | Print the machine hardware name (`-m`). |
| `nodename` | `boolean` | Optional | Print the hostname (`-n`). |
| `release` | `boolean` | Optional | Print the kernel release (`-r`). |
| `version` | `boolean` | Optional | Print the kernel version (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.uniq

Filter adjacent duplicate or unique lines. Sort first for global uniqueness.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `count` | `boolean` | Optional | Prefix each line with its count (`-c`). |
| `ignoreCase` | `boolean` | Optional | Fold case (`-i`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `repeated` | `boolean` | Optional | Only print repeated lines (`-d`). |
| `skipChars` | `integer` | Optional | Skip characters when comparing (`-s`). (min 0) |
| `skipFields` | `integer` | Optional | Skip fields when comparing (`-f`). (min 0) |
| `uniqueOnly` | `boolean` | Optional | Only print unique lines (`-u`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.unzip

Extract or list ZIP archives. `mode` defaults to `extract`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | ZIP archive to read. (min length: 1) |
| `directory` | `string` | Optional | Destination directory (`-d`). |
| `mode` | `enum(extract, list)` | Optional | Operation. Default: extract. |
| `noOverwrite` | `boolean` | Optional | Never overwrite (`-n`). |
| `overwrite` | `boolean` | Optional | Overwrite existing files (`-o`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.uptime

Print system uptime and optional load averages.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `loadAverage` | `boolean` | Optional | Append the 1/5/15-minute load averages. |
| `pretty` | `boolean` | Optional | Human-readable duration instead of seconds (`-p`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.wc

Count lines, words, bytes, or characters, or report maximum line length.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `bytes` | `boolean` | Optional | Count bytes (`-c`). |
| `chars` | `boolean` | Optional | Count characters (`-m`). |
| `lines` | `boolean` | Optional | Count lines (`-l`). |
| `maxLineLength` | `boolean` | Optional | Print the longest line length (`-L`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `words` | `boolean` | Optional | Count words (`-w`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

### fs.zip

Create ZIP archives.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | ZIP archive to create. (min length: 1) |
| `input` | `string` | Optional | Text data to archive when paths are omitted. |
| `level` | `integer` | Optional | Compression level. (min 0, max 9) |
| `member` | `string` | Optional | Archive member name for stream input. |
| `paths` | `string[]` | Optional | Files or directories to add to the archive. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see Background jobs. |

## Common mistakes

- Code Mode has no implicit stdin. For a direct call, pass the input field(s)
  that tool's schema requires: usually `paths`, but also `files` (`fs.hash`),
  `input` (`fs.split`, `fs.dd`), or `left`/`right` (`fs.diff`, `fs.comm`). With no
  input, tools that expect stdin fail, for example `fs.cat({})` returns
  `ERROR: no input files and no stdin.` Use `fs.pipe({ input, ... })` to supply
  stdin to a pipe source or filter.
- `fs.hash` canonical is `files`; `paths` and `path` are accepted aliases. `hash`
  needs `files` or pipe stdin. It prints `<hex>  <path>`; split on whitespace to
  get the bare digest for a `.sha256` file.
- `fs.find` prints absolute paths even when `paths` is relative; strip the
  project/root prefix when you need relative names.
- `fs.wc` over multiple `paths` prints per-file rows plus a final `total` row;
  do not sum every numeric row for per-file totals. For pipe output, count lines
  from the returned text or filter out the `total` row.
- `fs.mkdir` canonical is `path`; `paths` is accepted but cannot be combined, and
  an existing directory is an error unless `parents: true`.
- `fs.stat` accepts `paths` or `path`; omitting both fails even though both are
  schema-optional.
- `fs.cp`/`fs.mv`/`fs.ln` use `sources` (or one `source`) plus `destination`;
  there is no `from`/`to`.
- `fs.sed` canonical is `script`/`expressions`; `expression` is accepted. Only
  `s/.../.../flags` is supported; line ranges use `fs.head({ skip, lines })` or
  `fs.tail`.
- `fs.grep` canonical is `maxCount`; `limit` is accepted. `pattern` is required,
  and `maxCount`/`limit` must be at least 1: there is no `0` for "unlimited", so
  omit the field instead. Add `recursive: true` for a directory.
- `fs.find.type` takes one GNU letter (`f`, `d`, `l`, `p`, `s`), not a word such
  as `file` or `dir`; any other value fails the call as invalid input.
- `fs.find` defaults to `action: "print"`; `recursive: true` is not a delete
  switch and is legal only together with `action: "delete"`. To delete, pass both
  `action: "delete"` and `recursive: true`; neither one removes a matched
  directory on its own. `delete`/`trash` never remove the starting directory, so
  use `fs.rm` if you mean the root.
- `fs.readlink` requires `paths` (at least one); it has no single `path` alias.
- `fs.zip` has no `directory` field: use `archive` plus `paths`/`input`/`member`.
  `directory` belongs to `fs.unzip` (and to `fs.tar`/`fs.cpio` create/extract).
- `fs.curl` rejects a body over `maxBytes` with
  `ERROR: Response exceeded maxBytes (...)`; the host call still completes, so
  check that text (and `metadata.ok` where exposed) rather than assuming a
  successful download.
- An unknown or stale `fs.job` id returns `ERROR: job not found: <id>` as normal
  content, not a host-level rejection; `fs.job({ list: true })` shows the ids
  still retained for this session.
- A missing path in `fs.ls`/`fs.stat`/`fs.cat` returns `ERROR: Not found: ...`;
  that is not a permission problem. Permission asks and denials happen at the
  host layer instead of producing an `ERROR:` string, so fix the path or the
  rule rather than retrying field names.
- For `fs.command`, a malformed name returns
  `ERROR: command must be a bare executable name: "<name>"` (schema-type errors
  still surface as `ERROR: Invalid ...`), an allowed name with no matching
  binary is `ERROR: exec command not found`, and a name that `fs_command` does
  not allow is a permission decision, not an argument error; allow the bare
  executable name rather than changing `args`.
- `fs.head` range is `skip` lines skipped, then `lines` lines (default 10), so
  `20–40` is `skip: 19, lines: 21`.
- `fs.mktemp` needs a template ending in at least three `X`; use `suffix` for an
  extension.
- `fs.chmod` needs `mode` or `reference`; `fs.truncate` needs `size` or
  `reference`; `fs.split` needs exactly one of `lines`/`bytes`; `fs.tee` needs
  `paths`, `content`, or stdin.
- `fs.command` does not accept a path, arbitrary `env`, or per-call PATH. Use
  its validated `envVars` overlay for selected child variables, and configure
  `commandPaths`/`commandEnvVars`/`commandEnvFiles` in the plugin options.
- There is no `fs.write`; use the built-in `write` or `fs.tee({ paths, content })`.
- Do not expect a JSON envelope from ordinary tools: a call resolves to text.
  `fs.command`, background starts, and `fs.job` are the exceptions.

## Shell patterns and their fs equivalents

| Shell pattern | Use |
|---|---|
| `sed -n '1,80p' f` | `fs.head({ paths: [f], lines: 80 })` |
| `sed -n '20,40p' f` | `fs.head({ paths: [f], skip: 19, lines: 21 })` |
| `sed 's/a/b/'` / `sed -i` | `fs.sed({ script, paths, inPlace })` |
| `head -n N f` / `tail -n N f` | `fs.head` / `fs.tail` |
| `wc -l f` | `fs.wc({ paths: [f], lines: true })` |
| `sha256sum f` | `fs.hash({ files: [f] })` |
| `find ... -exec rm -rf {} +` | `fs.find({ ..., action: "delete", recursive: true })` or `action: "trash"` |
| `cat > f <<EOF` | built-in `write` or `fs.tee({ paths: [f], content })` |
| `rg pattern path` | `fs.grep({ pattern, paths })` or the built-in `grep` |
| `ls -l f` | `fs.ls({ paths: [f], long: true })` |
| Text pipeline (e.g. cat, grep, sort) | `fs.pipe({ stages: [{ tool: "cat", ... }, { tool: "grep", ... }, ...] })` |
| `npm ...` / `uv run ...` | `fs.command({ command, args })` (`fs_command` permission) |

`sed -n` applied to another command's stdout has no direct fs equivalent; use
`fs.pipe` with `command`, `head`, and `tail` stages when possible. `fs.find` has
no arbitrary `-exec` by design; use `action: "delete"` or `"trash"` for the
common cleanup case, or list the paths and remove them explicitly.

## Command

`fs.command` runs an executable in a **procage sandbox** without a shell. It is
closest to the shell's `command <prog>`: one program with literal argv, not
`exec` (which replaces the shell) or `sh -c` (which parses shell syntax). The
executable allowlist is the `fs_command` permission: the tool asserts that action
with the bare executable name as its resource. Deny `*`, then allow the names
you need:

```jsonc
{ "permissions": [
  { "action": "fs_command", "resource": "*", "effect": "deny" },
  { "action": "fs_command", "resource": "npm", "effect": "allow" },
  { "action": "fs_command", "resource": "uv", "effect": "allow" }
] }
```

With no rule the base allow applies to every executable.

Executable lookup can be widened once in the plugin options with
`commandPaths`: absolute trusted directories are canonicalized (a configuration
symlink is trusted at its real target), deduplicated, and prepended in order to
both lookup and the child `PATH`. Each root grants read+exec for its whole
directory tree and never pre-grants write; the existing exec rules also add exec
on the resolved binary's directory and parent, with no target read/write from
this option. The option adds no executable names; `fs_command` still checks the
bare command name and there is no per-call path, arbitrary `env`, or PATH field
(only the validated `envVars` overlay). Prepend
only narrow, trusted directories: a broad ancestor such as `$HOME` grants broad
read+exec, and prepending shadows same-named binaries. A project rooted at `/`
has no eligible entries: every absolute directory is inside the workspace, so
setup fails closed. A symlink inside a configured directory is resolved before
execution under the same rules.

Extra child environment entries can be configured once with `commandEnvVars`, a
closed object of names to string values. They reach every `fs.command` child,
including pipe stages and background jobs, and override same-named preset
values. When procage's per-run proxy is active it owns `HTTP_PROXY`,
`HTTPS_PROXY`, `ALL_PROXY` and their lowercase forms, overwriting configured
values. The plugin does not explicitly forward arbitrary caller `process.env`
entries; procage's baseline allowlist still supplies its normal variables.
Empty strings set a variable to the empty string; they do not unset it. `PATH`
and `TMPDIR` are refused as plugin-managed, names must match
`[A-Za-z_][A-Za-z0-9_]*`, values must be NUL-free strings, and invalid
configuration fails setup. Values are literal: the plugin does no interpolation
or implicit forwarding of unrelated host variables. OpenCode's own
`{env:VARIABLE_NAME}` config substitution may apply before plugin setup, and an
unset variable becomes the empty string.

`commandEnvFiles` adds `.env` file defaults. It is an ordered array of file
paths: an absolute path is used as given, a relative path resolves against the
project root, and OpenCode's `{env:NAME}` substitution applies before setup.
An unset variable becomes empty, and an entry left empty is rejected at setup.
Paths are trusted config and may name files outside the project. Identical
resolved paths are read once and keep the first configured index in errors.
Each file is read once per call, before the command starts; a networking-off
fallback retry reuses the snapshot, so rotation applies to the next call without
a reload. A file
inside the writable workspace can be changed by the model or a build step and
then injects env into later commands: keep credentials in absolute paths outside
the workspace. (Per-call `envVars` already sets arbitrary names except
`PATH`/`TMPDIR`, so persistence is the distinct risk.)
Precedence is `commandEnvVars`, then files in listed order, then per-call
`envVars`. Parsing is strict data, never shell: UTF-8 (one BOM allowed),
LF/CRLF, blank and `#` lines, optional `export `, `KEY=VALUE` with trimmed
whitespace, unquoted `#` comments only at the value start or after whitespace,
literal single quotes (no embedded single quote), only `\n`/`\r`/`\t`/`\\`/`\"`
in double quotes, last
duplicate key wins, empty values allowed, and no interpolation or execution.
`PATH`/`TMPDIR`, invalid names, NUL bytes, invalid UTF-8, a missing `=`,
unterminated quotes, trailing text after a quote, unsupported escapes, and files
over 1 MiB fail closed. The read stops at 1 MiB + 1 byte, so a growing file or
zero-size pseudo-file cannot make it unbounded. The resolve/open/read is not
bounded by `fs.command.timeoutMs`, and an in-flight read is not cancelled by
abort; a stalled remote or FUSE mount can stall the call. A missing, unreadable,
or non-regular file (directory, FIFO, device, socket) fails the call before
spawn;
FIFO has no deterministic test fixture but uses the same non-blocking,
regular-file check. The plugin reads those paths itself outside the child
sandbox; it grants no child read rule and no `external_directory` prompt.
A configured symlink is followed at its real target; a hard link reads the
regular file it names. Errors name the file index/path; parse errors add a line
number, never content or values.

A single call can overlay selected values with `envVars`. It is a shallow
per-invocation overlay on `commandEnvVars` and the file-derived entries: a
same-named value wins, unspecified
configured entries remain, and an empty string sets that variable to empty. It
works for direct calls, pipe command stages, and background jobs, uses the same
validation, and adds no lookup, `PATH`, filesystem, or network permission:

```js
await tools.fs.command({ command: "npm", args: ["test"], envVars: { NODE_ENV: "test" } })
```

`commandEnvVars` and per-call `envVars` are config/caller-controlled trusted
input and can change what the
allowlisted executable and its descendants do. File-derived entries reach the
child the same way once parsed, but their content may be writable by the model
or build steps and is not equivalent config. The plugin does
not automatically add any of these values to its own errors or result metadata,
but the executable and its descendants can read them and may print or write
them; stdout and stderr are returned normally. Treat them as visible to that
executable and its descendants.

The project is read/write/exec. Network egress uses procage 0.17's per-run
HTTP/SOCKS proxy through `Policy.withProxy([])` and a plugin decider; there is
no direct route and no static procage host allowlist. Procage offers each flow
once per host, port, and run as `{ host, port, protocol, run }` and the plugin
asserts `fs_command_network` with only the canonical `host` when egress rules
exist — with no `fs_command_network` (or `fs_*`/`*`) rule the host is allowed
by default; ports, protocols,
URLs, and payloads never reach the permission. `decideLocal: true` also offers
loopback, RFC 1918, ULA literals, and `localhost`; names resolving to local
addresses and link-local/metadata addresses stay refused. Decisions fail closed
on false, permission rejection/exception, or interruption; asks have no timer
and wait until answered or interrupted. There are no per-call grants. A settled allow or deny for a path boundary or network host
is cached plugin-side for the rest of the current user turn (same session and
message) and asked again on the next turn.

```js
await tools.fs.command({ command: "npm", args: ["install"], timeoutMs: 300000 })
```

On Linux T1 procage transparently routes proxy-unaware TCP and answers DNS with
per-name IPv4 addresses; the decision happens at connect with the real port.
Elsewhere supported, programs must honor procage's proxy variables
(`HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY`, lowercase forms), which procage owns
and overwrites. Supported egress is IPv4 TCP (public and permitted local
literals) plus IPv6 TCP through the proxy; non-DNS UDP/QUIC transparent egress,
transparent T1 IPv6 `AAAA`, and TLS/QUIC SNI or ECH inspection are not
supported. DoH/DNS-over-TCP to a resolver is an ordinary connection by resolver
host/IP; later connections are decided by IP. Beyond procage's proxy variables
and plugin-managed `TMPDIR` (and `PATH` when `commandPaths` is set), the only
explicit child entries are the validated `commandEnvVars`, configured
`commandEnvFiles`, and per-call `envVars`; arbitrary caller `process.env`
entries do not pass.

Allowed `external_directory` rules from the effective agent and session
permissions pre-grant the child sandbox `read`, `write`, and `exec` on existing
canonical directory roots (`/path/*`, `/path/**`, `*`) and mid-path wildcard
rules translate to procage globs (whole-component OpenCode `*` becomes `**`;
`?` stays within one component); an allow-all `*` accepts procage's Linux T1
`proc-other-processes` approximation. Symlinked roots and `ask` rules are not
pre-granted; a later overlapping deny or ask invalidates an allow target.

Procage's `decidePath` is always installed and pauses ungranted opens while the
plugin asserts `external_directory` for the real path (or parent boundary for
files/creations), letting OpenCode resolve allow/ask/deny; rejection or
error denies the open. The ask waits without a timer until answered or the
call is interrupted, and `timeoutMs` pauses while it is pending. It covers opens only (not execute, delete, rename,
mkdir, or hard-link writes) and requires Linux 5.14 with child supervision. Procage
records file refusals (`fileViolations`); denied paths ask `external_directory`
and approval covers the denied path's containing directory (or nearest existing
ancestor) only when procage reports a structured **write** violation
(`kind: "write"`). Read, exec, network, and unknown operations never add a
write rule; otherwise no path grant is inferred and access stays denied —
pre-grant the path or configure a rule. A path printed on stdout or stderr is
reported, never auto-approved. Denied access returns
`violations` and a `hint`. When procage reports a `net-proxy` capability gap
(for example Linux T2 without `pidfd_getfd`) the run retries once with networking
off (`net: "none"`, no proxy or resolver sockets) and reports
`networkMode: "disabled"` plus `networkReason`; there is no direct-IP fallback.
`networkMode` is `"proxy"` while the proxy is active. `command` is a bare name,
`args` are literal, and `cwd` is sandboxed. Direct calls return JSON with
`exitCode`/`stdout`/`stderr`, violations, and the network fields `network`,
`networkMode`, `networkHosts`, and `networkReason`; `externalPaths` lists the
external roots the run could write to. In `fs.pipe` the stage passes raw stdout.

```js
await tools.fs.pipe({
  stages: [
    { tool: "command", args: { command: "npm", args: ["test"] } },
    { tool: "grep", args: { pattern: "FAIL" } },
  ],
})
```

A non-zero exit is a normal result; permission denial, timeout, and abort are
handled explicitly. Procage kills every process the run started, including
detached descendants, and returns captured stdout/stderr in full. Procage 0.17
requires Linux x64/arm64, glibc 2.28+, and Node 22.12+ (this package requires
Node 22.22.2+); on Linux T2 the proxy needs `pidfd_getfd`, else networking falls
back off. All procage hard-deny classes are waived in the policy document so
no hidden deny tier overrides the permissions and sandbox rules; large
workspaces are not walked for hard-deny names.

## Batch independent calls

`execute` is a JS runtime and turns are expensive. Put all known reads,
transforms, writes, and verification in one script; do not `await` independent
fs calls one at a time or return to the model between dependent steps.

1. **Use the widest native call first.** `cat`, `stat`, `hash`, `ls`, `grep`,
   `tee`, `wc`, `chmod`, `touch`, `rm`, and `trash` take `paths` arrays. Use one
   call when combined output is enough:

   ```js
   const stats = await tools.fs.stat({ paths: files, format: "%n %s" })
   const sums = await tools.fs.hash({ files })
   ```

2. **Fan out when you need per-item results.** `Promise.all` preserves input
   order:

   ```js
   const rows = await Promise.all(files.map(async (f) => {
     const text = String(await tools.fs.cat({ paths: [f] }))
     return { f, text, ok: !/^(ERROR|BLOCKED):/.test(text) }
   }))
   ```

   `fs` domain errors resolve as `ERROR:`/`BLOCKED:` text; they do not reject.
   Permission denials and host validation throw, so use `Promise.allSettled`
   only when those should not cancel the batch.

3. **Bound very large fan-outs.** One tool call per item is expensive; use a
   small worker pool (for example 8) instead of `Promise.all` over thousands:

   ```js
   async function mapLimit(items, limit, fn) {
     const out = new Array(items.length)
     let next = 0
     await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
       while (next < items.length) {
         const i = next++
         out[i] = await fn(items[i], i)
       }
     }))
     return out
   }
   ```

Keep `for (const x of items) { await ... }` only when each step depends on the
previous result, such as read → transform → write the same file; keep those
awaits in the same `execute` script. Use `fs.pipe` for a sequential byte chain;
use this section for independent work.

## Pipe

`fs.pipe` runs fs tools as a **sequential byte pipeline**: each stage's stdout
is the next stage's stdin. **Prefer `fs.pipe` over manual line processing.** If
you would otherwise read files with `fs.cat`, split/filter/deduplicate/sort/
transform lines in JavaScript, and write the result, use `fs.pipe` instead. Do
not split a chain across model turns, and do not call `fs.cat` then `fs.grep`
in separate calls. Use the batching pattern above for parallel fan-out, and
ordinary `await` calls in the same `execute` script for tools that are not pipe
stages.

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

| Field | Meaning |
|---|---|
| `stages` | 1–50 `{ tool, args }` entries; names are short (`cat`, not `fs.cat`) |
| `input` | Initial stdin text when the first stage is a filter |
| `output` | Write final stdout to a file (final `tee`) |
| `append` | Append to `output` instead of overwriting |

The registered stage set is exact:

| Mode | Stage names |
|---|---|
| source | `base64`, `cat`, `curl`, `dd`, `fold`, `nl`, `od`, `paste`, `rev`, `shuf`, `strings`, `tac` |
| filter | `command`, `cut`, `grep`, `gzip`, `gunzip`, `head`, `sed`, `sort`, `tail`, `tee`, `tr`, `uniq` |
| sink | `cpio`, `hash`, `tar`, `wc`, `zip` |

The first stage must be a source or receive `input`. A filter first without
`input` fails the whole call with `ERROR: no input files and no stdin.`; the error
is the call result, not pipeline data. A source stage later in the chain ignores
pipe stdin when it has `paths`. Archive writers (`tar`, `zip`, `cpio`) emit no
stdout, so put them last; `wc` and `hash` emit their result text and can also end
a chain or feed a later stage.

Stages exchange whole buffers. Set `maxBytes` on `curl`; for large
downloads prefer `fs.curl({ output })`, which streams to disk. In-memory
text is allowed:

```js
await tools.fs.pipe({
  input: "b\na\nb\n",
  stages: [{ tool: "sort", args: { unique: true } }],
})
```

```js
await tools.fs.pipe({
  stages: [
    { tool: "curl", args: { url: "https://example.com/app.log", maxBytes: 8_000_000 } },
    { tool: "grep", args: { pattern: "ERROR" } },
  ],
})
```

`output` and `append` assert `fs_tee` on the destination. The result carries
per-stage metadata (`tool`, `bytesIn`, `bytesOut`, `exitCode`), which is the
verification trail where the surface exposes metadata; `execute` resolves to the
final text only. A stage that yields no stdout becomes an empty buffer, so
`output` writes an empty file. The signal is checked before each stage and
before the final write, so an abort stops the chain before creating output.

The returned content is the final buffer decoded as UTF-8. A binary stage such as
`gzip` cannot round-trip through that text; write it with `output`, which gets the
raw bytes before decoding. A stage's `args` use the same schema as the tool but
cannot include `background`.

`fs.pipe` covers only the stages in the table above. For tools outside it
(`fs.find`, `fs.stat`, `fs.mktemp`, `fs.cp`, etc.), use normal `await` calls in
the same `execute` script and pass values in JavaScript. For dynamically
discovered files, compute their paths first in the same script, then feed them
to the pipe's `cat` stage. Parse or summarize the final pipe text only after the
pipe call:

```js
const logs = String(await tools.fs.find({ paths: ["logs"], name: "*.log" }))
  .split("\n").filter(Boolean).sort()
const errorsText = String(await tools.fs.pipe({
  stages: [
    { tool: "cat", args: { paths: logs } },
    { tool: "grep", args: { pattern: "ERROR", fixed: true } },
    { tool: "grep", args: { pattern: "IGNORE", fixed: true, invert: true } },
    { tool: "sort", args: { unique: true } },
  ],
  output: "errors.txt",
}))
const errors = errorsText.split("\n").filter(Boolean)
return { files: logs.length, errors: errors.length }
```

Common pipe mistakes:

- `commands` is not a field; the field is `stages`.
- A bare `{ tool: "sort", args: {} }` first stage fails with
  `ERROR: no input files and no stdin.`; add a source stage or `input`.
- Stage names are `cat`, not `fs.cat`; any name outside the table fails with
  `ERROR: Unknown pipe stage: <name>` (`unsupported`).
- Do not split a known chain across model turns; call `fs.pipe` once and process
  its returned text in the same script.
- Do not read files with `fs.cat` and then `.split()`/`.filter()`/`new Set()`/
  `.sort()` lines in JavaScript when those operations map to pipe stages; use
  one `fs.pipe` chain instead.
- Need counts or a JSON summary too? Capture the `fs.pipe` return text and
  derive them in the same script; do not switch back to `fs.cat` for metadata.
- Do not put tools outside the stage table inside `stages`; use `await` calls in
  the same script instead.
- There is no shell, redirection operator, nested pipe, `find -exec`, or
  `xargs`.

## Background jobs

Every tool except `fs.job` accepts `background: true`. It returns immediately
with a job id and an atomic status-file path; use it for long copies, searches,
archives, or hashes, then keep working and collect the result later.

```js
const job = JSON.parse(
  await tools.fs.cp({
    sources: ["large-tree"],
    destination: "backup",
    recursive: true,
    background: true,
  }),
)
// { jobId, tool, state: "running", statusPath }

await tools.fs.job({ id: job.jobId, wait: true, timeoutMs: 600000 }) // blocks
await tools.fs.job({ id: job.jobId })               // current status
await tools.fs.job({ id: job.jobId, cancel: true }) // abort
await tools.fs.job({ list: true })                  // newest first
```

`wait` returns the original tool content once the job completes; on timeout it
returns the status JSON with `timedOut: true`. Status and `fs.job({ id })` content
is JSON with `id`, `tool`, `state` (`running`, `completed`, `failed`,
`cancelled`), `startedAt`, optional `finishedAt`/`error`, and `statusPath`;
`fs.job({ list: true })` returns `{ "jobs": [ ... ] }`, newest first. Jobs are
process-local and lost on server restart. Status files live under `/tmp/opencode/fs-jobs/<server-pid>/`
by default; set the plugin option `jobDir` to move them. The caps are global to
one server, not per session: eight jobs may run at once and 64 are retained,
evicting the oldest finished job and deleting its status file; finished jobs are
cleaned after one hour. A background start or `fs.job` call without a non-empty
session id fails with `invalid`. Jobs are visible only to the session that
started them; the `jobDir` path is validated component by component (an existing
symlink, non-directory component, or `/` is refused; missing components and the
final directory become `0700`), and status files are `0600`. This is deliberately
fail-closed: a benign path through a host symlink such as `/home` is rejected,
while the default `/tmp/opencode/fs-jobs/<pid>` path is unaffected. A component
swapped after validation is a residual TOCTOU gap. Status files omit the result,
raw error, and absolute status path. Each
in-memory result is capped at 1 MiB: longer text is truncated with
`[truncated]`/`truncated`/`originalBytes`, and oversized base64/binary output
becomes empty. Retaining 64 results can hold roughly 64 MiB in the server
process until eviction.

To check progress without blocking the session, call `fs.job({ id: job.jobId })`
for the current state, and call
`fs.job({ id: job.jobId, wait: true, timeoutMs: 600000 })` when you need the
result. You can also read the status file with
`fs.cat({ paths: [job.statusPath] })`:

```js
const status = JSON.parse(await tools.fs.job({ id: job.jobId }))
```

The optional wait plugin is listed in `opencode plugin list` as `wait-for`
(source `github:lcssos/opencode-wait-for-v2`). If it is installed, check for its
`tools.wait_for` tool (direct `wait_for` in hosts that expose direct tools) and
use it to wait on the status file without a blocking `fs.job` call:

```js
const result = JSON.parse(await tools.wait_for({
  condition: {
    type: "file_contains",
    path: job.statusPath,
    pattern: '"state":"(completed|failed|cancelled)"',
    regex: true,
  },
  timeout_ms: 600000,
  poll_ms: 500,
}))
if (result.matched) {
  const status = JSON.parse(await tools.fs.job({ id: job.jobId }))
}
```

If `tools.wait_for`/`wait_for` is not available, use
`fs.job({ id: job.jobId, wait: true, timeoutMs: 600000 })` instead. One wait
call with a timeout is the loop; check `matched`/`timedOut` (a timeout is a
normal result) rather than wrapping it in a polling loop.

A job that produces no text returns empty content from `fs.job wait`; verify the
effect with `fs.stat`, `fs.ls`, or `fs.diff`, and use `fs.job({ id })` for state.

## Orchestration notes

`execute` is the orchestration layer for every `fs` tool. Each batched call still
asserts its own `fs_<tool>` and `external_directory` permission, so fan-out does
not bypass permissions. Code Mode has no timers: use `background: true` for long
jobs and `fs.job({ id, wait: true, timeoutMs })` for a bounded wait, or
`tools.wait_for` (if the optional `wait-for` wait plugin is installed) to wait on
a job status file without blocking. Writes and
destructive operations may fan out too when their targets are independent. For
dependent ordering, write the awaits and branches in the same `execute` script
rather than returning to the model between calls.

## Performance

All `fs` I/O is asynchronous. Independent work is parallelized automatically
within each call, up to `os.availableParallelism()`: tree copies, hashing,
gzip/gunzip, grep reads, `find`/`du`/`grep -r`/`chmod -R`/`chown -R` traversal,
`diff -r`, `ls` formatting, `ps` /proc scans, and `split` writes. Do not
re-implement that internal concurrency; fan out separate tool calls only as
described in Batch independent calls.

The limit comes from the plugin `concurrency` option or
`OPENCODE_FS_CONCURRENCY`. CPU-bound `sort`, `sed`, and text diffing stay
single-threaded, so very large inputs use one core.

## Recipes

These are single-script patterns: run related operations together in one
`execute` call, combine independent calls with `Promise.all`, prefer `fs.pipe`
for line/byte transforms, and verify in the same script. Do not spend a model
turn per line.

```js
// complete one-call flow: discover, pipe, write, verify
const logs = String(await tools.fs.find({ paths: ["logs"], name: "*.log" }))
  .split("\n").filter(Boolean).sort()
await tools.fs.mkdir({ path: "out", parents: true })
const filtered = String(await tools.fs.pipe({
  stages: [
    { tool: "cat", args: { paths: logs } },
    { tool: "grep", args: { pattern: "ERROR", fixed: true } },
    { tool: "grep", args: { pattern: "IGNORE", fixed: true, invert: true } },
    { tool: "sort", args: { unique: true } },
  ],
  output: "out/errors.txt",
}))
const readBack = String(await tools.fs.cat({ paths: ["out/errors.txt"] }))
if (readBack !== filtered) throw new Error("pipe output mismatch")
// count from returned text; fs.wc over multiple paths adds a "total" row
const filteredCount = filtered.split("\n").filter(Boolean).length

// copy a tree and keep modes/timestamps
await tools.fs.cp({ sources: ["src"], destination: "backup", recursive: true, preserve: true })

// metadata and a human-readable listing
await tools.fs.stat({ paths: ["package.json"], format: "%n %s %a %y" })
await tools.fs.ls({ paths: ["dist"], long: true, human: true })

// find by name and size, then trash and verify in the same script
const stale = String(await tools.fs.find({ paths: ["."], name: "*.log", size: "+10M" }))
  .split("\n").filter(Boolean)
if (stale.length) await tools.fs.trash({ paths: stale })
const remaining = String(await tools.fs.find({ paths: ["."], name: "*.log", size: "+10M" }))
  .split("\n").filter(Boolean)

// create, list, and extract an archive
await tools.fs.tar({ mode: "create", archive: "dist.tgz", paths: ["dist"], gzip: true })
await tools.fs.tar({ mode: "list", archive: "dist.tgz" })
await tools.fs.tar({ mode: "extract", archive: "dist.tgz", directory: "out" })
await tools.fs.unzip({ archive: "bundle.zip", mode: "list" })

// compare two files
await tools.fs.diff({ left: "old.txt", right: "new.txt", unified: 3 })

// processes, binaries and archives
await tools.fs.ps({ command: "node", sortBy: "rss", limit: 5 })
await tools.fs.file({ paths: ["dist/app"] })
await tools.fs.cpio({ mode: "create", archive: "bundle.cpio", paths: ["dist"] })
await tools.fs.ar({ mode: "list", archive: "lib.a" })

// API call, then a verified download
await tools.fs.curl({ url: "https://api.github.com/repos/owner/repo/releases/latest" })
await tools.fs.curl({
  url: "https://example.com/tool-1.0.0.tgz",
  output: "tool-1.0.0.tgz",
  checksum: "sha256:<hex>",
  maxBytes: 50_000_000,
  background: true,
})
```

## Limits

- Linux only (`os: ["linux"]`); there is no Windows or macOS branch.
- `fs.sed` supports `s<delim>pattern<delim>replacement<delim>flags` with `g`,
  `i` and `p`. It is not a full sed interpreter.
- `fs.command` requires procage 0.17: Linux x64/arm64, glibc 2.28+, Linux 5.14+
  for `decidePath`, Node 22.22.2+. On Linux T2 the proxy needs `pidfd_getfd`; otherwise networking is
  disabled. IPv4 TCP is covered; non-DNS UDP/QUIC, transparent T1 IPv6 `AAAA`,
  and SNI/ECH inspection are not. External paths are denied until approved.
- `fs.find` has no arbitrary `-exec`; use `action: "delete"`/`"trash"` for the
  common cleanup case, or `fs.rm`/`fs.trash` separately.
- No `xz`, `zstd`, `7z`, `rar`, `chattr`, ACLs, xattrs, or `rsync`.
  `chown` and `dd` are available.
- `fs.tail` has bounded `follow` only; unbounded `tail -f` is not supported.
- `cp -a` preserves mode and timestamps but not ACLs or xattrs.
- `fs.tar`/`fs.zip` create from `input` or stdin; extraction is file-backed.
- `fs.curl` is HTTP(S) only: no FTP/SFTP, cookie jars, client
  certificates, proxies, multipart uploads, or resumable downloads.
- Only `fs.command` starts processes, and only names allowed by `fs_command`; `nohup`,
  `setsid`, and `timeout` wrappers are unavailable. `fs.kill` rejects pid 0,
  pid 1, and process groups.
- No ICMP ping. No ACL, xattr, or `chattr` support. `rsync`/`scp` are out of
  scope.
- `fs.comm` expects sorted input. `fs.ar` uses GNU short names (16 bytes max);
  `fs.cpio` writes newc with GNU 4-byte padding, reads both that and the prior
  3.x plugin padding, and rejects nonzero data after the trailer (concatenated
  archives); its fields must fit `0..0xffffffff`. `fs.dd` has no conversion
  flags.
  Archives store files, directories, and symlinks only; hard links, device
  nodes, and ACL/xattr metadata are dropped.
- `fs.tar` and `fs.cpio` create resolve relative `paths` under `directory`; an
  absolute source is named relative to `directory` first, then the project, else
  by basename (a traversing source also uses its basename).
- `fs.cp` fails closed on an existing symlink inside a recursive destination;
  `fs.mv` refuses a directory destination under the source, and EXDEV falls back
  to copy-then-remove that refuses a destination symlink. If nothing was copied
  or an entry was skipped, the source is kept and a partial destination remains.
- `fs.chown` refuses the sandbox root, ancestors, `/`, `$HOME`, and core system
  dirs before permission or mutation. `noDereference` canonicalizes the parent
  chain but leaves the final link, so `lchown` changes a final symlink itself.
- `fs.split` takes 1-16 suffix characters and fails with `invalid` before
  writing when the chunk count exceeds `26^n` (alphabetic) or `10^n`
  (`numeric`).
- `fs.curl` refuses a cross-origin redirect unless it is a bodyless `GET`/`HEAD`
  with only safe headers (`accept`, `accept-language`, `cache-control`,
  `pragma`, `range`, `user-agent`), and refuses an HTTPS to HTTP hop. A 303
  becomes a bodyless `GET` before that check; 301/302 rewrite `POST` after it;
  307/308 keep the method and body. `output` asks `external_directory` for the
  file's containing directory.
- Archive extraction plans every member, refuses an existing final symlink,
  applies the process umask to extracted file modes (strips setuid/setgid), and
  preserves sticky on directories. ZIP entries without a Unix mode default to
  `0644` files and `0755` directories before the umask. Directory modes are
  deduplicated by canonical target (last entry wins) and applied deepest-first.
  Ordinary mode changes use opened `O_NOFOLLOW` handles; an `EACCES` fallback for
  an unreadable existing directory uses guarded pathname `chmod`, keeping a
  final-component TOCTOU race. A bulk permission denial writes no members. A
  swapped parent, an existing destination hardlink, an OS error, or an abort can
  still redirect or partially write members.
  Archive create and extraction buffer the whole archive and each extracted
  member in memory, with no global archive-size cap.
- `fs.du` reports allocated blocks like `du`; use `fs.stat` with `%s` for
  apparent file bytes.
- `fs.trash` uses the XDG home trash only and refuses cross-device moves.
  Files under `/tmp` are usually on another filesystem; use a project path or a
  same-filesystem holding directory instead.
- `fs.mktemp` uses the OS temp directory unless `tmpdir` is supplied; an explicit `tmpdir` must already exist.
- `fs.mkdir` fails when the directory already exists unless `parents: true`,
  which makes an existing directory a no-op; check with `fs.stat` first when you
  need a hard answer.
- `fs.gunzip` needs `force` to overwrite the restored file; without `keep` it
  removes the `.gz` after decompressing.

## Paths and safety

- Paths resolve to their canonical target before permissions are asserted, so a
  symlink out of the project asks `external_directory` for the real location.
  Single-file output tools open the final component no-follow; `cp` rejects an
  existing symlink at a nested entry but its copy call is not no-follow. A
  parent directory swapped concurrently is still a TOCTOU gap, so treat the
  sandbox as a guardrail.
- Prefer `fs.mktemp` for scratch files, and treat a denied path as a blocker
  rather than routing around the permission.
- Symlinks are handled per command: `rm`/`mv` never follow the final link, `cp`
  follows a top-level destination link and gates its target but refuses to write
  through an existing symlink inside a recursive copy, and `stat`/`ls` use lstat
  unless asked to follow.
- The project root, its ancestors, `/`, `$HOME`, and core system directories are
  hard stops for destructive operations; `fs.chown` enforces them before
  permission or mutation.
- Archive extraction plans every member before writing and asserts one bulk
  permission check for all targets: a denied member means nothing is written.
  Existing final symlinks, absolute names, `..`, and escaping links are
  rejected. File modes apply the umask and strip setuid/setgid; directory modes
  preserve sticky. Directory modes are deduplicated by canonical target (last
  entry wins) and applied deepest-first. Ordinary mode changes use `O_NOFOLLOW`
  handles; an `EACCES` fallback uses guarded pathname `chmod` with a
  final-component TOCTOU race. A swapped parent, an existing destination
  hardlink, an OS error, or an abort can still redirect or partially write
  members.
- `rm` is permanent; prefer `trash` for recoverable deletes.
- Pass `recursive: true` only when you intend to remove a whole tree.

## Permissions

Command actions are `fs_<command>` (for example `fs_cp`). `fs_*` wildcards work
in agent rules. `fs.pipe` asserts each stage's action; a denied stage cannot be
hidden inside a pipeline. Do not work around a denied tool through another
execution path.

`fs.command` asserts `fs_command` with the executable name as its resource;
deny `*` for a closed set. It asks `external_directory` for a blocked path and
`fs_command_network` with each canonical host or IP procage's proxy offers to
the decider. There is no `*` fallback and no direct-IP mode; networking that
cannot use the proxy is disabled. There are no per-call grants and no shell.

`fs.curl` reuses the built-in `webfetch` permission (there is no `fs_curl`
action) with the requested URL as the resource, so one rule set covers both; each
redirect hop is checked against its URL. Nothing blocks localhost or private addresses by default.

## Returns, errors, and exit codes

- A normal call resolves to its **content text**: stdout decoded as UTF-8. The
  host attaches metadata beside it (`ok`, `exitCode`, `bytes`, `encoding`, and
  tool counters); in `execute` you see the content string, not that metadata.
  JSON *object* text is returned by direct `fs.command`, a background start,
  `fs.job` status/list/cancel or a timed-out `wait`, while
  `fs.ps({ format: "json" })` returns a JSON *array*. A completed
  `fs.job({ wait: true })` returns the original tool's content instead (its
  plain text, or that tool's own JSON). Every other tool returns plain text.
- Empty stdout means empty content. Many mutating tools succeed silently, for
  example `cp`, `mv`, `rm`, `touch`, `chmod`, `truncate`, `sed -i`, archive
  writes, and `fs.job wait` for them. Verify the effect with `fs.stat`,
  `fs.ls`, `fs.hash`, or `fs.diff`; do not read empty content as failure.
- Binary or NUL output is returned as **base64** when stdout contains a NUL byte
  in its first 8 KiB, with `metadata.encoding: "base64"`. That covers compressed
  data and NUL modes such as `fs.find({ print0: true })`,
  `fs.sort({ zeroTerminated: true })`, and `fs.shuf({ zeroTerminated: true })`.
  Prefer newline output; a pipe's final content is always decoded as UTF-8.
- `ERROR: ...` is a recoverable failure (`ERROR: Not found`, `ERROR: Invalid
  <tool> input: ...`, `ERROR: Unknown pipe stage: ...`); `BLOCKED: ...` is a
  sandbox hard stop. Both carry a stable `code` in metadata. Domain errors
  resolve as text; permission denials and host validation can reject the call
  instead.
- Exit code 1 is a normal result for `fs.grep` with no match, `fs.diff` with
  differences, `fs.mountpoint` on a non-mount, and `fs.pgrep` with no match.
  Do not retry those as failures.
- `fs.command` (direct call) content is JSON text for an object with `command`,
  `args`, `exitCode`, `signal`, `timedOut`, `aborted`, `sandboxBlocked`, `violations`,
  `network`, `networkMode`, `networkHosts`, `externalPaths`, `stdout`, and
  `stderr`, plus `networkReason` only when networking was disabled and `hint`
  when the sandbox blocked it. A non-zero exit is still a normal result. As a
  pipe stage it emits raw stdout instead.
- `fs.mktemp` prints the created path; `fs.ps`/`fs.pgrep` output is text, and
  `fs.ps({ format: "json" })` returns JSON text.

## Verification

Run verification in the same `execute` script as the operation, never in a
later turn or a second verification script. Use `fs.stat`, `fs.ls`, `fs.hash`,
`fs.cat`, or `fs.diff` to confirm the result. Do not verify with an external
command. If the script already returned check booleans, do not re-read the files
in a follow-up call. Report the tool result plus the verified state, such as
`copied: 1`, `found: 2`, or `differences: true`.

