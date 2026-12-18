import * as path from "node:path";
import { FsError } from "./errors.js";
import { isSubpath } from "./fsutil-core.js";
import { NO_VALUE } from "./absent.js";
import { ZERO } from "./numbers.js";

/**
 * @param parent -
 * @param child -
 * @returns
 */
const relativeMember = function relativeMember(parent: string, child: string): string | undefined {
  if (!isSubpath(parent, child)) {return NO_VALUE;}
  const relative: string = path.relative(parent, child);
  return relative === "" ? NO_VALUE : relative;
};

/**
 * Safe member name for archive creation. Relative sources keep their safe
 * relative layout; absolute sources are named relative to the base first, then
 * the project root; unsafe or external sources fall back to the basename.
 *
 * @param requested -
 * @param full -
 * @param base -
 * @param root -
 * @returns
 */
export const archiveSourceName = function archiveSourceName(requested: string, full: string, base: string, root: string): string {
  if (path.isAbsolute(requested)) {
    const fromBase: string | undefined = relativeMember(base, full);
    if (typeof fromBase !== "undefined") {return fromBase;}
    const fromRoot: string | undefined = relativeMember(root, full);
    if (typeof fromRoot !== "undefined") {return fromRoot;}
  } else {
    const normalized: string = path.normalize(requested);
    if (!path.isAbsolute(normalized) && !normalized.split(path.sep).includes("..")) {
      return normalized;
    }
  }
  return path.basename(full);
};

/** Reject archived symlink targets that are absolute, empty, or traversing.
 *
 * @param linkname -
 */
export const assertSafeLinkTarget = function assertSafeLinkTarget(linkname: string): void {
  if (linkname.length === ZERO || linkname.includes("\0")) {
    throw new FsError(`Blocked symlink target: ${JSON.stringify(linkname)}`, "archive");
  }
  if (path.isAbsolute(linkname) || linkname.split("/").includes("..")) {
    throw new FsError(`Blocked symlink target: ${linkname}`, "archive");
  }
};

