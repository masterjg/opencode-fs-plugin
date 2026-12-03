import { readFile } from "node:fs/promises";
import type { ConformanceManifest } from "../types.js";

const NAMES: readonly string[] = [
  "base64", "cat", "comm", "command", "cp", "cut", "fold", "grep", "nl", "paste", "rev", "sed", "shuf", "sort", "strings", "tac", "tail", "tr", "uniq", "wc",
  "date", "df", "du", "file", "hash", "id", "ls", "readlink", "stat", "sync", "uname", "uptime",
  "ln", "mkdir", "mv", "rm", "rmdir", "tee", "diff", "head", "mktemp", "od", "truncate", "chmod", "chown", "dd", "split", "touch",
  "findmnt", "kill", "mountpoint", "pgrep", "ps", "gzip", "gunzip", "unzip", "zip", "ar", "cpio", "tar", "find", "job", "pipe", "curl", "trash",
];

/**
 * Loads one JSON conformance manifest.
 *
 * @param name - Manifest file stem.
 * @returns Parsed manifest.
 */
async function load(name: string): Promise<ConformanceManifest> {
  const text: string = await readFile(new URL(`./${name}.json`, import.meta.url), "utf8");
  return JSON.parse(text) as ConformanceManifest;
}

const DATA: Record<string, ConformanceManifest> = Object.fromEntries(await Promise.all(NAMES.map(async (name: string) : Promise<readonly [string, ConformanceManifest]> => [name, await load(name)] as const)));

/** Every tool with a conformance manifest. */
export const MANIFESTS: readonly ConformanceManifest[] = Object.values(DATA);
