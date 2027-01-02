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

Works with the
[`opencode-wait-for-v2`](https://github.com/lcssos/opencode-wait-for-v2)
plugin for condition-based waits, including background-job status files.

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

## Configuration

Add the plugin with options in `opencode.jsonc`:

```jsonc
{
  "plugins": [
    {
      "package": "opencode-fs-plugin",
      "options": {
        "commandPaths": [
          "/home/linuxbrew/.linuxbrew",
          "/home/linuxbrew/.linuxbrew/bin"
        ],
        "commandEnvVars": {
          "PYTHONDONTWRITEBYTECODE": "1",
          "HOMEBREW_NO_ANALYTICS": "1",
          "HOMEBREW_NO_ENV_HINTS": "1",
          "GOPATH": "{env:HOME}/.local/state/go",
          "GOBIN": "{env:HOME}/.local/bin",
          "DOCKER_HOST": "unix://{env:XDG_RUNTIME_DIR}/podman/podman.sock",
          "UV_LINK_MODE": "copy",
          "UV_LOCKED": "1"
        },
        "commandEnvFiles": ["{env:HOME}/.config/opencode/fs.env"],
        "concurrency": 8,
        "jobDir": "/tmp/opencode/fs-jobs"
      }
    }
  ]
}
```

| Option | Type | Description |
|---|---|---|
| `commandPaths` | `string[]` | Trusted absolute directories prepended to executable lookup and child `PATH`, for example Homebrew's `bin` and `sbin` directories. |
| `commandEnvVars` | `Record<string, string>` | Fixed environment entries added to every `fs.command` child. |
| `commandEnvFiles` | `string[]` | Ordered `.env` files loaded for each `fs.command` call; later files override earlier files. |
| `concurrency` | `number` | Maximum parallel I/O operations. Defaults to available CPU parallelism; `OPENCODE_FS_CONCURRENCY` is a fallback. |
| `jobDir` | `string` | Directory for background-job status files. Defaults to `/tmp/opencode/fs-jobs/<server-pid>/`. |

`commandPaths` entries must be absolute existing directories, must not be the filesystem root or project root, and grant read/exec access to their tree. Keep them narrow and trusted. `PATH` and `TMPDIR` are reserved and cannot be set in `commandEnvVars`, `commandEnvFiles`, or per-call `envVars`.

## Permissions

Each tool asserts `fs_<tool>`; `fs.curl` uses `webfetch`; `fs.command` uses `fs_command` and `fs_command_network`; `fs.pipe` stages assert their own tool permissions. External paths require `external_directory`. Permission rules are last-match-wins for both actions: with no `fs_command_network` rule a host is allowed by default, a `deny` for one host blocks only it, `deny *` blocks every host, and an `allow` after `deny *` re-allows just that host. Generic `*`-action rules do not govern network hosts; only patterns targeting `fs_command_network` (or the `fs_*` namespace) count. Settled allow/deny answers are cached plugin-side for the rest of the current user turn and asked again on the next turn.

A working setup this pattern is used with — deny everything by default, then allow trusted paths and executables:

```jsonc
{
  "permissions": [
    { "action": "external_directory", "resource": "*", "effect": "deny" },
    { "action": "external_directory", "resource": "/tmp/opencode/*", "effect": "allow" },
    { "action": "external_directory", "resource": "{env:HOME}/*", "effect": "ask" },
    { "action": "external_directory", "resource": "{env:HOME}/.cache/opencode/*", "effect": "allow" },
    { "action": "external_directory", "resource": "{env:HOME}/.config/opencode/*", "effect": "allow" },
    { "action": "external_directory", "resource": "{env:HOME}/.npm/*", "effect": "allow" },
    { "action": "external_directory", "resource": "{env:HOME}/.local/share/opencode/*", "effect": "allow" },
    { "action": "external_directory", "resource": "{env:HOME}/.local/state/opencode/*", "effect": "allow" },
    { "action": "external_directory", "resource": "/home/linuxbrew/.linuxbrew/*", "effect": "allow" },
    { "action": "fs_command", "resource": "*", "effect": "deny" },
    { "action": "fs_command", "resource": "aws", "effect": "allow" },
    { "action": "fs_command", "resource": "gh", "effect": "allow" },
    { "action": "fs_command", "resource": "node", "effect": "allow" },
    { "action": "fs_command", "resource": "nomad", "effect": "allow" },
    { "action": "fs_command", "resource": "nomad-pack", "effect": "allow" },
    { "action": "fs_command", "resource": "npm", "effect": "allow" },
    { "action": "fs_command", "resource": "npx", "effect": "allow" },
    { "action": "fs_command", "resource": "opencode", "effect": "allow" },
    { "action": "fs_command", "resource": "pip3", "effect": "allow" },
    { "action": "fs_command", "resource": "pipx", "effect": "allow" },
    { "action": "fs_command", "resource": "python3", "effect": "allow" },
    { "action": "fs_command", "resource": "uv", "effect": "allow" },
    { "action": "fs_command", "resource": "uvx", "effect": "allow" },
    { "action": "shell", "resource": "*", "effect": "deny" }
  ]
}
```

With no `fs_command_network` rules above, every host is allowed. To restrict egress, append specific rules (last match wins), for example deny one host, or deny all and re-allow one:

```jsonc
{
  "permissions": [
    { "action": "fs_command_network", "resource": "example.com", "effect": "deny" },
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

## License

EPL-2.0.

