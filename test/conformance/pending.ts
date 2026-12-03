/**
 * Registered tools still waiting for a conformance manifest.
 *
 * The gate fails when a registered tool is in neither MANIFESTS nor this list,
 * so new tools cannot silently skip conformance coverage. Remove entries here
 * as their manifests land.
 */
export const PENDING_TOOLS: readonly string[] = ["ar", "cpio", "gunzip", "gzip", "tar", "unzip", "zip", "dd", "diff", "head", "od", "split", "tee", "truncate", "touch", "chmod", "chown", "ln", "mkdir", "mktemp", "mountpoint", "mv", "rm", "rmdir", "trash", "find", "findmnt", "kill", "pgrep", "ps", "curl", "pipe", "job"];
