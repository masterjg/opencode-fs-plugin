/**
 * Registered tools still waiting for a conformance manifest.
 *
 * The gate fails when a registered tool is in neither MANIFESTS nor this list,
 * so new tools cannot silently skip conformance coverage. Remove entries here
 * as their manifests land.
 */
export const PENDING_TOOLS: readonly string[] = ["ar", "cpio", "gunzip", "gzip", "tar", "unzip", "zip", "dd", "diff", "head", "od", "split", "tee", "truncate", "touch", "chmod", "chown", "file", "hash", "ln", "ls", "mkdir", "mktemp", "mountpoint", "mv", "readlink", "rm", "rmdir", "stat", "sync", "trash", "date", "df", "du", "find", "findmnt", "id", "kill", "pgrep", "ps", "uname", "uptime", "curl", "pipe", "job"];
