import {
  applyAction,
  assertActionCombination,
  buildPatterns,
  printResults,
  renderResults,
  scanRoot,
} from './find-scan.js';
import type {
  Ctx,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  type Input,
  inputSchema,
  type Match,
  type MatchAction,
  type Scan,
} from './find-types.js';
import { eachSequential } from '../core/sequential.js';
import { pathsFrom } from '../core/aliases.js';
import type { Patterns } from './find-match.js';
import { resolveReferences } from './find-reference.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
const runFind = async function runFind(ctx: Ctx, input: Ro<Input>): ToolPromise {
  const action: MatchAction = input.action ?? 'print';
  assertActionCombination(input, action);
  const paths: string[] = pathsFrom(input) ?? ['.'];
  const patterns: Patterns = await resolveReferences({ ...{ ctx, input }, ...{ patterns: buildPatterns(input) } });
  const scan: Scan = { ...{ ctx, input }, ...{ patterns } };
  const found: Match[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    found.push(...await scanRoot(scan, requested));
  });
  if (action !== 'print') {
    return await applyAction({ ...{ action, found }, ...{ scan } });
  }
  return printResults(await renderResults(found, scan), input);
};
const FIND_META: string = `
{"description":"Find entries with Linux-like predicates: \`-name\`, \`-iname\`, \`-path\`, \`-lname\`, \
\`-ilname\`, \`-regex\`, \`-iregex\`, \`-type\`, \`-size\`, \`-mtime\`, \`-mmin\`, \`-maxdepth\`, \
\`-mindepth\`, \`-empty\`, \`-perm\`, \`-uid\`, \`-gid\`, \`-user\`, \`-group\`, \`-links\`, \`-inum\`, \
\`-samefile\`, \`-fstype\`, \`-newer\`, \`-newerXY\`, \`-printf\`, \`-L\`, \`-print0\`. \`action\` can \
print, delete, or trash matches; the starting directory itself is never removed.","mutates":true,\
"name":"find","pipeable":false}
`;
export const findTool: ToolSpec<Input> = toolSpec<Input>(FIND_META, [inputSchema, runFind]);
