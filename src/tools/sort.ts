import {
  checkRows,
  parseKeys,
  readRecords,
  sortedRows,
} from './sort-order.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  type Input,
  inputSchema,
  type KeySpec,
} from './sort-schema.js';
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from '../core/targets.js';
import { filterTool } from '../core/tool-spec.js';
import { inputStream } from '../core/stream.js';
import type { Ro } from '../core/readonly.js';

export * from './sort-exports-0.js';
const renderRows = (rows: Ro<string[]>, separator: string): string => {
  const rendered: string[] = rows.map((record: string): string => `${record}${separator}`);
  return rendered.join('');
};
const separatorFor = (input: Ro<Input>): '\n' | '\0' => {
  if (input.zeroTerminated ?? false) {
    return '\0';
  }
  return '\n';
};
const checkRequested = (input: Ro<Input>): boolean => (input.check ?? false) || (input.checkQuiet ?? false);
const run: (
  ctx: Ctx,
  input: Ro<Input>,
  io: Ro<IO>,
) => ToolPromise = async (ctx, input, io): ToolPromise => {
  const keys: KeySpec[] | undefined = parseKeys(input);
  const paths: readonly string[] = input.paths ?? [];
  const targets: Target[] = await resolveTargets(ctx, paths);
  const separator: '\n' | '\0' = separatorFor(input);
  const rows: string[] = await readRecords(
    inputStream(targets.map((target: Ro<Target>): string => target.full), io.stdin),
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
export const sortTool: ToolSpec<Input> = filterTool<Input>(
  'sort',
  'Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, `-d`, `-i`, '
  + '`-b`, `-s`, `-c`, `-C`, `-z`, `-k` key ranges, `-t`).',
  [inputSchema, run],
);
