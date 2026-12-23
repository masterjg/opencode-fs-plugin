import {
  checkRows,
  parseKeys,
  readRecords,
  sortedRows,
} from './sort-order.js';
import {
  type Input,
  inputSchema,
  type KeySpec,
} from './sort-schema.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  resolveReadTargets as resolveTargets,
  type InputTarget as Target,
} from '../core/targets.js';
import type { DeepReadonly } from '../core/readonly.js';
import { inputStream } from '../core/stream.js';
export { versionCompare } from './sort-compare.js';

const renderRows = (rows: DeepReadonly<string[]>, separator: string): string => {
  const rendered: string[] = rows.map((record: string): string => `${record}${separator}`);
  return rendered.join('');
};

const separatorFor = (input: DeepReadonly<Input>): '\n' | '\0' => {
  if (input.zeroTerminated ?? false) {
    return '\0';
  }
  return '\n';
};

const checkRequested = (input: DeepReadonly<Input>): boolean => (input.check ?? false) || (input.checkQuiet ?? false);

const run: (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
) => Promise<ToolResult> = async (ctx, input, io): Promise<ToolResult> => {
  const keys: KeySpec[] | undefined = parseKeys(input);
  const paths: readonly string[] = input.paths ?? [];
  const targets: Target[] = await resolveTargets(ctx, paths);
  const separator: '\n' | '\0' = separatorFor(input);
  const rows: string[] = await readRecords(
    inputStream(
      targets.map((target: DeepReadonly<Target>): string => target.full),
      io.stdin,
    ),
    separator,
  );
  if (checkRequested(input)) {
    return checkRows(
      rows,
      input,
      keys,
    );
  }
  const result: string[] = sortedRows(
    rows,
    input,
    keys,
  );
  return textResult(renderRows(result, separator), { lines: result.length });
};
export const sortTool: ToolSpec<Input> = {
  description:
    'Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, `-d`, `-i`, `-b`, `-s`, '
    + '`-c`, `-C`, `-z`, `-k` key ranges, `-t`).',
  mutates: false,
  name: 'sort',
  pipeable: 'filter',
  run,
  schema: inputSchema,
};
