import { FsError } from "./errors.js";

/** Default umask for symbolic mode evaluation. */
const DEFAULT_UMASK: number = 0o022;
const WHO: { readonly u: 448; readonly g: 56; readonly o: 7; readonly a: 511; } = { u: 0o700, g: 0o070, o: 0o007, a: 0o777 } as const;
const PERM: { readonly r: 292; readonly w: 146; readonly x: 73; readonly X: 73; } = { r: 0o444, w: 0o222, x: 0o111, X: 0o111 } as const;

/**
 * Builds the permission mask for the `who` part of a symbolic clause.
 *
 * @param who -
 * @param umask -
 * @returns
 */
function whoMaskFor(who: string, umask: number): number {
  if (who.length === 0) return ~umask & 0o777;
  let mask: number = 0;
  for (const ch of who) mask |= WHO[ch as keyof typeof WHO];
  return mask;
}

/**
 * Applies the conditional execute bit of `X`.
 *
 * @param whoMask -
 * @param current -
 * @param isDirectory -
 * @returns
 */
function executeBit(whoMask: number, current: number, isDirectory: boolean): number {
  return isDirectory || (current & 0o111) !== 0 ? PERM.X & whoMask : 0;
}

/**
 * Applies the setuid/setgid bits of `s`.
 *
 * @param who -
 * @returns
 */
function setidBits(who: string): number {
  const user: number = who === "" || who.includes("u") ? 0o4000 : 0;
  const group: number = who === "" || who.includes("g") ? 0o2000 : 0;
  return user | group;
}

/**
 * Applies the sticky bit of `t`.
 *
 * @param who -
 * @returns
 */
function stickyBit(who: string): number {
  return who === "" || who.includes("o") || who.includes("a") ? 0o1000 : 0;
}

/**
 * Maps one permission character to its bits.
 *
 * @param ch - One permission character from the clause.
 * @param who - Clause `who` letters.
 * @param whoMask - Permission mask for those letters.
 * @param current - Mode accumulated so far.
 * @param isDirectory - Whether `X` applies unconditionally.
 * @param mode - Original mode text for the error.
 * @returns The bits contributed by this character.
 */
function permissionCharBits(ch: string, who: string, whoMask: number, current: number, isDirectory: boolean, mode: string): number {
  if (ch === "X") return executeBit(whoMask, current, isDirectory);
  if (ch === "s") return setidBits(who);
  if (ch === "t") return stickyBit(who);
  if (ch in PERM) return PERM[ch as keyof typeof PERM] & whoMask;
  throw new FsError(`Invalid mode: ${mode}`, "invalid");
}

/** Inputs for one symbolic permission clause. */
interface ClauseBits {
  permissions: string; who: string; whoMask: number; current: number; isDirectory: boolean; mode: string;
}

/**
 * Maps a permission string to its bits.
 *
 * @param clause - Clause letters, masks, and current mode.
 * @returns The combined permission bits.
 */
const permissionBits = ({ permissions, who, whoMask, current, isDirectory, mode }: ClauseBits): number => {
  let bits: number = 0;
  for (const ch of permissions) bits |= permissionCharBits(ch, who, whoMask, current, isDirectory, mode);
  return bits;
};

/**
 * Applies one clause operator to the accumulated mode.
 *
 * @param result -
 * @param op -
 * @param whoMask -
 * @param bits -
 * @returns
 */
function applyOperator(result: number, op: string, whoMask: number, bits: number): number {
  if (op === "+") return result | bits;
  if (op === "-") return result & ~bits;
  return (result & ~whoMask & 0o7777) | bits;
}

/**
 * Applies one comma-separated symbolic clause.
 *
 * @param clause -
 * @param result -
 * @param isDirectory -
 * @param umask -
 * @param mode -
 * @returns
 */
function applyClause(
  clause: string,
  result: number,
  isDirectory: boolean,
  umask: number,
  mode: string,
): number {
  const match: RegExpExecArray | null = /^([ugoa]*)([+\-=])(.*)$/.exec(clause);
  if (match === null) throw new FsError(`Invalid mode: ${mode}`, "invalid");
  const who: string = String(match[1]);
  const op: string = String(match[2]);
  const permissions: string = String(match[3]);
  if (permissions.length === 0 && op !== "=") return result;
  const whoMask: number = whoMaskFor(who, umask);
  const bits: number = permissionBits({ permissions, who, whoMask, current: result, isDirectory, mode });
  return applyOperator(
    result,
    op,
    whoMask,
    bits,
  );
}

/**
 * Parses an octal or symbolic chmod mode.
 *
 * @param mode -
 * @param base -
 * @param isDirectory -
 * @param umask -
 * @returns
 */
export function parseMode(
  mode: string,
  base: number,
  isDirectory: boolean,
  umask: number = DEFAULT_UMASK,
): number {
  if (typeof mode !== "string" || mode.length === 0) {
    throw new FsError("mode is empty.", "invalid");
  }
  if (/^[0-7]{3,4}$/.test(mode)) {
    return Number.parseInt(mode, 8);
  }

  let result: number = base & 0o7777;
  const clauses: string[] = mode.split(",");
  for (const clause of clauses) {
    result = applyClause(
      clause,
      result,
      isDirectory,
      umask,
      mode,
    );
  }
  return result & 0o7777;
}

/**
 * Formats a mode as a symbolic rwx string.
 *
 * @param mode -
 * @returns
 */
export function formatMode(mode: number): string {
  return `${fileType(mode)}${triplet(mode, 6, 0o4000, "s")}${triplet(mode, 3, 0o2000, "s")}${triplet(mode, 0, 0o1000, "t")}`;
}

/**
 * Formats a mode as a four-digit octal string.
 *
 * @param mode -
 * @returns
 */
export function formatOctalMode(mode: number): string {
  return (mode & 0o7777).toString(8).padStart(4, "0");
}

/**
 * @param mode -
 * @param shift -
 * @param special -
 * @param specialChar -
 * @returns
 */
function triplet(mode: number, shift: number, special: number, specialChar: string): string {
  const bits: number = (mode >> shift) & 0o7;
  const execute: number = bits & 0o1;
  const specialSet: boolean = (mode & special) !== 0;
  return `${bits & 0o4 ? "r" : "-"}${bits & 0o2 ? "w" : "-"}${
    specialSet ? (execute ? specialChar : specialChar.toUpperCase()) : execute ? "x" : "-"
  }`;
}

const TYPE_CHARS: Readonly<Record<number, string>> = { 0o040000: "d", 0o120000: "l", 0o010000: "p", 0o140000: "s", 0o060000: "b", 0o020000: "c" };

/**
 * Maps the file-type bits to the `ls -l` style character.
 *
 * @param mode - Mode bits.
 * @returns The type character, or `-` for a regular file.
 */
function fileType(mode: number): string {
  return TYPE_CHARS[mode & 0o170000] ?? "-";
}
