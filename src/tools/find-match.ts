import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { StatsFs } from "node:fs";
import { FsError } from "../core/errors.js";
import { lookupGroup, lookupUser, modeString, num, typeName } from "../core/fsutil.js";

export interface NewerXY {
  x: "a" | "c" | "m" | "B";
  y: "a" | "c" | "m" | "B";
  value: number;
}

type Matcher = ((value: string) => boolean) | undefined;

/** Predicates resolved once per run from the tool input. */
export interface Patterns {
  nameMatch?: Matcher; inameMatch?: Matcher; pathMatch?: Matcher;
  lnameMatch?: Matcher; ilnameMatch?: Matcher;
  regex?: RegExp | undefined;
  iregex?: RegExp | undefined;
  newer?: number | undefined;
  newerXY?: NewerXY | undefined;
  samefile?: { dev: number; ino: number } | undefined;
  uid?: number | null | undefined;
  gid?: number | null | undefined;
  fstype?: string | undefined;
  fstypeCache: Map<string, string>;
}

/** The `find` input fields the per-entry predicates read. */
interface FindInput {
  type?: "f" | "d" | "l" | "p" | "s" | undefined;
  size?: string | undefined;
  mtime?: string | undefined;
  mmin?: string | undefined;
  empty?: boolean | undefined;
  perm?: string | undefined;
  links?: string | undefined;
  inum?: number | undefined;
  printf?: string | undefined;
}

type EntryStats = Awaited<ReturnType<typeof fs.lstat>>;

/** The per-entry input and resolved predicates shared by one scan. */
export interface ScanSettings<I extends FindInput = FindInput> {
  readonly input: I;
  readonly patterns: Patterns;
}

/** One rendered match with its display path and scan settings. */
export type MatchView<I extends FindInput = FindInput> = ScanSettings<I> & Readonly<{
  display: string;
  full: string;
}> & Readonly<{
  stats: EntryStats;
  root: string;
  depth: number;
}>;

const FS_TYPES = new Map<number, string>(
  "ef53=ext4,58465342=xfs,9123683e=btrfs,6969=nfs,ff534d42=cifs,fe534d42=smb2,01021994=tmpfs,794c7630=overlay,65735546=fuse,9fa0=proc,62656572=sysfs,1cd1=devtmpfs,01021997=9p,858458f6=ramfs,73717368=squashfs,2fc12fc1=zfs,4d44=vfat,2011bab0=exfat".split(",").map(
    (entry: string): [number, string] => {
      const at: number = entry.indexOf("=");
      return [Number.parseInt(entry.slice(0, at), 16), entry.slice(at + 1)];
    },
  ),
);

const TIME_FIELDS: { readonly a: "atimeMs"; readonly c: "ctimeMs"; readonly m: "mtimeMs"; readonly B: "birthtimeMs"; } = { a: "atimeMs", c: "ctimeMs", m: "mtimeMs", B: "birthtimeMs" } as const;

const SIZE_UNITS: Record<string, number> = { c: 1, w: 2, b: 512, k: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4, P: 1024 ** 5, E: 1024 ** 6 };

const SCALAR_CHECKS: readonly ((stats: EntryStats, input: FindInput) => boolean)[] = [
  (stats, input): boolean => input.type === undefined || typeOf(stats) === input.type,
  (stats, input): boolean => input.size === undefined || sizeMatches(stats, input.size),
  (stats, input): boolean => input.perm === undefined || (num(stats.mode) & 0o7777) === Number.parseInt(input.perm, 8),
  (stats, input): boolean => input.links === undefined || expressionMatches(num(stats.nlink), input.links, false),
  (stats, input): boolean => input.inum === undefined || num(stats.ino) === input.inum,
];

/**
 * Tests one entry against the string, metadata and content predicate groups.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param settings - Per-entry input and resolved predicates.
 * @returns True when every predicate passes.
 */
export async function matches(
  full: string,
  stats: EntryStats,
  settings: ScanSettings,
): Promise<boolean> {
  const base: string = path.basename(full);
  if (!stringMatches(full, base, settings.patterns)) return false;
  if (!metadataMatches(stats, settings)) return false;
  if (!await contentMatches(full, stats, settings)) return false;
  return true;
}

/**
 * Matches the name, path and regex predicates against the basename and path.
 *
 * @param full - Absolute entry path used by the path and regex predicates.
 * @param base - Basename used by the name and iname predicates.
 * @param patterns - Compiled matchers.
 * @returns True when every string predicate accepts the entry.
 */
function stringMatches(full: string, base: string, patterns: Patterns): boolean {
  const baseChecks: boolean[] = [
    patterns.nameMatch === undefined || patterns.nameMatch(base),
    patterns.inameMatch === undefined || patterns.inameMatch(base),
  ];
  const pathChecks: boolean[] = [
    patterns.pathMatch === undefined || patterns.pathMatch(full),
    patterns.regex === undefined || patterns.regex.test(full),
    patterns.iregex === undefined || patterns.iregex.test(full),
  ];
  return baseChecks.every(Boolean) && pathChecks.every(Boolean);
}

/**
 * Runs the cheap scalar, age, newer and owner predicate groups in order.
 *
 * @param stats - Entry stats.
 * @param settings - Per-entry input and resolved predicates.
 * @returns True when every metadata predicate passes.
 */
function metadataMatches(stats: EntryStats, settings: ScanSettings): boolean {
  return scalarMatches(stats, settings.input)
    && ageMatchesInput(stats, settings.input)
    && newerMatches(stats, settings.patterns)
    && ownerMatches(stats, settings.patterns);
}

/**
 * Runs every type, size, mode, link and inode check against one entry.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns True when every configured scalar check passes.
 */
const scalarMatches = (stats: EntryStats, input: FindInput): boolean =>
  SCALAR_CHECKS.every((check: (entryStats: EntryStats, entryInput: FindInput) => boolean): boolean => check(stats, input));

/**
 * Compares the entry size against a GNU `-size` expression.
 *
 * @param stats - Entry stats.
 * @param expression - Signed size expression such as `+10k`.
 * @returns True when the size comparison holds.
 */
function sizeMatches(stats: EntryStats, expression: string): boolean {
  const sign: 0 | 1 | -1 = expression.startsWith("+") ? 1 : expression.startsWith("-") ? -1 : 0;
  const body: string = sign === 0 ? expression : expression.slice(1);
  return compareSigned(sign, num(stats.size), parseFindSize(body));
}

/**
 * Applies a tri-state signed comparison.
 *
 * @param sign - 1 for `+`, -1 for `-`, 0 for equality.
 * @param actual - Measured value.
 * @param expected - Parsed threshold.
 * @returns True when the signed comparison holds.
 */
function compareSigned(sign: 0 | 1 | -1, actual: number, expected: number): boolean {
  if (sign === 1) return actual > expected;
  if (sign === -1) return actual < expected;
  return actual === expected;
}

/**
 * Checks the modification age against `-mtime` and `-mmin`.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns True when both age predicates pass.
 */
function ageMatchesInput(stats: EntryStats, input: FindInput): boolean {
  const elapsed: number = Date.now() - num(stats.mtimeMs);
  const windows: readonly (readonly [string | undefined, number])[] = [
    [input.mtime, 86_400_000],
    [input.mmin, 60_000],
  ];
  for (const [expression, unit] of windows) {
    if (expression !== undefined && !expressionMatches(elapsed / unit, expression, true)) return false;
  }
  return true;
}

/**
 * Checks the `-newer` and `-newerXY` reference-time predicates.
 *
 * @param stats - Entry stats.
 * @param patterns - Resolved predicates.
 * @returns True when the entry is newer than every reference.
 */
function newerMatches(stats: EntryStats, { newer, newerXY }: Patterns): boolean {
  if (newer !== undefined && num(stats.mtimeMs) <= newer) return false;
  if (newerXY !== undefined && timeValue(stats, newerXY.x) <= newerXY.value) return false;
  return true;
}

/**
 * Checks the same-file, uid and gid ownership predicates.
 *
 * @param stats - Entry stats.
 * @param patterns - Resolved predicates.
 * @returns True when the identity predicates accept the entry.
 */
function ownerMatches(stats: EntryStats, patterns: Patterns): boolean {
  if (patterns.samefile !== undefined) {
    if (num(stats.dev) !== patterns.samefile.dev || num(stats.ino) !== patterns.samefile.ino) return false;
  }
  if (!idMatches(patterns.uid, num(stats.uid))) return false;
  if (!idMatches(patterns.gid, num(stats.gid))) return false;
  return true;
}

/**
 * Compares a numeric id predicate where null means "no such name".
 *
 * @param expected - Requested id, null for an unknown name, or undefined.
 * @param actual - Entry id.
 * @returns True when the id predicate is absent or equal.
 */
function idMatches(expected: number | null | undefined, actual: number): boolean {
  if (expected === undefined) return true;
  if (expected === null) return false;
  return actual === expected;
}

/**
 * Runs the filesystem-reading predicates: emptiness, link target and fstype.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param settings - Per-entry input and resolved predicates.
 * @returns True when the content predicates pass.
 */
async function contentMatches(full: string, stats: EntryStats, { input, patterns }: ScanSettings): Promise<boolean> {
  if (input.empty === true && !await isEmpty(full, stats)) return false;
  if (!await targetMatches(full, stats, [patterns.lnameMatch, patterns.ilnameMatch])) return false;
  if (patterns.fstype === undefined) return true;
  return await fsTypeMatches(full, stats, patterns.fstype, patterns.fstypeCache);
}

/**
 * Reports whether a directory has no children or a non-directory has no bytes.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @returns True when the entry is empty.
 */
async function isEmpty(full: string, stats: EntryStats): Promise<boolean> {
  if (stats.isDirectory()) return (await fs.readdir(full)).length === 0;
  return num(stats.size) === 0;
}

/**
 * Checks a symlink target against the lname and ilname globs.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param matchers - Symlink-target glob matchers.
 * @returns True when no target predicate is set or the target matches.
 */
async function targetMatches(full: string, stats: EntryStats, matchers: readonly Matcher[]): Promise<boolean> {
  if (matchers.every((matcher: Matcher): boolean => matcher === undefined)) return true;
  if (!stats.isSymbolicLink()) return false;
  const target: string = await fs.readlink(full).catch((): string => "");
  return matchers.every((matcher: Matcher): boolean => matcher === undefined || matcher(target));
}

/**
 * Checks the device filesystem type against `-fstype`.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param fstype - Requested filesystem name.
 * @param cache - Per-run device-to-name cache.
 * @returns True when the device resolves to the requested name.
 */
async function fsTypeMatches(full: string, stats: EntryStats, fstype: string, cache: Map<string, string>): Promise<boolean> {
  const type: string = await filesystemType(full, cache, num(stats.dev));
  return type === fstype;
}

/**
 * Renders one match: the display path, or its `-printf` expansion.
 *
 * @param view - Rendered match fields.
 * @returns The display path or its `-printf` expansion.
 */
export async function renderMatch(view: MatchView): Promise<string> {
  if (view.input.printf === undefined) return view.display;
  return printf(view);
}

/**
 * Expands a `-printf` format string against one match.
 *
 * @param view - Match fields used by the format expansion.
 * @returns The expanded format string.
 */
async function printf({ display, full, root, depth, stats, input, patterns }: MatchView): Promise<string> {
  const link: string = stats.isSymbolicLink() ? await fs.readlink(full).catch((): string => "") : "";
  const relative: string = path.relative(root, full);
  const values: Record<string, string> = {
    p: display, f: path.basename(display), h: path.dirname(display), P: relative, s: String(num(stats.size)),
    m: (num(stats.mode) & 0o7777).toString(8), M: modeString(stats), y: typeOf(stats), Y: typeName(stats),
    i: String(num(stats.ino)), n: String(num(stats.nlink)), d: String(depth), l: link,
    b: String(num(stats.blocks)), k: String(Math.ceil(num(stats.blocks) / 2)), D: String(num(stats.dev)),
    F: await filesystemType(full, patterns.fstypeCache, num(stats.dev)),
    a: stats.atime.toISOString(), A: stats.atime.toISOString(), c: stats.ctime.toISOString(),
    C: stats.ctime.toISOString(), t: stats.mtime.toISOString(), T: stats.mtime.toISOString(),
    u: String(num(stats.uid)), U: await lookupUser(num(stats.uid)), g: String(num(stats.gid)), G: await lookupGroup(num(stats.gid)),
  };
  const format: string = String(input.printf);
  let output: string = "";
  let index: number = 0;
  while (index < format.length) {
    const char: string = format.charAt(index);
    if (char === "\\") {
      output += escapeChar(format[++index]);
      index += 1;
      continue;
    }
    if (char !== "%") {
      output += char;
      index += 1;
      continue;
    }
    const rendered: { text: string; index: number } = formatDirective(format, index, stats, values);
    output += rendered.text;
    index = rendered.index + 1;
  }
  return output;
}

/**
 * Expands one `%` directive starting at `index`.
 *
 * @param format - Whole format string.
 * @param index - Index of the `%` character.
 * @param stats - Entry stats.
 * @param values - Pre-rendered single-character tokens.
 * @returns The replacement text and the last consumed index.
 */
function formatDirective(
  format: string,
  index: number,
  stats: EntryStats,
  values: Record<string, string>,
): { text: string; index: number } {
  const next: string | undefined = format[index + 1];
  if (next === undefined) return { text: "%", index };
  if (next === "%") return { text: "%", index: index + 1 };
  const time: "A" | "C" | "T" | undefined = timeField(next);
  if (time !== undefined && format[index + 2] === "@") {
    return { text: epochSeconds(stats, time), index: index + 2 };
  }
  return { text: values[next] ?? `%${next}`, index: index + 1 };
}

/**
 * Narrows a directive character to a supported time field.
 *
 * @param field - Directive character.
 * @returns The time field, or undefined when unsupported.
 */
function timeField(field: string): "A" | "C" | "T" | undefined {
  return field === "A" || field === "C" || field === "T" ? field : undefined;
}

/**
 * Expands one backslash escape in a `-printf` format.
 *
 * @param escaped - Character following the backslash.
 * @returns The decoded character or the literal escape.
 */
function escapeChar(escaped: string | undefined): string {
  if (escaped === "n") return "\n";
  if (escaped === "t") return "\t";
  if (escaped === "0") return "\0";
  if (escaped === "\\") return "\\";
  return `\\${escaped ?? ""}`;
}

/**
 * Renders a time field as whole epoch seconds.
 *
 * @param stats - Entry stats.
 * @param field - Time field letter.
 * @returns The epoch-seconds token.
 */
function epochSeconds(stats: EntryStats, field: "A" | "C" | "T"): string {
  const value: number | bigint = field === "A" ? stats.atimeMs : field === "C" ? stats.ctimeMs : stats.mtimeMs;
  return String(Math.floor(num(value) / 1000));
}

/**
 * Reads one of the four GNU time fields as a numeric timestamp.
 *
 * @param stats - Entry stats.
 * @param field - Lowercase or uppercase time letter.
 * @returns Milliseconds for the requested field.
 */
export function timeValue(stats: EntryStats, field: "a" | "c" | "m" | "B"): number {
  const key: (typeof TIME_FIELDS)[typeof field] = TIME_FIELDS[field];
  const value: number | bigint = stats[key];
  return num(value);
}

/**
 * Maps entry stats to a single GNU type letter.
 *
 * @param stats - Entry stats.
 * @returns `d`, `l`, `p`, `s` or `f` for a regular file.
 */
function typeOf(stats: EntryStats): string {
  if (stats.isDirectory()) return "d";
  if (stats.isSymbolicLink()) return "l";
  if (stats.isFIFO()) return "p";
  if (stats.isSocket()) return "s";
  return "f";
}

/**
 * Parses a GNU `-size` number with its optional unit suffix.
 *
 * @param value - Unsigned size body.
 * @returns The size in bytes, rounded up.
 */
function parseFindSize(value: string): number {
  const match: RegExpExecArray | null = /^(\d+(?:\.\d+)?)([cwbkMGTPE]?)$/.exec(value);
  if (match === null) throw new FsError(`Invalid size: ${value}`, "invalid");
  const unit: string = String(match[2]);
  return Math.ceil(Number(match[1]) * (SIZE_UNITS[unit] ?? 1));
}

/**
 * Applies a signed numeric comparison, flooring on equality when asked.
 *
 * @param value - Actual value.
 * @param expression - Signed comparison expression.
 * @param whole - Whether an equality test floors the value first.
 * @returns True when the comparison holds.
 */
function expressionMatches(value: number, expression: string, whole: boolean): boolean {
  const actual: number = whole ? Math.floor(value) : value;
  if (expression.startsWith("+")) return actual > Number(expression.slice(1));
  if (expression.startsWith("-")) return actual < Number(expression.slice(1));
  return actual === Number(expression);
}

/**
 * Resolves and caches the filesystem type name for a device.
 *
 * @param full - Path used for the `statfs` probe.
 * @param cache - Per-run device-to-name cache.
 * @param device - Device number used as the cache key.
 * @returns The known name, a hex fallback, or `unknown`.
 */
async function filesystemType(
  full: string,
  cache: Map<string, string>,
  device: number,
): Promise<string> {
  const key: string = String(device);
  const cached: string | undefined = cache.get(key);
  if (cached !== undefined) return cached;
  let name: string = "unknown";
  try {
    const fsStats: StatsFs = await fs.statfs(full);
    name = FS_TYPES.get(fsStats.type) ?? `0x${fsStats.type.toString(16)}`;
  } catch {
    /* statfs is best effort: unknown hosts keep the numeric fallback */
  }
  cache.set(key, name);
  return name;
}
