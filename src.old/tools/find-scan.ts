import type {
  Input,
  Match,
  MatchAction,
  Scan,
} from './find-types.js';
import {
  type RunContext,
  textResult,
  type ToolPromise,
  type ToolResult,
} from '../core/types.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import type { Patterns } from './find-match.js';
import picomatch from 'picomatch';
import { rmTool } from './rm.js';
import type { Ro } from '../core/readonly.js';
import { trashTool } from './trash.js';
import { ZERO } from '../core/numbers.js';

export * from './find-scan-exports-0.js';
const hasPrintModifier = function hasPrintModifier(input: Ro<Input>): boolean {
  return typeof input.printf !== 'undefined' || (input.print0 ?? false);
};
export const assertActionCombination = (input: Ro<Input>, action: MatchAction): void => {
  if (action !== 'print' && hasPrintModifier(input)) {
    throw new FsError('find action delete/trash cannot be combined with printf or print0.', 'invalid');
  }
  if ((input.recursive ?? false) && action !== 'delete') {
    throw new FsError('find recursive requires action: delete.', 'invalid');
  }
};
type GlobOptions = Ro<{
  basename?: boolean;
  bash?: boolean;
  dot: boolean;
  nocase?: boolean;
}>;
const globFor = (pattern: string | undefined, options: GlobOptions): ((value: string) => boolean) | undefined => {
  if (typeof pattern === 'undefined') {
    return NO_VALUE;
  }
  return picomatch(pattern, { ...options });
};
export const buildPatterns = (input: Ro<Input>): Patterns => ({
  fstype: input.fstype,
  fstypeCache: new Map(),
  ilnameMatch: globFor(input.ilname, { dot: true, nocase: true }),
  inameMatch: globFor(input.iname, { dot: true, nocase: true }),
  iregex: typeof input.iregex === 'undefined' ? NO_VALUE : new RegExp(input.iregex, 'iu'),
  lnameMatch: globFor(input.lname, { dot: true }),
  nameMatch: globFor(input.name, { dot: true }),
  pathMatch: globFor(input.pathPattern, { bash: true, dot: true }),
  regex: typeof input.regex === 'undefined' ? NO_VALUE : new RegExp(input.regex, 'u'),
});
const removalTargets = (found: Ro<Match[]>): Match[] => {
  const targets: Match[] = found
    .filter((match: Ro<Match>): boolean => !(match.isRoot && match.stats.isDirectory()))
    .sort((left: Ro<Match>, right: Ro<Match>): number => {
      const depthOrder: number = right.depth - left.depth;
      return depthOrder === ZERO ? left.full.localeCompare(right.full) : depthOrder;
    });
  return [...new Map(targets.map((match: Ro<Match>): [string, Match] => [match.full, match])).values()];
};
const actionResult = async (
  scan: Ro<Scan>,
  { action, paths }: Ro<{ action: MatchAction; paths: readonly string[] }>,
): ToolPromise => {
  const permission = scan.ctx.permissionFor(action === 'delete' ? 'fs_rm' : 'fs_trash');
  const gated: RunContext = { ...scan.ctx, permission };
  if (action === 'delete') {
    return await rmTool.run(
      gated,
      { ...{ force: true, paths: [...paths] }, ...{ recursive: scan.input.recursive ?? false } },
      {},
    );
  }
  return await trashTool.run(
    gated,
    { paths: [...paths] },
    {},
  );
};
export const applyAction = async (request: Ro<
  Readonly<{
    action: MatchAction;
    found: Match[];
    scan: Scan;
  }>
>): ToolPromise => {
  const { scan, found } = request;
  const { action } = request;
  const unique: Match[] = removalTargets(found);
  if (unique.length === ZERO) {
    return textResult('', {
      action,
      found: found.length,
      ...action === 'delete' ? { removed: [] } : { trashed: [] },
    });
  }
  const paths: string[] = unique.map((match: Ro<Match>): string => match.full);
  const result: ToolResult = await actionResult(scan, { action, paths });
  return textResult('', {
    action,
    found: found.length,
    ...result.metadata,
  });
};
