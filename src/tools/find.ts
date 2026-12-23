import {
  applyAction,
  assertActionCombination,
  buildPatterns,
  printResults,
  renderResults,
  scanRoot,
} from './find-scan.js';
import {
  type Input,
  inputSchema,
  type Match,
  type MatchAction,
  type Scan,
} from './find-types.js';
import type {
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { pathsFrom } from '../core/aliases.js';
import type { Patterns } from './find-match.js';
import { resolveReferences } from './find-reference.js';

/**
 * Find entries with the requested predicates and optional action.
 *
 * @param ctx - Run context.
 * @param input - Parsed find input.
 * @returns The find result.
 */
const runFind = async function runFind(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> {
  const action: MatchAction = input.action ?? 'print';
  assertActionCombination(input, action);
  const paths: string[] = pathsFrom(input) ?? ['.'];
  const patterns: Patterns = await resolveReferences({
    ctx,
    input,
    patterns: buildPatterns(input),
  });
  const scan: Scan = {
    ctx,
    input,
    patterns,
  };
  const found: Match[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    found.push(...await scanRoot(scan, requested));
  });
  if (action !== 'print') {
    return await applyAction({
      action,
      found,
      scan,
    });
  }
  return printResults(await renderResults(found, scan), input);
};
export const findTool: ToolSpec<Input> = {
  description: [
    'Find entries with Linux-like predicates: `-name`, `-iname`, `-path`, `-lname`,',
    '`-ilname`, `-regex`, `-iregex`, `-type`, `-size`, `-mtime`, `-mmin`, `-maxdepth`,',
    '`-mindepth`, `-empty`, `-perm`, `-uid`, `-gid`, `-user`, `-group`, `-links`,',
    '`-inum`, `-samefile`, `-fstype`, `-newer`, `-newerXY`, `-printf`, `-L`, `-print0`.',
    '`action` can print, delete, or trash matches; the starting directory itself is never removed.',
  ].join(' '),
  mutates: true,
  name: 'find',
  pipeable: false,
  run: runFind,
  schema: inputSchema,
};
