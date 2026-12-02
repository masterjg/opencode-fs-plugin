import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { StatsFs } from "node:fs";
import { FsError } from "../core/errors.js";
import { lookupGroup, lookupUser, modeString, num, typeName } from "../core/fsutil.js";

export interface NewerXY {
  x: "a" | "c" | "m" | "B";
  y: "a" | "c" | "m" | "B";
  value: number;
}

/** Predicates resolved once per run from the tool input. */
export interface Patterns {
  nameMatch?: ((value: string) => boolean) | undefined;
  inameMatch?: ((value: string) => boolean) | undefined;
  pathMatch?: ((value: string) => boolean) | undefined;
  lnameMatch?: ((value: string) => boolean) | undefined;
  ilnameMatch?: ((value: string) => boolean) | undefined;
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

const FS_TYPES: Map<number, string> = new Map<number, string>([
  [0xef53, "ext4"],
  [0x01021994, "tmpfs"],
  [0x794c7630, "overlay"],
  [0x58465342, "xfs"],
  [0x9123683e, "btrfs"],
  [0x6969, "nfs"],
  [0xff534d42, "cifs"],
  [0xfe534d42, "smb2"],
  [0x65735546, "fuse"],
  [0x01021997, "9p"],
  [0x858458f6, "ramfs"],
  [0x9fa0, "proc"],
  [0x62656572, "sysfs"],
  [0x1cd1, "devtmpfs"],
  [0x73717368, "squashfs"],
  [0x2fc12fc1, "zfs"],
  [0x4d44, "vfat"],
  [0x2011bab0, "exfat"],
]);

const TIME_FIELDS: { readonly a: "atimeMs"; readonly c: "ctimeMs"; readonly m: "mtimeMs"; readonly B: "birthtimeMs"; } = {
  a: "atimeMs",
  c: "ctimeMs",
  m: "mtimeMs",
  B: "birthtimeMs",
} as const;

/**
 * Report whether one entry passes every predicate, in the documented order.
 * The order matters: later predicates may read the filesystem, so the cheap
 * string checks run first and an earlier rejection skips them.
 * @primary
 *
 * @param {string} full
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @param {Patterns} patterns
 * @param {number} _depth
 * @returns {Promise<boolean>}
 */
export async function matches(
  full: string,
  stats: EntryStats,
  input: FindInput,
  patterns: Patterns,
  _depth: number,
): Promise<boolean> {
  const base: string = path.basename(full);
  if (!stringMatches(
    full,
    base,
    patterns,
  )) return false;
  if (!metadataMatches(
    stats,
    input,
    patterns,
  )) return false;
  if (!await contentMatches(
    full,
    stats,
    input,
    patterns,
  )) return false;
  return true;
}

/**
 * @param {string} full
 * @param {string} base
 * @param {Patterns} patterns
 * @returns {boolean}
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
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @param {Patterns} patterns
 * @returns {boolean}
 */
function metadataMatches(stats: EntryStats, input: FindInput, patterns: Patterns): boolean {
  if (!typeAndSizeMatches(stats, input)) return false;
  if (!ageMatchesInput(stats, input)) return false;
  if (!modeMatches(stats, input)) return false;
  if (!newerMatches(stats, patterns)) return false;
  if (!ownerMatches(stats, patterns)) return false;
  if (!countMatchesInput(stats, input)) return false;
  return true;
}

/**
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @returns {boolean}
 */
function modeMatches(stats: EntryStats, input: FindInput): boolean {
  if (input.perm === undefined) return true;
  return (num(stats.mode) & 0o7777) === Number.parseInt(input.perm, 8);
}

/**
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @returns {boolean}
 */
function countMatchesInput(stats: EntryStats, input: FindInput): boolean {
  if (input.links !== undefined && !countMatches(num(stats.nlink), input.links)) return false;
  if (input.inum !== undefined && num(stats.ino) !== input.inum) return false;
  return true;
}

/**
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @returns {boolean}
 */
function typeAndSizeMatches(stats: EntryStats, input: FindInput): boolean {
  if (input.type !== undefined && typeOf(stats) !== input.type) return false;
  if (input.size !== undefined && !sizeMatches(stats, input.size)) return false;
  return true;
}

/**
 * @param {EntryStats} stats
 * @param {string} expression
 * @returns {boolean}
 */
function sizeMatches(stats: EntryStats, expression: string): boolean {
  const sign: 0 | 1 | -1 = expression.startsWith("+") ? 1 : expression.startsWith("-") ? -1 : 0;
  const body: string = sign === 0 ? expression : expression.slice(1);
  return compareSigned(
    sign,
    num(stats.size),
    parseFindSize(body),
  );
}

/**
 * @param {-1 | 0 | 1} sign
 * @param {number} actual
 * @param {number} expected
 * @returns {boolean}
 */
function compareSigned(sign: 0 | 1 | -1, actual: number, expected: number): boolean {
  if (sign === 1) return actual > expected;
  if (sign === -1) return actual < expected;
  return actual === expected;
}

/**
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @returns {boolean}
 */
function ageMatchesInput(stats: EntryStats, input: FindInput): boolean {
  if (input.mtime !== undefined) {
    const age: number = (Date.now() - num(stats.mtimeMs)) / 86_400_000;
    if (!ageMatches(age, input.mtime)) return false;
  }
  if (input.mmin !== undefined) {
    const age: number = (Date.now() - num(stats.mtimeMs)) / 60_000;
    if (!ageMatches(age, input.mmin)) return false;
  }
  return true;
}

/**
 * @param {EntryStats} stats
 * @param {Patterns} patterns
 * @returns {boolean}
 */
function newerMatches(stats: EntryStats, patterns: Patterns): boolean {
  if (patterns.newer !== undefined && num(stats.mtimeMs) <= patterns.newer) return false;
  if (patterns.newerXY !== undefined && timeValue(stats, patterns.newerXY.x) <= patterns.newerXY.value) return false;
  return true;
}

/**
 * @param {EntryStats} stats
 * @param {Patterns} patterns
 * @returns {boolean}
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
 * @param {null | number | undefined} expected
 * @param {number} actual
 * @returns {boolean}
 */
function idMatches(expected: number | null | undefined, actual: number): boolean {
  if (expected === undefined) return true;
  if (expected === null) return false;
  return actual === expected;
}

/**
 * @param {string} full
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @param {Patterns} patterns
 * @returns {Promise<boolean>}
 */
async function contentMatches(
  full: string,
  stats: EntryStats,
  input: FindInput,
  patterns: Patterns,
): Promise<boolean> {
  if (input.empty === true && !await isEmpty(full, stats)) return false;
  if (!await targetMatches(
    full,
    stats,
    patterns,
  )) return false;
  if (!await fsTypeMatches(
    full,
    stats,
    patterns,
  )) return false;
  return true;
}

/**
 * @param {string} full
 * @param {EntryStats} stats
 * @returns {Promise<boolean>}
 */
async function isEmpty(full: string, stats: EntryStats): Promise<boolean> {
  if (stats.isDirectory()) return (await fs.readdir(full)).length === 0;
  return num(stats.size) === 0;
}

/**
 * @param {string} full
 * @param {EntryStats} stats
 * @param {Patterns} patterns
 * @returns {Promise<boolean>}
 */
async function targetMatches(full: string, stats: EntryStats, patterns: Patterns): Promise<boolean> {
  if (!hasTargetPattern(patterns)) return true;
  if (!stats.isSymbolicLink()) return false;
  const target: string = await fs.readlink(full).catch(() : string => "");
  if (patterns.lnameMatch !== undefined && !patterns.lnameMatch(target)) return false;
  if (patterns.ilnameMatch !== undefined && !patterns.ilnameMatch(target)) return false;
  return true;
}

/**
 * @param {Patterns} patterns
 * @returns {boolean}
 */
function hasTargetPattern(patterns: Patterns): boolean {
  return patterns.lnameMatch !== undefined || patterns.ilnameMatch !== undefined;
}

/**
 * @param {string} full
 * @param {EntryStats} stats
 * @param {Patterns} patterns
 * @returns {Promise<boolean>}
 */
async function fsTypeMatches(full: string, stats: EntryStats, patterns: Patterns): Promise<boolean> {
  if (patterns.fstype === undefined) return true;
  const type: string = await filesystemType(
    full,
    stats,
    patterns.fstypeCache,
  );
  return type === patterns.fstype;
}

/**
 * Render one match: the display path, or its `-printf` expansion.
 *
 * @param {string} display
 * @param {string} full
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @param {Patterns} patterns
 * @param {string} root
 * @param {number} depth
 * @returns {Promise<string>}
 */
export async function renderMatch(
  display: string,
  full: string,
  stats: EntryStats,
  input: FindInput,
  patterns: Patterns,
  root: string,
  depth: number,
): Promise<string> {
  if (input.printf === undefined) return display;
  return printf(
    display,
    full,
    stats,
    input,
    patterns,
    root,
    depth,
  );
}

/**
 * @param {string} display
 * @param {string} full
 * @param {EntryStats} stats
 * @param {FindInput} input
 * @param {Patterns} patterns
 * @param {string} root
 * @param {number} depth
 * @returns {Promise<string>}
 */
async function printf(
  display: string,
  full: string,
  stats: EntryStats,
  input: FindInput,
  patterns: Patterns,
  root: string,
  depth: number,
): Promise<string> {
  const link: string = stats.isSymbolicLink() ? await fs.readlink(full).catch(() : string => "") : "";
  const relative: string = path.relative(root, full);
  const values: Record<string, string> = {
    p: display,
    f: path.basename(display),
    h: path.dirname(display),
    P: relative,
    s: String(num(stats.size)),
    m: (num(stats.mode) & 0o7777).toString(8),
    M: modeString(stats),
    u: String(num(stats.uid)),
    U: await lookupUser(num(stats.uid)),
    g: String(num(stats.gid)),
    G: await lookupGroup(num(stats.gid)),
    y: typeOf(stats),
    Y: typeName(stats),
    i: String(num(stats.ino)),
    n: String(num(stats.nlink)),
    d: String(depth),
    l: link,
    b: String(num(stats.blocks)),
    k: String(Math.ceil(num(stats.blocks) / 2)),
    D: String(num(stats.dev)),
    F: await filesystemType(
      full,
      stats,
      patterns.fstypeCache,
    ),
    a: stats.atime.toISOString(),
    A: stats.atime.toISOString(),
    c: stats.ctime.toISOString(),
    C: stats.ctime.toISOString(),
    t: stats.mtime.toISOString(),
    T: stats.mtime.toISOString(),
  };
  const format: string = String(input.printf);
  let output: string = "";
  for (let index: number = 0; index < format.length; index++) {
    const char: string = format.charAt(index);
    if (char === "\\") {
      output += escapeChar(format[++index]);
      continue;
    }
    if (char !== "%") {
      output += char;
      continue;
    }
    const rendered: { text: string; index: number } = formatDirective(
      format,
      index,
      stats,
      values,
    );
    output += rendered.text;
    index = rendered.index;
  }
  return output;
}

/**
 * @param {string} format
 * @param {number} index
 * @param {EntryStats} stats
 * @param {Record<string, string>} values
 * @returns {{ text: string; index: number }}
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
 * @param {string} field
 * @returns {"A" | "C" | "T" | undefined}
 */
function timeField(field: string): "A" | "C" | "T" | undefined {
  return field === "A" || field === "C" || field === "T" ? field : undefined;
}

/**
 * @param {string | undefined} escaped
 * @returns {string}
 */
function escapeChar(escaped: string | undefined): string {
  if (escaped === "n") return "\n";
  if (escaped === "t") return "\t";
  if (escaped === "0") return "\0";
  if (escaped === "\\") return "\\";
  return `\\${escaped ?? ""}`;
}

/**
 * @param {EntryStats} stats
 * @param {"A" | "C" | "T"} field
 * @returns {string}
 */
function epochSeconds(stats: EntryStats, field: "A" | "C" | "T"): string {
  const value: number | bigint = field === "A" ? stats.atimeMs : field === "C" ? stats.ctimeMs : stats.mtimeMs;
  return String(Math.floor(num(value) / 1000));
}

/**
 * Numeric timestamp for one of the four GNU time fields.
 *
 * @param {EntryStats} stats
 * @param {"a" | "c" | "m" | "B"} field
 * @returns {number}
 */
export function timeValue(stats: EntryStats, field: "a" | "c" | "m" | "B"): number {
  const key: (typeof TIME_FIELDS)[typeof field] = TIME_FIELDS[field];
  const value: number | bigint = stats[key];
  return num(value);
}

/**
 * @param {EntryStats} stats
 * @returns {string}
 */
function typeOf(stats: EntryStats): string {
  if (stats.isDirectory()) return "d";
  if (stats.isSymbolicLink()) return "l";
  if (stats.isFIFO()) return "p";
  if (stats.isSocket()) return "s";
  return "f";
}

/**
 * @param {string} value
 * @returns {number}
 */
function parseFindSize(value: string): number {
  const match: RegExpExecArray | null = /^(\d+(?:\.\d+)?)([cwbkMGTPE]?)$/.exec(value);
  if (match === null) throw new FsError(`Invalid size: ${value}`, "invalid");
  const units: Record<string, number> = {
    c: 1,
    w: 2,
    b: 512,
    k: 1024,
    M: 1024 ** 2,
    G: 1024 ** 3,
    T: 1024 ** 4,
    P: 1024 ** 5,
    E: 1024 ** 6,
  };
  return Math.ceil(Number(match[1]) * (units[String(match[2])] ?? 1));
}

/**
 * @param {number} value
 * @param {string} expression
 * @returns {boolean}
 */
function countMatches(value: number, expression: string): boolean {
  if (expression.startsWith("+")) return value > Number(expression.slice(1));
  if (expression.startsWith("-")) return value < Number(expression.slice(1));
  return value === Number(expression);
}

/**
 * @param {number} age
 * @param {string} expression
 * @returns {boolean}
 */
function ageMatches(age: number, expression: string): boolean {
  if (expression.startsWith("+")) return age > Number(expression.slice(1));
  if (expression.startsWith("-")) return age < Number(expression.slice(1));
  return Math.floor(age) === Number(expression);
}

/**
 * @param {string} full
 * @param {EntryStats} stats
 * @param {Map<string, string>} cache
 * @returns {Promise<string>}
 */
async function filesystemType(
  full: string,
  stats: EntryStats,
  cache: Map<string, string>,
): Promise<string> {
  const key: string = String(stats.dev);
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
