import type * as yauzl from 'yauzl';
import {
  archiveKindFromMode,
  planArchiveTarget,
  safeMemberPath,
} from '../core/archive-util.js';
import type {
  ArchiveTarget,
  EntryKind,
  PlannedZipEntry,
  UnzipInput,
} from './zip-common.js';
import { bitwiseAnd, shiftRight } from '../core/bitwise.js';
import {
  OCTAL_644,
  OCTAL_755,
  OCTAL_7777,
} from '../core/numbers-base.js';
import { readLinkname, type ZipContents } from './zip-entry.js';
import { SIXTEEN, ZERO } from '../core/numbers.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { pathExists } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';

const entryKind = (entry: Ro<yauzl.Entry>): EntryKind => {
  const unixMode: number = shiftRight(entry.externalFileAttributes, SIXTEEN);
  if (entry.fileName.endsWith('/')) {
    return 'directory';
  }
  if (unixMode !== ZERO && archiveKindFromMode(unixMode) === 'symlink') {
    return 'symlink';
  }
  return 'file';
};
const entryMode = (entry: Ro<yauzl.Entry>, kind: EntryKind): number => {
  const unixMode: number = shiftRight(entry.externalFileAttributes, SIXTEEN);
  if (unixMode === ZERO) {
    return kind === 'directory' ? OCTAL_755 : OCTAL_644;
  }
  return bitwiseAnd(unixMode, OCTAL_7777);
};
const destinationExists = async (full: string, plannedPaths: Ro<Set<string>>): Promise<boolean> => {
  const planned: boolean = plannedPaths.has(full);
  return planned || await pathExists(full);
};
const skipByPolicy = async (
  input: Ro<UnzipInput>,
  full: string,
  plannedPaths: Ro<Set<string>>,
): Promise<boolean> => (input.noOverwrite ?? false) && await destinationExists(full, plannedPaths);
const overwriteBlocked = async (input: Ro<UnzipInput>, full: string): Promise<boolean> => {
  const overwrite: boolean = input.overwrite ?? false;
  return !overwrite && await pathExists(full);
};
const shouldSkip = async (input: Ro<UnzipInput>, full: string, plannedPaths: Ro<Set<string>>): Promise<boolean> => {
  if (await skipByPolicy(
    input,
    full,
    plannedPaths,
  )) {
    return true;
  }
  if (await overwriteBlocked(input, full)) {
    throw new FsError(`File exists: "${full}"`, 'exists');
  }
  return false;
};
type PlanZipContext = { readonly ctx: Ctx; readonly input: Ro<UnzipInput> }
  & { readonly plannedPaths: Ro<Set<string>>; readonly root: string }
  & { readonly zip: Ro<ZipContents> };
type PlannedZipFields = { readonly kind: EntryKind; readonly mode: number }
  & { readonly name: string; readonly target: ArchiveTarget };
const planZipFields = async (
  plan: Ro<PlanZipContext>,
  entry: Ro<yauzl.Entry>,
): Promise<PlannedZipFields | undefined> => {
  const name: string | undefined = safeMemberPath(entry.fileName);
  if (typeof name === 'undefined') {
    return NO_VALUE;
  }
  const kind: EntryKind = entryKind(entry);
  const mode: number = entryMode(entry, kind);
  const target: ArchiveTarget = await planArchiveTarget(
    plan.ctx,
    plan.root,
    name,
    kind,
  );
  if (kind !== 'directory' && await shouldSkip(
    plan.input,
    target.full,
    plan.plannedPaths,
  )) {
    return NO_VALUE;
  }
  return { ...{ kind, mode }, ...{ name, target } };
};
const plannedZipEntry = async function plannedZipEntry(
  plan: Ro<PlanZipContext>,
  entry: Ro<yauzl.Entry>,
): Promise<PlannedZipEntry | undefined> {
  const fields: PlannedZipFields | undefined = await planZipFields(plan, entry);
  if (typeof fields === 'undefined') {
    return NO_VALUE;
  }
  const linkname: string | undefined = fields.kind === 'symlink' ? await readLinkname(plan.zip.file, entry) : NO_VALUE;
  plan.plannedPaths.add(fields.target.full);
  return {
    ...{ entry, kind: fields.kind },
    ...{ linkname, mode: fields.mode },
    ...{ name: fields.name, target: fields.target },
  };
};
export const planEntries = async (
  ctx: Ctx,
  zip: Ro<ZipContents>,
  input: Ro<UnzipInput>,
  root: string,
): Promise<PlannedZipEntry[]> => {
  const planned: PlannedZipEntry[] = [];
  const plannedPaths: Set<string> = new Set<string>();
  const plan: PlanZipContext = {
    ...{ ctx, input },
    ...{ plannedPaths, root },
    ...{ zip },
  };
  await eachSequential(zip.entries, async (entry): Promise<void> => {
    const item: PlannedZipEntry | undefined = await plannedZipEntry(plan, entry);
    if (typeof item !== 'undefined') {
      planned.push(item);
    }
  });
  return planned;
};
