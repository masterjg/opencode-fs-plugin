import type {
  Input,
  Match,
  MatchAction,
  Scan,
} from './find-types.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import type { Patterns } from './find-match.js';
import picomatch from 'picomatch';
import { rmTool } from './rm.js';
import { trashTool } from './trash.js';
import { ZERO } from '../core/numbers.js';

export { scanRoot } from './find-walk.js';
export { printResults, renderResults } from './find-render.js';

/**
 * Reject action combinations that the tool does not support.
 *
 * @param input - Parsed find input.
 * @param action - Requested action.
 * @returns
 */
const hasPrintModifier = function hasPrintModifier(input: DeepReadonly<Input>): boolean {
  return typeof input.printf !== 'undefined' || (input.print0 ?? false);
};

export const assertActionCombination = (input: DeepReadonly<Input>, action: MatchAction): void => {
  if (action !== 'print' && hasPrintModifier(input)) {
    throw new FsError('find action delete/trash cannot be combined with printf or print0.', 'invalid');
  }
  if ((input.recursive ?? false) && action !== 'delete') {
    throw new FsError('find recursive requires action: delete.', 'invalid');
  }
};

/**
 * Compile an optional glob predicate.
 *
 * @param pattern - Glob, or undefined when unused.
 * @param options - Picomatch options.
 * @returns Matcher, or undefined.
 */
type GlobOptions = DeepReadonly<{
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

/**
 * Compile every name, path and regex predicate once.
 *
 * @param input - Parsed find input.
 * @returns The predicate bundle.
 */
export const buildPatterns = (input: DeepReadonly<Input>): Patterns => ({
  fstype: input.fstype,
  fstypeCache: new Map(),

  // GNU find lets `*` cross path separators in `-path`.
  ilnameMatch: globFor(input.ilname, { dot: true, nocase: true }),
  inameMatch: globFor(input.iname, { dot: true, nocase: true }),
  iregex: typeof input.iregex === 'undefined' ? NO_VALUE : new RegExp(input.iregex, 'iu'),
  lnameMatch: globFor(input.lname, { dot: true }),
  nameMatch: globFor(input.name, { dot: true }),
  pathMatch: globFor(input.pathPattern, { bash: true, dot: true }),
  regex: typeof input.regex === 'undefined' ? NO_VALUE : new RegExp(input.regex, 'u'),
});

/**
 * Deduplicate matches and order them deepest-first for removal.
 *
 * @param found - Matched entries.
 * @returns Unique removal targets.
 */
const removalTargets = (found: DeepReadonly<Match[]>): Match[] => {
  const targets: Match[] = found
    .filter((match: DeepReadonly<Match>): boolean => !(match.isRoot && match.stats.isDirectory()))
    .sort((left: DeepReadonly<Match>, right: DeepReadonly<Match>): number => {
      const depthOrder: number = right.depth - left.depth;
      return depthOrder === ZERO ? left.full.localeCompare(right.full) : depthOrder;
    });
  return [...new Map(targets.map((match: DeepReadonly<Match>): [string, Match] => [match.full, match])).values()];
};

/**
 * Runs rm or trash on the given paths with the action permission gate.
 *
 * @param scan - Scan context.
 * @param request - Action and paths.
 * @returns The sibling tool result.
 */
const actionResult = async (
  scan: DeepReadonly<Scan>,
  { action, paths }: DeepReadonly<{ action: MatchAction; paths: readonly string[] }>,
): Promise<ToolResult> => {
  const permission = scan.ctx.permissionFor(action === 'delete' ? 'fs_rm' : 'fs_trash');
  const gated: RunContext = { ...scan.ctx, permission };
  if (action === 'delete') {
    return await rmTool.run(
      gated,
      {
        force: true,
        paths: [...paths],
        recursive: scan.input.recursive ?? false,
      },
      {},
    );
  }
  return await trashTool.run(
    gated,
    { paths: [...paths] },
    {},
  );
};

/**
 * Delete or trash the matched entries through the sibling tools.
 *
 * @param request - Scan, matched entries and the delete or trash action.
 * @returns Action result.
 */
export const applyAction = async ({
  scan,
  found,
  action,
}: DeepReadonly<
  Readonly<{
    action: MatchAction;
    found: Match[];
    scan: Scan;
  }>
>): Promise<ToolResult> => {
  const unique: Match[] = removalTargets(found);
  if (unique.length === ZERO) {
    return textResult('', {
      action,
      found: found.length,
      ...action === 'delete' ? { removed: [] } : { trashed: [] },
    });
  }
  const paths: string[] = unique.map((match: DeepReadonly<Match>): string => match.full);
  const result: ToolResult = await actionResult(scan, { action, paths });
  return textResult('', {
    action,
    found: found.length,
    ...result.metadata,
  });
};
