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

The table below indexes every tool by area; detailed tool references follow in
alphabetical order. Arguments are named fields; optional arguments are marked
`Optional`, and enum arguments list their exact accepted values. Every tool
except `fs.job` also accepts `background`; pipe-stage arguments do not.

### Tool index

| Tool | Area | Description |
|---|---|---|
| [`fs.ar`](#fsar) | Archives & hashing | Create, extract, or list ar archives. |
| [`fs.base64`](#fsbase64) | Text | Encode or decode base64 text, with optional wrapping and garbage tolerance when decoding. |
| [`fs.cat`](#fscat) | Text | Print file contents or pipe stdin with optional line numbering, tab, and control-character formatting. |
| [`fs.chmod`](#fschmod) | Files & permissions | Change file modes with octal (`755`) or symbolic (`u=rwx,go=rx`) syntax. |
| [`fs.chown`](#fschown) | Files & permissions | Change file ownership by name or numeric ID. |
| [`fs.comm`](#fscomm) | Text | Compare two sorted files, optionally suppressing columns and changing the output delimiter. |
| [`fs.command`](#fscommand) | Commands & jobs | Run one allowlisted executable without a shell. |
| [`fs.cp`](#fscp) | Files & permissions | Copy files or directories. |
| [`fs.cpio`](#fscpio) | Archives & hashing | Create, extract, or list newc cpio archives. |
| [`fs.curl`](#fscurl) | System & network | Make HTTP(S) requests. |
| [`fs.cut`](#fscut) | Text | Select fields, characters, or bytes from each line. |
| [`fs.date`](#fsdate) | System & network | Format the current date or a supplied date. |
| [`fs.dd`](#fsdd) | Text | Copy bytes with configurable block size, count, skip, and seek. |
| [`fs.df`](#fsdf) | Paths & metadata | Report filesystem space or inode usage. |
| [`fs.diff`](#fsdiff) | Text | Compare files or directories in unified or brief form. |
| [`fs.du`](#fsdu) | Paths & metadata | Report allocated disk usage. |
| [`fs.file`](#fsfile) | Paths & metadata | Detect file type from content magic and optionally print MIME type. |
| [`fs.find`](#fsfind) | Paths & metadata | Find paths by name, path pattern, type, metadata, ownership, size, time, links, or filesystem. |
| [`fs.findmnt`](#fsfindmnt) | Paths & metadata | List mounted filesystems, optionally filtered by paths or filesystem type. |
| [`fs.fold`](#fsfold) | Text | Wrap lines at a width, optionally breaking at spaces. |
| [`fs.grep`](#fsgrep) | Text | Search text or files with optional regex, fixed-string, line, word, context, count, and filename options. |
| [`fs.gunzip`](#fsgunzip) | Archives & hashing | Decompress gzip files. |
| [`fs.gzip`](#fsgzip) | Archives & hashing | Gzip-compress files. |
| [`fs.hash`](#fshash) | Archives & hashing | Hash files or stdin with md5, sha1, sha256, or sha512; `algorithm` defaults to `sha256`. |
| [`fs.head`](#fshead) | Text | Print the beginning of files or stdin. |
| [`fs.id`](#fsid) | System & network | Print user, group, or supplemental group identity. |
| [`fs.job`](#fsjob) | Commands & jobs | Inspect, wait for, cancel, or list background jobs. |
| [`fs.kill`](#fskill) | System & network | Send a signal to processes by PID. |
| [`fs.ln`](#fsln) | Files & permissions | Create hard links, or symbolic links with `symbolic: true`. |
| [`fs.ls`](#fsls) | Paths & metadata | List directory contents, metadata, and sorted or classified names. |
| [`fs.mkdir`](#fsmkdir) | Files & permissions | Create directories. |
| [`fs.mktemp`](#fsmktemp) | Files & permissions | Create a temporary file or directory and print its path. |
| [`fs.mountpoint`](#fsmountpoint) | Paths & metadata | Check whether each path is a mount point. |
| [`fs.mv`](#fsmv) | Files & permissions | Move or rename files or directories. |
| [`fs.nl`](#fsnl) | Text | Number lines, optionally including blank lines, with configurable start, width, and separator. |
| [`fs.od`](#fsod) | Text | Display a hex and ASCII dump with offset, length, and width. |
| [`fs.paste`](#fspaste) | Text | Merge lines from multiple files. |
| [`fs.pgrep`](#fspgrep) | System & network | Find processes by pattern. |
| [`fs.pipe`](#fspipe) | Commands & jobs | Run registered `fs` tools sequentially as a byte pipeline. |
| [`fs.ps`](#fsps) | System & network | List processes with optional filtering, sorting, limits, JSON output, or no header. |
| [`fs.readlink`](#fsreadlink) | Paths & metadata | Print symlink targets or canonical paths. |
| [`fs.rev`](#fsrev) | Text | Reverse characters in each line. |
| [`fs.rm`](#fsrm) | Files & permissions | Remove files or directories permanently. |
| [`fs.rmdir`](#fsrmdir) | Files & permissions | Remove empty directories. |
| [`fs.sed`](#fssed) | Text | Apply `s/pattern/replacement/flags` substitutions. |
| [`fs.shuf`](#fsshuf) | Text | Randomize line order, optionally printing only a leading count. |
| [`fs.sort`](#fssort) | Text | Sort lines with numeric, human, version, unique, check, key, and field options. |
| [`fs.split`](#fssplit) | Text | Split input into chunks by lines or bytes. |
| [`fs.stat`](#fsstat) | Paths & metadata | Show file or filesystem status, including mode, owner, size, timestamps, and mount details. |
| [`fs.strings`](#fsstrings) | Text | Extract printable ASCII strings from files or stdin. |
| [`fs.sync`](#fssync) | Paths & metadata | Flush file data and metadata (`fsync`) for files or directories. |
| [`fs.tac`](#fstac) | Text | Reverse line order. |
| [`fs.tail`](#fstail) | Text | Print the end of files or stdin, or follow a single file with bounded timeout and size. |
| [`fs.tar`](#fstar) | Archives & hashing | Create, extract, or list tar archives, optionally with gzip. |
| [`fs.tee`](#fstee) | Text | Write stdin or `content` to files and pass it through. |
| [`fs.touch`](#fstouch) | Files & permissions | Create files or update access/modification times. |
| [`fs.tr`](#fstr) | Text | Translate, delete, or squeeze characters with ranges and character classes. |
| [`fs.trash`](#fstrash) | Files & permissions | Move paths to the XDG home trash. |
| [`fs.truncate`](#fstruncate) | Files & permissions | Set file size. |
| [`fs.uname`](#fsuname) | System & network | Print kernel, hostname, release, version, or machine information. |
| [`fs.uniq`](#fsuniq) | Text | Filter adjacent duplicate or unique lines. |
| [`fs.unzip`](#fsunzip) | Archives & hashing | Extract or list ZIP archives. |
| [`fs.uptime`](#fsuptime) | System & network | Print system uptime and optional load averages. |
| [`fs.wc`](#fswc) | Text | Count lines, words, bytes, or characters, or report maximum line length. |
| [`fs.zip`](#fszip) | Archives & hashing | Create ZIP archives. |

### fs.ar

Create, extract, or list ar archives. Create needs `paths`; GNU short names support up to 16 bytes.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | Archive path. (min length: 1) |
| `directory` | `string` | Optional | Extraction directory. Default: current. |
| `members` | `string[]` | Optional | Only these members. |
| `mode` | `enum(create, list, extract)` | Required | Operation. |
| `paths` | `string[]` | Optional | Files to archive (create). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.base64

Encode or decode base64 text, with optional wrapping and garbage tolerance when decoding. `wrap: 0` disables wrapping.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `decode` | `boolean` | Optional | Decode base64 instead of encoding (`-d`). |
| `ignoreGarbage` | `boolean` | Optional | Drop non-base64 characters while decoding (`-i`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `wrap` | `integer` | Optional | Encoded line width; 0 disables wrapping. Default: 76. (min 0, max 4096) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.command

Run one allowlisted executable without a shell. `command` is a bare executable name; `args` are literal argv; `cwd` defaults to the project root; `timeoutMs` defaults to 120000; `envVars` overlays configured environment values for this call.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `args` | `string[]` | Optional | Arguments passed verbatim to the executable. |
| `command` | `string` | Required | Allowlisted executable name, without a path or shell syntax. (min length: 1) |
| `cwd` | `string` | Optional | Working directory inside the project; default project root. (min length: 1) |
| `envVars` | `object` | Optional | Per-call environment overlay: object mapping names to string values. Same validation as plugin options; `PATH` and `TMPDIR` are refused. |
| `stdin` | `string` | Optional | Text for stdin when the tool is not used in a pipe. |
| `timeoutMs` | `integer` | Optional | Timeout in milliseconds; default 120000. (min 100, max 600000) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.date

Format the current date or a supplied date. `value` accepts parsed date text or `@epoch`; `format` defaults to `iso`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `format` | `enum(iso, unix, rfc, date)` | Optional | Output style. Default: iso. |
| `utc` | `boolean` | Optional | Use UTC (`-u`). |
| `value` | `string` | Optional | Date string parsed by Date.parse, or @epoch seconds (`-d`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.df

Report filesystem space or inode usage. With `all: true` and no explicit `paths`, lists every mounted filesystem including pseudo filesystems.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `all` | `boolean` | Optional | List all mounted filesystems, including pseudo filesystems, when `paths` is omitted (`-a`). |
| `human` | `boolean` | Optional | Human-readable sizes (`-h`). |
| `inodes` | `boolean` | Optional | Report inode usage (`-i`). |
| `paths` | `string[]` | Optional | Filesystems to report. Default: ['.']. |
| `printType` | `boolean` | Optional | Print the filesystem type (`-T`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.file

Detect file type from content magic and optionally print MIME type.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `mime` | `boolean` | Optional | Print MIME types instead of descriptions. |
| `paths` | `string[]` | Required | Files to inspect. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.findmnt

List mounted filesystems, optionally filtered by paths or filesystem type.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `fsType` | `string` | Optional | Only this filesystem type. |
| `noHeader` | `boolean` | Optional | Omit the header row. |
| `paths` | `string[]` | Optional | Only mounts containing these paths. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.fold

Wrap lines at a width, optionally breaking at spaces.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files to wrap. Omit to read stdin. |
| `spaces` | `boolean` | Optional | Break at spaces when possible (`-s`). |
| `width` | `integer` | Optional | Maximum line width. Default: 80 (`-w`). (min 1, max 10000) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.gunzip

Decompress gzip files. Input must end with `suffix`; removes the source unless `keep`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `force` | `boolean` | Optional | Overwrite existing output (`-f`). |
| `keep` | `boolean` | Optional | Keep the input file (`-k`). |
| `paths` | `string[]` | Optional | Files to decompress. Omit to read stdin. |
| `stdout` | `boolean` | Optional | Write decompressed data to stdout (`-c`). |
| `suffix` | `string` | Optional | Expected compressed suffix; default `.gz`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.gzip

Gzip-compress files. In file mode, writes `<name>.gz` and removes the source unless `keep`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `force` | `boolean` | Optional | Overwrite existing output (`-f`). |
| `keep` | `boolean` | Optional | Keep the input file (`-k`). |
| `level` | `integer` | Optional | Compression level 0–9; default 6. (min 0, max 9) |
| `paths` | `string[]` | Optional | Files to compress. Omit to read stdin. |
| `stdout` | `boolean` | Optional | Write compressed data to stdout (`-c`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.hash

Hash files or stdin with md5, sha1, sha256, or sha512; `algorithm` defaults to `sha256`. Canonical file field is `files`; `paths` and `path` are aliases. Omit files to hash stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `algorithm` | `enum(md5, sha1, sha256, sha512)` | Optional | Hash algorithm. Default: sha256. |
| `files` | `string[]` | Optional | Files to hash. Canonical file field; `paths` and `path` are aliases. Omit to hash stdin. |
| `path` | `string` | Optional | Alias for a single element of `files`. (min length: 1) |
| `paths` | `string[]` | Optional | Alias for `files`. |
| `tag` | `boolean` | Optional | Use BSD-style tagged output (`--tag`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.id

Print user, group, or supplemental group identity.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `only` | `enum(user, group, groups)` | Optional | Print only uid, gid, or group list (`-u`, `-g`, `-G`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.mkdir

Create directories. Use `path` or `paths`, not both. An existing directory is an error unless `parents: true`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `mode` | `string` | Optional | Permission mode, like `755` or `u=rwx,go=rx`. |
| `parents` | `boolean` | Optional | Create missing parents like `mkdir -p`. Default: false. |
| `path` | `string` | Optional | Directory path. Use `path` or `paths`, not both. (min length: 1) |
| `paths` | `string[]` | Optional | Directory paths (min 1). Use `path` or `paths`, not both. (min items: 1) |
| `verbose` | `boolean` | Optional | Report the created directory like `mkdir -v`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.mktemp

Create a temporary file or directory and print its path. The template must end with at least three `X`; `suffix` is one path component; an explicit `tmpdir` must already exist.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `directory` | `boolean` | Optional | Create a directory instead of a file (`-d`). |
| `suffix` | `string` | Optional | Suffix to append. |
| `template` | `string` | Optional | Template containing at least 3 X characters. Default: tmp.XXXXXXXXXX. |
| `tmpdir` | `string` | Optional | Directory for the temporary path (`-p`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.mountpoint

Check whether each path is a mount point. Returns exit code 1 when a path is not a mount point.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Required | Paths to test. (min items: 1) |
| `quiet` | `boolean` | Optional | Print nothing; use the exit code (`-q`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.nl

Number lines, optionally including blank lines, with configurable start, width, and separator.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `all` | `boolean` | Optional | Number blank lines too (`-ba`). |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `separator` | `string` | Optional | Number separator (`-s`). Default: tab. |
| `start` | `integer` | Optional | First line number (`-v`). Default: 1. (min 1) |
| `width` | `integer` | Optional | Number width (`-w`). Default: 6. (min 1, max 20) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.od

Display a hex and ASCII dump with offset, length, and width.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `length` | `integer` | Optional | Maximum bytes to dump. (min 1) |
| `offset` | `integer` | Optional | Start byte offset. Default: 0. (min 0) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `width` | `integer` | Optional | Bytes per line. Default: 16. (min 1, max 64) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.paste

Merge lines from multiple files.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `delimiters` | `string` | Optional | Delimiter cycle. Default: tab. |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `serial` | `boolean` | Optional | Paste one file at a time (`-s`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.pipe

Run registered `fs` tools sequentially as a byte pipeline. Stage names are short (`cat`, not `fs.cat`); `output` and `append` act as a final `tee`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `append` | `boolean` | Optional | Append to output instead of overwriting, like `>> file`. |
| `input` | `string` | Optional | Initial stdin text when the first stage reads from stdin. |
| `output` | `string` | Optional | Write final stdout to this file, like `> file`. |
| `stages` | `object[]` | Required | Ordered pipeline stages, each an object with `tool` (short tool name) and optional `args` matching that tool's schema. (min items: 1, max items: 50) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.readlink

Print symlink targets or canonical paths. Modes: `raw` (default), `canonical` (`-f`), `existing` (`-e`), `missing` (`-m`).

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `mode` | `enum(raw, canonical, existing, missing)` | Optional | Resolution mode: `raw` prints the symlink target; `canonical` resolves existing paths (`-f`); `existing` requires the target to exist (`-e`); `missing` canonicalizes even when components are missing (`-m`). Default: `raw`. |
| `noNewline` | `boolean` | Optional | Do not append a newline (`-n`). |
| `paths` | `string[]` | Required | Paths whose symlink targets or canonical paths to print. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.rev

Reverse characters in each line.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.rm

Remove files or directories permanently. Directories need `recursive` (or `dir` for empty directories).

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `dir` | `boolean` | Optional | Remove empty directories like `rm -d`. |
| `force` | `boolean` | Optional | Ignore missing files and never prompt (`-f`). |
| `paths` | `string[]` | Required | Files, symlinks or directories to remove, like `rm FILE...`. (min items: 1) |
| `recursive` | `boolean` | Optional | Remove directories and their contents recursively (`-r`, `-R`). |
| `verbose` | `boolean` | Optional | Report each removed path like `rm -v`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.rmdir

Remove empty directories.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `ignoreNonEmpty` | `boolean` | Optional | Ignore non-empty directories like `--ignore-fail-on-non-empty`. |
| `parents` | `boolean` | Optional | Remove now-empty parent directories like `rmdir -p`. |
| `paths` | `string[]` | Required | Empty directories to remove, like `rmdir DIR...`. (min items: 1) |
| `verbose` | `boolean` | Optional | Report each removed directory like `rmdir -v`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.shuf

Randomize line order, optionally printing only a leading count.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `headCount` | `integer` | Optional | Print only this many lines (`-n`). (min 1) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `zeroTerminated` | `boolean` | Optional | NUL-separated records (`-z`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.strings

Extract printable ASCII strings from files or stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `minLength` | `integer` | Optional | Minimum printable run length. Default: 4. (min 1, max 255) |
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.sync

Flush file data and metadata (`fsync`) for files or directories.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files or directories to fsync. Default: ['.']. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.tac

Reverse line order.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `paths` | `string[]` | Optional | Files to read. Omit to read stdin. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.tee

Write stdin or `content` to files and pass it through. Needs `paths`, `content`, or stdin.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `append` | `boolean` | Optional | Append instead of overwriting (`-a`). |
| `content` | `string` | Optional | Text to write when no stdin is available. |
| `path` | `string` | Optional | Alias for a single element of `paths`. (min length: 1) |
| `paths` | `string[]` | Optional | Files to write. Empty means pass through only. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.trash

Move paths to the XDG home trash. Refuses cross-device moves.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `force` | `boolean` | Optional | Trash even when a target looks unusual. |
| `paths` | `string[]` | Required | Paths to move to the XDG home trash. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.truncate

Set file size. `size` or `reference` is required. `size` accepts values such as `10M` or relative `+1K`/`-1K`; `noDereference` leaves symlinks unchanged.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `noCreate` | `boolean` | Optional | Do not create missing files (`-c`). |
| `noDereference` | `boolean` | Optional | Do not follow a final symlink (`-o`); symlinks are left unchanged. |
| `paths` | `string[]` | Required | Paths whose size to change. (min items: 1) |
| `reference` | `string` | Optional | Use another file's size (`-r`). |
| `size` | `string` | Optional | Target size, optionally relative with a leading `+` or `-`, e.g. `10M`. |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.uname

Print kernel, hostname, release, version, or machine information.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `kernel` | `boolean` | Optional | Print the kernel name (`-s`). |
| `machine` | `boolean` | Optional | Print the machine hardware name (`-m`). |
| `nodename` | `boolean` | Optional | Print the hostname (`-n`). |
| `release` | `boolean` | Optional | Print the kernel release (`-r`). |
| `version` | `boolean` | Optional | Print the kernel version (`-v`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.unzip

Extract or list ZIP archives. `mode` defaults to `extract`.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | ZIP archive to read. (min length: 1) |
| `directory` | `string` | Optional | Destination directory (`-d`). |
| `mode` | `enum(extract, list)` | Optional | Operation. Default: extract. |
| `noOverwrite` | `boolean` | Optional | Never overwrite (`-n`). |
| `overwrite` | `boolean` | Optional | Overwrite existing files (`-o`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.uptime

Print system uptime and optional load averages.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `loadAverage` | `boolean` | Optional | Append the 1/5/15-minute load averages. |
| `pretty` | `boolean` | Optional | Human-readable duration instead of seconds (`-p`). |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

### fs.zip

Create ZIP archives.

| Argument | Type | Requirement | Description |
|---|---|---|---|
| `archive` | `string` | Required | ZIP archive to create. (min length: 1) |
| `input` | `string` | Optional | Text data to archive when paths are omitted. |
| `level` | `integer` | Optional | Compression level. (min 0, max 9) |
| `member` | `string` | Optional | Archive member name for stream input. |
| `paths` | `string[]` | Optional | Files or directories to add to the archive. (min items: 1) |
| `background` | `boolean` | Optional | Run in the background and return a job id and status-file path; see [Background jobs](#background-jobs). |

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

