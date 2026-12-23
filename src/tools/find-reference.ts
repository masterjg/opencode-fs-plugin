import type {
  FileStats,
  ReferenceRequest,
  Scan,
} from './find-types.js';
import { groupText, matchGroups } from '../core/regex-groups.js';
import {
  type NewerXY,
  type Patterns,
  timeValue,
} from './find-match.js';
import { TWO, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { FsError } from '../core/errors.js';
import { mapValue } from '../core/collection.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

const NAME_MAP_CACHE: Map<string, Promise<Map<string, number>>> = new Map();

/**
 * Resolve and permission-check a reference path before reading its stats.
 *
 * @param ctx - Run context.
 * @param reference - Reference path.
 * @returns The reference stats.
 */
const referenceStats = async ({ ctx, reference }: DeepReadonly<ReferenceRequest>): Promise<FileStats> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(reference, { allowRoot: true });
  await ctx.permission.assert([{ boundary: target.full, target }]);
  return await ctx.sandbox.lstat(target.full, reference);
};

const LETTERS: ReadonlyMap<string, NewerXY['xLetter']> = new Map([
  ['a', 'a'],
  ['B', 'B'],
  ['c', 'c'],
  ['m', 'm'],
]);

/**
 * Maps one newerXY letter group to a parsed time field.
 *
 * @param groups - Regex groups.
 * @param key - Letter group name.
 * @returns The time field.
 */
const parseLetter = (
  groups: DeepReadonly<Record<string, string>>,
  key: 'x' | 'y',
): NewerXY['xLetter'] => mapValue(
  LETTERS,
  groupText(
    groups,
    key,
    '',
  ),
  'm',
);

/**
 * Parse a GNU `-newerXY` expression and resolve its reference time.
 *
 * @param ctx - Context that can resolve and gate the reference path.
 * @param expression - Raw `XY:path` expression.
 * @returns The parsed predicate.
 */
const parseNewerXY = async function parseNewerXY(
  ctx: DeepReadonly<Pick<RunContext, 'permission' | 'sandbox'>>,
  expression: string,
): Promise<NewerXY> {
  const match: RegExpExecArray | null = (/^(?<x>[acmB])(?<y>[acmB]):(?<reference>.+)$/u).exec(expression);
  if (match === null) {
    throw new FsError('newerXY must look like mm:/path.', 'invalid');
  }
  const groups: DeepReadonly<Record<string, string>> = matchGroups(match);
  const reference: FileStats = await referenceStats({
    ctx,
    reference: groupText(
      groups,
      'reference',
      '',
    ),
  });
  const xLetter: NewerXY['xLetter'] = parseLetter(groups, 'x');
  const yLetter: NewerXY['xLetter'] = parseLetter(groups, 'y');
  return {
    value: timeValue(reference, yLetter),
    xLetter,
    yLetter,
  };
};

/**
 * Loads a passwd/group style name-to-id map.
 *
 * @param file - Source file.
 * @returns The parsed map.
 */
const loadNameMap = async (file: string): Promise<Map<string, number>> => {
  const map: Map<string, number> = new Map();
  const text: string = await fs.readFile(file, 'utf8').catch((): string => '');
  for (const line of text.split('\n')) {
    const fields: string[] = line.split(':');
    if (fields.length > TWO) {
      map.set(String(fields[ZERO]), Number(fields[TWO]));
    }
  }
  return map;
};

/**
 * Loads and caches the passwd or group map.
 *
 * @param kind - Which name map to load.
 * @returns The cached map.
 */
const loadNameCache = async function loadNameCache(kind: 'user' | 'group'): Promise<Map<string, number>> {
  const cached: Promise<Map<string, number>> | undefined = NAME_MAP_CACHE.get(kind);
  if (typeof cached !== 'undefined') {
    return await cached;
  }
  const source: string = kind === 'user' ? '/etc/passwd' : '/etc/group';
  const pending: Promise<Map<string, number>> = loadNameMap(source);
  NAME_MAP_CACHE.set(kind, pending);
  return await pending;
};

/**
 * Resolve a numeric or named user/group id.
 *
 * @param value - Raw name or id.
 * @param kind - Which id namespace to use.
 * @returns The id, null for an unknown name, or undefined when unused.
 */
const resolveId = async (value: string | undefined, kind: 'user' | 'group'): Promise<number | null | undefined> => {
  if (typeof value === 'undefined') {
    return NO_VALUE;
  }
  if ((/^\d+$/u).test(value)) {
    return Number(value);
  }
  return (await loadNameCache(kind)).get(value) ?? null;
};

/**
 * Resolve reference-file and owner/group predicates for a scan.
 *
 * @param scan - Run context, tool input and base predicates.
 * @returns Predicates with reference and owner values filled in.
 */
export const resolveReferences = async (scan: DeepReadonly<Scan>): Promise<Patterns> => {
  const {
    ctx,
    input,
    patterns,
  } = scan;
  const newer: number | undefined
    = typeof input.newer === 'undefined'
      ? patterns.newer
      : num((await referenceStats({ ctx, reference: input.newer })).mtimeMs);
  const newerXY: NewerXY | undefined
    = typeof input.newerXY === 'undefined' ? patterns.newerXY : await parseNewerXY(ctx, input.newerXY);
  let samefile: { dev: number; ino: number } | undefined = patterns.samefile;
  if (typeof input.samefile !== 'undefined') {
    const { dev, ino }: FileStats = await referenceStats({ ctx, reference: input.samefile });
    samefile = { dev: num(dev), ino: num(ino) };
  }
  const gid: number | null | undefined = input.gid ?? await resolveId(input.group, 'group');
  const uid: number | null | undefined = input.uid ?? await resolveId(input.user, 'user');
  return {
    ...patterns,
    gid,
    newer,
    newerXY,
    samefile,
    uid,
  };
};
