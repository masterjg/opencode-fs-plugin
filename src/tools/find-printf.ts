import * as path from "node:path";
import { EIGHT, ONE, SIXTEEN, THOUSAND, TWO, ZERO } from "../core/numbers.js";
import type { EntryStats, MatchView } from "./find-match-types.js";
import { lookupGroup, lookupUser, modeString, num, typeName } from "../core/fsutil.js";
import { bitwiseAnd } from "../core/bitwise.js";
import type { DeepReadonly } from "../core/readonly.js";
import { fs } from "../core/runtime.js";
import { NO_VALUE } from "../core/absent.js";
import { OCTAL_7777 } from "../core/numbers-base.js";
import type { StatsFs } from "node:fs";

const FS_TYPES: Map<number, string> = new Map(
  "ef53=ext4,58465342=xfs,9123683e=btrfs,6969=nfs,ff534d42=cifs,fe534d42=smb2,01021994=tmpfs,794c7630=overlay,65735546=fuse,9fa0=proc,62656572=sysfs,1cd1=devtmpfs,01021997=9p,858458f6=ramfs,73717368=squashfs,2fc12fc1=zfs,4d44=vfat,2011bab0=exfat".split(",").map(
    (entry: string): [number, string] => {
      const at: number = entry.indexOf("=");
      return [Number.parseInt(entry.slice(ZERO, at), 16), entry.slice(at + ONE)];
    },
  ),
);
/**
 * Narrows a directive character to a supported time field.
 *
 * @param field - Directive character.
 * @returns The time field, or undefined when unsupported.
 */
const timeField = function timeField(field: string): "A" | "C" | "T" | undefined {
  return field === "A" || field === "C" || field === "T" ? field : NO_VALUE;
};
/**
 * Expands one backslash escape in a `-printf` format.
 *
 * @param escaped - Character following the backslash.
 * @returns The decoded character or the literal escape.
 */
const escapeChar = function escapeChar(escaped: string | undefined): string {
  if (escaped === "n") {return "\n";}
  if (escaped === "t") {return "\t";}
  if (escaped === "0") {return "\0";}
  if (escaped === "\\") {return "\\";}
  return `\\${escaped ?? ""}`;
};

/**
 * Renders a time field as whole epoch seconds.
 *
 * @param stats - Entry stats.
 * @param field - Time field letter.
 * @returns The epoch-seconds token.
 */
const epochSeconds = function epochSeconds(stats: DeepReadonly<EntryStats>, field: "A" | "C" | "T"): string {
  let value: number | bigint = stats.mtimeMs;
  if (field === "A") {value = stats.atimeMs;}
  else if (field === "C") {value = stats.ctimeMs;}
  return String(Math.floor(num(value) / THOUSAND));
};

/**
 * Expands one `%` directive starting at `index`.
 *
 * @param format - Whole format string.
 * @param index - Index of the `%` character.
 * @param stats - Entry stats.
 * @param values - Pre-rendered single-character tokens.
 * @returns The replacement text and the last consumed index.
 */
const formatDirective = function formatDirective(
  format: string,
  index: number,
  stats: DeepReadonly<EntryStats>,
  values: DeepReadonly<ReadonlyMap<string, string>>,
): { index: number ;text: string; } {
  const next: string | undefined = format[index + ONE];
  if (typeof next === "undefined") {return { index, text: "%" };}
  if (next === "%") {return { index: index + ONE, text: "%" };}
  const time: "A" | "C" | "T" | undefined = timeField(next);
  if (typeof time !== "undefined" && format[index + TWO] === "@") {
    return { index: index + TWO, text: epochSeconds(stats, time) };
  }
  return { index: index + ONE, text: values.get(next) ?? `%${next}` };
};
/**
 * Maps entry stats to a single GNU type letter.
 *
 * @param stats - Entry stats.
 * @returns `d`, `l`, `p`, `s` or `f` for a regular file.
 */
export const typeOf = function typeOf(stats: DeepReadonly<EntryStats>): string {
  if (stats.isDirectory()) {return "d";}
  if (stats.isSymbolicLink()) {return "l";}
  if (stats.isFIFO()) {return "p";}
  if (stats.isSocket()) {return "s";}
  return "f";
};
/**
 * Resolves and caches the filesystem type name for a device.
 *
 * @param full - Path used for the `statfs` probe.
 * @param cache - Per-run device-to-name cache.
 * @param device - Device number used as the cache key.
 * @returns The known name, a hex fallback, or `unknown`.
 */
export const filesystemType = async function filesystemType(
  full: string,
  cache: DeepReadonly<Map<string, string>>,
  device: number,
): Promise<string> {
  const key: string = String(device);
  const cached: string | undefined = cache.get(key);
  if (typeof cached !== "undefined") {return cached;}
  let name: string = "unknown";
  try {
    const fsStats: StatsFs = await fs.statfs(full);
    name = FS_TYPES.get(fsStats.type) ?? `0x${fsStats.type.toString(SIXTEEN)}`;
  } catch {
    /* Statfs is best effort: unknown hosts keep the numeric fallback */
  }
  cache.set(key, name);
  return name;
};
/**
 * Expands a `-printf` format string against one match.
 *
 * @param view - Match fields used by the format expansion.
 * @returns The expanded format string.
 */
const printfValues = async function printfValues(view: DeepReadonly<MatchView>): Promise<ReadonlyMap<string, string>> {
  const { depth, display, full, patterns, root, stats } = view;
  const link: string = stats.isSymbolicLink() ? await fs.readlink(full).catch((): string => "") : "";
  const relative: string = path.relative(root, full);
  return new Map<string, string>([
    ["a", stats.atime.toISOString()], ["A", stats.atime.toISOString()], ["b", String(num(stats.blocks))],
    ["c", stats.ctime.toISOString()], ["C", stats.ctime.toISOString()], ["d", String(depth)],
    ["D", String(num(stats.dev))], ["f", path.basename(display)], ["F", await filesystemType(full, patterns.fstypeCache, num(stats.dev))],
    ["g", String(num(stats.gid))], ["G", await lookupGroup(num(stats.gid))], ["h", path.dirname(display)],
    ["i", String(num(stats.ino))], ["k", String(Math.ceil(num(stats.blocks) / TWO))], ["l", link],
    ["m", bitwiseAnd(num(stats.mode), OCTAL_7777).toString(EIGHT)], ["M", modeString(stats)], ["n", String(num(stats.nlink))],
    ["p", display], ["P", relative], ["s", String(num(stats.size))],
    ["t", stats.mtime.toISOString()], ["T", stats.mtime.toISOString()], ["u", String(num(stats.uid))],
    ["U", await lookupUser(num(stats.uid))], ["y", typeOf(stats)], ["Y", typeName(stats)],
  ]);
};
/**
 * Expands a `-printf` format string against one match.
 *
 * @param view - Match fields used by the format expansion.
 * @returns The expanded format string.
 */
const printfFinal = async function printfFinal(view: DeepReadonly<MatchView>): Promise<string> {
  const { input, stats } = view;
  const values: ReadonlyMap<string, string> = await printfValues(view);
  const format: string = String(input.printf);
  let output: string = "";
  let index: number = ZERO;
  while (index < format.length) {
    const char: string = format.charAt(index);
    if (char === "\\") {
      output += escapeChar(format[index + ONE]);
      index += TWO;
      continue;
    }
    if (char !== "%") {
      output += char;
      index += ONE;
      continue;
    }
    const rendered: { index: number ;text: string; } = formatDirective(format, index, stats, values);
    output += rendered.text;
    index = rendered.index + ONE;
  }
  return output;
};

/**
 * Renders one match: the display path, or its `-printf` expansion.
 *
 * @param view - Rendered match fields.
 * @returns The display path or its `-printf` expansion.
 */
export const renderMatch = async function renderMatch(view: DeepReadonly<MatchView>): Promise<string> {
  if (typeof view.input.printf === "undefined") {return view.display;}
  return await printfFinal(view);
};
